const mongoose = require('mongoose');

const ChatSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['direct', 'group'],
      required: true,
      index: true,
    },
    directKey: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
      index: true,
    },
    lastMessageAt: {
      type: Date,
      default: null,
      index: true,
    },
    lastMessagePreview: {
      type: String,
      default: '',
      maxlength: 200,
    },
    lastMessageSenderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    group: {
      name: { type: String, trim: true, maxlength: 60 },
      description: { type: String, trim: true, maxlength: 200 },
      iconMediaKey: { type: String, default: null },
      iconUrl: { type: String, default: null },
      adminsOnlyMessaging: { type: Boolean, default: false },
      adminsOnlyEditInfo: { type: Boolean, default: false },
      createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    },
  },
  { timestamps: true },
);

ChatSchema.statics.buildDirectKey = function buildDirectKey(userIdA, userIdB) {
  const a = String(userIdA);
  const b = String(userIdB);
  return a < b ? `${a}_${b}` : `${b}_${a}`;
};

ChatSchema.methods.toJSONBase = function toJSONBase() {
  return {
    id: this._id.toString(),
    type: this.type,
    lastMessageAt: this.lastMessageAt,
    lastMessagePreview: this.lastMessagePreview || '',
    lastMessageSenderId: this.lastMessageSenderId
      ? this.lastMessageSenderId.toString()
      : null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.models.Chat || mongoose.model('Chat', ChatSchema);
