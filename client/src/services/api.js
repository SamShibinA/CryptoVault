function normalizeApiBaseUrl() {
  const raw = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '').trim();
  if (!raw) {
    if (import.meta.env.PROD) {
      console.error(
        'Missing VITE_API_URL in production environment. Set VITE_API_URL to your backend origin.'
      );
    }
    return '/api';
  }
  const stripped = raw.replace(/\/+$/, '');
  return stripped.endsWith('/api') ? stripped : `${stripped}/api`;
}

export const API_BASE_URL = normalizeApiBaseUrl();

export const TOKEN_KEY = 'cryptovault_token';

export const getStoredToken = () => {
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
};

export const setStoredToken = (token, rememberMe = true) => {
  clearStoredToken();
  if (rememberMe) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.setItem(TOKEN_KEY, token);
  }
};

export const clearStoredToken = () => {
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
};

export async function apiRequest(endpoint, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      credentials: 'include',
      ...options,
      headers,
    });
  } catch (err) {
    const networkError = new Error(
      'Unable to connect to the CryptoVault server. Please verify your network connection and backend availability.'
    );
    networkError.isNetworkError = true;
    networkError.cause = err;
    throw networkError;
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new Error(data?.message || `Request failed with status ${response.status}`);
    error.status = response.status;
    error.errors = data?.errors || {};
    throw error;
  }

  return data;
}

export async function checkHealth() {
  return apiRequest('/health');
}

export default {
  baseUrl: API_BASE_URL,
  apiRequest,
  checkHealth,
};
