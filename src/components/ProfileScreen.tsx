import React, { useEffect, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Crown,
  ExternalLink,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  ShieldAlert,
  Sun,
  Trash2,
  XCircle,
} from 'lucide-react';
import { auth } from '../config/firebase';
import { AVATAR_EMOJIS, PRIVACY_POLICY_URL, TERMS_URL } from '../constants/defaults';
import { useApp } from '../context/AppContext';
import {
  changeStudentPassword,
  deleteStudentAccount,
  updateSelectedClassInProfile,
  updateStudentProfile,
} from '../services/firebaseDataService';
import { hasActiveClassSubscription } from '../services/subscriptionService';
import type { StreamType, ThemeMode } from '../types';
import { formatDhakaDateTime, getDhakaYear } from '../utils/dateTime';
import { PWAInstallButton } from './PWAInstallButton';

export const ProfileScreen: React.FC = () => {
  const {
    profile,
    classes,
    paymentRequests,
    externalSubs,
    themeMode,
    setThemeMode,
    language,
    setLanguage,
    setSelectedClassId,
    t,
  } = useApp();

  const [nameInput, setNameInput] = useState(profile?.name || '');
  const [savingName, setSavingName] = useState(false);
  const [nameNotice, setNameNotice] = useState<string | null>(null);

  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passLoading, setPassLoading] = useState(false);
  const [passMsg, setPassMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePass, setDeletePass] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.name) setNameInput(profile.name);
  }, [profile?.name]);

  if (!profile) return null;

  const dhakaYear = getDhakaYear();
  const usernameHandle = profile.email ? `@${profile.email.split('@')[0]}` : '@student';

  const activeClasses = classes.filter((cls) =>
    (['all', 'science', 'humanities', 'business'] as StreamType[]).some((st) =>
      hasActiveClassSubscription(profile, cls.id, st, paymentRequests, externalSubs)
    )
  );

  const handleAvatarChange = async (emoji: string) => {
    await updateStudentProfile(profile.uid, { avatar: emoji }).catch(() => {});
  };

  const handleNameSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    setSavingName(true);
    setNameNotice(null);
    try {
      await updateStudentProfile(profile.uid, { name: nameInput.trim() });
      setNameNotice(t.nameSaved);
      setTimeout(() => setNameNotice(null), 2500);
    } finally {
      setSavingName(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    if (newPass.length < 6) {
      setPassMsg({
        type: 'err',
        text: language === 'bn' ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' : 'Password must be at least 6 characters.',
      });
      return;
    }
    setPassLoading(true);
    try {
      await changeStudentPassword(currPass, newPass);
      setCurrPass('');
      setNewPass('');
      setPassMsg({ type: 'ok', text: t.passwordUpdated });
    } catch {
      setPassMsg({
        type: 'err',
        text: language === 'bn' ? 'বর্তমান পাসওয়ার্ড সঠিক নয়।' : 'Current password is incorrect.',
      });
    } finally {
      setPassLoading(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    if (!deletePass) return;
    setDeleteLoading(true);
    try {
      await deleteStudentAccount(deletePass);
      setShowDeleteModal(false);
    } catch {
      setDeleteError(
        language === 'bn'
          ? 'পাসওয়ার্ড যাচাই ব্যর্থ হয়েছে। সঠিক পাসওয়ার্ড দিন।'
          : 'Password verification failed. Please enter your current password.'
      );
    } finally {
      setDeleteLoading(false);
    }
  };

  const themeOptions: { id: ThemeMode; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'light', label: t.themeLight, icon: Sun },
    { id: 'dark', label: t.themeDark, icon: Moon },
    { id: 'system', label: t.themeSystem, icon: Monitor },
  ];

  return (
    <div className="space-y-5 pb-8">
      {/* Mobile Header */}
      <header className="lg:hidden bg-[#0A192F] rounded-b-[24px] px-5 pt-5 pb-5 text-white flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-full bg-white/15 flex items-center justify-center text-2xl shrink-0">
            {profile.avatar || '🎓'}
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold text-white truncate">{profile.name}</h1>
            <p className="text-[11px] text-[#A7F3D0] truncate">{profile.currentClassName}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void signOut(auth)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold text-white min-h-[38px] shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{t.logoutBtn}</span>
        </button>
      </header>

      <div className="px-5 lg:px-8 lg:pt-7 space-y-6">
        <div className="hidden lg:flex items-center justify-between">
          <h1 className="text-2xl font-bold text-[#0B1220] dark:text-[#F8FAFC]">
            {t.profileTitle}
          </h1>
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#FFFFFF] dark:bg-[#121E3A] text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 min-h-[42px]"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.logoutBtn}</span>
          </button>
        </div>

        {/* Desktop 2-Column Grid: Left (lg:col-span-5) Navy Dashboard + Active Subs, Right (lg:col-span-7) Settings & History */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column */}
          <div className="lg:col-span-5 space-y-5">
            {/* Navy Profile Dashboard Card */}
            <section className="rounded-2xl bg-[#0A192F] text-white p-5 sm:p-6 space-y-5">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center text-3xl shrink-0">
                  {profile.avatar || '🎓'}
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-white truncate">{profile.name}</h2>
                  <p className="text-xs font-mono text-[#A7F3D0] truncate">{usernameHandle}</p>
                  <p className="text-xs text-[#E2E8F0] mt-0.5 truncate">{profile.currentClassName}</p>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#E2E8F0] mb-2">
                  {t.chooseAvatar}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {AVATAR_EMOJIS.map((emoji) => {
                    const selected = (profile.avatar || '🎓') === emoji;
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => void handleAvatarChange(emoji)}
                        className={`h-11 rounded-xl text-xl flex items-center justify-center border transition-transform active:scale-95 ${
                          selected
                            ? 'border-[#059669] bg-[#059669]/30 ring-2 ring-[#059669]'
                            : 'border-white/15 bg-white/10 hover:bg-white/20'
                        }`}
                      >
                        {emoji}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Read-only Email & Phone */}
              <div className="pt-4 border-t border-white/10 space-y-2.5">
                <div className="text-[11px] font-semibold text-[#A7F3D0]">
                  {t.readOnlyInfo}
                </div>
                <div className="rounded-xl bg-white/10 border border-white/10 p-3">
                  <div className="text-[10px] text-slate-300">{t.email}</div>
                  <div className="text-xs font-medium text-white mt-0.5 truncate select-all">
                    {profile.email}
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/10 p-3">
                  <div className="text-[10px] text-slate-300">{t.phoneLabel}</div>
                  <div className="text-xs font-medium text-white mt-0.5 truncate font-mono tabular-nums">
                    {profile.phone || t.notProvided}
                  </div>
                </div>
              </div>
            </section>

            {/* My Active Subscriptions Card */}
            <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#0B1220] dark:text-[#F8FAFC] flex items-center gap-2">
                  <Crown className="w-4 h-4 text-[#F59E0B]" />
                  <span>{t.myActiveSubs}</span>
                </h2>
                {activeClasses.length > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#D1FAE5] dark:bg-[#0D332B] text-[#059669] dark:text-[#A7F3D0] text-[10px] font-bold">
                    {t.statusApproved}
                  </span>
                )}
              </div>

              {activeClasses.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {language === 'bn'
                    ? 'আপনার এখনো কোনো সক্রিয় শ্রেণি সাবস্ক্রিপশন নেই।'
                    : 'You do not have any active class subscription yet.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {activeClasses.map((cls) => (
                    <div
                      key={cls.id}
                      className="rounded-xl bg-[#F8FAFC] dark:bg-[#091124] border border-[#E2E8F0] dark:border-[#2D3F6E] p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#0B1220] dark:text-[#F8FAFC]">
                          {language === 'en' && cls.nameEn ? cls.nameEn : cls.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {language === 'bn' ? `মেয়াদ: ৩১ ডিসেম্বর ${dhakaYear}` : `Expires: Dec 31, ${dhakaYear}`}
                        </div>
                      </div>
                      <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Column */}
          <div className="lg:col-span-7 space-y-5">
            {/* Edit Name & Current Class */}
            <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-5 space-y-4">
              <form onSubmit={handleNameSave} className="space-y-2.5">
                <label className="block text-xs font-bold text-[#0B1220] dark:text-[#F8FAFC]">
                  {t.editName}
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    required
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] text-sm text-[#0B1220] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#059669] min-h-[42px]"
                  />
                  <button
                    type="submit"
                    disabled={savingName}
                    className="px-5 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold whitespace-nowrap min-h-[42px]"
                  >
                    {savingName ? t.loading : t.saveName}
                  </button>
                </div>
                {nameNotice && (
                  <p className="text-xs text-[#059669] dark:text-emerald-400 font-medium">{nameNotice}</p>
                )}
              </form>

              <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#2D3F6E]">
                <label className="block text-xs font-bold text-[#0B1220] dark:text-[#F8FAFC] mb-1.5">
                  {t.currentClass}
                </label>
                <select
                  value={profile.currentClassId}
                  onChange={(e) => {
                    const cls = classes.find((c) => c.id === e.target.value);
                    if (cls) {
                      setSelectedClassId(cls.id);
                      void updateSelectedClassInProfile(profile.uid, cls);
                    }
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] text-sm font-medium text-[#0B1220] dark:text-[#F8FAFC] min-h-[42px]"
                >
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {language === 'en' && cls.nameEn ? cls.nameEn : cls.name}
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {/* Theme & Language */}
            <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-5 space-y-4">
              <h2 className="text-sm font-bold text-[#0B1220] dark:text-[#F8FAFC]">
                {t.appearanceTitle}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                    {t.themeLabel}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {themeOptions.map((opt) => {
                      const Icon = opt.icon;
                      const active = themeMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setThemeMode(opt.id)}
                          className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs font-medium min-h-[40px] transition-colors ${
                            active
                              ? 'border-[#059669] bg-[#059669]/10 text-[#059669] dark:text-emerald-400 font-bold'
                              : 'border-[#CBD5E1] dark:border-[#2D3F6E] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                    {t.languageLabel}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setLanguage('bn')}
                      className={`py-2 px-3 rounded-xl border text-xs font-medium min-h-[40px] ${
                        language === 'bn'
                          ? 'border-[#059669] bg-[#059669]/10 text-[#059669] dark:text-emerald-400 font-bold'
                          : 'border-[#CBD5E1] dark:border-[#2D3F6E] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      বাংলা
                    </button>
                    <button
                      type="button"
                      onClick={() => setLanguage('en')}
                      className={`py-2 px-3 rounded-xl border text-xs font-medium min-h-[40px] ${
                        language === 'en'
                          ? 'border-[#059669] bg-[#059669]/10 text-[#059669] dark:text-emerald-400 font-bold'
                          : 'border-[#CBD5E1] dark:border-[#2D3F6E] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      English
                    </button>
                  </div>
                </div>
              </div>

              <PWAInstallButton />
            </section>

            {/* Change Password */}
            <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-5">
              <h2 className="text-sm font-bold text-[#0B1220] dark:text-[#F8FAFC] flex items-center gap-2 mb-3.5">
                <KeyRound className="w-4 h-4 text-[#059669]" />
                <span>{t.changePasswordTitle}</span>
              </h2>

              <form onSubmit={handlePasswordChange} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  required
                  value={currPass}
                  onChange={(e) => setCurrPass(e.target.value)}
                  placeholder={t.currentPassword}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] text-xs min-h-[42px]"
                />
                <input
                  type="password"
                  required
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder={t.newPassword}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] text-xs min-h-[42px]"
                />
                {passMsg && (
                  <p
                    className={`sm:col-span-2 text-xs font-medium ${
                      passMsg.type === 'ok' ? 'text-[#059669] dark:text-emerald-400' : 'text-red-500'
                    }`}
                  >
                    {passMsg.text}
                  </p>
                )}
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={passLoading}
                    className="px-5 py-2.5 rounded-xl bg-[#0A192F] dark:bg-[#059669] text-white text-xs font-semibold min-h-[42px]"
                  >
                    {passLoading ? t.loading : t.updatePasswordBtn}
                  </button>
                </div>
              </form>
            </section>

            {/* Payment History */}
            <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-5">
              <h2 className="text-sm font-bold text-[#0B1220] dark:text-[#F8FAFC] mb-3.5">
                {t.paymentHistoryTitle}
              </h2>

              {paymentRequests.length === 0 ? (
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">{t.noPayments}</p>
              ) : (
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#2D3F6E]">
                  {paymentRequests.map((req) => {
                    const statusIcon =
                      req.status === 'APPROVED' ? (
                        <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                      ) : req.status === 'REJECTED' ? (
                        <XCircle className="w-4 h-4 text-red-500" />
                      ) : (
                        <Clock className="w-4 h-4 text-[#F59E0B]" />
                      );
                    const statusText =
                      req.status === 'APPROVED'
                        ? t.statusApproved
                        : req.status === 'REJECTED'
                        ? t.statusRejected
                        : t.statusPending;

                    return (
                      <div key={req.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#0B1220] dark:text-[#F8FAFC]">
                            {req.className}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2">
                            <span>{req.paymentMethodName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{req.transactionId}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{formatDhakaDateTime(req.createdAt, language)}</span>
                          </div>
                          {req.rejectionReason && req.status === 'REJECTED' && (
                            <div className="mt-1 text-xs text-red-500">{req.rejectionReason}</div>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold font-mono tabular-nums text-[#0B1220] dark:text-[#F8FAFC]">
                            ৳{req.amount}
                          </div>
                          <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold">
                            {statusIcon}
                            <span
                              className={
                                req.status === 'APPROVED'
                                  ? 'text-[#059669] dark:text-emerald-400'
                                  : req.status === 'REJECTED'
                                  ? 'text-red-500'
                                  : 'text-[#F59E0B]'
                              }
                            >
                              {statusText}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Legal Links + Account Deletion */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#0B1220] dark:text-[#F8FAFC]">
                  {t.legalTitle}
                </h2>
                <div className="flex flex-col gap-2">
                  <a
                    href={PRIVACY_POLICY_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] text-xs font-medium hover:border-[#059669]"
                  >
                    <span>{t.privacyPolicy}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={TERMS_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] text-xs font-medium hover:border-[#059669]"
                  >
                    <span>{t.termsOfService}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </section>

              <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-red-200 dark:border-red-900/60 p-5 flex flex-col justify-between">
                <div>
                  <h2 className="text-sm font-bold text-red-600 dark:text-red-400 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4" />
                    <span>{t.deleteAccountTitle}</span>
                  </h2>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {t.deleteAccountDesc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDeletePass('');
                    setDeleteError(null);
                    setShowDeleteModal(true);
                  }}
                  className="mt-4 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold min-h-[42px]"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t.deleteAccountBtn}</span>
                </button>
              </section>
            </div>
          </div>
        </div>
      </div>

      {/* Delete Account Password Verification Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-base font-bold">{t.deleteAccountTitle}</h3>
            </div>
            <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {t.confirmDeleteMsg}
            </p>

            <form onSubmit={handleDeleteAccount} className="mt-4 space-y-3.5">
              <input
                type="password"
                required
                value={deletePass}
                onChange={(e) => setDeletePass(e.target.value)}
                placeholder={t.currentPassword}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] text-sm min-h-[44px]"
              />
              {deleteError && (
                <p className="text-xs text-red-600 dark:text-red-400">{deleteError}</p>
              )}
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(false)}
                  className="px-4 py-2 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] text-xs font-medium min-h-[42px]"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={deleteLoading}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold min-h-[42px]"
                >
                  {deleteLoading ? t.loading : t.confirm}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
