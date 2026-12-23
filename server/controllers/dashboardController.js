import FileRecord from '../models/FileRecord.js';
import AuditLog from '../models/AuditLog.js';
import AccessPolicy from '../models/AccessPolicy.js';

const STORAGE_QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB default quota per user

const buildAuditScope = (user) => {
  if (user.role === 'admin') return {};
  return { $or: [{ user: user._id }, { fileOwner: user._id }] };
};

export const getDashboardSummary = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const auditScope = buildAuditScope(req.user);

    const [
      totalFiles,
      encryptedFiles,
      sharedByMeIds,
      sharedWithMeCount,
      storageAgg,
      recentFiles,
      recentActivity,
    ] = await Promise.all([
      FileRecord.countDocuments({ owner: userId }),
      FileRecord.countDocuments({ owner: userId, isEncrypted: true }),
      AccessPolicy.distinct('file', { owner: userId }),
      AccessPolicy.countDocuments({ recipient: userId }),
      FileRecord.aggregate([
        { $match: { owner: userId } },
        { $group: { _id: null, totalBytes: { $sum: '$sizeBytes' } } },
      ]),
      FileRecord.find({ owner: userId })
        .sort({ updatedAt: -1 })
        .limit(5)
        .select('originalName fileExtension mimeType sizeBytes encryptedSizeBytes isEncrypted encryptionAlgorithm version uploadedAt updatedAt createdAt'),
      AuditLog.find(auditScope)
        .sort({ timestamp: -1, _id: -1 })
        .limit(6)
        .populate('user', 'fullName email')
        .select('user actorEmail action category fileName description status timestamp'),
    ]);

    const storageUsedBytes = storageAgg[0]?.totalBytes || 0;

    return res.status(200).json({
      status: 'success',
      stats: {
        totalFiles,
        encryptedFiles,
        sharedFiles: sharedByMeIds.length + sharedWithMeCount,
        storageUsedBytes,
        storageQuotaBytes: STORAGE_QUOTA_BYTES,
      },
      recentFiles,
      recentActivity: recentActivity.map((item) => ({
        _id: item._id,
        action: item.action,
        category: item.category,
        status: item.status,
        fileName: item.fileName,
        actorEmail: item.actorEmail || item.user?.email || '',
        details: item.description,
        createdAt: item.timestamp,
      })),
      securityOverview: {
        authProvider: req.user.authProvider,
        encryptionReady: Boolean(process.env.ENCRYPTION_MASTER_KEY),
        cloudStorageConfigured: Boolean(
          process.env.CLOUDINARY_CLOUD_NAME &&
            process.env.CLOUDINARY_API_KEY &&
            process.env.CLOUDINARY_API_SECRET
        ),
        activeRole: req.user.role,
        accountCreatedAt: req.user.createdAt,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getMyFiles = async (req, res, next) => {
  try {
    const files = await FileRecord.find({ owner: req.user._id })
      .sort({ updatedAt: -1 })
      .select('originalName fileExtension mimeType sizeBytes encryptedSizeBytes isEncrypted encryptionAlgorithm version uploadedAt updatedAt createdAt');

    return res.status(200).json({
      status: 'success',
      files,
    });
  } catch (error) {
    return next(error);
  }
};

export const getSharedFiles = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const [sharedWithMe, sharedByMe] = await Promise.all([
      AccessPolicy.find({ recipient: userId })
        .sort({ updatedAt: -1 })
        .populate('owner', 'fullName email avatar')
        .populate({
          path: 'file',
          select: 'owner originalName fileExtension mimeType sizeBytes encryptedSizeBytes isEncrypted encryptionAlgorithm version uploadedAt createdAt updatedAt',
        }),
      AccessPolicy.find({ owner: userId })
        .sort({ updatedAt: -1 })
        .populate('recipient', 'fullName email avatar')
        .populate({
          path: 'file',
          select: 'owner originalName fileExtension mimeType sizeBytes encryptedSizeBytes isEncrypted encryptionAlgorithm version uploadedAt createdAt updatedAt',
        }),
    ]);

    return res.status(200).json({
      status: 'success',
      sharedWithMe: sharedWithMe.filter((p) => Boolean(p.file)).map((p) => p.toSafeObject()),
      sharedByMe: sharedByMe.filter((p) => Boolean(p.file)).map((p) => p.toSafeObject()),
    });
  } catch (error) {
    return next(error);
  }
};

export const getActivityLogs = async (req, res, next) => {
  try {
    const auditScope = buildAuditScope(req.user);
    const logs = await AuditLog.find(auditScope)
      .sort({ timestamp: -1, _id: -1 })
      .limit(50)
      .select('action category status fileName actorEmail description timestamp metadata');

    return res.status(200).json({
      status: 'success',
      logs: logs.map((item) => ({
        _id: item._id,
        action: item.action,
        category: item.category,
        status: item.status,
        fileName: item.fileName,
        actorEmail: item.actorEmail,
        details: item.description,
        createdAt: item.timestamp,
      })),
    });
  } catch (error) {
    return next(error);
  }
};

export const getNotifications = async (req, res, next) => {
  try {
    const auditScope = buildAuditScope(req.user);
    const prefs = req.user.notificationPreferences || {};

    const allowedActions = [];
    const allowedCategories = [];

    if (prefs.fileSharedWithMe !== false) allowedActions.push('File shared');
    if (prefs.sharedFileAccessed !== false) {
      allowedActions.push(
        'File view',
        'Document opened for editing',
        'Spreadsheet opened for editing'
      );
    }
    if (prefs.fileDownloaded !== false) allowedActions.push('File download');
    if (prefs.permissionChanged !== false) {
      allowedActions.push('Permission updated', 'Access revoked');
    }
    if (prefs.securityAlerts !== false) allowedCategories.push('security');
    if (prefs.accountActivity !== false) allowedCategories.push('auth');

    const prefConditions = [];
    if (allowedActions.length > 0) prefConditions.push({ action: { $in: allowedActions } });
    if (allowedCategories.length > 0) prefConditions.push({ category: { $in: allowedCategories } });

    if (prefConditions.length === 0) {
      return res.status(200).json({ status: 'success', notifications: [] });
    }

    const query = { $and: [auditScope, { $or: prefConditions }] };
    const logs = await AuditLog.find(query)
      .sort({ timestamp: -1, _id: -1 })
      .limit(8)
      .select('action category status description timestamp');

    return res.status(200).json({
      status: 'success',
      notifications: logs.map((item) => ({
        id: item._id,
        title: item.action,
        message: item.description || 'Account security event recorded.',
        status: item.status,
        createdAt: item.timestamp,
      })),
    });
  } catch (error) {
    return next(error);
  }
};
