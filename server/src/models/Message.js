const mongoose = require('mongoose');
const { MESSAGE_TYPES } = require('../constants/messageTypes');

const MessageSchema = new mongoose.Schema(
  {
    chatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chat',
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    clientMessageId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    type: {
      type: String,
      enum: MESSAGE_TYPES,
      default: 'text',
    },
    ciphertext: {
      type: String,
      default: null,
    },
    plaintextPreview: {
      type: String,
      default: '',
      maxlength: 2000,
    },
    replyToMessageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      default: null,
    },
    forwardedFromMessageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedForEveryone: {
      type: Boolean,
      default: false,
    },
    deletedForUserIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
  },
  { timestamps: true },
);

MessageSchema.index({ chatId: 1, createdAt: -1 });
MessageSchema.index(
  { chatId: 1, senderId: 1, clientMessageId: 1 },
  { unique: true },
);

MessageSchema.methods.toMessageJSON = function toMessageJSON({
  statusForViewer = null,
  myStatus = null,
  replyTo = null,
  reactions = [],
  isStarred = false,
} = {}) {
  const isDeleted = Boolean(this.deletedForEveryone);
  return {
    id: this._id.toString(),
    chatId: this.chatId.toString(),
    senderId: this.senderId.toString(),
    clientMessageId: this.clientMessageId,
    type: this.type,
    text: isDeleted ? '' : this.plaintextPreview || '',
    ciphertext: isDeleted ? null : this.ciphertext,
    plaintextPreview: isDeleted ? '' : this.plaintextPreview || '',
    replyToMessageId: this.replyToMessageId ? this.replyToMessageId.toString() : null,
    replyTo,
    forwardedFromMessageId: this.forwardedFromMessageId
      ? this.forwardedFromMessageId.toString()
      : null,
    metadata: this.metadata || {},
    deletedAt: this.deletedAt,
    deletedForEveryone: Boolean(this.deletedForEveryone),
    reactions,
    isStarred: Boolean(isStarred),
    status: statusForViewer || myStatus || 'sent',
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.models.Message || mongoose.model('Message', MessageSchema);
