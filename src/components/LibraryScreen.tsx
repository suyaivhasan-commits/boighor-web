import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  Crown,
  Lock,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { isClassStreamEnabled } from '../constants/defaults';
import { useApp } from '../context/AppContext';
import { updateSelectedClassInProfile } from '../services/firebaseDataService';
import { hasActiveClassSubscription, isBookUnlocked } from '../services/subscriptionService';
import type { BookCategory, BookItem, ClassItem, StreamType } from '../types';
import { getDhakaYear } from '../utils/dateTime';
import { BookCover } from './BookCover';

export const LibraryScreen: React.FC = () => {
  const {
    profile,
    classes,
    subjects,
    books,
    paymentRequests,
    externalSubs,
    readingProgress,
    selectedClassId,
    setSelectedClassId,
    selectedStream,
    setSelectedStream,
    selectedCategory,
    setSelectedCategory,
    globalSearch,
    setGlobalSearch,
    setReaderBook,
    setSubModalClass,
    setStreamModalClass,
    refreshCatalog,
    catalogLoading,
    t,
    language,
  } = useApp();

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || classes[0],
    [classes, selectedClassId]
  );

  const streamEnabled = isClassStreamEnabled(
    selectedClassId,
    activeClass?.hasStreams ?? activeClass?.hasStream
  );

  const isStreamSubscribed = (st: StreamType) =>
    hasActiveClassSubscription(profile, selectedClassId, st, paymentRequests, externalSubs);

  const isClassActive = useMemo(() => {
    if (!streamEnabled) return isStreamSubscribed('all');
    if (selectedStream !== 'all') return isStreamSubscribed(selectedStream);
    return (['science', 'humanities', 'business', 'all'] as StreamType[]).some((st) =>
      isStreamSubscribed(st)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, selectedClassId, selectedStream, streamEnabled, paymentRequests, externalSubs]);

  const filteredSubjects = useMemo(() => {
    return subjects.filter((s) => {
      if (s.classId && s.classId !== selectedClassId) return false;
      if (streamEnabled && selectedStream !== 'all' && s.stream && s.stream !== 'all') {
        return s.stream.toLowerCase() === selectedStream;
      }
      return true;
    });
  }, [subjects, selectedClassId, streamEnabled, selectedStream]);

  const filteredBooks = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return books.filter((book) => {
      const matchesClass =
        book.classId === selectedClassId ||
        (Array.isArray(book.classIds) && book.classIds.includes(selectedClassId));
      if (!matchesClass) return false;

      if (streamEnabled && selectedStream !== 'all') {
        const bookStreams =
          Array.isArray(book.groups) && book.groups.length > 0
            ? book.groups.map((s) => s.toLowerCase())
            : [(book.stream || 'all').toLowerCase()];
        if (!bookStreams.includes('all') && !bookStreams.includes(selectedStream)) return false;
      }

      if (selectedCategory !== 'all' && book.category !== selectedCategory) return false;

      if (selectedSubjectId !== 'all') {
        if (book.subjectId !== selectedSubjectId && book.subjectName !== selectedSubjectId) {
          return false;
        }
      }

      if (q) {
        const hay = `${book.title} ${book.titleEn || ''} ${book.subjectName || ''} ${book.author || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [books, selectedClassId, streamEnabled, selectedStream, selectedCategory, selectedSubjectId, globalSearch]);

  const handleClassChange = async (cls: ClassItem) => {
    setSelectedClassId(cls.id);
    setSelectedSubjectId('all');
    if (!isClassStreamEnabled(cls.id, cls.hasStreams ?? cls.hasStream)) {
      setSelectedStream('all');
    }
    if (profile) {
      await updateSelectedClassInProfile(profile.uid, cls).catch(() => {});
    }
  };

  const handleUnlockTrigger = () => {
    if (!activeClass) return;
    if (streamEnabled && selectedStream === 'all') {
      setStreamModalClass(activeClass);
    } else {
      setSubModalClass(activeClass);
    }
  };

  const handleBookClick = (book: BookItem) => {
    const unlocked = isBookUnlocked(book, profile, paymentRequests, externalSubs);
    if (unlocked) {
      setReaderBook(book);
    } else {
      handleUnlockTrigger();
    }
  };

  const streamOptions: { id: StreamType; label: string }[] = [
    { id: 'all', label: t.streamAll },
    { id: 'science', label: t.streamScience },
    { id: 'humanities', label: t.streamHumanities },
    { id: 'business', label: t.streamBusiness },
  ];

  const categoryOptions: { id: BookCategory; label: string }[] = [
    { id: 'all', label: t.categoryAll },
    { id: 'main_textbook', label: t.categoryTextbook },
    { id: 'notes_guide', label: t.categoryGuide },
  ];

  const dhakaYear = getDhakaYear();
  const hasAnyFreeOrUnlocked = filteredBooks.some((b) =>
    isBookUnlocked(b, profile, paymentRequests, externalSubs)
  );

  return (
    <div className="space-y-5 pb-8">
      {/* Mobile Compact Header */}
      <header className="lg:hidden bg-[#0A192F] rounded-b-[24px] px-5 pt-5 pb-5 text-white flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-white truncate">{t.libraryTitle}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#E2E8F0]">
            <span>
              {activeClass ? (language === 'en' && activeClass.nameEn ? activeClass.nameEn : activeClass.name) : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {filteredBooks.length} {t.booksCount}
            </span>
            <span aria-hidden="true">·</span>
            {isClassActive ? (
              <span className="inline-flex items-center gap-1 text-[#A7F3D0] font-semibold">
                <CheckCircle2 className="w-3 h-3" />
                <span>{t.activeSubLabel}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[#F59E0B] font-semibold">
                <Lock className="w-3 h-3" />
                <span>{t.locked}</span>
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void refreshCatalog()}
          disabled={catalogLoading}
          aria-label="Refresh library"
          className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${catalogLoading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      <div className="px-5 lg:px-8 lg:pt-7 space-y-5">
        {/* Desktop Subscription Status Bar */}
        <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="hidden lg:block text-xl font-bold text-[#0B1220] dark:text-[#F8FAFC]">
                {t.libraryTitle}
              </h1>
              <span className="hidden lg:inline text-slate-300 dark:text-slate-600">·</span>
              <span className="text-sm font-bold text-[#059669] dark:text-[#A7F3D0]">
                {activeClass ? (language === 'en' && activeClass.nameEn ? activeClass.nameEn : activeClass.name) : ''}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                ({filteredBooks.length} {t.booksCount})
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs">
              {isClassActive ? (
                <span className="inline-flex items-center gap-1.5 text-[#059669] dark:text-emerald-400 font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {t.activeSubLabel} · {language === 'bn' ? `৩১ ডিসেম্বর ${dhakaYear} পর্যন্ত` : `Until Dec 31, ${dhakaYear}`}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[#F59E0B] font-semibold">
                  <Lock className="w-4 h-4" />
                  <span>{t.unlockClassDesc}</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void refreshCatalog()}
              disabled={catalogLoading}
              aria-label="Refresh library"
              className="hidden lg:flex p-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] text-slate-600 dark:text-slate-300 min-h-[42px] min-w-[42px] items-center justify-center hover:border-[#059669]"
            >
              <RefreshCw className={`w-4 h-4 ${catalogLoading ? 'animate-spin' : ''}`} />
            </button>

            {!isClassActive && activeClass && (
              <button
                type="button"
                onClick={handleUnlockTrigger}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold min-h-[42px] whitespace-nowrap"
              >
                <Crown className="w-4 h-4 text-[#F59E0B]" />
                <span>{t.unlockClassShort}</span>
              </button>
            )}
          </div>
        </div>

        {/* Full-Width Filter Toolbar */}
        <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-4 space-y-3.5">
          {/* Mobile Search (Desktop has top sticky bar search, plus quick filter here on mobile) */}
          <div className="lg:hidden relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] text-xs text-[#0B1220] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#059669] min-h-[40px]"
            />
            {globalSearch && (
              <button
                type="button"
                onClick={() => setGlobalSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Class Chips (Class 5–12) */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {classes.map((cls) => {
              const selected = cls.id === selectedClassId;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => void handleClassChange(cls)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors min-h-[38px] border ${
                    selected
                      ? 'bg-[#0A192F] dark:bg-[#059669] text-white border-transparent'
                      : 'bg-[#F8FAFC] dark:bg-[#091124] text-[#0B1220] dark:text-slate-300 border-[#CBD5E1] dark:border-[#2D3F6E] hover:border-[#059669]'
                  }`}
                >
                  {language === 'en' && cls.nameEn ? cls.nameEn : cls.name}
                </button>
              );
            })}
          </div>

          {/* Category Toggles + Class 9+ Stream Chips */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#091124] border border-[#E2E8F0] dark:border-[#2D3F6E]">
              {categoryOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedCategory(opt.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors min-h-[36px] ${
                    selectedCategory === opt.id
                      ? 'bg-[#FFFFFF] dark:bg-[#121E3A] text-[#0B1220] dark:text-[#F8FAFC] shadow-sm font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-[#0B1220] dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {streamEnabled && (
              <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#091124] border border-[#E2E8F0] dark:border-[#2D3F6E] overflow-x-auto">
                {streamOptions.map((st) => {
                  const unlockedStream =
                    st.id === 'all'
                      ? (['science', 'humanities', 'business', 'all'] as StreamType[]).some((s) =>
                          isStreamSubscribed(s)
                        )
                      : isStreamSubscribed(st.id);

                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setSelectedStream(st.id);
                        setSelectedSubjectId('all');
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors min-h-[36px] ${
                        selectedStream === st.id
                          ? 'bg-[#059669] text-white font-bold'
                          : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1220] dark:hover:text-white'
                      }`}
                    >
                      {!unlockedStream && st.id !== 'all' && (
                        <Lock className={`w-3 h-3 ${selectedStream === st.id ? 'text-white/90' : 'text-[#F59E0B]'}`} />
                      )}
                      <span>{st.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Subject Chips */}
          {filteredSubjects.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
              <button
                type="button"
                onClick={() => setSelectedSubjectId('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border min-h-[34px] ${
                  selectedSubjectId === 'all'
                    ? 'border-[#059669] bg-[#059669]/10 text-[#059669] dark:text-emerald-400 font-semibold'
                    : 'border-[#CBD5E1] dark:border-[#2D3F6E] text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.subjectAll}
              </button>
              {filteredSubjects.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubjectId(sub.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border min-h-[34px] ${
                    selectedSubjectId === sub.id
                      ? 'border-[#059669] bg-[#059669]/10 text-[#059669] dark:text-emerald-400 font-semibold'
                      : 'border-[#CBD5E1] dark:border-[#2D3F6E] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {language === 'en' && sub.nameEn ? sub.nameEn : sub.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Centered Locked Subscription Card when unsubscribed and no accessible books in view */}
        {!isClassActive && !hasAnyFreeOrUnlocked && activeClass && (
          <div className="max-w-xl mx-auto rounded-3xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-6 sm:p-8 text-center space-y-3 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] dark:bg-[#332409] text-[#F59E0B] flex items-center justify-center mx-auto">
              <Crown className="w-6 h-6" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[#0B1220] dark:text-[#F8FAFC]">
              {language === 'en' && activeClass.nameEn ? activeClass.nameEn : activeClass.name} — {t.locked}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.unlockClassDesc}
            </p>
            <button
              type="button"
              onClick={handleUnlockTrigger}
              className="mt-2 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs sm:text-sm font-bold min-h-[44px]"
            >
              <Crown className="w-4 h-4 text-[#F59E0B]" />
              <span>{t.unlockClassBtn}</span>
            </button>
          </div>
        )}

        {/* Full-Width Book Grid */}
        {filteredBooks.length === 0 ? (
          <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-12 text-center">
            <BookOpen className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <p className="text-sm text-slate-600 dark:text-slate-300">{t.noBooksFound}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {filteredBooks.map((book) => {
              const unlocked = isBookUnlocked(book, profile, paymentRequests, externalSubs);
              const prog = readingProgress[book.id];
              const total = prog?.totalPages || book.totalPages || 0;
              const pct = prog && total > 0 ? Math.min(100, Math.round((prog.lastPage / total) * 100)) : 0;

              return (
                <div
                  key={book.id}
                  className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-3 flex flex-col justify-between hover:border-[#059669] hover:shadow-md transition-all"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => handleBookClick(book)}
                      className="w-full h-[185px] rounded-xl overflow-hidden mb-3 block"
                    >
                      <BookCover book={book} className="w-full h-full" />
                    </button>

                    <h3 className="text-xs sm:text-sm font-bold text-[#0B1220] dark:text-[#F8FAFC] line-clamp-2 leading-snug">
                      {book.title}
                    </h3>

                    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {book.subjectName ||
                        (book.category === 'notes_guide' ? t.categoryGuide : t.categoryTextbook)}
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[11px] font-semibold">
                      {unlocked ? (
                        <span className="inline-flex items-center gap-1 text-[#059669] dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{book.isFree ? t.freeBook : t.unlocked}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#F59E0B]">
                          <Lock className="w-3.5 h-3.5" />
                          <span>{t.locked}</span>
                        </span>
                      )}

                      {prog && prog.bookmarks.length > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[#F59E0B] tabular-nums">
                          <Bookmark className="w-3 h-3" />
                          {prog.bookmarks.length}
                        </span>
                      )}
                    </div>

                    {prog && total > 0 && (
                      <div className="mt-2">
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#091124] overflow-hidden">
                          <div className="h-full bg-[#059669] rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleBookClick(book)}
                    className={`mt-3 w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 min-h-[38px] transition-colors ${
                      unlocked
                        ? 'bg-[#0A192F] dark:bg-[#059669] text-white hover:opacity-95'
                        : 'bg-[#F59E0B]/15 text-[#B45309] dark:text-[#F59E0B] hover:bg-[#F59E0B]/25'
                    }`}
                  >
                    {unlocked ? (
                      <>
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>{t.readNow}</span>
                      </>
                    ) : (
                      <>
                        <Crown className="w-3.5 h-3.5" />
                        <span>{t.unlockClassShort}</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
