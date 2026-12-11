import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import '../styles/PrepAgentPage.css';
import api, { extractErrorMessage } from '../api/client';
import { RESUME_SYNC_EVENT } from '../context/AuthContext';
import {
  LockColorIcon,
  PrepAgentColorIcon,
  ResumeColorIcon,
  SparklesColorIcon,
} from '../components/ColoredIcons';

const SESSION_MODES = [
  {
    id: 'mock',
    label: 'Mock Interview',
    desc: 'Role-specific technical & behavioral simulation',
  },
  {
    id: 'voice',
    label: 'Voice Interview',
    desc: 'Speak answers aloud with live mic transcription',
  },
  {
    id: 'practice',
    label: 'Guided Practice',
    desc: 'Targeted drill on core concepts & scenarios',
  },
  {
    id: 'skill_exam',
    label: 'Skill Verification Exam',
    desc: 'Score ≥ 70% to verify & unlock a missing skill',
  },
];

const DIFFICULTIES = ['easy', 'medium', 'hard'];
const INTERVIEW_TYPES = ['Technical', 'HR & Behavioral', 'Full-Stack / System', 'Mixed'];
const QUESTION_COUNTS = [3, 5, 8, 10];

function normalizeSessionMode(rawMode) {
  if (!rawMode) return 'mock';
  if (rawMode === 'mock_interview') return 'mock';
  if (rawMode === 'voice_interview') return 'voice';
  if (['practice', 'mock', 'voice', 'skill_exam'].includes(rawMode)) return rawMode;
  return 'mock';
}

function formatSessionTypeLabel(rawType) {
  const map = {
    mock: 'Mock Interview',
    voice: 'Voice Interview',
    practice: 'Guided Practice',
    skill_exam: 'Skill Verification Exam',
  };
  return map[rawType] || String(rawType || '').replace('_', ' ');
}

export default function PrepAgentPage() {
  const outletCtx = useOutletContext() || {};
  const [searchParams] = useSearchParams();

  const [banner, setBanner] = useState({ type: '', text: '' });

  // Setup Form State
  const [sessionType, setSessionType] = useState(() =>
    normalizeSessionMode(searchParams.get('mode'))
  );
  const [targetRole, setTargetRole] = useState('');
  const [difficulty, setDifficulty] = useState('medium');
  const [interviewType, setInterviewType] = useState('Technical');
  const [questionCount, setQuestionCount] = useState(5);
  const [selectedSkillId, setSelectedSkillId] = useState(
    searchParams.get('skill_id') || ''
  );

  // Catalog & Past Sessions
  const [availableSkills, setAvailableSkills] = useState([]);
  const [pastSessions, setPastSessions] = useState([]);
  const [loadingInit, setLoadingInit] = useState(true);
  const [startingSession, setStartingSession] = useState(false);

  // Active Session Runner State
  const [activeSession, setActiveSession] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [draftAnswers, setDraftAnswers] = useState({});
  const [savingAnswer, setSavingAnswer] = useState(false);
  const [finishingSession, setFinishingSession] = useState(false);

  // Voice Recognition & Speech Synthesis (for Voice Interview mode)
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef(null);

  const loadWorkspaceContext = useCallback(async () => {
    setLoadingInit(true);
    try {
      const [sessionsRes, gapRes] = await Promise.allSettled([
        api.get('/api/prep-agent/sessions'),
        api.get('/api/skill-gap'),
      ]);

      if (sessionsRes.status === 'fulfilled') {
        setPastSessions(
          Array.isArray(sessionsRes.value.data?.sessions)
            ? sessionsRes.value.data.sessions
            : []
        );
      }

      if (gapRes.status === 'fulfilled') {
        const g = gapRes.value.data || {};
        if (g.target_role) {
          setTargetRole((prev) => prev || g.target_role);
        }
        const missed = Array.isArray(g.missed_skills) ? g.missed_skills : [];
        const userSk = Array.isArray(g.user_skills) ? g.user_skills : [];
        const combined = [...missed, ...userSk];
        const uniqueMap = new Map();
        combined.forEach((s) => {
          if (s?.skill_id && !uniqueMap.has(String(s.skill_id))) {
            uniqueMap.set(String(s.skill_id), {
              skill_id: s.skill_id,
              name: s.name,
            });
          }
        });
        const list = Array.from(uniqueMap.values());
        setAvailableSkills(list);
        if (list.length > 0) {
          setSelectedSkillId((prev) => prev || String(list[0].skill_id));
        }
      }
    } catch {} finally {
      setLoadingInit(false);
    }
  }, []);

  useEffect(() => {
    if (outletCtx.isMainMode === false) return;
    loadWorkspaceContext();
  }, [loadWorkspaceContext, outletCtx.isMainMode]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleStartSession = async (e) => {
    e.preventDefault();
    setBanner({ type: '', text: '' });

    if (sessionType === 'skill_exam' && !selectedSkillId) {
      setBanner({
        type: 'error',
        text: 'Please select a skill for your Skill Verification Exam.',
      });
      return;
    }

    setStartingSession(true);
    try {
      const payload = {
        session_type: sessionType,
        target_role: targetRole.trim() || null,
        skill_id:
          sessionType === 'skill_exam' || selectedSkillId
            ? Number(selectedSkillId) || null
            : null,
        difficulty,
        interview_type: interviewType,
        question_count: Number(questionCount),
      };

      const { data } = await api.post('/api/prep-agent/sessions', payload);
      setActiveSession(data);
      setCurrentIdx(0);
      const initialMap = {};
      (data?.questions || []).forEach((q) => {
        initialMap[q.id] = q.user_answer || '';
      });
      setDraftAnswers(initialMap);
      await loadWorkspaceContext();
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to start preparation session.'),
      });
    } finally {
      setStartingSession(false);
    }
  };

  const handleOpenExistingSession = async (sessionId) => {
    setBanner({ type: '', text: '' });
    try {
      const { data } = await api.get(`/api/prep-agent/sessions/${sessionId}`);
      setActiveSession(data);
      setCurrentIdx(0);
      const map = {};
      (data?.questions || []).forEach((q) => {
        map[q.id] = q.user_answer || '';
      });
      setDraftAnswers(map);
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to load session details.'),
      });
    }
  };

  const handleSaveCurrentAnswer = async (questionObj) => {
    if (!activeSession?.session_id || !questionObj?.id) return;
    const text = (draftAnswers[questionObj.id] || '').trim();
    if (!text) return;

    setSavingAnswer(true);
    try {
      await api.post(
        `/api/prep-agent/sessions/${activeSession.session_id}/questions/${questionObj.id}/answer`,
        { answer_text: text }
      );
      setActiveSession((prev) =>
        prev
          ? {
              ...prev,
              questions: (prev.questions || []).map((q) =>
                q.id === questionObj.id
                  ? { ...q, user_answer: text, answered: true }
                  : q
              ),
            }
          : prev
      );
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to save your answer.'),
      });
    } finally {
      setSavingAnswer(false);
    }
  };

  const handleNextQuestion = async () => {
    const questions = activeSession?.questions || [];
    const currQ = questions[currentIdx];
    if (currQ) {
      await handleSaveCurrentAnswer(currQ);
    }
    if (currentIdx < questions.length - 1) {
      setCurrentIdx((i) => i + 1);
    }
  };

  const handleFinishAndEvaluate = async () => {
    if (!activeSession?.session_id || finishingSession) return;
    const questions = activeSession?.questions || [];
    const currQ = questions[currentIdx];
    if (currQ) {
      await handleSaveCurrentAnswer(currQ);
    }

    setFinishingSession(true);
    setBanner({ type: '', text: '' });
    try {
      const { data } = await api.post(
        `/api/prep-agent/sessions/${activeSession.session_id}/finish`
      );
      setActiveSession(data);
      await loadWorkspaceContext();
      if (data?.skill_unlocked) {
        window.dispatchEvent(new Event(RESUME_SYNC_EVENT));
        setBanner({
          type: 'success',
          text: `🎉 Passed (${data.score}%)! '${data.skill_name}' is now verified on your Profile!`,
        });
      } else {
        setBanner({
          type: 'success',
          text: `Evaluation complete! Overall score: ${data?.score ?? 0}%.`,
        });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to evaluate session responses.'),
      });
    } finally {
      setFinishingSession(false);
    }
  };

  const toggleVoiceRecording = (questionId) => {
    if (isRecording) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsRecording(false);
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setBanner({
        type: 'error',
        text: 'Voice recognition is not supported in this browser. Please type your answer below.',
      });
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.continuous = true;
    recognition.interimResults = false;

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (event.results[i].isFinal) {
          transcript += `${event.results[i][0].transcript} `;
        }
      }
      if (transcript.trim()) {
        setDraftAnswers((prev) => ({
          ...prev,
          [questionId]: `${(prev[questionId] || '').trim()} ${transcript.trim()}`.trim(),
        }));
      }
    };

    recognition.onerror = () => setIsRecording(false);
    recognition.onend = () => setIsRecording(false);

    recognitionRef.current = recognition;
    recognition.start();
    setIsRecording(true);
  };

  const speakQuestionText = (text) => {
    if (!window.speechSynthesis || !text) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.02;
    window.speechSynthesis.speak(utter);
  };

  if (outletCtx.isMainMode === false) {
    return (
      <div className="pa-glass-hero rounded-[2.2rem] p-10 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-white/85 border border-white shadow-sm mx-auto flex items-center justify-center">
          <LockColorIcon className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-extrabold text-slate-950">
          Analyze Your Resume to Unlock Prep Agent
        </h2>
        <p className="text-xs text-slate-700 font-medium max-w-md mx-auto leading-relaxed">
          Upload and analyze your resume first so the AI Prep Agent can tailor mock interviews,
          voice drills, and skill verification exams to your profile.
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

  const questions = activeSession?.questions || [];
  const activeQuestion = questions[currentIdx] || null;
  const isCompleted = activeSession?.status === 'completed';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6 pb-24"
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
          PURE LIQUID GLASS HERO
          ================================================================ */}
      <section className="pa-glass-hero rounded-[2.2rem] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="pointer-events-none absolute -top-20 -right-14 w-64 h-64 rounded-full bg-gradient-to-br from-blue-400/25 via-sky-400/15 to-violet-500/25 blur-3xl" />

        <div className="relative z-10 space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 backdrop-blur-xl border border-white text-xs font-extrabold text-slate-900 shadow-2xs">
            <PrepAgentColorIcon className="w-4 h-4" />
            <span>AI Interview Simulator & Skill Exam Engine</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
            Prep Agent —{' '}
            <span className="bg-gradient-to-r from-blue-700 via-sky-600 to-violet-700 bg-clip-text text-transparent">
              Mock, Voice & Skill Exams
            </span>
          </h1>

          <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
            Practice unique, non-repeating interview questions tailored to your resume and target
            role. Get scored on technical keyword coverage, English clarity, and model answers—or
            pass a Skill Verification Exam (≥ 70%) to unlock verified skill badges.
          </p>
        </div>

        {activeSession && (
          <button
            type="button"
            onClick={() => {
              setActiveSession(null);
              setIsRecording(false);
            }}
            className="relative z-10 ws-pill-btn px-5 py-3 rounded-2xl text-xs font-extrabold text-slate-900 shrink-0 cursor-pointer"
          >
            ← New Session Setup
          </button>
        )}
      </section>

      {/* ================================================================
          ACTIVE SESSION RUNNER OR COMPLETED EVALUATION REPORT
          ================================================================ */}
      {activeSession ? (
        isCompleted ? (
          <section className="space-y-5">
            <div className="pa-glass-card rounded-[2rem] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span
                  className={`inline-block px-3 py-1 rounded-full border text-[11px] font-extrabold ${
                    activeSession.passed
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  {activeSession.passed ? '✓ Passed (≥ 70%)' : 'Completed — Review Feedback'}
                </span>
                <h2 className="text-xl font-extrabold text-slate-950">
                  {activeSession.skill_name || activeSession.target_role} —{' '}
                  <span>{formatSessionTypeLabel(activeSession.session_type)}</span>
                </h2>
                <p className="text-xs font-semibold text-slate-600">
                  {questions.length} Questions • Difficulty: {activeSession.difficulty}
                </p>
              </div>

              <div className="pa-inner-tile rounded-3xl px-6 py-4 text-center shrink-0">
                <div className="text-3xl font-extrabold bg-gradient-to-r from-blue-700 to-emerald-600 bg-clip-text text-transparent">
                  {Math.round(activeSession.score || 0)}%
                </div>
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                  Overall Score
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {questions.map((q) => (
                <div key={q.id} className="pa-glass-card rounded-[2rem] p-6 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-extrabold text-slate-950">
                      Q{q.display_order}. {q.question_text}
                    </h3>
                    <span className="px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-xs font-extrabold text-blue-800 shrink-0">
                      {Math.round(q.score || 0)}%
                    </span>
                  </div>

                  <div className="pa-inner-tile rounded-2xl p-3.5 space-y-1">
                    <div className="text-[10px] font-extrabold uppercase text-slate-500">
                      Your Response
                    </div>
                    <p className="text-xs text-slate-800 font-medium whitespace-pre-line">
                      {q.user_answer || 'No answer submitted.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="pa-inner-tile rounded-2xl p-3.5 space-y-1.5">
                      <div className="font-extrabold text-blue-800">AI Evaluation & Clarity</div>
                      <p className="text-slate-700 font-medium">{q.evaluation_feedback}</p>
                      {q.english_clarity_feedback && (
                        <p className="text-[11px] text-slate-600 italic">
                          Clarity: {q.english_clarity_feedback}
                        </p>
                      )}
                    </div>

                    <div className="pa-inner-tile rounded-2xl p-3.5 space-y-1.5">
                      <div className="font-extrabold text-emerald-800">Ideal Model Answer</div>
                      <p className="text-slate-700 font-medium whitespace-pre-line">
                        {q.model_answer}
                      </p>
                    </div>
                  </div>

                  {((q.matched_keywords || []).length > 0 ||
                    (q.missing_keywords || []).length > 0) && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(q.matched_keywords || []).map((kw, i) => (
                        <span
                          key={`m-${i}`}
                          className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold text-emerald-800"
                        >
                          ✓ {kw}
                        </span>
                      ))}
                      {(q.missing_keywords || []).map((kw, i) => (
                        <span
                          key={`x-${i}`}
                          className="px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[10px] font-extrabold text-rose-700"
                        >
                          Missing: {kw}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        ) : (
          <section className="pa-glass-card rounded-[2rem] p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/80">
              <div className="space-y-0.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700">
                  Question {currentIdx + 1} of {questions.length} •{' '}
                  {formatSessionTypeLabel(activeSession.session_type)}
                </span>
                <h2 className="text-base font-extrabold text-slate-950">
                  {activeSession.skill_name || activeSession.target_role}
                </h2>
              </div>

              <div className="flex items-center gap-1.5">
                {questions.map((q, idx) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`w-8 h-8 rounded-full text-xs font-extrabold transition cursor-pointer ${
                      idx === currentIdx
                        ? 'ws-btn-primary'
                        : (draftAnswers[q.id] || '').trim()
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-white/80 text-slate-700 border border-white'
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            </div>

            {activeQuestion && (
              <div className="space-y-4">
                <div className="pa-inner-tile rounded-2xl p-5 flex items-start justify-between gap-4">
                  <p className="text-sm sm:text-base font-extrabold text-slate-950 leading-relaxed">
                    {activeQuestion.question_text}
                  </p>
                  <button
                    type="button"
                    onClick={() => speakQuestionText(activeQuestion.question_text)}
                    title="Listen to question aloud"
                    className="ws-pill-btn px-3 py-1.5 rounded-xl text-xs font-extrabold text-blue-800 shrink-0 cursor-pointer"
                  >
                    🔊 Listen
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-extrabold text-slate-800">
                      Your Answer
                    </label>
                    <button
                      type="button"
                      onClick={() => toggleVoiceRecording(activeQuestion.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
                        isRecording
                          ? 'bg-rose-600 text-white animate-pulse'
                          : 'ws-pill-btn text-blue-800'
                      }`}
                    >
                      {isRecording ? '⏹ Stop Voice Mic' : '🎙 Speak Answer (Voice Input)'}
                    </button>
                  </div>

                  <textarea
                    rows={6}
                    value={draftAnswers[activeQuestion.id] || ''}
                    onChange={(e) =>
                      setDraftAnswers((prev) => ({
                        ...prev,
                        [activeQuestion.id]: e.target.value,
                      }))
                    }
                    placeholder="Type or speak a structured, clear response covering key technical concepts and real-world examples..."
                    className="pa-input resize-none leading-relaxed"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    disabled={currentIdx === 0}
                    onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                    className="ws-pill-btn px-4 py-2.5 rounded-2xl text-xs font-extrabold disabled:opacity-40 cursor-pointer"
                  >
                    ← Previous Question
                  </button>

                  <div className="flex items-center gap-2.5">
                    {currentIdx < questions.length - 1 ? (
                      <button
                        type="button"
                        disabled={savingAnswer}
                        onClick={handleNextQuestion}
                        className="ws-btn-primary px-5 py-2.5 rounded-2xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        {savingAnswer ? 'Saving...' : 'Save & Next Question →'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={finishingSession}
                        onClick={handleFinishAndEvaluate}
                        className="px-6 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-50"
                      >
                        {finishingSession
                          ? 'Grading All Answers with AI...'
                          : '✓ Finish & Evaluate Session'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        )
      ) : (
        /* ================================================================
           SESSION LAUNCHER + RECENT SESSIONS HISTORY
           ================================================================ */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleStartSession}
            className="lg:col-span-7 pa-glass-card rounded-[2rem] p-6 sm:p-7 space-y-5"
          >
            <div className="flex items-center gap-2 pb-2.5 border-b border-white/80">
              <SparklesColorIcon className="w-5 h-5" />
              <h2 className="text-base font-extrabold text-slate-950">
                Configure Preparation Session
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SESSION_MODES.map((m) => {
                const active = sessionType === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSessionType(m.id)}
                    className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                      active
                        ? 'bg-white/95 border-blue-500 ring-2 ring-blue-500/20 shadow-xs'
                        : 'pa-inner-tile hover:bg-white/85'
                    }`}
                  >
                    <div className="text-xs font-extrabold text-slate-950">{m.label}</div>
                    <div className="text-[11px] font-medium text-slate-600 mt-0.5">{m.desc}</div>
                  </button>
                );
              })}
            </div>

            {sessionType === 'skill_exam' ? (
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  Select Skill to Verify (Pass ≥ 70% to Unlock Badge) *
                </label>
                <select
                  value={selectedSkillId}
                  onChange={(e) => setSelectedSkillId(e.target.value)}
                  className="pa-input"
                >
                  {availableSkills.length === 0 && (
                    <option value="">No skills found — add skills on Profile or Skill Gap</option>
                  )}
                  {availableSkills.map((sk) => (
                    <option key={sk.skill_id} value={sk.skill_id}>
                      {sk.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  Target Role / Topic
                </label>
                <input
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder="e.g., Full-Stack Developer / React & FastAPI Engineer"
                  className="pa-input"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  Difficulty
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="pa-input capitalize"
                >
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d.charAt(0).toUpperCase() + d.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  Focus Track
                </label>
                <select
                  value={interviewType}
                  onChange={(e) => setInterviewType(e.target.value)}
                  className="pa-input"
                >
                  {INTERVIEW_TYPES.map((it) => (
                    <option key={it} value={it}>
                      {it}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  Questions
                </label>
                <select
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="pa-input"
                >
                  {QUESTION_COUNTS.map((cnt) => (
                    <option key={cnt} value={cnt}>
                      {cnt} Questions
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={startingSession}
              className="ws-btn-primary w-full py-3 rounded-2xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {startingSession
                ? 'Generating Unique AI Questions...'
                : '✨ Start Preparation Session →'}
            </button>
          </form>

          <section className="lg:col-span-5 pa-glass-card rounded-[2rem] p-6 space-y-4">
            <h2 className="text-base font-extrabold text-slate-950 border-b border-white/80 pb-2.5">
              Recent Sessions ({pastSessions.length})
            </h2>

            {loadingInit ? (
              <div className="text-xs font-bold text-slate-500 py-6">Loading history...</div>
            ) : pastSessions.length === 0 ? (
              <div className="pa-inner-tile rounded-2xl p-6 text-center space-y-1.5">
                <div className="text-xs font-extrabold text-slate-900">No sessions yet</div>
                <p className="text-[11px] text-slate-600">
                  Launch a Mock Interview, Voice Drill, or Skill Exam on the left.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[430px] overflow-y-auto pr-1">
                {pastSessions.map((s) => (
                  <div
                    key={s.session_id}
                    onClick={() => handleOpenExistingSession(s.session_id)}
                    className="pa-inner-tile rounded-2xl p-3.5 flex items-center justify-between gap-2.5 hover:bg-white/85 cursor-pointer transition"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-950 truncate">
                        {s.target_role || 'Session'}
                      </div>
                      <div className="text-[10.5px] font-bold text-slate-600">
                        {formatSessionTypeLabel(s.session_type)} • {s.difficulty} •{' '}
                        {s.requested_question_count} Qs
                      </div>
                    </div>

                    {s.status === 'completed' ? (
                      <span
                        className={`px-2.5 py-1 rounded-full border text-[11px] font-extrabold shrink-0 ${
                          s.passed
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-blue-50 border-blue-200 text-blue-800'
                        }`}
                      >
                        {Math.round(s.score || 0)}%
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-extrabold text-amber-800 shrink-0">
                        Resume →
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </motion.div>
  );
}