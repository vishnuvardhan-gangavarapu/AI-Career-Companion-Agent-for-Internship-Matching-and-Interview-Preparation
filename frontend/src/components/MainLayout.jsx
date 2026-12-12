import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import '../styles/MainLayout.css';
import api, {
  API_BASE_URL,
  NOTIFICATIONS_CHANGED_EVENT,
  TOKEN_STORAGE_KEY,
} from '../api/client';
import { ACTIVITY_STORAGE_KEY, RESUME_SYNC_EVENT, useAuth } from '../context/AuthContext';
import FloatingAiAssistant from './FloatingAiAssistant';
import {
  ApplicationsColorIcon,
  AtsBuilderColorIcon,
  BellColorIcon,
  BriefcaseColorIcon,
  DashboardColorIcon,
  LockColorIcon,
  PrepAgentColorIcon,
  PrepChatColorIcon,
  ProfileColorIcon,
  ResumeColorIcon,
  SavedBookmarkColorIcon,
  SearchColorIcon,
  SettingsColorIcon,
  SkillGapColorIcon,
  SparklesColorIcon,
} from './ColoredIcons';

const SIDEBAR_GROUPS = [
  {
    groupLabel: 'Core Workspace',
    items: [
      { path: '/dashboard', label: 'Dashboard', icon: DashboardColorIcon, requiresResume: false, allowWhenDeactivated: true },
      { path: '/resumes', label: 'Resumes', icon: ResumeColorIcon, requiresResume: false, allowWhenDeactivated: false },
      { path: '/ats-builder', label: 'ATS & Builder', icon: AtsBuilderColorIcon, requiresResume: false, allowWhenDeactivated: false },
      { path: '/opportunities', label: 'Internships & Jobs', icon: BriefcaseColorIcon, requiresResume: false, allowWhenDeactivated: false },
    ],
  },
  {
    groupLabel: 'Career & Prep',
    items: [
      { path: '/saved', label: 'Saved', icon: SavedBookmarkColorIcon, requiresResume: true, allowWhenDeactivated: false },
      { path: '/applications', label: 'Applications', icon: ApplicationsColorIcon, requiresResume: true, allowWhenDeactivated: false },
      { path: '/skill-gap', label: 'Skill Gap', icon: SkillGapColorIcon, requiresResume: true, allowWhenDeactivated: false },
      { path: '/prep-agent', label: 'Prep Agent', icon: PrepAgentColorIcon, requiresResume: true, allowWhenDeactivated: false },
      { path: '/prep-chat', label: 'Prep Chat', icon: PrepChatColorIcon, requiresResume: true, allowWhenDeactivated: false },
    ],
  },
  {
    groupLabel: 'Account',
    items: [
      { path: '/profile', label: 'Profile', icon: ProfileColorIcon, requiresResume: false, allowWhenDeactivated: false },
      { path: '/settings', label: 'Settings', icon: SettingsColorIcon, requiresResume: false, allowWhenDeactivated: true },
    ],
  },
];

function formatNotifTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function buildAuthenticatedMediaUrl(rawPath) {
  if (!rawPath) return null;
  if (rawPath.startsWith('data:') || rawPath.startsWith('blob:')) return rawPath;
  const base = (API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
  const full = rawPath.startsWith('http')
    ? rawPath
    : `${base}${rawPath.startsWith('/') ? '' : '/'}${rawPath}`;
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (!token) return full;
  const sep = full.includes('?') ? '&' : '?';
  return `${full}${sep}token=${encodeURIComponent(token)}`;
}

export default function MainLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [photoLoadError, setPhotoLoadError] = useState(false);

  const [aiHealth, setAiHealth] = useState({
    online: false,
    checking: true,
    backendOk: true,
    detail: 'Verifying InternMatch AI services...',
    checkedAt: '',
  });
  const [aiHealthOpen, setAiHealthOpen] = useState(false);

  const [aiAssistantOpen, setAiAssistantOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const aiHealthRef = useRef(null);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const isDeactivated =
    user?.account_status === 'deactivated' || user?.workspace_mode === 'deactivated';

  const isMainMode =
    !isDeactivated &&
    Boolean(
      user?.has_active_analyzed_resume ||
        user?.has_analyzed_resume ||
        user?.resume_analyzed ||
        user?.active_resume ||
        user?.active_resume_id ||
        user?.workspace_mode === 'main'
    );

  // Lock background scroll when mobile drawer is open
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  useEffect(() => {
    setPhotoLoadError(false);
  }, [user?.profile_photo_url]);

  const avatarSrc = !photoLoadError
    ? buildAuthenticatedMediaUrl(user?.profile_photo_url)
    : null;

  const checkAiHealthStatus = useCallback(async () => {
    setAiHealth((prev) => ({ ...prev, checking: true }));
    try {
      const [aiRes, sysRes] = await Promise.allSettled([
        api.get('/api/health/ai'),
        api.get('/api/health'),
      ]);

      const nowTime = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      if (aiRes.status === 'fulfilled') {
        const d = aiRes.value?.data || {};
        const explicitlyOff =
          d.ai_active === false ||
          d.status === 'offline' ||
          d.status === 'error';

        setAiHealth({
          online: !explicitlyOff,
          checking: false,
          backendOk: sysRes.status === 'fulfilled',
          detail: !explicitlyOff
            ? 'All AI resume analysis, interview coaching, and copilot services are online.'
            : 'AI inference service is currently unavailable. Please retry in a moment.',
          checkedAt: nowTime,
        });
      } else {
        setAiHealth({
          online: false,
          checking: false,
          backendOk: sysRes.status === 'fulfilled',
          detail: 'AI inference service is currently unreachable.',
          checkedAt: nowTime,
        });
      }
    } catch {
      setAiHealth({
        online: false,
        checking: false,
        backendOk: false,
        detail: 'Workspace health service did not respond.',
        checkedAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      });
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    try {
      const { data } = await api.get('/api/notifications', {
        params: { _t: Date.now() },
      });
      const list = Array.isArray(data?.notifications) ? data.notifications : [];
      setNotifications(list);
      setUnreadCount(
        typeof data?.unread_count === 'number'
          ? data.unread_count
          : list.filter((n) => !n.is_read).length
      );
    } catch (_) {}
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications, location.pathname, user?.id]);

  useEffect(() => {
    checkAiHealthStatus();

    const handleInstantNotifRefresh = () => {
      loadNotifications();
    };

    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, handleInstantNotifRefresh);
    window.addEventListener(RESUME_SYNC_EVENT, handleInstantNotifRefresh);
    window.addEventListener('focus', handleInstantNotifRefresh);

    const healthInterval = setInterval(checkAiHealthStatus, 30000);
    const notifInterval = setInterval(loadNotifications, 8000);

    return () => {
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, handleInstantNotifRefresh);
      window.removeEventListener(RESUME_SYNC_EVENT, handleInstantNotifRefresh);
      window.removeEventListener('focus', handleInstantNotifRefresh);
      clearInterval(healthInterval);
      clearInterval(notifInterval);
    };
  }, [checkAiHealthStatus, loadNotifications]);

  // Strict 1-Hour (60-Minute) Inactivity Auto-Logout (Mobile Sleep + Multi-Tab Safe)
  useEffect(() => {
    const TIMEOUT_MS = 60 * 60 * 1000;
    let isLoggingOut = false;

    const triggerAutoLogout = async () => {
      if (isLoggingOut) return;
      isLoggingOut = true;
      localStorage.removeItem(ACTIVITY_STORAGE_KEY);
      localStorage.removeItem('internmatch_manual_logout');
      await logout();
      navigate('/login', {
        replace: true,
        state: {
          successMsg: 'Session expired after 1 hour of inactivity. Please log in again.',
        },
      });
    };

    const checkInactivity = () => {
      const lastRaw = localStorage.getItem(ACTIVITY_STORAGE_KEY);
      const lastTs = lastRaw ? Number(lastRaw) : Date.now();
      if (Date.now() - lastTs >= TIMEOUT_MS) {
        triggerAutoLogout();
        return true;
      }
      return false;
    };

    if (!localStorage.getItem(ACTIVITY_STORAGE_KEY)) {
      localStorage.setItem(ACTIVITY_STORAGE_KEY, String(Date.now()));
    } else if (checkInactivity()) {
      return;
    }

    let lastWrite = Date.now();
    const recordUserActivity = () => {
      if (checkInactivity()) return;
      const now = Date.now();
      if (now - lastWrite > 5000) {
        localStorage.setItem(ACTIVITY_STORAGE_KEY, String(now));
        lastWrite = now;
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity();
      }
    };

    const handleStorageSync = (e) => {
      if (e.key === TOKEN_STORAGE_KEY && !e.newValue) {
        const isManual = localStorage.getItem('internmatch_manual_logout') === '1';
        navigate(isManual ? '/' : '/login', { replace: true });
      }
    };

    const checkInterval = setInterval(checkInactivity, 15000);

    window.addEventListener('mousemove', recordUserActivity, { passive: true });
    window.addEventListener('keydown', recordUserActivity);
    window.addEventListener('click', recordUserActivity);
    window.addEventListener('touchstart', recordUserActivity, { passive: true });
    window.addEventListener('scroll', recordUserActivity, { passive: true });
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('storage', handleStorageSync);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      clearInterval(checkInterval);
      window.removeEventListener('mousemove', recordUserActivity);
      window.removeEventListener('keydown', recordUserActivity);
      window.removeEventListener('click', recordUserActivity);
      window.removeEventListener('touchstart', recordUserActivity);
      window.removeEventListener('scroll', recordUserActivity);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('storage', handleStorageSync);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [logout, navigate]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (aiHealthRef.current && !aiHealthRef.current.contains(e.target)) setAiHealthOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const initials = (user?.full_name || user?.email || 'U')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleHamburgerClick = () => {
    if (window.innerWidth < 1024) {
      setMobileOpen((prev) => !prev);
    } else {
      setSidebarOpen((prev) => !prev);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (isDeactivated) {
      navigate('/settings');
      return;
    }
    const q = searchQuery.trim();
    navigate(q ? `/opportunities?q=${encodeURIComponent(q)}` : '/opportunities');
  };

  const handleMarkOneRead = async (id) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
    try {
      const { data } = await api.patch(`/api/notifications/${id}/read`);
      if (typeof data?.unread_count === 'number') {
        setUnreadCount(data.unread_count);
      }
    } catch (_) {}
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    try {
      await api.patch('/api/notifications/read-all');
    } catch (_) {}
  };

  const handleDeleteOne = async (id, wasUnread) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    if (wasUnread) setUnreadCount((c) => Math.max(0, c - 1));
    try {
      const { data } = await api.delete(`/api/notifications/${id}`);
      if (typeof data?.unread_count === 'number') {
        setUnreadCount(data.unread_count);
      }
    } catch (_) {}
  };

  const handleClearAll = async () => {
    setNotifications([]);
    setUnreadCount(0);
    try {
      await api.delete('/api/notifications');
    } catch (_) {}
  };

  const handleLogout = async () => {
    setProfileOpen(false);
    localStorage.setItem('internmatch_manual_logout', '1');
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div
      style={{
        paddingTop: 'max(0.625rem, var(--safe-top))',
        paddingBottom: 'max(0.625rem, var(--safe-bottom))',
        paddingLeft: 'max(0.625rem, var(--safe-left))',
        paddingRight: 'max(0.625rem, var(--safe-right))',
      }}
      className="ws-root flex min-h-dvh sm:p-4 gap-3 sm:gap-4"
    >
      <div className="ws-bg-mesh" />
      <div className="ws-ribbon ws-ribbon-1" />
      <div className="ws-ribbon ws-ribbon-2" />

      {/* Mobile Backdrop */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-slate-900/25 backdrop-blur-sm z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* DETACHED ULTRA-FROSTED LIQUID GLASS SIDEBAR WITH CAPSULE ITEMS */}
      <aside
        className={`ws-sidebar-floating fixed lg:sticky lg:self-start top-2.5 sm:top-4 left-2.5 sm:left-0 z-50 h-[calc(100dvh-1.25rem)] sm:h-[calc(100dvh-2rem)] rounded-[2.1rem] shrink-0 flex flex-col py-4 transition-all duration-200 ${
          sidebarOpen ? 'w-64 px-3.5' : 'w-20 px-2.5'
        } ${mobileOpen ? 'translate-x-0 !w-64 !px-3.5' : '-translate-x-[120%] lg:translate-x-0'}`}
      >
        <div
          className={`flex items-center ${
            sidebarOpen || mobileOpen ? 'justify-between px-2' : 'justify-center'
          } pt-1 pb-3 mb-3 border-b border-white/80 shrink-0`}
        >
          <Link
            to="/dashboard"
            onClick={() => setMobileOpen(false)}
            title="InternMatch AI Dashboard"
            className="flex items-center shrink-0 cursor-pointer"
          >
            {sidebarOpen || mobileOpen ? (
              <img
                src="/logo.png"
                alt="InternMatch AI"
                className="h-9 w-auto max-w-[185px] object-contain transition-opacity duration-200"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-white/85 backdrop-blur-xl border border-white shadow-sm flex items-center justify-center p-1.5 hover:scale-105 transition-transform">
                <img
                  src="/icon.svg"
                  alt="InternMatch AI"
                  className="w-full h-full object-contain"
                />
              </div>
            )}
          </Link>

          {mobileOpen && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="lg:hidden ws-pill-btn w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-slate-800 cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto overflow-x-visible pr-0.5 overscroll-contain">
          {SIDEBAR_GROUPS.map((group) => (
            <div key={group.groupLabel} className="space-y-1">
              {(sidebarOpen || mobileOpen) && (
                <div className="px-3.5 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-600 truncate">
                  {group.groupLabel}
                </div>
              )}

              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path;
                const lockedByDeactivation = isDeactivated && !item.allowWhenDeactivated;
                const lockedByResume = !isDeactivated && item.requiresResume && !isMainMode;
                const isLocked = lockedByDeactivation || lockedByResume;
                const targetPath = lockedByDeactivation
                  ? '/settings'
                  : lockedByResume
                  ? '/resumes'
                  : item.path;
                const isExpanded = sidebarOpen || mobileOpen;

                return (
                  <Link
                    key={item.path}
                    to={targetPath}
                    onClick={() => setMobileOpen(false)}
                    title={
                      lockedByDeactivation
                        ? 'Reactivate your account in Settings to unlock'
                        : lockedByResume
                        ? 'Analyze your resume to unlock'
                        : item.label
                    }
                    className={`group relative flex items-center ${
                      isExpanded ? 'justify-between px-3.5' : 'justify-center px-2'
                    } py-2.5 rounded-full text-xs font-extrabold transition-all duration-200 cursor-pointer hover:translate-x-0.5 ${
                      isActive
                        ? 'text-blue-800'
                        : isLocked
                        ? 'text-slate-500 hover:text-slate-800 ws-nav-item-hover'
                        : 'text-slate-900 hover:text-blue-700 ws-nav-item-hover'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="ws-sidebar-bubble"
                        transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                        className="absolute inset-0 rounded-full ws-nav-bubble -z-10"
                      />
                    )}

                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-5 h-5 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                          isLocked ? 'opacity-60' : ''
                        }`}
                      />
                      {isExpanded && <span className="truncate">{item.label}</span>}
                    </span>

                    {isExpanded && isLocked && <LockColorIcon className="w-3.5 h-3.5 shrink-0" />}

                    {!isExpanded && (
                      <span className="hidden lg:block pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-150 fixed left-24 z-50 px-3.5 py-1.5 rounded-full bg-white/90 backdrop-blur-2xl border border-white shadow-lg text-[11px] font-extrabold text-slate-900 whitespace-nowrap">
                        {item.label}
                        {lockedByDeactivation
                          ? ' • Reactivate in Settings'
                          : lockedByResume
                          ? ' • Locked'
                          : ''}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </aside>

      {/* DETACHED ULTRA-FROSTED LIQUID GLASS TOP NAVBAR CAPSULE */}
      <div className="flex-1 flex flex-col min-w-0 gap-3.5 sm:gap-5">
        <header className="ws-navbar-floating sticky top-2.5 sm:top-4 z-40 h-14 sm:h-16 rounded-full px-2.5 sm:px-5 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={handleHamburgerClick}
              title={sidebarOpen ? 'Collapse Sidebar to Icons' : 'Expand Sidebar'}
              aria-label="Toggle Sidebar"
              className="ws-pill-btn w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
                <rect x="4" y="6" width="16" height="2.4" rx="1.2" fill="#1D4ED8" />
                <rect x="4" y="10.8" width="12" height="2.4" rx="1.2" fill="#0EA5E9" />
                <rect x="4" y="15.6" width="16" height="2.4" rx="1.2" fill="#7C3AED" />
              </svg>
            </button>

            {/* Quick Search Shortcut on Mobile Screens (< sm) */}
            <button
              type="button"
              onClick={() => navigate(isDeactivated ? '/settings' : '/opportunities')}
              aria-label="Search Opportunities"
              className="sm:hidden ws-pill-btn w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
            >
              <SearchColorIcon className="w-4 h-4" />
            </button>

            <form
              onSubmit={handleSearchSubmit}
              className="hidden sm:flex flex-1 max-w-md ws-search-pill rounded-full px-4 py-2 items-center gap-2.5"
            >
              <SearchColorIcon className="w-4 h-4 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isDeactivated
                    ? 'Account deactivated — reactivate in Settings...'
                    : 'Search jobs, skills, companies, or prep...'
                }
                className="w-full bg-transparent text-xs font-semibold text-slate-900 placeholder:text-slate-600 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </form>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {/* Liquid Glass AI Health Status Capsule & Popover */}
            <div className="relative" ref={aiHealthRef}>
              <button
                type="button"
                onClick={() => {
                  const next = !aiHealthOpen;
                  setAiHealthOpen(next);
                  setNotifOpen(false);
                  setProfileOpen(false);
                  if (next) checkAiHealthStatus();
                }}
                title="View Live AI & Workspace Status"
                className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold cursor-pointer ${
                  aiHealth.online ? 'ws-status-capsule-online' : 'ws-status-capsule-offline'
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    aiHealth.checking
                      ? 'bg-amber-500 animate-ping'
                      : aiHealth.online
                      ? 'bg-emerald-600 animate-pulse'
                      : 'bg-rose-600'
                  }`}
                />
                <span className="hidden sm:inline">
                  {aiHealth.checking
                    ? 'Checking...'
                    : aiHealth.online
                    ? 'AI Active'
                    : 'AI Offline'}
                </span>
              </button>

              <AnimatePresence>
                {aiHealthOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className="ws-dropdown-panel fixed sm:absolute right-3 sm:right-0 top-20 sm:top-auto sm:mt-3 w-[calc(100vw-1.5rem)] max-w-80 rounded-[1.85rem] p-4 z-50 space-y-3 overflow-hidden"
                  >
                    <div className="flex items-center justify-between pb-2.5 border-b border-white/80">
                      <div className="flex items-center gap-2">
                        <SparklesColorIcon className="w-4 h-4" />
                        <span className="text-xs font-extrabold text-slate-950">
                          AI & Workspace Health
                        </span>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                          aiHealth.online
                            ? 'bg-emerald-50/90 text-emerald-800 border-emerald-200'
                            : 'bg-rose-50/90 text-rose-800 border-rose-200'
                        }`}
                      >
                        {aiHealth.online ? 'Operational' : 'Offline'}
                      </span>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="p-3 rounded-2xl bg-white/70 backdrop-blur-xl border border-white flex items-center justify-between shadow-2xs">
                        <span className="font-bold text-slate-800">Neural AI Engine</span>
                        <span
                          className={`font-extrabold ${
                            aiHealth.online ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {aiHealth.online ? '✓ Active' : '✕ Offline'}
                        </span>
                      </div>

                      <div className="p-3 rounded-2xl bg-white/70 backdrop-blur-xl border border-white flex items-center justify-between shadow-2xs">
                        <span className="font-bold text-slate-800">Workspace Server</span>
                        <span
                          className={`font-extrabold ${
                            aiHealth.backendOk ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {aiHealth.backendOk ? '✓ Healthy' : '✕ Unreachable'}
                        </span>
                      </div>

                      <p className="text-[11px] font-semibold text-slate-700 leading-relaxed px-1 pt-0.5">
                        {aiHealth.detail}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2.5 border-t border-white/80">
                      <span className="text-[10px] font-bold text-slate-600">
                        {aiHealth.checkedAt ? `Updated ${aiHealth.checkedAt}` : 'Live monitor'}
                      </span>
                      <button
                        type="button"
                        onClick={checkAiHealthStatus}
                        disabled={aiHealth.checking}
                        className="ws-btn-primary px-3.5 py-1.5 rounded-full text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        {aiHealth.checking ? 'Checking...' : 'Re-check Now'}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Real Backend Notifications Capsule */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  setAiHealthOpen(false);
                  setProfileOpen(false);
                  if (next) loadNotifications();
                }}
                aria-label="Notifications"
                className="ws-pill-btn relative w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
              >
                <BellColorIcon className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center shadow-xs">
                    {unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className="ws-dropdown-panel fixed sm:absolute right-3 sm:right-0 top-20 sm:top-auto sm:mt-3 w-[calc(100vw-1.5rem)] max-w-88 rounded-[1.85rem] p-4 z-50 space-y-3"
                  >
                    <div className="flex items-center justify-between pb-2.5 border-b border-white/80 gap-2">
                      <span className="text-xs font-extrabold text-slate-950">
                        Notifications ({unreadCount} unread)
                      </span>
                      <div className="flex items-center gap-2.5">
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllRead}
                            className="text-[11px] font-extrabold text-blue-700 hover:underline cursor-pointer"
                          >
                            Mark all read
                          </button>
                        )}
                        {notifications.length > 0 && (
                          <button
                            type="button"
                            onClick={handleClearAll}
                            className="text-[11px] font-extrabold text-rose-600 hover:underline cursor-pointer"
                          >
                            Clear all
                          </button>
                        )}
                      </div>
                    </div>

                    {notifications.length === 0 ? (
                      <div className="py-6 text-center text-xs font-semibold text-slate-700">
                        No notifications right now.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                        {notifications.map((n) => {
                          const isUnread = !n.is_read;
                          return (
                            <div
                              key={n.id}
                              onClick={() => isUnread && handleMarkOneRead(n.id)}
                              className={`p-3 rounded-2xl border text-xs space-y-1 transition cursor-pointer backdrop-blur-xl ${
                                isUnread
                                  ? 'bg-blue-50/80 border-blue-200/90'
                                  : 'bg-white/65 border-white'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="font-extrabold text-slate-950">{n.title}</span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteOne(n.id, isUnread);
                                  }}
                                  title="Delete notification"
                                  className="text-[11px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                                >
                                  ✕
                                </button>
                              </div>
                              <p className="text-[11px] text-slate-700 font-medium leading-snug">{n.message}</p>
                              <div className="text-[10px] font-semibold text-slate-500">
                                {formatNotifTime(n.created_at)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Profile Capsule Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setAiHealthOpen(false);
                  setNotifOpen(false);
                }}
                className="ws-pill-btn pl-1.5 pr-2.5 sm:pr-3 py-1 rounded-full flex items-center gap-1.5 sm:gap-2 cursor-pointer"
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={user?.full_name || 'Profile'}
                    onError={() => setPhotoLoadError(true)}
                    className="w-8 h-8 rounded-full object-cover border border-white shadow-2xs shrink-0"
                  />
                ) : (
                  <span className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-700 via-sky-600 to-violet-700 text-white text-xs font-extrabold flex items-center justify-center shadow-2xs shrink-0">
                    {initials}
                  </span>
                )}
                <span className="hidden md:inline text-xs font-extrabold text-slate-900 max-w-[100px] truncate">
                  {(user?.full_name || 'Student').split(' ')[0]}
                </span>
                <svg viewBox="0 0 20 20" className="w-4 h-4 text-slate-700" fill="currentColor">
                  <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
                </svg>
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className="ws-dropdown-panel fixed sm:absolute right-3 sm:right-0 top-20 sm:top-auto sm:mt-3 w-[calc(100vw-1.5rem)] max-w-64 rounded-[1.85rem] p-3.5 z-50 space-y-2"
                  >
                    <div className="px-2.5 py-2 border-b border-white/80 flex items-center gap-2.5">
                      {avatarSrc ? (
                        <img
                          src={avatarSrc}
                          alt={user?.full_name || 'Profile'}
                          onError={() => setPhotoLoadError(true)}
                          className="w-9 h-9 rounded-full object-cover border border-white shadow-2xs shrink-0"
                        />
                      ) : (
                        <span className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-700 via-sky-600 to-violet-700 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                          {initials}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-950 truncate">
                          {user?.full_name || 'Student'}
                        </div>
                        <div className="text-[11px] font-medium text-slate-600 truncate">
                          {user?.email}
                        </div>
                      </div>
                    </div>

                    {!isDeactivated && (
                      <Link
                        to="/profile"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-2xl text-xs font-extrabold text-slate-900 hover:bg-white/75 hover:text-blue-800 transition cursor-pointer"
                      >
                        <ProfileColorIcon className="w-4 h-4" />
                        <span>My Profile</span>
                      </Link>
                    )}

                    <Link
                      to="/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-2xl text-xs font-extrabold text-slate-900 hover:bg-white/75 hover:text-blue-800 transition cursor-pointer"
                    >
                      <SettingsColorIcon className="w-4 h-4" />
                      <span>{isDeactivated ? 'Reactivate Account' : 'Account Settings'}</span>
                    </Link>

                    <div className="pt-1 border-t border-white/80">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full text-left flex items-center justify-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-extrabold text-rose-700 bg-rose-50/85 hover:bg-rose-100 border border-rose-200 transition cursor-pointer"
                      >
                        <span>↪</span>
                        <span>Log Out</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Global Deactivated Account Banner */}
        {isDeactivated && location.pathname !== '/settings' && (
          <div className="max-w-7xl w-full mx-auto px-4 py-3 rounded-2xl bg-rose-50/90 backdrop-blur-2xl border border-rose-200 text-xs font-extrabold text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
            <span>
              ⚠️ Your account is currently deactivated. All workspace features are locked until you
              reactivate your account in Settings.
            </span>
            <Link
              to="/settings"
              className="px-4 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold shrink-0 text-center transition"
            >
              Reactivate in Settings →
            </Link>
          </div>
        )}

        {/* Smooth Page Transition Container (pb-24 clears the Floating AI Copilot on every page & mobile device) */}
        <motion.main
          key={location.pathname}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="flex-1 min-w-0 max-w-7xl w-full mx-auto pb-24"
        >
          <Outlet context={{ isMainMode, isDeactivated }} />
        </motion.main>
      </div>

      {/* 24/7 Floating AI Assistant (Remains Active Even When Deactivated) */}
      <FloatingAiAssistant
        open={aiAssistantOpen}
        setOpen={setAiAssistantOpen}
      />
    </div>
  );
}