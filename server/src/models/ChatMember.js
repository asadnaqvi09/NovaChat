const mongoose = require('mongoose');

const ChatMemberSchema = new mongoose.Schema(
  {
    chatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chat',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['admin', 'member'],
      default: 'member',
    },
    unreadCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    pinnedAt: {
      type: Date,
      default: null,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    mutedUntil: {
      type: Date,
      default: null,
    },
    lastReadMessageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      default: null,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    leftAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

ChatMemberSchema.index({ chatId: 1, userId: 1 }, { unique: true });
ChatMemberSchema.index({ userId: 1, leftAt: 1, archivedAt: 1 });
ChatMemberSchema.index({ userId: 1, pinnedAt: -1 });

ChatMemberSchema.methods.toMembershipJSON = function toMembershipJSON() {
  return {
    chatId: this.chatId.toString(),
    userId: this.userId.toString(),
    role: this.role,
    unreadCount: this.unreadCount || 0,
    pinnedAt: this.pinnedAt,
    archivedAt: this.archivedAt,
    mutedUntil: this.mutedUntil,
    isPinned: Boolean(this.pinnedAt),
    isArchived: Boolean(this.archivedAt),
    isMuted: Boolean(this.mutedUntil && this.mutedUntil > new Date()),
    lastReadMessageId: this.lastReadMessageId
      ? this.lastReadMessageId.toString()
      : null,
    joinedAt: this.joinedAt,
  };
};

module.exports =
  mongoose.models.ChatMember || mongoose.model('ChatMember', ChatMemberSchema);
