import type { Language } from '../types';

export function getDhakaYear(): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
  }).formatToParts(new Date());
  const yearPart = parts.find((p) => p.type === 'year')?.value;
  return yearPart ? parseInt(yearPart, 10) : new Date().getUTCFullYear();
}

export function getDhakaDec31ExpiryISO(): string {
  const year = getDhakaYear();
  return `${year}-12-31T23:59:59+06:00`;
}

export function getDhakaDec31Timestamp(): number {
  return Date.parse(getDhakaDec31ExpiryISO());
}

export function parseExpiryTimestamp(expiresAt?: string | number | null): number | null {
  if (expiresAt === undefined || expiresAt === null || expiresAt === '') return null;
  if (typeof expiresAt === 'number') {
    return expiresAt < 1e12 ? expiresAt * 1000 : expiresAt;
  }
  const str = String(expiresAt).trim();
  if (/^\d+$/.test(str)) {
    const num = Number(str);
    return num < 1e12 ? num * 1000 : num;
  }
  // If date-only YYYY-MM-DD, interpret as end of day in Asia/Dhaka (+06:00)
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return Date.parse(`${str}T23:59:59+06:00`);
  }
  const parsed = Date.parse(str);
  return Number.isNaN(parsed) ? null : parsed;
}

export function isExpiredInDhaka(expiresAt?: string | number | null): boolean {
  const ts = parseExpiryTimestamp(expiresAt);
  if (ts === null) return false;
  return Date.now() > ts;
}

export function formatDhakaDate(input?: string | number | null, lang: Language = 'bn'): string {
  if (!input) return '';
  let ts: number;
  if (typeof input === 'number') {
    ts = input < 1e12 ? input * 1000 : input;
  } else if (/^\d+$/.test(String(input))) {
    const num = Number(input);
    ts = num < 1e12 ? num * 1000 : num;
  } else {
    ts = Date.parse(String(input));
  }
  if (Number.isNaN(ts)) return String(input);

  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ts));
}

export function formatDhakaDateTime(input?: string | number | null, lang: Language = 'bn'): string {
  if (!input) return '';
  let ts: number;
  if (typeof input === 'number') {
    ts = input < 1e12 ? input * 1000 : input;
  } else if (/^\d+$/.test(String(input))) {
    const num = Number(input);
    ts = num < 1e12 ? num * 1000 : num;
  } else {
    ts = Date.parse(String(input));
  }
  if (Number.isNaN(ts)) return String(input);

  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}
