const mongoose = require('mongoose');

const MEDIA_TYPES = ['image', 'voice', 'video', 'doc'];
const MEDIA_STATUSES = ['pending', 'uploaded', 'attached', 'failed'];

const MediaAttachmentSchema = new mongoose.Schema(
  {
    uploaderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    chatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chat',
      default: null,
      index: true,
    },
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      default: null,
      index: true,
    },
    type: {
      type: String,
      enum: MEDIA_TYPES,
      required: true,
    },
    provider: {
      type: String,
      default: 'cloudinary',
    },
    publicId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    secureUrl: {
      type: String,
      required: true,
      trim: true,
    },
    mimeType: {
      type: String,
      default: null,
    },
    bytes: {
      type: Number,
      default: null,
    },
    width: {
      type: Number,
      default: null,
    },
    height: {
      type: Number,
      default: null,
    },
    durationMs: {
      type: Number,
      default: null,
    },
    waveform: {
      type: [Number],
      default: undefined,
    },
    status: {
      type: String,
      enum: MEDIA_STATUSES,
      default: 'uploaded',
      index: true,
    },
  },
  { timestamps: true },
);

MediaAttachmentSchema.index({ uploaderId: 1, publicId: 1 }, { unique: true });

MediaAttachmentSchema.methods.toMediaJSON = function toMediaJSON() {
  return {
    id: this._id.toString(),
    uploaderId: this.uploaderId.toString(),
    chatId: this.chatId ? this.chatId.toString() : null,
    messageId: this.messageId ? this.messageId.toString() : null,
    type: this.type,
    provider: this.provider,
    publicId: this.publicId,
    secureUrl: this.secureUrl,
    mimeType: this.mimeType,
    bytes: this.bytes,
    width: this.width,
    height: this.height,
    durationMs: this.durationMs,
    waveform: this.waveform || [],
    status: this.status,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports =
  mongoose.models.MediaAttachment || mongoose.model('MediaAttachment', MediaAttachmentSchema);
module.exports.MEDIA_TYPES = MEDIA_TYPES;
module.exports.MEDIA_STATUSES = MEDIA_STATUSES;
