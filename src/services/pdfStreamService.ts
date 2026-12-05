import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { auth } from '../config/firebase';
import {
  B2_APPS_SCRIPT_URL,
  B2_BUCKET_NAME,
  DRIVE_APPS_SCRIPT_URL,
} from '../constants/defaults';
import type { BookItem } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfStreamSource {
  transport?: pdfjsLib.PDFDataRangeTransport;
  url?: string;
  data?: Uint8Array;
  httpHeaders?: Record<string, string>;
  modeLabel: 'b2-range' | 'drive-chunk' | 'direct';
}

type FatalErrorCallback = (message: string) => void;

// Remembers in-session if Backblaze B2 direct browser CORS is unavailable so
// subsequent Range requests route immediately via same-origin /api/b2-stream.
let b2DirectCorsBlocked = false;

function extractDriveFileId(book: BookItem): string | null {
  if (book.driveFileId) return book.driveFileId;
  if (book.fileId) return book.fileId;
  if (book.pdfUrl && (book.pdfUrl.includes('drive.google.com') || book.pdfUrl.includes('docs.google.com'))) {
    const match =
      book.pdfUrl.match(/\/d\/([a-zA-Z0-9_-]+)/) ||
      book.pdfUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (match) return match[1];
  }
  return null;
}

function extractB2FileName(book: BookItem): string | null {
  if (book.b2FileName) return book.b2FileName;
  if (book.b2Path) return book.b2Path;
  if (book.pdfUrl) {
    const bucket = book.b2BucketName || B2_BUCKET_NAME;
    if (book.pdfUrl.includes('backblazeb2.com') || book.pdfUrl.includes(`/${bucket}/`)) {
      const parts = book.pdfUrl.split(`/${bucket}/`);
      if (parts.length > 1) return decodeURIComponent(parts[1].split('?')[0]);
    }
  }
  if (book.storageType === 'b2' && book.fileName) return book.fileName;
  if (!book.driveFileId && !book.fileId && book.fileName) return book.fileName;
  return null;
}

function resolveProvider(book: BookItem): 'b2' | 'drive' | 'url' | null {
  const explicit = String(book.storageProvider || book.storageType || '')
    .toLowerCase()
    .trim();
  if (explicit.includes('drive') || explicit.includes('gdrive')) return 'drive';
  if (explicit.includes('b2') || explicit.includes('backblaze')) return 'b2';
  if (explicit === 'url' || explicit === 'direct' || explicit === 'firebase') return 'url';

  if (book.b2FileName || book.b2Path || book.b2FileId) return 'b2';
  if (book.driveFileId || book.fileId) return 'drive';
  if (book.pdfUrl?.includes('backblazeb2.com')) return 'b2';
  if (book.pdfUrl?.includes('drive.google.com')) return 'drive';
  if (book.fileName) return 'b2';
  if (book.pdfUrl) return 'url';
  return null;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64
    .replace(/^data:[^;]+;base64,/i, '')
    .replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function appendQueryAuth(downloadUrl: string, authToken: string | null): string {
  if (!authToken || downloadUrl.includes('Authorization=')) return downloadUrl;
  const sep = downloadUrl.includes('?') ? '&' : '?';
  return `${downloadUrl}${sep}Authorization=${encodeURIComponent(authToken)}`;
}

function extractPayloadField(json: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) {
    if (json[k] !== undefined && json[k] !== null && json[k] !== '') return json[k];
  }
  if (json.data && typeof json.data === 'object' && !Array.isArray(json.data)) {
    const nested = json.data as Record<string, unknown>;
    for (const k of keys) {
      if (nested[k] !== undefined && nested[k] !== null && nested[k] !== '') return nested[k];
    }
  }
  return undefined;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const B2_STREAM_ENDPOINT = `${API_BASE_URL}/api/b2-stream`;

async function fetchViaB2Proxy(params: {
  bookId: string;
  downloadUrl: string;
  authToken: string | null;
  range?: string;
  idToken: string;
}): Promise<Response> {
  const res = await fetch(B2_STREAM_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-firebase-id-token': params.idToken,
    },
    body: JSON.stringify({
      bookId: params.bookId,
      downloadUrl: params.downloadUrl,
      authToken: params.authToken || undefined,
      range: params.range || undefined,
    }),
  });

  const ct = res.headers.get('content-type') || '';
  if (res.ok && ct.includes('text/html')) {
    throw new Error('Backend /api/b2-stream returned HTML instead of PDF stream (check hosting rewrite)');
  }
  return res;
}

async function fetchB2WithCorsFallback(params: {
  bookId: string;
  downloadUrl: string;
  authToken: string | null;
  range?: string;
  idToken: string;
}): Promise<Response> {
  const { bookId, downloadUrl, authToken, range, idToken } = params;

  if (!b2DirectCorsBlocked) {
    const authorizedUrl = appendQueryAuth(downloadUrl, authToken);
    const headers: Record<string, string> = {};
    if (range) headers['Range'] = range;

    try {
      const directRes = await fetch(authorizedUrl, { headers });
      if (directRes.ok || directRes.status === 206) {
        return directRes;
      }
      if (directRes.status === 401 && authToken) {
        const headerRetry = await fetch(downloadUrl, {
          headers: { ...headers, Authorization: authToken },
        });
        if (headerRetry.ok || headerRetry.status === 206) {
          return headerRetry;
        }
      }
    } catch {
      b2DirectCorsBlocked = true;
    }
  }

  return fetchViaB2Proxy({ bookId, downloadUrl, authToken, range, idToken });
}

/**
 * Custom HTTP Range transport for Backblaze B2 authorized URLs.
 * Automatically routes via same-origin /api/b2-stream when B2 CORS is not enabled on the bucket.
 */
class B2RangeTransport extends pdfjsLib.PDFDataRangeTransport {
  private bookId: string;
  private downloadUrl: string;
  private authToken: string | null;
  private onFatalError?: FatalErrorCallback;

  constructor(
    length: number,
    initialData: Uint8Array,
    bookId: string,
    downloadUrl: string,
    authToken: string | null,
    onFatalError?: FatalErrorCallback
  ) {
    super(length, initialData);
    this.bookId = bookId;
    this.downloadUrl = downloadUrl;
    this.authToken = authToken;
    this.onFatalError = onFatalError;
  }

  requestDataRange(begin: number, end: number): void {
    const clampedEnd = Math.min(end, this.length);
    if (begin >= clampedEnd) {
      this.onDataRange(begin, new Uint8Array(0));
      return;
    }

    const range = `bytes=${begin}-${clampedEnd - 1}`;
    const runFetch = async (attempt: number): Promise<void> => {
      const user = auth.currentUser;
      if (!user) throw new Error('Authentication required');
      const idToken = await user.getIdToken();

      const res = await fetchB2WithCorsFallback({
        bookId: this.bookId,
        downloadUrl: this.downloadUrl,
        authToken: this.authToken,
        range,
        idToken,
      });

      if (!res.ok && res.status !== 206) {
        if (attempt < 1 && res.status >= 500) {
          await new Promise((r) => setTimeout(r, 350));
          return runFetch(attempt + 1);
        }
        throw new Error(`B2 range stream error (HTTP ${res.status})`);
      }

      const buf = new Uint8Array(await res.arrayBuffer());
      if (res.status === 200 && buf.length > clampedEnd - begin) {
        this.onDataRange(begin, buf.slice(begin, clampedEnd));
      } else {
        this.onDataRange(begin, buf);
      }
    };

    runFetch(0).catch((err) => {
      const msg = err instanceof Error ? err.message : 'Failed to stream B2 PDF chunk';
      this.onFatalError?.(msg);
      this.onDataRange(begin, new Uint8Array(0));
    });
  }
}

/**
 * Custom Chunked Transport for Google Drive Apps Script (`action: "download_chunk"`)
 * Uses Content-Type: text/plain;charset=utf-8 to prevent browser CORS preflight.
 */
class DriveChunkTransport extends pdfjsLib.PDFDataRangeTransport {
  private fileId: string;
  private bookId: string;
  private onFatalError?: FatalErrorCallback;

  constructor(
    length: number,
    initialData: Uint8Array,
    fileId: string,
    bookId: string,
    onFatalError?: FatalErrorCallback
  ) {
    super(length, initialData);
    this.fileId = fileId;
    this.bookId = bookId;
    this.onFatalError = onFatalError;
  }

  requestDataRange(begin: number, end: number): void {
    const clampedEnd = Math.min(end, this.length);
    const reqLength = clampedEnd - begin;
    if (reqLength <= 0) {
      this.onDataRange(begin, new Uint8Array(0));
      return;
    }

    const runFetch = async (attempt: number): Promise<void> => {
      const user = auth.currentUser;
      if (!user) throw new Error('Authentication required');
      const idToken = await user.getIdToken();

      const res = await fetch(DRIVE_APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'download_chunk',
          idToken,
          fileId: this.fileId,
          bookId: this.bookId,
          offset: begin,
          length: reqLength,
          start: begin,
          end: clampedEnd - 1,
        }),
      });

      if (!res.ok) {
        if (attempt < 2 && res.status >= 500) {
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
          return runFetch(attempt + 1);
        }
        throw new Error(`Drive chunk request failed (${res.status})`);
      }

      const json = (await res.json()) as Record<string, unknown>;
      if (json.error || json.success === false) {
        throw new Error(String(json.message || json.error || json.code || 'Drive chunk denied'));
      }

      const b64 = extractPayloadField(json, [
        'data',
        'chunk',
        'base64',
        'content',
        'chunkBase64',
        'bytes',
        'fileData',
      ]);
      if (typeof b64 !== 'string' || !b64.trim()) {
        throw new Error('Drive backend returned empty PDF chunk');
      }

      this.onDataRange(begin, base64ToUint8Array(b64));
    };

    runFetch(0).catch((err) => {
      const msg = err instanceof Error ? err.message : 'Failed to load Drive PDF chunk';
      this.onFatalError?.(msg);
      this.onDataRange(begin, new Uint8Array(0));
    });
  }
}

async function authorizeB2Download(book: BookItem, fileName: string, idToken: string) {
  const bucketName = book.b2BucketName || B2_BUCKET_NAME;
  const res = await fetch(B2_APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'b2_download_auth',
      idToken,
      bucketName,
      fileName,
      filePath: fileName,
      b2FileId: book.b2FileId,
      bookId: book.id,
    }),
  });

  if (!res.ok) {
    throw new Error(`B2 authorization request failed (HTTP ${res.status})`);
  }

  const json = (await res.json()) as Record<string, unknown>;
  if (json.error || json.success === false) {
    const code = json.code ? `[${String(json.code)}] ` : '';
    throw new Error(`${code}${String(json.message || json.error || 'B2 authorization denied')}`);
  }

  const downloadUrl = String(
    extractPayloadField(json, ['downloadUrl', 'url', 'authorizedUrl', 'b2DownloadUrl', 'signedUrl']) || ''
  );
  const rawToken = extractPayloadField(json, [
    'authorizationToken',
    'authToken',
    'token',
    'downloadAuthToken',
  ]);
  const authToken = rawToken ? String(rawToken) : null;

  const rawSize = Number(
    extractPayloadField(json, ['fileSize', 'totalSize', 'fileSizeBytes', 'contentLength', 'size']) ||
      book.fileSizeBytes ||
      0
  );
  const knownSize = !Number.isNaN(rawSize) && rawSize > 0 ? rawSize : 0;

  if (!downloadUrl) {
    throw new Error('Missing B2 downloadUrl from backend');
  }

  return { downloadUrl, authToken, knownSize };
}

async function openB2Stream(
  book: BookItem,
  b2File: string,
  idToken: string,
  onFatalError?: FatalErrorCallback
): Promise<PdfStreamSource> {
  const { downloadUrl, authToken, knownSize } = await authorizeB2Download(book, b2File, idToken);

  const chunkSize = 65536;
  const probe = await fetchB2WithCorsFallback({
    bookId: book.id,
    downloadUrl,
    authToken,
    range: `bytes=0-${chunkSize - 1}`,
    idToken,
  });

  if (probe.status === 206) {
    const contentRange = probe.headers.get('Content-Range') || '';
    const match = contentRange.match(/\/(\d+)$/);
    const totalLength = match ? parseInt(match[1], 10) : knownSize;
    const firstChunk = new Uint8Array(await probe.arrayBuffer());

    if (totalLength > firstChunk.length) {
      return {
        transport: new B2RangeTransport(
          totalLength,
          firstChunk,
          book.id,
          downloadUrl,
          authToken,
          onFatalError
        ),
        modeLabel: 'b2-range',
      };
    }

    if (totalLength > 0 && firstChunk.length >= totalLength) {
      return { data: firstChunk, modeLabel: 'b2-range' };
    }

    // Never pass a truncated 206 chunk as full data if totalLength could not be determined
    const fullRes = await fetchB2WithCorsFallback({
      bookId: book.id,
      downloadUrl,
      authToken,
      idToken,
    });
    if (!fullRes.ok) {
      throw new Error(`Failed to fetch B2 PDF (HTTP ${fullRes.status})`);
    }
    return { data: new Uint8Array(await fullRes.arrayBuffer()), modeLabel: 'b2-range' };
  }

  if (probe.ok) {
    const ct = probe.headers.get('content-type') || '';
    if (ct.includes('application/json') || ct.includes('text/html')) {
      throw new Error('Backblaze B2 returned non-PDF response');
    }
    const fullData = new Uint8Array(await probe.arrayBuffer());
    return { data: fullData, modeLabel: 'b2-range' };
  }

  let errDetail = `HTTP ${probe.status}`;
  try {
    const errText = await probe.text();
    if (errText) errDetail = `${errDetail}: ${errText.slice(0, 140)}`;
  } catch {
    // ignore read failure
  }
  throw new Error(`Backblaze B2 download error (${errDetail})`);
}

async function openDriveStream(
  book: BookItem,
  driveId: string,
  idToken: string,
  onFatalError?: FatalErrorCallback
): Promise<PdfStreamSource> {
  const initialLength = 131072; // 128KB initial header+page1 chunk
  const res = await fetch(DRIVE_APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'download_chunk',
      idToken,
      fileId: driveId,
      bookId: book.id,
      offset: 0,
      length: initialLength,
      start: 0,
      end: initialLength - 1,
    }),
  });

  if (!res.ok) {
    throw new Error(`Drive chunk request failed (HTTP ${res.status})`);
  }

  const json = (await res.json()) as Record<string, unknown>;
  if (json.error || json.success === false) {
    const code = json.code ? `[${String(json.code)}] ` : '';
    throw new Error(`${code}${String(json.message || json.error || 'Drive access denied')}`);
  }

  const directUrl = extractPayloadField(json, ['downloadUrl', 'url', 'signedUrl']);
  if (typeof directUrl === 'string' && directUrl.startsWith('http')) {
    return {
      url: directUrl,
      modeLabel: 'direct',
    };
  }

  const b64 = extractPayloadField(json, [
    'data',
    'chunk',
    'base64',
    'content',
    'chunkBase64',
    'bytes',
    'fileData',
  ]);
  if (typeof b64 !== 'string' || !b64.trim()) {
    throw new Error('No PDF data returned from Drive backend');
  }

  const firstChunk = base64ToUint8Array(b64);
  const rawTotal = Number(
    extractPayloadField(json, ['totalSize', 'fileSize', 'fileSizeBytes', 'size', 'totalBytes']) ||
      book.fileSizeBytes ||
      firstChunk.length
  );
  const totalSize = !Number.isNaN(rawTotal) && rawTotal > 0 ? rawTotal : firstChunk.length;

  if (totalSize > firstChunk.length) {
    return {
      transport: new DriveChunkTransport(totalSize, firstChunk, driveId, book.id, onFatalError),
      modeLabel: 'drive-chunk',
    };
  }

  return {
    data: firstChunk,
    modeLabel: 'drive-chunk',
  };
}

export async function openPdfStream(
  book: BookItem,
  onFatalError?: FatalErrorCallback
): Promise<PdfStreamSource> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required to read books');
  const idToken = await user.getIdToken();

  const provider = resolveProvider(book);
  const b2File = extractB2FileName(book);
  const driveId = extractDriveFileId(book);

  if (provider === 'b2') {
    if (!b2File) throw new Error('Backblaze B2 file path is missing for this book');
    return openB2Stream(book, b2File, idToken, onFatalError);
  }

  if (provider === 'drive') {
    if (!driveId) throw new Error('Google Drive file ID is missing for this book');
    return openDriveStream(book, driveId, idToken, onFatalError);
  }

  if (b2File) {
    return openB2Stream(book, b2File, idToken, onFatalError);
  }

  if (driveId) {
    return openDriveStream(book, driveId, idToken, onFatalError);
  }

  if (book.pdfUrl) {
    return {
      url: book.pdfUrl,
      modeLabel: 'direct',
    };
  }

  throw new Error('Book PDF source is not configured');
}

export { pdfjsLib };
