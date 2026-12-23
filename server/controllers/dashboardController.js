import mongoose from 'mongoose';
import FileRecord from '../models/FileRecord.js';
import AuditLog from '../models/AuditLog.js';
import AccessPolicy from '../models/AccessPolicy.js';
import User from '../models/User.js';

const STORAGE_QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB default quota per user
const NOTIFICATION_LIST_LIMIT = 30;
const MAX_READ_NOTIFICATION_IDS = 500;

const buildAuditScope = (user) => {
  if (user.role === 'admin') return {};
  return { $or: [{ user: user._id }, { fileOwner: user._id }] };
};

const buildNotificationQuery = (user) => {
  const auditScope = buildAuditScope(user);
  const prefs = user.notificationPreferences || {};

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

  if (prefConditions.length === 0) return null;

  return { $and: [auditScope, { $or: prefConditions }] };
};

const isNotificationRead = (item, notificationsReadAt, readIdSet) => {
  if (notificationsReadAt && new Date(item.timestamp).getTime() <= new Date(notificationsReadAt).getTime()) {
    return true;
  }
  return readIdSet.has(String(item._id));
};

const countUnreadNotifications = async (query, notificationsReadAt, readNotificationIds = []) => {
  if (!query) return 0;

  const conditions = [...query.$and];
  if (notificationsReadAt) {
    conditions.push({ timestamp: { $gt: notificationsReadAt } });
  }
  if (readNotificationIds.length > 0) {
    conditions.push({ _id: { $nin: readNotificationIds } });
  }

  return AuditLog.countDocuments({ $and: conditions });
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
    const query = buildNotificationQuery(req.user);
    if (!query) {
      return res.status(200).json({ status: 'success', notifications: [], unreadCount: 0 });
    }

    const readAt = req.user.notificationsReadAt || null;
    const readIds = Array.isArray(req.user.readNotificationIds) ? req.user.readNotificationIds : [];
    const readIdSet = new Set(readIds.map((id) => String(id)));

    const [logs, unreadCount] = await Promise.all([
      AuditLog.find(query)
        .sort({ timestamp: -1, _id: -1 })
        .limit(NOTIFICATION_LIST_LIMIT)
        .select('action category status description timestamp'),
      countUnreadNotifications(query, readAt, readIds),
    ]);

    return res.status(200).json({
      status: 'success',
      unreadCount,
      notifications: logs.map((item) => ({
        id: item._id,
        title: item.action,
        message: item.description || 'Account security event recorded.',
        status: item.status,
        createdAt: item.timestamp,
        isRead: isNotificationRead(item, readAt, readIdSet),
      })),
    });
  } catch (error) {
    return next(error);
  }
};

export const markNotificationRead = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid notification ID.',
      });
    }

    const auditScope = buildAuditScope(req.user);
    const log = await AuditLog.findOne({ _id: id, ...auditScope }).select('_id timestamp');
    if (!log) {
      return res.status(404).json({
        status: 'error',
        message: 'Notification not found.',
      });
    }

    const readAt = req.user.notificationsReadAt || null;
    let readIds = Array.isArray(req.user.readNotificationIds) ? req.user.readNotificationIds : [];
    const readIdSet = new Set(readIds.map((entry) => String(entry)));

    if (!isNotificationRead(log, readAt, readIdSet)) {
      const updatedUser = await User.findOneAndUpdate(
        { _id: req.user._id, readNotificationIds: { $ne: log._id } },
        {
          $push: {
            readNotificationIds: {
              $each: [log._id],
              $slice: -MAX_READ_NOTIFICATION_IDS,
            },
          },
        },
        { returnDocument: 'after', select: 'notificationsReadAt readNotificationIds' }
      );
      if (updatedUser) {
        readIds = updatedUser.readNotificationIds || [];
      } else {
        const refreshed = await User.findById(req.user._id).select('readNotificationIds');
        readIds = refreshed?.readNotificationIds || readIds;
      }
    }

    const query = buildNotificationQuery(req.user);
    const unreadCount = await countUnreadNotifications(query, readAt, readIds);

    return res.status(200).json({
      status: 'success',
      notificationId: log._id,
      isRead: true,
      unreadCount,
    });
  } catch (error) {
    return next(error);
  }
};

export const markAllNotificationsRead = async (req, res, next) => {
  try {
    const query = buildNotificationQuery(req.user);
    let latestTimestamp = null;

    if (query) {
      const latest = await AuditLog.findOne(query)
        .sort({ timestamp: -1, _id: -1 })
        .select('timestamp');
      latestTimestamp = latest?.timestamp || null;
    }

    const nowMs = Date.now();
    const latestMs = latestTimestamp ? new Date(latestTimestamp).getTime() : 0;
    const readAt = new Date(Math.max(nowMs, latestMs));

    await User.updateOne(
      { _id: req.user._id },
      {
        $set: {
          notificationsReadAt: readAt,
          readNotificationIds: [],
        },
      }
    );

    return res.status(200).json({
      status: 'success',
      unreadCount: 0,
      notificationsReadAt: readAt,
    });
  } catch (error) {
    return next(error);
  }
};
