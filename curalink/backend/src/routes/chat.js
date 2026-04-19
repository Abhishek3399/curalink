const express = require('express');
const router = express.Router();
const { sendMessage, getSession, listSessions, deleteSession } = require('../controllers/chatController');

router.post('/message', sendMessage);
router.get('/sessions', listSessions);
router.get('/session/:sessionId', getSession);
router.delete('/session/:sessionId', deleteSession);

module.exports = router;
