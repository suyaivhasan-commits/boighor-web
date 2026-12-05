import React, { useMemo } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Crown,
  FileText,
  Megaphone,
  School,
  Search,
  X,
} from 'lucide-react';
import { isClassStreamEnabled } from '../constants/defaults';
import { useApp } from '../context/AppContext';
import { updateSelectedClassInProfile } from '../services/firebaseDataService';
import { hasActiveClassSubscription, isBookUnlocked } from '../services/subscriptionService';
import type { BookItem, ClassItem, StreamType } from '../types';
import { BookCover } from './BookCover';

export const HomeScreen: React.FC = () => {
  const {
    profile,
    classes,
    books,
    notices,
    paymentRequests,
    externalSubs,
    globalSearch,
    setGlobalSearch,
    setSelectedClassId,
    setSelectedStream,
    setSelectedCategory,
    setActiveTab,
    setReaderBook,
    setSubModalClass,
    setStreamModalClass,
    t,
    language,
  } = useApp();

  const firstNotice = notices[0] || null;

  const isAnyStreamSubscribedForClass = (cls: ClassItem): boolean => {
    const streamsToCheck: StreamType[] = ['all', 'science', 'humanities', 'business'];
    return streamsToCheck.some((st) =>
      hasActiveClassSubscription(profile, cls.id, st, paymentRequests, externalSubs)
    );
  };

  const activeSubscribedClasses = useMemo(
    () => classes.filter((cls) => isAnyStreamSubscribedForClass(cls)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [classes, profile, paymentRequests, externalSubs]
  );

  // Books the student has active access to, sorted newest first, filtered live by search bar
  const accessibleRecentBooks = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    const classMap = new Map(classes.map((c) => [c.id, `${c.name} ${c.nameEn || ''}`]));

    return books
      .filter((book) => isBookUnlocked(book, profile, paymentRequests, externalSubs))
      .filter((book) => {
        if (!q) return true;
        const clsLabel = classMap.get(book.classId) || book.className || '';
        const haystack = `${book.title} ${book.titleEn || ''} ${book.subjectName || ''} ${clsLabel}`.toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
      .slice(0, 10);
  }, [books, classes, profile, paymentRequests, externalSubs, globalSearch]);

  const findActiveStreamForClass = (cls: ClassItem): StreamType | null => {
    const streamsToCheck: StreamType[] = ['science', 'humanities', 'business', 'all'];
    for (const st of streamsToCheck) {
      if (hasActiveClassSubscription(profile, cls.id, st, paymentRequests, externalSubs)) {
        return st;
      }
    }
    return null;
  };

  const handleClassCardClick = async (cls: ClassItem) => {
    const hasStreams = Boolean(cls.hasStreams ?? cls.hasStream ?? isClassStreamEnabled(cls.id));

    if (hasStreams) {
      const activeStream = findActiveStreamForClass(cls);
      if (activeStream) {
        setSelectedClassId(cls.id);
        setSelectedStream(activeStream);
        setSelectedCategory('all');
        if (profile) {
          void updateSelectedClassInProfile(profile.uid, cls, activeStream).catch(() => {});
        }
        setActiveTab('library');
      } else {
        setStreamModalClass(cls);
      }
      return;
    }

    const subscribed = hasActiveClassSubscription(profile, cls.id, 'all', paymentRequests, externalSubs);
    if (subscribed) {
      setSelectedClassId(cls.id);
      setSelectedStream('all');
      setSelectedCategory('all');
      if (profile) {
        void updateSelectedClassInProfile(profile.uid, cls, 'all').catch(() => {});
      }
      setActiveTab('library');
    } else {
      setSelectedClassId(cls.id);
      setSubModalClass(cls);
    }
  };

  const handleCategoryShortcut = (cat: 'main_textbook' | 'notes_guide') => {
    setSelectedCategory(cat);
    setActiveTab('library');
  };

  const handleBookClick = (book: BookItem) => {
    setReaderBook(book);
  };

  const defaultSubClass = classes.find((c) => c.id === profile?.currentClassId) || classes[0];

  return (
    <div className="pb-8">
      {/* Mobile-only Rounded Header (BoighorHeader) */}
      <div className="lg:hidden">
        <header className="bg-[#0A192F] rounded-b-[24px] px-[18px] pt-[20px] pb-[28px] text-white">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-[44px] h-[44px] rounded-xl bg-[#FFFFFF] flex items-center justify-center shrink-0 shadow-sm">
                <BookOpen className="w-6 h-6 text-[#0A192F]" />
              </div>
              <div className="min-w-0">
                <h1 className="text-[19px] font-bold text-white leading-tight truncate">
                  {language === 'en' ? 'BOIGHOR' : 'বইঘর'}
                </h1>
                <p className="text-[11px] font-medium text-[#A7F3D0] truncate mt-0.5">
                  {t.headerSubtitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('notices')}
              aria-label={t.navNotices}
              className="w-[42px] h-[42px] rounded-full bg-white/20 hover:bg-white/30 transition-colors flex items-center justify-center shrink-0"
            >
              <Bell className="w-5 h-5 text-white" />
            </button>
          </div>

          <div className="mt-4">
            <p className="text-[15px] font-bold text-white truncate">
              {t.headerGreetingPrefix} {profile?.name || (language === 'en' ? 'Student' : 'শিক্ষার্থী')}
            </p>
            <p className="text-[12px] text-[#E2E8F0] mt-0.5 line-clamp-1">
              {t.headerTagline}
            </p>
          </div>
        </header>

        {/* Mobile Floating Search Bar overlapping header bottom */}
        <div className="-mt-3.5 mx-5 relative z-10">
          <div className="bg-[#FFFFFF] dark:bg-[#121E3A] rounded-2xl border border-[#CBD5E1] dark:border-[#2D3F6E] shadow-sm px-3.5 h-12 flex items-center gap-2.5">
            <Search className="w-4 h-4 text-[#0A192F] dark:text-[#F8FAFC] shrink-0" />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder={t.homeSearchPlaceholder}
              className="w-full bg-transparent text-sm text-[#0B1220] dark:text-[#F8FAFC] placeholder:text-slate-400 focus:outline-none"
            />
            {globalSearch && (
              <button
                type="button"
                onClick={() => setGlobalSearch('')}
                aria-label="Clear search"
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Dashboard Content (Edge-to-Edge on Desktop, Padded on Mobile) */}
      <div className="px-5 lg:px-8 pt-4 lg:pt-7 space-y-6">
        {/* Hero Split Banner */}
        <section className="rounded-2xl lg:rounded-[22px] bg-gradient-to-br from-[#060E1A] via-[#0A192F] to-[#132B52] p-5 lg:p-7 relative overflow-hidden">
          <div className="absolute -right-10 -bottom-12 w-52 h-52 rounded-full bg-[#059669]/20 blur-2xl pointer-events-none" />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-xl">
              <span className="inline-block px-3 py-0.5 rounded-full bg-[#F59E0B] text-[#060E1A] text-[11px] font-bold">
                {t.heroPill}
              </span>
              <h2 className="mt-2.5 text-lg lg:text-2xl font-bold text-white leading-snug">
                {t.heroHeading}
              </h2>
              <p className="mt-1 text-xs lg:text-sm text-[#E2E8F0]">
                {t.heroSubtitle}
              </p>
            </div>

            {/* Desktop Quick Status Card */}
            <div className="hidden lg:flex flex-col justify-between rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm p-4 min-w-[280px] max-w-xs shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#A7F3D0]">
                  {t.myActiveSubs}
                </span>
                {activeSubscribedClasses.length > 0 ? (
                  <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                ) : (
                  <Crown className="w-4 h-4 text-[#F59E0B]" />
                )}
              </div>
              <div className="mt-1.5 text-sm font-bold text-white truncate">
                {activeSubscribedClasses.length > 0
                  ? activeSubscribedClasses
                      .map((c) => (language === 'en' && c.nameEn ? c.nameEn : c.name))
                      .join(', ')
                  : t.freePlanLabel}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (activeSubscribedClasses.length > 0) {
                    setActiveTab('library');
                  } else if (defaultSubClass) {
                    const hasStreams = Boolean(
                      defaultSubClass.hasStreams ??
                        defaultSubClass.hasStream ??
                        isClassStreamEnabled(defaultSubClass.id)
                    );
                    if (hasStreams) setStreamModalClass(defaultSubClass);
                    else setSubModalClass(defaultSubClass);
                  }
                }}
                className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold transition-colors"
              >
                <span>
                  {activeSubscribedClasses.length > 0 ? t.goToLibrary : t.getSubscription}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Class Selection (Classes 5 to 12) — 3 cols Mobile, 4 cols Desktop */}
        <section>
          <div className="flex items-center gap-2 mb-3.5">
            <School className="w-5 h-5 text-[#0A192F] dark:text-[#A7F3D0]" />
            <h2 className="text-[15px] lg:text-base font-bold text-[#0B1220] dark:text-[#F8FAFC]">
              {t.chooseClassHeading}
            </h2>
          </div>

          <div className="grid grid-cols-3 lg:grid-cols-4 gap-2.5 lg:gap-4">
            {classes.map((cls) => {
              const isSubscribed = isAnyStreamSubscribedForClass(cls);
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => void handleClassCardClick(cls)}
                  className="relative h-[95px] lg:h-[112px] rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] flex flex-col items-center justify-center gap-[6px] lg:gap-2 px-2 text-center transition-all hover:border-[#059669] dark:hover:border-[#059669] lg:hover:shadow-md lg:hover:-translate-y-0.5 active:scale-[0.98]"
                >
                  {isSubscribed && (
                    <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-full bg-[#D1FAE5] dark:bg-[#0D332B] text-[#059669] dark:text-[#A7F3D0] text-[9px] font-bold">
                      {t.activeBadge}
                    </span>
                  )}
                  <span className="w-9 h-9 lg:w-10 lg:h-10 rounded-full bg-[#E0EDFB] dark:bg-[#1E3A5F] flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4 lg:w-5 lg:h-5 text-[#0A192F] dark:text-[#E0EDFB]" />
                  </span>
                  <span className="text-xs lg:text-sm font-bold text-[#0B1220] dark:text-[#F8FAFC] leading-tight line-clamp-2">
                    {language === 'en' && cls.nameEn ? cls.nameEn : cls.name}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Bento Split Row: Categories + Announcement Spotlight */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Book Categories */}
          <div className={firstNotice ? 'lg:col-span-6 flex flex-col' : 'lg:col-span-12 flex flex-col'}>
            <h2 className="text-[15px] lg:text-base font-bold text-[#0B1220] dark:text-[#F8FAFC] mb-3">
              {t.categoriesHeading}
            </h2>
            <div className="grid grid-cols-2 gap-3 flex-1">
              <button
                type="button"
                onClick={() => handleCategoryShortcut('main_textbook')}
                className="rounded-2xl bg-[#E0EDFB] dark:bg-[#16284A] border border-[#BFDBFE] dark:border-[#2D3F6E] p-3.5 lg:p-4 flex items-center gap-3 text-left transition-all hover:shadow-sm active:scale-[0.98]"
              >
                <span className="w-10 h-10 rounded-xl bg-[#0A192F] text-white flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs lg:text-sm font-bold text-[#0B1220] dark:text-[#F8FAFC] truncate">
                    {t.categoryTextbook}
                  </div>
                  <div className="text-[11px] text-[#334155] dark:text-slate-300 truncate mt-0.5">
                    {t.catTextbookSub}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#0A192F] dark:text-slate-300 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => handleCategoryShortcut('notes_guide')}
                className="rounded-2xl bg-[#D1FAE5] dark:bg-[#0D332B] border border-[#A7F3D0] dark:border-[#1E5E4F] p-3.5 lg:p-4 flex items-center gap-3 text-left transition-all hover:shadow-sm active:scale-[0.98]"
              >
                <span className="w-10 h-10 rounded-xl bg-[#059669] text-white flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs lg:text-sm font-bold text-[#0B1220] dark:text-[#F8FAFC] truncate">
                    {language === 'bn' ? 'নোট ও গাইড' : t.categoryGuide}
                  </div>
                  <div className="text-[11px] text-[#065F46] dark:text-emerald-300 truncate mt-0.5">
                    {t.catGuideSub}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#059669] dark:text-emerald-300 shrink-0" />
              </button>
            </div>
          </div>

          {/* Latest Announcement Spotlight */}
          {firstNotice && (
            <div className="lg:col-span-6 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[15px] lg:text-base font-bold text-[#0B1220] dark:text-[#F8FAFC] hidden lg:block">
                  {t.latestNotices}
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('notices')}
                  className="hidden lg:inline-flex items-center gap-1 text-xs font-bold text-[#047857] dark:text-emerald-400 hover:underline"
                >
                  <span>{t.allNoticesBtn}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('notices')}
                className="flex-1 w-full rounded-2xl bg-[#FEF3C7] dark:bg-[#332409] border border-[#FDE68A] dark:border-[#78350F] p-4 flex items-start gap-3 text-left transition-all hover:shadow-sm active:scale-[0.99]"
              >
                <Megaphone className="w-5 h-5 text-[#78350F] dark:text-[#FCD34D] shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs lg:text-sm font-bold text-[#78350F] dark:text-[#FDE68A] truncate">
                    {language === 'en' && firstNotice.titleEn ? firstNotice.titleEn : firstNotice.title}
                  </h3>
                  <p className="mt-1 text-xs text-[#92400E] dark:text-[#FDE68A]/90 line-clamp-2 leading-relaxed">
                    {language === 'en' && firstNotice.bodyEn ? firstNotice.bodyEn : firstNotice.body}
                  </p>
                </div>
              </button>
            </div>
          )}
        </section>

        {/* Recently Added Books — Multi-column Desktop Grid (BookCardTwoColumn: clean cover + centered title) */}
        <section>
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-[15px] lg:text-base font-bold text-[#0B1220] dark:text-[#F8FAFC]">
              {t.recentBooksHeading}
            </h2>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setActiveTab('library');
              }}
              className="text-xs font-bold text-[#047857] dark:text-emerald-400 inline-flex items-center gap-1 min-h-[36px] hover:underline"
            >
              <span>{t.viewAll}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {accessibleRecentBooks.length === 0 ? (
            <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-6 text-center space-y-3">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {globalSearch.trim()
                  ? t.noBooksFound
                  : language === 'bn'
                  ? 'আপনার শ্রেণি নির্বাচন করে বই আনলক করুন অথবা লাইব্রেরি দেখুন।'
                  : 'Select your class to unlock books or browse the Library.'}
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('library')}
                className="px-4 py-2 rounded-xl bg-[#0A192F] dark:bg-[#059669] text-white text-xs font-semibold"
              >
                {t.openLibrary}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {accessibleRecentBooks.map((book) => (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => handleBookClick(book)}
                  className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-3 flex flex-col items-center text-center hover:border-[#059669] hover:shadow-md transition-all"
                >
                  <div className="w-full h-[185px] rounded-xl overflow-hidden mb-3">
                    <BookCover book={book} className="w-full h-full" />
                  </div>
                  <h3 className="text-xs sm:text-sm font-bold text-[#0B1220] dark:text-[#F8FAFC] line-clamp-2 leading-snug">
                    {book.title}
                  </h3>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
