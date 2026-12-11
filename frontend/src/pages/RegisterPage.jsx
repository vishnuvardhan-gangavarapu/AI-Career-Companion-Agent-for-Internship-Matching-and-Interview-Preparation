import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import '../styles/RegisterPage.css';
import api, { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import BrandLogo from '../components/BrandLogo';
import PasswordStrengthBar, { validatePassword } from '../components/PasswordStrengthBar';
import {
  AtsBuilderColorIcon,
  BriefcaseColorIcon,
  PrepAgentColorIcon,
  ResumeColorIcon,
  SkillGapColorIcon,
  SparklesColorIcon,
} from '../components/ColoredIcons';

const OAUTH_LINKS = {
  google: '',
  github: '',
  linkedin: '',
};

const ONBOARDING_BENEFITS = [
  {
    icon: ResumeColorIcon,
    step: '01',
    title: 'Instant 5-Step Resume AI',
    desc: 'Upload PDF, DOCX, or TXT to auto-fill your entire Career Profile.',
  },
  {
    icon: BriefcaseColorIcon,
    step: '02',
    title: '1,500+ Matched Openings',
    desc: 'Internships, Graduate & PG roles ranked by your extracted skills.',
  },
  {
    icon: SkillGapColorIcon,
    step: '03',
    title: 'Skill Exams & Prep Agent',
    desc: 'Verify new skills via exams and practice Mock & Voice interviews.',
  },
];

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
      <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12S6.7 21.6 12 21.6c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12z" />
      <path fill="#34A853" d="M3.5 7.3l3.2 2.3C7.6 7.6 9.6 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 8.2 2.4 4.9 4.5 3.5 7.3z" />
      <path fill="#FBBC05" d="M12 21.6c2.5 0 4.6-.8 6.2-2.3l-2.9-2.4c-.8.6-1.8 1-3.3 1-2.5 0-4.6-1.7-5.3-4l-3.2 2.5C5 19.4 8.2 21.6 12 21.6z" />
      <path fill="#4285F4" d="M21.5 13H12v3.9h5.4c-.3 1.2-1 2.2-2.1 2.9l2.9 2.4c1.7-1.6 2.8-4 2.8-7.1 0-.7-.1-1.4-.2-2.1z" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 fill-slate-900">
      <path d="M12 2C6.48 2 2 6.58 2 12.22c0 4.51 2.87 8.33 6.84 9.68.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.9 1.57 2.36 1.12 2.94.86.09-.67.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.27 2.75 1.05A9.38 9.38 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.81-4.57 5.06.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.6.69.49A10.22 10.22 0 0 0 22 12.22C22 6.58 17.52 2 12 2z" />
    </svg>
  );
}

function LinkedInIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 fill-[#0A66C2]">
      <path d="M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19M8.34 17.34V10.17H5.96V17.34H8.34M7.15 9.19A1.38 1.38 0 1 0 7.15 6.43A1.38 1.38 0 0 0 7.15 9.19M18.04 17.34V13.4C18.04 11.29 16.91 10.31 15.41 10.31C14.2 10.31 13.65 10.97 13.35 11.44V10.17H10.98C11.01 10.84 10.98 17.34 10.98 17.34H13.35V13.33C13.35 13.11 13.37 12.9 13.43 12.75C13.6 12.32 13.99 11.88 14.65 11.88C15.51 11.88 15.86 12.54 15.86 13.5V17.34H18.04Z" />
    </svg>
  );
}

const SOCIAL_PROVIDERS = [
  { key: 'google', label: 'Google', Icon: GoogleIcon },
  { key: 'github', label: 'GitHub', Icon: GitHubIcon },
  { key: 'linkedin', label: 'LinkedIn', Icon: LinkedInIcon },
];

export default function RegisterPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    confirm_password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [socialNotice, setSocialNotice] = useState('');
  const [createdSuccess, setCreatedSuccess] = useState(false);

  const [activeNavBubble, setActiveNavBubble] = useState('home');
  const [activeSocialBubble, setActiveSocialBubble] = useState('google');

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (error) setError('');
  };

  const handleSocialClick = (providerKey, providerLabel) => {
    setActiveSocialBubble(providerKey);
    const targetUrl = OAUTH_LINKS[providerKey];
    if (targetUrl) {
      window.location.href = targetUrl;
      return;
    }
    setSocialNotice(`${providerLabel} Sign-Up link is ready to be connected in OAUTH_LINKS.`);
    setTimeout(() => setSocialNotice(''), 4000);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const passwordCheck = validatePassword(form.password);
    if (!passwordCheck.isValid) {
      setError(passwordCheck.message);
      return;
    }

    if (form.password !== form.confirm_password) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await api.post('/api/auth/register', {
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        password: form.password,
        confirm_password: form.confirm_password,
      });

      setCreatedSuccess(true);
      setTimeout(() => {
        navigate('/login', {
          replace: true,
          state: {
            registeredEmail: form.email.trim(),
            successMsg: 'Account created successfully! Please sign in with your credentials.',
          },
        });
      }, 750);
    } catch (err) {
      setError(extractErrorMessage(err, 'Registration failed. Please check your details.'));
      setSubmitting(false);
    }
  };

  return (
    <div className="reg-root flex flex-col">
      {/* Multi-Tone Refractive Backdrop */}
      <div className="reg-mesh" />
      <div className="reg-ribbon reg-ribbon-1" />
      <div className="reg-ribbon reg-ribbon-2" />

      {/* FIXED Pure Liquid Glass Header with Sliding Liquid Bubble */}
      <header className="fixed top-0 left-0 right-0 w-full px-4 sm:px-8 pt-3.5 z-50">
        <motion.div
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          className="max-w-6xl mx-auto reg-topbar rounded-full px-4 sm:px-6 py-2 flex items-center justify-between gap-4"
        >
          <Link to="/" className="flex items-center shrink-0 hover:scale-[1.02] transition-transform cursor-pointer">
            <BrandLogo className="h-9 sm:h-10 w-auto object-contain" />
          </Link>

          <div className="flex items-center gap-1 p-1 rounded-full reg-bubble-track">
            <Link
              to="/"
              onMouseEnter={() => setActiveNavBubble('home')}
              onClick={() => setActiveNavBubble('home')}
              className={`relative px-4 py-1.5 rounded-full text-xs font-extrabold transition-colors cursor-pointer ${
                activeNavBubble === 'home' ? 'text-blue-800' : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              {activeNavBubble === 'home' && (
                <motion.span
                  layoutId="reg-nav-bubble"
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  className="absolute inset-0 rounded-full reg-liquid-bubble -z-10"
                />
              )}
              ← Back to Home
            </Link>

            <Link
              to="/login"
              onMouseEnter={() => setActiveNavBubble('login')}
              onClick={() => setActiveNavBubble('login')}
              className={`relative px-4 py-1.5 rounded-full text-xs font-extrabold transition-colors cursor-pointer ${
                activeNavBubble === 'login' ? 'text-blue-800' : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              {activeNavBubble === 'login' && (
                <motion.span
                  layoutId="reg-nav-bubble"
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  className="absolute inset-0 rounded-full reg-liquid-bubble -z-10"
                />
              )}
              Log In
            </Link>
          </div>
        </motion.div>
      </header>

      {/* Main Split-Screen Pure Liquid Glass Registration Workspace */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-8 pt-24 pb-10 relative z-10">
        <div className="max-w-6xl w-full grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
          {/* LEFT PANEL: Pure Ultra-Frosted Liquid Glass Onboarding Showcase */}
          <motion.section
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="hidden lg:flex lg:col-span-6 reg-showcase-panel rounded-[2.2rem] p-7 xl:p-8 flex-col justify-between gap-6"
          >
            <div className="pointer-events-none absolute -top-20 -right-14 w-64 h-64 rounded-full bg-gradient-to-br from-sky-400/25 via-blue-500/15 to-emerald-400/25 blur-3xl" />

            <div className="relative z-10 space-y-4">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 backdrop-blur-xl border border-white text-emerald-700 text-xs font-extrabold shadow-2xs">
                <SparklesColorIcon className="w-4 h-4" />
                <span>Free Student, Graduate & PG Account</span>
              </div>

              <h2 className="text-3xl xl:text-4xl font-extrabold text-slate-950 leading-tight">
                Launch Your{' '}
                <span className="bg-gradient-to-r from-blue-600 via-sky-500 to-emerald-500 bg-clip-text text-transparent">
                  Offer-Ready Career
                </span>{' '}
                in 30 Seconds
              </h2>

              <p className="text-sm text-slate-700 font-medium leading-relaxed">
                Create your private InternMatch AI workspace to analyze resumes, build ATS-ready
                templates, apply with fresh cover letters, and master interviews.
              </p>

              {/* Career Photography + Frosted Liquid Glass Metric Badges */}
              <motion.div
                whileHover={{ scale: 1.012 }}
                transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                className="relative rounded-[1.75rem] overflow-hidden border-2 border-white shadow-lg aspect-[16/9]"
              >
                <img
                  src="https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1000&q=80"
                  alt="University students launching their career search"
                  className="w-full h-full object-cover"
                />

                <motion.div
                  whileHover={{ y: -2 }}
                  className="absolute top-3.5 left-3.5 reg-photo-badge rounded-2xl px-3.5 py-2 flex items-center gap-2.5"
                >
                  <div className="w-8 h-8 rounded-xl bg-blue-50/90 border border-blue-200 flex items-center justify-center">
                    <AtsBuilderColorIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-blue-700">
                      Zero Re-Typing
                    </div>
                    <div className="text-xs font-extrabold text-slate-950">
                      Auto-Synced Profile
                    </div>
                  </div>
                </motion.div>

                <motion.div
                  whileHover={{ y: -2 }}
                  className="absolute bottom-3.5 right-3.5 reg-photo-badge rounded-2xl px-3.5 py-2 flex items-center gap-2.5"
                >
                  <div className="w-8 h-8 rounded-xl bg-violet-50/90 border border-violet-200 flex items-center justify-center">
                    <PrepAgentColorIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-violet-700">
                      AI Career Coach
                    </div>
                    <div className="text-xs font-extrabold text-slate-950">
                      Mock • Voice • Exams
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            </div>

            {/* 3-Step Frosted Liquid Glass Onboarding Strip */}
            <div className="relative z-10 space-y-2.5">
              {ONBOARDING_BENEFITS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.step} className="reg-step-tile rounded-2xl p-3.5 flex items-center gap-3.5 group">
                    <div className="w-10 h-10 rounded-xl bg-white/85 border border-white shadow-2xs flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-slate-950">{item.title}</div>
                      <div className="text-[11px] text-slate-700 font-medium mt-0.5">{item.desc}</div>
                    </div>
                    <span className="text-[11px] font-extrabold text-blue-700 bg-white/85 border border-white px-2.5 py-1 rounded-full shrink-0 shadow-2xs">
                      {item.step}
                    </span>
                  </div>
                );
              })}
            </div>
          </motion.section>

          {/* RIGHT PANEL: Pure Ultra-Frosted Liquid Glass Sign-Up Card */}
          <motion.section
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="lg:col-span-6 reg-form-panel rounded-[2.2rem] p-7 sm:p-9 flex flex-col justify-center"
          >
            <div className="pointer-events-none absolute -bottom-16 -left-12 w-56 h-56 rounded-full bg-gradient-to-tr from-emerald-400/20 via-sky-300/20 to-violet-400/20 blur-3xl" />

            <div className="relative z-10">
              <div className="text-center mb-5">
                <div className="flex justify-center mb-3 lg:hidden">
                  <BrandLogo className="h-11 w-auto object-contain" />
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950">
                  Create{' '}
                  <span className="bg-gradient-to-r from-blue-600 via-sky-500 to-violet-600 bg-clip-text text-transparent">
                    Free Account
                  </span>
                </h1>
                <p className="text-xs sm:text-sm text-slate-700 font-medium mt-1">
                  Join InternMatch AI to unlock your personalized career workspace
                </p>
              </div>

              {/* Social Sign-Up Options with Sliding Liquid Glass Bubble */}
              <div className="grid grid-cols-3 gap-1 p-1.5 rounded-2xl reg-bubble-track mb-4">
                {SOCIAL_PROVIDERS.map(({ key, label, Icon }) => {
                  const isSelected = activeSocialBubble === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onMouseEnter={() => setActiveSocialBubble(key)}
                      onClick={() => handleSocialClick(key, label)}
                      className={`relative py-2.5 px-2 rounded-xl flex items-center justify-center gap-2 text-xs font-extrabold transition-colors cursor-pointer ${
                        isSelected ? 'text-blue-800' : 'text-slate-700 hover:text-slate-950'
                      }`}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="reg-social-bubble"
                          transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                          className="absolute inset-0 rounded-xl reg-liquid-bubble -z-10"
                        />
                      )}
                      <Icon />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <AnimatePresence>
                {socialNotice && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="mb-4 p-3 rounded-2xl bg-sky-50/85 backdrop-blur-xl border border-sky-200 text-sky-900 text-[11px] font-semibold text-center"
                  >
                    {socialNotice}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Divider */}
              <div className="relative my-3.5 flex items-center justify-center">
                <div className="w-full border-t border-white/85" />
                <span className="px-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 bg-white/80 backdrop-blur-xl border border-white rounded-full whitespace-nowrap">
                  or register with email
                </span>
                <div className="w-full border-t border-white/85" />
              </div>

              {error && (
                <div className="mb-4 p-3.5 rounded-2xl bg-rose-50/90 backdrop-blur-xl border border-rose-200 text-rose-800 text-xs font-bold">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={form.full_name}
                      onChange={(e) => handleChange('full_name', e.target.value)}
                      placeholder="Your full name"
                      className="w-full reg-input rounded-2xl px-4 py-2.5 text-sm font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                      Mobile Number
                    </label>
                    <input
                      type="tel"
                      value={form.phone}
                      onChange={(e) => handleChange('phone', e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full reg-input rounded-2xl px-4 py-2.5 text-sm font-semibold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => handleChange('email', e.target.value)}
                    placeholder="you@example.com"
                    className="w-full reg-input rounded-2xl px-4 py-2.5 text-sm font-semibold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-extrabold text-slate-800">Password</label>
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="text-xs font-extrabold text-blue-700 hover:text-blue-800 transition cursor-pointer"
                      >
                        {showPassword ? 'Hide' : 'Show'}
                      </button>
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={form.password}
                      onChange={(e) => handleChange('password', e.target.value)}
                      placeholder="Min. 8 characters"
                      className="w-full reg-input rounded-2xl px-4 py-2.5 text-sm font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                      Confirm Password
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={form.confirm_password}
                      onChange={(e) => handleChange('confirm_password', e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full reg-input rounded-2xl px-4 py-2.5 text-sm font-semibold"
                    />
                  </div>
                </div>

                <PasswordStrengthBar password={form.password} />

                <motion.button
                  whileTap={{ scale: 0.985 }}
                  type="submit"
                  disabled={submitting || createdSuccess}
                  className="w-full reg-submit-btn py-3.5 rounded-2xl text-sm font-extrabold mt-2 cursor-pointer"
                >
                  {createdSuccess
                    ? '✓ Account Created! Redirecting to Login...'
                    : submitting
                    ? 'Creating Account...'
                    : 'Create Free Account →'}
                </motion.button>
              </form>

              <div className="mt-5 pt-4 border-t border-white/80 text-center text-xs text-slate-700 font-semibold">
                Already have an InternMatch AI account?{' '}
                <Link to="/login" className="font-extrabold text-blue-700 hover:text-blue-800 hover:underline cursor-pointer">
                  Log In Here
                </Link>
              </div>
            </div>
          </motion.section>
        </div>
      </main>
    </div>
  );
}