const mongoose = require('mongoose');

const SignedPreKeySchema = new mongoose.Schema(
  {
    keyId: { type: Number, required: true },
    publicKey: { type: String, required: true, trim: true, maxlength: 128 },
    signature: { type: String, required: true, trim: true, maxlength: 256 },
  },
  { _id: false },
);

const OneTimePreKeySchema = new mongoose.Schema(
  {
    keyId: { type: Number, required: true },
    publicKey: { type: String, required: true, trim: true, maxlength: 128 },
  },
  { _id: false },
);

const DeviceKeySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    deviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Device',
      required: true,
    },
    identityKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
    },
    signingKey: {
      type: String,
      trim: true,
      maxlength: 128,
      default: null,
    },
    signedPreKey: {
      type: SignedPreKeySchema,
      required: true,
    },
    oneTimePreKeys: {
      type: [OneTimePreKeySchema],
      default: [],
    },
    registrationId: {
      type: Number,
      required: true,
      min: 1,
      max: 16380,
    },
  },
  { timestamps: true },
);

DeviceKeySchema.index({ userId: 1, deviceId: 1 }, { unique: true });
DeviceKeySchema.index({ userId: 1, updatedAt: -1 });

DeviceKeySchema.methods.toPublicBundleJSON = function toPublicBundleJSON(oneTimePreKey = null) {
  return {
    userId: this.userId.toString(),
    deviceId: this.deviceId.toString(),
    identityKey: this.identityKey,
    signingKey: this.signingKey || null,
    signedPreKey: {
      keyId: this.signedPreKey.keyId,
      publicKey: this.signedPreKey.publicKey,
      signature: this.signedPreKey.signature,
    },
    oneTimePreKey: oneTimePreKey
      ? {
          keyId: oneTimePreKey.keyId,
          publicKey: oneTimePreKey.publicKey,
        }
      : null,
    registrationId: this.registrationId,
    oneTimePreKeyCount: Array.isArray(this.oneTimePreKeys) ? this.oneTimePreKeys.length : 0,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.models.DeviceKey || mongoose.model('DeviceKey', DeviceKeySchema);
