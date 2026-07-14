const mongoose = require('mongoose');

const ContactSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    contactUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    rawPhoneHash: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    localName: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    isFavorite: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

ContactSchema.index({ ownerId: 1, rawPhoneHash: 1 }, { unique: true });
ContactSchema.index({ ownerId: 1, contactUserId: 1 });

ContactSchema.methods.toListJSON = function toListJSON(userPayload = null) {
  return {
    id: this._id.toString(),
    ownerId: this.ownerId.toString(),
    contactUserId: this.contactUserId ? this.contactUserId.toString() : null,
    rawPhoneHash: this.rawPhoneHash,
    localName: this.localName || '',
    isFavorite: Boolean(this.isFavorite),
    user: userPayload,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.models.Contact || mongoose.model('Contact', ContactSchema);
