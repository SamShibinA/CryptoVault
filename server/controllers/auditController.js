import AuditLog from '../models/AuditLog.js';

const escapeRegex = (str = '') => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Returns a strict MongoDB scope filter according to access policy:
 * - admin users can inspect all audit events
 * - regular users can inspect ONLY their own actions OR events on files they own
 */
const buildScopeFilter = (user) => {
  if (user.role === 'admin') {
    return {};
  }
  return {
    $or: [{ user: user._id }, { fileOwner: user._id }],
  };
};

/**
 * GET /api/audit
 * Read-only audit log endpoint. No POST/PUT/DELETE endpoints are exposed.
 */
export const listAuditLogs = async (req, res, next) => {
  try {
    const {
      search = '',
      category = 'all',
      status = 'all',
      action = 'all',
      page = 1,
      limit = 15,
    } = req.query;

    const scopeFilter = buildScopeFilter(req.user);
    const conditions = [];

    if (Object.keys(scopeFilter).length > 0) {
      conditions.push(scopeFilter);
    }

    if (typeof category === 'string' && category !== 'all') {
      conditions.push({ category });
    }

    if (typeof status === 'string' && (status === 'success' || status === 'failure')) {
      conditions.push({ status });
    }

    if (typeof action === 'string' && action !== 'all') {
      conditions.push({ action });
    }

    if (typeof search === 'string' && search.trim()) {
      const regex = { $regex: escapeRegex(search.trim()), $options: 'i' };
      conditions.push({
        $or: [
          { action: regex },
          { description: regex },
          { fileName: regex },
          { actorEmail: regex },
        ],
      });
    }

    const query = conditions.length > 0 ? { $and: conditions } : {};

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 15, 1), 100);
    const skip = (pageNum - 1) * limitNum;

    const baseScope = Object.keys(scopeFilter).length > 0 ? scopeFilter : {};

    const [logs, total, availableActions, totalScoped, successCount, failureCount, securityCount] =
      await Promise.all([
        AuditLog.find(query)
          .sort({ timestamp: -1, _id: -1 })
          .skip(skip)
          .limit(limitNum)
          .populate('user', 'fullName email')
          .select('user actorEmail action category file fileName description status metadata timestamp'),
        AuditLog.countDocuments(query),
        AuditLog.distinct('action', baseScope),
        AuditLog.countDocuments(baseScope),
        AuditLog.countDocuments({ ...baseScope, status: 'success' }),
        AuditLog.countDocuments({ ...baseScope, status: 'failure' }),
        AuditLog.countDocuments({
          ...baseScope,
          $or: [{ category: 'security' }, { action: 'Unauthorized access attempt' }],
        }),
      ]);

    return res.status(200).json({
      status: 'success',
      logs,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(Math.ceil(total / limitNum), 1),
      },
      summary: {
        totalEvents: totalScoped,
        successCount,
        failureCount,
        securityAlerts: securityCount,
      },
      availableActions: availableActions.filter(Boolean).sort(),
    });
  } catch (error) {
    return next(error);
  }
};

