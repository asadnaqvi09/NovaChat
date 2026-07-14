const mongoose = require('mongoose');

const GroupInviteLinkSchema = new mongoose.Schema(
  {
    chatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chat',
      required: true,
      index: true,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 64,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    maxUses: {
      type: Number,
      default: null,
      min: 1,
    },
    useCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true },
);

GroupInviteLinkSchema.index({ chatId: 1, revokedAt: 1 });

GroupInviteLinkSchema.methods.toInviteJSON = function toInviteJSON() {
  return {
    id: this._id.toString(),
    chatId: this.chatId.toString(),
    code: this.code,
    createdBy: this.createdBy.toString(),
    expiresAt: this.expiresAt,
    revokedAt: this.revokedAt,
    maxUses: this.maxUses,
    useCount: this.useCount || 0,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

GroupInviteLinkSchema.methods.isUsable = function isUsable() {
  if (this.revokedAt) return false;
  if (this.expiresAt && this.expiresAt < new Date()) return false;
  if (this.maxUses != null && this.useCount >= this.maxUses) return false;
  return true;
};

module.exports =
  mongoose.models.GroupInviteLink ||
  mongoose.model('GroupInviteLink', GroupInviteLinkSchema);
