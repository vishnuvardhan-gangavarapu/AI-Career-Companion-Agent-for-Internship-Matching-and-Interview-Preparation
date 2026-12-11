import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import api, { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';

function AiBotColorIcon({ className = 'w-6 h-6' }) {
  return (
    <svg viewBox="0 0 28 28" className={className} fill="none">
      <defs>
        <linearGradient id="ai-bot-grad" x1="3" y1="3" x2="25" y2="25" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2563EB" />
          <stop offset="0.5" stopColor="#0EA5E9" />
          <stop offset="1" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      <rect x="4" y="6" width="20" height="16" rx="6" fill="url(#ai-bot-grad)" />
      <path d="M14 2.5v3.5" stroke="#2563EB" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="14" cy="2.2" r="1.8" fill="#38BDF8" />
      <circle cx="10.5" cy="13.5" r="1.8" fill="#FFFFFF" />
      <circle cx="17.5" cy="13.5" r="1.8" fill="#FFFFFF" />
      <path d="M10.5 17.5c1 .9 2.2 1.3 3.5 1.3s2.5-.4 3.5-1.3" stroke="#BAE6FD" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function HistoryColorIcon({ className = 'w-3.5 h-3.5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path
        d="M3 12a9 9 0 1 0 3-6.7L3 8"
        stroke="#2563EB"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M3 3v5h5" stroke="#7C3AED" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 7.5V12l3 1.8" stroke="#0EA5E9" strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  );
}

function FormattedMessage({ text }) {
  const tokens = String(text || '').split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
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

export default function FloatingAiAssistant({ open, setOpen }) {
  const { user } = useAuth();
  const firstName = (user?.full_name || 'there').split(' ')[0];
  const isDeactivated =
    user?.account_status === 'deactivated' || user?.workspace_mode === 'deactivated';

  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [activeTitle, setActiveTitle] = useState('New Conversation');
  const [messages, setMessages] = useState([]);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [renamingId, setRenamingId] = useState(null);
  const [renameText, setRenameText] = useState('');

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [typingMsgId, setTypingMsgId] = useState(null);
  const [typedChars, setTypedChars] = useState(0);
  const messagesEndRef = useRef(null);

  const welcomeMessage = {
    id: 'welcome',
    sender: 'assistant',
    message_text: isDeactivated
      ? `Hi ${firstName}! 👋 Your account is currently **deactivated**, so workspace modules are locked. To restore full access, go to **Settings**, enter your password, and click **Reactivate Account**. Ask me anything if you need help! ✨`
      : `Hi ${firstName}! 👋 Welcome to **InternMatch AI**. Ask me anything about your **notifications**, **next steps**, **resumes**, **ATS score**, **matched jobs**, **skill exams**, or **interview prep**! ✨`,
  };

  // Load all non-empty user conversations from database
  const fetchConversations = async () => {
    try {
      const { data } = await api.get('/api/assistant/conversations');
      const list = Array.isArray(data?.conversations) ? data.conversations : [];
      setConversations(list);
    } catch {}
  };

  // Fetch full ordered messages for a specific conversation from database
  const openConversation = async (convId, fallbackTitle = 'Conversation') => {
    setTypingMsgId(null);
    setActiveConvId(convId);
    setActiveTitle(fallbackTitle);
    setHistoryOpen(false);
    setLoadingMessages(true);
    try {
      const { data } = await api.get(`/api/assistant/conversations/${convId}`);
      setActiveTitle(data?.title || fallbackTitle);
      setMessages(Array.isArray(data?.messages) ? data.messages : []);
    } catch {
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  };

  // Start a clean, unsaved session on every login (no empty chats created unless user sends a message)
  useEffect(() => {
    if (user?.id) {
      setTypingMsgId(null);
      setActiveConvId(null);
      setActiveTitle('New Conversation');
      setMessages([]);
      setHistoryOpen(false);
      fetchConversations();
    }
  }, [user?.id]);

  // Smooth typewriter reveal on newest assistant message
  useEffect(() => {
    if (typingMsgId == null) return;
    const target = messages.find((m) => m.id === typingMsgId);
    if (!target) {
      setTypingMsgId(null);
      return;
    }
    const total = String(target.message_text || '').length;
    if (typedChars >= total) {
      setTypingMsgId(null);
      return;
    }
    const timer = setTimeout(() => {
      setTypedChars((c) => Math.min(total, c + 14));
    }, 10);
    return () => clearTimeout(timer);
  }, [typingMsgId, typedChars, messages]);

  useEffect(() => {
    if (open && !historyOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, typedChars, sending, open, historyOpen]);

  const handleStartNewChat = () => {
    setTypingMsgId(null);
    setActiveConvId(null);
    setActiveTitle('New Conversation');
    setMessages([]);
    setHistoryOpen(false);
  };

  const handleDeleteChat = async (convId, e) => {
    e.stopPropagation();
    try {
      await api.delete(`/api/assistant/conversations/${convId}`);
      const remaining = conversations.filter((c) => c.id !== convId);
      setConversations(remaining);
      if (activeConvId === convId) {
        handleStartNewChat();
      }
    } catch {}
  };

  const startRename = (conv, e) => {
    e.stopPropagation();
    setRenamingId(conv.id);
    setRenameText(conv.title);
  };

  const commitRename = async (convId) => {
    const clean = renameText.trim();
    if (clean) {
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, title: clean } : c))
      );
      if (activeConvId === convId) setActiveTitle(clean);
      try {
        await api.patch(`/api/assistant/conversations/${convId}`, { title: clean });
      } catch {}
    }
    setRenamingId(null);
  };

  // Send message -> Creates DB conversation only when user actually sends a message
  const handleSend = async (e) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || sending) return;

    const optimisticUserMsg = {
      id: `temp-${Date.now()}`,
      sender: 'user',
      message_text: q,
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    setInput('');
    setSending(true);

    try {
      let targetConvId = activeConvId;

      if (!targetConvId) {
        const createRes = await api.post('/api/assistant/conversations', {
          title: q.slice(0, 60),
        });
        targetConvId = createRes.data.id;
        setActiveConvId(targetConvId);
        setActiveTitle(createRes.data.title || q.slice(0, 60));
      }

      const { data } = await api.post(
        `/api/assistant/conversations/${targetConvId}/messages`,
        { message: q }
      );

      if (data?.conversation_title) {
        setActiveTitle(data.conversation_title);
      }

      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== optimisticUserMsg.id);
        return [...withoutTemp, data.user_message, data.assistant_message];
      });

      setTypedChars(0);
      setTypingMsgId(data.assistant_message?.id ?? null);
      fetchConversations();
    } catch (err) {
      const errText = extractErrorMessage(
        err,
        '⚠️ Unable to reach the AI Assistant right now. Please check your connection and try again.'
      );
      setMessages((prev) => [
        ...prev,
        { id: `err-${Date.now()}`, sender: 'assistant', message_text: errText },
      ]);
    } finally {
      setSending(false);
    }
  };

  const displayedMessages = messages.length > 0 ? messages : [welcomeMessage];

  return (
    <>
      {/* Floating Icon-Only Pure Liquid Glass AI Launcher */}
      <motion.button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) fetchConversations();
        }}
        title="InternMatch AI Copilot"
        aria-label="Open AI Copilot"
        animate={{ y: [0, -5, 0] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
        whileHover={{ scale: 1.09 }}
        whileTap={{ scale: 0.94 }}
        style={{
          background:
            'linear-gradient(145deg, rgba(255, 255, 255, 0.56) 0%, rgba(224, 242, 254, 0.34) 100%)',
          backdropFilter: 'blur(64px) saturate(280%)',
          WebkitBackdropFilter: 'blur(64px) saturate(280%)',
        }}
        className="fixed bottom-5 right-5 sm:right-6 z-50 w-14 h-14 rounded-full border-2 border-white shadow-[0_18px_40px_-8px_rgba(37,99,235,0.45),inset_0_2px_2px_rgba(255,255,255,1)] flex items-center justify-center cursor-pointer group"
      >
        <motion.span
          animate={{ scale: [1, 1.24, 1], opacity: [0.4, 0, 0.4] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-0 rounded-full border-2 border-blue-400/60 pointer-events-none"
        />
        <AiBotColorIcon className="w-7 h-7 relative z-10" />
        <span className="absolute top-0.5 right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white" />
      </motion.button>

      {/* Pure Liquid Glass AI Copilot Popup */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            style={{
              top: '84px',
              bottom: '84px',
              maxHeight: 'calc(100vh - 168px)',
              background:
                'linear-gradient(155deg, rgba(255, 255, 255, 0.48) 0%, rgba(232, 244, 255, 0.34) 55%, rgba(240, 236, 255, 0.34) 100%)',
              backdropFilter: 'blur(84px) saturate(280%) brightness(1.03)',
              WebkitBackdropFilter: 'blur(84px) saturate(280%) brightness(1.03)',
              boxShadow:
                '0 36px 84px -16px rgba(15, 23, 42, 0.26), 0 14px 32px -8px rgba(37, 99, 235, 0.2), inset 0 2.5px 2px rgba(255, 255, 255, 1), inset 0 -2px 8px rgba(147, 197, 253, 0.28)',
            }}
            className="fixed right-5 sm:right-6 z-50 w-[calc(100vw-2.5rem)] sm:w-[410px] rounded-[2rem] border-2 border-white/95 p-3.5 flex flex-col overflow-hidden"
          >
            {/* Header Bar — Always Pinned at Top */}
            <div
              style={{
                background: 'rgba(255, 255, 255, 0.62)',
                backdropFilter: 'blur(48px) saturate(260%)',
                WebkitBackdropFilter: 'blur(48px) saturate(260%)',
                boxShadow:
                  '0 8px 20px -8px rgba(15, 23, 42, 0.1), inset 0 1.5px 1px rgba(255, 255, 255, 1)',
              }}
              className="flex items-center justify-between px-3 py-2.5 rounded-[1.35rem] border border-white/95 gap-2 shrink-0"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-white/85 border border-white shadow-2xs flex items-center justify-center shrink-0">
                  <AiBotColorIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-950 truncate">
                    InternMatch AI Copilot
                  </div>
                  <div className="text-[11px] font-bold text-slate-700 truncate">
                    {activeTitle}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const next = !historyOpen;
                    setHistoryOpen(next);
                    if (next) fetchConversations();
                  }}
                  title="View & Manage Chat History"
                  style={
                    historyOpen
                      ? undefined
                      : {
                          background: 'rgba(255, 255, 255, 0.72)',
                          backdropFilter: 'blur(24px) saturate(220%)',
                          WebkitBackdropFilter: 'blur(24px) saturate(220%)',
                        }
                  }
                  className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                    historyOpen
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'hover:bg-white text-slate-950 border-white shadow-2xs'
                  }`}
                >
                  {!historyOpen && <HistoryColorIcon />}
                  <span>{historyOpen ? '← Back' : `History (${conversations.length})`}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  title="Close"
                  style={{
                    background: 'rgba(255, 255, 255, 0.72)',
                    backdropFilter: 'blur(24px) saturate(220%)',
                    WebkitBackdropFilter: 'blur(24px) saturate(220%)',
                  }}
                  className="w-8 h-8 rounded-full hover:bg-rose-50 hover:text-rose-600 border border-white shadow-2xs flex items-center justify-center text-xs font-extrabold text-slate-900 transition cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* SCROLLABLE DATABASE CHAT HISTORY VIEW OR ACTIVE CHAT THREAD */}
            {historyOpen ? (
              <div className="flex-1 flex flex-col min-h-0 pt-3">
                <div className="flex items-center justify-between pb-2.5 px-1 shrink-0">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800">
                    Saved Conversations ({conversations.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleStartNewChat}
                    className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-blue-600 to-violet-600 text-white text-[11px] font-extrabold shadow-xs hover:brightness-105 transition cursor-pointer"
                  >
                    + New Chat
                  </button>
                </div>

                {conversations.length === 0 ? (
                  <div
                    style={{
                      background: 'rgba(255, 255, 255, 0.5)',
                      backdropFilter: 'blur(40px) saturate(250%)',
                      WebkitBackdropFilter: 'blur(40px) saturate(250%)',
                    }}
                    className="flex-1 rounded-3xl border border-white/90 flex flex-col items-center justify-center text-center p-6 space-y-2"
                  >
                    <div className="text-xs font-extrabold text-slate-900">No saved chats yet</div>
                    <p className="text-[11px] text-slate-700">
                      Start typing in a new chat—every question and answer is saved automatically!
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                    {conversations.map((c) => {
                      const isSelected = c.id === activeConvId;
                      return (
                        <div
                          key={c.id}
                          onClick={() => openConversation(c.id, c.title)}
                          style={{
                            background: isSelected
                              ? 'rgba(255, 255, 255, 0.78)'
                              : 'rgba(255, 255, 255, 0.52)',
                            backdropFilter: 'blur(44px) saturate(250%)',
                            WebkitBackdropFilter: 'blur(44px) saturate(250%)',
                          }}
                          className={`p-3 rounded-2xl border flex items-center justify-between gap-2.5 transition cursor-pointer ${
                            isSelected
                              ? 'border-blue-400 shadow-sm ring-2 ring-blue-500/15'
                              : 'border-white/90 hover:bg-white/75'
                          }`}
                        >
                          {renamingId === c.id ? (
                            <input
                              type="text"
                              autoFocus
                              value={renameText}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setRenameText(e.target.value)}
                              onBlur={() => commitRename(c.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename(c.id);
                                if (e.key === 'Escape') setRenamingId(null);
                              }}
                              className="flex-1 bg-white/90 border border-blue-500 rounded-xl px-2.5 py-1 text-xs font-extrabold text-slate-900 focus:outline-none"
                            />
                          ) : (
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-extrabold text-slate-950 truncate">
                                  {c.title}
                                </span>
                                {isSelected && (
                                  <span className="px-2 py-0.5 rounded-full bg-blue-100/80 text-blue-800 text-[9px] font-extrabold shrink-0">
                                    Active
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] font-semibold text-slate-600">
                                Updated{' '}
                                {c.updated_at
                                  ? new Date(c.updated_at).toLocaleString([], {
                                      month: 'short',
                                      day: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : 'Just now'}
                              </div>
                            </div>
                          )}

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => startRename(c, e)}
                              title="Rename Chat"
                              className="w-7 h-7 rounded-xl bg-white/75 hover:bg-blue-100 text-slate-800 hover:text-blue-700 text-xs font-bold flex items-center justify-center transition cursor-pointer"
                            >
                              ✎
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteChat(c.id, e)}
                              title="Delete Chat"
                              className="w-7 h-7 rounded-xl bg-white/75 hover:bg-rose-100 text-slate-800 hover:text-rose-700 text-xs font-bold flex items-center justify-center transition cursor-pointer"
                            >
                              🗑
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto py-3 space-y-2.5 min-h-0 pr-1">
                  {loadingMessages ? (
                    <div className="text-center text-xs font-bold text-blue-800 py-8">
                      Loading conversation history...
                    </div>
                  ) : (
                    displayedMessages.map((m) => {
                      const isTypingTarget = m.sender === 'assistant' && m.id === typingMsgId;
                      const visibleText = isTypingTarget
                        ? String(m.message_text || '').slice(0, typedChars)
                        : String(m.message_text || '');
                      const isUser = m.sender === 'user';

                      return (
                        <motion.div
                          key={m.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.16 }}
                          style={
                            isUser
                              ? {
                                  background:
                                    'linear-gradient(135deg, rgba(37, 99, 235, 0.84) 0%, rgba(79, 70, 229, 0.82) 100%)',
                                  backdropFilter: 'blur(40px) saturate(250%)',
                                  WebkitBackdropFilter: 'blur(40px) saturate(250%)',
                                  boxShadow:
                                    '0 10px 24px -8px rgba(37, 99, 235, 0.4), inset 0 1.5px 1px rgba(255, 255, 255, 0.5)',
                                }
                              : {
                                  background:
                                    'linear-gradient(145deg, rgba(255, 255, 255, 0.62) 0%, rgba(248, 250, 252, 0.42) 100%)',
                                  backdropFilter: 'blur(48px) saturate(270%)',
                                  WebkitBackdropFilter: 'blur(48px) saturate(270%)',
                                  boxShadow:
                                    '0 10px 24px -10px rgba(15, 23, 42, 0.1), inset 0 1.5px 1px rgba(255, 255, 255, 1)',
                                }
                          }
                          className={`p-3.5 rounded-[1.35rem] text-xs leading-relaxed font-medium whitespace-pre-line border ${
                            isUser
                              ? 'border-blue-300/50 text-white font-semibold ml-8'
                              : 'border-white/95 text-slate-950 mr-5'
                          }`}
                        >
                          {!isUser ? (
                            <FormattedMessage text={visibleText} />
                          ) : (
                            m.message_text
                          )}
                        </motion.div>
                      );
                    })
                  )}

                  {/* Subtle, Compact 3-Dot Liquid Glass Typing Indicator */}
                  {sending && (
                    <div
                      style={{
                        background: 'rgba(255, 255, 255, 0.6)',
                        backdropFilter: 'blur(40px) saturate(260%)',
                        WebkitBackdropFilter: 'blur(40px) saturate(260%)',
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-white/95 mr-8 shadow-2xs"
                    >
                      <motion.span
                        animate={{ y: [0, -2.5, 0], opacity: [0.45, 1, 0.45] }}
                        transition={{ duration: 0.75, repeat: Infinity, delay: 0 }}
                        className="w-1.5 h-1.5 rounded-full bg-blue-600"
                      />
                      <motion.span
                        animate={{ y: [0, -2.5, 0], opacity: [0.45, 1, 0.45] }}
                        transition={{ duration: 0.75, repeat: Infinity, delay: 0.16 }}
                        className="w-1.5 h-1.5 rounded-full bg-sky-500"
                      />
                      <motion.span
                        animate={{ y: [0, -2.5, 0], opacity: [0.45, 1, 0.45] }}
                        transition={{ duration: 0.75, repeat: Infinity, delay: 0.32 }}
                        className="w-1.5 h-1.5 rounded-full bg-violet-600"
                      />
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <form
                  onSubmit={handleSend}
                  style={{
                    background: 'rgba(255, 255, 255, 0.64)',
                    backdropFilter: 'blur(48px) saturate(260%)',
                    WebkitBackdropFilter: 'blur(48px) saturate(260%)',
                    boxShadow:
                      '0 8px 22px -8px rgba(15, 23, 42, 0.1), inset 0 1.5px 1px rgba(255, 255, 255, 1)',
                  }}
                  className="p-1.5 rounded-[1.4rem] border border-white/95 flex items-center gap-1.5 shrink-0"
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={
                      isDeactivated
                        ? 'Ask how to reactivate your account...'
                        : 'Ask anything about your workspace or chat...'
                    }
                    className="flex-1 bg-transparent px-3 py-2 text-xs font-semibold text-slate-950 placeholder:text-slate-700 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !input.trim()}
                    className="ws-btn-primary px-4 py-2 rounded-2xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Send
                  </button>
                </form>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}