import React, { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import '../styles/SkillGapPage.css';
import api, { extractErrorMessage } from '../api/client';
import { RESUME_SYNC_EVENT } from '../context/AuthContext';
import {
  BriefcaseColorIcon,
  LockColorIcon,
  ResumeColorIcon,
  SkillGapColorIcon,
  SparklesColorIcon,
} from '../components/ColoredIcons';

const cardVariants = {
  hidden: { opacity: 0, y: 14, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: 'spring', stiffness: 320, damping: 26 },
  },
};

export default function SkillGapPage() {
  const outletCtx = useOutletContext() || {};

  const [loading, setLoading] = useState(true);
  const [roleInput, setRoleInput] = useState('');
  const [activeRoleFilter, setActiveRoleFilter] = useState('');
  const [gapData, setGapData] = useState(null);
  const [banner, setBanner] = useState({ type: '', text: '' });

  // Guided Skill Learning Modal State
  const [learningModalOpen, setLearningModalOpen] = useState(false);
  const [learningLoading, setLearningLoading] = useState(false);
  const [learningPlan, setLearningPlan] = useState(null);
  const [togglingTaskId, setTogglingTaskId] = useState(null);
  const [syncingSkillId, setSyncingSkillId] = useState(null);

  const loadSkillGap = useCallback(async (roleOverride = '') => {
    setLoading(true);
    try {
      const params = {};
      if (roleOverride && roleOverride.trim()) {
        params.target_role = roleOverride.trim();
      }
      const { data } = await api.get('/api/skill-gap', { params });
      setGapData(data);
      if (!roleOverride && data?.target_role) {
        setRoleInput((prev) => prev || data.target_role);
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to load skill gap analysis.'),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (outletCtx.isMainMode === false) return;
    loadSkillGap(activeRoleFilter);
  }, [loadSkillGap, activeRoleFilter, outletCtx.isMainMode]);

  useEffect(() => {
    const onSync = () => loadSkillGap(activeRoleFilter);
    window.addEventListener(RESUME_SYNC_EVENT, onSync);
    return () => window.removeEventListener(RESUME_SYNC_EVENT, onSync);
  }, [loadSkillGap, activeRoleFilter]);

  const handleRoleBenchmarkSubmit = (e) => {
    e.preventDefault();
    setActiveRoleFilter(roleInput.trim());
  };

  const openSkillLearningModal = async (skillId) => {
    if (!skillId) return;
    setLearningModalOpen(true);
    setLearningLoading(true);
    setLearningPlan(null);
    try {
      const { data } = await api.get(`/api/skill-gap/skills/${skillId}/learning`);
      setLearningPlan(data);
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to load learning plan for this skill.'),
      });
      setLearningModalOpen(false);
    } finally {
      setLearningLoading(false);
    }
  };

  const handleToggleTask = async (taskId, nextCompleted) => {
    if (!taskId || togglingTaskId === taskId) return;
    setTogglingTaskId(taskId);
    try {
      const { data } = await api.patch(`/api/skill-gap/tasks/${taskId}`, {
        is_completed: nextCompleted,
      });
      setLearningPlan(data);
      await loadSkillGap(activeRoleFilter);
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to update learning task status.'),
      });
    } finally {
      setTogglingTaskId(null);
    }
  };

  const handleSyncSkillToProfile = async (skillId) => {
    if (!skillId || syncingSkillId === skillId) return;
    setSyncingSkillId(skillId);
    try {
      const { data } = await api.post(`/api/skill-gap/skills/${skillId}/sync-to-profile`);
      if (data?.skill_gap) {
        setGapData(data.skill_gap);
      } else {
        await loadSkillGap(activeRoleFilter);
      }
      window.dispatchEvent(new Event(RESUME_SYNC_EVENT));
      setLearningModalOpen(false);
      setBanner({
        type: 'success',
        text: data?.message || 'Skill added to your profile and unlocked for job matching!',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to sync skill to your profile.'),
      });
    } finally {
      setSyncingSkillId(null);
    }
  };

  if (outletCtx.isMainMode === false) {
    return (
      <div className="sg-glass-hero rounded-[2.2rem] p-10 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-white/85 border border-white shadow-sm mx-auto flex items-center justify-center">
          <LockColorIcon className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-extrabold text-slate-950">
          Analyze Your Resume to Unlock Skill Gap Analysis
        </h2>
        <p className="text-xs text-slate-700 font-medium max-w-md mx-auto leading-relaxed">
          Upload and analyze your resume first so we can compare your extracted skills against
          market demand for your target role and build a step-by-step upskilling plan.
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

  const readinessPct = gapData?.readiness_percentage ?? 0;
  const gapPct = gapData?.skill_gap_percentage ?? 100;
  const missedSkills = gapData?.missed_skills || [];
  const matchedDemanded = gapData?.matched_demanded_skills || [];
  const userSkills = gapData?.user_skills || [];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6 pb-12"
    >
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
          PURE LIQUID GLASS HERO + ROLE BENCHMARK BAR
          ================================================================ */}
      <motion.section
        variants={cardVariants}
        initial="hidden"
        animate="visible"
        className="sg-glass-hero rounded-[2.2rem] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
      >
        <div className="pointer-events-none absolute -top-20 -right-14 w-64 h-64 rounded-full bg-gradient-to-br from-violet-400/25 via-sky-400/15 to-blue-500/25 blur-3xl" />

        <div className="relative z-10 space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 backdrop-blur-xl border border-white text-xs font-extrabold text-slate-900 shadow-2xs">
            <SkillGapColorIcon className="w-4 h-4" />
            <span>Market Skill Benchmark & Guided Upskilling</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
            Skill Gap &{' '}
            <span className="bg-gradient-to-r from-violet-700 via-blue-700 to-sky-600 bg-clip-text text-transparent">
              Learning Roadmap
            </span>
          </h1>

          <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
            See which high-demand skills you already match and which gaps to close next for{' '}
            <strong className="text-violet-800">
              {gapData?.target_role || 'your career track'}
            </strong>
            . Complete guided learning steps and sync verified skills straight to your profile.
          </p>
        </div>

        {/* Benchmark Target Role Form */}
        <form
          onSubmit={handleRoleBenchmarkSubmit}
          className="relative z-10 flex items-center gap-2 w-full lg:w-auto lg:min-w-[340px]"
        >
          <input
            type="text"
            value={roleInput}
            onChange={(e) => setRoleInput(e.target.value)}
            placeholder="Benchmark target role (e.g., React Developer)..."
            className="sg-input flex-1"
          />
          <button
            type="submit"
            className="ws-btn-primary px-4 py-2.5 rounded-2xl text-xs font-extrabold shrink-0 cursor-pointer"
          >
            Analyze Role
          </button>
        </form>
      </motion.section>

      {/* ================================================================
          4 READINESS & GAP KPI CARDS
          ================================================================ */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Role Readiness',
            value: `${readinessPct}%`,
            sub: 'Matched against top demanded skills',
            grad: 'from-emerald-700 to-teal-600',
          },
          {
            label: 'Skill Gap',
            value: `${gapPct}%`,
            sub: `${missedSkills.length} high-demand skills to add`,
            grad: 'from-rose-600 to-amber-600',
          },
          {
            label: 'Matched Demanded',
            value: String(matchedDemanded.length),
            sub: 'In-demand skills you already have',
            grad: 'from-blue-700 to-sky-600',
          },
          {
            label: 'Total Profile Skills',
            value: String(userSkills.length),
            sub: `${userSkills.filter((s) => s.is_verified).length} verified`,
            grad: 'from-violet-700 to-indigo-600',
          },
        ].map((k) => (
          <div key={k.label} className="sg-glass-card rounded-[1.8rem] p-5">
            <div className="text-xs font-extrabold text-slate-700">{k.label}</div>
            <div
              className={`text-2xl sm:text-3xl font-extrabold mt-1 bg-gradient-to-r ${k.grad} bg-clip-text text-transparent`}
            >
              {k.value}
            </div>
            <div className="text-[11px] font-semibold text-slate-600 mt-1">{k.sub}</div>
          </div>
        ))}
      </section>

      {/* ================================================================
          MISSING SKILLS TO CLOSE (WITH GUIDED LEARNING PLAN)
          ================================================================ */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="sg-glass-card rounded-[2rem] p-6 h-48 animate-pulse" />
          ))}
        </div>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-950">
                Missing Skills to Prioritize ({missedSkills.length})
              </h2>
              <p className="text-xs font-medium text-slate-600">
                Sorted by hiring demand across matching opportunities. Open a skill to complete its
                guided checklist and add it to your profile.
              </p>
            </div>
            <Link
              to="/opportunities"
              className="text-xs font-extrabold text-blue-700 hover:underline inline-flex items-center gap-1"
            >
              <BriefcaseColorIcon className="w-4 h-4" />
              <span>See Matched Opportunities →</span>
            </Link>
          </div>

          {missedSkills.length === 0 ? (
            <div className="sg-glass-card rounded-[2rem] p-10 text-center space-y-2">
              <SparklesColorIcon className="w-8 h-8 mx-auto" />
              <h3 className="text-base font-extrabold text-slate-950">
                You Match Every Top Demanded Skill for This Track!
              </h3>
              <p className="text-xs text-slate-700 font-medium max-w-md mx-auto">
                Head to <strong>Internships & Jobs</strong> to apply with tailored cover letters or
                benchmark another target role above.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {missedSkills.map((sk) => {
                const learnPct = sk.learning_percentage || 0;
                return (
                  <motion.article
                    key={sk.skill_id}
                    variants={cardVariants}
                    initial="hidden"
                    animate="visible"
                    className="sg-glass-card rounded-[2rem] p-5 sm:p-6 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="px-2.5 py-1 rounded-full bg-rose-50/95 border border-rose-200 text-[10px] font-extrabold text-rose-700">
                          Missing Skill
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-white/85 border border-white text-[10px] font-extrabold text-blue-800">
                          Demanded in {sk.demand_count} {sk.demand_count === 1 ? 'role' : 'roles'}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base font-extrabold text-slate-950">{sk.name}</h3>
                        {sk.category && (
                          <div className="text-[11px] font-bold text-slate-600 mt-0.5">
                            Domain: {sk.category}
                          </div>
                        )}
                      </div>

                      {/* Learning Checklist Progress */}
                      <div className="sg-inner-tile rounded-2xl p-3 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-extrabold">
                          <span className="text-slate-700">Guided Learning Progress</span>
                          <span className="text-violet-800">{learnPct}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-200/80 overflow-hidden">
                          <div
                            style={{ width: `${learnPct}%` }}
                            className="h-full rounded-full bg-gradient-to-r from-violet-600 to-blue-600 transition-all duration-300"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-white/80">
                      <button
                        type="button"
                        onClick={() => openSkillLearningModal(sk.skill_id)}
                        className="ws-btn-primary flex-1 py-2.5 px-3 rounded-2xl text-xs font-extrabold cursor-pointer"
                      >
                        {learnPct > 0 ? 'Continue Learning →' : 'Start Learning Plan →'}
                      </button>
                      <button
                        type="button"
                        disabled={syncingSkillId === sk.skill_id}
                        onClick={() => handleSyncSkillToProfile(sk.skill_id)}
                        title="Add this skill directly to your profile skills"
                        className="ws-pill-btn px-3 py-2.5 rounded-2xl text-xs font-extrabold text-emerald-800 cursor-pointer disabled:opacity-50"
                      >
                        {syncingSkillId === sk.skill_id ? '...' : '+ Add'}
                      </button>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ================================================================
          MATCHED DEMANDED SKILLS & CURRENT PROFILE SKILLS
          ================================================================ */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="sg-glass-card rounded-[2rem] p-6 space-y-3">
          <h2 className="text-sm font-extrabold text-emerald-800">
            ✓ Matched High-Demand Skills ({matchedDemanded.length})
          </h2>
          {matchedDemanded.length === 0 ? (
            <p className="text-xs text-slate-600 font-medium">
              No direct overlap with top demanded skills for this filter yet.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {matchedDemanded.map((m) => (
                <span
                  key={m.skill_id}
                  className="px-3 py-1 rounded-full bg-emerald-50/90 border border-emerald-200 text-xs font-extrabold text-emerald-800"
                >
                  ✓ {m.name} ({m.demand_count})
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="sg-glass-card rounded-[2rem] p-6 space-y-3">
          <h2 className="text-sm font-extrabold text-slate-950">
            All Skills on Your Profile ({userSkills.length})
          </h2>
          {userSkills.length === 0 ? (
            <p className="text-xs text-slate-600 font-medium">No skills synced yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {userSkills.map((us) => (
                <span
                  key={us.skill_id}
                  className={`px-3 py-1 rounded-full border text-xs font-bold ${
                    us.is_verified
                      ? 'bg-blue-50/90 border-blue-200 text-blue-800 font-extrabold'
                      : 'bg-white/80 border-white text-slate-800'
                  }`}
                >
                  {us.is_verified ? `★ ${us.name}` : us.name}
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ================================================================
          GUIDED LEARNING CHECKLIST MODAL
          ================================================================ */}
      <AnimatePresence>
        {learningModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 14 }}
              className="sg-modal-glass w-full max-w-2xl max-h-[88vh] rounded-[2.2rem] flex flex-col overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-white/80 flex items-center justify-between gap-3 shrink-0">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-violet-700">
                    Guided Skill Learning Plan
                  </span>
                  <h3 className="text-lg font-extrabold text-slate-950">
                    {learningPlan?.skill_name || 'Loading Skill Plan...'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setLearningModalOpen(false)}
                  className="ws-pill-btn w-9 h-9 rounded-full flex items-center justify-center text-xs font-extrabold text-slate-800 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-4 flex-1">
                {learningLoading || !learningPlan ? (
                  <div className="py-10 text-center text-xs font-bold text-slate-600">
                    Preparing structured learning steps...
                  </div>
                ) : (
                  <>
                    <div className="sg-inner-tile rounded-2xl p-4 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-extrabold text-slate-950">
                          Checklist Completion: {learningPlan.completed_tasks} of{' '}
                          {learningPlan.total_tasks} steps ({learningPlan.completion_percentage}%)
                        </div>
                        <div className="text-[11px] font-medium text-slate-600 mt-0.5">
                          Check off steps as you practice, then sync this skill to your profile.
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={syncingSkillId === learningPlan.skill_id}
                        onClick={() => handleSyncSkillToProfile(learningPlan.skill_id)}
                        className="px-4 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {syncingSkillId === learningPlan.skill_id
                          ? 'Syncing...'
                          : '✓ Add Skill to Profile'}
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {(learningPlan.tasks || []).map((task) => {
                        const isDone = Boolean(task.is_completed);
                        return (
                          <div
                            key={task.task_id}
                            className={`p-4 rounded-2xl border flex items-start gap-3 transition ${
                              isDone
                                ? 'bg-emerald-50/75 border-emerald-200'
                                : 'sg-inner-tile'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isDone}
                              disabled={togglingTaskId === task.task_id}
                              onChange={(e) => handleToggleTask(task.task_id, e.target.checked)}
                              className="mt-1 w-4 h-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500 cursor-pointer"
                            />
                            <div className="flex-1 min-w-0 space-y-1">
                              <div
                                className={`text-xs font-extrabold ${
                                  isDone ? 'line-through text-slate-500' : 'text-slate-950'
                                }`}
                              >
                                Step {task.display_order}: {task.title}
                              </div>
                              {task.description && (
                                <p className="text-[11px] text-slate-700 font-medium leading-relaxed">
                                  {task.description}
                                </p>
                              )}
                              {task.resource_url && (
                                <a
                                  href={task.resource_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-block text-[11px] font-extrabold text-blue-700 underline pt-0.5"
                                >
                                  Open Free Learning Resource ↗
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              <div className="px-6 py-4 border-t border-white/80 flex items-center justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setLearningModalOpen(false)}
                  className="ws-pill-btn px-5 py-2 rounded-xl text-xs font-extrabold text-slate-900 cursor-pointer"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}