const mongoose = require('mongoose');

const MESSAGE_STATES = ['sent', 'delivered', 'seen'];

const MessageStatusSchema = new mongoose.Schema(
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
    state: {
      type: String,
      enum: MESSAGE_STATES,
      default: 'sent',
    },
  },
  { timestamps: true },
);

MessageStatusSchema.index({ messageId: 1, userId: 1 }, { unique: true });
MessageStatusSchema.index({ userId: 1, state: 1 });

MessageStatusSchema.statics.stateRank = function stateRank(state) {
  if (state === 'seen') return 3;
  if (state === 'delivered') return 2;
  return 1;
};

module.exports =
  mongoose.models.MessageStatus || mongoose.model('MessageStatus', MessageStatusSchema);
module.exports.MESSAGE_STATES = MESSAGE_STATES;
