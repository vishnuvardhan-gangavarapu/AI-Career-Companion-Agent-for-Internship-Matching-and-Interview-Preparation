import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import '../styles/ResumesPage.css';
import api, { API_BASE_URL, TOKEN_STORAGE_KEY, extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  AtsBuilderColorIcon,
  BriefcaseColorIcon,
  ProfileColorIcon,
  ResumeColorIcon,
  SparklesColorIcon,
} from '../components/ColoredIcons';

function buildAuthenticatedFileUrl(endpointPath) {
  const base = (API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
  const full = `${base}${endpointPath.startsWith('/') ? '' : '/'}${endpointPath}`;
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (!token) return full;
  const sep = full.includes('?') ? '&' : '?';
  return `${full}${sep}token=${encodeURIComponent(token)}`;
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

function getStatusPill(status) {
  const st = (status || '').toLowerCase();
  if (st === 'analyzed') {
    return {
      badge: 'bg-emerald-50/90 text-emerald-800 border-emerald-200',
      dot: 'bg-emerald-600 animate-pulse',
      label: 'Analyzed & Synced',
    };
  }
  if (st === 'analyzing') {
    return {
      badge: 'bg-blue-50/90 text-blue-800 border-blue-200',
      dot: 'bg-blue-600 animate-ping',
      label: 'Analyzing...',
    };
  }
  if (st === 'failed') {
    return {
      badge: 'bg-rose-50/90 text-rose-800 border-rose-200',
      dot: 'bg-rose-600',
      label: 'Analysis Failed',
    };
  }
  return {
    badge: 'bg-amber-50/90 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    label: 'Ready to Analyze',
  };
}

function ExtractedSectionBlock({ title, items }) {
  if (!Array.isArray(items) || items.length === 0) return null;

  return (
    <div className="res-inner-tile rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between border-b border-white/80 pb-2">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-blue-800">
          {title}
        </h4>
        <span className="text-[10px] font-bold text-slate-600 bg-white/80 px-2.5 py-0.5 rounded-full border border-white">
          {items.length} {items.length === 1 ? 'Entry' : 'Entries'}
        </span>
      </div>

      <div className="space-y-3">
        {items.map((entry, idx) => {
          if (typeof entry === 'string') {
            return (
              <div
                key={idx}
                className="flex items-start gap-2.5 text-xs font-semibold text-slate-800 leading-relaxed"
              >
                <span className="text-blue-600 font-extrabold mt-0.5">•</span>
                <span>{entry}</span>
              </div>
            );
          }

          if (entry && typeof entry === 'object') {
            const primaryTitle =
              entry.title ||
              entry.role ||
              entry.position ||
              entry.degree ||
              entry.name ||
              entry.institution ||
              entry.company ||
              `Item ${idx + 1}`;
            const subtitle =
              entry.company ||
              entry.organization ||
              entry.institution ||
              entry.issuer ||
              entry.tech_stack ||
              '';
            const duration = entry.duration || entry.dates || entry.year || entry.date || '';
            const description =
              entry.description || entry.details || entry.summary || entry.highlights || '';

            const extraEntries = Object.entries(entry).filter(
              ([k, v]) =>
                v &&
                ![
                  'title',
                  'role',
                  'position',
                  'degree',
                  'name',
                  'company',
                  'organization',
                  'institution',
                  'issuer',
                  'tech_stack',
                  'duration',
                  'dates',
                  'year',
                  'date',
                  'description',
                  'details',
                  'summary',
                  'highlights',
                ].includes(k)
            );

            return (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-white/75 border border-white space-y-1.5 shadow-2xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div className="text-xs sm:text-sm font-extrabold text-slate-950">
                    {String(primaryTitle)}
                  </div>
                  {duration && (
                    <span className="text-[11px] font-bold text-slate-600 bg-slate-100/90 px-2.5 py-0.5 rounded-full w-fit">
                      {String(duration)}
                    </span>
                  )}
                </div>

                {subtitle && String(subtitle) !== String(primaryTitle) && (
                  <div className="text-xs font-bold text-blue-800">{String(subtitle)}</div>
                )}

                {description && (
                  <p className="text-xs text-slate-700 font-medium leading-relaxed whitespace-pre-line">
                    {Array.isArray(description)
                      ? description.map((line) => `• ${line}`).join('\n')
                      : String(description)}
                  </p>
                )}

                {extraEntries.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                    {extraEntries.map(([k, v]) => (
                      <div key={k} className="text-[11px] text-slate-700">
                        <span className="font-extrabold capitalize text-slate-900">
                          {k.replace(/_/g, ' ')}:{' '}
                        </span>
                        <span className="font-medium">
                          {Array.isArray(v) ? v.join(', ') : String(v)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          }

          return null;
        })}
      </div>
    </div>
  );
}

export default function ResumesPage() {
  const { updateSessionUser, refreshSessionState } = useAuth();
  const fileInputRef = useRef(null);
  const pollIntervalRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [pipelineTemplate, setPipelineTemplate] = useState([]);
  const [resumes, setResumes] = useState([]);

  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [liveAnalysis, setLiveAnalysis] = useState(null);

  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [selectedResumeDetails, setSelectedResumeDetails] = useState(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [banner, setBanner] = useState({ type: '', text: '' });

  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopPolling();
  }, [stopPolling]);

  const loadResumes = useCallback(async () => {
    try {
      const { data } = await api.get('/api/resumes');
      setPipelineTemplate(Array.isArray(data?.pipeline_steps) ? data.pipeline_steps : []);
      setResumes(Array.isArray(data?.resumes) ? data.resumes : []);
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to load your resumes.'),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResumes();
  }, [loadResumes]);

  const startStatusPolling = useCallback(
    (resumeId, resumeName) => {
      stopPolling();

      const pollOnce = async () => {
        try {
          const { data } = await api.get(`/api/resumes/${resumeId}/analysis-status`);
          setLiveAnalysis({
            resumeId,
            resumeName,
            status: data.status,
            progress_percent: data.progress_percent ?? 0,
            steps: Array.isArray(data.steps) ? data.steps : [],
            error_message: data.error_message || null,
            failed_step: data.failed_step || null,
          });

          if (data.status === 'succeeded') {
            stopPolling();
            if (data.session_state) {
              updateSessionUser(data.session_state);
            }
            await refreshSessionState();
            await loadResumes();
            setBanner({
              type: 'success',
              text: `✓ '${resumeName}' analyzed successfully! Your Profile, Dashboard, Sidebar, and Matched Roles are now updated.`,
            });
          } else if (data.status === 'failed') {
            stopPolling();
            await loadResumes();
            setBanner({
              type: 'error',
              text: data.error_message || 'Resume analysis failed. Please check the step details below.',
            });
          }
        } catch (err) {
          stopPolling();
          setBanner({
            type: 'error',
            text: extractErrorMessage(err, 'Lost connection while tracking resume analysis.'),
          });
        }
      };

      pollOnce();
      pollIntervalRef.current = setInterval(pollOnce, 900);
    },
    [stopPolling, updateSessionUser, refreshSessionState, loadResumes]
  );

  const handleAnalyzeResume = async (resumeObj) => {
    if (!resumeObj?.id) return;
    setBanner({ type: '', text: '' });

    const initialSteps = pipelineTemplate.map((s, idx) => ({
      key: s.key,
      label: s.label,
      status: idx === 0 ? 'running' : 'pending',
      detail: idx === 0 ? 'Starting 5-step AI extraction...' : '',
    }));

    setLiveAnalysis({
      resumeId: resumeObj.id,
      resumeName: resumeObj.resume_name,
      status: 'processing',
      progress_percent: 8,
      steps: initialSteps,
      error_message: null,
      failed_step: null,
    });

    try {
      const { data } = await api.post(`/api/resumes/${resumeObj.id}/analyze`);
      setLiveAnalysis({
        resumeId: resumeObj.id,
        resumeName: resumeObj.resume_name,
        status: data.status || 'processing',
        progress_percent: data.progress_percent ?? 10,
        steps: Array.isArray(data.steps) && data.steps.length > 0 ? data.steps : initialSteps,
        error_message: null,
        failed_step: null,
      });
      startStatusPolling(resumeObj.id, resumeObj.resume_name);
    } catch (err) {
      setLiveAnalysis(null);
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Could not start resume analysis.'),
      });
    }
  };

  const handleFileUpload = async (file) => {
    if (!file || uploading) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'docx', 'txt'].includes(ext)) {
      setBanner({
        type: 'error',
        text: 'Unsupported file format. Please upload a PDF, DOCX, or TXT resume.',
      });
      return;
    }

    setUploading(true);
    setBanner({ type: '', text: '' });
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await api.post('/api/resumes/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      await loadResumes();
      setBanner({
        type: 'success',
        text: `Uploaded '${data?.resume?.resume_name || file.name}'. Click "Analyze with AI" to extract your profile!`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to upload resume.'),
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileUpload(file);
  };

  const handleOpenDetails = async (resumeObj) => {
    setDetailsModalOpen(true);
    setDetailsLoading(true);
    setSelectedResumeDetails(resumeObj);
    try {
      const { data } = await api.get(`/api/resumes/${resumeObj.id}/details`);
      setSelectedResumeDetails(data);
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to load extracted resume details.'),
      });
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleDeleteResume = async (resumeId) => {
    if (!resumeId || deletingId === resumeId) return;
    setDeletingId(resumeId);
    try {
      const { data } = await api.delete(`/api/resumes/${resumeId}`);
      setConfirmDeleteId(null);
      setResumes((prev) => prev.filter((r) => r.id !== resumeId));
      if (selectedResumeDetails?.id === resumeId) {
        setDetailsModalOpen(false);
        setSelectedResumeDetails(null);
      }
      if (liveAnalysis?.resumeId === resumeId) {
        stopPolling();
        setLiveAnalysis(null);
      }
      if (data?.session_state) {
        updateSessionUser(data.session_state);
      }
      await refreshSessionState();
      setBanner({
        type: 'success',
        text: data?.message || 'Resume deleted successfully.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to delete resume.'),
      });
    } finally {
      setDeletingId(null);
    }
  };

  const extracted = selectedResumeDetails?.extracted_data || {};
  const extractedSkills = Array.isArray(extracted.skills) ? extracted.skills : [];
  const extractedSoftSkills = Array.isArray(extracted.soft_skills) ? extracted.soft_skills : [];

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

      {/* ================================================================
          ULTRA-FROSTED LIQUID GLASS HERO
          ================================================================ */}
      <section className="res-glass-hero rounded-[2.2rem] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="pointer-events-none absolute -top-20 -right-14 w-64 h-64 rounded-full bg-gradient-to-br from-blue-400/25 via-sky-400/15 to-cyan-500/25 blur-3xl" />

        <div className="relative z-10 space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 backdrop-blur-xl border border-white text-xs font-extrabold text-slate-900 shadow-2xs">
            <ResumeColorIcon className="w-4 h-4" />
            <span>Live 5-Step AI Resume Extraction Engine</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
            Resumes &{' '}
            <span className="bg-gradient-to-r from-blue-700 via-sky-600 to-violet-700 bg-clip-text text-transparent">
              5-Step AI Analyzer
            </span>
          </h1>

          <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
            Upload your PDF, DOCX, or TXT resume and click <strong>Analyze with AI</strong>. Our
            5-stage pipeline extracts your technical & soft skills, projects, education, and
            experience, syncs your Profile, and unlocks all 11 career workspace modules.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/ats-builder"
            className="ws-pill-btn px-4 py-3 rounded-2xl text-xs font-extrabold text-slate-900 inline-flex items-center gap-2"
          >
            <AtsBuilderColorIcon className="w-4 h-4" />
            <span>Build ATS Resume</span>
          </Link>

          <Link
            to="/opportunities"
            className="ws-btn-primary px-5 py-3 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2"
          >
            <BriefcaseColorIcon className="w-4 h-4" />
            <span>Matched Roles →</span>
          </Link>
        </div>
      </section>

      {/* ================================================================
          UPLOAD DROPZONE CARD
          ================================================================ */}
      <section className="res-glass-card rounded-[2.2rem] p-6 sm:p-7">
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
          onChange={(e) => handleFileUpload(e.target.files?.[0])}
          className="hidden"
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => !uploading && fileInputRef.current?.click()}
          className={`res-dropzone rounded-[1.85rem] p-7 sm:p-9 text-center cursor-pointer space-y-3 ${
            dragActive ? 'res-dropzone-active' : ''
          }`}
        >
          <div className="w-14 h-14 rounded-2xl bg-white/90 border border-white shadow-sm mx-auto flex items-center justify-center">
            <ResumeColorIcon className="w-7 h-7" />
          </div>

          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-950">
              {uploading
                ? 'Uploading Your Resume...'
                : 'Drag & Drop Your Resume Here, or Click to Browse'}
            </h2>
            <p className="text-xs font-semibold text-slate-600">
              Supports single-column & two-column <strong>PDF, DOCX, and TXT</strong> files (Max 10 MB)
            </p>
          </div>

          <div className="pt-1">
            <span className="ws-btn-primary px-6 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-2">
              <SparklesColorIcon className="w-4 h-4" />
              <span>{uploading ? 'Uploading...' : 'Select Resume File'}</span>
            </span>
          </div>
        </div>
      </section>

      {/* ================================================================
          LIVE 5-STEP AI ANALYSIS PROGRESS TRACKER
          ================================================================ */}
      <AnimatePresence>
        {liveAnalysis && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="res-glass-card rounded-[2.2rem] p-6 sm:p-7 space-y-5 border-blue-200"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/80">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <SparklesColorIcon className="w-4 h-4" />
                  <h2 className="text-base font-extrabold text-slate-950">
                    Live 5-Step AI Analysis — {liveAnalysis.resumeName}
                  </h2>
                </div>
                <p className="text-xs font-medium text-slate-600">
                  {liveAnalysis.status === 'succeeded'
                    ? 'All 5 extraction stages completed and synced to your Profile!'
                    : liveAnalysis.status === 'failed'
                    ? `Stopped at step: ${liveAnalysis.failed_step || 'Pipeline'}`
                    : 'Running real-time document extraction and AI structuring...'}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="text-lg font-extrabold bg-gradient-to-r from-blue-700 to-violet-700 bg-clip-text text-transparent">
                  {liveAnalysis.progress_percent}%
                </span>
                {liveAnalysis.status !== 'processing' && (
                  <button
                    type="button"
                    onClick={() => setLiveAnalysis(null)}
                    className="ws-pill-btn w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold text-slate-800 cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            <div className="w-full h-3 rounded-full bg-white/70 border border-white overflow-hidden p-0.5">
              <motion.div
                className={`h-full rounded-full ${
                  liveAnalysis.status === 'failed'
                    ? 'bg-gradient-to-r from-rose-500 to-red-600'
                    : 'bg-gradient-to-r from-blue-600 via-sky-500 to-emerald-500'
                }`}
                initial={{ width: 0 }}
                animate={{ width: `${liveAnalysis.progress_percent}%` }}
                transition={{ duration: 0.4, ease: 'easeOut' }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {(liveAnalysis.steps || []).map((st, idx) => {
                const isDone = st.status === 'completed';
                const isRunning = st.status === 'running';
                const isFailed = st.status === 'failed';

                return (
                  <div
                    key={st.key || idx}
                    className={`res-inner-tile rounded-2xl p-3.5 space-y-2 border transition ${
                      isDone
                        ? 'border-emerald-300/90 bg-emerald-50/45'
                        : isRunning
                        ? 'border-blue-400 ring-2 ring-blue-500/25'
                        : isFailed
                        ? 'border-rose-300 bg-rose-50/55'
                        : 'border-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                          isDone
                            ? 'bg-emerald-600 text-white'
                            : isRunning
                            ? 'bg-blue-600 text-white animate-pulse'
                            : isFailed
                            ? 'bg-rose-600 text-white'
                            : 'bg-white text-slate-600 border border-slate-200'
                        }`}
                      >
                        {isDone ? '✓' : isFailed ? '✕' : idx + 1}
                      </span>

                      <span
                        className={`text-[10px] font-extrabold uppercase ${
                          isDone
                            ? 'text-emerald-700'
                            : isRunning
                            ? 'text-blue-700'
                            : isFailed
                            ? 'text-rose-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {st.status}
                      </span>
                    </div>

                    <div className="text-xs font-extrabold text-slate-950 leading-snug">
                      {st.label}
                    </div>

                    {st.detail && (
                      <div className="text-[11px] font-medium text-slate-600 leading-snug line-clamp-2">
                        {st.detail}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {liveAnalysis.error_message && (
              <div className="p-3.5 rounded-2xl bg-rose-50/90 border border-rose-200 text-xs font-bold text-rose-800">
                {liveAnalysis.error_message}
              </div>
            )}

            {liveAnalysis.status === 'succeeded' && (
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                <Link
                  to="/profile"
                  className="ws-pill-btn px-4 py-2 rounded-2xl text-xs font-extrabold text-slate-900 inline-flex items-center gap-1.5"
                >
                  <ProfileColorIcon className="w-4 h-4" />
                  <span>Inspect Synced Profile</span>
                </Link>
                <Link
                  to="/opportunities"
                  className="ws-btn-primary px-5 py-2 rounded-2xl text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <BriefcaseColorIcon className="w-4 h-4" />
                  <span>Explore Matched Roles →</span>
                </Link>
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      {/* ================================================================
          UPLOADED & BUILT RESUMES LIBRARY
          ================================================================ */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-950">
            My Resumes ({resumes.length})
          </h2>
          <span className="text-xs font-semibold text-slate-600">
            Analyze any resume to set it as your active career profile
          </span>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {Array.from({ length: 2 }).map((_, idx) => (
              <div key={idx} className="res-glass-card rounded-[2rem] p-6 h-48 animate-pulse" />
            ))}
          </div>
        ) : resumes.length === 0 ? (
          <div className="res-glass-card rounded-[2rem] p-10 text-center space-y-2">
            <div className="text-base font-extrabold text-slate-950">No Resumes Uploaded Yet</div>
            <p className="text-xs font-medium text-slate-700 max-w-md mx-auto">
              Upload your resume above or create one from scratch inside the{' '}
              <Link to="/ats-builder" className="text-blue-700 font-extrabold underline">
                ATS & Resume Builder
              </Link>
              .
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {resumes.map((r) => {
              const pill = getStatusPill(r.analysis_status);
              const isAnalyzing = r.analysis_status === 'analyzing';
              const isAnalyzed = r.analysis_status === 'analyzed';
              const downloadUrl = buildAuthenticatedFileUrl(`/api/resumes/${r.id}/download`);
              const viewFileUrl = buildAuthenticatedFileUrl(`/api/resumes/${r.id}/view`);

              return (
                <motion.article
                  key={r.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`res-glass-card rounded-[2rem] p-5 sm:p-6 flex flex-col justify-between gap-4 ${
                    r.is_active ? 'ring-2 ring-emerald-500/40 border-emerald-300' : ''
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-extrabold ${pill.badge}`}
                        >
                          <span className={`w-2 h-2 rounded-full ${pill.dot}`} />
                          <span>{pill.label}</span>
                        </span>

                        {r.is_active && (
                          <span className="px-2.5 py-1 rounded-full bg-blue-600 text-white text-[10px] font-extrabold shadow-2xs">
                            ★ Active Profile Resume
                          </span>
                        )}
                      </div>

                      <span className="px-2.5 py-0.5 rounded-full bg-white/85 border border-white text-[11px] font-extrabold text-slate-700">
                        v{r.version_number} • {r.origin === 'builder' ? 'Builder' : 'Uploaded'}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-base font-extrabold text-slate-950 truncate" title={r.resume_name}>
                        {r.resume_name}
                      </h3>
                      <div className="text-[11px] font-semibold text-slate-600 mt-1 space-y-0.5">
                        <div>Uploaded: {formatDateTime(r.uploaded_at)}</div>
                        {r.analyzed_at && <div>Analyzed: {formatDateTime(r.analyzed_at)}</div>}
                      </div>
                    </div>

                    {r.error_message && r.analysis_status === 'failed' && (
                      <div className="p-2.5 rounded-xl bg-rose-50/90 border border-rose-200 text-[11px] font-bold text-rose-800">
                        {r.error_message}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-white/80 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => handleAnalyzeResume(r)}
                      className="ws-btn-primary px-4 py-2 rounded-2xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <SparklesColorIcon className="w-3.5 h-3.5" />
                      <span>
                        {isAnalyzing
                          ? 'Analyzing...'
                          : isAnalyzed
                          ? r.is_active
                            ? 'Re-Analyze'
                            : 'Analyze & Set Active'
                          : 'Analyze with AI'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenDetails(r)}
                      className="ws-pill-btn px-3.5 py-2 rounded-2xl text-xs font-extrabold text-slate-900 cursor-pointer"
                    >
                      View Details
                    </button>

                    <a
                      href={viewFileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open Original File"
                      className="ws-pill-btn px-3 py-2 rounded-2xl text-xs font-extrabold text-blue-800"
                    >
                      File ↗
                    </a>

                    <a
                      href={downloadUrl}
                      download={r.resume_name}
                      title="Download Resume"
                      className="ws-pill-btn px-3 py-2 rounded-2xl text-xs font-extrabold text-slate-800"
                    >
                      ⬇ Download
                    </a>

                    {confirmDeleteId === r.id ? (
                      <div className="flex items-center gap-1.5 bg-rose-50/90 border border-rose-200 rounded-2xl px-2.5 py-1 ml-auto">
                        <span className="text-[11px] font-extrabold text-rose-800">Delete?</span>
                        <button
                          type="button"
                          disabled={deletingId === r.id}
                          onClick={() => handleDeleteResume(r.id)}
                          className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold cursor-pointer"
                        >
                          {deletingId === r.id ? '...' : 'Yes'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-0.5 rounded-lg bg-white text-slate-700 text-[11px] font-bold cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(r.id)}
                        className="ws-pill-btn px-3 py-2 rounded-2xl text-xs font-extrabold text-rose-700 hover:bg-rose-50 ml-auto cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </section>

      {/* ================================================================
          MODAL: VIEW DETAILS (NEATLY ALIGNED EXTRACTED RESUME DATA)
          ================================================================ */}
      <AnimatePresence>
        {detailsModalOpen && selectedResumeDetails && (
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
              className="res-modal-glass w-full max-w-3xl max-h-[90vh] rounded-[2.2rem] flex flex-col overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-white/80 flex items-start justify-between gap-4 shrink-0">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold ${
                        getStatusPill(selectedResumeDetails.analysis_status).badge
                      }`}
                    >
                      {getStatusPill(selectedResumeDetails.analysis_status).label}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white/85 border border-white text-[10px] font-extrabold text-slate-700">
                      Version {selectedResumeDetails.version_number}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-extrabold text-slate-950 truncate">
                    {selectedResumeDetails.resume_name}
                  </h3>
                  <p className="text-xs font-semibold text-slate-600">
                    Uploaded {formatDateTime(selectedResumeDetails.uploaded_at)}
                    {selectedResumeDetails.analyzed_at
                      ? ` • Analyzed ${formatDateTime(selectedResumeDetails.analyzed_at)}`
                      : ''}
                  </p>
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
                {detailsLoading ? (
                  <div className="py-12 text-center text-xs font-bold text-slate-600">
                    Loading neatly formatted extracted resume data...
                  </div>
                ) : selectedResumeDetails.analysis_status !== 'analyzed' ? (
                  <div className="res-inner-tile rounded-3xl p-8 text-center space-y-3">
                    <div className="text-sm font-extrabold text-slate-950">
                      This resume has not been analyzed yet
                    </div>
                    <p className="text-xs font-medium text-slate-700 max-w-md mx-auto">
                      Click <strong>Analyze with AI</strong> to extract your structured technical &
                      soft skills, education, projects, and experience into neatly aligned sections.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setDetailsModalOpen(false);
                        handleAnalyzeResume(selectedResumeDetails);
                      }}
                      className="ws-btn-primary px-5 py-2.5 rounded-2xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <SparklesColorIcon className="w-4 h-4" />
                      <span>Run 5-Step AI Analysis Now</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="res-inner-tile rounded-2xl p-4 sm:p-5 space-y-3">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-blue-800 border-b border-white/80 pb-2">
                        Extracted Candidate Overview
                      </h4>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Full Name
                          </div>
                          <div className="font-extrabold text-slate-950 mt-0.5">
                            {extracted.full_name || 'Detected from Account'}
                          </div>
                        </div>

                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Target Role
                          </div>
                          <div className="font-extrabold text-blue-800 mt-0.5">
                            {extracted.target_role || extracted.headline || '—'}
                          </div>
                        </div>

                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Email & Phone
                          </div>
                          <div className="font-bold text-slate-800 mt-0.5">
                            {[extracted.email, extracted.phone].filter(Boolean).join(' • ') || '—'}
                          </div>
                        </div>

                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Location
                          </div>
                          <div className="font-bold text-slate-800 mt-0.5">
                            {extracted.location || '—'}
                          </div>
                        </div>
                      </div>

                      {extracted.headline && (
                        <div className="pt-1">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Professional Headline
                          </div>
                          <div className="text-xs font-bold text-slate-900 mt-0.5">
                            {extracted.headline}
                          </div>
                        </div>
                      )}

                      {extracted.summary && (
                        <div className="pt-1">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Extracted Career Summary
                          </div>
                          <p className="text-xs text-slate-700 font-medium leading-relaxed mt-0.5 whitespace-pre-line">
                            {extracted.summary}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Extracted Technical Skills Pills */}
                    <div className="res-inner-tile rounded-2xl p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between border-b border-white/80 pb-2">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-blue-800">
                          Extracted Technical & Core Skills ({extractedSkills.length})
                        </h4>
                        <span className="text-[10px] font-bold text-emerald-700">
                          ✓ Synced to Profile & Job Matcher
                        </span>
                      </div>

                      {extractedSkills.length === 0 ? (
                        <p className="text-xs text-slate-600">No explicit technical skills listed.</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {extractedSkills.map((sk, i) => (
                            <span
                              key={`${sk}-${i}`}
                              className="px-3 py-1 rounded-full bg-white/85 border border-white text-xs font-extrabold text-slate-900 shadow-2xs"
                            >
                              {typeof sk === 'string' ? sk : sk?.name || JSON.stringify(sk)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Extracted Soft Skills Pills */}
                    {extractedSoftSkills.length > 0 && (
                      <div className="res-inner-tile rounded-2xl p-4 sm:p-5 space-y-3">
                        <div className="flex items-center justify-between border-b border-white/80 pb-2">
                          <h4 className="text-xs font-extrabold uppercase tracking-wider text-violet-800">
                            Extracted Soft Skills ({extractedSoftSkills.length})
                          </h4>
                          <span className="text-[10px] font-bold text-violet-700">
                            ✓ Synced to Profile & Resume Builder
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {extractedSoftSkills.map((sk, i) => (
                            <span
                              key={`${sk}-${i}`}
                              className="px-3 py-1 rounded-full bg-violet-50/90 border border-violet-200 text-xs font-extrabold text-violet-950 shadow-2xs"
                            >
                              {typeof sk === 'string' ? sk : sk?.name || JSON.stringify(sk)}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <ExtractedSectionBlock title="Education" items={extracted.education} />
                    <ExtractedSectionBlock title="Experience" items={extracted.experience} />
                    <ExtractedSectionBlock title="Projects" items={extracted.projects} />
                    <ExtractedSectionBlock title="Certifications" items={extracted.certifications} />
                    <ExtractedSectionBlock title="Achievements & Activities" items={extracted.achievements} />
                  </>
                )}
              </div>

              <div className="px-6 py-4 border-t border-white/80 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <div className="flex items-center gap-2">
                  <a
                    href={buildAuthenticatedFileUrl(
                      `/api/resumes/${selectedResumeDetails.id}/view`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ws-pill-btn px-3.5 py-2 rounded-2xl text-xs font-extrabold text-blue-800"
                  >
                    Open Original File ↗
                  </a>
                  <a
                    href={buildAuthenticatedFileUrl(
                      `/api/resumes/${selectedResumeDetails.id}/download`
                    )}
                    download={selectedResumeDetails.resume_name}
                    className="ws-pill-btn px-3.5 py-2 rounded-2xl text-xs font-extrabold text-slate-800"
                  >
                    ⬇ Download
                  </a>
                  <button
                    type="button"
                    disabled={deletingId === selectedResumeDetails.id}
                    onClick={() => handleDeleteResume(selectedResumeDetails.id)}
                    className="ws-pill-btn px-3.5 py-2 rounded-2xl text-xs font-extrabold text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    {deletingId === selectedResumeDetails.id ? 'Deleting...' : 'Delete'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setDetailsModalOpen(false)}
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