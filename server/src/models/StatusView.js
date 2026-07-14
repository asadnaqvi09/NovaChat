const mongoose = require('mongoose');

const StatusViewSchema = new mongoose.Schema(
  {
    statusId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StatusUpdate',
      required: true,
      index: true,
    },
    viewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    viewedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true },
);

StatusViewSchema.index({ statusId: 1, viewerId: 1 }, { unique: true });
StatusViewSchema.index({ viewerId: 1, statusId: 1 });

StatusViewSchema.methods.toViewJSON = function toViewJSON(user = null) {
  return {
    id: this._id.toString(),
    statusId: this.statusId.toString(),
    viewerId: this.viewerId.toString(),
    viewedAt: this.viewedAt || this.createdAt,
    user: user || null,
  };
};

module.exports =
  mongoose.models.StatusView || mongoose.model('StatusView', StatusViewSchema);
