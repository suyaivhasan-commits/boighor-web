import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const FIREBASE_PROJECT_ID = 'boighor-71eb0';
const RTDB_BASE_URL = 'https://boighor-71eb0-default-rtdb.asia-southeast1.firebasedatabase.app';
const FIRESTORE_DOC_BASE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;
const B2_BUCKET_NAME = 'boighor-books-storage';
const B2_BUCKET_PREFIX = `/file/${B2_BUCKET_NAME}/`;
const B2_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbzQj1x4_twdqk8r8LpBvZ5wedea0ZHdRWcrguc54YJYZB5iwT8qF0AvamyoWqBmUX47ng/exec';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const ALLOWED_ORIGINS = new Set<string>([
  'https://boighor-71eb0-63535.web.app',
  'https://boighor-71eb0-63535.firebaseapp.com',
  'https://boighor-71eb0.web.app',
  'https://boighor-71eb0.firebaseapp.com',
]);

if (process.env.APP_URL) {
  try {
    ALLOWED_ORIGINS.add(new URL(process.env.APP_URL).origin);
  } catch {
    // Ignore malformed APP_URL
  }
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

interface EntitlementCacheEntry {
  expiresAt: number;
}

let certCache: CertCache | null = null;
const verifiedTokenCache = new Map<string, { uid: string; exp: number }>();
const entitlementCache = new Map<string, EntitlementCacheEntry>();

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && now < certCache.expiresAt) {
    return certCache.certs;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase certificates (${res.status})`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;

  certCache = {
    certs,
    expiresAt: now + Math.max(60_000, maxAgeMs),
  };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as T;
}

async function verifyFirebaseIdToken(token: string): Promise<{ uid: string } | null> {
  if (!token || token.length > 8192) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const cached = verifiedTokenCache.get(token);
  if (cached && nowSec < cached.exp) {
    return { uid: cached.uid };
  }

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
  }>(payloadB64);

  if (header.alg !== 'RS256' || !header.kid) return null;
  if (payload.aud !== FIREBASE_PROJECT_ID) return null;
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
  if (!payload.sub || typeof payload.sub !== 'string') return null;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;

  const certs = await getFirebasePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) return null;

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const sigNorm = signatureB64.replace(/-/g, '+').replace(/_/g, '/');
  const sigPad = sigNorm.padEnd(sigNorm.length + ((4 - (sigNorm.length % 4)) % 4), '=');
  const isValid = verifier.verify(certPem, Buffer.from(sigPad, 'base64'));

  if (!isValid) return null;

  if (verifiedTokenCache.size > 500) {
    verifiedTokenCache.clear();
  }
  verifiedTokenCache.set(token, {
    uid: payload.sub,
    exp: Math.min(payload.exp, nowSec + 300),
  });
  return { uid: payload.sub };
}

function validateB2DownloadUrl(rawUrl: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') return null;
  if (parsed.port && parsed.port !== '443') return null;

  const host = parsed.hostname.toLowerCase();
  if (!/^f\d+\.backblazeb2\.com$/.test(host)) return null;

  if (!parsed.pathname.startsWith(B2_BUCKET_PREFIX)) return null;
  if (parsed.pathname.includes('..')) return null;

  return parsed;
}

function validateRangeHeader(range: string): boolean {
  if (!range) return true;
  const match = range.match(/^bytes=(\d+)-(\d*)$/);
  if (!match) return false;
  if (match[2]) {
    try {
      return BigInt(match[2]) >= BigInt(match[1]);
    } catch {
      return false;
    }
  }
  return true;
}

function decodeFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('stringValue' in v) return String(v.stringValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return String(v.timestampValue);
  if ('arrayValue' in v && v.arrayValue && typeof v.arrayValue === 'object') {
    const arr = (v.arrayValue as { values?: unknown[] }).values || [];
    return arr.map((item) => decodeFirestoreValue(item));
  }
  if ('mapValue' in v && v.mapValue && typeof v.mapValue === 'object') {
    const fields = (v.mapValue as { fields?: Record<string, unknown> }).fields || {};
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(fv);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreDoc(docJson: Record<string, unknown>): Record<string, unknown> | null {
  if (!docJson.fields || typeof docJson.fields !== 'object') return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(docJson.fields as Record<string, unknown>)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

async function fetchBookRecord(bookId: string, idToken: string): Promise<Record<string, unknown> | null> {
  const safeId = encodeURIComponent(bookId);
  const [fsRes, rtRes] = await Promise.allSettled([
    fetch(`${FIRESTORE_DOC_BASE}/books/${safeId}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    }),
    fetch(`${RTDB_BASE_URL}/books/${safeId}.json?auth=${encodeURIComponent(idToken)}`),
  ]);

  let rtBook: Record<string, unknown> | null = null;
  if (rtRes.status === 'fulfilled' && rtRes.value.ok) {
    const raw = (await rtRes.value.json()) as unknown;
    if (raw && typeof raw === 'object') {
      rtBook = raw as Record<string, unknown>;
    }
  }

  let fsBook: Record<string, unknown> | null = null;
  if (fsRes.status === 'fulfilled' && fsRes.value.ok) {
    const raw = (await fsRes.value.json()) as Record<string, unknown>;
    fsBook = decodeFirestoreDoc(raw);
  }

  if (!fsBook && !rtBook) return null;
  return { ...(rtBook || {}), ...(fsBook || {}) };
}

async function fetchUserProfileRecord(uid: string, idToken: string): Promise<Record<string, unknown> | null> {
  const safeUid = encodeURIComponent(uid);
  const [fsRes, rtRes] = await Promise.allSettled([
    fetch(`${FIRESTORE_DOC_BASE}/users/${safeUid}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    }),
    fetch(`${RTDB_BASE_URL}/users/${safeUid}.json?auth=${encodeURIComponent(idToken)}`),
  ]);

  let rtProfile: Record<string, unknown> | null = null;
  if (rtRes.status === 'fulfilled' && rtRes.value.ok) {
    const raw = (await rtRes.value.json()) as unknown;
    if (raw && typeof raw === 'object') {
      rtProfile = raw as Record<string, unknown>;
    }
  }

  let fsProfile: Record<string, unknown> | null = null;
  if (fsRes.status === 'fulfilled' && fsRes.value.ok) {
    const raw = (await fsRes.value.json()) as Record<string, unknown>;
    fsProfile = decodeFirestoreDoc(raw);
  }

  if (!fsProfile && !rtProfile) return null;

  return {
    ...(rtProfile || {}),
    ...(fsProfile || {}),
    subscriptions: {
      ...((rtProfile?.subscriptions as Record<string, unknown>) || {}),
      ...((fsProfile?.subscriptions as Record<string, unknown>) || {}),
    },
    activeClasses: {
      ...((rtProfile?.activeClasses as Record<string, unknown>) || {}),
      ...((fsProfile?.activeClasses as Record<string, unknown>) || {}),
    },
  };
}

function isClassStreamEnabled(classId: string): boolean {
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

function normalizeStream(stream: unknown): string {
  const s = String(stream || 'all').toLowerCase().trim();
  if (!s || s === 'general' || s === 'common') return 'all';
  return s;
}

function streamMatches(subStream: unknown, targetStream: unknown, classId: string): boolean {
  if (!isClassStreamEnabled(classId)) return true;
  const sub = normalizeStream(subStream);
  const target = normalizeStream(targetStream);
  if (sub === 'all' || target === 'all') return true;
  return sub === target;
}

function parseExpiryTimestamp(expiresAt: unknown): number | null {
  if (expiresAt === undefined || expiresAt === null || expiresAt === '') return null;
  if (typeof expiresAt === 'number') {
    return expiresAt < 1e12 ? expiresAt * 1000 : expiresAt;
  }
  const str = String(expiresAt).trim();
  if (/^\d+$/.test(str)) {
    const num = Number(str);
    return num < 1e12 ? num * 1000 : num;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return Date.parse(`${str}T23:59:59+06:00`);
  }
  const parsed = Date.parse(str);
  return Number.isNaN(parsed) ? null : parsed;
}

function isExpiredInDhaka(expiresAt: unknown): boolean {
  const ts = parseExpiryTimestamp(expiresAt);
  if (ts === null) return false;
  return Date.now() > ts;
}

function isEntryActive(entry: unknown): boolean {
  if (!entry) return false;
  if (typeof entry === 'boolean') return entry;
  if (typeof entry !== 'object') return false;
  const obj = entry as Record<string, unknown>;
  const status = String(obj.status || 'ACTIVE').toUpperCase();
  if (status !== 'ACTIVE' && status !== 'APPROVED') return false;
  const expiry = obj.expiresAt ?? obj.validUntil;
  if (expiry && isExpiredInDhaka(expiry)) return false;
  return true;
}

function hasActiveClassSubscriptionInProfile(
  profile: Record<string, unknown>,
  classId: string,
  targetStreams: string[]
): boolean {
  if (!classId) return false;
  const streamsToCheck = targetStreams.length > 0 ? targetStreams : ['all'];

  const subs = profile.subscriptions as Record<string, unknown> | undefined;
  if (subs && typeof subs === 'object') {
    for (const stream of streamsToCheck) {
      const direct = subs[classId] as Record<string, unknown> | undefined;
      if (isEntryActive(direct) && streamMatches(direct?.stream, stream, classId)) {
        return true;
      }
      const streamKey = `${classId}_${normalizeStream(stream)}`;
      if (isEntryActive(subs[streamKey])) {
        return true;
      }
      for (const [key, entry] of Object.entries(subs)) {
        const entryObj = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : null;
        const entryClass = String(entryObj?.classId || key.split('_')[0] || '');
        if (entryClass === classId && isEntryActive(entry) && streamMatches(entryObj?.stream, stream, classId)) {
          return true;
        }
      }
    }
  }

  const activeClasses = profile.activeClasses as Record<string, unknown> | undefined;
  if (activeClasses && typeof activeClasses === 'object') {
    const activeEntry = activeClasses[classId];
    if (typeof activeEntry === 'boolean' && activeEntry) return true;
    if (activeEntry && typeof activeEntry === 'object' && isEntryActive(activeEntry)) {
      const entryStream = (activeEntry as Record<string, unknown>).stream;
      if (streamsToCheck.some((st) => streamMatches(entryStream, st, classId))) {
        return true;
      }
    }
  }

  if (profile.hasActiveSubscription) {
    const subClass = String(profile.subscriptionClassId || profile.currentClassId || '');
    if (subClass === classId && !isExpiredInDhaka(profile.subscriptionExpiresAt)) {
      const subStream = profile.subscriptionStream || profile.currentStream;
      if (streamsToCheck.some((st) => streamMatches(subStream, st, classId))) {
        return true;
      }
    }
  }

  return false;
}

function normalizeB2Path(p: string): string {
  const cleaned = p.replace(/^\/+/, '');
  try {
    return decodeURIComponent(cleaned).replace(/^\/+/, '');
  } catch {
    return cleaned;
  }
}

function getBookExpectedB2Paths(book: Record<string, unknown>): string[] {
  const candidates: string[] = [];
  for (const field of ['b2FileName', 'b2Path', 'b2Key', 'fileName']) {
    if (typeof book[field] === 'string' && String(book[field]).trim()) {
      candidates.push(normalizeB2Path(String(book[field]).trim()));
    }
  }
  for (const urlField of ['pdfUrl', 'fileUrl', 'downloadUrl', 'url']) {
    const val = book[urlField];
    if (typeof val === 'string' && val.includes(B2_BUCKET_PREFIX)) {
      const idx = val.indexOf(B2_BUCKET_PREFIX);
      const rawPath = val.slice(idx + B2_BUCKET_PREFIX.length).split('?')[0];
      if (rawPath) candidates.push(normalizeB2Path(rawPath));
    }
  }
  return Array.from(new Set(candidates.filter(Boolean)));
}

async function verifyAuthorizationWithB2AppsScript(
  idToken: string,
  bookId: string,
  b2Path: string,
  bucketName: string
): Promise<boolean> {
  const res = await fetch(B2_APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'b2_download_auth',
      idToken,
      bucketName,
      fileName: b2Path,
      filePath: b2Path,
      bookId,
    }),
  });
  if (!res.ok) return false;
  const json = (await res.json()) as Record<string, unknown>;
  return json.success === true || Boolean(json.downloadUrl || json.authorizedUrl || json.url);
}

async function verifyBookStreamPermission(params: {
  uid: string;
  idToken: string;
  bookId: string;
  parsedUrl: URL;
}): Promise<{ allowed: true } | { allowed: false; status: number; error: string }> {
  const { uid, idToken, bookId, parsedUrl } = params;
  const requestedPath = normalizeB2Path(parsedUrl.pathname.slice(B2_BUCKET_PREFIX.length));
  const cacheKey = `${uid}:${bookId}:${requestedPath}`;
  const now = Date.now();

  const cached = entitlementCache.get(cacheKey);
  if (cached && now < cached.expiresAt) {
    return { allowed: true };
  }

  const book = await fetchBookRecord(bookId, idToken);
  if (!book) {
    return { allowed: false, status: 404, error: 'Book not found' };
  }

  const isPublished =
    book.isPublished !== false &&
    book.published !== false &&
    String(book.status || 'published').toLowerCase() !== 'draft' &&
    String(book.status || 'published').toLowerCase() !== 'archived';
  if (!isPublished) {
    return { allowed: false, status: 403, error: 'Book is not published' };
  }

  const expectedPaths = getBookExpectedB2Paths(book);
  if (expectedPaths.length === 0 || !expectedPaths.includes(requestedPath)) {
    return { allowed: false, status: 403, error: 'Requested file does not match book record' };
  }

  const profile = await fetchUserProfileRecord(uid, idToken);
  if (profile && profile.accountStatus && String(profile.accountStatus).toUpperCase() !== 'ACTIVE') {
    return { allowed: false, status: 403, error: 'Student account is not active' };
  }

  const isFreeBook = Boolean(book.isFree || book.free || book.isPublic || book.accessType === 'free');
  if (isFreeBook) {
    entitlementCache.set(cacheKey, { expiresAt: now + 45_000 });
    return { allowed: true };
  }

  const bookClassId = String(book.classId || book.class || '');
  const classIdsToCheck = Array.isArray(book.classIds)
    ? Array.from(new Set([bookClassId, ...book.classIds.map(String)].filter(Boolean)))
    : [bookClassId].filter(Boolean);

  const bookStreams = Array.isArray(book.groups) && book.groups.length > 0
    ? book.groups.map(String)
    : [String(book.stream || book.group || 'all')];

  const profileAllowed =
    profile !== null &&
    classIdsToCheck.some((cid) => hasActiveClassSubscriptionInProfile(profile, cid, bookStreams));

  if (!profileAllowed) {
    const bucketName = typeof book.b2BucketName === 'string' && book.b2BucketName ? book.b2BucketName : B2_BUCKET_NAME;
    const appsScriptAllowed = await verifyAuthorizationWithB2AppsScript(
      idToken,
      bookId,
      expectedPaths[0],
      bucketName
    ).catch(() => false);

    if (!appsScriptAllowed) {
      return { allowed: false, status: 403, error: 'Active class subscription required for this book' };
    }
  }

  if (entitlementCache.size > 1000) {
    entitlementCache.clear();
  }
  entitlementCache.set(cacheKey, { expiresAt: now + 45_000 });
  return { allowed: true };
}

function applyOriginCorsHeaders(req: express.Request, res: express.Response): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;

  const host = req.headers.host;
  const proto = req.protocol || 'https';
  const sameOrigin = host ? origin === `${proto}://${host}` || origin === `https://${host}` || origin === `http://${host}` : false;

  if (sameOrigin || ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin, x-firebase-id-token, Range');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-firebase-id-token');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Type');
    return true;
  }
  return false;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.options('/api/b2-stream', (req, res) => {
    if (!applyOriginCorsHeaders(req, res)) {
      res.status(403).end();
      return;
    }
    res.status(204).end();
  });

  app.post('/api/b2-stream', async (req, res) => {
    if (!applyOriginCorsHeaders(req, res)) {
      res.status(403).json({ error: 'Origin not allowed' });
      return;
    }

    const abortController = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const idTokenHeader = req.headers['x-firebase-id-token'];
      const idToken = typeof idTokenHeader === 'string' ? idTokenHeader.trim() : '';
      const verifiedUser = await verifyFirebaseIdToken(idToken).catch(() => null);
      if (!verifiedUser) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }

      const body = req.body as {
        bookId?: unknown;
        downloadUrl?: unknown;
        authToken?: unknown;
        range?: unknown;
      } | null;

      const bookId = typeof body?.bookId === 'string' ? body.bookId.trim() : '';
      if (!bookId || !/^[a-zA-Z0-9_-]{1,128}$/.test(bookId)) {
        res.status(400).json({ error: 'Valid bookId is required' });
        return;
      }

      const rawUrl = typeof body?.downloadUrl === 'string' ? body.downloadUrl.trim() : '';
      const parsedUrl = validateB2DownloadUrl(rawUrl);
      if (!parsedUrl) {
        res.status(400).json({ error: 'Invalid Backblaze B2 download URL' });
        return;
      }

      const range = typeof body?.range === 'string' ? body.range.trim() : '';
      if (!validateRangeHeader(range)) {
        res.status(400).json({ error: 'Invalid Range header' });
        return;
      }

      const permission = await verifyBookStreamPermission({
        uid: verifiedUser.uid,
        idToken,
        bookId,
        parsedUrl,
      });
      if (!permission.allowed) {
        res.status(permission.status).json({ error: permission.error });
        return;
      }

      const rawAuthToken = typeof body?.authToken === 'string' ? body.authToken.trim() : '';
      const authToken = rawAuthToken.replace(/[\r\n]/g, '');

      const upstreamHeaders: Record<string, string> = {};
      if (range) upstreamHeaders['Range'] = range;
      if (authToken && !parsedUrl.searchParams.has('Authorization')) {
        upstreamHeaders['Authorization'] = authToken;
      }

      const upstream = await fetch(parsedUrl.toString(), {
        method: 'GET',
        headers: upstreamHeaders,
        redirect: 'manual',
        signal: abortController.signal,
      });

      if (upstream.status >= 300 && upstream.status < 400) {
        res.status(502).json({ error: 'Unexpected redirect from storage upstream' });
        return;
      }

      res.status(upstream.status);
      res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const forwardHeaders = [
        'content-type',
        'content-length',
        'content-range',
        'accept-ranges',
      ];
      for (const h of forwardHeaders) {
        const val = upstream.headers.get(h);
        if (val) res.setHeader(h, val);
      }

      if (!upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502);
        res.end();
      });
      nodeStream.pipe(res);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        res.end();
        return;
      }
      if (!res.headersSent) {
        res.status(502).json({
          error: err instanceof Error ? err.message : 'B2 stream proxy failed',
        });
      } else {
        res.end();
      }
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      if (req.method !== 'GET' || req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const url = req.originalUrl;
        const indexPath = path.resolve(__dirname, 'index.html');
        let html = fs.readFileSync(indexPath, 'utf-8');
        html = await vite.transformIndexHtml(url, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        next(e);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BOIGHOR server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
