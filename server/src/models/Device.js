const mongoose = require('mongoose');

const DeviceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    platform: {
      type: String,
      enum: ['ios', 'android', 'web', 'unknown'],
      default: 'unknown',
    },
    pushToken: {
      type: String,
      default: null,
    },
    appVersion: {
      type: String,
      default: null,
    },
    deviceName: {
      type: String,
      default: null,
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

DeviceSchema.index({ userId: 1, revokedAt: 1 });

DeviceSchema.methods.toSessionJSON = function toSessionJSON(isCurrent = false) {
  return {
    id: this._id.toString(),
    platform: this.platform,
    deviceName: this.deviceName,
    appVersion: this.appVersion,
    lastActiveAt: this.lastActiveAt,
    createdAt: this.createdAt,
    isCurrent,
  };
};

module.exports = mongoose.models.Device || mongoose.model('Device', DeviceSchema);
