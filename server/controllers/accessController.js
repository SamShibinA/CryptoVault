import mongoose from 'mongoose';
import AccessPolicy from '../models/AccessPolicy.js';
import FileRecord from '../models/FileRecord.js';
import User from '../models/User.js';
import { isFileOwner } from '../utils/filePermissions.js';
import { isValidEmail } from '../utils/validators.js';
import { recordAuditLog } from '../services/auditLogService.js';

/**
 * GET /api/access/file/:fileId
 * Owner only: returns file ownership info and all active AccessPolicy records for the file.
 */
export const getFilePolicies = async (req, res, next) => {
  try {
    const { fileId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(fileId)) {
      return res.status(400).json({ status: 'error', message: 'Invalid file ID.' });
    }

    const file = await FileRecord.findById(fileId)
      .populate('owner', 'fullName email avatar')
      .select('owner originalName fileExtension mimeType sizeBytes isEncrypted encryptionAlgorithm uploadedAt');

    if (!file) {
      return res.status(404).json({ status: 'error', message: 'File not found.' });
    }

    if (!isFileOwner(file, req.user._id)) {
      await recordAuditLog({
        userId: req.user._id,
        actorEmail: req.user.email,
        action: 'Unauthorized access attempt',
        category: 'security',
        status: 'failure',
        fileId: file._id,
        fileOwnerId: file.owner?._id || file.owner,
        fileName: file.originalName,
        description: `Non-owner blocked from viewing sharing policies for ${file.originalName}.`,
        req,
      });
      return res.status(403).json({
        status: 'error',
        message: 'Only the file owner can view or manage sharing permissions.',
      });
    }

    const policies = await AccessPolicy.find({ file: file._id })
      .sort({ createdAt: -1 })
      .populate('recipient', 'fullName email avatar');

    return res.status(200).json({
      status: 'success',
      file: {
        ...file.toSafeObject(),
        isOwner: true,
      },
      policies: policies.map((p) => p.toSafeObject()),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/access/share
 * Owner only: shares a file with a registered CryptoVault user by email.
 * Body: { fileId, recipientEmail, canRead, canDownload, canWrite }
 */
export const shareFile = async (req, res, next) => {
  try {
    const { fileId, recipientEmail, canRead = true, canDownload = false, canWrite = false } = req.body;

    if (!mongoose.Types.ObjectId.isValid(fileId)) {
      return res.status(400).json({ status: 'error', message: 'Please select a valid file.' });
    }

    if (!isValidEmail(recipientEmail)) {
      return res.status(400).json({
        status: 'error',
        message: 'Please enter a valid recipient email address.',
      });
    }

    if (!canRead && !canDownload && !canWrite) {
      return res.status(400).json({
        status: 'error',
        message: 'Select at least one permission (Read, Download, or Write).',
      });
    }

    const file = await FileRecord.findById(fileId);
    if (!file) {
      return res.status(404).json({ status: 'error', message: 'File not found.' });
    }

    if (!isFileOwner(file, req.user._id)) {
      return res.status(403).json({
        status: 'error',
        message: 'Only the file owner can share this file.',
      });
    }

    const normalizedEmail = recipientEmail.trim().toLowerCase();
    const recipient = await User.findOne({ email: normalizedEmail }).select('fullName email avatar');

    if (!recipient) {
      return res.status(404).json({
        status: 'error',
        message: `No registered CryptoVault user found with email ${normalizedEmail}.`,
      });
    }

    if (recipient._id.toString() === req.user._id.toString()) {
      return res.status(400).json({
        status: 'error',
        message: 'You already own this file and have full privileges.',
      });
    }

    const existing = await AccessPolicy.findOne({ file: file._id, recipient: recipient._id });
    let policy;
    let isUpdate = false;

    if (existing) {
      existing.canRead = Boolean(canRead);
      existing.canDownload = Boolean(canDownload);
      existing.canWrite = Boolean(canWrite);
      await existing.save();
      policy = existing;
      isUpdate = true;
    } else {
      policy = await AccessPolicy.create({
        file: file._id,
        owner: req.user._id,
        recipient: recipient._id,
        canRead: Boolean(canRead),
        canDownload: Boolean(canDownload),
        canWrite: Boolean(canWrite),
      });
    }

    await policy.populate('recipient', 'fullName email avatar');

    const grantedLabels = [
      policy.canRead ? 'Read' : null,
      policy.canDownload ? 'Download' : null,
      policy.canWrite ? 'Write' : null,
    ].filter(Boolean);

    await recordAuditLog({
      userId: req.user._id,
      actorEmail: req.user.email,
      action: isUpdate ? 'Permission update' : 'File sharing',
      category: 'access',
      status: 'success',
      fileId: file._id,
      fileOwnerId: req.user._id,
      fileName: file.originalName,
      description: `${file.originalName} shared with ${recipient.email} (${grantedLabels.join(', ')}).`,
      metadata: { recipientEmail: recipient.email, permissions: grantedLabels },
      req,
    });

    return res.status(isUpdate ? 200 : 201).json({
      status: 'success',
      message: isUpdate
        ? `Updated permissions for ${recipient.email}.`
        : `${file.originalName} shared with ${recipient.email}.`,
      policy: policy.toSafeObject(),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/access/:policyId
 * Owner only: updates Read, Download, and Write permissions on an existing AccessPolicy.
 */
export const updatePolicy = async (req, res, next) => {
  try {
    const { policyId } = req.params;
    const { canRead, canDownload, canWrite } = req.body;

    if (!mongoose.Types.ObjectId.isValid(policyId)) {
      return res.status(400).json({ status: 'error', message: 'Invalid policy ID.' });
    }

    const policy = await AccessPolicy.findById(policyId)
      .populate('file', 'originalName owner')
      .populate('recipient', 'fullName email avatar');

    if (!policy) {
      return res.status(404).json({ status: 'error', message: 'Access policy not found.' });
    }

    if (policy.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        status: 'error',
        message: 'Only the file owner can update sharing permissions.',
      });
    }

    const nextRead = typeof canRead === 'boolean' ? canRead : policy.canRead;
    const nextDownload = typeof canDownload === 'boolean' ? canDownload : policy.canDownload;
    const nextWrite = typeof canWrite === 'boolean' ? canWrite : policy.canWrite;

    if (!nextRead && !nextDownload && !nextWrite) {
      return res.status(400).json({
        status: 'error',
        message: 'At least one permission must stay enabled. Use Revoke Access to remove the user.',
      });
    }

    policy.canRead = nextRead;
    policy.canDownload = nextDownload;
    policy.canWrite = nextWrite;
    await policy.save();

    const grantedLabels = [
      policy.canRead ? 'Read' : null,
      policy.canDownload ? 'Download' : null,
      policy.canWrite ? 'Write' : null,
    ].filter(Boolean);

    await recordAuditLog({
      userId: req.user._id,
      actorEmail: req.user.email,
      action: 'Permission update',
      category: 'access',
      status: 'success',
      fileId: policy.file?._id,
      fileOwnerId: req.user._id,
      fileName: policy.file?.originalName || '',
      description: `Updated ${policy.recipient?.email}'s access on ${policy.file?.originalName} to (${grantedLabels.join(', ')}).`,
      metadata: { recipientEmail: policy.recipient?.email, permissions: grantedLabels },
      req,
    });

    return res.status(200).json({
      status: 'success',
      message: `Permissions updated for ${policy.recipient?.email}.`,
      policy: policy.toSafeObject(),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/access/:policyId
 * Owner only: immediately revokes a recipient's access by removing the AccessPolicy.
 */
export const revokePolicy = async (req, res, next) => {
  try {
    const { policyId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(policyId)) {
      return res.status(400).json({ status: 'error', message: 'Invalid policy ID.' });
    }

    const policy = await AccessPolicy.findById(policyId)
      .populate('file', 'originalName')
      .populate('recipient', 'fullName email');

    if (!policy) {
      return res.status(404).json({ status: 'error', message: 'Access policy not found.' });
    }

    if (policy.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        status: 'error',
        message: 'Only the file owner can revoke access.',
      });
    }

    const fileName = policy.file?.originalName || 'file';
    const recipientEmail = policy.recipient?.email || 'recipient';
    const recipientId = policy.recipient?._id;

    await policy.deleteOne();

    await recordAuditLog({
      userId: req.user._id,
      actorEmail: req.user.email,
      action: 'Access revocation',
      category: 'access',
      status: 'success',
      fileId: policy.file?._id,
      fileOwnerId: req.user._id,
      fileName,
      description: `Revoked ${recipientEmail}'s access to ${fileName}.`,
      metadata: { recipientEmail },
      req,
    });

    return res.status(200).json({
      status: 'success',
      message: `Access revoked for ${recipientEmail}.`,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/access/shared-with-me
 * Returns files shared with the authenticated user along with their live AccessPolicy permissions.
 */
export const getSharedWithMe = async (req, res, next) => {
  try {
    const policies = await AccessPolicy.find({ recipient: req.user._id })
      .sort({ updatedAt: -1 })
      .populate('owner', 'fullName email avatar')
      .populate({
        path: 'file',
        select:
          'owner originalName fileExtension mimeType sizeBytes encryptedSizeBytes isEncrypted encryptionAlgorithm uploadedAt version lastEditedBy lastEditedAt createdAt updatedAt',
      });

    const items = policies
      .filter((p) => Boolean(p.file))
      .map((p) => ({
        policyId: p._id,
        file: {
          ...p.file.toSafeObject(),
          owner: p.owner,
          isOwner: false,
          permissions: {
            canRead: Boolean(p.canRead),
            canDownload: Boolean(p.canDownload),
            canWrite: Boolean(p.canWrite),
          },
        },
        owner: p.owner,
        permissions: {
          canRead: Boolean(p.canRead),
          canDownload: Boolean(p.canDownload),
          canWrite: Boolean(p.canWrite),
        },
        sharedAt: p.createdAt,
        updatedAt: p.updatedAt,
      }));

    return res.status(200).json({
      status: 'success',
      sharedFiles: items,
    });
  } catch (error) {
    return next(error);
  }
};

