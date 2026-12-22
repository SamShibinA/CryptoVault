import { recordAuditLog } from '../services/auditLogService.js';

export const logActivity = async ({
  userId,
  action,
  category = 'security',
  status = 'success',
  details = '',
  fileId = null,
  fileOwnerId = null,
  fileName = '',
  metadata = {},
  req = null,
}) => {
  await recordAuditLog({
    userId,
    action,
    category,
    status: status === 'success' ? 'success' : 'failure',
    description: details || action,
    fileId,
    fileOwnerId,
    fileName,
    metadata,
    req,
  });
};
