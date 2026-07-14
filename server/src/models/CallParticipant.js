const mongoose = require('mongoose');
const { PARTICIPANT_STATUS } = require('../modules/calls/calls.constants');

const CallParticipantSchema = new mongoose.Schema(
  {
    callId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Call',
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
      enum: ['caller', 'callee', 'participant'],
      default: 'participant',
    },
    status: {
      type: String,
      enum: PARTICIPANT_STATUS,
      default: 'invited',
    },
    deviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Device',
      default: null,
    },
    joinedAt: {
      type: Date,
      default: null,
    },
    leftAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

CallParticipantSchema.index({ callId: 1, userId: 1 }, { unique: true });
CallParticipantSchema.index({ userId: 1, createdAt: -1 });

CallParticipantSchema.methods.toParticipantJSON = function toParticipantJSON(user = null) {
  return {
    id: this._id.toString(),
    callId: this.callId.toString(),
    userId: this.userId.toString(),
    role: this.role,
    status: this.status,
    deviceId: this.deviceId ? this.deviceId.toString() : null,
    joinedAt: this.joinedAt,
    leftAt: this.leftAt,
    user: user || null,
  };
};

module.exports =
  mongoose.models.CallParticipant || mongoose.model('CallParticipant', CallParticipantSchema);
