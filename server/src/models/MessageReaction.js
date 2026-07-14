const mongoose = require('mongoose');

const MessageReactionSchema = new mongoose.Schema(
  {
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    emoji: {
      type: String,
      required: true,
      trim: true,
      maxlength: 16,
    },
  },
  { timestamps: true },
);

MessageReactionSchema.index({ messageId: 1, userId: 1 }, { unique: true });
MessageReactionSchema.index({ messageId: 1, emoji: 1 });

module.exports =
  mongoose.models.MessageReaction ||
  mongoose.model('MessageReaction', MessageReactionSchema);
