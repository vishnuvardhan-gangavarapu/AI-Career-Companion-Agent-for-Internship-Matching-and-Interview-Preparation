import React, { useId } from 'react';

function useSafeId(prefix) {
  const raw = useId();
  return `${prefix}-${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

export function DashboardColorIcon({ className = 'w-5 h-5' }) {
  const id = useSafeId('ic-dash');
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-1`} x1="2" y1="2" x2="11" y2="11" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2563EB" />
          <stop offset="1" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient id={`${id}-2`} x1="13" y1="2" x2="22" y2="11" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7C3AED" />
          <stop offset="1" stopColor="#C084FC" />
        </linearGradient>
        <linearGradient id={`${id}-3`} x1="2" y1="13" x2="11" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#059669" />
          <stop offset="1" stopColor="#34D399" />
        </linearGradient>
        <linearGradient id={`${id}-4`} x1="13" y1="13" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F59E0B" />
          <stop offset="1" stopColor="#FB7185" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="8" height="8" rx="2.5" fill={`url(#${id}-1)`} />
      <rect x="13" y="3" width="8" height="8" rx="2.5" fill={`url(#${id}-2)`} />
      <rect x="3" y="13" width="8" height="8" rx="2.5" fill={`url(#${id}-3)`} />
      <rect x="13" y="13" width="8" height="8" rx="2.5" fill={`url(#${id}-4)`} />
    </svg>
  );
}

export function ResumeColorIcon({ className = 'w-5 h-5' }) {
  const id = useSafeId('ic-res');
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-bg`} x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2563EB" />
          <stop offset="1" stopColor="#06B6D4" />
        </linearGradient>
      </defs>
      <path
        d="M6 2.5h8.5L19.5 7.5V19.5A2.5 2.5 0 0 1 17 22H6a2.5 2.5 0 0 1-2.5-2.5v-14.5A2.5 2.5 0 0 1 6 2.5Z"
        fill={`url(#${id}-bg)`}
      />
      <path d="M14.5 2.5V7.5H19.5" fill="#BAE6FD" />
      <rect x="7" y="10.5" width="9" height="1.8" rx="0.9" fill="#FFFFFF" />
      <rect x="7" y="14" width="7" height="1.8" rx="0.9" fill="#E0F2FE" />
      <rect x="7" y="17.5" width="5" height="1.8" rx="0.9" fill="#BAE6FD" />
    </svg>
  );
}

export function AtsBuilderColorIcon({ className = 'w-5 h-5' }) {
  const id = useSafeId('ic-ats');
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-1`} x1="3" y1="4" x2="21" y2="12" gradientUnits="userSpaceOnUse">
          <stop stopColor="#10B981" />
          <stop offset="1" stopColor="#0EA5E9" />
        </linearGradient>
        <linearGradient id={`${id}-2`} x1="3" y1="12" x2="21" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6366F1" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <path d="M12 3L21 7.5L12 12L3 7.5L12 3Z" fill={`url(#${id}-1)`} />
      <path d="M3 12.2L12 16.7L21 12.2L19.2 11.3L12 14.9L4.8 11.3L3 12.2Z" fill={`url(#${id}-2)`} />
      <path d="M3 16.5L12 21L21 16.5L19.2 15.6L12 19.2L4.8 15.6L3 16.5Z" fill="#3B82F6" />
    </svg>
  );
}

export function BriefcaseColorIcon({ className = 'w-5 h-5' }) {
  const id = useSafeId('ic-job');
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-bg`} x1="2" y1="7" x2="22" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4F46E5" />
          <stop offset="1" stopColor="#EC4899" />
        </linearGradient>
      </defs>
      <path d="M9 6V4.8C9 3.8 9.8 3 10.8 3h2.4c1 0 1.8.8 1.8 1.8V6" stroke="#6366F1" strokeWidth="2.2" />
      <rect x="2.5" y="6.5" width="19" height="14" rx="3.5" fill={`url(#${id}-bg)`} />
      <path d="M2.5 11.5h19v2h-19v-2Z" fill="#FFFFFF" fillOpacity="0.28" />
      <rect x="10" y="10.5" width="4" height="3.5" rx="1" fill="#FDE047" />
    </svg>
  );
}

export function SavedBookmarkColorIcon({ className = 'w-5 h-5' }) {
  const id = useSafeId('ic-save');
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-bg`} x1="5" y1="2" x2="19" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F59E0B" />
          <stop offset="1" stopColor="#EF4444" />
        </linearGradient>
      </defs>
      <path
        d="M6 3.5A2.5 2.5 0 0 1 8.5 1h7A2.5 2.5 0 0 1 18 3.5v18.2a.8.8 0 0 1-1.3.63L12 18.7l-4.7 3.63a.8.8 0 0 1-1.3-.63V3.5Z"
        fill={`url(#${id}-bg)`}
      />
      <path d="M12 6.2l1.15 2.33 2.57.37-1.86 1.81.44 2.56L12 12.06l-2.3 1.21.44-2.56-1.86-1.81 2.57-.37L12 6.2Z" fill="#FEF9C3" />
    </svg>
  );
}

export function ApplicationsColorIcon({ className = 'w-5 h-5' }) {
  const id = useSafeId('ic-app');
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-bg`} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#059669" />
          <stop offset="1" stopColor="#0EA5E9" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="18" height="18" rx="4.5" fill={`url(#${id}-bg)`} />
      <path d="M8 12.3l2.7 2.7L16.3 9.4" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SkillGapColorIcon({ className = 'w-5 h-5' }) {
  const id = useSafeId('ic-skill');
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-bg`} x1="2" y1="4" x2="22" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7C3AED" />
          <stop offset="0.5" stopColor="#2563EB" />
          <stop offset="1" stopColor="#10B981" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="9.5" fill={`url(#${id}-bg)`} />
      <circle cx="12" cy="12" r="5.5" stroke="#FFFFFF" strokeWidth="1.8" strokeOpacity="0.85" />
      <circle cx="12" cy="12" r="2.2" fill="#FDE047" />
    </svg>
  );
}

export function PrepAgentColorIcon({ className = 'w-5 h-5' }) {
  const id = useSafeId('ic-agent');
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-bg`} x1="3" y1="2" x2="21" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8B5CF6" />
          <stop offset="1" stopColor="#EC4899" />
        </linearGradient>
      </defs>
      <rect x="8.5" y="2.5" width="7" height="11" rx="3.5" fill={`url(#${id}-bg)`} />
      <path d="M5 10.5a7 7 0 0 0 14 0" stroke="#6366F1" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M12 17.5v4M8.5 21.5h7" stroke="#2563EB" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function PrepChatColorIcon({ className = 'w-5 h-5' }) {
  const id = useSafeId('ic-chat');
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-bg`} x1="2" y1="3" x2="22" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0284C7" />
          <stop offset="1" stopColor="#6366F1" />
        </linearGradient>
      </defs>
      <path
        d="M4 5.5A3.5 3.5 0 0 1 7.5 2h9A3.5 3.5 0 0 1 20 5.5v7A3.5 3.5 0 0 1 16.5 16H10l-4.2 3.6c-.5.4-1.3.05-1.3-.6V16A3.5 3.5 0 0 1 4 12.5v-7Z"
        fill={`url(#${id}-bg)`}
      />
      <circle cx="9" cy="9" r="1.3" fill="#FFFFFF" />
      <circle cx="12" cy="9" r="1.3" fill="#E0F2FE" />
      <circle cx="15" cy="9" r="1.3" fill="#BAE6FD" />
    </svg>
  );
}

export function ProfileColorIcon({ className = 'w-5 h-5' }) {
  const id = useSafeId('ic-prof');
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-bg`} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2563EB" />
          <stop offset="1" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="8" r="4.2" fill={`url(#${id}-bg)`} />
      <path d="M4.5 19.8c0-3.7 3.35-6.3 7.5-6.3s7.5 2.6 7.5 6.3" fill={`url(#${id}-bg)`} />
    </svg>
  );
}

export function SettingsColorIcon({ className = 'w-5 h-5' }) {
  const id = useSafeId('ic-set');
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-bg`} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4F46E5" />
          <stop offset="1" stopColor="#0EA5E9" />
        </linearGradient>
      </defs>
      <path
        d="M10.3 2.6h3.4l.6 2.3c.6.2 1.1.5 1.6.9l2.2-.8 1.7 3-1.7 1.5c.1.3.1.6.1 1s0 .7-.1 1l1.7 1.5-1.7 3-2.2-.8c-.5.4-1 .7-1.6.9l-.6 2.3h-3.4l-.6-2.3c-.6-.2-1.1-.5-1.6-.9l-2.2.8-1.7-3 1.7-1.5c-.1-.3-.1-.6-.1-1s0-.7.1-1L4.2 8l1.7-3 2.2.8c.5-.4 1-.7 1.6-.9l.6-2.3Z"
        fill={`url(#${id}-bg)`}
      />
      <circle cx="12" cy="11.5" r="3" fill="#FFFFFF" />
    </svg>
  );
}

export function SearchColorIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="7" stroke="#2563EB" strokeWidth="2.4" />
      <path d="M16.5 16.5L21 21" stroke="#7C3AED" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function BellColorIcon({ className = 'w-5 h-5' }) {
  const id = useSafeId('ic-bell');
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-bg`} x1="5" y1="2" x2="19" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F59E0B" />
          <stop offset="1" stopColor="#EA580C" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.5a6.5 6.5 0 0 0-6.5 6.5v4.2L4 15.2c-.4.5 0 1.3.7 1.3h14.6c.7 0 1.1-.8.7-1.3l-1.5-2V9A6.5 6.5 0 0 0 12 2.5Z"
        fill={`url(#${id}-bg)`}
      />
      <path d="M9.5 18.2a2.7 2.7 0 0 0 5 0" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function SparklesColorIcon({ className = 'w-4 h-4' }) {
  const id = useSafeId('ic-spark');
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-bg`} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2563EB" />
          <stop offset="0.5" stopColor="#7C3AED" />
          <stop offset="1" stopColor="#EC4899" />
        </linearGradient>
      </defs>
      <path d="M12 2l2.1 6.4L20.5 10.5l-6.4 2.1L12 19l-2.1-6.4L3.5 10.5l6.4-2.1L12 2Z" fill={`url(#${id}-bg)`} />
      <path d="M19 16l.9 2.6 2.6.9-2.6.9L19 23l-.9-2.6-2.6-.9 2.6-.9L19 16Z" fill="#0EA5E9" />
    </svg>
  );
}

export function LockColorIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path d="M8 10V7a4 4 0 1 1 8 0v3" stroke="#64748B" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="5" y="10" width="14" height="11" rx="3" fill="#94A3B8" />
      <circle cx="12" cy="15.2" r="1.4" fill="#FFFFFF" />
    </svg>
  );
}