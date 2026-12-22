import { apiRequest } from './api.js';

export const auditService = {
  listLogs({
    search = '',
    category = 'all',
    status = 'all',
    action = 'all',
    page = 1,
    limit = 15,
  } = {}) {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (category && category !== 'all') params.set('category', category);
    if (status && status !== 'all') params.set('status', status);
    if (action && action !== 'all') params.set('action', action);
    params.set('page', String(page));
    params.set('limit', String(limit));

    return apiRequest(`/audit?${params.toString()}`);
  },
};

export default auditService;

