import type { ClassItem } from '../types';

export const B2_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbzQj1x4_twdqk8r8LpBvZ5wedea0ZHdRWcrguc54YJYZB5iwT8qF0AvamyoWqBmUX47ng/exec';

export const DRIVE_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbyjFzSEUEulzhAH9sywypgxxAzZzu8Jv6xFtfz0u2e7oLmWITBhS7yshVZBYeT-dWU/exec';

export const B2_BUCKET_NAME = 'boighor-books-storage';

export const PRIVACY_POLICY_URL = 'https://boighor-71eb0.web.app/privacy-policy.html';
export const TERMS_URL = 'https://boighor-71eb0.web.app/terms.html';

export const AVATAR_EMOJIS = ['🎓', '📚', '🧑‍🎓', '👩‍🎓', '🦉', '🌟', '🚀', '🕌'] as const;

export const DEFAULT_STREAMS = ['science', 'humanities', 'business'];
export const DEFAULT_STREAM_NAMES = ['বিজ্ঞান', 'মানবিক', 'ব্যবসায় শিক্ষা'];

export const DEFAULT_CLASSES: ClassItem[] = [
  {
    id: 'class_5',
    name: 'পঞ্চম শ্রেণি',
    nameEn: 'Class 5',
    numericGrade: 5,
    order: 1,
    hasStream: false,
    hasStreams: false,
    subscriptionFee: 199,
    isActive: true,
  },
  {
    id: 'class_6',
    name: 'ষষ্ঠ শ্রেণি',
    nameEn: 'Class 6',
    numericGrade: 6,
    order: 2,
    hasStream: false,
    hasStreams: false,
    subscriptionFee: 249,
    isActive: true,
  },
  {
    id: 'class_7',
    name: 'সপ্তম শ্রেণি',
    nameEn: 'Class 7',
    numericGrade: 7,
    order: 3,
    hasStream: false,
    hasStreams: false,
    subscriptionFee: 249,
    isActive: true,
  },
  {
    id: 'class_8',
    name: 'অষ্টম শ্রেণি',
    nameEn: 'Class 8',
    numericGrade: 8,
    order: 4,
    hasStream: false,
    hasStreams: false,
    subscriptionFee: 299,
    isActive: true,
  },
  {
    id: 'class_9',
    name: 'নবম শ্রেণি',
    nameEn: 'Class 9',
    numericGrade: 9,
    order: 5,
    hasStream: true,
    hasStreams: true,
    streams: DEFAULT_STREAMS,
    streamNames: DEFAULT_STREAM_NAMES,
    subscriptionFee: 399,
    isActive: true,
  },
  {
    id: 'class_10',
    name: 'দশম শ্রেণি',
    nameEn: 'Class 10',
    numericGrade: 10,
    order: 6,
    hasStream: true,
    hasStreams: true,
    streams: DEFAULT_STREAMS,
    streamNames: DEFAULT_STREAM_NAMES,
    subscriptionFee: 399,
    isActive: true,
  },
  {
    id: 'class_11',
    name: 'একাদশ শ্রেণি',
    nameEn: 'Class 11',
    numericGrade: 11,
    order: 7,
    hasStream: true,
    hasStreams: true,
    streams: DEFAULT_STREAMS,
    streamNames: DEFAULT_STREAM_NAMES,
    subscriptionFee: 499,
    isActive: true,
  },
  {
    id: 'class_12',
    name: 'দ্বাদশ শ্রেণি',
    nameEn: 'Class 12',
    numericGrade: 12,
    order: 8,
    hasStream: true,
    hasStreams: true,
    streams: DEFAULT_STREAMS,
    streamNames: DEFAULT_STREAM_NAMES,
    subscriptionFee: 499,
    isActive: true,
  },
];

export const SUBJECT_PALETTES = [
  { bg: 'from-[#0A192F] to-[#162C4E]', accent: '#059669' },
  { bg: 'from-[#064E3B] to-[#059669]', accent: '#F59E0B' },
  { bg: 'from-[#1E293B] to-[#334155]', accent: '#38BDF8' },
  { bg: 'from-[#312E81] to-[#4338CA]', accent: '#FBBF24' },
  { bg: 'from-[#7C2D12] to-[#B45309]', accent: '#FDE68A' },
  { bg: 'from-[#134E4A] to-[#0F766E]', accent: '#34D399' },
];

export function isClassStreamEnabled(classId: string, hasStreamFlag?: boolean): boolean {
  if (typeof hasStreamFlag === 'boolean') return hasStreamFlag;
  const normalized = classId.toLowerCase();
  return (
    normalized.includes('9') ||
    normalized.includes('10') ||
    normalized.includes('11') ||
    normalized.includes('12') ||
    normalized.includes('ssc') ||
    normalized.includes('hsc')
  );
}
