import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import MainLayout from './components/MainLayout';
import DashboardPage from './pages/DashboardPage';
import ResumesPage from './pages/ResumesPage';
import AtsBuilderPage from './pages/AtsBuilderPage';
import OpportunitiesPage from './pages/OpportunitiesPage';
import SavedPage from './pages/SavedPage';
import ApplicationsPage from './pages/ApplicationsPage';
import SkillGapPage from './pages/SkillGapPage';
import PrepAgentPage from './pages/PrepAgentPage';
import PrepChatPage from './pages/PrepChatPage';
import SettingsPage from './pages/SettingsPage';
import ProfilePage from './pages/ProfilePage';
import { LockColorIcon, SettingsColorIcon } from './components/ColoredIcons';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-sm font-bold text-slate-500">
        Loading workspace...
      </div>
    );
  }
  if (!user) {
    const isManualLogout = localStorage.getItem('internmatch_manual_logout') === '1';
    return <Navigate to={isManualLogout ? '/' : '/login'} replace />;
  }
  return children;
}

/* Blocks all feature pages (including Profile) when account_status === 'deactivated' */
function ActiveAccountRoute({ featureLabel, children }) {
  const { user } = useAuth();
  const isDeactivated =
    user?.account_status === 'deactivated' || user?.workspace_mode === 'deactivated';

  if (isDeactivated) {
    return (
      <div className="ws-glass-card rounded-[2.2rem] p-8 sm:p-12 text-center space-y-4 max-w-2xl mx-auto mt-4">
        <div className="w-16 h-16 rounded-2xl bg-rose-50/90 border border-rose-200 shadow-sm mx-auto flex items-center justify-center">
          <LockColorIcon className="w-8 h-8" />
        </div>

        <span className="inline-block px-3.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-[11px] font-extrabold text-rose-800 uppercase tracking-wider">
          Account Deactivated
        </span>

        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950">
          Reactivate Your Account to Unlock {featureLabel}
        </h2>

        <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed max-w-lg mx-auto">
          Your account is currently deactivated. All your resumes, profile details, skills, saved
          roles, and applications are safely preserved. Go to <strong>Settings</strong>, enter your
          password, and click <strong>Reactivate Account</strong> to restore full access immediately.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to="/settings"
            className="ws-btn-primary px-6 py-3 rounded-2xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2"
          >
            <SettingsColorIcon className="w-4 h-4" />
            <span>Go to Settings & Reactivate Account →</span>
          </Link>
          <Link
            to="/dashboard"
            className="ws-pill-btn px-5 py-3 rounded-2xl text-xs sm:text-sm font-extrabold text-slate-800"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />

          {/* Authenticated Workspace Routes */}
          <Route
            element={
              <ProtectedRoute>
                <MainLayout />
              </ProtectedRoute>
            }
          >
            {/* Always accessible even when account is deactivated */}
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/settings" element={<SettingsPage />} />

            {/* Locked until account is reactivated in Settings */}
            <Route
              path="/resumes"
              element={
                <ActiveAccountRoute featureLabel="Resume Analyzer">
                  <ResumesPage />
                </ActiveAccountRoute>
              }
            />
            <Route
              path="/ats-builder"
              element={
                <ActiveAccountRoute featureLabel="ATS Audit & Resume Builder">
                  <AtsBuilderPage />
                </ActiveAccountRoute>
              }
            />
            <Route
              path="/opportunities"
              element={
                <ActiveAccountRoute featureLabel="Internships & Jobs">
                  <OpportunitiesPage />
                </ActiveAccountRoute>
              }
            />
            <Route
              path="/saved"
              element={
                <ActiveAccountRoute featureLabel="Saved Roles">
                  <SavedPage />
                </ActiveAccountRoute>
              }
            />
            <Route
              path="/applications"
              element={
                <ActiveAccountRoute featureLabel="Applications Tracker">
                  <ApplicationsPage />
                </ActiveAccountRoute>
              }
            />
            <Route
              path="/skill-gap"
              element={
                <ActiveAccountRoute featureLabel="Skill Gap & Learning Roadmap">
                  <SkillGapPage />
                </ActiveAccountRoute>
              }
            />
            <Route
              path="/prep-agent"
              element={
                <ActiveAccountRoute featureLabel="Prep Agent">
                  <PrepAgentPage />
                </ActiveAccountRoute>
              }
            />
            <Route
              path="/prep-chat"
              element={
                <ActiveAccountRoute featureLabel="Prep Chat">
                  <PrepChatPage />
                </ActiveAccountRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ActiveAccountRoute featureLabel="My Profile">
                  <ProfilePage />
                </ActiveAccountRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}