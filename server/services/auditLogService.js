import AuditLog from '../models/AuditLog.js';

const SENSITIVE_KEY_PATTERN = /(password|secret|token|key|nonce|authtag|credential|authorization|cookie|content)/i;

const sanitizeMetadata = (obj, depth = 0) => {
  if (!obj || typeof obj !== 'object' || depth > 3) {
    return {};
  }

  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEY_PATTERN.test(k)) {
      continue;
    }
    if (v === null || v === undefined) continue;
    if (typeof v === 'string') {
      clean[k] = v.slice(0, 240);
    } else if (typeof v === 'number' || typeof v === 'boolean') {
      clean[k] = v;
    } else if (Array.isArray(v)) {
      clean[k] = v.slice(0, 10).map((item) => (typeof item === 'string' ? item.slice(0, 60) : item));
    } else if (typeof v === 'object') {
      clean[k] = sanitizeMetadata(v, depth + 1);
    }
  }
  return clean;
};

/**
 * Authoritative backend-only audit logger.
 * Never trusts frontend payloads and strips sensitive fields before persisting.
 */
export const recordAuditLog = async ({
  userId = null,
  actorEmail = '',
  action,
  category = 'security',
  fileId = null,
  fileOwnerId = null,
  fileName = '',
  description,
  status = 'success',
  metadata = {},
  req = null,
}) => {
  try {
    const requestMeta = req
      ? {
          ipAddress: (req.headers?.['x-forwarded-for'] || req.ip || '').toString().split(',')[0].trim(),
          userAgent: (req.headers?.['user-agent'] || '').toString().slice(0, 180),
          method: req.method,
          path: req.originalUrl,
        }
      : {};

    const normalizedStatus = status === 'error' || status === 'warning' || status === 'failure' ? 'failure' : 'success';

    await AuditLog.create({
      user: userId || req?.user?._id || null,
      actorEmail: (actorEmail || req?.user?.email || '').toLowerCase().trim(),
      action,
      category,
      file: fileId || null,
      fileOwner: fileOwnerId || null,
      fileName: fileName || '',
      description: description || action,
      status: normalizedStatus,
      metadata: sanitizeMetadata({
        ...requestMeta,
        ...metadata,
      }),
      timestamp: new Date(),
    });
  } catch (err) {
    console.error('Failed to record audit log:', err.message);
  }
};

