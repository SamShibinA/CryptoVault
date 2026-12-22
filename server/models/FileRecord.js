import mongoose from 'mongoose';

const wrappedKeySchema = new mongoose.Schema(
  {
    ciphertext: { type: String, required: true },
    nonce: { type: String, required: true },
    authTag: { type: String, required: true },
    algorithm: { type: String, default: 'aes-256-gcm' },
    keyVersion: { type: String, default: 'env-v1' },
  },
  { _id: false }
);

const fileSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    fileExtension: {
      type: String,
      default: '',
      lowercase: true,
      trim: true,
    },
    mimeType: {
      type: String,
      default: 'application/octet-stream',
    },
    sizeBytes: {
      type: Number,
      default: 0,
      min: 0,
    },
    encryptedSizeBytes: {
      type: Number,
      default: 0,
      min: 0,
    },
    isEncrypted: {
      type: Boolean,
      default: true,
    },
    encryptionAlgorithm: {
      type: String,
      default: 'aes-256-gcm',
    },
    nonce: {
      type: String,
      select: false,
    },
    authTag: {
      type: String,
      select: false,
    },
    wrappedKey: {
      type: wrappedKeySchema,
      select: false,
    },
    cloudinaryPublicId: {
      type: String,
      default: '',
    },
    cloudinaryUrl: {
      type: String,
      default: '',
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
    lastEditedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    lastEditedAt: {
      type: Date,
      default: null,
    },
    sharedWith: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
        permission: {
          type: String,
          enum: ['view', 'download', 'manage'],
          default: 'view',
        },
        sharedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
  },
  {
    timestamps: true,
  }
);

fileSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id,
    _id: this._id,
    owner: this.owner,
    originalName: this.originalName,
    fileExtension: this.fileExtension,
    mimeType: this.mimeType,
    sizeBytes: this.sizeBytes,
    encryptedSizeBytes: this.encryptedSizeBytes,
    isEncrypted: this.isEncrypted,
    encryptionAlgorithm: this.encryptionAlgorithm,
    cloudinaryPublicId: this.cloudinaryPublicId,
    uploadedAt: this.uploadedAt,
    version: this.version || 1,
    lastEditedBy: this.lastEditedBy,
    lastEditedAt: this.lastEditedAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
    sharedWith: this.sharedWith,
  };
};

const FileRecord = mongoose.model('FileRecord', fileSchema);

export default FileRecord;
