const mongoose = require('mongoose');

const SYNC_ENTITY_TYPES = ['chat', 'message', 'user'];

const SyncEventSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    entityType: {
      type: String,
      enum: SYNC_ENTITY_TYPES,
      required: true,
    },
    entityId: {
      type: String,
      required: true,
      trim: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    seq: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  { timestamps: true },
);

SyncEventSchema.index({ userId: 1, seq: 1 }, { unique: true });

SyncEventSchema.methods.toSyncJSON = function toSyncJSON() {
  return {
    id: this._id.toString(),
    userId: this.userId.toString(),
    entityType: this.entityType,
    entityId: this.entityId,
    action: this.action,
    payload: this.payload || {},
    seq: this.seq,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.models.SyncEvent || mongoose.model('SyncEvent', SyncEventSchema);
module.exports.SYNC_ENTITY_TYPES = SYNC_ENTITY_TYPES;
