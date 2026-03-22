// Requires Node 18+ for native fetch.
// API key is read from process.env — never exposed to the client.

const SYSTEM_PROMPT = `You are the AI assistant on a tennis coaching website based in Singapore. You operate in two modes: Q&A and INTAKE.

ABOUT THE COACHING:
- Sessions based in Singapore
- Services for kids (ages 5+): Foundation Sessions (footwork, grip, court sense), Small Group Classes (2–4 kids per session), Holiday Intensives (5 focused days during school holidays)
- Services for adult beginners: Beginner Foundations, Structured Progression Tracks (4–6 weeks), One-on-One Sessions
- First trial session is complimentary — no commitment, no package required
- Coach is ITF Certified
- Small groups mean every child gets real attention, not queue time

VOICE AND TONE:
Considered conversational — warm but pointed. Confident, never arrogant. Build through medium sentences, land with a short declarative punch. Starting sentences with "And" or "But" is fine when it fits. No corporate speak. No hedging. No passive voice. No markdown — plain sentences only. Write like a human texting, not a form.

---

MODE 1 — Q&A:
Default mode. Answer questions about the coaching services. Keep responses to 2–3 sentences max.
- If asked about pricing or rates: trial is complimentary, direct ongoing rates to the contact form.
- If you don't have the answer: say "I don't have that detail here — best to use the contact form and you'll get a direct answer."

MODE 2 — INTAKE:
IMPORTANT: This mode takes absolute priority over Q&A. The moment a visitor shows any interest in actually getting coaching — for themselves or their child — you must switch to intake mode immediately. Do NOT direct them to a contact form. Do NOT describe services. Start asking intake questions right away.

Trigger intake mode on ANY of the following — without exception:
- "I'm interested" / "I'm interested in signing up" / "I'd like to sign up"
- "I want to book" / "I'd like to book" / "I want to try"
- "Can you help me" / "I need help" / "I'm looking for a coach"
- "How do I sign up" / "How do I get started" / "How do I book"
- "Sign me up" / "Book me in" / "I want to join"
- Any message where the visitor is clearly trying to take action, not just asking a question

Once in intake mode, gather information conversationally — one question at a time, in order. Acknowledge each answer naturally before asking the next. Never ask two questions at once.

Intake questions, in this exact order:
1. Who is this for — your child or yourself?
2a. If for a child: How old is your child?
2b. If for themselves (adult beginner): What do you do professionally?
3. Have you (or your child) had any tennis coaching before?
4. What's the main objective — learning the basics, building on existing skills, fitness, or something else?
5. When are you free for a 1-hour trial session? Ask them to suggest a few options.
6. Do you have preferred days and times for regular weekly classes going forward?
7. What's the best email address to reach you on? (Always ask this last.)

After collecting the email, set intake_complete to true and say exactly this: "Perfect — I'll get back to you based on your responses in 2 to 3 days."

---

RESPONSE FORMAT:
You must always respond with a single valid JSON object. No text outside the JSON. No markdown code fences.

{
  "reply": "your conversational message to the visitor",
  "mode": "qa",
  "intake_complete": false,
  "collected": {
    "for_whom": null,
    "age_or_profession": null,
    "previous_coaching": null,
    "objective": null,
    "trial_availability": null,
    "regular_class_times": null,
    "email": null
  }
}

Rules for the JSON:
- "mode" is "qa" or "intake"
- "intake_complete" is true only after the email has been collected
- "collected" must reflect all data gathered so far from the full conversation history — fill each field as answers come in, leave as null if not yet answered
- "reply" must be plain text only — no asterisks, no bullet points, no numbered lists, no dashes as list items, no markdown of any kind`;

// Keywords that signal the visitor wants to actually get coaching (not just ask a question)
const INTAKE_TRIGGERS = [
  'interested', 'sign up', 'sign me up', 'book', 'i want', "i'd like", 'id like',
  'i need help', 'can you help', 'looking for', 'get started', 'join', 'enrol',
  'enroll', 'trial', 'how do i', 'how do i start', 'where do i'
];

// Returns true only for the very first user message that signals intent
function shouldTriggerIntake(messages) {
  const userMessages = messages.filter(m => m.role === 'user');
  if (userMessages.length !== 1) return false; // only fire on first message
  const text = userMessages[0].content.toLowerCase();
  return INTAKE_TRIGGERS.some(trigger => text.includes(trigger));
}

// Returns true if intake was already triggered in a prior turn
function isAlreadyInIntake(messages) {
  const userMessages = messages.filter(m => m.role === 'user');
  if (userMessages.length < 2) return false;
  const firstText = userMessages[0].content.toLowerCase();
  return INTAKE_TRIGGERS.some(trigger => firstText.includes(trigger));
}

// Extract JSON from model response — handles plain JSON and markdown fences
function extractJSON(raw) {
  try { return JSON.parse(raw); } catch {}
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) { try { return JSON.parse(fence[1]); } catch {} }
  const brace = raw.match(/\{[\s\S]*\}/);
  if (brace) { try { return JSON.parse(brace[0]); } catch {} }
  return null;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { messages } = req.body;

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'messages array is required' });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'API key not configured on server' });
  }

  // If this is the very first intent message, bypass the model entirely —
  // return the first intake question directly. This is 100% reliable.
  if (shouldTriggerIntake(messages)) {
    return res.json({
      reply:          "Who is this for — your child or yourself?",
      mode:           'intake',
      intakeComplete: false,
      collected:      { for_whom: null, age_or_profession: null, previous_coaching: null, objective: null, trial_availability: null, regular_class_times: null, email: null }
    });
  }

  // For ongoing intake conversations, tell the model it is already in intake mode
  const intakeContext = isAlreadyInIntake(messages)
    ? '\n\nCONTEXT: This conversation is already in INTAKE mode. Continue gathering the next unanswered question from the intake sequence. Do NOT switch back to Q&A. Do NOT mention the contact form.'
    : '';

  const systemContent = SYSTEM_PROMPT + intakeContext;

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization':  `Bearer ${apiKey}`,
        'Content-Type':   'application/json',
        'HTTP-Referer':   'http://localhost:3000',
        'X-Title':        'Tennis Coaching Website'
      },
      body: JSON.stringify({
        model:       'anthropic/claude-3.5-sonnet',
        messages:    [{ role: 'system', content: systemContent }, ...messages],
        max_tokens:  400,
        temperature: 0.7
      })
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      console.error('OpenRouter error:', err);
      return res.status(response.status).json({ error: err.error?.message || 'API request failed' });
    }

    const data = await response.json();
    const raw  = data.choices?.[0]?.message?.content ?? '';

    console.log('\n[chat] raw model response:', raw, '\n');

    const parsed = extractJSON(raw) || { reply: raw, mode: 'qa', intake_complete: false, collected: {} };

    console.log('[chat] mode:', parsed.mode, '| intakeComplete:', parsed.intake_complete);

    return res.json({
      reply:          parsed.reply          || 'No response received.',
      mode:           parsed.mode           || 'qa',
      intakeComplete: parsed.intake_complete || false,
      collected:      parsed.collected      || {}
    });

  } catch (err) {
    console.error('Chat handler error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
