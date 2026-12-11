import React, { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { motion } from 'framer-motion';
import '../styles/DashboardPage.css';
import api from '../api/client';
import { RESUME_SYNC_EVENT, useAuth } from '../context/AuthContext';
import {
  ApplicationsColorIcon,
  AtsBuilderColorIcon,
  BriefcaseColorIcon,
  LockColorIcon,
  PrepAgentColorIcon,
  PrepChatColorIcon,
  ProfileColorIcon,
  ResumeColorIcon,
  SavedBookmarkColorIcon,
  SkillGapColorIcon,
  SparklesColorIcon,
} from '../components/ColoredIcons';

const DAILY_CAREER_INSIGHTS = [
  {
    quote: 'Success is where preparation and opportunity meet.',
    author: 'Bobby Unser',
    tip: 'Mirror the exact technical keywords from the job description in your top 6 resume skills to raise your ATS score.',
    tag: 'ATS Strategy',
  },
  {
    quote: 'Opportunities don’t happen, you create them.',
    author: 'Chris Grosser',
    tip: 'Verify at least 2 missing skills through Skill Gap Exams (≥ 70%) to unlock verified badges on your profile.',
    tag: 'Skill Verification',
  },
  {
    quote: 'The future depends on what you do today.',
    author: 'Mahatma Gandhi',
    tip: 'Complete one 10-minute Mock Interview in Prep Agent before applying to sharpen your technical explanations.',
    tag: 'Interview Readiness',
  },
  {
    quote: 'Quality means doing it right when no one is looking.',
    author: 'Henry Ford',
    tip: 'Quantify your project bullet points with measurable results like latency reduced, users served, or accuracy gained.',
    tag: 'Resume Impact',
  },
  {
    quote: 'Small daily improvements over time lead to stunning results.',
    author: 'Robin Sharma',
    tip: 'Bookmark 5 top-matched roles today and generate a fresh, tailored cover letter for each application.',
    tag: 'Application Habit',
  },
  {
    quote: 'Action is the foundational key to all success.',
    author: 'Pablo Picasso',
    tip: 'Upload your latest PDF or DOCX resume to keep your extracted skills and match percentages 100% synced.',
    tag: 'Profile Sync',
  },
  {
    quote: 'Clarity precedes mastery.',
    author: 'Robin Sharma',
    tip: 'Keep your target role and headline concise so recruiters immediately see your core stack in 6 seconds.',
    tag: 'Recruiter Appeal',
  },
  {
    quote: 'It always seems impossible until it’s done.',
    author: 'Nelson Mandela',
    tip: 'Use Prep Chat with your uploaded notes or PDFs to drill core concepts right before technical rounds.',
    tag: 'Smart Study',
  },
  {
    quote: 'Do what you can, with what you have, where you are.',
    author: 'Theodore Roosevelt',
    tip: 'No formal experience yet? Highlight academic capstones, hackathons, and open-source repositories in ATS & Builder.',
    tag: 'Fresher Edge',
  },
  {
    quote: 'Focus on being productive instead of busy.',
    author: 'Tim Ferriss',
    tip: 'Prioritize roles with 80%+ skill match first where your current stack already aligns with employer requirements.',
    tag: 'High-Match Focus',
  },
  {
    quote: 'Your work is going to fill a large part of your life—make it great.',
    author: 'Steve Jobs',
    tip: 'Practice answering behavioral questions with the STAR method (Situation, Task, Action, Result) in Voice Prep.',
    tag: 'Communication',
  },
  {
    quote: 'Discipline is the bridge between goals and accomplishment.',
    author: 'Jim Rohn',
    tip: 'Review your Skill Gap learning checklist for 15 minutes daily to turn red missing skills into green matches.',
    tag: 'Daily Growth',
  },
  {
    quote: 'Well begun is half done.',
    author: 'Aristotle',
    tip: 'Compare your resume against two different templates in ATS & Builder to see which layout scores higher.',
    tag: 'Layout Polish',
  },
  {
    quote: 'The secret of getting ahead is getting started.',
    author: 'Mark Twain',
    tip: 'Keep your profile photo and contact links updated so every generated application packet looks executive-ready.',
    tag: 'Brand Presence',
  },
];

function getTodayInsight() {
  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 0);
  const diff = now - startOfYear;
  const dayOfYear = Math.floor(diff / (1000 * 60 * 60 * 24));
  return DAILY_CAREER_INSIGHTS[dayOfYear % DAILY_CAREER_INSIGHTS.length];
}

function formatTodayDate() {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatShortDate(iso) {
  if (!iso) return 'Recently';
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'Recently';
  }
}

function getAppStatusBadge(status) {
  const st = (status || '').toLowerCase();
  if (st === 'accepted') return 'bg-emerald-50/95 text-emerald-800 border-emerald-200';
  if (st === 'rejected') return 'bg-rose-50/95 text-rose-800 border-rose-200';
  if (st === 'withdrawn') return 'bg-slate-100/95 text-slate-700 border-slate-300';
  return 'bg-amber-50/95 text-amber-800 border-amber-200';
}

function getMatchBadge(pct) {
  if (pct >= 75) return 'bg-emerald-50/95 text-emerald-800 border-emerald-200';
  if (pct >= 45) return 'bg-blue-50/95 text-blue-800 border-blue-200';
  return 'bg-amber-50/95 text-amber-800 border-amber-200';
}

/* Crisp Frosted Company Logo Badge with Automatic Initials Fallback */
function CompanyLogoBadge({ src, companyName, sizeClass = 'w-10 h-10' }) {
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
      className={`${sizeClass} rounded-xl bg-white/95 border border-white shadow-2xs flex items-center justify-center overflow-hidden shrink-0 p-1`}
      title={companyName}
    >
      {src && !imgFailed ? (
        <img
          src={src}
          alt={`${companyName} logo`}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain rounded-md"
        />
      ) : (
        <span className="w-full h-full rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 text-white text-[10px] font-extrabold flex items-center justify-center">
          {initials}
        </span>
      )}
    </div>
  );
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.03,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 18, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 320,
      damping: 26,
    },
  },
};

/* ==========================================================================
   PRE-ANALYSIS WORKSPACE VIEW (Starter / Default Mode)
   ========================================================================== */
function StarterDashboardView({ firstName, todayDate, dailyInsight, previewRoles }) {
  const platformStats = [
    { label: 'Verified Roles', value: '1,500+', sub: 'Internships, Grad & PG', grad: 'from-blue-700 to-sky-600' },
    { label: 'Hiring Companies', value: '178+', sub: 'Tech, Product & Analytics', grad: 'from-indigo-700 to-violet-600' },
    { label: 'AI Resume Sync', value: '5-Step', sub: 'Skills, Links & Sections', grad: 'from-emerald-700 to-teal-600' },
    { label: 'Prep Suite', value: '4 Tools', sub: 'ATS, Exams, Voice & Chat', grad: 'from-amber-600 to-orange-600' },
  ];

  const roadmapSteps = [
    {
      step: '01',
      title: 'Upload Your Resume',
      desc: 'Drop a PDF, DOCX, or TXT resume—or create one from scratch in ATS & Builder.',
      grad: 'from-blue-700 to-sky-600',
      pill: 'bg-blue-50/90 text-blue-800 border-blue-200',
    },
    {
      step: '02',
      title: 'Run 5-Step AI Analysis',
      desc: 'AI extracts your technical skills, links, projects, education, and profile summary automatically.',
      grad: 'from-indigo-700 to-violet-600',
      pill: 'bg-indigo-50/90 text-indigo-800 border-indigo-200',
    },
    {
      step: '03',
      title: 'Unlock Full Career Engine',
      desc: 'Access live Match %, Saved Roles, Cover Letters, Skill Exams & Interview Coaches.',
      grad: 'from-emerald-700 to-teal-600',
      pill: 'bg-emerald-50/90 text-emerald-800 border-emerald-200',
    },
  ];

  const activeTools = [
    {
      to: '/resumes',
      title: '5-Step Resume Analyzer',
      desc: 'Upload your resume now to extract skills and activate your personalized career engine.',
      badge: 'Start Here',
      badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
      accent: 'text-blue-800',
      icon: ResumeColorIcon,
    },
    {
      to: '/ats-builder',
      title: 'ATS Audit & Resume Builder',
      desc: 'Build a clean resume from Fresher, Engineering, or Executive templates and export PDF/DOCX.',
      badge: 'Ready Now',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      accent: 'text-emerald-800',
      icon: AtsBuilderColorIcon,
    },
    {
      to: '/opportunities',
      title: 'Explore 1,500+ Verified Roles',
      desc: 'Browse Internships, Graduate Jobs & PG openings across 178 verified companies.',
      badge: 'Live Catalog',
      badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
      accent: 'text-violet-800',
      icon: BriefcaseColorIcon,
    },
  ];

  const upcomingTools = [
    { title: 'Live Skill Match %', icon: BriefcaseColorIcon },
    { title: 'Saved Roles', icon: SavedBookmarkColorIcon },
    { title: 'Applications & Cover Letters', icon: ApplicationsColorIcon },
    { title: 'Skill Gap & Exams', icon: SkillGapColorIcon },
    { title: 'Mock & Voice Prep Agent', icon: PrepAgentColorIcon },
  ];

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="dash-scroll-root space-y-6 pb-12"
    >
      {/* PURE LIQUID GLASS HERO */}
      <motion.section
        variants={itemVariants}
        className="dash-bento-hero rounded-[2.2rem] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
      >
        <div className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-gradient-to-br from-blue-400/25 via-sky-300/20 to-violet-400/25 blur-3xl" />

        <div className="lg:col-span-7 space-y-4 relative z-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full dash-pill-badge text-slate-900 text-xs font-extrabold">
            <SparklesColorIcon className="w-4 h-4" />
            <span>{todayDate}</span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-950 tracking-tight leading-[1.15]">
            Welcome back,{' '}
            <span className="bg-gradient-to-r from-blue-700 via-sky-600 to-violet-700 bg-clip-text text-transparent">
              {firstName}
            </span>
            ! Let’s Launch Your Career Engine.
          </h1>

          <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed max-w-2xl">
            Browse 1,500+ verified opportunities or build an ATS-ready resume right away—then
            analyze your resume once to unlock live skill match scores, verification exams, and AI
            interview coaching.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/resumes"
              className="ws-btn-primary px-6 py-3 rounded-2xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2"
            >
              <span>Upload & Analyze Resume</span>
              <span>→</span>
            </Link>
            <Link
              to="/profile"
              className="ws-pill-btn px-5 py-3 rounded-2xl text-xs sm:text-sm font-extrabold text-slate-900 inline-flex items-center gap-2"
            >
              <ProfileColorIcon className="w-4 h-4" />
              <span>View Profile</span>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5 relative z-10">
          <motion.div
            whileHover={{ scale: 1.015 }}
            transition={{ type: 'spring', stiffness: 300, damping: 24 }}
            className="relative rounded-[1.75rem] overflow-hidden border-2 border-white shadow-lg aspect-[16/10]"
          >
            <img
              src="https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=900&q=80"
              alt="Career preparation workspace"
              className="w-full h-full object-cover"
            />
            <div className="absolute bottom-3 left-3 right-3 px-4 py-2.5 rounded-2xl bg-white/80 backdrop-blur-xl border border-white flex items-center justify-between shadow-sm">
              <span className="text-xs font-extrabold text-slate-950">1-Click Resume Sync</span>
              <span className="text-[11px] font-extrabold text-blue-700 bg-blue-50/90 px-2.5 py-0.5 rounded-full border border-blue-200">
                Unlocks All 11 Tools
              </span>
            </div>
          </motion.div>
        </div>
      </motion.section>

      {/* PLATFORM OVERVIEW KPI STRIP */}
      <motion.section variants={itemVariants} className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {platformStats.map((st) => (
          <div key={st.label} className="dash-liquid-panel dash-liquid-panel-hover rounded-[1.8rem] p-5">
            <div className="text-xs font-extrabold text-slate-700">{st.label}</div>
            <div className={`text-2xl sm:text-3xl font-extrabold mt-1 bg-gradient-to-r ${st.grad} bg-clip-text text-transparent`}>
              {st.value}
            </div>
            <div className="text-[11px] font-semibold text-slate-600 mt-1">{st.sub}</div>
          </div>
        ))}
      </motion.section>

      {/* BENTO ROW: 3-STEP ROADMAP + DAILY ROTATING TIP */}
      <motion.section variants={itemVariants} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 dash-liquid-panel rounded-[2rem] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-slate-950">Your 3-Step Launchpad</h2>
            <span className="px-3 py-1 rounded-full bg-blue-50/90 border border-blue-200/80 text-[11px] font-extrabold text-blue-800">
              Takes ~30 seconds
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {roadmapSteps.map((s) => (
              <div key={s.step} className="dash-inner-tile rounded-2xl p-4 space-y-2.5">
                <span className={`inline-block px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold ${s.pill}`}>
                  Step {s.step}
                </span>
                <div className={`text-sm font-extrabold bg-gradient-to-r ${s.grad} bg-clip-text text-transparent`}>
                  {s.title}
                </div>
                <p className="text-xs text-slate-700 font-medium leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Daily Rotating Tip & Quote Card */}
        <div className="lg:col-span-4 dash-tip-glass rounded-[2rem] p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 border border-amber-200 text-amber-800 text-[11px] font-extrabold shadow-2xs">
                <SparklesColorIcon className="w-3.5 h-3.5" />
                <span>Today’s Career Tip</span>
              </span>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                {dailyInsight.tag}
              </span>
            </div>

            <blockquote className="text-sm font-extrabold text-slate-950 italic leading-snug pt-1">
              “{dailyInsight.quote}”
            </blockquote>
            <div className="text-[11px] font-bold text-slate-600">— {dailyInsight.author}</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/80 backdrop-blur-md border border-white text-xs text-slate-800 font-semibold leading-relaxed shadow-2xs">
            <strong className="text-blue-800">Action Tip:</strong> {dailyInsight.tip}
          </div>
        </div>
      </motion.section>

      {/* LIVE VERIFIED OPPORTUNITIES PREVIEW WITH COMPANY LOGOS */}
      {previewRoles.length > 0 && (
        <motion.section variants={itemVariants} className="dash-liquid-panel rounded-[2rem] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-slate-950">
                Featured Verified Openings
              </h2>
              <p className="text-xs font-medium text-slate-600">
                Analyze your resume to see your exact skill match % for every role.
              </p>
            </div>
            <Link to="/opportunities" className="text-xs font-extrabold text-blue-700 hover:underline">
              Browse All 1,500+ Roles →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {previewRoles.map((role) => (
              <Link
                key={role.id}
                to="/opportunities"
                className="dash-inner-tile rounded-2xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-50/90 border border-blue-200 text-[10px] font-extrabold text-blue-800">
                      {role.internship_type}
                    </span>
                    <span className="text-[11px] font-bold text-slate-600">{role.work_mode}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <CompanyLogoBadge
                      src={role.company_image_url}
                      companyName={role.company_name}
                      sizeClass="w-10 h-10"
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-slate-950 line-clamp-1">
                        {role.title}
                      </h3>
                      <div className="text-xs font-bold text-blue-800 truncate">{role.company_name}</div>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 pt-2 border-t border-white/80">
                  <span>📍 {role.location || 'India'}</span>
                  <span className="text-emerald-700 font-extrabold">{role.stipend || 'Paid'}</span>
                </div>
              </Link>
            ))}
          </div>
        </motion.section>
      )}

      {/* ACTIVE WORKSPACE MODULES */}
      <motion.section variants={itemVariants} className="space-y-3.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base font-extrabold text-slate-950">Available Right Now</h2>
          <span className="text-xs font-bold text-slate-600">Instant access</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {activeTools.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.title}
                to={mod.to}
                className="dash-liquid-panel dash-liquid-panel-hover rounded-[2rem] p-6 flex flex-col justify-between gap-4 group"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-12 h-12 rounded-2xl bg-white/90 border border-white shadow-2xs flex items-center justify-center transition-transform duration-300 group-hover:scale-110">
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className={`px-3 py-1 rounded-full border text-[11px] font-extrabold ${mod.badgeClass}`}>
                      {mod.badge}
                    </span>
                  </div>
                  <h3 className={`text-base font-extrabold ${mod.accent}`}>{mod.title}</h3>
                  <p className="text-xs text-slate-700 font-medium leading-relaxed">{mod.desc}</p>
                </div>
                <span className="text-xs font-extrabold text-blue-700 inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                  <span>Open Module</span>
                  <span>→</span>
                </span>
              </Link>
            );
          })}
        </div>
      </motion.section>

      {/* UNLOCKS AFTER RESUME ANALYSIS */}
      <motion.section variants={itemVariants} className="dash-liquid-panel rounded-[2rem] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-950">
            Unlocks Automatically After Resume Analysis
          </h2>
          <Link to="/resumes" className="text-xs font-extrabold text-blue-700 hover:underline">
            Analyze Resume →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {upcomingTools.map((m) => {
            const Icon = m.icon;
            return (
              <div
                key={m.title}
                className="dash-inner-tile rounded-2xl p-3.5 flex items-center gap-2.5"
              >
                <Icon className="w-5 h-5 opacity-80 shrink-0" />
                <span className="text-xs font-bold text-slate-800 flex-1 leading-snug">{m.title}</span>
                <LockColorIcon className="w-4 h-4 shrink-0" />
              </div>
            );
          })}
        </div>
      </motion.section>
    </motion.div>
  );
}

/* ==========================================================================
   FULL CAREER ENGINE VIEW (After Resume Analysis — Main Mode)
   ========================================================================== */
function ActiveDashboardView({
  firstName,
  todayDate,
  dailyInsight,
  summary,
  recentApps,
  appCounts,
  savedCount,
  topMatches,
  logoMap,
  profileMeta,
}) {
  const effectiveSavedCount = savedCount || summary?.saved_count || 0;

  const kpis = [
    {
      label: 'Top Match Score',
      value:
        summary?.top_match_score
          ? `${summary.top_match_score}%`
          : topMatches[0]?.match_percentage
          ? `${topMatches[0].match_percentage}%`
          : 'Ready',
      sub: 'Live skill alignment',
      grad: 'from-blue-700 to-sky-600',
      icon: SparklesColorIcon,
      to: '/opportunities',
    },
    {
      label: 'Verified Roles',
      value: summary?.total_opportunities ? `${summary.total_opportunities}+` : '1,500+',
      sub: 'Internships, Grad & PG',
      grad: 'from-indigo-700 to-violet-600',
      icon: BriefcaseColorIcon,
      to: '/opportunities',
    },
    {
      label: 'Saved Roles',
      value: String(effectiveSavedCount),
      sub: 'Bookmarked opportunities',
      grad: 'from-amber-600 to-orange-600',
      icon: SavedBookmarkColorIcon,
      to: '/saved',
    },
    {
      label: 'Applications',
      value: String(summary?.applications_count ?? recentApps.length ?? 0),
      sub: `${appCounts.pending || 0} pending • ${appCounts.accepted || 0} accepted`,
      grad: 'from-emerald-700 to-teal-600',
      icon: ApplicationsColorIcon,
      to: '/applications',
    },
  ];

  const workspaceModules = [
    {
      to: '/opportunities',
      title: 'Matched Internships & Jobs',
      desc: 'Compare green matched skills vs. red missing skills and generate fresh cover letters.',
      icon: BriefcaseColorIcon,
      accent: 'text-blue-800',
    },
    {
      to: '/skill-gap',
      title: 'Skill Gap & Verification Exams',
      desc: 'Complete 5-step free learning checklists and pass Skill Exams (≥ 70%) to verify skills.',
      icon: SkillGapColorIcon,
      accent: 'text-violet-800',
    },
    {
      to: '/prep-agent',
      title: 'Mock & Voice Interview Agent',
      desc: 'Practice technical & HR rounds graded on concept keywords and English clarity.',
      icon: PrepAgentColorIcon,
      accent: 'text-indigo-800',
    },
    {
      to: '/prep-chat',
      title: 'Document-Grounded Prep Chat',
      desc: 'Upload PDFs or study notes and chat with your isolated AI study assistant.',
      icon: PrepChatColorIcon,
      accent: 'text-sky-800',
    },
    {
      to: '/ats-builder',
      title: 'ATS Audit & Resume Builder',
      desc: 'Score against job descriptions, apply improvements, and export PDF/DOCX.',
      icon: AtsBuilderColorIcon,
      accent: 'text-emerald-800',
    },
    {
      to: '/profile',
      title: 'My Profile',
      desc: 'Manage your extracted skills, verified badges, projects, and profile photo.',
      icon: ProfileColorIcon,
      accent: 'text-slate-900',
    },
  ];

  const skillsList = profileMeta?.skills || [];
  const verifiedCount = skillsList.filter((s) => s.is_verified).length;
  const profileStrength = profileMeta?.completion_percentage ?? 85;
  const activeResumeName = profileMeta?.active_resume?.resume_name || 'Analyzed Resume';

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="dash-scroll-root space-y-6 pb-12"
    >
      {/* EXECUTIVE LIQUID GLASS HERO */}
      <motion.section
        variants={itemVariants}
        className="dash-bento-hero rounded-[2.2rem] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
      >
        <div className="pointer-events-none absolute -top-20 -right-14 w-72 h-72 rounded-full bg-gradient-to-br from-blue-400/25 via-indigo-400/15 to-violet-500/25 blur-3xl" />

        <div className="lg:col-span-7 space-y-3.5 relative z-10">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full dash-pill-badge text-slate-900 text-xs font-extrabold">
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
              <span>{todayDate}</span>
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50/90 border border-emerald-200 text-emerald-800 text-xs font-extrabold">
              <ResumeColorIcon className="w-3.5 h-3.5" />
              <span>Active: {activeResumeName}</span>
            </span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-950 tracking-tight leading-tight">
            Welcome back,{' '}
            <span className="bg-gradient-to-r from-blue-700 via-indigo-600 to-violet-700 bg-clip-text text-transparent">
              {firstName}
            </span>
            ! Your Career Engine is Live.
          </h1>

          <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed max-w-xl">
            {profileMeta?.target_role
              ? `Targeting "${profileMeta.target_role}" with ${skillsList.length} synced skills (${verifiedCount} verified) and ${profileStrength}% profile strength.`
              : `Your profile is ${profileStrength}% complete with ${skillsList.length} synced skills ready for live opportunity matching.`}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link to="/opportunities" className="ws-btn-primary px-6 py-3 rounded-2xl text-xs sm:text-sm font-extrabold">
              View Matched Roles →
            </Link>
            <Link
              to="/applications"
              className="ws-pill-btn px-5 py-3 rounded-2xl text-xs sm:text-sm font-extrabold text-slate-900 inline-flex items-center gap-2"
            >
              <ApplicationsColorIcon className="w-4 h-4" />
              <span>Track Applications</span>
            </Link>
            <Link
              to="/profile"
              className="ws-pill-btn px-5 py-3 rounded-2xl text-xs sm:text-sm font-extrabold text-slate-900 inline-flex items-center gap-2"
            >
              <ProfileColorIcon className="w-4 h-4" />
              <span>My Profile</span>
            </Link>
          </div>
        </div>

        {/* Daily Rotating Tip Card */}
        <div className="lg:col-span-5 dash-tip-glass rounded-3xl p-5 space-y-2.5 relative z-10">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-extrabold">
              <SparklesColorIcon className="w-3.5 h-3.5" />
              <span>Today’s Career Tip</span>
            </span>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
              {dailyInsight.tag}
            </span>
          </div>
          <blockquote className="text-xs sm:text-sm font-extrabold text-slate-950 italic leading-snug">
            “{dailyInsight.quote}” — <span className="not-italic font-bold text-slate-600">{dailyInsight.author}</span>
          </blockquote>
          <p className="text-xs text-slate-700 font-semibold leading-relaxed">
            {dailyInsight.tip}
          </p>
        </div>
      </motion.section>

      {/* 4 ULTRA-FROSTED LIQUID GLASS KPI CARDS */}
      <motion.section variants={itemVariants} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <Link
              key={k.label}
              to={k.to}
              className="dash-liquid-panel dash-liquid-panel-hover rounded-[1.8rem] p-5 flex items-start justify-between gap-3 group"
            >
              <div>
                <div className="text-xs font-extrabold text-slate-700">{k.label}</div>
                <div className={`text-2xl sm:text-3xl font-extrabold mt-1 bg-gradient-to-r ${k.grad} bg-clip-text text-transparent`}>
                  {k.value}
                </div>
                <div className="text-[11px] font-semibold text-slate-600 mt-1">{k.sub}</div>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-white/90 border border-white shadow-2xs flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110">
                <Icon className="w-6 h-6" />
              </div>
            </Link>
          );
        })}
      </motion.section>

      {/* LIVE APPLICATION PIPELINE & TOP AI-MATCHED ROLES WITH COMPANY LOGOS */}
      <motion.section variants={itemVariants} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left (6 cols): Live Application Pipeline & Recent Submissions */}
        <div className="lg:col-span-6 dash-liquid-panel rounded-[2rem] p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <ApplicationsColorIcon className="w-5 h-5" />
                <div>
                  <h2 className="text-base font-extrabold text-slate-950">
                    My Application Pipeline
                  </h2>
                  <p className="text-xs font-medium text-slate-600">
                    Real-time status across all submitted roles
                  </p>
                </div>
              </div>
              <Link to="/applications" className="text-xs font-extrabold text-blue-700 hover:underline">
                View All →
              </Link>
            </div>

            {/* 4 Mini Status Pills */}
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: 'Pending', count: appCounts.pending || 0, color: 'text-amber-700' },
                { label: 'Accepted', count: appCounts.accepted || 0, color: 'text-emerald-700' },
                { label: 'Rejected', count: appCounts.rejected || 0, color: 'text-rose-700' },
                { label: 'Withdrawn', count: appCounts.withdrawn || 0, color: 'text-slate-700' },
              ].map((s) => (
                <div key={s.label} className="dash-inner-tile rounded-2xl p-3 text-center">
                  <div className={`text-lg font-extrabold ${s.color}`}>{s.count}</div>
                  <div className="text-[10px] font-extrabold text-slate-700">{s.label}</div>
                </div>
              ))}
            </div>

            {/* Recent Applications List with Company Logos */}
            {recentApps.length === 0 ? (
              <div className="dash-inner-tile rounded-2xl p-6 text-center space-y-2">
                <div className="text-xs font-extrabold text-slate-900">
                  No applications submitted yet
                </div>
                <p className="text-[11px] font-medium text-slate-600">
                  Open any matched role, generate a tailored cover letter in View Details, and submit your application.
                </p>
                <Link
                  to="/opportunities"
                  className="ws-btn-primary px-4 py-2 rounded-xl text-xs font-extrabold inline-block"
                >
                  Apply to Matched Roles →
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentApps.slice(0, 3).map((app) => (
                  <Link
                    key={app.id}
                    to="/applications"
                    className="dash-inner-tile rounded-2xl p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CompanyLogoBadge
                        src={app.company_image_url || logoMap[app.internship_id]}
                        companyName={app.company_name}
                        sizeClass="w-10 h-10"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-950 truncate">
                          {app.internship_title}
                        </div>
                        <div className="text-[11px] font-bold text-blue-800 truncate">
                          {app.company_name} • {formatShortDate(app.applied_at)}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full border text-[10px] font-extrabold capitalize shrink-0 ${getAppStatusBadge(
                        app.status
                      )}`}
                    >
                      {app.status}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-white/80 flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>Cover letters stored per application</span>
            <Link to="/saved" className="text-amber-700 font-extrabold hover:underline">
              Saved Roles ({effectiveSavedCount}) →
            </Link>
          </div>
        </div>

        {/* Right (6 cols): Top AI-Matched Opportunities with Company Logos */}
        <div className="lg:col-span-6 dash-liquid-panel rounded-[2rem] p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <BriefcaseColorIcon className="w-5 h-5" />
                <div>
                  <h2 className="text-base font-extrabold text-slate-950">
                    Top Skill-Matched Roles
                  </h2>
                  <p className="text-xs font-medium text-slate-600">
                    Ranked against your active resume skills
                  </p>
                </div>
              </div>
              <Link to="/opportunities" className="text-xs font-extrabold text-blue-700 hover:underline">
                See All Matches →
              </Link>
            </div>

            {topMatches.length === 0 ? (
              <div className="dash-inner-tile rounded-2xl p-6 text-center text-xs font-semibold text-slate-600">
                Loading your top personalized matches...
              </div>
            ) : (
              <div className="space-y-2.5">
                {topMatches.slice(0, 3).map((role) => (
                  <Link
                    key={role.id}
                    to="/opportunities"
                    className="dash-inner-tile rounded-2xl p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CompanyLogoBadge
                        src={role.company_image_url}
                        companyName={role.company_name}
                        sizeClass="w-10 h-10"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-extrabold text-slate-950 truncate">
                          {role.title}
                        </div>
                        <div className="text-[11px] font-bold text-blue-800 truncate">
                          {role.company_name} • {role.work_mode} • {role.stipend || 'Paid'}
                        </div>
                      </div>
                    </div>
                    {typeof role.match_percentage === 'number' && (
                      <span
                        className={`px-2.5 py-1 rounded-full border text-[11px] font-extrabold shrink-0 ${getMatchBadge(
                          role.match_percentage
                        )}`}
                      >
                        {role.match_percentage}% Match
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Profile & Skills Quick Readiness Strip */}
          <div className="pt-2 border-t border-white/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-700">
            <span>
              Profile Strength: <strong className="text-blue-800">{profileStrength}%</strong> •{' '}
              Skills: <strong className="text-emerald-800">{skillsList.length}</strong>
            </span>
            <Link to="/skill-gap" className="text-violet-700 font-extrabold hover:underline">
              Verify Missing Skills →
            </Link>
          </div>
        </div>
      </motion.section>

      {/* ALL CONNECTED WORKSPACE MODULES */}
      <motion.section variants={itemVariants} className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base font-extrabold text-slate-950">Career & Preparation Suite</h2>
          <span className="text-xs font-bold text-slate-600">All 11 modules unlocked</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {workspaceModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.title}
                to={mod.to}
                className="dash-liquid-panel dash-liquid-panel-hover rounded-[2rem] p-6 flex flex-col justify-between gap-4 group"
              >
                <div className="space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-white/90 border border-white shadow-2xs flex items-center justify-center transition-transform duration-300 group-hover:scale-110">
                    <Icon className="w-6 h-6" />
                  </div>
                  <h2 className={`text-base font-extrabold ${mod.accent}`}>{mod.title}</h2>
                  <p className="text-xs text-slate-700 font-medium leading-relaxed">{mod.desc}</p>
                </div>
                <span className="text-xs font-extrabold text-blue-700 inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                  <span>Open Module</span>
                  <span>→</span>
                </span>
              </Link>
            );
          })}
        </div>
      </motion.section>
    </motion.div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const outletCtx = useOutletContext() || {};
  const [summary, setSummary] = useState(null);
  const [recentApps, setRecentApps] = useState([]);
  const [appCounts, setAppCounts] = useState({ pending: 0, accepted: 0, rejected: 0, withdrawn: 0 });
  const [savedCount, setSavedCount] = useState(0);
  const [topMatches, setTopMatches] = useState([]);
  const [logoMap, setLogoMap] = useState({});
  const [previewRoles, setPreviewRoles] = useState([]);
  const [profileMeta, setProfileMeta] = useState(null);
  const [syncTick, setSyncTick] = useState(0);

  const isMainMode = Boolean(
    outletCtx.isMainMode ||
      user?.has_active_analyzed_resume ||
      user?.has_analyzed_resume ||
      user?.resume_analyzed ||
      user?.active_resume ||
      user?.active_resume_id ||
      user?.workspace_mode === 'main'
  );

  const firstName = (user?.full_name || 'Student').split(' ')[0];
  const todayDate = formatTodayDate();
  const dailyInsight = getTodayInsight();

  useEffect(() => {
    const onSync = () => setSyncTick((t) => t + 1);
    window.addEventListener(RESUME_SYNC_EVENT, onSync);
    return () => window.removeEventListener(RESUME_SYNC_EVENT, onSync);
  }, []);

  useEffect(() => {
    let active = true;

    if (!isMainMode) {
      setSummary(null);
      setRecentApps([]);
      setSavedCount(0);
      setTopMatches([]);
      api
        .get('/api/internships', { params: { page: 1, page_size: 3 } })
        .then(({ data }) => {
          if (active && Array.isArray(data?.items)) setPreviewRoles(data.items);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }

    Promise.allSettled([
      api.get('/api/dashboard/summary'),
      api.get('/api/applications'),
      api.get('/api/saved-internships'),
      api.get('/api/internships', { params: { page: 1, page_size: 3 } }),
      api.get('/api/profile'),
    ]).then(([sumRes, appsRes, savedRes, oppsRes, profRes]) => {
      if (!active) return;
      const nextLogoMap = {};

      if (sumRes.status === 'fulfilled') setSummary(sumRes.value.data);
      if (savedRes.status === 'fulfilled') {
        const items = savedRes.value.data?.items;
        if (Array.isArray(items)) {
          setSavedCount(items.length);
          items.forEach((it) => {
            if (it.id && it.company_image_url) nextLogoMap[it.id] = it.company_image_url;
          });
        }
      }
      if (oppsRes.status === 'fulfilled') {
        const items = oppsRes.value.data?.items;
        if (Array.isArray(items)) {
          setTopMatches(items);
          items.forEach((it) => {
            if (it.id && it.company_image_url) nextLogoMap[it.id] = it.company_image_url;
          });
        }
      }
      if (appsRes.status === 'fulfilled') {
        const d = appsRes.value.data || {};
        const appsList = Array.isArray(d.applications) ? d.applications : [];
        setRecentApps(appsList);
        if (d.counts) setAppCounts(d.counts);

        const missingIds = [
          ...new Set(
            appsList
              .filter((a) => a.internship_id && !a.company_image_url && !nextLogoMap[a.internship_id])
              .map((a) => a.internship_id)
          ),
        ];
        if (missingIds.length > 0) {
          Promise.allSettled(
            missingIds.slice(0, 5).map((id) => api.get(`/api/internships/${id}`))
          ).then((resList) => {
            if (!active) return;
            const fetchedLogos = {};
            resList.forEach((r) => {
              if (r.status === 'fulfilled' && r.value?.data?.id && r.value?.data?.company_image_url) {
                fetchedLogos[r.value.data.id] = r.value.data.company_image_url;
              }
            });
            if (Object.keys(fetchedLogos).length > 0) {
              setLogoMap((prev) => ({ ...prev, ...fetchedLogos }));
            }
          });
        }
      }
      if (Object.keys(nextLogoMap).length > 0) {
        setLogoMap((prev) => ({ ...prev, ...nextLogoMap }));
      }
      if (profRes.status === 'fulfilled') {
        setProfileMeta(profRes.value.data);
      }
    });

    return () => {
      active = false;
    };
  }, [isMainMode, user?.active_resume_id, syncTick]);

  return isMainMode ? (
    <ActiveDashboardView
      firstName={firstName}
      todayDate={todayDate}
      dailyInsight={dailyInsight}
      summary={summary}
      recentApps={recentApps}
      appCounts={appCounts}
      savedCount={savedCount}
      topMatches={topMatches}
      logoMap={logoMap}
      profileMeta={profileMeta}
    />
  ) : (
    <StarterDashboardView
      firstName={firstName}
      todayDate={todayDate}
      dailyInsight={dailyInsight}
      previewRoles={previewRoles}
    />
  );
}