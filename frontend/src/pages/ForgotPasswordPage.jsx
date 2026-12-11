import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import '../styles/ForgotPasswordPage.css';
import api, { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import BrandLogo from '../components/BrandLogo';
import PasswordStrengthBar, { validatePassword } from '../components/PasswordStrengthBar';
import {
  LockColorIcon,
  SettingsColorIcon,
  SparklesColorIcon,
} from '../components/ColoredIcons';

const RECOVERY_STEPS = [
  { num: 1, title: 'Verify Account', desc: 'Enter your registered InternMatch AI email or phone.' },
  { num: 2, title: 'Enter 6-Digit OTP', desc: 'Confirm the one-time verification code generated for you.' },
  { num: 3, title: 'Set New Password', desc: 'Create a strong 8+ character password to regain access.' },
];

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  const [step, setStep] = useState(1);
  const [identifier, setIdentifier] = useState('');
  const [resetId, setResetId] = useState(null);
  const [resetSessionToken, setResetSessionToken] = useState('');

  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [demoOtpHint, setDemoOtpHint] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [resetSuccess, setResetSuccess] = useState(false);

  const [activeNavBubble, setActiveNavBubble] = useState('login');
  const otpRefs = useRef([]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setInterval(() => {
      setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [resendTimer]);

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  const otpValue = otpDigits.join('');

  // Step 1: Send OTP -> POST /api/auth/forgot-password/send-otp
  const handleSendOtp = async (e) => {
    e?.preventDefault();
    if (!identifier.trim()) {
      setError('Please enter your registered email address or phone number.');
      return;
    }

    setSubmitting(true);
    setError('');
    setInfoMsg('');
    try {
      const { data } = await api.post('/api/auth/forgot-password/send-otp', {
        identifier: identifier.trim(),
      });
      setResetId(data?.reset_id ?? null);
      setDemoOtpHint(data?.demo_otp ? String(data.demo_otp) : '');
      setResendTimer(data?.resend_cooldown_seconds ?? 10);
      setInfoMsg(data?.message || 'OTP generated. Enter the 6-digit code below.');
      setOtpDigits(['', '', '', '', '', '']);
      setStep(2);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not find an account with that email or phone.'));
    } finally {
      setSubmitting(false);
    }
  };

  // Resend OTP -> POST /api/auth/forgot-password/resend-otp
  const handleResendOtp = async () => {
    if (!resetId || resendTimer > 0 || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const { data } = await api.post('/api/auth/forgot-password/resend-otp', {
        reset_id: resetId,
      });
      if (data?.demo_otp) setDemoOtpHint(String(data.demo_otp));
      setResendTimer(data?.resend_cooldown_seconds ?? 10);
      setInfoMsg(data?.message || 'A new OTP has been generated.');
      setOtpDigits(['', '', '', '', '', '']);
      otpRefs.current[0]?.focus();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to resend OTP right now.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpChange = (index, val) => {
    const clean = val.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (error) setError('');
    if (clean && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((ch, idx) => {
      next[idx] = ch;
    });
    setOtpDigits(next);
    otpRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  // Step 2: Validate OTP -> POST /api/auth/forgot-password/validate-otp
  const handleValidateOtp = async (e) => {
    e.preventDefault();
    if (otpValue.length < 6) {
      setError('Please enter the complete 6-digit OTP code.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const { data } = await api.post('/api/auth/forgot-password/validate-otp', {
        reset_id: resetId,
        otp_code: otpValue,
      });
      setResetSessionToken(data?.reset_session_token || '');
      setInfoMsg(data?.message || 'OTP verified! Create your new strong password below.');
      setStep(3);
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid or expired OTP code. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  // Step 3: Reset Password -> POST /api/auth/forgot-password/reset
  const handleResetPassword = async (e) => {
    e.preventDefault();

    const passwordCheck = validatePassword(newPassword);
    if (!passwordCheck.isValid) {
      setError(passwordCheck.message);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('New Password and Confirm Password do not match.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await api.post('/api/auth/forgot-password/reset', {
        reset_id: resetId,
        reset_session_token: resetSessionToken,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });

      setResetSuccess(true);
      setTimeout(() => {
        navigate('/login', {
          replace: true,
          state: {
            registeredEmail: identifier.includes('@') ? identifier.trim() : '',
            successMsg: 'Password updated successfully! Sign in with your new password.',
          },
        });
      }, 900);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not reset password. Please try again.'));
      setSubmitting(false);
    }
  };

  return (
    <div className="fp-root flex flex-col">
      {/* Multi-Tone Refractive Backdrop */}
      <div className="fp-mesh" />
      <div className="fp-ribbon fp-ribbon-1" />
      <div className="fp-ribbon fp-ribbon-2" />

      {/* FIXED Pure Liquid Glass Header with Sliding Liquid Bubble */}
      <header className="fixed top-0 left-0 right-0 w-full px-4 sm:px-8 pt-3.5 z-50">
        <motion.div
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          className="max-w-6xl mx-auto fp-topbar rounded-full px-4 sm:px-6 py-2 flex items-center justify-between gap-4"
        >
          <Link to="/" className="flex items-center shrink-0 hover:scale-[1.02] transition-transform">
            <BrandLogo className="h-9 sm:h-10 w-auto object-contain" />
          </Link>

          <div className="flex items-center gap-1 p-1 rounded-full fp-bubble-track">
            <Link
              to="/"
              onMouseEnter={() => setActiveNavBubble('home')}
              onClick={() => setActiveNavBubble('home')}
              className={`relative px-4 py-1.5 rounded-full text-xs font-extrabold transition-colors ${
                activeNavBubble === 'home' ? 'text-blue-800' : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              {activeNavBubble === 'home' && (
                <motion.span
                  layoutId="fp-nav-bubble"
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  className="absolute inset-0 rounded-full fp-liquid-bubble -z-10"
                />
              )}
              ← Back to Home
            </Link>

            <Link
              to="/login"
              onMouseEnter={() => setActiveNavBubble('login')}
              onClick={() => setActiveNavBubble('login')}
              className={`relative px-4 py-1.5 rounded-full text-xs font-extrabold transition-colors ${
                activeNavBubble === 'login' ? 'text-blue-800' : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              {activeNavBubble === 'login' && (
                <motion.span
                  layoutId="fp-nav-bubble"
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  className="absolute inset-0 rounded-full fp-liquid-bubble -z-10"
                />
              )}
              Back to Log In
            </Link>
          </div>
        </motion.div>
      </header>

      {/* Main Split-Screen Pure Liquid Glass Recovery Workspace */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-8 pt-24 pb-10 relative z-10">
        <div className="max-w-6xl w-full grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
          {/* LEFT PANEL: Pure Ultra-Frosted Liquid Glass Security Guide */}
          <motion.section
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="hidden lg:flex lg:col-span-6 fp-showcase-panel rounded-[2.2rem] p-7 xl:p-8 flex-col justify-between gap-6"
          >
            <div className="pointer-events-none absolute -top-20 -right-14 w-64 h-64 rounded-full bg-gradient-to-br from-indigo-400/25 via-blue-500/15 to-sky-400/25 blur-3xl" />

            <div className="relative z-10 space-y-4">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 backdrop-blur-xl border border-white text-indigo-700 text-xs font-extrabold shadow-2xs">
                <SparklesColorIcon className="w-4 h-4" />
                <span>Secure 3-Step Account Recovery</span>
              </div>

              <h2 className="text-3xl xl:text-4xl font-extrabold text-slate-950 leading-tight">
                Regain Access to Your{' '}
                <span className="bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-500 bg-clip-text text-transparent">
                  Career Workspace
                </span>{' '}
                Safely
              </h2>

              <p className="text-sm text-slate-700 font-medium leading-relaxed">
                Your resumes, saved internships, applications, and interview sessions remain safely
                preserved while you verify your identity and update your password.
              </p>

              {/* Visual Security Photo + Frosted Liquid Glass Badges */}
              <motion.div
                whileHover={{ scale: 1.012 }}
                transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                className="relative rounded-[1.75rem] overflow-hidden border-2 border-white shadow-lg aspect-[16/9]"
              >
                <img
                  src="https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1000&q=80"
                  alt="Secure workspace account recovery"
                  className="w-full h-full object-cover"
                />

                <motion.div
                  whileHover={{ y: -2 }}
                  className="absolute top-3.5 left-3.5 fp-photo-badge rounded-2xl px-3.5 py-2 flex items-center gap-2.5"
                >
                  <div className="w-8 h-8 rounded-xl bg-indigo-50/90 border border-indigo-200 flex items-center justify-center">
                    <LockColorIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-indigo-700">
                      OTP Protected
                    </div>
                    <div className="text-xs font-extrabold text-slate-950">
                      6-Digit Verification
                    </div>
                  </div>
                </motion.div>

                <motion.div
                  whileHover={{ y: -2 }}
                  className="absolute bottom-3.5 right-3.5 fp-photo-badge rounded-2xl px-3.5 py-2 flex items-center gap-2.5"
                >
                  <div className="w-8 h-8 rounded-xl bg-emerald-50/90 border border-emerald-200 flex items-center justify-center">
                    <SettingsColorIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-emerald-700">
                      Zero Data Loss
                    </div>
                    <div className="text-xs font-extrabold text-slate-950">
                      All Resumes Preserved
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            </div>

            {/* Live 3-Step Status Tracker */}
            <div className="relative z-10 space-y-2.5">
              {RECOVERY_STEPS.map((s) => {
                const isDone = step > s.num || resetSuccess;
                const isActive = step === s.num && !resetSuccess;
                return (
                  <div
                    key={s.num}
                    className={`fp-step-tile rounded-2xl p-3.5 flex items-center gap-3.5 ${
                      isActive ? 'ring-2 ring-blue-500/40 border-blue-300' : ''
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-extrabold shrink-0 ${
                        isDone
                          ? 'bg-emerald-500 text-white'
                          : isActive
                          ? 'bg-blue-600 text-white'
                          : 'bg-white/85 border border-white text-slate-600'
                      }`}
                    >
                      {isDone ? '✓' : `0${s.num}`}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-950">{s.title}</div>
                      <div className="text-[11px] text-slate-700 font-medium mt-0.5">{s.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.section>

          {/* RIGHT PANEL: Pure Ultra-Frosted Liquid Glass 3-Step Recovery Form */}
          <motion.section
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="lg:col-span-6 fp-form-panel rounded-[2.2rem] p-7 sm:p-9 flex flex-col justify-center"
          >
            <div className="pointer-events-none absolute -bottom-16 -left-12 w-56 h-56 rounded-full bg-gradient-to-tr from-indigo-400/20 via-sky-300/20 to-violet-400/20 blur-3xl" />

            <div className="relative z-10">
              <div className="text-center mb-6">
                <div className="flex justify-center mb-3 lg:hidden">
                  <BrandLogo className="h-11 w-auto object-contain" />
                </div>

                <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/80 backdrop-blur-xl border border-white text-[11px] font-extrabold text-blue-700 mb-3 shadow-2xs">
                  <span>Step {step} of 3</span>
                  <span>•</span>
                  <span>{RECOVERY_STEPS[step - 1].title}</span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950">
                  Reset Your{' '}
                  <span className="bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-500 bg-clip-text text-transparent">
                    Password
                  </span>
                </h1>
                <p className="text-xs sm:text-sm text-slate-700 font-medium mt-1">
                  {step === 1 && 'Enter your registered email or phone to receive a 6-digit OTP code'}
                  {step === 2 && `Enter the 6-digit code generated for ${identifier}`}
                  {step === 3 && 'Choose a strong new password for your account'}
                </p>
              </div>

              {infoMsg && !error && (
                <div className="mb-4 p-3.5 rounded-2xl bg-emerald-50/90 backdrop-blur-xl border border-emerald-200 text-emerald-800 text-xs font-bold">
                  {infoMsg}
                </div>
              )}

              {demoOtpHint && step === 2 && (
                <div className="mb-4 p-3.5 rounded-2xl bg-blue-50/85 backdrop-blur-xl border border-blue-200 text-blue-900 text-xs font-extrabold flex items-center justify-between gap-2">
                  <span>Demo OTP: {demoOtpHint}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const arr = demoOtpHint.slice(0, 6).split('');
                      setOtpDigits([...arr, ...Array(Math.max(0, 6 - arr.length)).fill('')]);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white text-blue-700 border border-blue-200 text-[11px] font-extrabold hover:bg-blue-600 hover:text-white transition cursor-pointer"
                  >
                    Auto-Fill
                  </button>
                </div>
              )}

              {error && (
                <div className="mb-4 p-3.5 rounded-2xl bg-rose-50/90 backdrop-blur-xl border border-rose-200 text-rose-800 text-xs font-bold">
                  {error}
                </div>
              )}

              <AnimatePresence mode="wait">
                {/* STEP 1: IDENTIFIER (EMAIL OR PHONE) */}
                {step === 1 && (
                  <motion.form
                    key="step-1"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.22 }}
                    onSubmit={handleSendOtp}
                    className="space-y-4"
                  >
                    <div>
                      <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                        Registered Email or Phone
                      </label>
                      <input
                        type="text"
                        required
                        value={identifier}
                        onChange={(e) => {
                          setIdentifier(e.target.value);
                          if (error) setError('');
                        }}
                        placeholder="you@example.com or +91 9876543210"
                        className="w-full fp-input rounded-2xl px-4 py-3 text-sm font-semibold"
                      />
                    </div>

                    <motion.button
                      whileTap={{ scale: 0.985 }}
                      type="submit"
                      disabled={submitting}
                      className="w-full fp-submit-btn py-3.5 rounded-2xl text-sm font-extrabold cursor-pointer"
                    >
                      {submitting ? 'Sending OTP...' : 'Send Verification OTP →'}
                    </motion.button>
                  </motion.form>
                )}

                {/* STEP 2: 6-DIGIT OTP */}
                {step === 2 && (
                  <motion.form
                    key="step-2"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.22 }}
                    onSubmit={handleValidateOtp}
                    className="space-y-5"
                  >
                    <div>
                      <label className="block text-xs font-extrabold text-slate-800 mb-2.5 text-center">
                        Enter 6-Digit Verification Code
                      </label>
                      <div className="grid grid-cols-6 gap-2 sm:gap-3" onPaste={handleOtpPaste}>
                        {otpDigits.map((digit, idx) => (
                          <input
                            key={idx}
                            ref={(el) => {
                              otpRefs.current[idx] = el;
                            }}
                            type="text"
                            inputMode="numeric"
                            maxLength={1}
                            value={digit}
                            onChange={(e) => handleOtpChange(idx, e.target.value)}
                            onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                            className="fp-otp-cell w-full h-12 sm:h-14 rounded-2xl text-center text-lg font-extrabold"
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setStep(1);
                          setError('');
                        }}
                        className="font-extrabold text-slate-700 hover:text-blue-700 transition cursor-pointer"
                      >
                        ← Change Account
                      </button>

                      <button
                        type="button"
                        disabled={resendTimer > 0 || submitting}
                        onClick={handleResendOtp}
                        className="font-extrabold text-blue-700 hover:text-blue-800 disabled:opacity-50 transition cursor-pointer"
                      >
                        {resendTimer > 0 ? `Resend OTP in ${resendTimer}s` : 'Resend OTP'}
                      </button>
                    </div>

                    <motion.button
                      whileTap={{ scale: 0.985 }}
                      type="submit"
                      disabled={submitting || otpValue.length < 6}
                      className="w-full fp-submit-btn py-3.5 rounded-2xl text-sm font-extrabold cursor-pointer"
                    >
                      {submitting ? 'Validating Code...' : 'Verify OTP & Continue →'}
                    </motion.button>
                  </motion.form>
                )}

                {/* STEP 3: NEW PASSWORD */}
                {step === 3 && (
                  <motion.form
                    key="step-3"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.22 }}
                    onSubmit={handleResetPassword}
                    className="space-y-4"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-extrabold text-slate-800">New Password</label>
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
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          if (error) setError('');
                        }}
                        placeholder="Min. 8 characters"
                        className="w-full fp-input rounded-2xl px-4 py-3 text-sm font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                        Confirm New Password
                      </label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          if (error) setError('');
                        }}
                        placeholder="Re-enter new password"
                        className="w-full fp-input rounded-2xl px-4 py-3 text-sm font-semibold"
                      />
                    </div>

                    <PasswordStrengthBar password={newPassword} />

                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        disabled={submitting || resetSuccess}
                        className="fp-secondary-btn px-4 py-3.5 rounded-2xl text-xs font-extrabold shrink-0 cursor-pointer"
                      >
                        ← Back
                      </button>
                      <motion.button
                        whileTap={{ scale: 0.985 }}
                        type="submit"
                        disabled={submitting || resetSuccess}
                        className="flex-1 fp-submit-btn py-3.5 rounded-2xl text-sm font-extrabold cursor-pointer"
                      >
                        {resetSuccess
                          ? '✓ Password Updated! Redirecting...'
                          : submitting
                          ? 'Updating Password...'
                          : 'Update Password →'}
                      </motion.button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>

              <div className="mt-6 pt-5 border-t border-white/80 text-center text-xs text-slate-700 font-semibold">
                Remembered your password?{' '}
                <Link to="/login" className="font-extrabold text-blue-700 hover:text-blue-800 hover:underline">
                  Sign In Here
                </Link>
              </div>
            </div>
          </motion.section>
        </div>
      </main>
    </div>
  );
}