export type Language = 'bn' | 'en';
export type ThemeMode = 'light' | 'dark' | 'system';
export type AppTab = 'home' | 'library' | 'notices' | 'profile';
export type StreamType = 'all' | 'science' | 'humanities' | 'business';
export type BookCategory = 'all' | 'main_textbook' | 'notes_guide';

export interface SubscriptionEntry {
  status: string;
  classId?: string;
  className?: string;
  stream?: string;
  expiresAt?: string | number;
  validUntil?: string | number;
  approvedAt?: string | number;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  avatar?: string;
  role: string;
  currentClassId: string;
  currentClassName: string;
  currentStream?: StreamType;
  accountStatus: string;
  hasActiveSubscription: boolean;
  subscriptionClassId?: string;
  subscriptionStream?: string;
  subscriptionExpiresAt?: string | number;
  subscriptions?: Record<string, SubscriptionEntry>;
  activeClasses?: Record<string, boolean | SubscriptionEntry>;
  createdAt?: string | number;
  updatedAt?: string | number;
}

export interface ClassItem {
  id: string;
  name: string;
  nameEn?: string;
  numericGrade: number;
  order: number;
  hasStream?: boolean;
  hasStreams?: boolean;
  streams?: string[];
  streamNames?: string[];
  subscriptionFee?: number;
  isActive?: boolean;
}

export interface SubjectItem {
  id: string;
  name: string;
  nameEn?: string;
  classId: string;
  stream?: string;
  order?: number;
}

export interface BookItem {
  id: string;
  title: string;
  titleEn?: string;
  customTitle?: string;
  classId: string;
  classIds?: string[];
  className?: string;
  subjectId?: string;
  subjectName?: string;
  stream?: string;
  groups?: string[];
  category: 'main_textbook' | 'notes_guide';
  coverUrl?: string;
  storageProvider?: string;
  storageType?: 'b2' | 'drive' | 'url';
  b2BucketName?: string;
  b2FileId?: string;
  b2FileName?: string;
  b2Path?: string;
  fileName?: string;
  originalFileName?: string;
  driveFileId?: string;
  fileId?: string;
  pdfUrl?: string;
  fileSizeBytes?: number;
  totalPages?: number;
  isFree?: boolean;
  isPublished?: boolean;
  author?: string;
  description?: string;
  order?: number;
  createdAt?: number;
}

export interface PaymentMethod {
  id: string;
  name: string;
  type?: string;
  accountNumber: string;
  instructions?: string;
  instructionsEn?: string;
  isActive?: boolean;
}

export interface PaymentRequest {
  id: string;
  uid: string;
  userId?: string;
  userName: string;
  userEmail: string;
  userPhone?: string;
  classId: string;
  className: string;
  stream?: string;
  paymentMethodId: string;
  paymentMethodName: string;
  paymentNumber?: string;
  senderNumber: string;
  transactionId: string;
  amount: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  expiresAt?: string;
  validUntil?: string;
  createdAt: string | number;
  rejectionReason?: string;
}

export interface NoticeItem {
  id: string;
  title: string;
  titleEn?: string;
  body: string;
  bodyEn?: string;
  targetClassId?: string;
  priority?: 'normal' | 'high' | 'urgent';
  isPinned?: boolean;
  isActive?: boolean;
  createdAt: string | number;
}

export interface ReadingProgress {
  bookId: string;
  lastPage: number;
  totalPages: number;
  lastReadAt: number;
  bookmarks: number[];
}
