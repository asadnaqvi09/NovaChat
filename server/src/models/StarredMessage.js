const mongoose = require('mongoose');

const StarredMessageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      required: true,
      index: true,
    },
    chatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chat',
      required: true,
      index: true,
    },
    starredAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true },
);

StarredMessageSchema.index({ userId: 1, messageId: 1 }, { unique: true });
StarredMessageSchema.index({ userId: 1, starredAt: -1 });

module.exports =
  mongoose.models.StarredMessage || mongoose.model('StarredMessage', StarredMessageSchema);
