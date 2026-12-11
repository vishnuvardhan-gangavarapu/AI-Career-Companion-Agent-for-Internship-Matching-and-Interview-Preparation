import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import '../styles/OpportunitiesPage.css';
import api, { extractErrorMessage } from '../api/client';
import { RESUME_SYNC_EVENT, useAuth } from '../context/AuthContext';
import {
  ApplicationsColorIcon,
  BriefcaseColorIcon,
  LockColorIcon,
  ResumeColorIcon,
  SavedBookmarkColorIcon,
  SearchColorIcon,
  SparklesColorIcon,
} from '../components/ColoredIcons';

const TYPE_TABS = ['', 'Internship', 'Graduate Job', 'Post-Graduate Role'];

function getMatchBadgeStyle(pct) {
  if (pct >= 75) return 'bg-emerald-50/90 text-emerald-800 border-emerald-200';
  if (pct >= 45) return 'bg-blue-50/90 text-blue-800 border-blue-200';
  return 'bg-amber-50/90 text-amber-800 border-amber-200';
}

function getStatusBadgeStyle(status) {
  const st = (status || '').toLowerCase();
  if (st === 'accepted') return 'bg-emerald-50/90 text-emerald-800 border-emerald-200';
  if (st === 'rejected') return 'bg-rose-50/90 text-rose-800 border-rose-200';
  if (st === 'withdrawn') return 'bg-slate-100/90 text-slate-700 border-slate-300';
  return 'bg-amber-50/90 text-amber-800 border-amber-200';
}

/* Crisp Frosted Company Logo Badge with Automatic Initials Fallback */
function CompanyLogoBadge({ src, companyName, sizeClass = 'w-11 h-11' }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const initials = (companyName || 'CO')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className={`${sizeClass} rounded-2xl bg-white/95 border border-white shadow-sm flex items-center justify-center overflow-hidden shrink-0 p-1.5`}
      title={companyName}
    >
      {src && !imgFailed ? (
        <img
          src={src}
          alt={`${companyName} logo`}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain rounded-lg"
        />
      ) : (
        <span className="w-full h-full rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white text-xs font-extrabold flex items-center justify-center">
          {initials}
        </span>
      )}
    </div>
  );
}

/* Renders Executive Cover Letter with Bold Header, Subject & Bullet Lead-Ins (Zero Raw Stars) */
function FormattedCoverLetterPreview({ text }) {
  const cleanText = (text || '').replace(/\*\*/g, '').replace(/\*/g, '').trim();
  if (!cleanText) return null;

  const blocks = cleanText.split('\n\n');

  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-white/90 border border-white shadow-2xs space-y-3.5 text-xs sm:text-[13px] text-slate-800 leading-relaxed font-medium">
      {blocks.map((block, bIdx) => {
        const lines = block
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length === 0) return null;

        return (
          <div key={bIdx} className="space-y-1">
            {lines.map((line, lIdx) => {
              if (bIdx === 0 && lIdx === 0) {
                return (
                  <div key={lIdx} className="text-sm sm:text-base font-extrabold text-slate-950">
                    {line}
                  </div>
                );
              }
              if (line.toLowerCase().startsWith('subject:')) {
                return (
                  <div key={lIdx} className="font-extrabold text-slate-950 pt-1">
                    {line}
                  </div>
                );
              }
              if ((line.startsWith('•') || line.startsWith('-')) && line.includes(':')) {
                const normalized = line.startsWith('-') ? `• ${line.slice(1).trim()}` : line;
                const colonIdx = normalized.indexOf(':');
                const lead = normalized.slice(0, colonIdx + 1);
                const body = normalized.slice(colonIdx + 1);
                return (
                  <div key={lIdx} className="pl-2">
                    <strong className="font-extrabold text-slate-950">{lead}</strong>
                    <span>{body}</span>
                  </div>
                );
              }
              if (bIdx === blocks.length - 1 && lIdx === lines.length - 1 && lines.length > 1) {
                return (
                  <div key={lIdx} className="font-extrabold text-slate-950 pt-1">
                    {line}
                  </div>
                );
              }
              return <div key={lIdx}>{line}</div>;
            })}
          </div>
        );
      })}
    </div>
  );
}

/* Custom Ultra-Frosted Liquid Glass Dropdown */
function LiquidGlassSelect({ value, onChange, placeholder, options }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const currentLabel = value || placeholder;

  return (
    <div className="relative w-full" ref={boxRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`opp-select-trigger flex items-center justify-between gap-2 cursor-pointer ${
          open ? 'ring-2 ring-blue-500/35 border-blue-400' : ''
        }`}
      >
        <span className="truncate text-left">{currentLabel}</span>
        <svg
          viewBox="0 0 20 20"
          className={`w-4 h-4 text-slate-700 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-blue-700' : ''
          }`}
          fill="currentColor"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="opp-select-menu absolute left-0 right-0 mt-2 rounded-2xl p-1.5 z-50 max-h-60 overflow-y-auto space-y-1"
          >
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-between transition cursor-pointer ${
                value === ''
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-800 hover:bg-white/80 hover:text-blue-800'
              }`}
            >
              <span className="truncate">{placeholder}</span>
              {value === '' && <span>✓</span>}
            </button>

            {options.map((opt) => {
              const isSelected = value === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    onChange(opt);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between transition cursor-pointer ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-800 hover:bg-white/80 hover:text-blue-800'
                  }`}
                >
                  <span className="truncate">{opt}</span>
                  {isSelected && <span>✓</span>}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function OpportunitiesPage() {
  const { user } = useAuth();
  const outletCtx = useOutletContext() || {};
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Filter & Pagination State
  const [searchInput, setSearchInput] = useState(searchParams.get('q') || '');
  const [appliedSearch, setAppliedSearch] = useState(searchParams.get('q') || '');
  const [internshipType, setInternshipType] = useState('');
  const [workMode, setWorkMode] = useState('');
  const [isPaid, setIsPaid] = useState('');
  const [educationLevel, setEducationLevel] = useState('');
  const [category, setCategory] = useState('');
  const [matchedOnly, setMatchedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 12;

  // Data State
  const [loading, setLoading] = useState(true);
  const [listingMeta, setListingMeta] = useState({
    mode: outletCtx.isMainMode ? 'personalized_main' : 'browse_all_default',
    target_role: null,
    total: 0,
    total_pages: 1,
    items: [],
  });
  const [filterOptions, setFilterOptions] = useState({
    work_modes: ['Remote', 'Hybrid', 'On-site'],
    payment_types: ['Paid', 'Unpaid'],
    education_levels: ['Undergraduate', 'Graduate', 'Post-Graduate', 'All'],
    categories: [],
  });

  // Feedback Banner & Lock Gate Modal
  const [banner, setBanner] = useState({ type: '', text: '' });
  const [lockModalAction, setLockModalAction] = useState('');
  const [savingId, setSavingId] = useState(null);

  // Full Role Details Modal (Resume-Analyzed Users Only)
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetails, setSelectedDetails] = useState(null);

  // Ephemeral In-Memory Cover Letter Drafts & Selection State (Never persisted in DB until Apply)
  const [customFocus, setCustomFocus] = useState('');
  const [coverLetterDrafts, setCoverLetterDrafts] = useState([]);
  const [selectedDraftIndex, setSelectedDraftIndex] = useState(0);
  const [editingLetterMode, setEditingLetterMode] = useState(false);
  const [generatingCL, setGeneratingCL] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState('');
  const [submittingApp, setSubmittingApp] = useState(false);

  const isResumeAnalyzed = Boolean(
    listingMeta.mode === 'personalized_main' ||
      outletCtx.isMainMode ||
      user?.has_active_analyzed_resume ||
      user?.active_resume_id ||
      user?.workspace_mode === 'main'
  );

  const activeDraft = coverLetterDrafts[selectedDraftIndex] || null;
  const selectedCoverLetterText = activeDraft?.text || '';

  useEffect(() => {
    const qParam = searchParams.get('q') || '';
    setSearchInput(qParam);
    setAppliedSearch(qParam);
    setPage(1);
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    api
      .get('/api/internships/filters/meta')
      .then(({ data }) => {
        if (active && data) setFilterOptions((prev) => ({ ...prev, ...data }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const fetchOpportunities = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page,
        page_size: pageSize,
      };
      if (appliedSearch.trim()) params.search = appliedSearch.trim();
      if (internshipType) params.internship_type = internshipType;
      if (workMode) params.work_mode = workMode;
      if (isPaid) params.is_paid = isPaid;
      if (educationLevel) params.education_level = educationLevel;
      if (category) params.category = category;
      if (matchedOnly && isResumeAnalyzed) params.matched_only = true;

      const { data } = await api.get('/api/internships', { params });
      setListingMeta({
        mode: data.mode || 'browse_all_default',
        target_role: data.target_role || null,
        total: data.total || 0,
        total_pages: data.total_pages || 1,
        items: Array.isArray(data.items) ? data.items : [],
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to load internships and jobs right now.'),
      });
    } finally {
      setLoading(false);
    }
  }, [
    page,
    pageSize,
    appliedSearch,
    internshipType,
    workMode,
    isPaid,
    educationLevel,
    category,
    matchedOnly,
    isResumeAnalyzed,
    user?.active_resume_id,
    user?.has_active_analyzed_resume,
  ]);

  useEffect(() => {
    fetchOpportunities();
  }, [fetchOpportunities]);

  useEffect(() => {
    const handleSync = () => fetchOpportunities();
    window.addEventListener(RESUME_SYNC_EVENT, handleSync);
    return () => window.removeEventListener(RESUME_SYNC_EVENT, handleSync);
  }, [fetchOpportunities]);

  const handleSearchFormSubmit = (e) => {
    e.preventDefault();
    const clean = searchInput.trim();
    setAppliedSearch(clean);
    setPage(1);
    if (clean) {
      setSearchParams({ q: clean });
    } else {
      setSearchParams({});
    }
  };

  const resetAllFilters = () => {
    setSearchInput('');
    setAppliedSearch('');
    setInternshipType('');
    setWorkMode('');
    setIsPaid('');
    setEducationLevel('');
    setCategory('');
    setMatchedOnly(false);
    setPage(1);
    setSearchParams({});
  };

  const requireAnalyzedGuard = (actionLabel) => {
    if (!isResumeAnalyzed) {
      setLockModalAction(actionLabel);
      return false;
    }
    return true;
  };

  const handleToggleSave = async (item) => {
    if (!requireAnalyzedGuard('Save Opportunities')) return;
    if (!item?.id || savingId === item.id) return;

    setSavingId(item.id);
    try {
      const { data } = await api.post(`/api/internships/${item.id}/save`);
      const nextSaved = Boolean(data?.is_saved);

      setListingMeta((prev) => ({
        ...prev,
        items: prev.items.map((row) =>
          row.id === item.id ? { ...row, is_saved: nextSaved } : row
        ),
      }));

      setSelectedDetails((prev) =>
        prev && prev.id === item.id ? { ...prev, is_saved: nextSaved } : prev
      );

      setBanner({
        type: 'success',
        text:
          data?.message ||
          (nextSaved ? 'Saved to your Saved Roles page.' : 'Removed from Saved Roles.'),
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to update saved status.'),
      });
    } finally {
      setSavingId(null);
    }
  };

  const openDetailsModal = async (item) => {
    if (!requireAnalyzedGuard('View Role Details')) {
      return;
    }

    setDetailsModalOpen(true);
    setSelectedDetails(item);
    setDetailLoading(true);
    setCoverLetterDrafts([]);
    setSelectedDraftIndex(0);
    setEditingLetterMode(false);
    setCustomFocus('');

    try {
      const { data } = await api.get(`/api/internships/${item.id}`);
      setSelectedDetails(data);
      setListingMeta((prev) => ({
        ...prev,
        items: prev.items.map((row) =>
          row.id === item.id
            ? {
                ...row,
                is_saved: Boolean(data.is_saved),
                application_status: data.application_status,
              }
            : row
        ),
      }));
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to load full role details.'),
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleGenerateCoverLetter = async () => {
    if (!selectedDetails?.id || generatingCL) return;
    setGeneratingCL(true);
    const nextAttempt = coverLetterDrafts.length + 1;

    try {
      const { data } = await api.post(
        `/api/internships/${selectedDetails.id}/cover-letter/generate`,
        {
          regeneration_count: nextAttempt,
          custom_focus: customFocus.trim() || null,
        }
      );
      const freshText = (data?.cover_letter || '').replace(/\*\*/g, '').replace(/\*/g, '').trim();
      if (freshText) {
        const newDraft = {
          id: `${Date.now()}-${nextAttempt}`,
          version: nextAttempt,
          text: freshText,
          focus: customFocus.trim(),
        };
        setCoverLetterDrafts((prev) => {
          const updated = [...prev, newDraft];
          setSelectedDraftIndex(updated.length - 1);
          return updated;
        });
        setEditingLetterMode(false);
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to generate cover letter.'),
      });
    } finally {
      setGeneratingCL(false);
    }
  };

  const handleEditSelectedDraftText = (updatedText) => {
    const cleaned = updatedText.replace(/\*\*/g, '').replace(/\*/g, '');
    setCoverLetterDrafts((prev) =>
      prev.map((draft, idx) =>
        idx === selectedDraftIndex ? { ...draft, text: cleaned } : draft
      )
    );
  };

  const handleDownloadCoverLetter = async (format) => {
    if (!selectedDetails?.id || !selectedCoverLetterText.trim()) return;
    setDownloadingFormat(format);
    try {
      const response = await api.post(
        `/api/internships/${selectedDetails.id}/cover-letter/download`,
        {
          cover_letter_text: selectedCoverLetterText,
          format,
        },
        { responseType: 'blob' }
      );
      const blob = new Blob([response.data]);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeCompany = (selectedDetails.company_name || 'Company').replace(/[^a-z0-9]/gi, '_');
      const verSuffix = activeDraft ? `_v${activeDraft.version}` : '';
      a.href = url;
      a.download = `Cover_Letter_${safeCompany}${verSuffix}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, `Failed to download ${format.toUpperCase()} cover letter.`),
      });
    } finally {
      setDownloadingFormat('');
    }
  };

  const handleSubmitApplication = async () => {
    if (!selectedDetails?.id) return;
    if (!selectedCoverLetterText.trim()) {
      setBanner({
        type: 'error',
        text: 'Please generate and select a cover letter before clicking Apply.',
      });
      return;
    }

    setSubmittingApp(true);
    try {
      const { data } = await api.post('/api/applications', {
        internship_id: selectedDetails.id,
        cover_letter: selectedCoverLetterText.trim(),
      });

      setListingMeta((prev) => ({
        ...prev,
        items: prev.items.map((row) =>
          row.id === selectedDetails.id ? { ...row, application_status: 'pending' } : row
        ),
      }));
      setSelectedDetails((prev) =>
        prev
          ? { ...prev, application_status: 'pending', can_apply_directly: false }
          : prev
      );
      setDetailsModalOpen(false);
      setBanner({
        type: 'success',
        text: data?.message || 'Application submitted! Track it anytime in Applications.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to submit application.'),
      });
    } finally {
      setSubmittingApp(false);
    }
  };

  return (
    <div className="space-y-6 pb-24">
      {/* FEEDBACK BANNER */}
      <AnimatePresence>
        {banner.text && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`px-4 py-3 rounded-2xl border text-xs font-extrabold flex items-center justify-between gap-3 backdrop-blur-2xl ${
              banner.type === 'success'
                ? 'bg-emerald-50/85 border-emerald-200 text-emerald-800'
                : 'bg-rose-50/85 border-rose-200 text-rose-800'
            }`}
          >
            <span>{banner.text}</span>
            <div className="flex items-center gap-3 shrink-0">
              {banner.type === 'success' && banner.text.toLowerCase().includes('application') && (
                <button
                  type="button"
                  onClick={() => navigate('/applications')}
                  className="underline text-blue-800 cursor-pointer"
                >
                  View Applications →
                </button>
              )}
              {banner.type === 'success' && banner.text.toLowerCase().includes('saved to') && (
                <button
                  type="button"
                  onClick={() => navigate('/saved')}
                  className="underline text-blue-800 cursor-pointer"
                >
                  Open Saved Roles →
                </button>
              )}
              <button
                type="button"
                onClick={() => setBanner({ type: '', text: '' })}
                className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
              >
                ✕
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================================================
          ULTRA-FROSTED LIQUID GLASS HERO HEADER
          ================================================================ */}
      <section className="opp-glass-hero rounded-[2.2rem] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="pointer-events-none absolute -top-20 -right-14 w-64 h-64 rounded-full bg-gradient-to-br from-sky-400/25 via-blue-500/15 to-violet-500/25 blur-3xl" />

        <div className="relative z-10 space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 backdrop-blur-xl border border-white text-xs font-extrabold text-slate-900 shadow-2xs">
            <BriefcaseColorIcon className="w-4 h-4" />
            <span>
              {isResumeAnalyzed
                ? 'AI Skill-Matched Opportunities'
                : 'Explore Verified Opportunities (Preview Mode)'}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
            Internships &{' '}
            <span className="bg-gradient-to-r from-blue-700 via-sky-600 to-violet-700 bg-clip-text text-transparent">
              Graduate Roles
            </span>
          </h1>

          <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
            {isResumeAnalyzed ? (
              <>
                Ranked dynamically against your analyzed resume skills
                {listingMeta.target_role ? (
                  <>
                    {' '}
                    and target role <strong className="text-blue-800">“{listingMeta.target_role}”</strong>
                  </>
                ) : null}
                . Open <strong>View Details</strong> to inspect company requirements, generate fresh cover letter versions, select your favorite, and apply.
              </>
            ) : (
              <>
                Browse all <strong className="text-slate-950">{listingMeta.total.toLocaleString()}</strong> verified internships and graduate openings.{' '}
                <strong className="text-blue-800">Analyze your resume</strong> to unlock skill match scores, full role details, saving, and cover-letter applications.
              </>
            )}
          </p>
        </div>

        <div className="relative z-10 shrink-0">
          {isResumeAnalyzed ? (
            <div className="opp-inner-tile rounded-2xl px-4 py-3 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                <SparklesColorIcon className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-extrabold text-emerald-800">
                  Personalized Matching Active
                </div>
                <div className="text-[11px] font-semibold text-slate-600">
                  Showing {listingMeta.total.toLocaleString()} roles sorted by fit
                </div>
              </div>
            </div>
          ) : (
            <Link
              to="/resumes"
              className="ws-btn-primary px-5 py-3.5 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2 shadow-md"
            >
              <ResumeColorIcon className="w-4 h-4" />
              <span>Analyze Resume to Unlock Match & Apply →</span>
            </Link>
          )}
        </div>
      </section>

      {/* ================================================================
          ULTRA-FROSTED LIQUID GLASS SEARCH & CUSTOM DROPDOWN FILTER BAR
          ================================================================ */}
      <section className="opp-filter-bar rounded-[2rem] p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {TYPE_TABS.map((t) => {
              const label = t || 'All Roles';
              const active = internshipType === t;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setInternshipType(t);
                    setPage(1);
                  }}
                  className={`px-3.5 py-2 rounded-full text-xs font-extrabold transition cursor-pointer ${
                    active
                      ? 'ws-btn-primary'
                      : 'bg-white/75 hover:bg-white text-slate-800 border border-white shadow-2xs'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSearchFormSubmit} className="flex items-center gap-2 w-full xl:max-w-md">
            <div className="relative flex-1 min-w-0">
              <SearchColorIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search title, company, or skill..."
                className="opp-input pl-10"
              />
            </div>
            <button
              type="submit"
              className="ws-btn-primary px-4 py-2.5 rounded-2xl text-xs font-extrabold shrink-0 cursor-pointer"
            >
              Search
            </button>
          </form>
        </div>

        {/* 12-Column Responsive Filter Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center pt-1">
          <div className="lg:col-span-2">
            <LiquidGlassSelect
              value={workMode}
              onChange={(val) => {
                setWorkMode(val);
                setPage(1);
              }}
              placeholder="Work Mode: All"
              options={filterOptions.work_modes || ['Remote', 'Hybrid', 'On-site']}
            />
          </div>

          <div className="lg:col-span-2">
            <LiquidGlassSelect
              value={isPaid}
              onChange={(val) => {
                setIsPaid(val);
                setPage(1);
              }}
              placeholder="Stipend / Pay: All"
              options={filterOptions.payment_types || ['Paid', 'Unpaid']}
            />
          </div>

          <div className="lg:col-span-2">
            <LiquidGlassSelect
              value={educationLevel}
              onChange={(val) => {
                setEducationLevel(val);
                setPage(1);
              }}
              placeholder="Education: All"
              options={filterOptions.education_levels || ['Undergraduate', 'Graduate', 'Post-Graduate', 'All']}
            />
          </div>

          <div className="lg:col-span-3">
            <LiquidGlassSelect
              value={category}
              onChange={(val) => {
                setCategory(val);
                setPage(1);
              }}
              placeholder="Domain / Category: All"
              options={filterOptions.categories || []}
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3 flex items-center gap-2 min-w-0">
            {isResumeAnalyzed ? (
              <label className="flex items-center gap-2 px-3 py-2.5 rounded-2xl bg-white/75 backdrop-blur-xl border border-white text-xs font-extrabold text-slate-900 cursor-pointer flex-1 min-w-0">
                <input
                  type="checkbox"
                  checked={matchedOnly}
                  onChange={(e) => {
                    setMatchedOnly(e.target.checked);
                    setPage(1);
                  }}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0"
                />
                <span className="truncate">Matched Only</span>
              </label>
            ) : (
              <span
                title="Analyze your resume to filter by matched skills"
                className="flex items-center gap-1.5 px-3 py-2.5 rounded-2xl bg-white/60 backdrop-blur-xl border border-white text-[11px] font-bold text-slate-600 flex-1 min-w-0"
              >
                <LockColorIcon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Match Locked</span>
              </span>
            )}

            <button
              type="button"
              onClick={resetAllFilters}
              className="ws-pill-btn px-3.5 py-2.5 rounded-2xl text-xs font-extrabold text-slate-800 shrink-0 cursor-pointer"
              title="Reset all filters"
            >
              Reset
            </button>
          </div>
        </div>
      </section>

      {/* ================================================================
          OPPORTUNITIES GRID (WITH COMPANY LOGOS FROM company_image_url)
          ================================================================ */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="opp-job-card rounded-[2rem] p-6 h-64 animate-pulse space-y-4">
              <div className="h-5 w-2/3 rounded-full bg-white/70" />
              <div className="h-4 w-1/2 rounded-full bg-white/60" />
              <div className="h-16 rounded-2xl bg-white/50" />
              <div className="h-9 rounded-full bg-white/60" />
            </div>
          ))}
        </div>
      ) : listingMeta.items.length === 0 ? (
        <div className="opp-job-card rounded-[2rem] p-12 text-center space-y-3">
          <div className="text-base font-extrabold text-slate-950">
            No internships or jobs matched your current filters
          </div>
          <p className="text-xs font-medium text-slate-700 max-w-md mx-auto">
            Try clearing one or more filters or broadening your search query to view all available openings.
          </p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="ws-btn-primary px-5 py-2.5 rounded-full text-xs font-extrabold cursor-pointer"
          >
            Show All Opportunities
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {listingMeta.items.map((item) => {
            const matchedSet = new Set((item.matched_skills || []).map((s) => s.toLowerCase()));
            const isApplied = Boolean(item.application_status);

            return (
              <motion.article
                key={item.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="opp-job-card rounded-[2rem] p-5 sm:p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  {/* Top Row: Role Type + Match % (when analyzed) + Save Pill */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-full bg-white/85 border border-white text-[10px] font-extrabold text-blue-800 shadow-2xs">
                        {item.internship_type}
                      </span>

                      {isResumeAnalyzed && typeof item.match_percentage === 'number' && (
                        <span
                          className={`px-2.5 py-1 rounded-full border text-[10px] font-extrabold ${getMatchBadgeStyle(
                            item.match_percentage
                          )}`}
                        >
                          {item.match_percentage}% Match
                        </span>
                      )}

                      {isApplied && (
                        <span
                          className={`px-2.5 py-1 rounded-full border text-[10px] font-extrabold capitalize ${getStatusBadgeStyle(
                            item.application_status
                          )}`}
                        >
                          {item.application_status}
                        </span>
                      )}
                    </div>

                    {/* Save Bookmark Pill */}
                    <button
                      type="button"
                      disabled={savingId === item.id}
                      onClick={() => handleToggleSave(item)}
                      title={
                        !isResumeAnalyzed
                          ? 'Save Role (Analyze Resume to Unlock)'
                          : item.is_saved
                          ? 'Saved — Click to Remove'
                          : 'Save Role'
                      }
                      className={`relative px-2.5 py-1.5 rounded-full inline-flex items-center gap-1 border transition shrink-0 cursor-pointer ${
                        !isResumeAnalyzed
                          ? 'bg-white/75 hover:bg-white border-white text-slate-600'
                          : item.is_saved
                          ? 'bg-amber-50/95 border-amber-300 text-amber-800 shadow-xs'
                          : 'bg-white/85 hover:bg-white border-white text-slate-700'
                      }`}
                    >
                      <SavedBookmarkColorIcon
                        className={`w-4 h-4 ${
                          !isResumeAnalyzed
                            ? 'opacity-70'
                            : item.is_saved
                            ? ''
                            : 'opacity-65'
                        }`}
                      />
                      <span className="text-[10px] font-extrabold">
                        {item.is_saved && isResumeAnalyzed ? 'Saved ✓' : 'Save'}
                      </span>
                      {!isResumeAnalyzed && <LockColorIcon className="w-3 h-3 ml-0.5" />}
                    </button>
                  </div>

                  {/* Company Logo + Role Title & Company */}
                  <div className="flex items-start gap-3">
                    <CompanyLogoBadge
                      src={item.company_image_url}
                      companyName={item.company_name}
                      sizeClass="w-11 h-11"
                    />
                    <div className="min-w-0 flex-1">
                      <h2 className="text-base font-extrabold text-slate-950 leading-snug line-clamp-2">
                        {item.title}
                      </h2>
                      <div className="text-xs font-bold text-blue-800 mt-1 truncate">
                        {item.company_name}
                        {item.department ? ` • ${item.department}` : ''}
                      </div>
                    </div>
                  </div>

                  {/* Location / Work Mode / Stipend / Duration */}
                  <div className="opp-inner-tile rounded-2xl p-3 grid grid-cols-2 gap-2 text-[11px] font-bold text-slate-700">
                    <div className="truncate">📍 {item.location || 'India'}</div>
                    <div className="truncate">🏢 {item.work_mode || 'Hybrid'}</div>
                    <div className="truncate text-emerald-800">
                      💰 {item.stipend || item.is_paid || 'Competitive'}
                    </div>
                    <div className="truncate">⏳ {item.duration || 'Full-Time / Flexible'}</div>
                  </div>

                  {/* Required Skills Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {(item.required_skills || []).slice(0, 5).map((sk) => {
                      const isMatched = isResumeAnalyzed && matchedSet.has(sk.toLowerCase());
                      const isMissed = isResumeAnalyzed && !matchedSet.has(sk.toLowerCase());
                      return (
                        <span
                          key={sk}
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            isMatched
                              ? 'bg-emerald-50/90 text-emerald-800 border-emerald-200'
                              : isMissed
                              ? 'bg-rose-50/85 text-rose-700 border-rose-200'
                              : 'bg-white/80 text-slate-800 border-white'
                          }`}
                        >
                          {isMatched ? `✓ ${sk}` : sk}
                        </span>
                      );
                    })}
                    {(item.required_skills || []).length > 5 && (
                      <span className="px-2 py-0.5 rounded-full bg-white/75 border border-white text-[10px] font-bold text-slate-600">
                        +{item.required_skills.length - 5} more
                      </span>
                    )}
                  </div>
                </div>

                {/* Clean Bottom Action: View Details with Lock Symbol when Locked */}
                <div className="pt-2 border-t border-white/80">
                  <button
                    type="button"
                    onClick={() => openDetailsModal(item)}
                    className={`w-full py-2.5 px-4 rounded-2xl text-xs font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                      isResumeAnalyzed
                        ? 'ws-btn-primary'
                        : 'bg-white/70 border border-white text-slate-700 hover:bg-white'
                    }`}
                  >
                    {!isResumeAnalyzed && <LockColorIcon className="w-3.5 h-3.5" />}
                    <span>{isResumeAnalyzed ? 'View Details →' : 'View Details'}</span>
                  </button>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* PAGINATION BAR */}
      {!loading && listingMeta.total_pages > 1 && (
        <div className="opp-filter-bar rounded-full px-5 py-3 flex items-center justify-between gap-4">
          <span className="text-xs font-extrabold text-slate-800">
            Page {page} of {listingMeta.total_pages} ({listingMeta.total.toLocaleString()} roles)
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="ws-pill-btn px-4 py-1.5 rounded-full text-xs font-extrabold disabled:opacity-45 cursor-pointer"
            >
              ← Previous
            </button>
            <button
              type="button"
              disabled={page >= listingMeta.total_pages}
              onClick={() => setPage((p) => Math.min(listingMeta.total_pages, p + 1))}
              className="ws-btn-primary px-4 py-1.5 rounded-full text-xs font-extrabold disabled:opacity-45 cursor-pointer"
            >
              Next →
            </button>
          </div>
        </div>
      )}

      {/* ================================================================
          MODAL 1: RESUME ANALYSIS REQUIRED GATE (FOR NON-ANALYZED USERS)
          ================================================================ */}
      <AnimatePresence>
        {lockModalAction && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              className="opp-modal-glass w-full max-w-md rounded-[2.2rem] p-6 sm:p-7 space-y-4 text-center"
            >
              <div className="w-14 h-14 rounded-2xl bg-white/85 border border-white shadow-sm mx-auto flex items-center justify-center">
                <LockColorIcon className="w-7 h-7" />
              </div>

              <h3 className="text-lg font-extrabold text-slate-950">
                Analyze Your Resume to Unlock “{lockModalAction}”
              </h3>

              <p className="text-xs text-slate-700 font-medium leading-relaxed">
                In Preview Mode, you can browse all internships and jobs. Upload and analyze your
                resume once to unlock personalized skill-match rankings, full job descriptions,
                saving roles, tailored AI cover letters, and 1-click applications.
              </p>

              <div className="flex items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setLockModalAction('')}
                  className="ws-pill-btn px-4 py-2.5 rounded-2xl text-xs font-extrabold text-slate-800 cursor-pointer"
                >
                  Continue Browsing
                </button>
                <Link
                  to="/resumes"
                  onClick={() => setLockModalAction('')}
                  className="ws-btn-primary px-5 py-2.5 rounded-2xl text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <ResumeColorIcon className="w-4 h-4" />
                  <span>Go to Resume Analyzer →</span>
                </Link>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================================================
          MODAL 2: FULL DETAILS + EXECUTIVE COVER LETTER STUDIO + APPLY
          ================================================================ */}
      <AnimatePresence>
        {detailsModalOpen && selectedDetails && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 14 }}
              className="opp-modal-glass w-full max-w-3xl max-h-[90vh] rounded-[2.2rem] flex flex-col overflow-hidden"
            >
              {/* Modal Header with Company Logo */}
              <div className="px-6 py-4 border-b border-white/80 flex items-start justify-between gap-4 shrink-0">
                <div className="flex items-start gap-3.5 min-w-0">
                  <CompanyLogoBadge
                    src={selectedDetails.company_image_url}
                    companyName={selectedDetails.company_name}
                    sizeClass="w-12 h-12"
                  />
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-white/85 border border-white text-[10px] font-extrabold text-blue-800">
                        {selectedDetails.internship_type}
                      </span>
                      {typeof selectedDetails.match_percentage === 'number' && (
                        <span
                          className={`px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold ${getMatchBadgeStyle(
                            selectedDetails.match_percentage
                          )}`}
                        >
                          {selectedDetails.match_percentage}% Skill Match
                        </span>
                      )}
                      {selectedDetails.is_saved && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-50/95 border border-amber-300 text-[10px] font-extrabold text-amber-800">
                          ★ Saved
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg sm:text-xl font-extrabold text-slate-950 truncate">
                      {selectedDetails.title}
                    </h3>
                    <p className="text-xs font-bold text-blue-800">
                      {selectedDetails.company_name} • {selectedDetails.location} ({selectedDetails.work_mode})
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setDetailsModalOpen(false)}
                  className="ws-pill-btn w-9 h-9 rounded-full flex items-center justify-center text-xs font-extrabold text-slate-800 shrink-0 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 overflow-y-auto space-y-5 flex-1">
                {detailLoading ? (
                  <div className="py-10 text-center text-xs font-bold text-slate-600">
                    Loading full company & role details...
                  </div>
                ) : (
                  <>
                    {/* Key Specs Grid */}
                    <div className="opp-inner-tile rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-500">Stipend / Pay</div>
                        <div className="font-extrabold text-emerald-800 mt-0.5">
                          {selectedDetails.stipend || selectedDetails.is_paid}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-500">Duration</div>
                        <div className="font-extrabold text-slate-900 mt-0.5">
                          {selectedDetails.duration || 'Flexible'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-500">Education</div>
                        <div className="font-extrabold text-slate-900 mt-0.5">
                          {selectedDetails.education_level || 'All'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-500">Openings</div>
                        <div className="font-extrabold text-slate-900 mt-0.5">
                          {selectedDetails.openings || 1} Positions
                        </div>
                      </div>
                    </div>

                    {/* Skill Match Breakdown */}
                    <div className="space-y-2">
                      <div className="text-xs font-extrabold text-slate-950">
                        Skill Match Breakdown
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(selectedDetails.matched_skills || []).map((sk) => (
                          <span
                            key={`m-${sk}`}
                            className="px-2.5 py-1 rounded-full bg-emerald-50/90 border border-emerald-200 text-[11px] font-extrabold text-emerald-800"
                          >
                            ✓ {sk}
                          </span>
                        ))}
                        {(selectedDetails.missed_skills || []).map((sk) => (
                          <span
                            key={`x-${sk}`}
                            className="px-2.5 py-1 rounded-full bg-rose-50/90 border border-rose-200 text-[11px] font-extrabold text-rose-700"
                          >
                            ✕ {sk}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Full Description & Eligibility */}
                    {selectedDetails.description && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-extrabold text-slate-950">
                          Role & Company Description
                        </div>
                        <p className="text-xs text-slate-700 font-medium leading-relaxed whitespace-pre-line">
                          {selectedDetails.description}
                        </p>
                      </div>
                    )}

                    {selectedDetails.eligibility && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-extrabold text-slate-950">Eligibility</div>
                        <p className="text-xs text-slate-700 font-medium leading-relaxed">
                          {selectedDetails.eligibility}
                        </p>
                      </div>
                    )}

                    {/* Ephemeral Cover Letter Generation, Regeneration & Draft Selection Studio */}
                    <div className="opp-inner-tile rounded-3xl p-5 space-y-3.5 border-blue-200/80">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <SparklesColorIcon className="w-4 h-4" />
                          <h4 className="text-sm font-extrabold text-slate-950">
                            Tailored AI Cover Letter Studio
                          </h4>
                        </div>
                        <span className="text-[10px] font-extrabold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
                          {selectedCoverLetterText.trim()
                            ? `✓ Draft #${activeDraft?.version || 1} Selected — Apply Unlocked`
                            : 'Generate & Select a Draft to Unlock Apply'}
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={customFocus}
                          onChange={(e) => setCustomFocus(e.target.value)}
                          placeholder="Optional focus (e.g., highlight my React & FastAPI full-stack project)..."
                          className="opp-input flex-1"
                        />
                        <button
                          type="button"
                          disabled={generatingCL}
                          onClick={handleGenerateCoverLetter}
                          className="ws-btn-primary px-4 py-2.5 rounded-2xl text-xs font-extrabold shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          {generatingCL
                            ? 'Generating Fresh Draft...'
                            : coverLetterDrafts.length > 0
                            ? '↻ Regenerate Fresh Draft'
                            : '✨ Generate Cover Letter'}
                        </button>
                      </div>

                      {/* Selectable Draft Version Pills + Formatted Preview vs Edit Toggle */}
                      {coverLetterDrafts.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-extrabold text-slate-700 mr-1">
                              Select Draft:
                            </span>
                            {coverLetterDrafts.map((draft, idx) => {
                              const isSelected = idx === selectedDraftIndex;
                              return (
                                <button
                                  key={draft.id}
                                  type="button"
                                  onClick={() => setSelectedDraftIndex(idx)}
                                  className={`px-3 py-1 rounded-full text-[11px] font-extrabold border transition cursor-pointer ${
                                    isSelected
                                      ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                                      : 'bg-white/85 hover:bg-white text-slate-800 border-white'
                                  }`}
                                >
                                  {isSelected
                                    ? `✓ Draft #${draft.version} (Selected)`
                                    : `Draft #${draft.version}`}
                                </button>
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            onClick={() => setEditingLetterMode((prev) => !prev)}
                            className="px-3 py-1 rounded-full bg-white/85 hover:bg-white border border-white text-[11px] font-extrabold text-blue-800 cursor-pointer"
                          >
                            {editingLetterMode ? '✓ View Formatted Letter' : '✎ Edit Letter Text'}
                          </button>
                        </div>
                      )}

                      {!selectedCoverLetterText.trim() ? (
                        <div className="p-6 rounded-2xl bg-white/70 border border-white text-center text-xs font-semibold text-slate-600">
                          Click <strong>✨ Generate Cover Letter</strong> above to create a clean, executive cover letter tailored to your profile. Click <strong>↻ Regenerate Fresh Draft</strong> anytime to compare and select the version you prefer.
                        </div>
                      ) : editingLetterMode ? (
                        <textarea
                          rows={10}
                          value={selectedCoverLetterText}
                          onChange={(e) => handleEditSelectedDraftText(e.target.value)}
                          className="opp-input resize-none leading-relaxed font-medium"
                        />
                      ) : (
                        <FormattedCoverLetterPreview text={selectedCoverLetterText} />
                      )}

                      {selectedCoverLetterText.trim() && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={Boolean(downloadingFormat)}
                              onClick={() => handleDownloadCoverLetter('pdf')}
                              className="ws-pill-btn px-3.5 py-1.5 rounded-xl text-[11px] font-extrabold text-slate-800 cursor-pointer"
                            >
                              {downloadingFormat === 'pdf' ? 'Exporting...' : '⬇ Download PDF'}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(downloadingFormat)}
                              onClick={() => handleDownloadCoverLetter('docx')}
                              className="ws-pill-btn px-3.5 py-1.5 rounded-xl text-[11px] font-extrabold text-slate-800 cursor-pointer"
                            >
                              {downloadingFormat === 'docx' ? 'Exporting...' : '⬇ Download DOCX'}
                            </button>
                          </div>

                          <span className="text-[10px] font-semibold text-slate-600">
                            Drafts stay in memory only until you click Submit Application
                          </span>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Modal Footer: Synced Save + Cover-Letter-Gated Apply */}
              <div className="px-6 py-4 border-t border-white/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  disabled={savingId === selectedDetails.id}
                  onClick={() => handleToggleSave(selectedDetails)}
                  className={`px-4 py-2.5 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2 border transition cursor-pointer ${
                    selectedDetails.is_saved
                      ? 'bg-amber-50/95 border-amber-300 text-amber-800 shadow-xs'
                      : 'ws-pill-btn text-slate-900'
                  }`}
                >
                  <SavedBookmarkColorIcon className="w-4 h-4" />
                  <span>{selectedDetails.is_saved ? 'Saved ✓' : 'Save Role'}</span>
                </button>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDetailsModalOpen(false)}
                    className="ws-pill-btn px-4 py-2.5 rounded-2xl text-xs font-extrabold text-slate-800 cursor-pointer"
                  >
                    Close
                  </button>

                  {selectedDetails.application_status === 'pending' ||
                  selectedDetails.application_status === 'accepted' ? (
                    <span className="px-5 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-800 inline-flex items-center gap-1.5">
                      <ApplicationsColorIcon className="w-4 h-4" />
                      <span>Applied ({selectedDetails.application_status})</span>
                    </span>
                  ) : !selectedCoverLetterText.trim() ? (
                    <button
                      type="button"
                      disabled
                      title="Generate and select a cover letter draft first to unlock Apply"
                      className="px-5 py-2.5 rounded-2xl bg-slate-200/80 border border-white text-xs font-extrabold text-slate-500 inline-flex items-center gap-1.5 cursor-not-allowed"
                    >
                      <LockColorIcon className="w-3.5 h-3.5" />
                      <span>Select Cover Letter to Apply</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submittingApp}
                      onClick={handleSubmitApplication}
                      className="ws-btn-primary px-6 py-2.5 rounded-2xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      {submittingApp ? 'Submitting Application...' : 'Submit Application →'}
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}