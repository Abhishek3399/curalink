const mongoose = require('mongoose');

// Message schema (embedded in conversation)
const MessageSchema = new mongoose.Schema({
  role: {
    type: String,
    enum: ['user', 'assistant', 'system'],
    required: true,
  },
  content: {
    type: String,
    required: true,
  },
  metadata: {
    disease: String,
    intent: String,
    queryExpanded: String,
    publicationsCount: Number,
    trialsCount: Number,
    processingTimeMs: Number,
  },
  timestamp: {
    type: Date,
    default: Date.now,
  },
});

// Research result schema (for caching retrieved research per session)
const ResearchCacheSchema = new mongoose.Schema({
  query: String,
  publications: [mongoose.Schema.Types.Mixed],
  trials: [mongoose.Schema.Types.Mixed],
  fetchedAt: {
    type: Date,
    default: Date.now,
  },
});

// Main conversation/session schema
const ConversationSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    // User profile context (persists across conversation)
    userContext: {
      patientName: { type: String, default: '' },
      disease: { type: String, default: '' },
      location: { type: String, default: '' },
      additionalContext: { type: String, default: '' },
    },
    messages: [MessageSchema],
    researchCache: [ResearchCacheSchema],
    title: {
      type: String,
      default: 'New Conversation',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    totalTokensUsed: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for performance
ConversationSchema.index({ sessionId: 1, createdAt: -1 });
ConversationSchema.index({ 'userContext.disease': 1 });

module.exports = mongoose.model('Conversation', ConversationSchema);
