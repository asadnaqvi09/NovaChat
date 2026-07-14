const mongoose = require('mongoose');

const STATUS_TYPES = ['text', 'image'];
const STATUS_PRIVACY = ['contacts', 'everyone', 'nobody'];

const StatusUpdateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: STATUS_TYPES,
      required: true,
    },
    text: {
      type: String,
      default: '',
      trim: true,
      maxlength: 700,
    },
    backgroundColor: {
      type: String,
      default: '#16A34A',
      trim: true,
      maxlength: 32,
    },
    mediaAttachmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MediaAttachment',
      default: null,
    },
    mediaUrl: {
      type: String,
      default: null,
    },
    privacy: {
      type: String,
      enum: STATUS_PRIVACY,
      default: 'contacts',
      index: true,
    },
    allowUserIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    excludeUserIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
    viewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true },
);

StatusUpdateSchema.index({ userId: 1, expiresAt: 1, deletedAt: 1 });
StatusUpdateSchema.index({ expiresAt: 1, deletedAt: 1 });

StatusUpdateSchema.methods.toStatusJSON = function toStatusJSON({
  viewedByMe = false,
  viewerCount = null,
} = {}) {
  return {
    id: this._id.toString(),
    userId: this.userId.toString(),
    type: this.type,
    text: this.text || '',
    backgroundColor: this.backgroundColor || '#16A34A',
    mediaAttachmentId: this.mediaAttachmentId
      ? this.mediaAttachmentId.toString()
      : null,
    mediaUrl: this.mediaUrl || null,
    privacy: this.privacy || 'contacts',
    expiresAt: this.expiresAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
    viewCount: typeof viewerCount === 'number' ? viewerCount : this.viewCount || 0,
    viewedByMe: Boolean(viewedByMe),
  };
};

module.exports =
  mongoose.models.StatusUpdate || mongoose.model('StatusUpdate', StatusUpdateSchema);
module.exports.STATUS_TYPES = STATUS_TYPES;
module.exports.STATUS_PRIVACY = STATUS_PRIVACY;
module.exports.STATUS_TTL_MS = 24 * 60 * 60 * 1000;
