import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Loader2,
  Moon,
  Pause,
  Play,
  ScanText,
  SkipBack,
  SkipForward,
  Square,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import Tesseract from 'tesseract.js';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { useApp } from '../context/AppContext';
import { saveBookBookmarks, saveReadingProgress } from '../services/firebaseDataService';
import { openPdfStream, pdfjsLib } from '../services/pdfStreamService';

interface TextParagraph {
  id: number;
  text: string;
  lang: 'bn-BD' | 'ar-SA' | 'en-US';
  bbox?: { left: number; top: number; width: number; height: number }; // percentage (0..100)
}

function detectSpeechLang(text: string): 'bn-BD' | 'ar-SA' | 'en-US' {
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-BD';
  if (/[\u0600-\u06FF]/.test(text)) return 'ar-SA';
  return 'en-US';
}

const SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5, 1.75, 2.0];

export const PdfReaderModal: React.FC = () => {
  const { readerBook, setReaderBook, profile, readingProgress, t, language } = useApp();

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>('1');
  const [scale, setScale] = useState<number>(1.25);
  const [nightFilter, setNightFilter] = useState<boolean>(false);
  const [loadingPdf, setLoadingPdf] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [renderingPage, setRenderingPage] = useState<boolean>(false);
  const [retryNonce, setRetryNonce] = useState<number>(0);

  // Panels
  const [showBookmarksPanel, setShowBookmarksPanel] = useState(false);
  const [showAudioPanel, setShowAudioPanel] = useState(false);

  // Text & TTS
  const [paragraphs, setParagraphs] = useState<TextParagraph[]>([]);
  const [activeParaIdx, setActiveParaIdx] = useState<number>(-1);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [speechRate, setSpeechRate] = useState<number>(1.0);

  // OCR
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrSourceActive, setOcrSourceActive] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const speechAbortRef = useRef<boolean>(false);

  const bookProgress = readerBook ? readingProgress[readerBook.id] : undefined;
  const bookmarks = useMemo(() => bookProgress?.bookmarks || [], [bookProgress]);
  const isBookmarked = bookmarks.includes(currentPage);

  // Stop speech cleanly
  const stopSpeech = useCallback(() => {
    speechAbortRef.current = true;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setIsPaused(false);
    setActiveParaIdx(-1);
  }, []);

  // Load PDF document via B2 / Drive streaming
  useEffect(() => {
    if (!readerBook) return;
    let cancelled = false;
    let loadingTask: PDFDocumentLoadingTask | null = null;
    let loadedDoc: PDFDocumentProxy | null = null;

    const load = async () => {
      setLoadingPdf(true);
      setLoadError(null);
      setPdfDoc(null);
      setParagraphs([]);
      setOcrSourceActive(false);
      stopSpeech();

      try {
        const source = await openPdfStream(readerBook, (fatalMsg) => {
          if (!cancelled) {
            setLoadError(fatalMsg);
            setLoadingPdf(false);
          }
        });
        if (cancelled) return;

        const docInit: Record<string, unknown> = {
          rangeChunkSize: 65536,
          disableAutoFetch: true,
          disableStream: Boolean(source.transport),
        };
        if (source.transport) docInit.range = source.transport;
        else if (source.data) docInit.data = source.data;
        else if (source.url) docInit.url = source.url;
        if (source.httpHeaders) docInit.httpHeaders = source.httpHeaders;

        loadingTask = pdfjsLib.getDocument(docInit as Parameters<typeof pdfjsLib.getDocument>[0]);

        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          void loadingTask.destroy();
          return;
        }

        const initialPage =
          bookProgress?.lastPage &&
          bookProgress.lastPage >= 1 &&
          bookProgress.lastPage <= loadedDoc.numPages
            ? bookProgress.lastPage
            : 1;

        setPdfDoc(loadedDoc);
        setTotalPages(loadedDoc.numPages);
        setCurrentPage(initialPage);
        setPageInput(String(initialPage));
        setLoadingPdf(false);
      } catch (err) {
        if (!cancelled) {
          setLoadError((err as Error)?.message || 'Failed to stream PDF');
          setLoadingPdf(false);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
      stopSpeech();
      if (loadedDoc) {
        void loadedDoc.cleanup();
      }
      if (loadingTask) {
        void loadingTask.destroy();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readerBook?.id, retryNonce]);

  // Sync page progress to RTDB
  useEffect(() => {
    if (!readerBook || !profile || totalPages <= 0) return;
    const timer = setTimeout(() => {
      void saveReadingProgress(profile.uid, readerBook.id, currentPage, totalPages).catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [readerBook, profile, currentPage, totalPages]);

  // Render current PDF page + extract paragraphs
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;

    const renderPage = async () => {
      setRenderingPage(true);
      setOcrSourceActive(false);
      stopSpeech();

      try {
        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;

        // Responsive fit-width baseline on first load
        const baseViewport = page.getViewport({ scale: 1 });
        const containerWidth = containerRef.current
          ? Math.max(300, containerRef.current.clientWidth - 32)
          : 760;
        const fitScale = Math.min(2.2, Math.max(0.6, containerWidth / baseViewport.width));
        const effectiveScale = scale === 1.25 && window.innerWidth < 768 ? fitScale : scale;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: effectiveScale * dpr });
        const cssViewport = page.getViewport({ scale: effectiveScale });

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(cssViewport.width)}px`;
        canvas.style.height = `${Math.floor(cssViewport.height)}px`;

        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
        }

        const task = page.render({ canvasContext: ctx, viewport, canvas });
        renderTaskRef.current = task;
        await task.promise;
        if (cancelled) return;

        // Extract text layer grouped into paragraphs with bounding boxes
        const textContent = await page.getTextContent();
        if (cancelled) return;

        const items = textContent.items.filter(
          (item): item is TextItem =>
            'str' in item && Boolean(item.str.trim())
        );

        const paras: TextParagraph[] = [];
        let currentLines: { text: string; minX: number; maxX: number; minY: number; maxY: number }[] = [];
        let lastY: number | null = null;
        let lineText = '';
        let lineMinX = Infinity;
        let lineMaxX = -Infinity;
        let lineY = 0;
        let lineH = 12;

        const flushLine = () => {
          if (lineText.trim()) {
            currentLines.push({
              text: lineText.trim(),
              minX: lineMinX,
              maxX: lineMaxX,
              minY: lineY,
              maxY: lineY + lineH,
            });
          }
          lineText = '';
          lineMinX = Infinity;
          lineMaxX = -Infinity;
        };

        const flushPara = () => {
          flushLine();
          if (currentLines.length === 0) return;
          const combined = currentLines.map((l) => l.text).join(' ').replace(/\s+/g, ' ').trim();
          if (!combined) {
            currentLines = [];
            return;
          }
          const minX = Math.min(...currentLines.map((l) => l.minX));
          const maxX = Math.max(...currentLines.map((l) => l.maxX));
          const minY = Math.min(...currentLines.map((l) => l.minY));
          const maxY = Math.max(...currentLines.map((l) => l.maxY));

          // Convert PDF bottom-left coordinates into percentage top-left
          const leftPct = Math.max(0, Math.min(98, (minX / baseViewport.width) * 100));
          const widthPct = Math.max(5, Math.min(100 - leftPct, ((maxX - minX) / baseViewport.width) * 100));
          const topPct = Math.max(0, Math.min(98, ((baseViewport.height - maxY) / baseViewport.height) * 100));
          const heightPct = Math.max(2, Math.min(100 - topPct, ((maxY - minY) / baseViewport.height) * 100));

          paras.push({
            id: paras.length,
            text: combined,
            lang: detectSpeechLang(combined),
            bbox: { left: leftPct, top: topPct, width: widthPct, height: heightPct },
          });
          currentLines = [];
        };

        for (const it of items) {
          const x = it.transform[4];
          const y = it.transform[5];
          const h = Math.abs(it.height || it.transform[3] || 12);
          const w = Math.abs(it.width || 10);

          if (lastY !== null && Math.abs(y - lastY) > h * 0.65) {
            const gap = Math.abs(y - lastY);
            flushLine();
            if (gap > h * 2.1 && currentLines.length > 0) {
              flushPara();
            }
          }

          lineText += (lineText ? ' ' : '') + it.str;
          lineMinX = Math.min(lineMinX, x);
          lineMaxX = Math.max(lineMaxX, x + w);
          lineY = y;
          lineH = Math.max(lineH, h);
          lastY = y;
        }
        flushPara();

        setParagraphs(paras);
      } catch (err) {
        if (!cancelled && (err as { name?: string })?.name !== 'RenderingCancelledException') {
          setLoadError((err as Error)?.message || 'Failed to render PDF page');
        }
      } finally {
        if (!cancelled) setRenderingPage(false);
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }
    };
  }, [pdfDoc, currentPage, scale, stopSpeech]);

  // Block download/print shortcuts inside reader
  useEffect(() => {
    if (!readerBook) return;
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 's' || e.key.toLowerCase() === 'p')) {
        e.preventDefault();
      } else if (e.key === 'ArrowRight') {
        setCurrentPage((p) => (totalPages > 0 ? Math.min(totalPages, p + 1) : p));
      } else if (e.key === 'ArrowLeft') {
        setCurrentPage((p) => Math.max(1, p - 1));
      } else if (e.key === 'Escape') {
        setReaderBook(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [readerBook, totalPages, setReaderBook]);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  if (!readerBook) return null;

  const toggleBookmark = async () => {
    if (!profile) return;
    const next = isBookmarked
      ? bookmarks.filter((p) => p !== currentPage)
      : [...bookmarks, currentPage];
    await saveBookBookmarks(profile.uid, readerBook.id, next).catch(() => {});
  };

  const speakFromIndex = (startIndex: number, rateOverride?: number) => {
    if (!('speechSynthesis' in window) || paragraphs.length === 0) return;
    window.speechSynthesis.cancel();
    speechAbortRef.current = false;

    const idx = Math.max(0, Math.min(paragraphs.length - 1, startIndex));
    const para = paragraphs[idx];
    if (!para) {
      setIsSpeaking(false);
      setActiveParaIdx(-1);
      return;
    }

    setActiveParaIdx(idx);
    setIsSpeaking(true);
    setIsPaused(false);

    const utter = new SpeechSynthesisUtterance(para.text);
    utter.lang = para.lang;
    utter.rate = rateOverride ?? speechRate;

    const voices = window.speechSynthesis.getVoices();
    const matchedVoice = voices.find((v) => v.lang.toLowerCase().startsWith(para.lang.slice(0, 2)));
    if (matchedVoice) utter.voice = matchedVoice;

    utter.onend = () => {
      if (speechAbortRef.current) return;
      if (idx + 1 < paragraphs.length) {
        speakFromIndex(idx + 1, rateOverride);
      } else {
        setIsSpeaking(false);
        setActiveParaIdx(-1);
      }
    };

    utter.onerror = () => {
      if (!speechAbortRef.current) {
        setIsSpeaking(false);
        setActiveParaIdx(-1);
      }
    };

    window.speechSynthesis.speak(utter);
  };

  const handlePlayPause = () => {
    if (!('speechSynthesis' in window)) return;
    if (isSpeaking && !isPaused) {
      window.speechSynthesis.pause();
      setIsPaused(true);
    } else if (isSpeaking && isPaused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    } else {
      speakFromIndex(activeParaIdx >= 0 ? activeParaIdx : 0);
    }
  };

  const handleSpeedChange = (nextSpeed: number) => {
    setSpeechRate(nextSpeed);
    if (isSpeaking && activeParaIdx >= 0) {
      speakFromIndex(activeParaIdx, nextSpeed);
    }
  };

  const handleRunOCR = async () => {
    if (!pdfDoc || ocrLoading) return;
    stopSpeech();
    setOcrLoading(true);
    setOcrProgress(0);
    setShowAudioPanel(true);

    try {
      const page = await pdfDoc.getPage(currentPage);
      const viewport = page.getViewport({ scale: 2.0 });
      const offscreen = document.createElement('canvas');
      offscreen.width = Math.floor(viewport.width);
      offscreen.height = Math.floor(viewport.height);
      const ctx = offscreen.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable');
      await page.render({ canvasContext: ctx, viewport, canvas: offscreen }).promise;

      const result = await Tesseract.recognize(offscreen, 'ben+eng', {
        logger: (m) => {
          if (m.status === 'recognizing text' && typeof m.progress === 'number') {
            setOcrProgress(Math.round(m.progress * 100));
          }
        },
      });

      const rawText = result.data.text || '';
      const blocks = rawText
        .split(/\n{2,}/)
        .map((s) => s.replace(/\s+/g, ' ').trim())
        .filter(Boolean);

      const ocrParas: TextParagraph[] = blocks.map((txt, i) => ({
        id: i,
        text: txt,
        lang: detectSpeechLang(txt),
      }));

      setParagraphs(ocrParas);
      setOcrSourceActive(true);
    } catch {
      // Non-fatal OCR failure
    } finally {
      setOcrLoading(false);
    }
  };

  const handlePageJump = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(pageInput, 10);
    if (!Number.isNaN(num) && totalPages > 0) {
      setCurrentPage(Math.max(1, Math.min(totalPages, num)));
    }
  };

  const activeBbox = activeParaIdx >= 0 ? paragraphs[activeParaIdx]?.bbox : undefined;
  const watermarkEmail = profile?.email || 'BOIGHOR STUDENT';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#091124] text-slate-100 flex flex-col select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Top Reader Toolbar (No Download or Print buttons) */}
      <header className="h-14 bg-[#0A192F] border-b border-slate-800 px-3 sm:px-5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              setReaderBook(null);
            }}
            aria-label={t.closeReader}
            className="p-2 rounded-xl hover:bg-white/10 text-white min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-bold text-white truncate">
              {readerBook.title}
            </h2>
            <p className="text-[11px] text-slate-400 truncate hidden sm:block">
              {t.streamingFast}
            </p>
          </div>
        </div>

        {/* Center Page Controls */}
        {totalPages > 0 && (
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="p-2 rounded-lg hover:bg-white/10 disabled:opacity-40 min-h-[38px] min-w-[38px] flex items-center justify-center"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <form onSubmit={handlePageJump} className="flex items-center gap-1 text-xs tabular-nums">
              <input
                type="number"
                min={1}
                max={totalPages}
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={handlePageJump}
                aria-label="Page number"
                className="w-12 text-center py-1 rounded-lg bg-[#121E3A] border border-slate-700 text-white text-xs font-mono"
              />
              <span className="text-slate-400">/ {totalPages}</span>
            </form>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="p-2 rounded-lg hover:bg-white/10 disabled:opacity-40 min-h-[38px] min-w-[38px] flex items-center justify-center"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Right Reader Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.7, Number((s - 0.15).toFixed(2))))}
            aria-label="Zoom out"
            className="hidden sm:flex p-2 rounded-lg hover:bg-white/10 min-h-[38px] min-w-[38px] items-center justify-center"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.4, Number((s + 0.15).toFixed(2))))}
            aria-label="Zoom in"
            className="hidden sm:flex p-2 rounded-lg hover:bg-white/10 min-h-[38px] min-w-[38px] items-center justify-center"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setNightFilter((n) => !n)}
            title={t.nightReading}
            className={`p-2 rounded-lg min-h-[38px] min-w-[38px] flex items-center justify-center ${
              nightFilter ? 'bg-[#059669] text-white' : 'hover:bg-white/10'
            }`}
          >
            <Moon className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => void toggleBookmark()}
            onContextMenu={(e) => {
              e.preventDefault();
              setShowBookmarksPanel((v) => !v);
            }}
            title={isBookmarked ? t.bookmarkRemove : t.bookmarkAdd}
            className={`p-2 rounded-lg min-h-[38px] min-w-[38px] flex items-center justify-center ${
              isBookmarked ? 'text-[#F59E0B] bg-white/10' : 'hover:bg-white/10'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-[#F59E0B]' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setShowBookmarksPanel((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-xs font-medium tabular-nums hidden sm:inline-flex items-center gap-1 min-h-[38px]"
          >
            <span>{bookmarks.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAudioPanel((v) => !v)}
            title={t.audioReader}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium min-h-[38px] ${
              showAudioPanel || isSpeaking ? 'bg-[#059669] text-white' : 'hover:bg-white/10'
            }`}
          >
            <Headphones className="w-4 h-4" />
            <span className="hidden md:inline">{t.audioReader}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleRunOCR()}
            disabled={ocrLoading || !pdfDoc}
            title={t.ocrScan}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F59E0B]/20 text-[#F59E0B] hover:bg-[#F59E0B]/30 disabled:opacity-50 text-xs font-semibold min-h-[38px]"
          >
            <ScanText className="w-4 h-4" />
            <span className="hidden md:inline">{t.ocrScan}</span>
          </button>
        </div>
      </header>

      {/* Main Reader Body */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* PDF Canvas Viewport */}
        <div
          ref={containerRef}
          className="flex-1 overflow-auto flex justify-center items-start p-4 sm:p-6 relative bg-[#091124]"
        >
          {loadingPdf ? (
            <div className="my-auto flex flex-col items-center gap-3 text-slate-300">
              <Loader2 className="w-8 h-8 animate-spin text-[#059669]" />
              <p className="text-sm font-medium">{t.loadingPdf}</p>
            </div>
          ) : loadError ? (
            <div className="my-auto max-w-md rounded-2xl bg-[#121E3A] border border-slate-700 p-6 text-center space-y-4">
              <p className="text-sm text-red-400 break-words">{loadError}</p>
              <div className="flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setRetryNonce((n) => n + 1)}
                  className="px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold"
                >
                  {language === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}
                </button>
                <button
                  type="button"
                  onClick={() => setReaderBook(null)}
                  className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold"
                >
                  {t.closeReader}
                </button>
              </div>
            </div>
          ) : (
            <div className="relative inline-block shadow-2xl rounded-lg overflow-hidden bg-white">
              <canvas
                ref={canvasRef}
                className={nightFilter ? 'invert-[0.92] hue-rotate-180' : ''}
              />

              {/* Active TTS Paragraph Highlight Overlay */}
              {activeBbox && (
                <div
                  className="absolute pointer-events-none rounded bg-[#059669]/20 border-2 border-[#059669] transition-all duration-200"
                  style={{
                    left: `${activeBbox.left}%`,
                    top: `${activeBbox.top}%`,
                    width: `${activeBbox.width}%`,
                    height: `${activeBbox.height}%`,
                  }}
                />
              )}

              {/* Student Email Anti-Piracy Watermark Overlay */}
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none select-none overflow-hidden grid grid-cols-2 gap-12 p-8 opacity-[0.12]"
              >
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="-rotate-24 flex items-center justify-center text-xs sm:text-sm font-mono font-semibold text-slate-800 whitespace-nowrap"
                  >
                    {watermarkEmail}
                  </div>
                ))}
              </div>

              {renderingPage && (
                <div className="absolute top-3 right-3 rounded-lg bg-[#0A192F]/80 text-white px-2.5 py-1 text-xs flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bookmarks Drawer */}
        {showBookmarksPanel && (
          <aside className="w-full lg:w-72 bg-[#121E3A] border-t lg:border-t-0 lg:border-l border-slate-800 p-4 overflow-y-auto shrink-0 max-h-64 lg:max-h-full">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-white">{t.bookmarksList}</h3>
              <button
                type="button"
                onClick={() => setShowBookmarksPanel(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {bookmarks.length === 0 ? (
              <p className="text-xs text-slate-400">{t.noBookmarks}</p>
            ) : (
              <div className="space-y-2">
                {bookmarks.map((pg) => (
                  <button
                    key={pg}
                    type="button"
                    onClick={() => setCurrentPage(pg)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                      pg === currentPage
                        ? 'bg-[#059669] text-white'
                        : 'bg-[#091124] text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <span className="tabular-nums">
                      {t.pageOf} {pg}
                    </span>
                    <Bookmark className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]" />
                  </button>
                ))}
              </div>
            )}
          </aside>
        )}

        {/* Audio Speech (TTS) & OCR Text Panel */}
        {showAudioPanel && (
          <aside className="w-full lg:w-96 bg-[#121E3A] border-t lg:border-t-0 lg:border-l border-slate-800 flex flex-col shrink-0 max-h-[45vh] lg:max-h-full">
            <div className="p-4 border-b border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Headphones className="w-4 h-4 text-[#059669]" />
                  <span>{ocrSourceActive ? `${t.audioReader} (OCR)` : t.audioReader}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAudioPanel(false)}
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Playback Controls */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={paragraphs.length === 0 || activeParaIdx <= 0}
                    onClick={() => speakFromIndex(Math.max(0, activeParaIdx - 1))}
                    className="p-2 rounded-lg bg-[#091124] hover:bg-slate-800 disabled:opacity-40"
                    aria-label={t.prevPara}
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={paragraphs.length === 0}
                    onClick={handlePlayPause}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-40 text-white text-xs font-semibold"
                  >
                    {isSpeaking && !isPaused ? (
                      <>
                        <Pause className="w-4 h-4" />
                        <span>{t.pause}</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        <span>{t.play}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={!isSpeaking}
                    onClick={stopSpeech}
                    className="p-2 rounded-lg bg-[#091124] hover:bg-slate-800 disabled:opacity-40"
                    aria-label={t.stop}
                  >
                    <Square className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={paragraphs.length === 0 || activeParaIdx >= paragraphs.length - 1}
                    onClick={() => speakFromIndex(activeParaIdx + 1)}
                    className="p-2 rounded-lg bg-[#091124] hover:bg-slate-800 disabled:opacity-40"
                    aria-label={t.nextPara}
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>

                {/* Speed 0.75x - 2.0x */}
                <select
                  aria-label={t.speedLabel}
                  value={speechRate}
                  onChange={(e) => handleSpeedChange(Number(e.target.value))}
                  className="px-2 py-1.5 rounded-lg bg-[#091124] border border-slate-700 text-xs font-mono tabular-nums text-white"
                >
                  {SPEED_OPTIONS.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}x
                    </option>
                  ))}
                </select>
              </div>

              {ocrLoading && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-[#F59E0B]">
                    <span>{t.scanningPage}</span>
                    <span className="font-mono tabular-nums">{ocrProgress}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-[#F59E0B] transition-all"
                      style={{ width: `${ocrProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {paragraphs.length === 0 && !ocrLoading ? (
                <div className="rounded-xl bg-[#091124] border border-slate-800 p-4 text-xs text-slate-300 space-y-3">
                  <p>{t.noTextLayer}</p>
                  <button
                    type="button"
                    onClick={() => void handleRunOCR()}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#F59E0B] text-[#0A192F] font-semibold text-xs"
                  >
                    <ScanText className="w-4 h-4" />
                    <span>{t.ocrScan} ({language === 'bn' ? 'বাংলা + ইংরেজি' : 'ben + eng'})</span>
                  </button>
                </div>
              ) : (
                paragraphs.map((p, idx) => {
                  const active = idx === activeParaIdx;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => speakFromIndex(idx)}
                      className={`w-full text-left p-3 rounded-xl text-xs sm:text-sm leading-relaxed transition-colors border ${
                        active
                          ? 'bg-[#059669]/20 border-[#059669] text-white'
                          : 'bg-[#091124] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {p.text}
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
