// POST /api/generate-proposal
// Receives the completed intake conversation and structured data.
// Logs to console for now — wire to email / CRM / Notion in the next step.

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { messages, collected } = req.body;

  if (!collected || !messages) {
    return res.status(400).json({ error: 'messages and collected are required' });
  }

  // Log the full intake to the server console
  console.log('\n========== NEW INTAKE SUBMISSION ==========');
  console.log('Timestamp :', new Date().toISOString());
  console.log('Collected :');
  console.log('  For whom           :', collected.for_whom          ?? '—');
  console.log('  Age / Profession   :', collected.age_or_profession  ?? '—');
  console.log('  Previous coaching  :', collected.previous_coaching  ?? '—');
  console.log('  Objective          :', collected.objective           ?? '—');
  console.log('  Trial availability :', collected.trial_availability  ?? '—');
  console.log('  Regular class times:', collected.regular_class_times ?? '—');
  console.log('  Email              :', collected.email               ?? '—');
  console.log('Full conversation    :', messages.length, 'messages');
  console.log('===========================================\n');

  return res.json({ success: true });
};
