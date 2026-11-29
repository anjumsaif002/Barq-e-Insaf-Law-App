const express = require('express');
const router = express.Router();
const { askLegalQuestion } = require('../services/aiChatService');

/**
 * @swagger
 * /api/chat:
 *   post:
 *     summary: Ask a legal question to the Barq-e-Insaf AI Legal Assistant
 *     tags: [Chatbot]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               message:
 *                 type: string
 *               model:
 *                 type: string
 *               temperature:
 *                 type: number
 *               language:
 *                 type: string
 *     responses:
 *       200:
 *         description: AI legal answer with statutory citations
 */
router.post('/', async (req, res) => {
  try {
    const { message, model, temperature, language } = req.body || {};

    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message is required' });
    }

    const result = await askLegalQuestion({
      question: message,
      model: model || 'llama-3.3-70b-versatile',
      temperature: temperature !== undefined ? Number(temperature) : 0.3,
      language: language || 'Auto-Detect'
    });

    return res.json(result);
  } catch (error) {
    console.error('Chat error:', error);
    return res.status(500).json({
      error: 'Failed to process AI chat request',
      details: error.message
    });
  }
});

// GET status endpoint for health check
router.get('/status', (req, res) => {
  res.json({
    status: 'online',
    service: 'Barq-e-Insaf AI Legal Assistant',
    models: ['llama-3.3-70b-versatile', 'qwen/qwen3.8-27b']
  });
});

module.exports = router;
