import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { getDefaultRouteForWorkspace } from '../../utils/roleRouting';
import { LanguageSelector } from '../../components/common/LanguageSelector';
import { Eye, EyeOff, Lock, Mail, ArrowRight, ShieldCheck, CheckCircle2 } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const { t } = useTranslation(['auth', 'common']);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);

  // Quick Demo Accounts for seamless evaluator testing
  const demoAccounts = [
    { label: 'Super Admin', email: 'admin@hexora.org', pass: 'Hexora@2026', role: 'Full System Control' },
    { label: 'Cooperative Admin', email: 'coop.admin@greenvalley.org', pass: 'Password@123', role: 'Green Valley Society' },
    { label: 'Coop Member / Learner', email: 'member.arjun@greenvalley.org', pass: 'Password@123', role: 'Arjun Deshmukh' },
    { label: 'Lead Trainer', email: 'trainer.priya@hexora.org', pass: 'Password@123', role: 'Dr. Priya Nair' },
    { label: 'Job Seeker', email: 'candidate.rohit@gmail.com', pass: 'Password@123', role: 'Rohit Verma' },
    { label: 'Employer Recruiter', email: 'employer.kavita@agriapex.com', pass: 'Password@123', role: 'AgriApex Solutions' },
  ];

  const handleDemoSelect = (accEmail: string, accPass: string) => {
    setEmail(accEmail);
    setPassword(accPass);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password.trim()) {
      setError(t('auth:login.missingCredentials'));
      return;
    }

    try {
      setLoading(true);
      const user = await login(email, password);
      // If user hasn't completed purpose selection yet, redirect to /workspace-select
      if (!user.hasSelectedPurpose) {
        navigate('/workspace-select');
      } else {
        // Redirect to their saved active workspace and role-specific dashboard
        navigate(getDefaultRouteForWorkspace(user.activeWorkspace, user));
      }
    } catch (err: any) {
      setError(err.message || t('auth:login.authFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    setForgotMessage(null);

    if (!forgotEmail.trim()) {
      setForgotError('Please enter your registered email address.');
      return;
    }

    try {
      setForgotLoading(true);
      const res = await api.post<{ message: string }>('/auth/forgot-password', {
        email: forgotEmail.trim(),
      });
      setForgotMessage(
        res.message ||
          'If an account with that email exists, a password reset link has been dispatched to your inbox.'
      );
    } catch (err: any) {
      setForgotError(err.message || 'Unable to send reset link. Please try again.');
    } finally {
      setForgotLoading(false);
    }
  };

  const closeForgotModal = () => {
    setShowForgotModal(false);
    setForgotEmail('');
    setForgotMessage(null);
    setForgotError(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-teal-950 flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative">
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
        <LanguageSelector variant="dark" />
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center px-4">
        {/* Hexora Modern Badge */}
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-teal-500 to-emerald-400 shadow-xl shadow-teal-500/20 mb-4">
          <span className="text-slate-950 font-black text-2xl tracking-tighter">H</span>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-white">
          {t('common:brand.name')}
        </h1>
        <p className="mt-1 text-sm font-medium text-teal-400">
          {t('common:brand.tagline')}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-white/95 backdrop-blur-md py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-white/20">
          <div className="mb-6">
            <h2 className="text-lg font-bold text-slate-900">{t('auth:login.title')}</h2>
            <p className="text-xs text-slate-500">
              {t('auth:login.subtitle')}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center">
              <span className="mr-2">⚠️</span>
              {error}
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="login-email" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                {t('auth:login.emailLabel')}
              </label>
              <div className="relative rounded-lg shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('auth:login.emailPlaceholder')}
                  className="block w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm placeholder-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus:border-teal-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                {t('auth:login.passwordLabel')}
              </label>
              <div className="relative rounded-lg shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="block w-full pl-9 pr-10 py-2 border border-slate-300 rounded-lg text-sm placeholder-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus:border-teal-500"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-r-lg"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 text-teal-600 focus-visible:ring-teal-500 border-slate-300 rounded"
                />
                <span className="ml-2">{t('auth:login.rememberMe')}</span>
              </label>

              <button
                type="button"
                onClick={() => setShowForgotModal(true)}
                className="font-medium text-teal-600 hover:text-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded"
              >
                {t('auth:login.forgotPassword')}
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 flex justify-center items-center py-2.5 px-4 border border-transparent rounded-lg shadow-md text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-500 transition-all disabled:opacity-50"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <>
                  <span>{t('auth:login.signInBtn')}</span>
                  <ArrowRight className="w-4 h-4 ml-2 text-teal-400" />
                </>
              )}
            </button>
          </form>

          {/* Create Account link */}
          <div className="mt-5 text-center text-xs text-slate-600">
            {t('auth:login.noAccount')}{' '}
            <Link to="/register" className="font-bold text-teal-600 hover:text-teal-700">
              {t('auth:login.createAccount')}
            </Link>
          </div>

          {/* Quick Demo Access Bar */}
          <div className="mt-6 pt-5 border-t border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {t('auth:login.demoTitle')}
              </span>
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {demoAccounts.map((acc) => (
                <button
                  key={acc.label}
                  type="button"
                  onClick={() => handleDemoSelect(acc.email, acc.pass)}
                  className="text-left px-2 py-1.5 rounded-md bg-slate-50 hover:bg-teal-50 hover:border-teal-200 border border-slate-200 text-[11px] text-slate-700 transition-colors"
                >
                  <p className="font-bold truncate text-slate-900">{acc.label}</p>
                  <p className="text-[9px] text-slate-500 truncate">{acc.role}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-password-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in"
        >
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100">
            <h4 id="forgot-password-title" className="text-base font-bold text-slate-900 mb-2">
              {t('auth:login.forgotModalTitle')}
            </h4>
            <p className="text-xs text-slate-500 mb-4">
              {t('auth:login.forgotModalDesc')}
            </p>

            {forgotError && (
              <div className="mb-3 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg font-medium">
                {forgotError}
              </div>
            )}

            {forgotMessage ? (
              <div className="space-y-4">
                <div className="p-3 bg-teal-50 border border-teal-200 text-teal-800 text-xs rounded-lg flex items-start">
                  <CheckCircle2 className="w-4 h-4 mr-2 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{forgotMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={closeForgotModal}
                  className="w-full py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                >
                  {t('common:actions.done')}
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} className="space-y-3">
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder={t('auth:login.emailPlaceholder')}
                  disabled={forgotLoading}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:bg-slate-100"
                />
                <div className="flex space-x-2 pt-2">
                  <button
                    type="button"
                    onClick={closeForgotModal}
                    disabled={forgotLoading}
                    className="flex-1 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg disabled:opacity-50"
                  >
                    {t('common:actions.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="flex-1 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-50"
                  >
                    {forgotLoading ? t('auth:login.sending') : t('auth:login.sendLink')}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
