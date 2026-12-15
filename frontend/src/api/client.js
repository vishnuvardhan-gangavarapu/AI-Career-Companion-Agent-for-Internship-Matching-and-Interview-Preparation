import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
export const TOKEN_STORAGE_KEY = 'internmatch_ai_jwt';
export const NOTIFICATIONS_CHANGED_EVENT = 'internmatch:notifications-changed';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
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

function humanizeFieldName(rawField) {
  if (!rawField) return '';
  return String(rawField)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function sanitizeRawErrorText(rawText, status, fallback) {
  const msg = String(rawText || '').trim();
  const lower = msg.toLowerCase();

  // Hide raw JSON / Python dict / stack traces from end users
  const looksLikeRawTrace =
    msg.startsWith('{') ||
    msg.startsWith('[') ||
    lower.includes('error code: 400') ||
    lower.includes('json_validate_failed') ||
    lower.includes('traceback') ||
    lower.includes('sqlalchemy') ||
    lower.includes('request failed with status code');

  if (status === 401) {
    return 'Your session has expired or your credentials are incorrect. Please check and try again.';
  }
  if (status === 403) {
    return msg && !looksLikeRawTrace
      ? msg
      : 'You do not have permission to access this feature right now.';
  }
  if (status === 404) {
    return msg && !looksLikeRawTrace
      ? msg
      : 'The requested item could not be found. It may have been removed or updated.';
  }
  if (status === 413) {
    return 'The uploaded file is too large. Please choose a smaller file and try again.';
  }
  if (status === 429 || lower.includes('rate_limit') || lower.includes('too many requests')) {
    return 'Our AI service is handling high traffic right now. Please wait 15–30 seconds and try again.';
  }
  if (status >= 500 || lower.includes('internal server error')) {
    return 'Our server ran into a temporary issue. Please wait a few seconds and try again.';
  }
  if (lower.includes('timeout') || lower.includes('econnaborted')) {
    return 'The request took too long to respond. Please check your internet connection and try again.';
  }
  if (lower.includes('network error') || lower.includes('failed to fetch')) {
    return 'Unable to connect to the server. Please check your internet connection or try again in a moment.';
  }
  if (looksLikeRawTrace || !msg) {
    return fallback;
  }

  return msg;
}

export function extractErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  const status = err?.response?.status;
  const data = err?.response?.data;
  const detail = data?.detail ?? data?.message ?? data?.error;

  if (typeof detail === 'string') {
    return sanitizeRawErrorText(detail, status, fallback);
  }

  if (Array.isArray(detail) && detail.length > 0) {
    const formatted = detail
      .map((d) => {
        if (typeof d === 'string') return d;
        const locList = Array.isArray(d?.loc)
          ? d.loc.filter((part) => !['body', 'query', 'path'].includes(String(part)))
          : [];
        const field = locList.length > 0 ? humanizeFieldName(locList[locList.length - 1]) : '';
        const cleanMsg = String(d?.msg || 'Invalid input')
          .replace(/^Value error,\s*/i, '')
          .replace(/^Assertion failed,\s*/i, '');
        return field ? `${field}: ${cleanMsg}` : cleanMsg;
      })
      .filter(Boolean)
      .join(' • ');

    return formatted || fallback;
  }

  if (detail && typeof detail === 'object' && typeof detail.message === 'string') {
    return sanitizeRawErrorText(detail.message, status, fallback);
  }

  return sanitizeRawErrorText(err?.message, status, fallback);
}

export default api;