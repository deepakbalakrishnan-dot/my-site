require('dotenv').config();
const express          = require('express');
const path             = require('path');
const chat             = require('./api/chat');
const generateProposal = require('./api/generate-proposal');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Serve all static files in this directory (index.html, styles.css, etc.)
app.use(express.static(path.join(__dirname)));

// Route /api/chat → serverless-style handler in api/chat.js
app.post('/api/chat', chat);

// Route /api/generate-proposal → intake submission handler
app.post('/api/generate-proposal', generateProposal);

app.listen(PORT, () => {
  console.log(`\n  Tennis Coaching site running at http://localhost:${PORT}\n`);
});
