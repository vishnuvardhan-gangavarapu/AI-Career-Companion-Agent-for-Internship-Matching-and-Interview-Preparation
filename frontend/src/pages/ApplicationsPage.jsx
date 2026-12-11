import React, { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import '../styles/ApplicationsPage.css';
import api, { extractErrorMessage } from '../api/client';
import {
  ApplicationsColorIcon,
  BriefcaseColorIcon,
  LockColorIcon,
  ResumeColorIcon,
  SparklesColorIcon,
} from '../components/ColoredIcons';

const STATUS_TABS = [
  { key: '', label: 'All Applications' },
  { key: 'pending', label: 'Pending' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'withdrawn', label: 'Withdrawn' },
];

function getStatusPill(status) {
  const st = (status || '').toLowerCase();
  if (st === 'accepted') {
    return {
      badge: 'bg-emerald-50/90 text-emerald-800 border-emerald-200',
      dot: 'bg-emerald-600 animate-pulse',
      label: 'Accepted',
    };
  }
  if (st === 'rejected') {
    return {
      badge: 'bg-rose-50/90 text-rose-800 border-rose-200',
      dot: 'bg-rose-600',
      label: 'Rejected',
    };
  }
  if (st === 'withdrawn') {
    return {
      badge: 'bg-slate-100/90 text-slate-700 border-slate-300',
      dot: 'bg-slate-500',
      label: 'Withdrawn',
    };
  }
  return {
    badge: 'bg-amber-50/90 text-amber-800 border-amber-200',
    dot: 'bg-amber-500 animate-pulse',
    label: 'Pending Review',
  };
}

function formatDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

/* Crisp Frosted Company Logo Badge with Automatic Initials Fallback */
function CompanyLogoBadge({ src, companyName, sizeClass = 'w-12 h-12' }) {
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

/* Renders Submitted Cover Letter in Clean Executive Typography (Zero Raw Stars) */
function FormattedCoverLetterPreview({ text }) {
  const cleanText = (text || '').replace(/\*\*/g, '').replace(/\*/g, '').trim();
  if (!cleanText) return null;

  const blocks = cleanText.split('\n\n');

  return (
    <div className="p-5 rounded-2xl bg-white/90 border border-white shadow-2xs space-y-3 text-xs sm:text-[13px] text-slate-800 leading-relaxed font-medium">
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

export default function ApplicationsPage() {
  const outletCtx = useOutletContext() || {};

  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [counts, setCounts] = useState({
    pending: 0,
    accepted: 0,
    rejected: 0,
    withdrawn: 0,
  });
  const [applications, setApplications] = useState([]);
  const [logoMap, setLogoMap] = useState({});
  const [banner, setBanner] = useState({ type: '', text: '' });

  // Application Detail & Cover Letter Modal
  const [selectedApp, setSelectedApp] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [withdrawingId, setWithdrawingId] = useState(null);
  const [confirmWithdrawId, setConfirmWithdrawId] = useState(null);
  const [downloadingFormat, setDownloadingFormat] = useState('');

  const loadApplications = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (statusFilter) params.status_filter = statusFilter;
      const { data } = await api.get('/api/applications', { params });
      const appList = Array.isArray(data?.applications) ? data.applications : [];
      setCounts(
        data?.counts || { pending: 0, accepted: 0, rejected: 0, withdrawn: 0 }
      );
      setApplications(appList);

      // Hydrate company logos for any rows missing company_image_url
      const missingIds = [
        ...new Set(
          appList
            .filter((a) => a.internship_id && !a.company_image_url)
            .map((a) => a.internship_id)
        ),
      ];
      if (missingIds.length > 0) {
        Promise.allSettled(
          missingIds.slice(0, 20).map((id) => api.get(`/api/internships/${id}`))
        ).then((results) => {
          const nextLogos = {};
          results.forEach((res) => {
            if (res.status === 'fulfilled' && res.value?.data?.id && res.value?.data?.company_image_url) {
              nextLogos[res.value.data.id] = res.value.data.company_image_url;
            }
          });
          if (Object.keys(nextLogos).length > 0) {
            setLogoMap((prev) => ({ ...prev, ...nextLogos }));
          }
        });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to load your applications.'),
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const openApplicationDetails = async (appRow) => {
    setSelectedApp(appRow);
    setDetailLoading(true);
    try {
      const { data } = await api.get(`/api/applications/${appRow.id}`);
      setSelectedApp(data);
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to load submitted cover letter.'),
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleWithdraw = async (applicationId) => {
    if (!applicationId || withdrawingId === applicationId) return;
    setWithdrawingId(applicationId);
    try {
      const { data } = await api.post(`/api/applications/${applicationId}/withdraw`);
      setConfirmWithdrawId(null);
      await loadApplications();
      if (selectedApp?.id === applicationId && data?.application) {
        setSelectedApp(data.application);
      }
      setBanner({
        type: 'success',
        text: data?.message || 'Application withdrawn successfully.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to withdraw application.'),
      });
    } finally {
      setWithdrawingId(null);
    }
  };

  const handleDownloadSubmittedCoverLetter = async (format) => {
    if (!selectedApp?.internship_id || !selectedApp?.cover_letter) return;
    setDownloadingFormat(format);
    try {
      const response = await api.post(
        `/api/internships/${selectedApp.internship_id}/cover-letter/download`,
        {
          cover_letter_text: selectedApp.cover_letter,
          format,
        },
        { responseType: 'blob' }
      );
      const blob = new Blob([response.data]);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeCompany = (selectedApp.company_name || 'Company').replace(/[^a-z0-9]/gi, '_');
      a.href = url;
      a.download = `Submitted_Cover_Letter_${safeCompany}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, `Failed to export ${format.toUpperCase()} file.`),
      });
    } finally {
      setDownloadingFormat('');
    }
  };

  if (outletCtx.isMainMode === false) {
    return (
      <div className="app-glass-hero rounded-[2.2rem] p-10 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-white/85 border border-white shadow-sm mx-auto flex items-center justify-center">
          <LockColorIcon className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-extrabold text-slate-950">
          Analyze Your Resume to Unlock Applications Tracker
        </h2>
        <p className="text-xs text-slate-700 font-medium max-w-md mx-auto">
          Upload and analyze your resume first to generate tailored AI cover letters, submit
          applications, and track live status updates here.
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

  const totalAll =
    (counts.pending || 0) +
    (counts.accepted || 0) +
    (counts.rejected || 0) +
    (counts.withdrawn || 0);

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
            <button
              type="button"
              onClick={() => setBanner({ type: '', text: '' })}
              className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ULTRA-FROSTED LIQUID GLASS HERO */}
      <section className="app-glass-hero rounded-[2.2rem] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="pointer-events-none absolute -top-20 -right-14 w-64 h-64 rounded-full bg-gradient-to-br from-emerald-400/25 via-sky-400/15 to-blue-500/25 blur-3xl" />

        <div className="relative z-10 space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 backdrop-blur-xl border border-white text-xs font-extrabold text-slate-900 shadow-2xs">
            <ApplicationsColorIcon className="w-4 h-4" />
            <span>Live Career Application Pipeline</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
            Applications{' '}
            <span className="bg-gradient-to-r from-emerald-700 via-blue-700 to-violet-700 bg-clip-text text-transparent">
              Tracker
            </span>
          </h1>

          <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
            Track every internship and graduate role you applied to, review your submitted AI cover
            letters, or withdraw pending applications anytime.
          </p>
        </div>

        <div className="relative z-10 shrink-0">
          <Link
            to="/opportunities"
            className="ws-btn-primary px-5 py-3.5 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2"
          >
            <BriefcaseColorIcon className="w-4 h-4" />
            <span>Find & Apply to More Roles →</span>
          </Link>
        </div>
      </section>

      {/* 4 STATUS KPI CAPSULES */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            key: 'pending',
            label: 'Pending Review',
            val: counts.pending || 0,
            accent: 'text-amber-700',
          },
          {
            key: 'accepted',
            label: 'Accepted / Offers',
            val: counts.accepted || 0,
            accent: 'text-emerald-700',
          },
          {
            key: 'rejected',
            label: 'Rejected',
            val: counts.rejected || 0,
            accent: 'text-rose-700',
          },
          {
            key: 'withdrawn',
            label: 'Withdrawn',
            val: counts.withdrawn || 0,
            accent: 'text-slate-700',
          },
        ].map((st) => (
          <button
            key={st.key}
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === st.key ? '' : st.key))}
            className={`app-stat-pill rounded-[1.8rem] p-4 sm:p-5 text-left cursor-pointer ${
              statusFilter === st.key ? 'ring-2 ring-blue-500/40 border-blue-400' : ''
            }`}
          >
            <div className={`text-2xl sm:text-3xl font-extrabold ${st.accent}`}>{st.val}</div>
            <div className="text-xs font-extrabold text-slate-900 mt-1">{st.label}</div>
          </button>
        ))}
      </section>

      {/* STATUS FILTER PILL TABS */}
      <section className="flex flex-wrap items-center gap-2">
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.key;
          const badgeCount =
            tab.key === '' ? totalAll : counts[tab.key] || 0;
          return (
            <button
              key={tab.label}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-4 py-2 rounded-full text-xs font-extrabold transition cursor-pointer ${
                active
                  ? 'ws-btn-primary'
                  : 'bg-white/75 hover:bg-white text-slate-800 border border-white shadow-2xs'
              }`}
            >
              {tab.label} ({badgeCount})
            </button>
          );
        })}
      </section>

      {/* APPLICATIONS LIST WITH COMPANY LOGOS */}
      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="app-card rounded-[2rem] p-6 h-32 animate-pulse" />
          ))}
        </div>
      ) : applications.length === 0 ? (
        <div className="app-card rounded-[2rem] p-12 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-white/85 border border-white shadow-sm mx-auto flex items-center justify-center">
            <ApplicationsColorIcon className="w-7 h-7" />
          </div>
          <h2 className="text-base font-extrabold text-slate-950">
            {statusFilter
              ? `No ${statusFilter} applications found`
              : 'No Applications Submitted Yet'}
          </h2>
          <p className="text-xs font-medium text-slate-700 max-w-md mx-auto">
            Open any role in <strong>Internships & Jobs</strong> or <strong>Saved Roles</strong>,
            generate a tailored AI cover letter in <strong>View Details</strong>, and submit your
            application.
          </p>
          <Link
            to="/opportunities"
            className="ws-btn-primary px-5 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-2"
          >
            <span>Explore Opportunities →</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {applications.map((appRow) => {
            const pill = getStatusPill(appRow.status);
            const canWithdraw = appRow.status === 'pending';
            const companyLogo = appRow.company_image_url || logoMap[appRow.internship_id];

            return (
              <motion.article
                key={appRow.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="app-card rounded-[2rem] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <CompanyLogoBadge
                    src={companyLogo}
                    companyName={appRow.company_name}
                    sizeClass="w-12 h-12"
                  />
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-extrabold ${pill.badge}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${pill.dot}`} />
                        <span>{pill.label}</span>
                      </span>
                      <span className="text-[11px] font-semibold text-slate-600">
                        Applied {formatDateTime(appRow.applied_at)}
                      </span>
                      {appRow.withdrawn_at && (
                        <span className="text-[11px] font-semibold text-slate-500">
                          • Withdrawn {formatDateTime(appRow.withdrawn_at)}
                        </span>
                      )}
                    </div>

                    <h3 className="text-base sm:text-lg font-extrabold text-slate-950 truncate">
                      {appRow.internship_title}
                    </h3>

                    <div className="text-xs font-bold text-blue-800">
                      {appRow.company_name}
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openApplicationDetails(appRow)}
                    className="ws-btn-primary px-4 py-2.5 rounded-2xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <SparklesColorIcon className="w-3.5 h-3.5" />
                    <span>View Cover Letter</span>
                  </button>

                  {appRow.application_url && (
                    <a
                      href={appRow.application_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ws-pill-btn px-4 py-2.5 rounded-2xl text-xs font-extrabold text-slate-800"
                    >
                      Company Portal ↗
                    </a>
                  )}

                  {canWithdraw && (
                    <>
                      {confirmWithdrawId === appRow.id ? (
                        <div className="flex items-center gap-1.5 bg-rose-50/90 border border-rose-200 rounded-2xl px-2.5 py-1.5">
                          <span className="text-[11px] font-extrabold text-rose-800">
                            Withdraw?
                          </span>
                          <button
                            type="button"
                            disabled={withdrawingId === appRow.id}
                            onClick={() => handleWithdraw(appRow.id)}
                            className="px-2.5 py-1 rounded-xl bg-rose-600 text-white text-[11px] font-extrabold cursor-pointer"
                          >
                            {withdrawingId === appRow.id ? '...' : 'Yes'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmWithdrawId(null)}
                            className="px-2 py-1 rounded-xl bg-white text-slate-700 text-[11px] font-bold cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmWithdrawId(appRow.id)}
                          className="ws-pill-btn px-4 py-2.5 rounded-2xl text-xs font-extrabold text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          Withdraw
                        </button>
                      )}
                    </>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* SUBMITTED COVER LETTER MODAL */}
      <AnimatePresence>
        {selectedApp && (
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
              className="app-modal-glass w-full max-w-2xl max-h-[88vh] rounded-[2.2rem] flex flex-col overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-white/80 flex items-start justify-between gap-4 shrink-0">
                <div className="flex items-start gap-3.5 min-w-0">
                  <CompanyLogoBadge
                    src={selectedApp.company_image_url || logoMap[selectedApp.internship_id]}
                    companyName={selectedApp.company_name}
                    sizeClass="w-12 h-12"
                  />
                  <div className="space-y-1 min-w-0">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold ${
                        getStatusPill(selectedApp.status).badge
                      }`}
                    >
                      {getStatusPill(selectedApp.status).label}
                    </span>
                    <h3 className="text-lg font-extrabold text-slate-950 truncate">
                      {selectedApp.internship_title}
                    </h3>
                    <p className="text-xs font-bold text-blue-800">
                      {selectedApp.company_name} • Submitted {formatDateTime(selectedApp.applied_at)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedApp(null)}
                  className="ws-pill-btn w-9 h-9 rounded-full flex items-center justify-center text-xs font-extrabold text-slate-800 shrink-0 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-4 flex-1">
                {detailLoading ? (
                  <div className="py-10 text-center text-xs font-bold text-slate-600">
                    Loading submitted cover letter...
                  </div>
                ) : (
                  <div className="app-inner-tile rounded-3xl p-5 space-y-3">
                    <div className="text-xs font-extrabold text-slate-950">
                      Submitted Cover Letter Record
                    </div>
                    {selectedApp.cover_letter ? (
                      <FormattedCoverLetterPreview text={selectedApp.cover_letter} />
                    ) : (
                      <p className="text-xs text-slate-700 font-medium">
                        No cover letter text recorded.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="px-6 py-4 border-t border-white/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  {selectedApp.cover_letter && selectedApp.internship_id && (
                    <>
                      <button
                        type="button"
                        disabled={Boolean(downloadingFormat)}
                        onClick={() => handleDownloadSubmittedCoverLetter('pdf')}
                        className="ws-pill-btn px-3.5 py-2 rounded-xl text-xs font-extrabold text-slate-800 cursor-pointer"
                      >
                        {downloadingFormat === 'pdf' ? 'Exporting...' : '⬇ Download PDF'}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(downloadingFormat)}
                        onClick={() => handleDownloadSubmittedCoverLetter('docx')}
                        className="ws-pill-btn px-3.5 py-2 rounded-xl text-xs font-extrabold text-slate-800 cursor-pointer"
                      >
                        {downloadingFormat === 'docx' ? 'Exporting...' : '⬇ Download DOCX'}
                      </button>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedApp(null)}
                  className="ws-btn-primary px-5 py-2 rounded-2xl text-xs font-extrabold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}