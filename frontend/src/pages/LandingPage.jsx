import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import '../styles/LandingPage.css';
import { useAuth } from '../context/AuthContext';
import BrandLogo from '../components/BrandLogo';
import {
  ApplicationsColorIcon,
  AtsBuilderColorIcon,
  BriefcaseColorIcon,
  DashboardColorIcon,
  PrepAgentColorIcon,
  PrepChatColorIcon,
  ProfileColorIcon,
  ResumeColorIcon,
  SavedBookmarkColorIcon,
  SkillGapColorIcon,
  SparklesColorIcon,
} from '../components/ColoredIcons';

const NAV_LINKS = [
  { id: 'overview', label: 'Overview', href: '#overview' },
  { id: 'tracks', label: 'Career Tracks', href: '#tracks' },
  { id: 'inside-app', label: 'Inside the App', href: '#inside-app' },
  { id: 'modules', label: 'Modules', href: '#modules' },
  { id: 'why-us', label: 'Why Us', href: '#why-us' },
  { id: 'faq', label: 'FAQ', href: '#faq' },
];

const SIDEBAR_SECTIONS = [
  { id: 'overview', label: 'Overview', href: '#overview', icon: DashboardColorIcon },
  { id: 'tracks', label: 'Career Tracks', href: '#tracks', icon: ProfileColorIcon },
  { id: 'inside-app', label: 'Live Tour', href: '#inside-app', icon: ResumeColorIcon },
  { id: 'modules', label: 'All Modules', href: '#modules', icon: BriefcaseColorIcon },
  { id: 'why-us', label: 'Compare', href: '#why-us', icon: SparklesColorIcon },
];

const CAREER_TRACKS = [
  {
    badge: 'Undergraduate Students',
    badgeClass: 'bg-blue-50/90 text-blue-700 border-blue-200',
    title: 'Land Your First High-Impact Internship',
    desc: 'Turn academic projects and coursework into an ATS-ready resume, discover stipend-verified summer and winter internships, and prepare for technical screening rounds.',
    points: [
      'Fresher Clean ATS resume template built for students',
      'Instant green/red skill match badges on every internship card',
      'Free 5-step learning checklists to close missing technical skills',
    ],
    accent: 'from-blue-600 to-sky-500',
  },
  {
    badge: 'Final-Year & Fresh Graduates',
    badgeClass: 'bg-emerald-50/90 text-emerald-700 border-emerald-200',
    title: 'Convert Skills Into Full-Time Offers',
    desc: 'Match directly with entry-level graduate roles across 178 hiring companies, generate role-tailored cover letters in seconds, and track every application status in one place.',
    points: [
      'Modern Engineering ATS templates with keyword gap audits',
      'Fresh AI cover letters tailored to each company and job description',
      'Mock & Voice interview practice with keyword and English clarity grading',
    ],
    accent: 'from-emerald-600 to-teal-500',
  },
  {
    badge: 'Post-Graduates & Specialists',
    badgeClass: 'bg-violet-50/90 text-violet-700 border-violet-200',
    title: 'Target Specialized & Research Roles',
    desc: 'Highlight domain expertise, publications, and advanced projects using executive templates, verify specialized skills through exams, and study directly from your own PDFs.',
    points: [
      'Experienced & PG Professional resume templates with custom sections',
      'Skill verification exams (≥ 70%) that add verified badges to your profile',
      'Isolated Preparation Chat grounded on your uploaded notes and papers',
    ],
    accent: 'from-indigo-600 to-violet-600',
  },
];

const MODULE_SHOWCASE = [
  {
    id: 'resume',
    tabLabel: '1. Resume AI',
    badge: 'Live 5-Step Pipeline',
    badgeClass: 'bg-blue-50/90 text-blue-700 border-blue-200',
    titleGradient: 'from-blue-600 to-cyan-500',
    title: 'Upload Once. Watch Your Entire Profile Build Itself.',
    desc: 'Drop any PDF, DOCX, or TXT resume—single-column or two-column. Our live 5-stage AI extraction pipeline captures your skills, projects, education, certifications, and photo, syncing directly into your Profile and unlocking all 11 workspace modules.',
    image:
      'https://images.unsplash.com/photo-1586281380349-632531db7ed4?auto=format&fit=crop&w=1000&q=80',
    imageAlt: 'Resume analysis and structured career profile workspace',
    highlights: [
      'Real-time 5-node progress bar (Validation → Extraction → AI Structuring → Sync → Unlock)',
      'Auto-populates Education, Experience, Projects, Certifications & Custom Sections',
      'Synchronized profile photo across your Profile & Navigation Bar',
    ],
    metricTitle: 'Extraction Pipeline',
    metricValue: '5-Stage Live AI',
    icon: ResumeColorIcon,
  },
  {
    id: 'ats',
    tabLabel: '2. ATS & Builder',
    badge: 'Score → Fix → Export',
    badgeClass: 'bg-emerald-50/90 text-emerald-700 border-emerald-200',
    titleGradient: 'from-emerald-600 to-teal-500',
    title: 'Audit Against Any Job Description & Export ATS Templates.',
    desc: 'Check your ATS score via direct upload or any saved resume. See strengths, weaknesses, and missing keywords instantly—then click Improvements to pre-fill the Resume Builder with Fresher, Engineering, or Executive templates and export PDF/DOCX versions.',
    image:
      'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1000&q=80',
    imageAlt: 'ATS analytics dashboard and resume optimization metrics',
    highlights: [
      'Detailed ATS score with missing keyword detection & actionable fixes',
      'One-click pre-fill from ATS audit or Profile straight into Resume Builder',
      'Save versioned drafts (v1, v2, v3) and send built resumes directly to Resumes page',
    ],
    metricTitle: 'ATS Templates',
    metricValue: 'PDF + DOCX Ready',
    icon: AtsBuilderColorIcon,
  },
  {
    id: 'jobs',
    tabLabel: '3. Jobs & Cover Letters',
    badge: '1,500+ Verified Roles',
    badgeClass: 'bg-violet-50/90 text-violet-700 border-violet-200',
    titleGradient: 'from-indigo-600 to-violet-600',
    title: 'Smart Internship & Graduate Matching with Fresh Cover Letters.',
    desc: 'Browse 1,500+ Internships, Graduate Jobs, and Post-Graduate Roles across 178 companies. Every card shows your real-time skill match %, green matched skills, and red missed skills. Generate a fresh, tailored cover letter on demand before submitting and tracking your application.',
    image:
      'https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=1000&q=80',
    imageAlt: 'Students and graduates collaborating in a bright modern office',
    highlights: [
      'Filter by Internships, Graduate Jobs, PG Roles, Remote/Hybrid & Stipend',
      'Fresh non-stored AI cover letter generator with PDF/DOCX download',
      'Live Applications tracker (Pending, Accepted, Rejected, Withdrawn) + Saved sync',
    ],
    metricTitle: 'Verified Catalog',
    metricValue: '1,500+ Openings',
    icon: BriefcaseColorIcon,
  },
  {
    id: 'prep',
    tabLabel: '4. Skill Gap & Interviews',
    badge: 'Learn → Verify → Ace',
    badgeClass: 'bg-amber-50/90 text-amber-700 border-amber-200',
    titleGradient: 'from-amber-500 to-rose-500',
    title: 'Close Skill Gaps with Exams & Practice with AI Coaches.',
    desc: 'See your exact Skill Readiness % vs. missed high-demand skills. Complete 5-step free learning checklists to unlock Skill Exams (passing ≥ 70% verifies the skill onto your profile). Practice Mock & Voice Interviews graded on keywords + English clarity, or upload study PDFs in Prep Chat.',
    image:
      'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=1000&q=80',
    imageAlt: 'Candidate preparing for an online technical and HR interview',
    highlights: [
      'Free curated learning roadmaps that unlock Skill Verification Exams',
      'Practice, Mock & Voice Interviews with keyword + English clarity grading',
      'Isolated Preparation Chat sessions grounded on your uploaded PDFs and notes',
    ],
    metricTitle: 'Interview Modes',
    metricValue: 'Practice • Mock • Voice',
    icon: PrepAgentColorIcon,
  },
];

const ALL_MODULES_BENTO = [
  {
    icon: ResumeColorIcon,
    title: '5-Step Resume Analyzer',
    accent: 'text-blue-700',
    desc: 'Live extraction progress with green/red step nodes that unlocks your full career workspace.',
  },
  {
    icon: ProfileColorIcon,
    title: 'Unified Smart Profile',
    accent: 'text-indigo-700',
    desc: 'Synced avatar, skill tags, ring completion meter, and editable resume & custom sections.',
  },
  {
    icon: AtsBuilderColorIcon,
    title: 'ATS Audit & Builder',
    accent: 'text-emerald-700',
    desc: 'Score resumes against job descriptions, apply AI improvements, and export PDF/DOCX.',
  },
  {
    icon: BriefcaseColorIcon,
    title: '1,500+ Matched Roles',
    accent: 'text-sky-700',
    desc: 'Internships, Graduate & PG jobs across 178 companies ranked dynamically by your skills.',
  },
  {
    icon: SavedBookmarkColorIcon,
    title: 'Saved & Applications',
    accent: 'text-amber-700',
    desc: 'Bookmark roles, attach fresh cover letters, and track Pending, Accepted, or Withdrawn statuses.',
  },
  {
    icon: SkillGapColorIcon,
    title: 'Skill Gap & Exams',
    accent: 'text-violet-700',
    desc: 'Close missing skills with 5-step free checklists and verify them via Skill Exams.',
  },
  {
    icon: PrepAgentColorIcon,
    title: 'Mock & Voice Agent',
    accent: 'text-purple-700',
    desc: 'Non-repeating interview questions graded on technical keywords and English clarity.',
  },
  {
    icon: PrepChatColorIcon,
    title: 'Doc Chat & AI Assistant',
    accent: 'text-cyan-700',
    desc: 'Study from uploaded PDFs in Prep Chat + 24/7 Floating Copilot with live workspace awareness.',
  },
];

const WORKSPACE_JOURNEY = [
  {
    step: 'Step 1',
    title: 'Create Account & Explore Immediately',
    desc: 'Register in seconds to browse all 1,500+ internships and graduate jobs, build a resume from scratch, or run an instant ATS check.',
    color: 'text-blue-700 bg-blue-50/90 border-blue-200',
  },
  {
    step: 'Step 2',
    title: 'Analyze Your Resume with Live 5-Step AI',
    desc: 'Upload your PDF, DOCX, or TXT resume and click Analyze. Your skills, education, projects, and photo sync automatically to your Profile.',
    color: 'text-indigo-700 bg-indigo-50/90 border-indigo-200',
  },
  {
    step: 'Step 3',
    title: 'Unlock All 11 Main Workspace Modules',
    desc: 'Instantly unlock personalized skill-match percentages, Saved Internships, Cover Letter & Application Tracking, Skill Gap Exams, Mock/Voice Interviews, and Prep Chat.',
    color: 'text-emerald-700 bg-emerald-50/90 border-emerald-200',
  },
];

const COMPARISON_ROWS = [
  {
    stage: 'Resume → Profile & Matching',
    others: 'Manual copy-pasting across 4 different websites',
    ours: 'One 5-step AI scan syncs profile, photo, skills & match % instantly',
  },
  {
    stage: 'ATS Score → Resume Editing',
    others: 'Static score with no builder or template export',
    ours: 'One-click Improvements pre-fills multi-template PDF/DOCX Builder',
  },
  {
    stage: 'Cover Letters & Tracking',
    others: 'Generic templates & messy personal spreadsheets',
    ours: 'Fresh role-tailored cover letters + live status & withdrawal tracker',
  },
  {
    stage: 'Skill Gaps & Interview Prep',
    others: 'Unstructured videos & ungraded interview questions',
    ours: 'Curated checklists + Skill Exams + Keyword & English Clarity grading',
  },
];

const FAQ_ITEMS = [
  {
    q: 'What resume file formats does InternMatch AI support?',
    a: 'You can upload PDF, DOCX, or TXT resumes—including both single-column and multi-column layouts. If you do not have a resume yet, you can build one from scratch inside the ATS & Resume Builder and export it directly to your Resumes page.',
  },
  {
    q: 'Why are some features locked until I analyze my resume?',
    a: 'Personalized match percentages, Skill Gap analysis, tailored Cover Letters, and profile-grounded Interview Prep all rely on your extracted skills and background. Analyzing your first resume takes a few seconds and immediately unlocks all 11 workspace modules.',
  },
  {
    q: 'How does the Skill Gap Verification Exam work?',
    a: 'For every high-demand skill missing from your profile, InternMatch AI generates a 5-step learning checklist with free official resources. Once you complete all 5 steps (100%), the Skill Exam unlocks. Scoring 70% or higher automatically verifies the skill and adds it to your Profile.',
  },
  {
    q: 'Is my resume, application history, and chat data private?',
    a: 'Yes. Every user account is strictly isolated at the database and file-storage level with automatic inactivity session protection. Your uploaded resumes, profile photo, applications, and Preparation Chat documents are accessible only to your authenticated session.',
  },
];

export default function LandingPage() {
  const { user, loading } = useAuth();
  const [hoveredNav, setHoveredNav] = useState('overview');
  const [activeSide, setActiveSide] = useState('overview');
  const [activeModuleIdx, setActiveModuleIdx] = useState(0);
  const [openFaq, setOpenFaq] = useState(0);

  // Smooth Scrollspy: sync active liquid bubble in Navbar & Floating Dock while scrolling
  useEffect(() => {
    const ids = NAV_LINKS.map((n) => n.id);
    const handleScroll = () => {
      const scrollPos = window.scrollY + 200;
      for (let i = ids.length - 1; i >= 0; i--) {
        const el = document.getElementById(ids[i]);
        if (el && el.offsetTop <= scrollPos) {
          setActiveSide(ids[i]);
          setHoveredNav(ids[i]);
          break;
        }
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  const currentModule = MODULE_SHOWCASE[activeModuleIdx];
  const CurrentModuleIcon = currentModule.icon;

  return (
    <div className="lp27-root flex flex-col">
      {/* Ambient Refractive Backdrop */}
      <div className="lp27-bg-mesh" />
      <div className="lp27-orb lp27-orb-1" />
      <div className="lp27-orb lp27-orb-2" />
      <div className="lp27-orb lp27-orb-3" />

      {/* FIXED LIQUID GLASS TOP NAVBAR */}
      <header className="fixed top-0 left-0 right-0 z-50 px-3 sm:px-8 pt-3 sm:pt-4">
        <nav className="max-w-7xl mx-auto ios-glass-bar rounded-full px-3.5 sm:px-6 py-2 flex items-center justify-between gap-2 sm:gap-4">
          <Link to="/" className="flex items-center shrink-0 focus:outline-none">
            <BrandLogo className="h-9 sm:h-11 w-auto object-contain" />
          </Link>

          {/* Frosted Bubble Nav Track */}
          <div
            className="hidden lg:flex items-center gap-1 p-1 rounded-full bg-white/45 backdrop-blur-xl border border-white/95 shadow-inner"
            onMouseLeave={() => setHoveredNav(activeSide)}
          >
            {NAV_LINKS.map((item) => {
              const isActive = hoveredNav === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  onMouseEnter={() => setHoveredNav(item.id)}
                  onClick={() => {
                    setActiveSide(item.id);
                    setHoveredNav(item.id);
                  }}
                  className={`relative px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold transition-colors ${
                    isActive ? 'text-blue-800' : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="ios-nav-bubble"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-full ios-liquid-bubble -z-10"
                    />
                  )}
                  {item.label}
                </a>
              );
            })}
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <Link
              to="/login"
              className="ios-btn-white px-3.5 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-bold"
            >
              Log In
            </Link>
            <Link
              to="/register"
              className="ios-btn-primary px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-bold"
            >
              Sign Up Free
            </Link>
          </div>
        </nav>
      </header>

      {/* FLOATING RIGHT-SIDE LIQUID GLASS QUICK-JUMP CAPSULE DOCK (Tablet, Laptop & Desktop) */}
      <aside
        aria-label="Quick Section Navigation"
        className="hidden sm:flex fixed right-3 md:right-5 top-1/2 -translate-y-1/2 z-40 ios-floating-dock rounded-full p-1.5 md:p-2 flex-col gap-1.5"
      >
        {SIDEBAR_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const isSelected = activeSide === sec.id;
          return (
            <a
              key={sec.id}
              href={sec.href}
              title={sec.label}
              aria-label={sec.label}
              onClick={() => {
                setActiveSide(sec.id);
                setHoveredNav(sec.id);
              }}
              className="relative w-10 h-10 md:w-11 md:h-11 rounded-full flex items-center justify-center transition group"
            >
              {isSelected && (
                <motion.span
                  layoutId="ios-sidebar-bubble"
                  transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                  className="absolute inset-0 rounded-full ios-liquid-bubble -z-10"
                />
              )}
              <Icon className="w-5 h-5 relative z-10 transition-transform group-hover:scale-110" />
            </a>
          );
        })}
      </aside>

      {/* FLOATING BOTTOM LIQUID GLASS QUICK-JUMP CAPSULE DOCK (Mobile Phones < 640px) */}
      <nav
        aria-label="Mobile Section Navigation"
        style={{ bottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        className="flex sm:hidden fixed left-1/2 -translate-x-1/2 z-40 ios-floating-dock rounded-full px-2.5 py-1.5 items-center gap-1.5 shadow-lg"
      >
        {SIDEBAR_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const isSelected = activeSide === sec.id;
          return (
            <a
              key={sec.id}
              href={sec.href}
              title={sec.label}
              aria-label={sec.label}
              onClick={() => {
                setActiveSide(sec.id);
                setHoveredNav(sec.id);
              }}
              className="relative w-10 h-10 rounded-full flex items-center justify-center transition"
            >
              {isSelected && (
                <motion.span
                  layoutId="ios-mobile-dock-bubble"
                  transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                  className="absolute inset-0 rounded-full ios-liquid-bubble -z-10"
                />
              )}
              <Icon className="w-5 h-5 relative z-10" />
            </a>
          );
        })}
      </nav>

      {/* MAIN CONTENT */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-8 sm:pr-20 lg:pr-24 pt-24 sm:pt-28 pb-28 sm:pb-24 space-y-20 sm:space-y-24">
        {/* SECTION 1: HERO */}
        <section id="overview" className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center scroll-mt-28">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full ios-glass-bar text-xs font-extrabold">
              <SparklesColorIcon className="w-4 h-4 shrink-0" />
              <span className="bg-gradient-to-r from-blue-700 via-sky-600 to-violet-700 bg-clip-text text-transparent">
                All-in-One AI Career Platform for Students, Graduates & PG
              </span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-[3.35rem] font-extrabold tracking-tight text-slate-950 leading-[1.1]">
              Find,{' '}
              <span className="bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500 bg-clip-text text-transparent">
                Match, Prepare & Apply
              </span>{' '}
              for Internships &{' '}
              <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-500 bg-clip-text text-transparent">
                Graduate Roles
              </span>{' '}
              in One Place.
            </h1>

            <p className="text-sm sm:text-base text-slate-700 font-medium leading-relaxed">
              <strong className="text-blue-800">InternMatch AI</strong> brings your entire job
              search into one connected career workspace. Upload your resume once to unlock{' '}
              <span className="font-bold text-emerald-700">1,500+ verified opportunities</span>,{' '}
              <span className="font-bold text-indigo-700">ATS audits & resume templates</span>,{' '}
              <span className="font-bold text-sky-700">tailored cover letters</span>,{' '}
              <span className="font-bold text-violet-700">skill verification exams</span>, and{' '}
              <span className="font-bold text-amber-700">AI Mock & Voice Interviews</span>.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                to="/register"
                className="ios-btn-primary px-7 py-3.5 rounded-full text-sm font-bold"
              >
                Create Free Account →
              </Link>
              <a
                href="#inside-app"
                className="ios-btn-white px-6 py-3.5 rounded-full text-sm font-bold"
              >
                Explore Inside the App
              </a>
            </div>

            {/* Frosted Liquid Glass Platform Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              {[
                { val: '1,500+', lbl: 'Verified Roles', grad: 'from-blue-600 to-sky-500' },
                { val: '178', lbl: 'Hiring Companies', grad: 'from-emerald-600 to-teal-500' },
                { val: '11', lbl: 'Connected Modules', grad: 'from-indigo-600 to-violet-600' },
                { val: '100%', lbl: 'Private & Isolated', grad: 'from-amber-500 to-rose-500' },
              ].map((stat) => (
                <div key={stat.lbl} className="ios-glass-card rounded-2xl p-3.5 text-center">
                  <div
                    className={`text-2xl font-extrabold bg-gradient-to-r ${stat.grad} bg-clip-text text-transparent`}
                  >
                    {stat.val}
                  </div>
                  <div className="text-[11px] font-bold text-slate-700 mt-0.5">{stat.lbl}</div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Right: Real Photography + Frosted Liquid Glass Floating Badges */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="lg:col-span-6 relative"
          >
            <div className="ios-glass-card rounded-[2.2rem] p-3.5">
              <div className="relative rounded-[1.6rem] overflow-hidden aspect-[4/3]">
                <img
                  src="https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1000&q=80"
                  alt="Students preparing resumes and applying for internships together"
                  className="w-full h-full object-cover ios-img-zoom"
                />

                <div className="absolute top-3.5 left-3.5 ios-float-badge rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50/90 border border-emerald-200 flex items-center justify-center shrink-0">
                    <AtsBuilderColorIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-emerald-700">
                      ATS Score Ready
                    </div>
                    <div className="text-xs font-extrabold text-slate-950">92% Match • PDF/DOCX</div>
                  </div>
                </div>

                <div className="absolute bottom-3.5 right-3.5 ios-float-badge rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-blue-50/90 border border-blue-200 flex items-center justify-center shrink-0">
                    <ApplicationsColorIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-blue-700">
                      Cover Letter Attached
                    </div>
                    <div className="text-xs font-extrabold text-slate-950">
                      1-Click Tracked Apply
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        {/* SECTION 2: WHO INTERNMATCH AI IS BUILT FOR */}
        <section id="tracks" className="space-y-8 scroll-mt-28">
          <div className="text-center max-w-3xl mx-auto">
            <span className="inline-block px-3.5 py-1 rounded-full bg-white/75 backdrop-blur-xl border border-white text-xs font-extrabold text-blue-700 shadow-2xs">
              Built for Every Academic & Career Stage
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950 mt-3">
              Tailored Pathways for{' '}
              <span className="bg-gradient-to-r from-blue-600 via-emerald-500 to-violet-600 bg-clip-text text-transparent">
                Students, Graduates & Post-Graduates
              </span>
            </h2>
            <p className="text-sm sm:text-base text-slate-700 font-medium mt-2">
              Whether you are applying for your first summer internship or a specialized full-time
              role, InternMatch AI adapts its templates, matching engine, and interview rounds to you.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {CAREER_TRACKS.map((track, idx) => (
              <motion.div
                key={track.badge}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.08 }}
                className="ios-glass-card rounded-[2rem] p-6 sm:p-7 flex flex-col justify-between space-y-5"
              >
                <div className="space-y-3">
                  <span
                    className={`inline-block px-3 py-1 rounded-full border text-[11px] font-extrabold ${track.badgeClass}`}
                  >
                    {track.badge}
                  </span>
                  <h3
                    className={`text-xl font-extrabold bg-gradient-to-r ${track.accent} bg-clip-text text-transparent`}
                  >
                    {track.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
                    {track.desc}
                  </p>
                </div>

                <ul className="space-y-2 pt-3 border-t border-white/80">
                  {track.points.map((pt) => (
                    <li
                      key={pt}
                      className="flex items-start gap-2 text-xs font-semibold text-slate-800"
                    >
                      <span className="text-emerald-600 font-extrabold mt-0.5">✓</span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>
        </section>

        {/* SECTION 3: INTERACTIVE INSIDE-THE-APP TOUR */}
        <section id="inside-app" className="space-y-8 scroll-mt-28">
          <div className="text-center max-w-3xl mx-auto">
            <span className="inline-block px-3.5 py-1 rounded-full bg-white/75 backdrop-blur-xl border border-white text-xs font-extrabold text-blue-700 shadow-2xs">
              Complete Inside Look — Before You Even Sign Up
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950 mt-3">
              See{' '}
              <span className="bg-gradient-to-r from-blue-600 via-sky-500 to-emerald-500 bg-clip-text text-transparent">
                Everything Happening
              </span>{' '}
              Inside InternMatch AI
            </h2>
            <p className="text-sm sm:text-base text-slate-700 font-medium mt-2">
              Click each stage below to explore how your resume flows through our connected modules.
            </p>
          </div>

          <div className="flex justify-center">
            <div className="inline-flex flex-wrap justify-center gap-1.5 p-1.5 rounded-full ios-glass-bar">
              {MODULE_SHOWCASE.map((mod, idx) => {
                const isSelected = activeModuleIdx === idx;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => setActiveModuleIdx(idx)}
                    className={`relative px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      isSelected ? 'text-blue-800' : 'text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="ios-module-bubble"
                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                        className="absolute inset-0 rounded-full ios-liquid-bubble -z-10"
                      />
                    )}
                    {mod.tabLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={currentModule.id}
              initial={{ opacity: 0, y: 14, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.99 }}
              transition={{ duration: 0.28 }}
              className="ios-glass-card rounded-[2.2rem] p-6 sm:p-9 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
            >
              <div className="lg:col-span-6 space-y-5">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-white/85 backdrop-blur-xl border border-white shadow-2xs flex items-center justify-center shrink-0">
                    <CurrentModuleIcon className="w-6 h-6" />
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full border text-xs font-extrabold ${currentModule.badgeClass}`}
                  >
                    {currentModule.badge}
                  </span>
                </div>

                <h3
                  className={`text-2xl sm:text-3xl font-extrabold bg-gradient-to-r ${currentModule.titleGradient} bg-clip-text text-transparent leading-snug`}
                >
                  {currentModule.title}
                </h3>

                <p className="text-sm sm:text-base text-slate-700 font-medium leading-relaxed">
                  {currentModule.desc}
                </p>

                <ul className="space-y-2.5 pt-1">
                  {currentModule.highlights.map((pt) => (
                    <li
                      key={pt}
                      className="flex items-start gap-2.5 text-xs sm:text-sm font-semibold text-slate-800"
                    >
                      <span className="w-5 h-5 rounded-full bg-emerald-100/90 text-emerald-700 flex items-center justify-center text-[11px] font-extrabold shrink-0 mt-0.5">
                        ✓
                      </span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-6 relative">
                <div className="rounded-[1.75rem] overflow-hidden border-2 border-white shadow-md aspect-[16/10] relative">
                  <img
                    src={currentModule.image}
                    alt={currentModule.imageAlt}
                    className="w-full h-full object-cover ios-img-zoom"
                  />
                  <div className="absolute bottom-3 left-3 ios-float-badge rounded-2xl px-4 py-2">
                    <div className="text-[10px] font-bold uppercase text-blue-700">
                      {currentModule.metricTitle}
                    </div>
                    <div className="text-xs font-extrabold text-slate-950">
                      {currentModule.metricValue}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </section>

        {/* SECTION 4: HOW YOUR WORKSPACE UNLOCKS + ALL CONNECTED MODULES */}
        <section id="modules" className="space-y-12 scroll-mt-28">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950">
              Every Tool You Need,{' '}
              <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-pink-500 bg-clip-text text-transparent">
                Working Together
              </span>
            </h2>
            <p className="text-sm sm:text-base text-slate-700 font-medium mt-2">
              Real-time database notifications, strict per-user data isolation, and a 24/7 Floating
              AI Copilot with live access to your workspace.
            </p>
          </div>

          {/* 3-Step Workspace Progression */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {WORKSPACE_JOURNEY.map((j) => (
              <div key={j.step} className="ios-glass-card rounded-[2rem] p-6 space-y-2.5">
                <span
                  className={`inline-block px-3 py-1 rounded-full border text-xs font-extrabold ${j.color}`}
                >
                  {j.step}
                </span>
                <h3 className="text-base font-extrabold text-slate-950">{j.title}</h3>
                <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
                  {j.desc}
                </p>
              </div>
            ))}
          </div>

          {/* 8 Core Module Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {ALL_MODULES_BENTO.map((card, idx) => {
              const Icon = card.icon;
              return (
                <motion.div
                  key={card.title}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: idx * 0.05 }}
                  className="ios-glass-card rounded-[2rem] p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="w-12 h-12 rounded-2xl bg-white/85 backdrop-blur-xl border border-white shadow-2xs flex items-center justify-center mb-4">
                      <Icon className="w-6 h-6" />
                    </div>
                    <h3 className={`text-base font-extrabold ${card.accent}`}>{card.title}</h3>
                    <p className="text-xs sm:text-sm text-slate-700 font-medium mt-2 leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* SECTION 5: WHY ONLY INTERNMATCH AI */}
        <section id="why-us" className="space-y-8 scroll-mt-28">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950">
              Why Students Choose{' '}
              <span className="bg-gradient-to-r from-blue-600 to-emerald-500 bg-clip-text text-transparent">
                InternMatch AI Only
              </span>
            </h2>
            <p className="text-sm sm:text-base text-slate-700 font-medium mt-2">
              Stop switching tabs between disconnected tools—keep your entire career search unified.
            </p>
          </div>

          <div className="ios-glass-card rounded-[2.2rem] overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-3 bg-white/65 backdrop-blur-2xl border-b border-white/90 px-6 py-4 text-xs font-extrabold uppercase tracking-wider text-slate-600">
              <div>Career Stage</div>
              <div>Separate Disconnected Apps</div>
              <div className="text-blue-700">InternMatch AI Workspace</div>
            </div>
            <div className="divide-y divide-white/80">
              {COMPARISON_ROWS.map((row) => (
                <div
                  key={row.stage}
                  className="grid grid-cols-1 md:grid-cols-3 gap-3 px-6 py-4 text-xs sm:text-sm items-center hover:bg-white/45 transition"
                >
                  <div className="font-extrabold text-slate-950">{row.stage}</div>
                  <div className="text-slate-600 font-medium">{row.others}</div>
                  <div className="font-bold text-blue-900 bg-white/75 backdrop-blur-xl border border-white rounded-xl px-3.5 py-2 shadow-2xs">
                    ✓ {row.ours}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 6: FREQUENTLY ASKED QUESTIONS + FINAL CTA */}
        <section id="faq" className="space-y-10 scroll-mt-28">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950">
              Frequently Asked{' '}
              <span className="bg-gradient-to-r from-blue-600 to-violet-600 bg-clip-text text-transparent">
                Questions
              </span>
            </h2>
            <p className="text-sm sm:text-base text-slate-700 font-medium mt-2">
              Everything you need to know before creating your InternMatch AI account.
            </p>
          </div>

          <div className="max-w-3xl mx-auto space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="ios-glass-card rounded-2xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-bold text-slate-950">{item.q}</span>
                    <span className="w-7 h-7 rounded-full bg-white/85 border border-white text-blue-700 font-extrabold flex items-center justify-center shrink-0 shadow-2xs">
                      {isOpen ? '−' : '+'}
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="px-6 pb-5 text-xs sm:text-sm text-slate-700 font-medium leading-relaxed border-t border-white/80 pt-3"
                      >
                        {item.a}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>

          {/* Final Call-to-Action Banner */}
          <div className="ios-glass-card rounded-[2.2rem] p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-xl">
              <h3 className="text-2xl sm:text-3xl font-extrabold bg-gradient-to-r from-blue-700 via-sky-500 to-violet-600 bg-clip-text text-transparent">
                Ready to Launch Your Career in One Place?
              </h3>
              <p className="text-sm text-slate-700 font-medium mt-2">
                Create your free student account in 30 seconds, analyze your resume, and unlock
                personalized matches immediately.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/login"
                className="ios-btn-white px-6 py-3.5 rounded-full text-sm font-bold"
              >
                Log In
              </Link>
              <Link
                to="/register"
                className="ios-btn-primary px-7 py-3.5 rounded-full text-sm font-bold"
              >
                Start Free Now →
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* LIQUID GLASS MULTI-COLUMN COMPANY FOOTER */}
      <footer className="px-4 sm:px-8 pb-24 sm:pb-8">
        <div className="max-w-7xl mx-auto ios-glass-bar rounded-[2.2rem] p-8 sm:p-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-8 border-b border-white/80">
            {/* Column 1: Brand */}
            <div className="space-y-3">
              <BrandLogo className="h-10 w-auto object-contain" />
              <p className="text-xs text-slate-700 font-medium leading-relaxed">
                InternMatch AI is an all-in-one career intelligence platform helping students,
                graduates, and post-graduates optimize resumes, match with verified roles, and ace
                interviews.
              </p>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50/90 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>AI Career Engine Active</span>
              </div>
            </div>

            {/* Column 2: Platform */}
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-blue-700 mb-3">
                Platform
              </h4>
              <ul className="space-y-2 text-xs font-semibold text-slate-700">
                <li>
                  <a href="#overview" className="hover:text-blue-700 transition">
                    Overview & Vision
                  </a>
                </li>
                <li>
                  <a href="#tracks" className="hover:text-blue-700 transition">
                    Career Tracks (UG / Grad / PG)
                  </a>
                </li>
                <li>
                  <a href="#inside-app" className="hover:text-blue-700 transition">
                    Interactive App Tour
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-blue-700 transition">
                    Frequently Asked Questions
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 3: Core Modules */}
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-indigo-700 mb-3">
                Core Modules
              </h4>
              <ul className="space-y-2 text-xs font-semibold text-slate-700">
                <li>
                  <Link to="/register" className="hover:text-blue-700 transition">
                    5-Step Resume Analyzer
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-blue-700 transition">
                    ATS Score & Resume Builder
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-blue-700 transition">
                    1,500+ Internships & Jobs
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-blue-700 transition">
                    Skill Gap & Interview Agent
                  </Link>
                </li>
              </ul>
            </div>

            {/* Column 4: Get Started */}
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-violet-700 mb-3">
                Get Started
              </h4>
              <ul className="space-y-2 text-xs font-semibold text-slate-700">
                <li>
                  <Link to="/register" className="hover:text-blue-700 transition">
                    Create Free Account
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="hover:text-blue-700 transition">
                    Student Sign In
                  </Link>
                </li>
                <li>
                  <Link to="/forgot-password" className="hover:text-blue-700 transition">
                    Reset Password
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 font-semibold">
            <span>© 2026 InternMatch AI. All rights reserved.</span>
            <div className="flex items-center gap-5">
              <span>Zero-Leak Per-User Isolation</span>
              <span>•</span>
              <span>Find • Match • Apply • Grow</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}