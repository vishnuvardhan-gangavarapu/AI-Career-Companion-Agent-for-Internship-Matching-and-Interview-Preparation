import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, { TOKEN_STORAGE_KEY } from '../api/client';

const AuthContext = createContext(null);
export const ACTIVITY_STORAGE_KEY = 'internmatch_last_activity_ts';
export const RESUME_SYNC_EVENT = 'internmatch:resume-synced';
export const PREP_CHAT_FRESH_KEY = 'internmatch_prep_chat_fresh';

const DEACTIVATED_FEATURES = ['dashboard', 'settings'];
const DEFAULT_MODE_FEATURES = ['dashboard', 'profile', 'resumes', 'ats_builder', 'internships', 'settings'];
const MAIN_MODE_FEATURES = [
  'dashboard',
  'profile',
  'resumes',
  'ats_builder',
  'internships',
  'saved',
  'applications',
  'skill_gap',
  'prep_agent',
  'prep_chat',
  'settings',
];

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [aiStatus, setAiStatus] = useState({ ai_active: true, checking: true });

  const clearClientSession = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(ACTIVITY_STORAGE_KEY);
    sessionStorage.clear();
    setUser(null);
  }, []);

  const refreshSessionState = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const { data } = await api.get('/api/auth/me');
      localStorage.setItem(ACTIVITY_STORAGE_KEY, String(Date.now()));
      setUser((prev) => ({ ...(prev || {}), ...data }));
      window.dispatchEvent(new CustomEvent(RESUME_SYNC_EVENT, { detail: data }));
      return data;
    } catch {
      clearClientSession();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearClientSession]);

  const checkAiHealth = useCallback(async () => {
    try {
      const { data } = await api.get('/api/health/ai');
      setAiStatus({
        ai_active: Boolean(data?.ai_active),
        reasoning_model: data?.reasoning_model || '',
        checking: false,
      });
    } catch {
      setAiStatus({ ai_active: false, checking: false });
    }
  }, []);

  useEffect(() => {
    refreshSessionState();
    checkAiHealth();
    const aiInterval = setInterval(checkAiHealth, 30000);
    const handleUnauthorized = () => clearClientSession();
    window.addEventListener('internmatch:unauthorized', handleUnauthorized);
    return () => {
      clearInterval(aiInterval);
      window.removeEventListener('internmatch:unauthorized', handleUnauthorized);
    };
  }, [refreshSessionState, checkAiHealth, clearClientSession]);

  const loginWithCredentials = async (email, password) => {
    clearClientSession();
    localStorage.removeItem('internmatch_manual_logout');
    const { data } = await api.post('/api/auth/login', { email, password });
    localStorage.setItem(TOKEN_STORAGE_KEY, data.access_token);
    localStorage.setItem(ACTIVITY_STORAGE_KEY, String(Date.now()));
    sessionStorage.setItem(PREP_CHAT_FRESH_KEY, '1');
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      if (localStorage.getItem(TOKEN_STORAGE_KEY)) {
        await api.post('/api/auth/logout');
      }
    } catch {
      // Ignore network/401 errors during logout
    } finally {
      clearClientSession();
    }
  };

  const updateSessionUser = useCallback((nextUserState) => {
    if (!nextUserState) return;
    setUser((prev) => {
      const merged = { ...(prev || {}), ...nextUserState };
      window.dispatchEvent(new CustomEvent(RESUME_SYNC_EVENT, { detail: merged }));
      return merged;
    });
  }, []);

  const hasFeatureAccess = useCallback(
    (featureKey) => {
      if (!user) return false;
      if (user.account_status === 'deactivated' || user.workspace_mode === 'deactivated') {
        return DEACTIVATED_FEATURES.includes(featureKey);
      }
      if (
        user.workspace_mode === 'main' ||
        Boolean(user.has_active_analyzed_resume) ||
        Boolean(user.active_resume)
      ) {
        return MAIN_MODE_FEATURES.includes(featureKey);
      }
      return DEFAULT_MODE_FEATURES.includes(featureKey);
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        aiStatus,
        loginWithCredentials,
        logout,
        refreshSessionState,
        updateSessionUser,
        hasFeatureAccess,
        clearClientSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}