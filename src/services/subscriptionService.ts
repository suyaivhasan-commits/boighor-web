import type { BookItem, PaymentRequest, SubscriptionEntry, UserProfile } from '../types';
import { isClassStreamEnabled } from '../constants/defaults';
import { isExpiredInDhaka } from '../utils/dateTime';

function normalizeStream(stream?: string): string {
  const s = (stream || 'all').toLowerCase().trim();
  if (!s || s === 'general' || s === 'common') return 'all';
  return s;
}

function streamMatches(subStream: string | undefined, targetStream: string | undefined, classId: string): boolean {
  if (!isClassStreamEnabled(classId)) return true;
  const sub = normalizeStream(subStream);
  const target = normalizeStream(targetStream);
  if (sub === 'all' || target === 'all') return true;
  return sub === target;
}

function isEntryActive(entry?: SubscriptionEntry | boolean | null): boolean {
  if (!entry) return false;
  if (typeof entry === 'boolean') return entry;
  const status = (entry.status || 'ACTIVE').toUpperCase();
  if (status !== 'ACTIVE' && status !== 'APPROVED') return false;
  const expiry = entry.expiresAt ?? entry.validUntil;
  if (expiry && isExpiredInDhaka(expiry)) return false;
  return true;
}

export function hasActiveClassSubscription(
  profile: UserProfile | null,
  classId: string,
  stream: string = 'all',
  paymentRequests: PaymentRequest[] = [],
  externalSubs: SubscriptionEntry[] = []
): boolean {
  if (!profile || !classId) return false;

  // 1. Check user.subscriptions map (e.g., subscriptions[classId] or subscriptions[`${classId}_${stream}`])
  if (profile.subscriptions) {
    const direct = profile.subscriptions[classId];
    if (isEntryActive(direct) && streamMatches(direct.stream, stream, classId)) {
      return true;
    }
    const streamKey = `${classId}_${normalizeStream(stream)}`;
    const byStreamKey = profile.subscriptions[streamKey];
    if (isEntryActive(byStreamKey)) {
      return true;
    }
    for (const [key, entry] of Object.entries(profile.subscriptions)) {
      const entryClass = entry?.classId || key.split('_')[0];
      if (entryClass === classId && isEntryActive(entry) && streamMatches(entry?.stream, stream, classId)) {
        return true;
      }
    }
  }

  // 2. Check user.activeClasses map
  if (profile.activeClasses) {
    const activeEntry = profile.activeClasses[classId];
    if (typeof activeEntry === 'boolean' && activeEntry) return true;
    if (typeof activeEntry === 'object' && isEntryActive(activeEntry) && streamMatches(activeEntry.stream, stream, classId)) {
      return true;
    }
  }

  // 3. Check top-level user subscription fields
  if (profile.hasActiveSubscription) {
    const subClass = profile.subscriptionClassId || profile.currentClassId;
    if (subClass === classId && !isExpiredInDhaka(profile.subscriptionExpiresAt)) {
      if (streamMatches(profile.subscriptionStream || profile.currentStream, stream, classId)) {
        return true;
      }
    }
  }

  // 4. Check external subscriptions collection
  for (const sub of externalSubs) {
    if (sub.classId === classId && isEntryActive(sub) && streamMatches(sub.stream, stream, classId)) {
      return true;
    }
  }

  // 5. Check APPROVED paymentRequests (when admin approves request before updating user doc)
  for (const req of paymentRequests) {
    if (
      req.status === 'APPROVED' &&
      req.classId === classId &&
      streamMatches(req.stream, stream, classId) &&
      !isExpiredInDhaka(req.expiresAt || req.validUntil)
    ) {
      return true;
    }
  }

  return false;
}

export function isBookUnlocked(
  book: BookItem,
  profile: UserProfile | null,
  paymentRequests: PaymentRequest[] = [],
  externalSubs: SubscriptionEntry[] = []
): boolean {
  if (book.isFree) return true;
  return hasActiveClassSubscription(
    profile,
    book.classId,
    book.stream || 'all',
    paymentRequests,
    externalSubs
  );
}
