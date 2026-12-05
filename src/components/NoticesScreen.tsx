import React, { useMemo, useState } from 'react';
import { Bell, Pin, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDhakaDateTime } from '../utils/dateTime';

export const NoticesScreen: React.FC = () => {
  const { notices, classes, selectedClassId, refreshCatalog, catalogLoading, t, language } = useApp();
  const [filterClass, setFilterClass] = useState<'all' | 'mine'>('all');

  const filteredNotices = useMemo(() => {
    if (filterClass === 'all') return notices;
    return notices.filter(
      (n) => !n.targetClassId || n.targetClassId === 'all' || n.targetClassId === selectedClassId
    );
  }, [notices, filterClass, selectedClassId]);

  const getClassName = (classId?: string) => {
    if (!classId || classId === 'all') return t.allClasses;
    const found = classes.find((c) => c.id === classId);
    if (!found) return classId;
    return language === 'en' && found.nameEn ? found.nameEn : found.name;
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Mobile Header */}
      <header className="lg:hidden bg-[#0A192F] rounded-b-[24px] px-5 pt-5 pb-5 text-white flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-white truncate">{t.noticesTitle}</h1>
          <p className="text-[11px] text-[#E2E8F0] truncate mt-0.5">{t.noticesSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => void refreshCatalog()}
          disabled={catalogLoading}
          aria-label="Refresh notices"
          className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${catalogLoading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      <div className="px-5 lg:px-8 lg:pt-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="hidden lg:block">
            <h1 className="text-2xl font-bold text-[#0B1220] dark:text-[#F8FAFC]">
              {t.noticesTitle}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              {t.noticesSubtitle}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E]">
              <button
                type="button"
                onClick={() => setFilterClass('all')}
                className={`px-4 py-1.5 rounded-lg text-xs font-medium min-h-[36px] ${
                  filterClass === 'all'
                    ? 'bg-[#E0EDFB] dark:bg-[#1E3A5F] text-[#0B1220] dark:text-[#F8FAFC] font-bold'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.allClasses}
              </button>
              <button
                type="button"
                onClick={() => setFilterClass('mine')}
                className={`px-4 py-1.5 rounded-lg text-xs font-medium min-h-[36px] ${
                  filterClass === 'mine'
                    ? 'bg-[#E0EDFB] dark:bg-[#1E3A5F] text-[#0B1220] dark:text-[#F8FAFC] font-bold'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.currentClass}
              </button>
            </div>

            <button
              type="button"
              onClick={() => void refreshCatalog()}
              disabled={catalogLoading}
              aria-label="Refresh notices"
              className="hidden lg:flex p-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#FFFFFF] dark:bg-[#121E3A] text-slate-600 dark:text-slate-300 min-h-[42px] min-w-[42px] items-center justify-center"
            >
              <RefreshCw className={`w-4 h-4 ${catalogLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {filteredNotices.length === 0 ? (
          <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-12 text-center">
            <Bell className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.noNotices}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredNotices.map((notice) => (
              <article
                key={notice.id}
                className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                    <div className="flex items-center gap-1.5">
                      {notice.isPinned && (
                        <span className="inline-flex items-center gap-1 text-[#F59E0B] font-semibold">
                          <Pin className="w-3.5 h-3.5" />
                          <span>{t.pinned}</span>
                          <span aria-hidden="true">·</span>
                        </span>
                      )}
                      <span className="font-semibold text-[#059669] dark:text-emerald-400">
                        {getClassName(notice.targetClassId)}
                      </span>
                    </div>
                    <time className="tabular-nums">
                      {formatDhakaDateTime(notice.createdAt, language)}
                    </time>
                  </div>

                  <h2 className="text-base font-bold text-[#0B1220] dark:text-[#F8FAFC] leading-snug">
                    {language === 'en' && notice.titleEn ? notice.titleEn : notice.title}
                  </h2>

                  <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {language === 'en' && notice.bodyEn ? notice.bodyEn : notice.body}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
