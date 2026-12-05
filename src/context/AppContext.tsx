import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, initSafeAnalytics } from '../config/firebase';
import { DEFAULT_CLASSES, isClassStreamEnabled } from '../constants/defaults';
import { getT } from '../i18n/translations';
import {
  fetchBooksAndCustomTitles,
  fetchClasses,
  fetchNotices,
  fetchPaymentMethods,
  fetchSubjects,
  subscribeClasses,
  subscribeReadingProgress,
  subscribeStudentPaymentRequests,
  subscribeStudentSubscriptions,
  subscribeUserProfile,
} from '../services/firebaseDataService';
import type {
  AppTab,
  BookCategory,
  BookItem,
  ClassItem,
  Language,
  NoticeItem,
  PaymentMethod,
  PaymentRequest,
  ReadingProgress,
  StreamType,
  SubjectItem,
  SubscriptionEntry,
  ThemeMode,
  UserProfile,
} from '../types';

interface AppContextValue {
  authUser: User | null;
  authLoading: boolean;
  profile: UserProfile | null;
  profileLoading: boolean;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: ReturnType<typeof getT>;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  resolvedTheme: 'light' | 'dark';
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  classes: ClassItem[];
  subjects: SubjectItem[];
  books: BookItem[];
  notices: NoticeItem[];
  paymentMethods: PaymentMethod[];
  paymentRequests: PaymentRequest[];
  externalSubs: SubscriptionEntry[];
  readingProgress: Record<string, ReadingProgress>;
  catalogLoading: boolean;
  refreshCatalog: () => Promise<void>;
  selectedClassId: string;
  setSelectedClassId: (classId: string) => void;
  selectedStream: StreamType;
  setSelectedStream: (stream: StreamType) => void;
  selectedCategory: BookCategory;
  setSelectedCategory: (category: BookCategory) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  readerBook: BookItem | null;
  setReaderBook: (book: BookItem | null) => void;
  subModalClass: ClassItem | null;
  setSubModalClass: (cls: ClassItem | null) => void;
  streamModalClass: ClassItem | null;
  setStreamModalClass: (cls: ClassItem | null) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('boighor_lang');
    return saved === 'en' ? 'en' : 'bn';
  });

  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('boighor_theme');
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    return 'system';
  });

  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [classes, setClasses] = useState<ClassItem[]>(DEFAULT_CLASSES);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [books, setBooks] = useState<BookItem[]>([]);
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequest[]>([]);
  const [externalSubs, setExternalSubs] = useState<SubscriptionEntry[]>([]);
  const [readingProgress, setReadingProgress] = useState<Record<string, ReadingProgress>>({});
  const [catalogLoading, setCatalogLoading] = useState(false);

  const [selectedClassId, setSelectedClassId] = useState<string>('class_5');
  const [selectedStream, setSelectedStream] = useState<StreamType>('all');
  const [selectedCategory, setSelectedCategory] = useState<BookCategory>('all');
  const [globalSearch, setGlobalSearch] = useState<string>('');
  const [readerBook, setReaderBook] = useState<BookItem | null>(null);
  const [subModalClass, setSubModalClass] = useState<ClassItem | null>(null);
  const [streamModalClass, setStreamModalClass] = useState<ClassItem | null>(null);

  useEffect(() => {
    initSafeAnalytics();
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    themeMode === 'system' ? (systemDark ? 'dark' : 'light') : themeMode;

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolvedTheme === 'dark' ? '#091124' : '#0A192F');
    }
  }, [resolvedTheme]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('boighor_lang', lang);
    document.documentElement.lang = lang;
  };

  const setThemeMode = (mode: ThemeMode) => {
    setThemeModeState(mode);
    localStorage.setItem('boighor_theme', mode);
  };

  const refreshCatalog = async () => {
    setCatalogLoading(true);
    try {
      const [clsList, subList, bookList, noticeList, pmList] = await Promise.all([
        fetchClasses(),
        fetchSubjects(),
        fetchBooksAndCustomTitles(),
        fetchNotices(),
        fetchPaymentMethods(),
      ]);
      setClasses(clsList);
      setSubjects(subList);
      setBooks(bookList);
      setNotices(noticeList);
      setPaymentMethods(pmList);
    } catch {
      // Keep cached/default data if offline
    } finally {
      setCatalogLoading(false);
    }
  };

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthLoading(false);
      if (!user) {
        setProfile(null);
        setPaymentRequests([]);
        setExternalSubs([]);
        setReadingProgress({});
        setReaderBook(null);
      }
    });
    return unsubAuth;
  }, []);

  useEffect(() => {
    if (!authUser) return;
    setProfileLoading(true);
    let initializedClass = false;

    const unsubClasses = subscribeClasses(setClasses);
    const unsubProfile = subscribeUserProfile(authUser.uid, authUser, (p) => {
      setProfile(p);
      setProfileLoading(false);
      if (p && !initializedClass) {
        initializedClass = true;
        setSelectedClassId(p.currentClassId || 'class_5');
        if (p.currentStream && isClassStreamEnabled(p.currentClassId || 'class_5')) {
          setSelectedStream(p.currentStream);
        }
      }
    });

    const unsubReqs = subscribeStudentPaymentRequests(authUser.uid, setPaymentRequests);
    const unsubSubs = subscribeStudentSubscriptions(authUser.uid, setExternalSubs);
    const unsubProgress = subscribeReadingProgress(authUser.uid, setReadingProgress);

    void refreshCatalog();

    return () => {
      unsubClasses();
      unsubProfile();
      unsubReqs();
      unsubSubs();
      unsubProgress();
    };
  }, [authUser]);

  const t = useMemo(() => getT(language), [language]);

  const value: AppContextValue = {
    authUser,
    authLoading,
    profile,
    profileLoading,
    language,
    setLanguage,
    t,
    themeMode,
    setThemeMode,
    resolvedTheme,
    activeTab,
    setActiveTab,
    classes,
    subjects,
    books,
    notices,
    paymentMethods,
    paymentRequests,
    externalSubs,
    readingProgress,
    catalogLoading,
    refreshCatalog,
    selectedClassId,
    setSelectedClassId,
    selectedStream,
    setSelectedStream,
    selectedCategory,
    setSelectedCategory,
    globalSearch,
    setGlobalSearch,
    readerBook,
    setReaderBook,
    subModalClass,
    setSubModalClass,
    streamModalClass,
    setStreamModalClass,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
