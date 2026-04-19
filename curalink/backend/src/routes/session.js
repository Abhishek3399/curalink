const express = require('express');
const router = express.Router();
const Conversation = require('../models/Conversation');

// Get session summary stats
router.get('/stats', async (req, res) => {
  try {
    const total = await Conversation.countDocuments({ isActive: true });
    const recent = await Conversation.find({ isActive: true })
      .sort({ updatedAt: -1 })
      .limit(5)
      .select('sessionId title userContext updatedAt');
    res.json({ total, recent });
  } catch (err) {
    // If MongoDB is not connected
    res.json({ total: 0, recent: [] });
  }
});

module.exports = router;
