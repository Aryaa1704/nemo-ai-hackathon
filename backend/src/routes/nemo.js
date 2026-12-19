const express = require('express');
const multer = require('multer');
const prisma = require('../db');
const { authMiddleware } = require('../middleware/auth');
const nemoAI = require('../services/nemoAI');

const router = express.Router();

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

router.use(authMiddleware);

function buildConversationTitle(message) {
  const cleaned = String(message || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'New Chat';
  return cleaned.length > 42 ? `${cleaned.slice(0, 39)}...` : cleaned;
}

function formatMessage(msg) {
  let actionTaken = null;
  if (msg.actionTaken) {
    try {
      actionTaken = JSON.parse(msg.actionTaken);
    } catch {
      actionTaken = msg.actionTaken;
    }
  }
  return {
    id: msg.id,
    conversationId: msg.conversationId,
    role: msg.role,
    content: msg.content,
    expression: msg.expression || null,
    actionTaken,
    createdAt: msg.createdAt,
  };
}

// GET /api/nemo/conversations
router.get('/conversations', async (req, res) => {
  try {
    const conversations = await prisma.conversation.findMany({
      where: { userId: req.userId },
      orderBy: { updatedAt: 'desc' },
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { content: true, role: true, createdAt: true },
        },
        _count: { select: { messages: true } },
      },
    });

    const formatted = conversations.map((c) => ({
      id: c.id,
      title: c.title,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      messageCount: c._count.messages,
      lastMessage: c.messages[0] || null,
    }));

    return res.json({ conversations: formatted });
  } catch (err) {
    console.error('[NemoRoute] GET /conversations error:', err);
    return res.status(500).json({ error: 'Failed to load conversations' });
  }
});

// POST /api/nemo/conversations
router.post('/conversations', async (req, res) => {
  try {
    const title = req.body?.title ? String(req.body.title).trim().slice(0, 80) : 'New Chat';
    const conversation = await prisma.conversation.create({
      data: {
        userId: req.userId,
        title: title || 'New Chat',
      },
    });
    return res.status(201).json({ conversation });
  } catch (err) {
    console.error('[NemoRoute] POST /conversations error:', err);
    return res.status(500).json({ error: 'Failed to create conversation' });
  }
});

// GET /api/nemo/conversations/:id
router.get('/conversations/:id', async (req, res) => {
  try {
    const conversation = await prisma.conversation.findFirst({
      where: { id: req.params.id, userId: req.userId },
    });

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    const messages = await prisma.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: 'asc' },
    });

    return res.json({
      conversation,
      messages: messages.map(formatMessage),
    });
  } catch (err) {
    console.error('[NemoRoute] GET /conversations/:id error:', err);
    return res.status(500).json({ error: 'Failed to fetch conversation' });
  }
});

// DELETE /api/nemo/conversations/:id
router.delete('/conversations/:id', async (req, res) => {
  try {
    const conversation = await prisma.conversation.findFirst({
      where: { id: req.params.id, userId: req.userId },
    });

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    await prisma.conversation.delete({ where: { id: conversation.id } });
    return res.json({ ok: true });
  } catch (err) {
    console.error('[NemoRoute] DELETE /conversations/:id error:', err);
    return res.status(500).json({ error: 'Failed to delete conversation' });
  }
});

// POST /api/nemo/chat
router.post('/chat', async (req, res) => {
  try {
    const { conversationId, message, voiceMode } = req.body || {};
    const trimmedMessage = typeof message === 'string' ? message.trim() : '';

    if (!trimmedMessage) {
      return res.status(400).json({ error: 'Message is required' });
    }

    let conversation = null;
    if (conversationId) {
      conversation = await prisma.conversation.findFirst({
        where: { id: String(conversationId), userId: req.userId },
      });
      if (!conversation) {
        return res.status(404).json({ error: 'Conversation not found' });
      }
    } else {
      conversation = await prisma.conversation.create({
        data: {
          userId: req.userId,
          title: buildConversationTitle(trimmedMessage),
        },
      });
    }

    const history = await prisma.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: 'asc' },
      take: 16,
      select: { role: true, content: true },
    });

    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'user',
        content: trimmedMessage,
      },
    });

    const aiResponse = await nemoAI.chat({
      userId: req.userId,
      message: trimmedMessage,
      history,
      voiceMode: Boolean(voiceMode),
    });

    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'assistant',
        content: aiResponse.reply,
        expression: aiResponse.expression,
        actionTaken: aiResponse.actionTaken ? JSON.stringify(aiResponse.actionTaken) : null,
      },
    });

    await prisma.conversation.update({
      where: { id: conversation.id },
      data: {
        updatedAt: new Date(),
        ...(conversation.title === 'New Chat' ? { title: buildConversationTitle(trimmedMessage) } : {}),
      },
    });

    return res.json({
      conversationId: conversation.id,
      reply: aiResponse.reply,
      expression: aiResponse.expression,
      actionTaken: aiResponse.actionTaken || undefined,
      updatedDashboard: Boolean(aiResponse.updatedDashboard),
    });
  } catch (err) {
    console.error('[NemoRoute] POST /chat error:', err);
    return res.status(500).json({ error: 'Failed to process Nemo chat message' });
  }
});

// POST /api/nemo/transcribe
router.post('/transcribe', (req, res, next) => {
  audioUpload.single('audio')(req, res, (err) => {
    if (err) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({ error: err.message || 'Invalid audio upload' });
    }
    return next();
  });
}, async (req, res) => {
  try {
    if (!req.file || !req.file.buffer || req.file.buffer.length === 0) {
      return res.status(400).json({ error: 'Audio file is required' });
    }

    const result = await nemoAI.transcribeAudio(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype
    );
    return res.json(result);
  } catch (err) {
    console.error('[NemoRoute] POST /transcribe error:', err);
    return res.status(500).json({ error: 'Failed to transcribe audio' });
  }
});

// POST /api/nemo/onboarding-voice
router.post('/onboarding-voice', async (req, res) => {
  try {
    const { step = 'name', transcript = '', currentData = {} } = req.body || {};
    const result = await nemoAI.processVoiceOnboarding({
      step: String(step || 'name'),
      transcript: String(transcript || ''),
      currentData: currentData && typeof currentData === 'object' ? currentData : {},
    });

    return res.json(result);
  } catch (err) {
    console.error('[NemoRoute] POST /onboarding-voice error:', err);
    return res.status(500).json({ error: 'Failed to process voice onboarding' });
  }
});

module.exports = router;
