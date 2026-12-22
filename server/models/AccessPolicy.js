import mongoose from 'mongoose';

const accessPolicySchema = new mongoose.Schema(
  {
    file: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FileRecord',
      required: true,
      index: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    canRead: {
      type: Boolean,
      default: true,
    },
    canDownload: {
      type: Boolean,
      default: false,
    },
    canWrite: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

accessPolicySchema.index({ file: 1, recipient: 1 }, { unique: true });

accessPolicySchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id,
    _id: this._id,
    file: this.file,
    owner: this.owner,
    recipient: this.recipient,
    canRead: Boolean(this.canRead),
    canDownload: Boolean(this.canDownload),
    canWrite: Boolean(this.canWrite),
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const AccessPolicy = mongoose.model('AccessPolicy', accessPolicySchema);

export default AccessPolicy;

