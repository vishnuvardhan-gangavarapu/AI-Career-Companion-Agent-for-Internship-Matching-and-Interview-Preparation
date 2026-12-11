import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
export const TOKEN_STORAGE_KEY = 'internmatch_ai_jwt';
export const NOTIFICATIONS_CHANGED_EVENT = 'internmatch:notifications-changed';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    const method = (response?.config?.method || 'get').toLowerCase();
    const url = response?.config?.url || '';
    if (method !== 'get' && !url.includes('/api/notifications')) {
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
    }
    return response;
  },
  (error) => {
    const status = error?.response?.status;
    const reqUrl = error?.config?.url || '';
    if (status === 401 && !reqUrl.includes('/api/auth/login')) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem('access_token');
      localStorage.removeItem('token');
      window.dispatchEvent(new Event('internmatch:unauthorized'));
      if (window.location.pathname !== '/login' && window.location.pathname !== '/') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export function getAuthenticatedMediaUrl(relativeApiPath) {
  if (!relativeApiPath) return null;
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  const fullUrl = relativeApiPath.startsWith('http')
    ? relativeApiPath
    : `${API_BASE_URL}${relativeApiPath}`;
  if (!token) return fullUrl;
  const separator = fullUrl.includes('?') ? '&' : '?';
  return `${fullUrl}${separator}token=${encodeURIComponent(token)}`;
}

export function extractErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((d) => {
        const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : '';
        return field ? `${field}: ${d.msg}` : d.msg || String(d);
      })
      .join(', ');
  }
  return err?.message || fallback;
}

export default api;