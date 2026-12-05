import {
  EmailAuthProvider,
  deleteUser,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { get, onValue, ref, remove, set, update } from 'firebase/database';
import { auth, db, rtdb } from '../config/firebase';
import {
  DEFAULT_CLASSES,
  DEFAULT_STREAMS,
  DEFAULT_STREAM_NAMES,
  isClassStreamEnabled,
} from '../constants/defaults';
import { getDhakaDec31ExpiryISO } from '../utils/dateTime';
import type {
  BookItem,
  ClassItem,
  NoticeItem,
  PaymentMethod,
  PaymentRequest,
  ReadingProgress,
  StreamType,
  SubjectItem,
  SubscriptionEntry,
  UserProfile,
} from '../types';

function toTimestamp(val: unknown): number {
  if (typeof val === 'number') return val < 1e12 ? val * 1000 : val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'string') {
    if (/^\d+$/.test(val)) {
      const n = Number(val);
      return n < 1e12 ? n * 1000 : n;
    }
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? Date.now() : parsed;
  }
  return Date.now();
}

export async function createStudentProfile(
  user: User,
  name: string,
  phone: string = ''
): Promise<UserProfile> {
  const now = Date.now();
  const profile: UserProfile = {
    uid: user.uid,
    name: name.trim() || user.displayName || 'শিক্ষার্থী',
    email: user.email || '',
    phone: phone.trim(),
    avatar: '🎓',
    role: 'student',
    currentClassId: 'class_5',
    currentClassName: 'পঞ্চম শ্রেণি',
    currentStream: 'all',
    accountStatus: 'ACTIVE',
    hasActiveSubscription: false,
    createdAt: now,
    updatedAt: now,
  };

  await Promise.all([
    setDoc(doc(db, 'users', user.uid), profile, { merge: true }),
    set(ref(rtdb, `users/${user.uid}`), profile),
  ]);

  return profile;
}

export function subscribeUserProfile(
  uid: string,
  authUser: User,
  callback: (profile: UserProfile | null) => void
): () => void {
  let fsProfile: Partial<UserProfile> | null = null;
  let rtdbProfile: Partial<UserProfile> | null = null;
  let fsResolved = false;
  let rtdbResolved = false;
  let ensuringProfile = false;

  const emit = async () => {
    if (!fsResolved && !rtdbResolved) return;

    if (!fsProfile && !rtdbProfile && fsResolved && rtdbResolved && !ensuringProfile) {
      ensuringProfile = true;
      try {
        const created = await createStudentProfile(authUser, authUser.displayName || 'শিক্ষার্থী', '');
        callback(created);
      } catch {
        callback({
          uid,
          name: authUser.displayName || 'শিক্ষার্থী',
          email: authUser.email || '',
          role: 'student',
          currentClassId: 'class_5',
          currentClassName: 'পঞ্চম শ্রেণি',
          accountStatus: 'ACTIVE',
          hasActiveSubscription: false,
          avatar: '🎓',
        });
      }
      return;
    }

    const merged: UserProfile = {
      uid,
      name: fsProfile?.name || rtdbProfile?.name || authUser.displayName || 'শিক্ষার্থী',
      email: fsProfile?.email || rtdbProfile?.email || authUser.email || '',
      phone: fsProfile?.phone || rtdbProfile?.phone || '',
      avatar: fsProfile?.avatar || rtdbProfile?.avatar || '🎓',
      role: fsProfile?.role || rtdbProfile?.role || 'student',
      currentClassId: fsProfile?.currentClassId || rtdbProfile?.currentClassId || 'class_5',
      currentClassName: (fsProfile?.currentClassName || rtdbProfile?.currentClassName || 'পঞ্চম শ্রেণি').replace(/শ্রেণী/g, 'শ্রেণি'),
      currentStream: (fsProfile?.currentStream || rtdbProfile?.currentStream || 'all') as StreamType,
      accountStatus: fsProfile?.accountStatus || rtdbProfile?.accountStatus || 'ACTIVE',
      hasActiveSubscription: Boolean(fsProfile?.hasActiveSubscription || rtdbProfile?.hasActiveSubscription),
      subscriptionClassId: fsProfile?.subscriptionClassId || rtdbProfile?.subscriptionClassId,
      subscriptionStream: fsProfile?.subscriptionStream || rtdbProfile?.subscriptionStream,
      subscriptionExpiresAt: fsProfile?.subscriptionExpiresAt || rtdbProfile?.subscriptionExpiresAt,
      subscriptions: {
        ...(rtdbProfile?.subscriptions || {}),
        ...(fsProfile?.subscriptions || {}),
      },
      activeClasses: {
        ...(rtdbProfile?.activeClasses || {}),
        ...(fsProfile?.activeClasses || {}),
      },
      createdAt: fsProfile?.createdAt || rtdbProfile?.createdAt,
      updatedAt: fsProfile?.updatedAt || rtdbProfile?.updatedAt,
    };

    callback(merged);
  };

  const unsubFs = onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      fsResolved = true;
      fsProfile = snap.exists() ? (snap.data() as Partial<UserProfile>) : null;
      void emit();
    },
    () => {
      fsResolved = true;
      void emit();
    }
  );

  const unsubRtdb = onValue(
    ref(rtdb, `users/${uid}`),
    (snap) => {
      rtdbResolved = true;
      rtdbProfile = snap.exists() ? (snap.val() as Partial<UserProfile>) : null;
      void emit();
    },
    () => {
      rtdbResolved = true;
      void emit();
    }
  );

  return () => {
    unsubFs();
    unsubRtdb();
  };
}

export async function updateStudentProfile(
  uid: string,
  updates: Partial<UserProfile>
): Promise<void> {
  const payload = {
    ...updates,
    updatedAt: Date.now(),
  };

  if (updates.name && auth.currentUser) {
    await updateProfile(auth.currentUser, { displayName: updates.name });
  }

  await Promise.allSettled([
    setDoc(doc(db, 'users', uid), payload, { merge: true }),
    update(ref(rtdb, `users/${uid}`), payload),
  ]);
}

export async function changeStudentPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('No authenticated user');
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
}

export async function deleteStudentAccount(currentPassword: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('No authenticated user');
  const uid = user.uid;

  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);

  await Promise.all([
    deleteDoc(doc(db, 'users', uid)).catch(() => {}),
    remove(ref(rtdb, `users/${uid}`)).catch(() => {}),
    remove(ref(rtdb, `reading_progress/${uid}`)).catch(() => {}),
  ]);

  await deleteUser(user);
}

function normalizeBanglaClassTitle(rawTitle: string): string {
  return rawTitle.replace(/শ্রেণী/g, 'শ্রেণি').replace(/\s+/g, ' ').trim();
}

function resolveNumericGrade(id: string, raw: Record<string, unknown>, title: string): number {
  const direct = Number(raw.numericGrade ?? raw.grade ?? raw.classNumber);
  if (!Number.isNaN(direct) && direct > 0 && direct < 100) return direct;

  const idMatch = id.match(/(?:class[_-]?|^)(\d{1,2})(?:$|_)/i) || id.match(/(\d{1,2})/);
  if (idMatch) {
    const g = parseInt(idMatch[1], 10);
    if (g > 0 && g < 100) return g;
  }

  const lower = `${title} ${String(raw.nameEn || '')}`.toLowerCase();
  const titleMap: [RegExp, number][] = [
    [/পঞ্চম|class\s*5|grade\s*5|\bfive\b/, 5],
    [/ষষ্ঠ|class\s*6|grade\s*6|\bsix\b/, 6],
    [/সপ্তম|class\s*7|grade\s*7|\bseven\b/, 7],
    [/অষ্টম|class\s*8|grade\s*8|\beight\b/, 8],
    [/নবম|class\s*9|grade\s*9|\bnine\b/, 9],
    [/দশম|class\s*10|grade\s*10|\bten\b/, 10],
    [/একাদশ|class\s*11|grade\s*11|\beleven\b/, 11],
    [/দ্বাদশ|class\s*12|grade\s*12|\btwelve\b/, 12],
  ];
  for (const [re, grade] of titleMap) {
    if (re.test(lower)) return grade;
  }
  return 999;
}

function isDeletedOrInactiveClass(raw: Record<string, unknown>): boolean {
  if (raw.isActive === false || raw.active === false || raw.deleted === true || raw.isDeleted === true) {
    return true;
  }
  const status = String(raw.status || '').toLowerCase().trim();
  return status === 'deleted' || status === 'inactive' || status === 'disabled';
}

function mergeAndDeduplicateClasses(
  rtdbEntries: Record<string, Record<string, unknown>>,
  fsEntries: Record<string, Record<string, unknown>>
): ClassItem[] {
  // Keyed by `grade_${numericGrade}` when grade < 999, else `id_${id}`
  const byKey = new Map<string, ClassItem>();

  for (const def of DEFAULT_CLASSES) {
    byKey.set(`grade_${def.numericGrade}`, { ...def });
  }

  const processEntry = (id: string, raw: Record<string, unknown>) => {
    if (isDeletedOrInactiveClass(raw)) {
      return;
    }

    const rawTitle = String(raw.title || raw.name || raw.className || id);
    const title = normalizeBanglaClassTitle(rawTitle);
    const numericGrade = resolveNumericGrade(id, raw, title);
    const key = numericGrade < 999 ? `grade_${numericGrade}` : `id_${id.toLowerCase()}`;
    const existing = byKey.get(key);
    const isGrade9Or10 = numericGrade === 9 || numericGrade === 10 || id === 'class_9' || id === 'class_10';
    const hasStreams =
      isGrade9Or10 ||
      Boolean(raw.hasStreams ?? raw.hasStream ?? existing?.hasStreams ?? isClassStreamEnabled(id));

    const resolvedStreams =
      Array.isArray(raw.streams) && raw.streams.length > 0
        ? raw.streams.map(String)
        : existing?.streams || (hasStreams ? DEFAULT_STREAMS : undefined);

    const resolvedStreamNames =
      Array.isArray(raw.streamNames) && raw.streamNames.length > 0
        ? raw.streamNames.map(String)
        : existing?.streamNames || (hasStreams ? DEFAULT_STREAM_NAMES : undefined);

    const rawOrder = typeof raw.order === 'number' ? raw.order : Number(raw.order);
    const resolvedOrder =
      !Number.isNaN(rawOrder) && rawOrder > 0
        ? rawOrder
        : existing?.order ?? (numericGrade < 999 ? numericGrade - 4 : 999);

    const fee =
      typeof raw.subscriptionFee === 'number'
        ? raw.subscriptionFee
        : typeof raw.price === 'number'
        ? raw.price
        : typeof raw.fee === 'number'
        ? raw.fee
        : existing?.subscriptionFee ?? 299;

    byKey.set(key, {
      id: existing?.id || id,
      name: title || existing?.name || id,
      nameEn: raw.nameEn ? String(raw.nameEn) : existing?.nameEn,
      numericGrade: numericGrade < 999 ? numericGrade : existing?.numericGrade ?? 999,
      order: resolvedOrder,
      hasStream: hasStreams,
      hasStreams,
      streams: resolvedStreams,
      streamNames: resolvedStreamNames,
      subscriptionFee: fee,
      isActive: true,
    });
  };

  Object.entries(rtdbEntries).forEach(([id, raw]) => {
    if (raw && typeof raw === 'object') processEntry(id, raw);
  });

  Object.entries(fsEntries).forEach(([id, raw]) => {
    if (raw && typeof raw === 'object') processEntry(id, raw);
  });

  // Deduplicate by normalized title as final guard, sort ascending by order then numericGrade
  const seenTitles = new Set<string>();
  const result = Array.from(byKey.values())
    .sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return a.numericGrade - b.numericGrade;
    })
    .filter((cls) => {
      const norm = normalizeBanglaClassTitle(cls.name).toLowerCase();
      if (seenTitles.has(norm)) return false;
      seenTitles.add(norm);
      return true;
    });

  return result.length > 0 ? result : DEFAULT_CLASSES;
}

export function subscribeClasses(callback: (classes: ClassItem[]) => void): () => void {
  let rtdbEntries: Record<string, Record<string, unknown>> = {};
  let fsEntries: Record<string, Record<string, unknown>> = {};

  const emit = () => {
    callback(mergeAndDeduplicateClasses(rtdbEntries, fsEntries));
  };

  // Emit default classes immediately so UI never flashes empty
  emit();

  const unsubRtdb = onValue(
    ref(rtdb, 'classes'),
    (snap) => {
      rtdbEntries = snap.exists() && snap.val() && typeof snap.val() === 'object'
        ? (snap.val() as Record<string, Record<string, unknown>>)
        : {};
      emit();
    },
    () => emit()
  );

  const unsubFs = onSnapshot(
    collection(db, 'classes'),
    (snap) => {
      const next: Record<string, Record<string, unknown>> = {};
      snap.forEach((d) => {
        next[d.id] = d.data() as Record<string, unknown>;
      });
      fsEntries = next;
      emit();
    },
    () => emit()
  );

  return () => {
    unsubRtdb();
    unsubFs();
  };
}

export async function fetchClasses(): Promise<ClassItem[]> {
  const [fsRes, rtdbRes] = await Promise.allSettled([
    getDocs(collection(db, 'classes')),
    get(ref(rtdb, 'classes')),
  ]);

  const rtdbEntries =
    rtdbRes.status === 'fulfilled' && rtdbRes.value.exists() && typeof rtdbRes.value.val() === 'object'
      ? (rtdbRes.value.val() as Record<string, Record<string, unknown>>)
      : {};

  const fsEntries: Record<string, Record<string, unknown>> = {};
  if (fsRes.status === 'fulfilled') {
    fsRes.value.forEach((d) => {
      fsEntries[d.id] = d.data() as Record<string, unknown>;
    });
  }

  return mergeAndDeduplicateClasses(rtdbEntries, fsEntries);
}

export async function fetchSubjects(): Promise<SubjectItem[]> {
  const map = new Map<string, SubjectItem>();

  const [fsRes, rtdbRes] = await Promise.allSettled([
    getDocs(collection(db, 'subjects')),
    get(ref(rtdb, 'subjects')),
  ]);

  if (rtdbRes.status === 'fulfilled' && rtdbRes.value.exists()) {
    const val = rtdbRes.value.val() as Record<string, Record<string, unknown>>;
    if (val && typeof val === 'object') {
      Object.entries(val).forEach(([id, raw]) => {
        if (raw && typeof raw === 'object') {
          map.set(id, {
            id,
            name: String(raw.name || raw.subjectName || raw.title || id),
            nameEn: raw.nameEn ? String(raw.nameEn) : undefined,
            classId: String(raw.classId || ''),
            stream: raw.stream ? String(raw.stream) : 'all',
            order: typeof raw.order === 'number' ? raw.order : 99,
          });
        }
      });
    }
  }

  if (fsRes.status === 'fulfilled') {
    fsRes.value.forEach((d) => {
      const raw = d.data() as Record<string, unknown>;
      map.set(d.id, {
        id: d.id,
        name: String(raw.name || raw.subjectName || raw.title || d.id),
        nameEn: raw.nameEn ? String(raw.nameEn) : undefined,
        classId: String(raw.classId || ''),
        stream: raw.stream ? String(raw.stream) : 'all',
        order: typeof raw.order === 'number' ? raw.order : 99,
      });
    });
  }

  return Array.from(map.values()).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
}

function normalizeCategory(rawCat: unknown): 'main_textbook' | 'notes_guide' {
  const val = String(rawCat || 'main_textbook').toLowerCase().trim();
  if (val.includes('note') || val.includes('guide') || val.includes('গাইড') || val.includes('নোট')) {
    return 'notes_guide';
  }
  return 'main_textbook';
}

function resolveBookStorageType(raw: Record<string, unknown>): 'b2' | 'drive' | 'url' | undefined {
  const providerRaw = String(raw.storageProvider || raw.storageType || raw.provider || '')
    .toLowerCase()
    .trim();

  if (providerRaw.includes('b2') || providerRaw.includes('backblaze')) {
    return 'b2';
  }
  if (providerRaw.includes('drive') || providerRaw.includes('gdrive')) {
    return 'drive';
  }
  if (providerRaw === 'url' || providerRaw === 'direct' || providerRaw === 'firebase') {
    return 'url';
  }

  if (raw.b2FileName || raw.b2Path || raw.b2Key || raw.b2FileId) return 'b2';
  if (raw.driveFileId || raw.fileId) return 'drive';
  if (raw.fileName) return 'b2';
  if (raw.pdfUrl || raw.fileUrl || raw.downloadUrl || raw.url) return 'url';
  return undefined;
}

function normalizeBook(
  id: string,
  raw: Record<string, unknown>,
  customTitles: Map<string, string>
): BookItem | null {
  const isPublished =
    raw.isPublished !== false &&
    raw.published !== false &&
    String(raw.status || 'published').toLowerCase() !== 'draft' &&
    String(raw.status || 'published').toLowerCase() !== 'archived';

  if (!isPublished) return null;

  const customTitle =
    customTitles.get(id) ||
    (raw.bookId ? customTitles.get(String(raw.bookId)) : undefined);

  const title = customTitle || String(raw.title || raw.bookTitle || raw.name || 'Untitled Book');
  const storageType = resolveBookStorageType(raw);

  const rawPdfUrl = raw.pdfUrl || raw.fileUrl || raw.downloadUrl || raw.url;
  const pdfUrlStr = typeof rawPdfUrl === 'string' && rawPdfUrl.trim() ? rawPdfUrl.trim() : undefined;

  const rawStream = String(raw.stream || raw.group || 'all').toLowerCase().trim() || 'all';
  const groups = Array.isArray(raw.groups)
    ? raw.groups.map((g) => String(g).toLowerCase().trim()).filter(Boolean)
    : undefined;
  const classIds = Array.isArray(raw.classIds)
    ? raw.classIds.map((c) => String(c).trim()).filter(Boolean)
    : undefined;

  const rawSize = Number(raw.fileSizeBytes ?? raw.fileSize ?? raw.totalBytes ?? 0);
  const fileSizeBytes = !Number.isNaN(rawSize) && rawSize > 0 ? rawSize : undefined;

  const b2FileName = raw.b2FileName || raw.b2FilePath || raw.b2Key
    ? String(raw.b2FileName || raw.b2FilePath || raw.b2Key).trim()
    : undefined;

  return {
    id,
    title,
    titleEn: raw.titleEn ? String(raw.titleEn) : undefined,
    customTitle,
    classId: String(raw.classId || raw.class || 'class_5'),
    classIds,
    className: raw.className ? String(raw.className) : undefined,
    subjectId: raw.subjectId ? String(raw.subjectId) : undefined,
    subjectName: raw.subjectName || raw.subject ? String(raw.subjectName || raw.subject) : undefined,
    stream: rawStream,
    groups,
    category: normalizeCategory(raw.category || raw.type || raw.bookType),
    coverUrl: raw.coverUrl || raw.thumbnailUrl || raw.cover ? String(raw.coverUrl || raw.thumbnailUrl || raw.cover) : undefined,
    storageProvider: raw.storageProvider ? String(raw.storageProvider) : undefined,
    storageType,
    b2BucketName: raw.b2BucketName ? String(raw.b2BucketName).trim() : undefined,
    b2FileId: raw.b2FileId ? String(raw.b2FileId).trim() : undefined,
    b2FileName: b2FileName || undefined,
    b2Path: raw.b2Path ? String(raw.b2Path).trim() : undefined,
    fileName: raw.fileName ? String(raw.fileName).trim() : undefined,
    originalFileName: raw.originalFileName ? String(raw.originalFileName).trim() : undefined,
    driveFileId: raw.driveFileId ? String(raw.driveFileId).trim() : undefined,
    fileId: raw.fileId ? String(raw.fileId).trim() : undefined,
    pdfUrl: pdfUrlStr,
    fileSizeBytes,
    totalPages: typeof raw.totalPages === 'number' ? raw.totalPages : typeof raw.pages === 'number' ? raw.pages : typeof raw.pageCount === 'number' ? raw.pageCount : undefined,
    isFree: Boolean(raw.isFree || raw.free || raw.isPublic || raw.accessType === 'free'),
    isPublished: true,
    author: raw.author ? String(raw.author) : undefined,
    description: raw.description ? String(raw.description) : undefined,
    order: typeof raw.order === 'number' ? raw.order : 99,
    createdAt: raw.createdAt || raw.uploadedAt || raw.timestamp ? toTimestamp(raw.createdAt || raw.uploadedAt || raw.timestamp) : undefined,
  };
}

export async function fetchBooksAndCustomTitles(): Promise<BookItem[]> {
  const customTitles = new Map<string, string>();

  const [fsTitlesRes, rtdbTitlesRes, fsBooksRes, rtdbBooksRes] = await Promise.allSettled([
    getDocs(collection(db, 'custom_book_titles')),
    get(ref(rtdb, 'custom_book_titles')),
    getDocs(collection(db, 'books')),
    get(ref(rtdb, 'books')),
  ]);

  if (rtdbTitlesRes.status === 'fulfilled' && rtdbTitlesRes.value.exists()) {
    const val = rtdbTitlesRes.value.val() as Record<string, unknown>;
    if (val && typeof val === 'object') {
      Object.entries(val).forEach(([key, entry]) => {
        if (typeof entry === 'string' && entry.trim()) {
          customTitles.set(key, entry.trim());
        } else if (entry && typeof entry === 'object') {
          const obj = entry as Record<string, unknown>;
          const t = obj.customTitle || obj.title || obj.name;
          const bId = String(obj.bookId || key);
          if (typeof t === 'string' && t.trim()) customTitles.set(bId, t.trim());
        }
      });
    }
  }

  if (fsTitlesRes.status === 'fulfilled') {
    fsTitlesRes.value.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const t = data.customTitle || data.title || data.name;
      const bId = String(data.bookId || d.id);
      if (typeof t === 'string' && t.trim()) {
        customTitles.set(bId, t.trim());
      }
    });
  }

  const bookMap = new Map<string, BookItem>();

  if (rtdbBooksRes.status === 'fulfilled' && rtdbBooksRes.value.exists()) {
    const val = rtdbBooksRes.value.val() as Record<string, Record<string, unknown>>;
    if (val && typeof val === 'object') {
      Object.entries(val).forEach(([id, raw]) => {
        if (raw && typeof raw === 'object') {
          const book = normalizeBook(id, raw, customTitles);
          if (book) bookMap.set(id, book);
        }
      });
    }
  }

  if (fsBooksRes.status === 'fulfilled') {
    fsBooksRes.value.forEach((d) => {
      const book = normalizeBook(d.id, d.data() as Record<string, unknown>, customTitles);
      if (book) {
        bookMap.set(d.id, book);
      } else {
        bookMap.delete(d.id);
      }
    });
  }

  return Array.from(bookMap.values()).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
}

export async function fetchNotices(): Promise<NoticeItem[]> {
  const map = new Map<string, NoticeItem>();

  const parseNotice = (id: string, raw: Record<string, unknown>): NoticeItem | null => {
    if (raw.isActive === false) return null;
    return {
      id,
      title: String(raw.title || raw.subject || 'Notice'),
      titleEn: raw.titleEn ? String(raw.titleEn) : undefined,
      body: String(raw.body || raw.message || raw.description || raw.content || ''),
      bodyEn: raw.bodyEn ? String(raw.bodyEn) : undefined,
      targetClassId: raw.targetClassId || raw.classId ? String(raw.targetClassId || raw.classId) : 'all',
      priority: (raw.priority as NoticeItem['priority']) || 'normal',
      isPinned: Boolean(raw.isPinned || raw.pinned),
      isActive: true,
      createdAt: toTimestamp(raw.createdAt || raw.timestamp || raw.date),
    };
  };

  const [fsRes, rtdbRes] = await Promise.allSettled([
    getDocs(collection(db, 'notices')),
    get(ref(rtdb, 'notices')),
  ]);

  if (rtdbRes.status === 'fulfilled' && rtdbRes.value.exists()) {
    const val = rtdbRes.value.val() as Record<string, Record<string, unknown>>;
    if (val && typeof val === 'object') {
      Object.entries(val).forEach(([id, raw]) => {
        if (raw && typeof raw === 'object') {
          const item = parseNotice(id, raw);
          if (item) map.set(id, item);
        }
      });
    }
  }

  if (fsRes.status === 'fulfilled') {
    fsRes.value.forEach((d) => {
      const item = parseNotice(d.id, d.data() as Record<string, unknown>);
      if (item) map.set(d.id, item);
    });
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.isPinned && !b.isPinned) return -1;
    if (!a.isPinned && b.isPinned) return 1;
    return Number(b.createdAt) - Number(a.createdAt);
  });
}

export async function fetchPaymentMethods(): Promise<PaymentMethod[]> {
  const map = new Map<string, PaymentMethod>();

  const parseMethod = (id: string, raw: Record<string, unknown>): PaymentMethod | null => {
    if (raw.isActive === false || raw.enabled === false) return null;
    const accountNumber = String(
      raw.accountNumber || raw.number || raw.phone || raw.walletNumber || ''
    ).trim();
    if (!accountNumber) return null;
    return {
      id,
      name: String(raw.name || raw.methodName || raw.provider || id),
      type: raw.type ? String(raw.type) : 'Personal',
      accountNumber,
      instructions: raw.instructions ? String(raw.instructions) : undefined,
      instructionsEn: raw.instructionsEn ? String(raw.instructionsEn) : undefined,
      isActive: true,
    };
  };

  const [fsRes, rtdbRes] = await Promise.allSettled([
    getDocs(collection(db, 'paymentMethods')),
    get(ref(rtdb, 'paymentMethods')),
  ]);

  if (rtdbRes.status === 'fulfilled' && rtdbRes.value.exists()) {
    const val = rtdbRes.value.val() as Record<string, Record<string, unknown>>;
    if (val && typeof val === 'object') {
      Object.entries(val).forEach(([id, raw]) => {
        if (raw && typeof raw === 'object') {
          const m = parseMethod(id, raw);
          if (m) map.set(id, m);
        }
      });
    }
  }

  if (fsRes.status === 'fulfilled') {
    fsRes.value.forEach((d) => {
      const m = parseMethod(d.id, d.data() as Record<string, unknown>);
      if (m) map.set(d.id, m);
    });
  }

  return Array.from(map.values());
}

export function subscribeStudentPaymentRequests(
  uid: string,
  callback: (requests: PaymentRequest[]) => void
): () => void {
  const fsMap = new Map<string, PaymentRequest>();
  const rtdbMap = new Map<string, PaymentRequest>();

  const emit = () => {
    const combined = new Map<string, PaymentRequest>([...rtdbMap, ...fsMap]);
    const list = Array.from(combined.values()).sort(
      (a, b) => toTimestamp(b.createdAt) - toTimestamp(a.createdAt)
    );
    callback(list);
  };

  const normalizeReq = (id: string, raw: Record<string, unknown>): PaymentRequest => ({
    id,
    uid: String(raw.uid || raw.userId || uid),
    userId: raw.userId ? String(raw.userId) : undefined,
    userName: String(raw.userName || raw.name || ''),
    userEmail: String(raw.userEmail || raw.email || ''),
    userPhone: raw.userPhone ? String(raw.userPhone) : undefined,
    classId: String(raw.classId || ''),
    className: String(raw.className || raw.classId || ''),
    stream: raw.stream ? String(raw.stream) : 'all',
    paymentMethodId: String(raw.paymentMethodId || ''),
    paymentMethodName: String(raw.paymentMethodName || raw.method || ''),
    paymentNumber: raw.paymentNumber ? String(raw.paymentNumber) : undefined,
    senderNumber: String(raw.senderNumber || ''),
    transactionId: String(raw.transactionId || raw.trxId || ''),
    amount: Number(raw.amount || 0),
    status: (String(raw.status || 'PENDING').toUpperCase() as PaymentRequest['status']),
    expiresAt: raw.expiresAt ? String(raw.expiresAt) : undefined,
    validUntil: raw.validUntil ? String(raw.validUntil) : undefined,
    createdAt: toTimestamp(raw.createdAt),
    rejectionReason: raw.rejectionReason ? String(raw.rejectionReason) : undefined,
  });

  const qFs = query(collection(db, 'paymentRequests'), where('uid', '==', uid));
  const unsubFs = onSnapshot(
    qFs,
    (snap) => {
      fsMap.clear();
      snap.forEach((d) => {
        fsMap.set(d.id, normalizeReq(d.id, d.data() as Record<string, unknown>));
      });
      emit();
    },
    () => emit()
  );

  const unsubRtdb = onValue(
    ref(rtdb, 'paymentRequests'),
    (snap) => {
      rtdbMap.clear();
      if (snap.exists()) {
        const val = snap.val() as Record<string, Record<string, unknown>>;
        Object.entries(val).forEach(([id, raw]) => {
          if (raw && (raw.uid === uid || raw.userId === uid)) {
            rtdbMap.set(id, normalizeReq(id, raw));
          }
        });
      }
      emit();
    },
    () => emit()
  );

  return () => {
    unsubFs();
    unsubRtdb();
  };
}

export function subscribeStudentSubscriptions(
  uid: string,
  callback: (subs: SubscriptionEntry[]) => void
): () => void {
  const qSub = query(collection(db, 'subscriptions'), where('uid', '==', uid));
  return onSnapshot(
    qSub,
    (snap) => {
      const list: SubscriptionEntry[] = [];
      snap.forEach((d) => {
        list.push(d.data() as SubscriptionEntry);
      });
      callback(list);
    },
    () => callback([])
  );
}

export async function submitPaymentRequest(payload: {
  profile: UserProfile;
  classItem: ClassItem;
  stream: StreamType;
  method: PaymentMethod;
  senderNumber: string;
  transactionId: string;
  amount: number;
}): Promise<string> {
  const expiryIso = getDhakaDec31ExpiryISO();
  const now = Date.now();
  const requestBody = {
    uid: payload.profile.uid,
    userId: payload.profile.uid,
    userName: payload.profile.name,
    userEmail: payload.profile.email,
    userPhone: payload.profile.phone || '',
    classId: payload.classItem.id,
    className: payload.classItem.name,
    stream: payload.stream,
    paymentMethodId: payload.method.id,
    paymentMethodName: payload.method.name,
    paymentNumber: payload.method.accountNumber,
    senderNumber: payload.senderNumber.trim(),
    transactionId: payload.transactionId.trim().toUpperCase(),
    amount: payload.amount,
    status: 'PENDING',
    expiresAt: expiryIso,
    validUntil: expiryIso,
    createdAt: now,
  };

  const docRef = await addDoc(collection(db, 'paymentRequests'), requestBody);
  await set(ref(rtdb, `paymentRequests/${docRef.id}`), {
    ...requestBody,
    id: docRef.id,
  }).catch(() => {});

  return docRef.id;
}

export function subscribeReadingProgress(
  uid: string,
  callback: (progressMap: Record<string, ReadingProgress>) => void
): () => void {
  return onValue(
    ref(rtdb, `reading_progress/${uid}`),
    (snap) => {
      const result: Record<string, ReadingProgress> = {};
      if (snap.exists()) {
        const val = snap.val() as Record<string, Record<string, unknown>>;
        Object.entries(val).forEach(([bookId, raw]) => {
          if (!raw || typeof raw !== 'object') return;
          let bookmarks: number[] = [];
          if (Array.isArray(raw.bookmarks)) {
            bookmarks = raw.bookmarks.map(Number).filter((n) => !Number.isNaN(n) && n > 0);
          } else if (raw.bookmarks && typeof raw.bookmarks === 'object') {
            bookmarks = Object.keys(raw.bookmarks as Record<string, unknown>)
              .map(Number)
              .filter((n) => !Number.isNaN(n) && n > 0);
          }
          bookmarks = Array.from(new Set(bookmarks)).sort((a, b) => a - b);

          result[bookId] = {
            bookId,
            lastPage: Number(raw.lastPage || 1),
            totalPages: Number(raw.totalPages || 0),
            lastReadAt: toTimestamp(raw.lastReadAt),
            bookmarks,
          };
        });
      }
      callback(result);
    },
    () => callback({})
  );
}

export async function saveReadingProgress(
  uid: string,
  bookId: string,
  lastPage: number,
  totalPages: number
): Promise<void> {
  await update(ref(rtdb, `reading_progress/${uid}/${bookId}`), {
    lastPage,
    totalPages,
    lastReadAt: Date.now(),
  });
}

export async function saveBookBookmarks(
  uid: string,
  bookId: string,
  bookmarks: number[]
): Promise<void> {
  const uniqueSorted = Array.from(new Set(bookmarks)).sort((a, b) => a - b);
  await update(ref(rtdb, `reading_progress/${uid}/${bookId}`), {
    bookmarks: uniqueSorted,
    lastReadAt: Date.now(),
  });
}

export async function updateSelectedClassInProfile(
  uid: string,
  classItem: ClassItem,
  stream?: StreamType
): Promise<void> {
  await updateStudentProfile(uid, {
    currentClassId: classItem.id,
    currentClassName: classItem.name,
    ...(stream ? { currentStream: stream } : {}),
  });
}

export async function checkUserDocExists(uid: string): Promise<boolean> {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists();
}
