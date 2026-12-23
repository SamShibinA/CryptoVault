import mongoose from 'mongoose';
import User from '../models/User.js';
import UserSession from '../models/UserSession.js';
import FileRecord from '../models/FileRecord.js';
import AccessPolicy from '../models/AccessPolicy.js';
import { deleteEncryptedAsset } from '../services/cloudinaryService.js';
import { recordAuditLog } from '../services/auditLogService.js';
import { createUserSession } from '../services/sessionService.js';
import { generateAccessToken } from '../utils/token.js';
import { validatePassword } from '../utils/validators.js';

const MAX_AVATAR_DATA_URL_LENGTH = 700 * 1024; // ~512 KB binary image encoded as base64

const isSafeAvatarValue = (value) => {
  if (value === '') return true;
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.length > MAX_AVATAR_DATA_URL_LENGTH) return false;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

const getDbStateLabel = () => {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] || 'unknown';
};

/**
 * GET /api/settings
 * Returns profile metadata, preferences, active storage stats (no fake quota),
 * system status, and protection capabilities for the authenticated user.
 */
export const getSettingsOverview = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ status: 'error', message: 'User account not found.' });
    }

    const [fileCount, storageAgg, sharedByMeIds, sharedWithMeCount, activeSessionsCount] =
      await Promise.all([
        FileRecord.countDocuments({ owner: user._id }),
        FileRecord.aggregate([
          { $match: { owner: user._id } },
          { $group: { _id: null, totalBytes: { $sum: '$sizeBytes' } } },
        ]),
        AccessPolicy.distinct('file', { owner: user._id }),
        AccessPolicy.countDocuments({ recipient: user._id }),
        UserSession.countDocuments({ user: user._id, revokedAt: null }),
      ]);

    const storageUsedBytes = storageAgg[0]?.totalBytes || 0;
    const hasPassword = Boolean(user.password);
    const safeUser = user.toSafeObject();

    return res.status(200).json({
      status: 'success',
      user: {
        ...safeUser,
        hasPassword,
        googleConnected: Boolean(user.googleId || user.authProvider === 'google'),
      },
      storage: {
        totalFiles: fileCount,
        storageUsedBytes,
        sharedByMe: sharedByMeIds.length,
        sharedWithMe: sharedWithMeCount,
      },
      systemStatus: {
        databaseStatus: getDbStateLabel(),
        cloudStorageConnected: Boolean(
          process.env.CLOUDINARY_CLOUD_NAME &&
            process.env.CLOUDINARY_API_KEY &&
            process.env.CLOUDINARY_API_SECRET
        ),
        encryptionReady: Boolean(process.env.ENCRYPTION_MASTER_KEY),
        emailDeliveryConfigured: false,
        twoFactorSupported: false,
        activeSessionsCount,
      },
      protectionFeatures: [
        { key: 'encryption', label: 'Advanced File Encryption', active: Boolean(process.env.ENCRYPTION_MASTER_KEY) },
        { key: 'keys', label: 'Protected Security Keys', active: Boolean(process.env.ENCRYPTION_MASTER_KEY) },
        { key: 'integrity', label: 'File Integrity Verification', active: Boolean(process.env.ENCRYPTION_MASTER_KEY) },
        { key: 'sharing', label: 'Permission-Based Sharing', active: true },
        { key: 'audit', label: 'Read-Only Activity History', active: true },
      ],
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/settings/profile
 * Allows editing only fullName and avatar. Role, email, and authProvider are strictly read-only.
 */
export const updateProfile = async (req, res, next) => {
  try {
    const { fullName, avatar, role, email, authProvider } = req.body || {};

    if (role !== undefined || email !== undefined || authProvider !== undefined) {
      return res.status(400).json({
        status: 'error',
        message: 'Email address, account role, and authentication method cannot be modified here.',
      });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ status: 'error', message: 'User account not found.' });
    }

    const updates = [];
    if (fullName !== undefined) {
      if (typeof fullName !== 'string' || fullName.trim().length < 2 || fullName.trim().length > 100) {
        return res.status(400).json({
          status: 'error',
          message: 'Full name must be between 2 and 100 characters.',
        });
      }
      user.fullName = fullName.trim();
      updates.push('full name');
    }

    if (avatar !== undefined) {
      if (!isSafeAvatarValue(avatar)) {
        return res.status(400).json({
          status: 'error',
          message:
            'Profile picture must be a valid http(s) URL or a PNG/JPEG/WebP image under 512 KB.',
        });
      }
      user.avatar = typeof avatar === 'string' ? avatar.trim() : '';
      updates.push('profile picture');
    }

    if (updates.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'No valid profile fields provided to update.',
      });
    }

    await user.save();

    await recordAuditLog({
      userId: user._id,
      actorEmail: user.email,
      action: 'Profile updated',
      category: 'auth',
      status: 'success',
      description: `Updated account ${updates.join(' and ')}.`,
      req,
    });

    return res.status(200).json({
      status: 'success',
      message: 'Profile updated successfully.',
      user: {
        ...user.toSafeObject(),
        hasPassword: Boolean(user.password),
        googleConnected: Boolean(user.googleId || user.authProvider === 'google'),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/settings/password
 * Changes password for accounts with a local bcrypt password hash.
 * Invalidates all other active sessions and issues a fresh JWT for the current session.
 */
export const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body || {};

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ status: 'error', message: 'User account not found.' });
    }

    if (!user.password) {
      return res.status(400).json({
        status: 'error',
        message: 'Password changes are not available for Google-only accounts.',
      });
    }

    if (!currentPassword || typeof currentPassword !== 'string') {
      return res.status(400).json({
        status: 'error',
        message: 'Please enter your current password.',
      });
    }

    const isCurrentValid = await user.comparePassword(currentPassword);
    if (!isCurrentValid) {
      await recordAuditLog({
        userId: user._id,
        actorEmail: user.email,
        action: 'Password change failed',
        category: 'security',
        status: 'failure',
        description: 'Password change rejected because current password did not match.',
        req,
      });
      return res.status(401).json({
        status: 'error',
        message: 'Current password is incorrect.',
      });
    }

    const passwordError = validatePassword(newPassword);
    if (passwordError) {
      return res.status(400).json({ status: 'error', message: passwordError });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        status: 'error',
        message: 'New password and confirmation do not match.',
      });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({
        status: 'error',
        message: 'New password must be different from your current password.',
      });
    }

    user.password = newPassword;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    // Revoke all previous sessions and issue a fresh session for this device
    await UserSession.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    const newSessionId = await createUserSession(user, req, true);
    const newToken = generateAccessToken(user, true, newSessionId);

    await recordAuditLog({
      userId: user._id,
      actorEmail: user.email,
      action: 'Password changed',
      category: 'security',
      status: 'success',
      description: 'Account password was updated and all other sessions were invalidated.',
      req,
    });

    return res.status(200).json({
      status: 'success',
      message: 'Password updated successfully. All other active sessions have been signed out.',
      token: newToken,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/settings/sessions
 * Lists active non-revoked login sessions belonging strictly to the authenticated user.
 */
export const listSessions = async (req, res, next) => {
  try {
    const sessions = await UserSession.find({
      user: req.user._id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .sort({ lastActiveAt: -1 })
      .select('sessionId deviceLabel ipAddress rememberMe createdAt lastActiveAt expiresAt');

    return res.status(200).json({
      status: 'success',
      sessions: sessions.map((s) => ({
        sessionId: s.sessionId,
        deviceLabel: s.deviceLabel || 'Web Browser',
        ipAddress: s.ipAddress || '',
        rememberMe: Boolean(s.rememberMe),
        createdAt: s.createdAt,
        lastActiveAt: s.lastActiveAt,
        expiresAt: s.expiresAt,
        isCurrent: Boolean(req.sessionId && s.sessionId === req.sessionId),
      })),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/settings/sessions/:sessionId
 * Revokes a single session owned by the authenticated user.
 */
export const revokeSession = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const session = await UserSession.findOne({
      sessionId,
      user: req.user._id,
      revokedAt: null,
    });

    if (!session) {
      return res.status(404).json({ status: 'error', message: 'Active session not found.' });
    }

    session.revokedAt = new Date();
    await session.save();

    await recordAuditLog({
      userId: req.user._id,
      actorEmail: req.user.email,
      action: 'Session revoked',
      category: 'security',
      status: 'success',
      description: `Signed out session on ${session.deviceLabel || 'Web Browser'}.`,
      req,
    });

    return res.status(200).json({
      status: 'success',
      message: 'Session signed out successfully.',
      wasCurrent: Boolean(req.sessionId && session.sessionId === req.sessionId),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/settings/sessions/revoke-others
 * If includeCurrent is true, invalidates ALL tokens & sessions including the current device.
 * Otherwise revokes every session except the caller's active session.
 */
export const revokeOtherSessions = async (req, res, next) => {
  try {
    const includeCurrent = Boolean(req.body?.includeCurrent);

    if (includeCurrent) {
      await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
      const result = await UserSession.updateMany(
        { user: req.user._id, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );

      await recordAuditLog({
        userId: req.user._id,
        actorEmail: req.user.email,
        action: 'Sessions revoked',
        category: 'security',
        status: 'success',
        description: `Logged out from all active devices (${result.modifiedCount || 0} session(s)).`,
        req,
      });

      return res.status(200).json({
        status: 'success',
        message: 'All devices have been logged out. Please sign in again.',
        revokedCount: result.modifiedCount || 0,
        loggedOutCurrent: true,
      });
    }

    const filter = {
      user: req.user._id,
      revokedAt: null,
      ...(req.sessionId ? { sessionId: { $ne: req.sessionId } } : {}),
    };
    const result = await UserSession.updateMany(filter, { $set: { revokedAt: new Date() } });

    await recordAuditLog({
      userId: req.user._id,
      actorEmail: req.user.email,
      action: 'Sessions revoked',
      category: 'security',
      status: 'success',
      description: `Signed out ${result.modifiedCount || 0} other active session(s).`,
      req,
    });

    return res.status(200).json({
      status: 'success',
      message:
        result.modifiedCount > 0
          ? `Signed out ${result.modifiedCount} other session(s).`
          : 'No other active sessions were found.',
      revokedCount: result.modifiedCount || 0,
      loggedOutCurrent: false,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/settings/notifications
 * Updates persistent notification preferences for the authenticated user.
 */
export const updateNotificationPreferences = async (req, res, next) => {
  try {
    const allowedKeys = [
      'fileSharedWithMe',
      'sharedFileAccessed',
      'fileDownloaded',
      'permissionChanged',
      'securityAlerts',
      'accountActivity',
      'emailNotifications',
    ];

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ status: 'error', message: 'User account not found.' });
    }

    const current = user.notificationPreferences || {};
    const nextPrefs = {
      fileSharedWithMe: current.fileSharedWithMe ?? true,
      sharedFileAccessed: current.sharedFileAccessed ?? true,
      fileDownloaded: current.fileDownloaded ?? true,
      permissionChanged: current.permissionChanged ?? true,
      securityAlerts: current.securityAlerts ?? true,
      accountActivity: current.accountActivity ?? true,
      emailNotifications: current.emailNotifications ?? false,
    };

    for (const key of allowedKeys) {
      if (req.body?.[key] !== undefined) {
        if (typeof req.body[key] !== 'boolean') {
          return res.status(400).json({
            status: 'error',
            message: `Invalid value for ${key}; expected a boolean.`,
          });
        }
        nextPrefs[key] = req.body[key];
      }
    }

    user.notificationPreferences = nextPrefs;
    await user.save();

    return res.status(200).json({
      status: 'success',
      message: 'Notification preferences saved.',
      notificationPreferences: user.toSafeObject().notificationPreferences,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/settings/preferences
 * Updates persistent application appearance, file list, and viewer preferences.
 */
export const updateAppPreferences = async (req, res, next) => {
  try {
    const {
      themeMode,
      defaultFileView,
      defaultSortBy,
      defaultSortOrder,
      confirmBeforeDelete,
      defaultViewerZoom,
    } = req.body || {};

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ status: 'error', message: 'User account not found.' });
    }

    const current = user.preferences || {};
    const nextPrefs = {
      themeMode: current.themeMode || 'light',
      defaultFileView: current.defaultFileView || 'list',
      defaultSortBy: current.defaultSortBy || 'date',
      defaultSortOrder: current.defaultSortOrder || 'desc',
      confirmBeforeDelete: current.confirmBeforeDelete ?? true,
      defaultViewerZoom: Number.isFinite(current.defaultViewerZoom) ? current.defaultViewerZoom : 100,
    };

    if (themeMode !== undefined) {
      if (!['light', 'dark', 'system'].includes(themeMode)) {
        return res.status(400).json({ status: 'error', message: 'Invalid theme mode.' });
      }
      nextPrefs.themeMode = themeMode;
    }
    if (defaultFileView !== undefined) {
      if (!['list', 'grid'].includes(defaultFileView)) {
        return res.status(400).json({ status: 'error', message: 'Invalid default file view.' });
      }
      nextPrefs.defaultFileView = defaultFileView;
    }
    if (defaultSortBy !== undefined) {
      if (!['name', 'date', 'size'].includes(defaultSortBy)) {
        return res.status(400).json({ status: 'error', message: 'Invalid default sort field.' });
      }
      nextPrefs.defaultSortBy = defaultSortBy;
    }
    if (defaultSortOrder !== undefined) {
      if (!['asc', 'desc'].includes(defaultSortOrder)) {
        return res.status(400).json({ status: 'error', message: 'Invalid default sort order.' });
      }
      nextPrefs.defaultSortOrder = defaultSortOrder;
    }
    if (confirmBeforeDelete !== undefined) {
      if (typeof confirmBeforeDelete !== 'boolean') {
        return res.status(400).json({ status: 'error', message: 'confirmBeforeDelete must be boolean.' });
      }
      nextPrefs.confirmBeforeDelete = confirmBeforeDelete;
    }
    if (defaultViewerZoom !== undefined) {
      const z = Math.round(Number(defaultViewerZoom));
      if (!Number.isFinite(z) || z < 25 || z > 400) {
        return res.status(400).json({
          status: 'error',
          message: 'Default viewer zoom must be between 25% and 400%.',
        });
      }
      nextPrefs.defaultViewerZoom = z;
    }

    user.preferences = nextPrefs;
    await user.save();

    return res.status(200).json({
      status: 'success',
      message: 'Application preferences saved.',
      preferences: user.toSafeObject().preferences,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/settings/account
 * Verified permanent account deletion:
 * - Password accounts must supply their valid password.
 * - Google-only accounts must confirm their exact email address.
 * - All callers must submit confirmationText === 'DELETE'.
 * - Deletes owned Cloudinary encrypted blobs first (aborts without DB loss on storage error),
 *   removes owned FileRecord docs, all AccessPolicy grants involving the user (owned or received),
 *   all UserSession records, writes an immutable final audit entry, then deletes the User doc.
 * - Files owned by OTHER users that were merely shared with this user stay untouched.
 */
export const deleteAccount = async (req, res, next) => {
  try {
    const { password, confirmEmail, confirmationText } = req.body || {};

    if (confirmationText !== 'DELETE') {
      return res.status(400).json({
        status: 'error',
        message: 'Type DELETE exactly to confirm permanent account deletion.',
      });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ status: 'error', message: 'User account not found.' });
    }

    if (user.password) {
      if (!password || !(await user.comparePassword(password))) {
        return res.status(401).json({
          status: 'error',
          message: 'Password verification failed. Account was not deleted.',
        });
      }
    } else if (
      typeof confirmEmail !== 'string' ||
      confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()
    ) {
      return res.status(400).json({
        status: 'error',
        message: 'Email verification failed. Enter your exact account email to confirm deletion.',
      });
    }

    const ownedFiles = await FileRecord.find({ owner: user._id }).select('_id cloudinaryPublicId');
    for (const file of ownedFiles) {
      if (file.cloudinaryPublicId) {
        const result = await deleteEncryptedAsset(file.cloudinaryPublicId);
        if (result?.result && result.result !== 'ok' && result.result !== 'not found') {
          const storageErr = new Error(
            'Unable to remove all encrypted files from cloud storage. Account deletion was aborted safely.'
          );
          storageErr.status = 502;
          throw storageErr;
        }
      }
    }

    const deletedFilesCount = ownedFiles.length;
    await Promise.all([
      AccessPolicy.deleteMany({ $or: [{ owner: user._id }, { recipient: user._id }] }),
      FileRecord.deleteMany({ owner: user._id }),
      UserSession.deleteMany({ user: user._id }),
    ]);

    await recordAuditLog({
      actorEmail: user.email,
      action: 'Account deleted',
      category: 'security',
      status: 'success',
      description: `Account deleted permanently along with ${deletedFilesCount} owned encrypted file(s).`,
      metadata: { deletedFilesCount },
      req,
    });

    await User.deleteOne({ _id: user._id });

    return res.status(200).json({
      status: 'success',
      message: 'Your account and owned encrypted files have been permanently deleted.',
      deletedFilesCount,
    });
  } catch (error) {
    return next(error);
  }
};

