import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult,
} from 'firebase/auth';
import { firebaseAuth } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { UserRoleType } from '../../types';
import { LanguageSelector } from '../../components/common/LanguageSelector';
import {
  User,
  Mail,
  Phone,
  Lock,
  ArrowRight,
  ShieldCheck,
  GraduationCap,
  Building2,
  Briefcase,
  Users,
  CheckCircle2,
  KeyRound,
} from 'lucide-react';

declare global {
  interface Window {
    recaptchaVerifier?: RecaptchaVerifier;
  }
}

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const { register } = useAuth();
  const { t } = useTranslation(['auth', 'common']);

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    intendedRole: 'LEARNER' as UserRoleType,
  });

  // Email OTP state (Brevo backend)
  const [emailOtp, setEmailOtp] = useState('');
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [emailOtpLoading, setEmailOtpLoading] = useState(false);

  // Phone OTP state (Firebase Phone Auth)
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [phoneOtpLoading, setPhoneOtpLoading] = useState(false);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const roles: { value: UserRoleType; label: string; desc: string; icon: any }[] = [
    { value: 'LEARNER', label: t('common:roles.LEARNER'), desc: t('auth:register.roles.LEARNER'), icon: GraduationCap },
    { value: 'COOPERATIVE_MEMBER', label: t('common:roles.COOPERATIVE_MEMBER'), desc: t('auth:register.roles.COOPERATIVE_MEMBER'), icon: Users },
    { value: 'COOPERATIVE_ADMIN', label: t('common:roles.COOPERATIVE_ADMIN'), desc: t('auth:register.roles.COOPERATIVE_ADMIN'), icon: Building2 },
    { value: 'TRAINER', label: t('common:roles.TRAINER'), desc: t('auth:register.roles.TRAINER'), icon: ShieldCheck },
    { value: 'JOB_SEEKER', label: t('common:roles.JOB_SEEKER'), desc: t('auth:register.roles.JOB_SEEKER'), icon: Briefcase },
    { value: 'EMPLOYER', label: t('common:roles.EMPLOYER'), desc: t('auth:register.roles.EMPLOYER'), icon: Building2 },
  ];

  const formatIndianE164 = (rawPhone: string): string | null => {
    const trimmed = rawPhone.trim();
    const digitsOnly = trimmed.replace(/\D/g, '');
    if (trimmed.startsWith('+') && digitsOnly.length >= 10 && digitsOnly.length <= 15) {
      return `+${digitsOnly}`;
    }
    if (digitsOnly.length === 10) {
      return `+91${digitsOnly}`;
    }
    if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
      return `+${digitsOnly}`;
    }
    return null;
  };

  const resetRecaptcha = () => {
    if (window.recaptchaVerifier) {
      try {
        window.recaptchaVerifier.clear();
      } catch {
        // Ignore cleanup errors if widget was already removed
      }
      window.recaptchaVerifier = undefined;
    }
    if (recaptchaContainerRef.current) {
      recaptchaContainerRef.current.replaceChildren();
    }
  };

  useEffect(() => {
    return () => {
      resetRecaptcha();
    };
  }, []);

  const handleSendEmailOtp = async () => {
    setError(null);
    setInfoMessage(null);
    if (!formData.email.trim()) {
      setError('Please enter your email address first.');
      return;
    }

    try {
      setEmailOtpLoading(true);
      const res = await api.post<{ message: string }>('/auth/send-otp', {
        channel: 'EMAIL',
        contact: formData.email,
      });
      setEmailOtpSent(true);
      setEmailVerified(false);
      setInfoMessage(res.message || 'Verification OTP sent to your email.');
    } catch (err: any) {
      setError(err.message || 'Failed to send email OTP.');
    } finally {
      setEmailOtpLoading(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    setError(null);
    setInfoMessage(null);
    if (!emailOtp.trim()) {
      setError('Enter the 6-digit OTP sent to your email.');
      return;
    }

    try {
      setEmailOtpLoading(true);
      const res = await api.post<{ message: string }>('/auth/verify-otp', {
        channel: 'EMAIL',
        contact: formData.email,
        code: emailOtp,
      });
      setEmailVerified(true);
      setInfoMessage(res.message || 'Email verified successfully.');
    } catch (err: any) {
      setError(err.message || 'Invalid email OTP.');
    } finally {
      setEmailOtpLoading(false);
    }
  };

  const handleSendPhoneOtp = async () => {
    setError(null);
    setInfoMessage(null);

    const e164Phone = formatIndianE164(formData.phone);
    if (!e164Phone) {
      setError('Please enter a valid 10-digit mobile number (e.g. +91 98765 43210).');
      return;
    }

    try {
      setPhoneOtpLoading(true);
      resetRecaptcha();

      const containerEl = recaptchaContainerRef.current;
      if (!containerEl) {
        throw new Error('reCAPTCHA container is not mounted.');
      }

      const mountNode = document.createElement('div');
      containerEl.appendChild(mountNode);

      const verifier = new RecaptchaVerifier(firebaseAuth, mountNode, {
        size: 'invisible',
      });
      window.recaptchaVerifier = verifier;

      const result = await signInWithPhoneNumber(firebaseAuth, e164Phone, verifier);
      setConfirmationResult(result);
      setPhoneOtpSent(true);
      setPhoneVerified(false);
      setPhoneOtp('');
      setInfoMessage(`Verification SMS sent to ${e164Phone}.`);
    } catch (err: any) {
      resetRecaptcha();
      const code = err?.code || '';
      if (code === 'auth/too-many-requests') {
        setError('Too many SMS attempts. Please wait a bit before trying again.');
      } else if (code === 'auth/invalid-phone-number') {
        setError('Invalid phone number format. Include country code (e.g. +91).');
      } else if (code === 'auth/operation-not-allowed') {
        setError('Phone Auth or +91 SMS region is not enabled yet in Firebase Console.');
      } else {
        setError(err?.message || 'Failed to send mobile SMS OTP.');
      }
    } finally {
      setPhoneOtpLoading(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    setError(null);
    setInfoMessage(null);

    if (phoneOtp.trim().length !== 6) {
      setError('Enter the 6-digit OTP sent to your mobile number.');
      return;
    }

    if (!confirmationResult) {
      setError('Please click Send OTP first to request an SMS code.');
      return;
    }

    try {
      setPhoneOtpLoading(true);
      await confirmationResult.confirm(phoneOtp.trim());
      setPhoneVerified(true);
      resetRecaptcha();
      setInfoMessage('Mobile number verified successfully.');
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/invalid-verification-code') {
        setError('Incorrect SMS OTP code. Please check and try again.');
      } else if (code === 'auth/code-expired') {
        setError('SMS OTP has expired. Click Resend OTP for a new code.');
      } else {
        setError(err?.message || 'Failed to verify mobile OTP.');
      }
    } finally {
      setPhoneOtpLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!emailVerified) {
      setError('Please verify your email address with OTP before completing registration.');
      return;
    }

    if (!phoneVerified) {
      setError('Please verify your mobile number with OTP before completing registration.');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match. Please re-enter.');
      return;
    }

    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    try {
      setLoading(true);
      await register({
        fullName: formData.fullName,
        email: formData.email,
        phone: formData.phone,
        password: formData.password,
        intendedRole: formData.intendedRole,
      });

      navigate('/workspace-select');
    } catch (err: any) {
      setError(err.message || 'Registration failed. Please check inputs.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-teal-950 flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative">
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
        <LanguageSelector variant="dark" />
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-xl text-center px-4 pt-6 sm:pt-0">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-tr from-teal-500 to-emerald-400 shadow-lg shadow-teal-500/20 mb-3">
          <span className="text-slate-950 font-black text-xl">H</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
          {t('auth:register.title')}
        </h1>
        <p className="mt-1 text-sm font-medium text-teal-400">
          {t('auth:register.subtitle')}
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-xl px-4">
        <div className="bg-white/95 backdrop-blur-md py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-white/20">
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center">
              <span className="mr-2">⚠️</span>
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="mb-4 p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold">
              {infoMessage}
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            {/* Full Name */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                {t('auth:register.fullName')}
              </label>
              <div className="relative rounded-lg shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  required
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  placeholder={t('auth:register.fullNamePlaceholder')}
                  className="block w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                />
              </div>
            </div>

            {/* Email + OTP Verification */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                {t('auth:register.email')}
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1 rounded-lg shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    required
                    disabled={emailVerified}
                    value={formData.email}
                    onChange={(e) => {
                      setFormData({ ...formData, email: e.target.value });
                      setEmailOtpSent(false);
                      setEmailVerified(false);
                    }}
                    placeholder={t('auth:register.emailPlaceholder')}
                    className="block w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:bg-slate-100"
                  />
                </div>
                {emailVerified ? (
                  <span className="inline-flex items-center px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                    <CheckCircle2 className="w-4 h-4 mr-1" />
                    {t('auth:register.verified')}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleSendEmailOtp}
                    disabled={emailOtpLoading || !formData.email.trim()}
                    className="px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold whitespace-nowrap disabled:opacity-50"
                  >
                    {emailOtpLoading ? t('auth:register.sending') : emailOtpSent ? t('auth:register.resendOtp') : t('auth:register.sendOtp')}
                  </button>
                )}
              </div>

              {emailOtpSent && !emailVerified && (
                <div className="mt-2 flex gap-2">
                  <div className="relative flex-1">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      maxLength={6}
                      value={emailOtp}
                      onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, ''))}
                      placeholder={t('auth:register.enterEmailOtp')}
                      className="block w-full pl-9 pr-3 py-2 border border-teal-300 rounded-lg text-sm tracking-widest font-mono focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleVerifyEmailOtp}
                    disabled={emailOtpLoading || emailOtp.length !== 6}
                    className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
                  >
                    {t('auth:register.verifyEmail')}
                  </button>
                </div>
              )}
            </div>

            {/* Mobile Number + Firebase SMS OTP Verification */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                {t('auth:register.mobile')}
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1 rounded-lg shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Phone className="w-4 h-4" />
                  </div>
                  <input
                    type="tel"
                    required
                    disabled={phoneVerified}
                    value={formData.phone}
                    onChange={(e) => {
                      setFormData({ ...formData, phone: e.target.value });
                      setPhoneOtpSent(false);
                      setPhoneVerified(false);
                      setConfirmationResult(null);
                    }}
                    placeholder="+91 98765 43210"
                    className="block w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-100"
                  />
                </div>
                {phoneVerified ? (
                  <span className="inline-flex items-center px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                    <CheckCircle2 className="w-4 h-4 mr-1" />
                    {t('auth:register.verified')}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleSendPhoneOtp}
                    disabled={phoneOtpLoading || !formData.phone.trim()}
                    className="px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold whitespace-nowrap disabled:opacity-50"
                  >
                    {phoneOtpLoading ? t('auth:register.sending') : phoneOtpSent ? t('auth:register.resendOtp') : t('auth:register.sendOtp')}
                  </button>
                )}
              </div>

              {phoneOtpSent && !phoneVerified && (
                <div className="mt-2 flex gap-2">
                  <div className="relative flex-1">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      maxLength={6}
                      value={phoneOtp}
                      onChange={(e) => setPhoneOtp(e.target.value.replace(/\D/g, ''))}
                      placeholder={t('auth:register.enterMobileOtp')}
                      className="block w-full pl-9 pr-3 py-2 border border-teal-300 rounded-lg text-sm tracking-widest font-mono focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleVerifyPhoneOtp}
                    disabled={phoneOtpLoading || phoneOtp.length !== 6}
                    className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
                  >
                    {t('auth:register.verifyMobile')}
                  </button>
                </div>
              )}

              {/* Invisible reCAPTCHA mount target for Firebase Phone Auth */}
              <div id="recaptcha-container" ref={recaptchaContainerRef} />
            </div>

            {/* Passwords */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  {t('auth:register.password')}
                </label>
                <div className="relative rounded-lg shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type="password"
                    required
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder={t('auth:register.passwordPlaceholder')}
                    className="block w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  {t('auth:register.confirmPassword')}
                </label>
                <div className="relative rounded-lg shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type="password"
                    required
                    value={formData.confirmPassword}
                    onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                    placeholder={t('auth:register.confirmPlaceholder')}
                    className="block w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                  />
                </div>
              </div>
            </div>

            {/* User Category Selection */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                {t('auth:register.roleHeading')}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {roles.map((r) => {
                  const isSelected = formData.intendedRole === r.value;
                  const Icon = r.icon;
                  return (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => setFormData({ ...formData, intendedRole: r.value })}
                      className={`p-2.5 rounded-xl text-left border transition-all ${
                        isSelected
                          ? 'border-teal-500 bg-teal-50/70 shadow-xs ring-1 ring-teal-500'
                          : 'border-slate-200 hover:border-slate-300 bg-slate-50/50'
                      }`}
                    >
                      <Icon className={`w-4 h-4 mb-1 ${isSelected ? 'text-teal-600' : 'text-slate-500'}`} />
                      <p className={`text-xs font-bold leading-tight ${isSelected ? 'text-teal-900' : 'text-slate-800'}`}>
                        {r.label}
                      </p>
                      <p className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">{r.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !emailVerified || !phoneVerified}
              className="w-full mt-4 flex justify-center items-center py-2.5 px-4 border border-transparent rounded-lg shadow-md text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500 transition-all disabled:opacity-50"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <>
                  <span>{t('auth:register.submitBtn')}</span>
                  <ArrowRight className="w-4 h-4 ml-2 text-teal-400" />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 text-center text-xs text-slate-600">
            {t('auth:register.hasAccount')}{' '}
            <Link to="/login" className="font-bold text-teal-600 hover:text-teal-700">
              {t('auth:register.signInLink')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};