import AccessPolicy from '../models/AccessPolicy.js';

export const OWNER_PERMISSIONS = {
  canRead: true,
  canDownload: true,
  canWrite: true,
};

export const NO_PERMISSIONS = {
  canRead: false,
  canDownload: false,
  canWrite: false,
};

export const isFileOwner = (fileRecord, userId) => {
  if (!fileRecord || !userId) return false;
  const ownerId = fileRecord.owner?._id?.toString() || fileRecord.owner?.toString();
  return ownerId === userId.toString();
};

/**
 * Checks whether a user is authorized to perform an action on a file
 * using ownership + live MongoDB AccessPolicy records.
 *
 * Actions: 'view' | 'read' | 'download' | 'edit' | 'write' | 'delete' | 'share' | 'manage'
 */
export const checkFileAccess = async (fileRecord, userId, action) => {
  if (!fileRecord || !userId) {
    return { allowed: false, isOwner: false, role: null, permissions: NO_PERMISSIONS };
  }

  if (isFileOwner(fileRecord, userId)) {
    return {
      allowed: true,
      isOwner: true,
      role: 'owner',
      permissions: { ...OWNER_PERMISSIONS },
    };
  }

  // Only the owner can delete or manage sharing policies
  if (action === 'delete' || action === 'share' || action === 'manage') {
    return { allowed: false, isOwner: false, role: null, permissions: { ...NO_PERMISSIONS } };
  }

  const fileId = fileRecord._id || fileRecord.id;
  const policy = await AccessPolicy.findOne({ file: fileId, recipient: userId });

  if (!policy) {
    return { allowed: false, isOwner: false, role: null, permissions: { ...NO_PERMISSIONS } };
  }

  const permissions = {
    canRead: Boolean(policy.canRead),
    canDownload: Boolean(policy.canDownload),
    canWrite: Boolean(policy.canWrite),
  };

  let allowed = false;
  if (action === 'view' || action === 'read') {
    allowed = permissions.canRead;
  } else if (action === 'download') {
    allowed = permissions.canDownload;
  } else if (action === 'edit' || action === 'write') {
    allowed = permissions.canWrite;
  }

  return {
    allowed,
    isOwner: false,
    role: permissions.canWrite ? 'write' : permissions.canDownload ? 'download' : 'read',
    permissions,
    policyId: policy._id,
  };
};
