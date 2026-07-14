const mongoose = require('mongoose');
const { CALL_TYPES, CALL_SCOPES, CALL_STATUS } = require('../modules/calls/calls.constants');

const CallSchema = new mongoose.Schema(
  {
    chatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chat',
      required: true,
      index: true,
    },
    initiatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: CALL_TYPES,
      required: true,
    },
    scope: {
      type: String,
      enum: CALL_SCOPES,
      required: true,
    },
    status: {
      type: String,
      enum: CALL_STATUS,
      default: 'ringing',
      index: true,
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    connectedAt: {
      type: Date,
      default: null,
    },
    endedAt: {
      type: Date,
      default: null,
    },
    endReason: {
      type: String,
      default: null,
      trim: true,
      maxlength: 64,
    },
  },
  { timestamps: true },
);

CallSchema.index({ initiatorId: 1, createdAt: -1 });
CallSchema.index({ chatId: 1, createdAt: -1 });

CallSchema.methods.toCallJSON = function toCallJSON(extra = {}) {
  return {
    id: this._id.toString(),
    chatId: this.chatId.toString(),
    initiatorId: this.initiatorId.toString(),
    type: this.type,
    scope: this.scope,
    status: this.status,
    startedAt: this.startedAt,
    connectedAt: this.connectedAt,
    endedAt: this.endedAt,
    endReason: this.endReason,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
    ...extra,
  };
};

module.exports = mongoose.models.Call || mongoose.model('Call', CallSchema);
