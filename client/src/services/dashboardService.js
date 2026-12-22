import { apiRequest } from './api.js';

export const dashboardService = {
  getSummary() {
    return apiRequest('/dashboard/summary');
  },
  getMyFiles() {
    return apiRequest('/dashboard/files');
  },
  getSharedFiles() {
    return apiRequest('/dashboard/shared-files');
  },
  getActivityLogs() {
    return apiRequest('/dashboard/activity');
  },
  getNotifications() {
    return apiRequest('/dashboard/notifications');
  },
};

export default dashboardService;

