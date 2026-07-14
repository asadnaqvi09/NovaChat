const mongoose = require('mongoose');
const { hashPhoneNumber } = require('../utils/phone');

const UserSchema = new mongoose.Schema(
  {
    phoneNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    phoneHash: {
      type: String,
      trim: true,
      lowercase: true,
      sparse: true,
      unique: true,
      index: true,
    },
    displayName: {
      type: String,
      trim: true,
      maxlength: 25,
      default: '',
    },
    username: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
    },
    avatarMediaKey: {
      type: String,
      default: null,
    },
    avatarUrl: {
      type: String,
      default: null,
    },
    avatarColor: {
      type: String,
      default: '#22C55E',
    },
    aboutText: {
      type: String,
      maxlength: 140,
      default: 'Hey there! I am using NovaChat.',
    },
    lastSeenAt: {
      type: Date,
      default: null,
    },
    lastSeenVisible: {
      type: Boolean,
      default: true,
    },
    profilePhotoVisible: {
      type: Boolean,
      default: true,
    },
    aboutVisible: {
      type: Boolean,
      default: true,
    },
    readReceiptsEnabled: {
      type: Boolean,
      default: true,
    },
    messagePushEnabled: {
      type: Boolean,
      default: true,
    },
    callPushEnabled: {
      type: Boolean,
      default: true,
    },
    showMessagePreview: {
      type: Boolean,
      default: true,
    },
    isOnline: {
      type: Boolean,
      default: false,
    },
    onboardingCompletedAt: {
      type: Date,
      default: null,
    },
    syncSeq: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true },
);

UserSchema.pre('validate', function ensurePhoneHash() {
  if (this.phoneNumber && (!this.phoneHash || this.isModified('phoneNumber'))) {
    this.phoneHash = hashPhoneNumber(this.phoneNumber);
  }
});

UserSchema.methods.toMeJSON = function toMeJSON() {
  return {
    id: this._id.toString(),
    phoneNumber: this.phoneNumber,
    displayName: this.displayName,
    username: this.username || null,
    avatarMediaKey: this.avatarMediaKey,
    avatarUrl: this.avatarUrl,
    avatarColor: this.avatarColor,
    aboutText: this.aboutText,
    lastSeenAt: this.lastSeenAt,
    lastSeenVisible: this.lastSeenVisible,
    profilePhotoVisible: this.profilePhotoVisible,
    aboutVisible: this.aboutVisible,
    readReceiptsEnabled: this.readReceiptsEnabled,
    messagePushEnabled: this.messagePushEnabled !== false,
    callPushEnabled: this.callPushEnabled !== false,
    showMessagePreview: this.showMessagePreview !== false,
    isOnline: this.isOnline,
    onboardingCompletedAt: this.onboardingCompletedAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

UserSchema.methods.toPublicJSON = function toPublicJSON({ includePrivateFields = false } = {}) {
  if (includePrivateFields) {
    return this.toMeJSON();
  }

  const payload = {
    id: this._id.toString(),
    displayName: this.displayName || 'NovaChat user',
    username: this.username || null,
    avatarColor: this.avatarColor,
    isOnline: this.isOnline,
  };

  if (this.profilePhotoVisible) {
    payload.avatarMediaKey = this.avatarMediaKey;
    payload.avatarUrl = this.avatarUrl;
  } else {
    payload.avatarMediaKey = null;
    payload.avatarUrl = null;
  }

  if (this.aboutVisible) {
    payload.aboutText = this.aboutText;
  } else {
    payload.aboutText = null;
  }

  if (this.lastSeenVisible) {
    payload.lastSeenAt = this.lastSeenAt;
    payload.lastSeenVisible = true;
  } else {
    payload.lastSeenAt = null;
    payload.lastSeenVisible = false;
  }

  return payload;
};

UserSchema.virtual('needsProfileSetup').get(function needsProfileSetup() {
  return !this.onboardingCompletedAt || !this.displayName;
});

module.exports = mongoose.models.User || mongoose.model('User', UserSchema);
