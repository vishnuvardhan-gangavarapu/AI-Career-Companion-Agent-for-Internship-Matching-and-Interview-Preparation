import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import '../styles/SettingsPage.css';
import api, { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import PasswordStrengthBar, { validatePassword } from '../components/PasswordStrengthBar';
import {
  LockColorIcon,
  ProfileColorIcon,
  SettingsColorIcon,
  SparklesColorIcon,
} from '../components/ColoredIcons';

const sectionVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 320, damping: 26 },
  },
};

export default function SettingsPage() {
  const { user, updateSessionUser, clearClientSession } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [accountMeta, setAccountMeta] = useState({
    account_status: user?.account_status || 'active',
    created_at: null,
    updated_at: null,
  });

  // 1. Account Details State
  const [detailsForm, setDetailsForm] = useState({
    full_name: user?.full_name || '',
    email: user?.email || '',
    phone: user?.phone || '',
  });
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsBanner, setDetailsBanner] = useState({ type: '', text: '' });

  // 2. Change Password State
  const [pwdForm, setPwdForm] = useState({
    present_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [showPwd, setShowPwd] = useState({
    present: false,
    next: false,
    confirm: false,
  });
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdBanner, setPwdBanner] = useState({ type: '', text: '' });

  // 3. Deactivate / Reactivate Modal State
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusPassword, setStatusPassword] = useState('');
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [statusBanner, setStatusBanner] = useState({ type: '', text: '' });

  // 4. Permanent Account Deletion Modal State
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get('/api/settings')
      .then(({ data }) => {
        if (!active) return;
        setDetailsForm({
          full_name: data.full_name || '',
          email: data.email || '',
          phone: data.phone || '',
        });
        setAccountMeta({
          account_status: data.account_status || 'active',
          created_at: data.created_at,
          updated_at: data.updated_at,
        });
        if (data.session_state) {
          updateSessionUser(data.session_state);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [updateSessionUser]);

  const isDeactivated = accountMeta.account_status === 'deactivated';

  const handleSaveDetails = async (e) => {
    e.preventDefault();
    setDetailsBanner({ type: '', text: '' });
    setSavingDetails(true);
    try {
      const { data } = await api.put('/api/settings/details', {
        full_name: detailsForm.full_name.trim(),
        email: detailsForm.email.trim(),
        phone: detailsForm.phone.trim() || null,
      });
      if (data?.user) {
        updateSessionUser(data.user);
      }
      setDetailsBanner({
        type: 'success',
        text: data?.message || 'Account details saved successfully.',
      });
    } catch (err) {
      setDetailsBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to update account details.'),
      });
    } finally {
      setSavingDetails(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdBanner({ type: '', text: '' });

    const passwordCheck = validatePassword(pwdForm.new_password);
    if (!passwordCheck.isValid) {
      setPwdBanner({
        type: 'error',
        text: passwordCheck.message,
      });
      return;
    }

    if (pwdForm.new_password !== pwdForm.confirm_password) {
      setPwdBanner({
        type: 'error',
        text: 'New password and confirm password do not match.',
      });
      return;
    }

    setSavingPwd(true);
    try {
      const { data } = await api.post('/api/settings/change-password', pwdForm);
      setPwdForm({ present_password: '', new_password: '', confirm_password: '' });
      setPwdBanner({
        type: 'success',
        text: data?.message || 'Password changed successfully.',
      });
    } catch (err) {
      setPwdBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to change password.'),
      });
    } finally {
      setSavingPwd(false);
    }
  };

  const handleToggleAccountStatus = async (e) => {
    e.preventDefault();
    setStatusError('');
    if (!statusPassword.trim()) {
      setStatusError('Please enter your current password to confirm.');
      return;
    }

    const targetAction = isDeactivated ? 'activate' : 'deactivate';
    setStatusLoading(true);
    try {
      const { data } = await api.post('/api/settings/account-status', {
        action: targetAction,
        password: statusPassword,
      });
      const updatedStatus =
        data?.user?.account_status || (targetAction === 'deactivate' ? 'deactivated' : 'active');
      setAccountMeta((prev) => ({ ...prev, account_status: updatedStatus }));
      if (data?.user) {
        updateSessionUser(data.user);
      }
      setStatusModalOpen(false);
      setStatusPassword('');
      setStatusBanner({
        type: 'success',
        text: data?.message || `Account is now ${updatedStatus}.`,
      });
    } catch (err) {
      setStatusError(extractErrorMessage(err, 'Password verification failed.'));
    } finally {
      setStatusLoading(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDeleteError('');
    if (!deleteConfirmed) {
      setDeleteError('Please tick the confirmation checkbox first.');
      return;
    }
    if (!deletePassword.trim()) {
      setDeleteError('Please enter your password to permanently delete your account.');
      return;
    }

    setDeleteLoading(true);
    try {
      await api.delete('/api/settings/account', {
        data: {
          password: deletePassword,
          confirm_delete: true,
        },
      });
      clearClientSession();
      localStorage.setItem('internmatch_manual_logout', '1');
      navigate('/', {
        replace: true,
        state: {
          successMsg: 'Your account and all associated data have been permanently deleted.',
        },
      });
    } catch (err) {
      setDeleteError(extractErrorMessage(err, 'Unable to delete account. Check your password.'));
    } finally {
      setDeleteLoading(false);
    }
  };

  const formattedJoined = accountMeta.created_at
    ? new Date(accountMeta.created_at).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Verified Member';

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{ visible: { transition: { staggerChildren: 0.08 } } }}
      className="space-y-6 pb-12"
    >
      {/* ULTRA-FROSTED LIQUID GLASS HERO HEADER */}
      <motion.section
        variants={sectionVariants}
        className="set-glass-hero rounded-[2.2rem] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="pointer-events-none absolute -top-20 -right-14 w-64 h-64 rounded-full bg-gradient-to-br from-sky-400/25 via-blue-500/15 to-violet-500/25 blur-3xl" />

        <div className="relative z-10 space-y-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 backdrop-blur-xl border border-white text-xs font-extrabold text-slate-900 shadow-2xs">
            <SettingsColorIcon className="w-4 h-4" />
            <span>Account & Security Control Center</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
            Account{' '}
            <span className="bg-gradient-to-r from-blue-700 via-sky-600 to-violet-700 bg-clip-text text-transparent">
              Settings
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-700 font-medium max-w-2xl">
            Manage your registered identity, update your password, or control your account lifecycle
            with encrypted verification.
          </p>
        </div>

        <div className="relative z-10 flex flex-col items-start md:items-end gap-1.5 shrink-0">
          <span
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-extrabold backdrop-blur-xl ${
              isDeactivated
                ? 'bg-amber-50/90 border-amber-300 text-amber-800'
                : 'bg-emerald-50/90 border-emerald-300 text-emerald-800'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isDeactivated ? 'bg-amber-500' : 'bg-emerald-600 animate-pulse'
              }`}
            />
            <span>{isDeactivated ? 'Account Deactivated' : 'Account Active'}</span>
          </span>
          <span className="text-[11px] font-semibold text-slate-600">
            Member since {formattedJoined}
          </span>
        </div>
      </motion.section>

      {statusBanner.text && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-extrabold backdrop-blur-2xl ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50/85 border-emerald-200 text-emerald-800'
              : 'bg-rose-50/85 border-rose-200 text-rose-800'
          }`}
        >
          {statusBanner.text}
        </div>
      )}

      {/* MAIN GRID: REGISTERED DETAILS + PASSWORD SECURITY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Card 1: Registered Account Details */}
        <motion.section
          variants={sectionVariants}
          className="lg:col-span-6 set-glass-card rounded-[2rem] p-6 sm:p-7 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-white/80">
              <div className="w-10 h-10 rounded-2xl bg-white/85 backdrop-blur-xl border border-white shadow-2xs flex items-center justify-center shrink-0">
                <ProfileColorIcon className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-950">Registered Details</h2>
                <p className="text-xs font-medium text-slate-600">
                  Update your name, primary login email, or phone number.
                </p>
              </div>
            </div>

            {detailsBanner.text && (
              <div
                className={`p-3 rounded-2xl border text-xs font-bold backdrop-blur-xl ${
                  detailsBanner.type === 'success'
                    ? 'bg-emerald-50/90 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50/90 border-rose-200 text-rose-800'
                }`}
              >
                {detailsBanner.text}
              </div>
            )}

            <form onSubmit={handleSaveDetails} className="space-y-3.5">
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={150}
                  disabled={loading}
                  value={detailsForm.full_name}
                  onChange={(e) =>
                    setDetailsForm((prev) => ({ ...prev, full_name: e.target.value }))
                  }
                  placeholder="Enter your full name"
                  className="set-input"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  disabled={loading}
                  value={detailsForm.email}
                  onChange={(e) =>
                    setDetailsForm((prev) => ({ ...prev, email: e.target.value }))
                  }
                  placeholder="you@example.com"
                  className="set-input"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  Phone Number <span className="text-slate-500 font-semibold">(Optional)</span>
                </label>
                <input
                  type="tel"
                  maxLength={30}
                  disabled={loading}
                  value={detailsForm.phone}
                  onChange={(e) =>
                    setDetailsForm((prev) => ({ ...prev, phone: e.target.value }))
                  }
                  placeholder="+91 9876543210"
                  className="set-input"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingDetails || loading}
                  className="ws-btn-primary w-full py-3 rounded-2xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {savingDetails ? 'Saving Details...' : 'Save Account Details'}
                </button>
              </div>
            </form>
          </div>
        </motion.section>

        {/* Card 2: Change Password */}
        <motion.section
          variants={sectionVariants}
          className="lg:col-span-6 set-glass-card rounded-[2rem] p-6 sm:p-7 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-white/80">
              <div className="w-10 h-10 rounded-2xl bg-white/85 backdrop-blur-xl border border-white shadow-2xs flex items-center justify-center shrink-0">
                <LockColorIcon className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-950">Change Password</h2>
                <p className="text-xs font-medium text-slate-600">
                  Verify your present password before setting a new strong password.
                </p>
              </div>
            </div>

            {pwdBanner.text && (
              <div
                className={`p-3 rounded-2xl border text-xs font-bold backdrop-blur-xl ${
                  pwdBanner.type === 'success'
                    ? 'bg-emerald-50/90 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50/90 border-rose-200 text-rose-800'
                }`}
              >
                {pwdBanner.text}
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-3.5">
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  Present Password
                </label>
                <div className="relative">
                  <input
                    type={showPwd.present ? 'text' : 'password'}
                    required
                    value={pwdForm.present_password}
                    onChange={(e) => {
                      setPwdForm((prev) => ({ ...prev, present_password: e.target.value }));
                      if (pwdBanner.text) setPwdBanner({ type: '', text: '' });
                    }}
                    placeholder="Enter current password"
                    className="set-input pr-14"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((p) => ({ ...p, present: !p.present }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-blue-700 hover:underline cursor-pointer"
                  >
                    {showPwd.present ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  New Password <span className="text-slate-500 font-semibold">(Min 8 chars)</span>
                </label>
                <div className="relative">
                  <input
                    type={showPwd.next ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={pwdForm.new_password}
                    onChange={(e) => {
                      setPwdForm((prev) => ({ ...prev, new_password: e.target.value }));
                      if (pwdBanner.text) setPwdBanner({ type: '', text: '' });
                    }}
                    placeholder="Min. 8 characters (A-Z, a-z, 0-9, symbol)"
                    className="set-input pr-14"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((p) => ({ ...p, next: !p.next }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-blue-700 hover:underline cursor-pointer"
                  >
                    {showPwd.next ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  Confirm New Password
                </label>
                <div className="relative">
                  <input
                    type={showPwd.confirm ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={pwdForm.confirm_password}
                    onChange={(e) => {
                      setPwdForm((prev) => ({ ...prev, confirm_password: e.target.value }));
                      if (pwdBanner.text) setPwdBanner({ type: '', text: '' });
                    }}
                    placeholder="Re-enter new password"
                    className="set-input pr-14"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((p) => ({ ...p, confirm: !p.confirm }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-blue-700 hover:underline cursor-pointer"
                  >
                    {showPwd.confirm ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <PasswordStrengthBar password={pwdForm.new_password} />

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingPwd}
                  className="ws-btn-primary w-full py-3 rounded-2xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {savingPwd ? 'Updating Password...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </motion.section>
      </div>

      {/* ACCOUNT LIFECYCLE & DANGER ZONE */}
      <motion.section
        variants={sectionVariants}
        className="grid grid-cols-1 lg:grid-cols-2 gap-6"
      >
        {/* Temporary Deactivate / Reactivate Card */}
        <div className="set-glass-card rounded-[2rem] p-6 sm:p-7 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50/90 border border-amber-200 text-amber-800 text-[11px] font-extrabold">
              <SparklesColorIcon className="w-3.5 h-3.5" />
              <span>Temporary Account Pause</span>
            </div>
            <h3 className="text-base font-extrabold text-slate-950">
              {isDeactivated ? 'Reactivate Your Account' : 'Deactivate Account Temporarily'}
            </h3>
            <p className="text-xs text-slate-700 font-medium leading-relaxed">
              {isDeactivated
                ? 'Your account is currently paused. Reactivate anytime with your password to restore full access to your resumes, matched roles, and prep tools.'
                : 'Pauses your career workspace while preserving all your resumes, skills, and saved applications. Only Dashboard and Settings stay accessible until you reactivate.'}
            </p>
          </div>

          <div>
            <button
              type="button"
              onClick={() => {
                setStatusError('');
                setStatusPassword('');
                setStatusModalOpen(true);
              }}
              className={`px-5 py-2.5 rounded-2xl text-xs font-extrabold border transition cursor-pointer ${
                isDeactivated
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-500 shadow-sm'
                  : 'bg-amber-50/90 hover:bg-amber-100 text-amber-900 border-amber-300'
              }`}
            >
              {isDeactivated ? 'Reactivate Account Now' : 'Deactivate Account'}
            </button>
          </div>
        </div>

        {/* Permanent Account Deletion Card */}
        <div className="set-danger-card rounded-[2rem] p-6 sm:p-7 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-rose-100/90 border border-rose-200 text-rose-800 text-[11px] font-extrabold">
              Irreversible Action
            </span>
            <h3 className="text-base font-extrabold text-rose-950">Delete Account Permanently</h3>
            <p className="text-xs text-rose-900/85 font-medium leading-relaxed">
              Permanently deletes your user profile, uploaded resumes, profile photo, ATS reports,
              applications, skill badges, and AI assistant conversations. This cannot be undone.
            </p>
          </div>

          <div>
            <button
              type="button"
              onClick={() => {
                setDeleteError('');
                setDeletePassword('');
                setDeleteConfirmed(false);
                setDeleteModalOpen(true);
              }}
              className="px-5 py-2.5 rounded-2xl text-xs font-extrabold bg-rose-600 hover:bg-rose-700 text-white border border-rose-500 shadow-sm transition cursor-pointer"
            >
              Delete Account Permanently
            </button>
          </div>
        </div>
      </motion.section>

      {/* MODAL 1: DEACTIVATE / REACTIVATE CONFIRMATION */}
      <AnimatePresence>
        {statusModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/30 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              className="set-modal-glass w-full max-w-md rounded-[2rem] p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-slate-950">
                  {isDeactivated ? 'Confirm Account Reactivation' : 'Confirm Account Deactivation'}
                </h3>
                <button
                  type="button"
                  onClick={() => setStatusModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/85 hover:bg-white border border-white text-xs font-extrabold text-slate-800 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <p className="text-xs text-slate-700 font-medium leading-relaxed">
                {isDeactivated
                  ? 'Enter your password to reactivate your InternMatch AI account and restore full workspace access.'
                  : 'Enter your password to deactivate your account. You can log back in and reactivate at any time.'}
              </p>

              {statusError && (
                <div className="p-3 rounded-2xl bg-rose-50/90 border border-rose-200 text-xs font-bold text-rose-800">
                  {statusError}
                </div>
              )}

              <form onSubmit={handleToggleAccountStatus} className="space-y-3.5">
                <input
                  type="password"
                  required
                  autoFocus
                  value={statusPassword}
                  onChange={(e) => setStatusPassword(e.target.value)}
                  placeholder="Enter your current password"
                  className="set-input"
                />

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setStatusModalOpen(false)}
                    className="ws-pill-btn px-4 py-2.5 rounded-2xl text-xs font-extrabold text-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={statusLoading}
                    className="ws-btn-primary px-5 py-2.5 rounded-2xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {statusLoading
                      ? 'Verifying...'
                      : isDeactivated
                      ? 'Reactivate Account'
                      : 'Deactivate Account'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 2: PERMANENT ACCOUNT DELETION CONFIRMATION */}
      <AnimatePresence>
        {deleteModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              className="set-modal-glass w-full max-w-md rounded-[2rem] p-6 space-y-4 border-rose-200"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-rose-950">
                  Permanently Delete Account
                </h3>
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/85 hover:bg-white border border-white text-xs font-extrabold text-slate-800 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <p className="text-xs text-slate-700 font-medium leading-relaxed">
                This will permanently erase all resumes, extracted skills, applications, saved
                roles, and chat history for <strong>{user?.email}</strong>.
              </p>

              {deleteError && (
                <div className="p-3 rounded-2xl bg-rose-50/90 border border-rose-200 text-xs font-bold text-rose-800">
                  {deleteError}
                </div>
              )}

              <form onSubmit={handleDeleteAccount} className="space-y-3.5">
                <input
                  type="password"
                  required
                  autoFocus
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Enter your password to confirm"
                  className="set-input"
                />

                <label className="flex items-start gap-2.5 text-xs font-bold text-slate-800 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={deleteConfirmed}
                    onChange={(e) => setDeleteConfirmed(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                  />
                  <span>
                    I understand that this action is permanent and cannot be undone.
                  </span>
                </label>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDeleteModalOpen(false)}
                    className="ws-pill-btn px-4 py-2.5 rounded-2xl text-xs font-extrabold text-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={deleteLoading}
                    className="px-5 py-2.5 rounded-2xl text-xs font-extrabold bg-rose-600 hover:bg-rose-700 text-white shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {deleteLoading ? 'Deleting...' : 'Delete Forever'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}