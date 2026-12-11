import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import '../styles/SavedPage.css';
import api, { extractErrorMessage } from '../api/client';
import {
  ApplicationsColorIcon,
  BriefcaseColorIcon,
  LockColorIcon,
  ResumeColorIcon,
  SavedBookmarkColorIcon,
  SearchColorIcon,
  SparklesColorIcon,
} from '../components/ColoredIcons';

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

function formatSavedDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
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

export default function SavedPage() {
  const outletCtx = useOutletContext() || {};
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [savedItems, setSavedItems] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [removingId, setRemovingId] = useState(null);
  const [banner, setBanner] = useState({ type: '', text: '' });

  // View Details + Ephemeral Cover Letter Studio + Apply Modal
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetails, setSelectedDetails] = useState(null);

  const [customFocus, setCustomFocus] = useState('');
  const [coverLetterDrafts, setCoverLetterDrafts] = useState([]);
  const [selectedDraftIndex, setSelectedDraftIndex] = useState(0);
  const [editingLetterMode, setEditingLetterMode] = useState(false);
  const [generatingCL, setGeneratingCL] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState('');
  const [submittingApp, setSubmittingApp] = useState(false);

  const activeDraft = coverLetterDrafts[selectedDraftIndex] || null;
  const selectedCoverLetterText = activeDraft?.text || '';

  const loadSavedRoles = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/api/saved-internships');
      setSavedItems(Array.isArray(data?.items) ? data.items : []);
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to load your saved roles.'),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSavedRoles();
  }, [loadSavedRoles]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savedItems.filter((item) => {
      if (typeFilter && item.internship_type !== typeFilter) return false;
      if (!q) return true;
      const hay = [
        item.title,
        item.company_name,
        item.location,
        item.category,
        ...(item.required_skills || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [savedItems, searchQuery, typeFilter]);

  const handleRemoveSaved = async (internshipId) => {
    if (!internshipId || removingId === internshipId) return;
    setRemovingId(internshipId);
    try {
      const { data } = await api.delete(`/api/saved-internships/${internshipId}`);
      setSavedItems((prev) => prev.filter((row) => row.id !== internshipId));
      if (selectedDetails?.id === internshipId) {
        setDetailsModalOpen(false);
        setSelectedDetails(null);
      }
      setBanner({
        type: 'success',
        text: data?.message || 'Removed from Saved Roles.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to remove saved role.'),
      });
    } finally {
      setRemovingId(null);
    }
  };

  const openDetailsModal = async (item) => {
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
    if (!selectedDetails?.id || !selectedCoverLetterText.trim()) return;
    setSubmittingApp(true);
    try {
      const { data } = await api.post('/api/applications', {
        internship_id: selectedDetails.id,
        cover_letter: selectedCoverLetterText.trim(),
      });

      setSavedItems((prev) =>
        prev.map((row) =>
          row.id === selectedDetails.id ? { ...row, application_status: 'pending' } : row
        )
      );
      setSelectedDetails((prev) =>
        prev
          ? { ...prev, application_status: 'pending', can_apply_directly: false }
          : prev
      );
      setDetailsModalOpen(false);
      setBanner({
        type: 'success',
        text: data?.message || 'Application submitted and tracked under Applications!',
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

  if (outletCtx.isMainMode === false) {
    return (
      <div className="sav-glass-hero rounded-[2.2rem] p-10 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-white/85 border border-white shadow-sm mx-auto flex items-center justify-center">
          <LockColorIcon className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-extrabold text-slate-950">
          Analyze Your Resume to Unlock Saved Roles
        </h2>
        <p className="text-xs text-slate-700 font-medium max-w-md mx-auto">
          Upload and analyze your resume first to bookmark internships and graduate jobs, view skill match percentages, and apply with tailored cover letters.
        </p>
        <Link
          to="/resumes"
          className="ws-btn-primary px-6 py-3 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2"
        >
          <ResumeColorIcon className="w-4 h-4" />
          <span>Go to Resume Analyzer →</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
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
                  Open Applications →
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

      {/* ULTRA-FROSTED LIQUID GLASS HERO */}
      <section className="sav-glass-hero rounded-[2.2rem] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="pointer-events-none absolute -top-20 -right-14 w-64 h-64 rounded-full bg-gradient-to-br from-amber-300/25 via-sky-400/15 to-violet-500/25 blur-3xl" />

        <div className="relative z-10 space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 backdrop-blur-xl border border-white text-xs font-extrabold text-slate-900 shadow-2xs">
            <SavedBookmarkColorIcon className="w-4 h-4" />
            <span>Shortlisted Career Opportunities</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
            Saved{' '}
            <span className="bg-gradient-to-r from-amber-600 via-blue-700 to-violet-700 bg-clip-text text-transparent">
              Internships & Jobs
            </span>
          </h1>

          <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
            Every role you bookmark from <strong>Internships & Jobs</strong> or{' '}
            <strong>View Details</strong> syncs here automatically. Open any saved role to
            generate a fresh AI cover letter and apply.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-3 shrink-0">
          <div className="sav-inner-tile rounded-2xl px-4 py-3 text-center min-w-[110px]">
            <div className="text-2xl font-extrabold text-slate-950">{savedItems.length}</div>
            <div className="text-[11px] font-extrabold text-amber-800">Saved Roles</div>
          </div>

          <Link
            to="/opportunities"
            className="ws-btn-primary px-5 py-3.5 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2"
          >
            <BriefcaseColorIcon className="w-4 h-4" />
            <span>Browse More Roles →</span>
          </Link>
        </div>
      </section>

      {/* FILTER & SEARCH BAR */}
      {savedItems.length > 0 && (
        <section className="sav-filter-bar rounded-[2rem] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {['', 'Internship', 'Graduate Job', 'Post-Graduate Role'].map((t) => {
              const label = t || `All Saved (${savedItems.length})`;
              const active = typeFilter === t;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setTypeFilter(t)}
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

          <div className="relative w-full md:max-w-xs">
            <SearchColorIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter saved roles or skills..."
              className="sav-input pl-10"
            />
          </div>
        </section>
      )}

      {/* SAVED CARDS GRID WITH COMPANY LOGOS */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="sav-card rounded-[2rem] p-6 h-64 animate-pulse space-y-4">
              <div className="h-5 w-2/3 rounded-full bg-white/70" />
              <div className="h-4 w-1/2 rounded-full bg-white/60" />
              <div className="h-16 rounded-2xl bg-white/50" />
              <div className="h-9 rounded-full bg-white/60" />
            </div>
          ))}
        </div>
      ) : savedItems.length === 0 ? (
        <div className="sav-card rounded-[2rem] p-12 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-white/85 border border-white shadow-sm mx-auto flex items-center justify-center">
            <SavedBookmarkColorIcon className="w-7 h-7" />
          </div>
          <h2 className="text-base font-extrabold text-slate-950">No Saved Roles Yet</h2>
          <p className="text-xs font-medium text-slate-700 max-w-md mx-auto">
            Click the <strong>Save</strong> bookmark button on any internship or job card (or inside{' '}
            <strong>View Details</strong>) to shortlist roles here.
          </p>
          <Link
            to="/opportunities"
            className="ws-btn-primary px-5 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-2"
          >
            <span>Explore Internships & Jobs →</span>
          </Link>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="sav-card rounded-[2rem] p-10 text-center space-y-3">
          <div className="text-sm font-extrabold text-slate-950">
            No saved roles match your current filter
          </div>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setTypeFilter('');
            }}
            className="ws-pill-btn px-4 py-2 rounded-full text-xs font-extrabold text-slate-800 cursor-pointer"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredItems.map((item) => {
            const matchedSet = new Set((item.matched_skills || []).map((s) => s.toLowerCase()));
            const isApplied = Boolean(item.application_status);

            return (
              <motion.article
                key={item.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="sav-card rounded-[2rem] p-5 sm:p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-full bg-white/85 border border-white text-[10px] font-extrabold text-blue-800 shadow-2xs">
                        {item.internship_type}
                      </span>

                      {typeof item.match_percentage === 'number' && (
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

                    <button
                      type="button"
                      disabled={removingId === item.id}
                      onClick={() => handleRemoveSaved(item.id)}
                      title="Remove from Saved Roles"
                      className="px-2.5 py-1.5 rounded-full inline-flex items-center gap-1 bg-amber-50/95 hover:bg-rose-50 border border-amber-300 hover:border-rose-200 text-amber-800 hover:text-rose-700 text-[10px] font-extrabold transition shrink-0 cursor-pointer"
                    >
                      <SavedBookmarkColorIcon className="w-3.5 h-3.5" />
                      <span>{removingId === item.id ? '...' : 'Saved ✓'}</span>
                    </button>
                  </div>

                  {/* Company Logo + Title + Company */}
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
                      {item.saved_at && (
                        <div className="text-[10px] font-semibold text-slate-500 mt-0.5">
                          Saved on {formatSavedDate(item.saved_at)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="sav-inner-tile rounded-2xl p-3 grid grid-cols-2 gap-2 text-[11px] font-bold text-slate-700">
                    <div className="truncate">📍 {item.location || 'India'}</div>
                    <div className="truncate">🏢 {item.work_mode || 'Hybrid'}</div>
                    <div className="truncate text-emerald-800">
                      💰 {item.stipend || item.is_paid || 'Competitive'}
                    </div>
                    <div className="truncate">⏳ {item.duration || 'Full-Time / Flexible'}</div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(item.required_skills || []).slice(0, 5).map((sk) => {
                      const isMatched = matchedSet.has(sk.toLowerCase());
                      return (
                        <span
                          key={sk}
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            isMatched
                              ? 'bg-emerald-50/90 text-emerald-800 border-emerald-200'
                              : 'bg-rose-50/85 text-rose-700 border-rose-200'
                          }`}
                        >
                          {isMatched ? `✓ ${sk}` : sk}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 border-t border-white/80 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openDetailsModal(item)}
                    className="ws-btn-primary flex-1 py-2.5 px-3 rounded-2xl text-xs font-extrabold cursor-pointer"
                  >
                    View Details & Apply →
                  </button>

                  <button
                    type="button"
                    disabled={removingId === item.id}
                    onClick={() => handleRemoveSaved(item.id)}
                    className="ws-pill-btn px-3.5 py-2.5 rounded-2xl text-xs font-extrabold text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* VIEW DETAILS + COVER LETTER + APPLY MODAL */}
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
              className="sav-modal-glass w-full max-w-3xl max-h-[90vh] rounded-[2.2rem] flex flex-col overflow-hidden"
            >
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
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-50/95 border border-amber-300 text-[10px] font-extrabold text-amber-800">
                        ★ Saved
                      </span>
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

              <div className="p-6 overflow-y-auto space-y-5 flex-1">
                {detailLoading ? (
                  <div className="py-10 text-center text-xs font-bold text-slate-600">
                    Loading full role details...
                  </div>
                ) : (
                  <>
                    <div className="sav-inner-tile rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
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

                    <div className="space-y-2">
                      <div className="text-xs font-extrabold text-slate-950">Skill Match Breakdown</div>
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

                    {/* Ephemeral Cover Letter Studio */}
                    <div className="sav-inner-tile rounded-3xl p-5 space-y-3.5 border-blue-200/80">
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
                          placeholder="Optional focus (e.g., highlight my React & Python project)..."
                          className="sav-input flex-1"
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
                          Click <strong>✨ Generate Cover Letter</strong> above to create a clean, executive cover letter tailored to your profile.
                        </div>
                      ) : editingLetterMode ? (
                        <textarea
                          rows={10}
                          value={selectedCoverLetterText}
                          onChange={(e) => handleEditSelectedDraftText(e.target.value)}
                          className="sav-input resize-none leading-relaxed font-medium"
                        />
                      ) : (
                        <FormattedCoverLetterPreview text={selectedCoverLetterText} />
                      )}

                      {selectedCoverLetterText.trim() && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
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
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="px-6 py-4 border-t border-white/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  disabled={removingId === selectedDetails.id}
                  onClick={() => handleRemoveSaved(selectedDetails.id)}
                  className="px-4 py-2.5 rounded-2xl bg-amber-50/95 hover:bg-rose-50 border border-amber-300 hover:border-rose-200 text-amber-800 hover:text-rose-700 text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer"
                >
                  <SavedBookmarkColorIcon className="w-4 h-4" />
                  <span>Saved ✓ (Remove)</span>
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