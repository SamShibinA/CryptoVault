import { apiRequest } from './api.js';

export const accessService = {
  getFilePolicies(fileId) {
    return apiRequest(`/access/file/${fileId}`);
  },

  shareFile({ fileId, recipientEmail, canRead, canDownload, canWrite }) {
    return apiRequest('/access/share', {
      method: 'POST',
      body: JSON.stringify({ fileId, recipientEmail, canRead, canDownload, canWrite }),
    });
  },

  updatePolicy(policyId, { canRead, canDownload, canWrite }) {
    return apiRequest(`/access/${policyId}`, {
      method: 'PUT',
      body: JSON.stringify({ canRead, canDownload, canWrite }),
    });
  },

  revokePolicy(policyId) {
    return apiRequest(`/access/${policyId}`, {
      method: 'DELETE',
    });
  },

  getSharedWithMe() {
    return apiRequest('/access/shared-with-me');
  },
};

export default accessService;

