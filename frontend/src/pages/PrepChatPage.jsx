import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import '../styles/PrepChatPage.css';
import api, { getAuthenticatedMediaUrl, extractErrorMessage } from '../api/client';
import { PREP_CHAT_FRESH_KEY, useAuth } from '../context/AuthContext';
import {
  LockColorIcon,
  PrepChatColorIcon,
  ResumeColorIcon,
  SparklesColorIcon,
} from '../components/ColoredIcons';

const STARTER_PROMPTS = [
  'Give me 5 technical interview questions based on my profile skills & projects',
  'Summarize my uploaded document into concise bullet points',
  'Draft a 60-second self-introduction for my target role',
  'Quiz me on core computer science & full-stack concepts',
];

function FormattedChatBubbleText({ text }) {
  const cleanedLines = String(text || '')
    .split('\n')
    .filter((line) => !/^\s*[-*_]{3,}\s*$/.test(line))
    .map((line) => line.replace(/^\s*#{1,6}\s+/, ''));

  const sanitized = cleanedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const tokens = sanitized.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);

  return (
    <>
      {tokens.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          return (
            <strong key={idx} className="font-extrabold text-slate-950">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
          return (
            <em key={idx} className="italic font-semibold text-slate-900">
              {part.slice(1, -1)}
            </em>
          );
        }
        return <React.Fragment key={idx}>{part.replace(/\*/g, '')}</React.Fragment>;
      })}
    </>
  );
}

export default function PrepChatPage() {
  const { user } = useAuth();
  const outletCtx = useOutletContext() || {};
  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const filesDropdownRef = useRef(null);

  const firstName = (user?.full_name || 'there').split(' ')[0];

  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [activeTitle, setActiveTitle] = useState('New Study Chat');

  const [sessionDocuments, setSessionDocuments] = useState([]);
  const [stagedAttachments, setStagedAttachments] = useState([]);
  const [messageAttachmentsMap, setMessageAttachmentsMap] = useState({});
  const [filesDropdownOpen, setFilesDropdownOpen] = useState(false);

  const [messages, setMessages] = useState([]);

  // Hamburger-controlled sidebar state:
  // - Desktop (>= 1024px): inline collapsible rail
  // - Mobile/Tablet (< 1024px): slide-over overlay drawer (closed by default)
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [editingHeaderTitle, setEditingHeaderTitle] = useState(false);

  const [deleteTargetSession, setDeleteTargetSession] = useState(null);
  const [deletingSession, setDeletingSession] = useState(false);

  const [loadingDetail, setLoadingDetail] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState('');
  const [banner, setBanner] = useState({ type: '', text: '' });

  const handleToggleSidebar = () => {
    if (window.innerWidth < 1024) {
      setMobileDrawerOpen((prev) => !prev);
    } else {
      setDesktopSidebarOpen((prev) => !prev);
    }
  };

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Close Files dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (filesDropdownRef.current && !filesDropdownRef.current.contains(e.target)) {
        setFilesDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const loadSessions = useCallback(async () => {
    try {
      const { data } = await api.get('/api/prep-chat/sessions');
      const list = Array.isArray(data?.sessions) ? data.sessions : [];
      setSessions(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  const resetToFreshCanvas = useCallback(() => {
    setActiveSessionId(null);
    setActiveTitle('New Study Chat');
    setSessionDocuments([]);
    setStagedAttachments([]);
    setMessages([]);
    setEditingHeaderTitle(false);
    setFilesDropdownOpen(false);
    setBanner({ type: '', text: '' });
  }, []);

  const openSessionDetail = useCallback(async (sessionId) => {
    if (!sessionId) return;
    setLoadingDetail(true);
    setEditingHeaderTitle(false);
    setStagedAttachments([]);
    setFilesDropdownOpen(false);
    setMobileDrawerOpen(false);
    try {
      const { data } = await api.get(`/api/prep-chat/sessions/${sessionId}`);
      setActiveSessionId(data.id);
      setActiveTitle(data.title || 'Study Chat');
      const docs = Array.isArray(data.documents) ? data.documents : [];
      const msgs = Array.isArray(data.messages) ? data.messages : [];
      setSessionDocuments(docs);
      setMessages(msgs);

      const firstUserMsg = msgs.find((m) => m.sender === 'user');
      if (firstUserMsg && docs.length > 0) {
        setMessageAttachmentsMap((prev) => ({
          ...prev,
          [firstUserMsg.id]: docs,
        }));
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to load chat session.'),
      });
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (outletCtx.isMainMode === false || !user?.id) return;
    sessionStorage.removeItem(PREP_CHAT_FRESH_KEY);
    resetToFreshCanvas();
    loadSessions();
  }, [user?.id, outletCtx.isMainMode, resetToFreshCanvas, loadSessions]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleCreateNewChat = () => {
    setMobileDrawerOpen(false);
    const hasCurrentContent =
      Boolean(activeSessionId) ||
      messages.length > 0 ||
      stagedAttachments.length > 0 ||
      sessionDocuments.length > 0;

    if (!hasCurrentContent) {
      setInput('');
      setBanner({ type: '', text: '' });
      return;
    }

    resetToFreshCanvas();
  };

  const commitRenameSession = async (sessionId, newTitleRaw) => {
    const clean = String(newTitleRaw || '').trim();
    setRenamingId(null);
    setEditingHeaderTitle(false);
    if (!clean || !sessionId) return;

    setSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, title: clean } : s))
    );
    if (activeSessionId === sessionId) {
      setActiveTitle(clean);
    }

    try {
      await api.patch(`/api/prep-chat/sessions/${sessionId}`, { title: clean });
      await loadSessions();
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to rename chat.'),
      });
    }
  };

  const confirmAndDeleteSession = async () => {
    if (!deleteTargetSession?.id || deletingSession) return;
    const targetId = deleteTargetSession.id;
    setDeletingSession(true);
    try {
      await api.delete(`/api/prep-chat/sessions/${targetId}`);
      const updated = sessions.filter((s) => s.id !== targetId);
      setSessions(updated);
      setDeleteTargetSession(null);
      if (activeSessionId === targetId) {
        resetToFreshCanvas();
      }
      setBanner({
        type: 'success',
        text: `Deleted '${deleteTargetSession.title}' permanently.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to delete chat session.'),
      });
    } finally {
      setDeletingSession(false);
    }
  };

  const handleStageFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0 || uploadingDoc) return;

    setUploadingDoc(true);
    setBanner({ type: '', text: '' });

    try {
      let targetId = activeSessionId;
      if (!targetId) {
        const created = await api.post('/api/prep-chat/sessions', {
          title: files[0].name.slice(0, 60),
        });
        targetId = created.data.id;
        setActiveSessionId(targetId);
        setActiveTitle(created.data.title);
      }

      const newlyUploaded = [];
      for (const file of files) {
        const fd = new FormData();
        fd.append('file', file);
        const { data } = await api.post(
          `/api/prep-chat/sessions/${targetId}/documents`,
          fd,
          { headers: { 'Content-Type': 'multipart/form-data' } }
        );
        if (data?.document) {
          newlyUploaded.push(data.document);
        }
      }

      if (newlyUploaded.length > 0) {
        setSessionDocuments((prev) => [...prev, ...newlyUploaded]);
        setStagedAttachments((prev) => [...prev, ...newlyUploaded]);
      }
      await loadSessions();
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to attach file.'),
      });
    } finally {
      setUploadingDoc(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveStagedAttachment = (docId) => {
    setStagedAttachments((prev) => prev.filter((d) => d.id !== docId));
  };

  const handleSendMessage = async (e, overrideText = null) => {
    if (e) e.preventDefault();
    const rawPrompt = overrideText !== null ? overrideText : input;
    const attachmentsForThisTurn = [...stagedAttachments];
    const q =
      rawPrompt.trim() ||
      (attachmentsForThisTurn.length > 0
        ? `Please analyze the attached ${attachmentsForThisTurn.length === 1 ? 'file' : 'files'}.`
        : '');

    if (!q || sending) return;

    const tempId = `temp-${Date.now()}`;
    const tempMsg = {
      id: tempId,
      sender: 'user',
      message_text: q,
    };

    setStagedAttachments([]);
    if (attachmentsForThisTurn.length > 0) {
      setMessageAttachmentsMap((prev) => ({
        ...prev,
        [tempId]: attachmentsForThisTurn,
      }));
    }

    setMessages((prev) => [...prev, tempMsg]);
    if (overrideText === null) setInput('');
    setSending(true);

    try {
      let targetId = activeSessionId;
      if (!targetId) {
        const created = await api.post('/api/prep-chat/sessions', {
          title: q.slice(0, 60),
        });
        targetId = created.data.id;
        setActiveSessionId(targetId);
        setActiveTitle(created.data.title);
      }

      const { data } = await api.post(`/api/prep-chat/sessions/${targetId}/messages`, {
        message: q,
      });

      if (data?.session_title) {
        setActiveTitle(data.session_title);
      }

      if (attachmentsForThisTurn.length > 0 && data?.user_message?.id) {
        setMessageAttachmentsMap((prev) => ({
          ...prev,
          [data.user_message.id]: attachmentsForThisTurn,
        }));
      }

      setMessages((prev) => {
        const filtered = prev.filter((m) => m.id !== tempId);
        return [...filtered, data.user_message, data.assistant_message];
      });
      await loadSessions();
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to send message.'),
      });
    } finally {
      setSending(false);
    }
  };

  const handleComposerKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage(null);
    }
  };

  if (outletCtx.isMainMode === false) {
    return (
      <div className="pc-workspace-shell rounded-[2rem] p-8 sm:p-10 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-white/85 border border-white shadow-sm mx-auto flex items-center justify-center">
          <LockColorIcon className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-extrabold text-slate-950">
          Analyze Your Resume to Unlock Prep Chat
        </h2>
        <p className="text-xs text-slate-700 font-medium max-w-md mx-auto leading-relaxed">
          Upload and analyze your resume first to unlock Gemini-style study chats grounded on your
          Career Profile and uploaded study documents or images.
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

  const renderSidebarBody = () => (
    <>
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/80 shrink-0">
        <button
          type="button"
          onClick={handleCreateNewChat}
          className="ws-btn-primary flex-1 py-2.5 px-3.5 rounded-2xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <span>+ New Chat</span>
        </button>

        <button
          type="button"
          onClick={handleToggleSidebar}
          title="Close Sidebar"
          aria-label="Close Sidebar"
          className="ws-pill-btn w-9 h-9 rounded-2xl flex items-center justify-center text-xs font-extrabold text-slate-800 cursor-pointer shrink-0"
        >
          ✕
        </button>
      </div>

      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 px-1 shrink-0">
        Saved Chats ({sessions.length})
      </div>

      <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5 overscroll-contain">
        {sessions.length === 0 ? (
          <div className="pc-inner-tile rounded-2xl p-4 text-center text-[11px] font-semibold text-slate-600">
            No saved chats yet. Send a message or attach study notes to save a conversation.
          </div>
        ) : (
          sessions.map((s) => {
            const isSelected = s.id === activeSessionId;
            const isEditingThis = renamingId === s.id;

            return (
              <div
                key={s.id}
                onClick={() => !isEditingThis && openSessionDetail(s.id)}
                className={`group px-3 py-2.5 rounded-2xl border flex items-center justify-between gap-2 transition cursor-pointer ${
                  isSelected
                    ? 'bg-white/95 border-blue-400 ring-2 ring-blue-500/20 shadow-2xs'
                    : 'pc-inner-tile hover:bg-white/90'
                }`}
              >
                {isEditingThis ? (
                  <input
                    type="text"
                    autoFocus
                    value={renameValue}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onBlur={() => commitRenameSession(s.id, renameValue)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRenameSession(s.id, renameValue);
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                    className="flex-1 min-w-0 bg-white border border-blue-500 rounded-xl px-2 py-1 text-xs font-extrabold text-slate-950 focus:outline-none"
                  />
                ) : (
                  <>
                    <span className="text-xs font-extrabold text-slate-900 truncate flex-1 min-w-0">
                      {s.title}
                    </span>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Rename Chat"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRenamingId(s.id);
                          setRenameValue(s.title);
                        }}
                        className="w-7 h-7 rounded-lg bg-white/90 hover:bg-blue-100 text-slate-700 hover:text-blue-700 text-xs flex items-center justify-center cursor-pointer"
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        title="Delete Chat"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTargetSession(s);
                        }}
                        className="w-7 h-7 rounded-lg bg-white/90 hover:bg-rose-100 text-slate-700 hover:text-rose-700 text-xs flex items-center justify-center cursor-pointer"
                      >
                        🗑
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </>
  );

  return (
    <div className="space-y-3">
      <AnimatePresence>
        {banner.text && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`px-4 py-2.5 rounded-2xl border text-xs font-extrabold flex items-center justify-between gap-3 backdrop-blur-2xl ${
              banner.type === 'success'
                ? 'bg-emerald-50/85 border-emerald-200 text-emerald-800'
                : 'bg-rose-50/85 border-rose-200 text-rose-800'
            }`}
          >
            <span className="min-w-0 flex-1">{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner({ type: '', text: '' })}
              className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================================================
          GEMINI / CHATGPT SPLIT WORKSPACE
          ================================================================ */}
      <div className="pc-shell-frame">
        {/* DESKTOP INLINE SIDEBAR (Toggled by Hamburger Button) */}
        <AnimatePresence initial={false}>
          {desktopSidebarOpen && (
            <motion.aside
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 272 }}
              exit={{ opacity: 0, width: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="hidden lg:flex w-[272px] shrink-0 pc-sidebar-glass rounded-[2rem] p-3.5 flex-col gap-3 overflow-hidden"
            >
              {renderSidebarBody()}
            </motion.aside>
          )}
        </AnimatePresence>

        {/* MOBILE / TABLET SLIDE-OVER OVERLAY DRAWER (Hidden by default; toggled via Hamburger) */}
        <AnimatePresence>
          {mobileDrawerOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileDrawerOpen(false)}
                className="fixed inset-0 bg-slate-900/25 backdrop-blur-xs z-40 lg:hidden"
              />
              <motion.aside
                initial={{ x: '-105%' }}
                animate={{ x: 0 }}
                exit={{ x: '-105%' }}
                transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                className="fixed top-3 bottom-3 left-3 w-[min(80vw,284px)] z-50 lg:hidden pc-sidebar-glass rounded-[2rem] p-3.5 flex flex-col gap-3 overflow-hidden"
              >
                {renderSidebarBody()}
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* RIGHT MAIN GEMINI / CHATGPT CONVERSATION CANVAS */}
        <section className="pc-workspace-shell rounded-[1.75rem] sm:rounded-[2rem] flex flex-col justify-between overflow-hidden">
          {/* Top Gemini-Style Header (New Chat & Delete live exclusively in Sidebar) */}
          <div className="px-3.5 sm:px-5 py-3 border-b border-white/80 flex items-center justify-between gap-2 shrink-0 relative z-20">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={handleToggleSidebar}
                title="Toggle Chat History Sidebar"
                aria-label="Toggle Chat History Sidebar"
                className="ws-pill-btn w-9 h-9 rounded-full flex items-center justify-center text-xs font-extrabold text-slate-900 cursor-pointer shrink-0"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none">
                  <rect x="4" y="6" width="16" height="2.3" rx="1.15" fill="#1D4ED8" />
                  <rect x="4" y="10.85" width="12" height="2.3" rx="1.15" fill="#0EA5E9" />
                  <rect x="4" y="15.7" width="16" height="2.3" rx="1.15" fill="#7C3AED" />
                </svg>
              </button>

              <PrepChatColorIcon className="w-5 h-5 shrink-0 hidden sm:block" />

              {editingHeaderTitle && activeSessionId ? (
                <input
                  type="text"
                  autoFocus
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onBlur={() => commitRenameSession(activeSessionId, renameValue)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRenameSession(activeSessionId, renameValue);
                    if (e.key === 'Escape') setEditingHeaderTitle(false);
                  }}
                  className="bg-white/95 border border-blue-500 rounded-xl px-2.5 py-1 text-xs sm:text-sm font-extrabold text-slate-950 focus:outline-none w-full max-w-[200px]"
                />
              ) : (
                <div className="flex items-center gap-1 min-w-0">
                  <h1 className="text-xs sm:text-base font-extrabold text-slate-950 truncate">
                    {activeTitle}
                  </h1>
                  {activeSessionId && (
                    <button
                      type="button"
                      title="Rename Chat Title"
                      onClick={() => {
                        setRenameValue(activeTitle);
                        setEditingHeaderTitle(true);
                      }}
                      className="text-xs font-bold text-slate-500 hover:text-blue-700 cursor-pointer shrink-0 p-1"
                    >
                      ✎
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Right Header Context Indicator / Floating Files Dropdown */}
            <div className="flex items-center gap-1.5 shrink-0">
              {sessionDocuments.length > 0 ? (
                <div className="relative" ref={filesDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setFilesDropdownOpen((o) => !o)}
                    aria-expanded={filesDropdownOpen}
                    className={`px-3 py-1.5 rounded-full border text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                      filesDropdownOpen
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-blue-50/95 hover:bg-blue-100 border-blue-200 text-blue-800'
                    }`}
                  >
                    <span>📎 Files ({sessionDocuments.length})</span>
                    <svg
                      viewBox="0 0 20 20"
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        filesDropdownOpen ? 'rotate-180' : ''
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
                    {filesDropdownOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.96 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                        className="ws-dropdown-panel absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-[1.5rem] p-3 z-50 space-y-2"
                      >
                        <div className="flex items-center justify-between px-1.5 pb-1.5 border-b border-white/80">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                            Session Context Files ({sessionDocuments.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => setFilesDropdownOpen(false)}
                            className="text-[11px] font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>

                        <div className="max-h-60 overflow-y-auto space-y-1.5 pr-0.5">
                          {sessionDocuments.map((doc) => {
                            const fileUrl = getAuthenticatedMediaUrl(doc.view_url);
                            return (
                              <a
                                key={doc.id}
                                href={fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => setFilesDropdownOpen(false)}
                                className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-white/80 hover:bg-white border border-white text-xs font-extrabold text-blue-900 transition shadow-2xs"
                              >
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  {doc.is_image ? (
                                    <img
                                      src={fileUrl}
                                      alt={doc.file_name}
                                      className="w-7 h-7 rounded-lg object-cover border border-slate-200 shrink-0"
                                    />
                                  ) : (
                                    <span className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-xs shrink-0">
                                      📄
                                    </span>
                                  )}
                                  <span className="truncate">{doc.file_name}</span>
                                </div>
                                <span className="text-[11px] text-blue-600 shrink-0">Open ↗</span>
                              </a>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <span className="px-2.5 sm:px-3 py-1.5 rounded-full bg-emerald-50/90 border border-emerald-200 text-[10.5px] sm:text-[11px] font-extrabold text-emerald-800 whitespace-nowrap">
                  ✓ Profile Active
                </span>
              )}
            </div>
          </div>

          {/* Centered Gemini / ChatGPT Scrollable Thread */}
          <div className="flex-1 overflow-y-auto px-3.5 sm:px-8 py-4 sm:py-6 overscroll-contain">
            <div className="max-w-3xl mx-auto space-y-5">
              {loadingDetail ? (
                <div className="text-center text-xs font-bold text-slate-600 py-16">
                  Loading conversation...
                </div>
              ) : messages.length === 0 ? (
                <div className="py-3 sm:py-8 space-y-5">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/85 border border-white text-[11px] font-extrabold text-blue-800 shadow-2xs">
                      <SparklesColorIcon className="w-3.5 h-3.5" />
                      <span>InternMatch AI Study & Interview Studio</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                      <span className="bg-gradient-to-r from-blue-700 via-sky-600 to-violet-700 bg-clip-text text-transparent">
                        Hello, {firstName}
                      </span>
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
                      Ask anything about your <strong>Career Profile</strong>, skills, or projects—or attach PDFs, DOCX notes, or images inside the chat box below.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                    {STARTER_PROMPTS.map((promptText, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSendMessage(null, promptText)}
                        className="pc-inner-tile p-3.5 sm:p-4 rounded-2xl text-left text-xs font-bold text-slate-800 hover:bg-white/95 hover:text-blue-800 transition cursor-pointer leading-relaxed"
                      >
                        {promptText} →
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => {
                  const isUser = m.sender === 'user';
                  const turnAttachments = messageAttachmentsMap[m.id] || [];

                  return (
                    <div
                      key={m.id}
                      className={`flex ${isUser ? 'justify-end' : 'justify-start gap-2.5 sm:gap-3'}`}
                    >
                      {!isUser && (
                        <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/95 border border-white shadow-2xs flex items-center justify-center shrink-0 mt-1">
                          <SparklesColorIcon className="w-4 h-4" />
                        </div>
                      )}

                      <div
                        className={`max-w-[88%] sm:max-w-[84%] space-y-2 ${
                          isUser ? 'items-end flex flex-col' : ''
                        }`}
                      >
                        {isUser && turnAttachments.length > 0 && (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {turnAttachments.map((att) => {
                              const fileUrl = getAuthenticatedMediaUrl(att.view_url);
                              return (
                                <a
                                  key={att.id}
                                  href={fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-white/95 hover:bg-white border border-white shadow-2xs text-[11px] font-extrabold text-blue-900 transition"
                                >
                                  {att.is_image ? (
                                    <img
                                      src={fileUrl}
                                      alt={att.file_name}
                                      className="w-6 h-6 rounded-lg object-cover border border-slate-200"
                                    />
                                  ) : (
                                    <span>📄</span>
                                  )}
                                  <span className="max-w-[150px] sm:max-w-[190px] truncate">
                                    {att.file_name}
                                  </span>
                                  <span>↗</span>
                                </a>
                              );
                            })}
                          </div>
                        )}

                        <div
                          className={`p-3.5 sm:p-5 rounded-[1.5rem] sm:rounded-[1.65rem] text-xs sm:text-[13.5px] leading-relaxed whitespace-pre-line ${
                            isUser
                              ? 'pc-user-bubble text-white font-semibold'
                              : 'pc-ai-bubble text-slate-900 font-medium'
                          }`}
                        >
                          {isUser ? (
                            m.message_text
                          ) : (
                            <FormattedChatBubbleText text={m.message_text} />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {sending && (
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-white/95 border border-white flex items-center justify-center shrink-0">
                    <SparklesColorIcon className="w-4 h-4 animate-spin" />
                  </div>
                  <div className="pc-ai-bubble px-4 py-2 rounded-full text-xs font-bold text-blue-800">
                    Thinking...
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* ==============================================================
              GEMINI / CHATGPT UNIFIED PROMPT COMPOSER PILL
              ============================================================== */}
          <div className="px-3 sm:px-6 pb-3 sm:pb-4 pt-2 shrink-0 pr-16 sm:pr-20">
            <form
              onSubmit={(e) => handleSendMessage(e)}
              className="max-w-3xl mx-auto pc-composer-pill rounded-[1.65rem] sm:rounded-[1.85rem] p-2.5 sm:p-3 space-y-2"
            >
              {stagedAttachments.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-slate-200/70">
                  {stagedAttachments.map((doc) => {
                    const fileUrl = getAuthenticatedMediaUrl(doc.view_url);
                    return (
                      <div
                        key={doc.id}
                        className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-xl bg-blue-50/95 border border-blue-200 text-[11px] font-extrabold text-blue-900"
                      >
                        {doc.is_image ? (
                          <img
                            src={fileUrl}
                            alt={doc.file_name}
                            className="w-5 h-5 rounded object-cover border border-white"
                          />
                        ) : (
                          <span>📄</span>
                        )}
                        <span className="max-w-[140px] sm:max-w-[180px] truncate">
                          {doc.file_name}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveStagedAttachment(doc.id)}
                          title="Remove from message"
                          className="w-5 h-5 rounded-full hover:bg-blue-200/70 text-blue-800 flex items-center justify-center cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                placeholder={
                  stagedAttachments.length > 0
                    ? 'Ask a question about your attached file(s) and press Send...'
                    : sessionDocuments.length > 0
                    ? 'Ask a follow-up question about your session files or attach more with +...'
                    : 'Ask Prep Chat anything (uses your Profile data automatically, or attach files with +)...'
                }
                className="w-full bg-transparent px-2 py-1 text-xs sm:text-sm font-semibold text-slate-950 placeholder:text-slate-500 focus:outline-none resize-none"
              />

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => handleStageFiles(e.target.files)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingDoc}
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach PDF, DOCX, TXT, or Images"
                    className="px-3 sm:px-3.5 py-1.5 rounded-full bg-slate-100/95 hover:bg-blue-50 border border-slate-200/90 hover:border-blue-300 text-xs font-extrabold text-slate-800 hover:text-blue-800 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    <span className="text-sm leading-none">+</span>
                    <span className="truncate">
                      {uploadingDoc ? 'Attaching...' : 'Docs & Images'}
                    </span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={sending || (!input.trim() && stagedAttachments.length === 0)}
                  className="ws-btn-primary px-4 sm:px-5 py-2 rounded-full text-xs font-extrabold cursor-pointer disabled:opacity-45 shrink-0"
                >
                  {sending ? 'Thinking...' : 'Send ↑'}
                </button>
              </div>
            </form>
          </div>
        </section>
      </div>

      {/* ================================================================
          WARNING CONFIRMATION MODAL WHEN USER CLICKS DELETE CHAT
          ================================================================ */}
      <AnimatePresence>
        {deleteTargetSession && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.93, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.93, y: 12 }}
              className="pc-modal-glass w-full max-w-md rounded-[2.2rem] p-6 sm:p-7 text-center space-y-4"
            >
              <div className="w-14 h-14 rounded-2xl bg-rose-100 border border-rose-200 text-rose-700 text-2xl font-extrabold mx-auto flex items-center justify-center">
                ⚠
              </div>

              <h3 className="text-lg font-extrabold text-slate-950">
                Delete This Study Chat?
              </h3>

              <p className="text-xs text-slate-700 font-medium leading-relaxed">
                Warning: Deleting <strong>“{deleteTargetSession.title}”</strong> will permanently
                erase all messages and any documents or images attached inside this chat. This
                action cannot be undone.
              </p>

              <div className="flex items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={deletingSession}
                  onClick={() => setDeleteTargetSession(null)}
                  className="ws-pill-btn px-5 py-2.5 rounded-2xl text-xs font-extrabold text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingSession}
                  onClick={confirmAndDeleteSession}
                  className="px-5 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {deletingSession ? 'Deleting...' : 'Yes, Delete Permanently'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}