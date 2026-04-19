const { v4: uuidv4 } = require('uuid');
const { processResearchQuery } = require('../services/researchOrchestrator');
const Conversation = require('../models/Conversation');

/**
 * POST /api/chat/message
 * Main entry point for all user messages.
 * Handles both structured input and natural language queries.
 */
async function sendMessage(req, res) {
  try {
    const {
      message,           // Natural language query
      sessionId,         // Conversation session ID
      // Structured input fields
      disease,
      intent,
      patientName,
      location,
    } = req.body;

    if (!message && !disease) {
      return res.status(400).json({ error: 'Message or disease context is required.' });
    }

    // Resolve or create session
    const sid = sessionId || uuidv4();

    // Load conversation from DB (or create new)
    let conversation = await getOrCreateConversation(sid, {
      patientName,
      disease,
      location,
    });

    // Build conversation history for LLM context
    const conversationHistory = conversation.messages
      .slice(-10) // last 5 turns (10 messages)
      .map((m) => ({ role: m.role, content: m.content }));

    // Extract session context for follow-up intelligence
    const sessionContext = {
      disease: conversation.userContext?.disease || disease || '',
      location: conversation.userContext?.location || location || '',
      additionalContext: conversation.userContext?.additionalContext || '',
    };

    // Update user context if new info provided
    if (disease || patientName || location) {
      conversation.userContext = {
        patientName: patientName || conversation.userContext?.patientName || '',
        disease: disease || conversation.userContext?.disease || '',
        location: location || conversation.userContext?.location || '',
        additionalContext: conversation.userContext?.additionalContext || '',
      };
    }

    // Add user message to history
    conversation.messages.push({
      role: 'user',
      content: message || `${disease}${intent ? ': ' + intent : ''}`,
    });

    // Run the research pipeline
    const startTime = Date.now();
    const result = await processResearchQuery({
      userQuery: message || `${intent || ''} ${disease || ''}`.trim(),
      disease: disease || sessionContext.disease,
      intent: intent || '',
      location: location || sessionContext.location,
      patientName: patientName || conversation.userContext?.patientName,
      conversationHistory,
      sessionContext,
    });

    // Add assistant response to conversation
    conversation.messages.push({
      role: 'assistant',
      content: result.response.text,
      metadata: {
        disease: result.query.disease,
        intent: result.query.intent,
        queryExpanded: result.query.expanded,
        publicationsCount: result.research.publications.length,
        trialsCount: result.research.trials.length,
        processingTimeMs: Date.now() - startTime,
      },
    });

    // Update conversation title if first message
    if (conversation.messages.length <= 2) {
      conversation.title = generateTitle(message || disease, result.query.disease);
    }

    // Save conversation
    try {
      await conversation.save();
    } catch (saveErr) {
      console.warn('[Chat] Could not save conversation:', saveErr.message);
    }

    return res.json({
      sessionId: sid,
      conversationTitle: conversation.title,
      ...result,
    });
  } catch (err) {
    console.error('[Chat] Error:', err);
    return res.status(500).json({
      error: 'Failed to process query',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined,
    });
  }
}

/**
 * GET /api/chat/session/:sessionId
 * Retrieve full conversation history.
 */
async function getSession(req, res) {
  try {
    const { sessionId } = req.params;
    const conversation = await Conversation.findOne({ sessionId });

    if (!conversation) {
      return res.status(404).json({ error: 'Session not found' });
    }

    return res.json({
      sessionId,
      title: conversation.title,
      userContext: conversation.userContext,
      messages: conversation.messages,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    });
  } catch (err) {
    console.error('[Chat] getSession error:', err);
    return res.status(500).json({ error: 'Failed to retrieve session' });
  }
}

/**
 * GET /api/chat/sessions
 * List all sessions (paginated).
 */
async function listSessions(req, res) {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;

    const sessions = await Conversation.find({ isActive: true })
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('sessionId title userContext createdAt updatedAt messages')
      .lean();

    const formatted = sessions.map((s) => ({
      sessionId: s.sessionId,
      title: s.title,
      disease: s.userContext?.disease || '',
      messageCount: s.messages?.length || 0,
      lastMessage: s.messages?.slice(-1)[0]?.content?.slice(0, 100) || '',
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));

    return res.json({ sessions: formatted, page, total: formatted.length });
  } catch (err) {
    console.error('[Chat] listSessions error:', err);
    return res.status(500).json({ error: 'Failed to list sessions' });
  }
}

/**
 * DELETE /api/chat/session/:sessionId
 * Soft-delete a conversation.
 */
async function deleteSession(req, res) {
  try {
    const { sessionId } = req.params;
    await Conversation.findOneAndUpdate({ sessionId }, { isActive: false });
    return res.json({ success: true, message: 'Session deleted' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete session' });
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function getOrCreateConversation(sessionId, context) {
  let conversation = null;

  try {
    conversation = await Conversation.findOne({ sessionId });
  } catch {
    // MongoDB not available - create in-memory
  }

  if (!conversation) {
    conversation = new Conversation({
      sessionId,
      userContext: {
        patientName: context.patientName || '',
        disease: context.disease || '',
        location: context.location || '',
      },
      messages: [],
      title: 'New Conversation',
    });
  }

  return conversation;
}

function generateTitle(message, disease) {
  if (disease) {
    return `${disease.charAt(0).toUpperCase() + disease.slice(1)} Research`;
  }
  if (message) {
    return message.slice(0, 50) + (message.length > 50 ? '...' : '');
  }
  return 'Medical Research Query';
}

module.exports = { sendMessage, getSession, listSessions, deleteSession };
