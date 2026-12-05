import React from 'react';
import { signOut } from 'firebase/auth';
import {
  Bell,
  BookOpen,
  CheckCircle2,
  Crown,
  Home,
  LogOut,
  Monitor,
  Moon,
  Search,
  Sun,
  User as UserIcon,
  WifiOff,
  X,
} from 'lucide-react';
import { auth } from '../config/firebase';
import { useApp } from '../context/AppContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { hasActiveClassSubscription } from '../services/subscriptionService';
import type { AppTab, ThemeMode } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

export const NavigationShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeTab,
    setActiveTab,
    t,
    language,
    setLanguage,
    themeMode,
    setThemeMode,
    profile,
    classes,
    paymentRequests,
    externalSubs,
    notices,
    globalSearch,
    setGlobalSearch,
  } = useApp();
  const isOnline = useOnlineStatus();

  const navItems: { id: AppTab; label: string; icon: React.FC<{ className?: string }>; badge?: number }[] = [
    { id: 'home', label: t.navHome, icon: Home },
    { id: 'library', label: t.navLibrary, icon: BookOpen },
    { id: 'notices', label: t.navNotices, icon: Bell, badge: notices.length > 0 ? notices.length : undefined },
    { id: 'profile', label: t.navProfile, icon: UserIcon },
  ];

  const cycleTheme = () => {
    const order: ThemeMode[] = ['light', 'dark', 'system'];
    setThemeMode(order[(order.indexOf(themeMode) + 1) % order.length]);
  };
  const ThemeIcon = themeMode === 'light' ? Sun : themeMode === 'dark' ? Moon : Monitor;

  const activeClassesList = classes.filter((cls) =>
    ['all', 'science', 'humanities', 'business'].some((st) =>
      hasActiveClassSubscription(profile, cls.id, st, paymentRequests, externalSubs)
    )
  );

  const usernameHandle = profile?.email
    ? `@${profile.email.split('@')[0]}`
    : '@student';

  return (
    <div className="min-h-screen w-full bg-[#F8FAFC] dark:bg-[#091124] text-[#0B1220] dark:text-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Desktop Sleek Fixed Left Sidebar (lg: >= 1024px) */}
      <aside className="hidden lg:flex lg:w-[260px] lg:flex-col lg:fixed lg:inset-y-0 bg-[#0A192F] dark:bg-[#091124] border-r border-slate-800/80 dark:border-[#2D3F6E]/60 text-white z-30 shrink-0">
        {/* Top Brand Header */}
        <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#FFFFFF] flex items-center justify-center shrink-0 shadow-sm">
            <BookOpen className="w-6 h-6 text-[#0A192F]" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-bold text-white leading-tight truncate">
              {language === 'en' ? 'BOIGHOR' : 'বইঘর'}
            </div>
            <div className="text-[11px] font-medium text-[#A7F3D0] truncate mt-0.5">
              {t.headerSubtitle}
            </div>
          </div>
        </div>

        {/* Student Quick Badge */}
        {profile && (
          <div className="mx-4 mt-4 p-3 rounded-2xl bg-white/8 border border-white/10 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center text-xl shrink-0">
              {profile.avatar || '🎓'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white truncate">{profile.name}</div>
              <div className="text-[11px] text-[#A7F3D0] truncate font-mono">{usernameHandle}</div>
            </div>
          </div>
        )}

        {/* 4 Navigation Items */}
        <nav className="flex-1 px-4 py-5 space-y-1.5 overflow-y-auto" aria-label="Desktop Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition-colors min-h-[44px] ${
                  active
                    ? 'bg-[#059669] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`text-xs tabular-nums font-bold ${
                      active ? 'text-white' : 'text-[#A7F3D0]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Quick Controls inside Sidebar */}
        <div className="p-4 border-t border-white/10 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={cycleTheme}
              aria-label={t.themeLabel}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white min-h-[38px]"
            >
              <ThemeIcon className="w-3.5 h-3.5" />
              <span>
                {themeMode === 'light'
                  ? t.themeLight
                  : themeMode === 'dark'
                  ? t.themeDark
                  : t.themeSystem}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setLanguage(language === 'bn' ? 'en' : 'bn')}
              className="inline-flex items-center justify-center px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white min-h-[38px]"
            >
              {language === 'bn' ? 'English' : 'বাংলা'}
            </button>
          </div>

          <PWAInstallButton />

          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-200 text-xs font-semibold min-h-[40px] transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.logoutBtn}</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace (100% remaining viewport width on Desktop, full width on Mobile) */}
      <div className="flex-1 min-w-0 lg:pl-[260px] flex flex-col min-h-screen">
        {!isOnline && (
          <div className="bg-[#F59E0B] text-[#060E1A] px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 z-30">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{t.offlineBanner}</span>
          </div>
        )}

        {/* Desktop Full-Width Sticky Header Bar */}
        <header className="hidden lg:flex sticky top-0 z-20 h-16 bg-[#FFFFFF]/95 dark:bg-[#121E3A]/95 backdrop-blur-md border-b border-[#E2E8F0] dark:border-[#2D3F6E] px-8 items-center justify-between gap-6">
          <div className="min-w-0 shrink-0">
            <p className="text-sm font-bold text-[#0B1220] dark:text-[#F8FAFC] truncate">
              {t.headerGreetingPrefix} {profile?.name || (language === 'en' ? 'Student' : 'শিক্ষার্থী')}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {t.headerTagline}
            </p>
          </div>

          {/* Integrated Wide Search Bar */}
          <div className="flex-1 max-w-xl">
            <div className="bg-[#F8FAFC] dark:bg-[#091124] rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] px-3.5 h-10 flex items-center gap-2.5 focus-within:ring-2 focus-within:ring-[#059669]">
              <Search className="w-4 h-4 text-[#0A192F] dark:text-slate-300 shrink-0" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={t.homeSearchPlaceholder}
                className="w-full bg-transparent text-xs text-[#0B1220] dark:text-[#F8FAFC] placeholder:text-slate-400 focus:outline-none"
              />
              {globalSearch && (
                <button
                  type="button"
                  onClick={() => setGlobalSearch('')}
                  aria-label="Clear search"
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Subscription Status & Notification Bell */}
          <div className="flex items-center gap-3 shrink-0">
            {activeClassesList.length > 0 ? (
              <button
                type="button"
                onClick={() => setActiveTab('library')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#D1FAE5] dark:bg-[#0D332B] text-[#065F46] dark:text-[#A7F3D0] text-xs font-bold whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />
                <span>
                  {activeClassesList.length}{' '}
                  {language === 'bn' ? 'টি শ্রেণি সক্রিয়' : 'Active Class'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('library')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FEF3C7] dark:bg-[#332409] text-[#78350F] dark:text-[#FDE68A] text-xs font-bold whitespace-nowrap"
              >
                <Crown className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>{t.freePlanLabel}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('notices')}
              aria-label={t.navNotices}
              className="w-10 h-10 rounded-full bg-[#F8FAFC] dark:bg-[#091124] border border-[#CBD5E1] dark:border-[#2D3F6E] hover:border-[#059669] flex items-center justify-center text-[#0A192F] dark:text-[#F8FAFC] transition-colors"
            >
              <Bell className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 pb-24 lg:pb-10 w-full">
          {children}
        </main>
      </div>

      {/* Mobile Fixed 4-Tab Material 3 Bottom Navigation Bar (< 1024px) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FFFFFF] dark:bg-[#121E3A] border-t border-[#E2E8F0] dark:border-[#2D3F6E] pb-safe"
        aria-label="Mobile Bottom Navigation"
      >
        <div className="grid grid-cols-4 h-[72px] items-center px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="flex flex-col items-center justify-center gap-1 h-full min-h-[48px] focus-visible:outline-none group"
              >
                <span
                  className={`w-16 h-8 rounded-full flex items-center justify-center transition-colors duration-150 ${
                    active
                      ? 'bg-[#E0EDFB] dark:bg-[#1E3A5F] text-[#0B1220] dark:text-[#F8FAFC]'
                      : 'text-[#4B5563] dark:text-slate-400 group-hover:bg-slate-100 dark:group-hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className="w-[20px] h-[20px]" />
                </span>
                <span
                  className={`text-[11px] leading-none whitespace-nowrap ${
                    active
                      ? 'font-bold text-[#0B1220] dark:text-[#F8FAFC]'
                      : 'font-medium text-[#4B5563] dark:text-slate-400'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
