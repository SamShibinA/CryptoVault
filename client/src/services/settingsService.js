import { apiRequest } from './api.js';

const settingsService = {
  getOverview() {
    return apiRequest('/settings');
  },
  updateProfile({ fullName, avatar }) {
    const payload = {};
    if (fullName !== undefined) payload.fullName = fullName;
    if (avatar !== undefined) payload.avatar = avatar;
    return apiRequest('/settings/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  changePassword({ currentPassword, newPassword, confirmPassword }) {
    return apiRequest('/settings/password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
    });
  },
  listSessions() {
    return apiRequest('/settings/sessions');
  },
  revokeSession(sessionId) {
    return apiRequest(`/settings/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
  },
  revokeOtherSessions({ includeCurrent = false } = {}) {
    return apiRequest('/settings/sessions/revoke-others', {
      method: 'POST',
      body: JSON.stringify({ includeCurrent }),
    });
  },
  updateNotifications(prefs) {
    return apiRequest('/settings/notifications', {
      method: 'PUT',
      body: JSON.stringify(prefs),
    });
  },
  updatePreferences(prefs) {
    return apiRequest('/settings/preferences', {
      method: 'PUT',
      body: JSON.stringify(prefs),
    });
  },
  deleteAccount({ password, confirmEmail, confirmationText }) {
    return apiRequest('/settings/account', {
      method: 'DELETE',
      body: JSON.stringify({ password, confirmEmail, confirmationText }),
    });
  },
};

export default settingsService;

