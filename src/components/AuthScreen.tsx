import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import {
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  Headphones,
  Lock,
  Mail,
  Monitor,
  Moon,
  Phone,
  ScanText,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { auth } from '../config/firebase';
import { PRIVACY_POLICY_URL, TERMS_URL } from '../constants/defaults';
import { useApp } from '../context/AppContext';
import { createStudentProfile } from '../services/firebaseDataService';
import type { ThemeMode } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

type AuthMode = 'login' | 'register' | 'forgot';

export const AuthScreen: React.FC<{ suspendedMessage?: boolean }> = ({ suspendedMessage = false }) => {
  const { t, language, setLanguage, themeMode, setThemeMode } = useApp();
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    suspendedMessage ? t.accountSuspended : null
  );
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const cycleTheme = () => {
    const order: ThemeMode[] = ['light', 'dark', 'system'];
    setThemeMode(order[(order.indexOf(themeMode) + 1) % order.length]);
  };
  const ThemeIcon = themeMode === 'light' ? Sun : themeMode === 'dark' ? Moon : Monitor;

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return language === 'bn' ? 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।' : 'Invalid email or password.';
    }
    if (code === 'auth/email-already-in-use') {
      return language === 'bn' ? 'এই ইমেইলে ইতিমধ্যে একটি অ্যাকাউন্ট রয়েছে।' : 'An account already exists with this email.';
    }
    if (code === 'auth/weak-password') {
      return language === 'bn' ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' : 'Password must be at least 6 characters.';
    }
    if (code === 'auth/invalid-email') {
      return language === 'bn' ? 'সঠিক ইমেইল ঠিকানা দিন।' : 'Please enter a valid email address.';
    }
    if (code === 'auth/too-many-requests') {
      return language === 'bn' ? 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' : 'Too many attempts. Please try again later.';
    }
    return (err as Error)?.message || (language === 'bn' ? 'একটি ত্রুটি ঘটেছে।' : 'An error occurred.');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (mode === 'register') {
      if (!name.trim()) {
        setError(language === 'bn' ? 'আপনার পূর্ণ নাম লিখুন।' : 'Please enter your full name.');
        return;
      }
      if (password.length < 6) {
        setError(language === 'bn' ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' : 'Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError(language === 'bn' ? 'পাসওয়ার্ড দুটি মেলেনি।' : 'Passwords do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: name.trim() });
        await createStudentProfile(cred.user, name.trim(), phone.trim());
      } else {
        await sendPasswordResetEmail(auth, email.trim());
        setSuccessMsg(t.resetSent);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F8FAFC] dark:bg-[#091124] text-[#0B1220] dark:text-[#F8FAFC] flex flex-col">
      {/* Mobile Header */}
      <header className="lg:hidden bg-[#0A192F] rounded-b-[24px] px-[18px] pt-[20px] pb-[24px] text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-[44px] h-[44px] rounded-xl bg-[#FFFFFF] flex items-center justify-center shrink-0">
              <BookOpen className="w-6 h-6 text-[#0A192F]" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white leading-tight">
                {language === 'en' ? 'BOIGHOR' : 'বইঘর'}
              </h1>
              <p className="text-[11px] font-medium text-[#A7F3D0]">
                {t.headerSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLanguage(language === 'bn' ? 'en' : 'bn')}
              className="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-medium min-h-[36px]"
            >
              {language === 'bn' ? 'EN' : 'বাং'}
            </button>
            <button
              type="button"
              onClick={cycleTheme}
              aria-label={t.themeLabel}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white min-h-[36px] min-w-[36px] flex items-center justify-center"
            >
              <ThemeIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Desktop Top Bar */}
      <header className="hidden lg:flex w-full px-10 py-5 items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0A192F] dark:bg-[#059669] flex items-center justify-center text-white">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <span className="text-lg font-bold text-[#0A192F] dark:text-white">
              {language === 'en' ? 'BOIGHOR' : 'বইঘর'}
            </span>
            <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
              {t.headerSubtitle}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => setLanguage(language === 'bn' ? 'en' : 'bn')}
            className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#FFFFFF] dark:bg-[#121E3A] text-xs font-semibold min-h-[40px]"
          >
            {language === 'bn' ? 'English' : 'বাংলা'}
          </button>
          <button
            type="button"
            onClick={cycleTheme}
            aria-label={t.themeLabel}
            className="p-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#FFFFFF] dark:bg-[#121E3A] min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <ThemeIcon className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Full-Screen Desktop Split + Clean Mobile Layout */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-5 lg:px-10 py-6 lg:py-10 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Desktop Editorial Navy Showcase */}
          <div className="hidden lg:flex lg:col-span-6 rounded-3xl bg-gradient-to-br from-[#060E1A] via-[#0A192F] to-[#132B52] text-white p-10 flex-col justify-between relative overflow-hidden">
            <div className="absolute -right-14 -top-14 w-64 h-64 rounded-full bg-[#059669]/20 blur-2xl pointer-events-none" />
            <div className="relative z-10">
              <span className="inline-block px-3 py-1 rounded-full bg-[#F59E0B] text-[#060E1A] text-xs font-bold mb-4">
                {t.heroPill}
              </span>
              <h1 className="text-3xl xl:text-4xl font-bold leading-snug text-white">
                {t.heroHeading}
              </h1>
              <p className="mt-3 text-base text-[#E2E8F0] leading-relaxed max-w-lg">
                {t.heroSubtitle}
              </p>
            </div>

            <div className="relative z-10 grid grid-cols-3 gap-4 pt-6 border-t border-white/10">
              <div className="flex items-start gap-2.5">
                <BookOpen className="w-5 h-5 text-[#A7F3D0] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold">{language === 'bn' ? 'শ্রেণি ৫–১২' : 'Class 5–12'}</div>
                  <div className="text-xs text-slate-300 mt-0.5">{language === 'bn' ? '৩১ ডিসেম্বর মেয়াদ' : 'Valid Dec 31'}</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Headphones className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold">{language === 'bn' ? 'অডিও রিডার' : 'Audio Speech'}</div>
                  <div className="text-xs text-slate-300 mt-0.5">0.75x – 2.0x</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <ScanText className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold">{language === 'bn' ? 'স্মার্ট OCR' : 'Smart OCR'}</div>
                  <div className="text-xs text-slate-300 mt-0.5">{language === 'bn' ? 'বাংলা + ইংরেজি' : 'ben + eng'}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Auth Card */}
          <div className="lg:col-span-6 rounded-3xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-6 sm:p-10 flex flex-col justify-center shadow-sm">
            <div className="w-full max-w-md mx-auto">
              <h2 className="text-xl sm:text-2xl font-bold text-[#0B1220] dark:text-[#F8FAFC]">
                {mode === 'login' ? t.loginTitle : mode === 'register' ? t.registerTitle : t.forgotTitle}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                {mode === 'login' ? t.loginSubtitle : mode === 'register' ? t.registerSubtitle : t.forgotSubtitle}
              </p>

              {error && (
                <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              {successMsg && (
                <div className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-3.5 py-2.5 text-xs text-[#059669] dark:text-emerald-300">
                  {successMsg}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
                {mode === 'register' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {t.fullName}
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder={language === 'bn' ? 'আপনার নাম লিখুন' : 'Your full name'}
                          className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] text-sm text-[#0B1220] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#059669] min-h-[44px]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {t.phoneOptional}
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="01XXXXXXXXX"
                          className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] text-sm text-[#0B1220] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#059669] min-h-[44px]"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t.email}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@example.com"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] text-sm text-[#0B1220] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#059669] min-h-[44px]"
                    />
                  </div>
                </div>

                {mode !== 'forgot' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.password}
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('forgot');
                            setError(null);
                            setSuccessMsg(null);
                          }}
                          className="text-xs font-medium text-[#059669] hover:underline"
                        >
                          {t.forgotLink}
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] text-sm text-[#0B1220] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#059669] min-h-[44px]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label="Toggle password visibility"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.confirmPassword}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] text-sm text-[#0B1220] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#059669] min-h-[44px]"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white font-semibold text-sm py-3 px-4 transition-colors min-h-[46px]"
                >
                  <span>
                    {loading
                      ? t.loading
                      : mode === 'login'
                      ? t.loginBtn
                      : mode === 'register'
                      ? t.registerBtn
                      : t.sendResetBtn}
                  </span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-[#E2E8F0] dark:border-[#2D3F6E] text-center text-xs text-slate-600 dark:text-slate-400">
                {mode === 'login' ? (
                  <span>
                    {t.noAccount}{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setError(null);
                        setSuccessMsg(null);
                      }}
                      className="font-semibold text-[#059669] hover:underline"
                    >
                      {t.createOne}
                    </button>
                  </span>
                ) : (
                  <span>
                    {mode === 'register' ? `${t.hasAccount} ` : ''}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setError(null);
                        setSuccessMsg(null);
                      }}
                      className="font-semibold text-[#059669] hover:underline"
                    >
                      {t.backToLogin}
                    </button>
                  </span>
                )}
              </div>

              <div className="mt-4 lg:hidden">
                <PWAInstallButton />
              </div>

              <div className="mt-4 flex items-center justify-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                <a href={PRIVACY_POLICY_URL} target="_blank" rel="noreferrer" className="hover:text-[#059669]">
                  {t.privacyPolicy}
                </a>
                <span aria-hidden="true">·</span>
                <a href={TERMS_URL} target="_blank" rel="noreferrer" className="hover:text-[#059669]">
                  {t.termsOfService}
                </a>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
