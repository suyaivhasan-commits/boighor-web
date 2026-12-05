import React from 'react';
import {
  ArrowRight,
  Atom,
  BookOpenCheck,
  Briefcase,
  CheckCircle2,
  Landmark,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { updateSelectedClassInProfile } from '../services/firebaseDataService';
import { hasActiveClassSubscription } from '../services/subscriptionService';
import type { StreamType } from '../types';
import { getDhakaYear } from '../utils/dateTime';

export const StreamSelectionModal: React.FC = () => {
  const {
    streamModalClass,
    setStreamModalClass,
    profile,
    paymentRequests,
    externalSubs,
    setSelectedClassId,
    setSelectedStream,
    setSelectedCategory,
    setActiveTab,
    setSubModalClass,
    t,
    language,
  } = useApp();

  if (!streamModalClass) return null;

  const dhakaYear = getDhakaYear();
  const fee = streamModalClass.subscriptionFee || 399;
  const classTitle =
    language === 'en' && streamModalClass.nameEn
      ? streamModalClass.nameEn
      : streamModalClass.name;

  const streamCards: {
    id: StreamType;
    titleBn: string;
    titleEn: string;
    popular?: boolean;
    icon: React.FC<{ className?: string }>;
    accentBg: string;
    accentIcon: string;
    subjectsBn: string[];
    subjectsEn: string[];
  }[] = [
    {
      id: 'science',
      titleBn: 'বিজ্ঞান বিভাগ',
      titleEn: 'Science Stream',
      popular: true,
      icon: Atom,
      accentBg: 'bg-[#E0EDFB] dark:bg-[#1E3A5F]',
      accentIcon: 'text-[#0A192F] dark:text-[#E0EDFB]',
      subjectsBn: ['পদার্থবিজ্ঞান', 'রসায়ন', 'জীববিজ্ঞান', 'উচ্চতর গণিত'],
      subjectsEn: ['Physics', 'Chemistry', 'Biology', 'Higher Math'],
    },
    {
      id: 'humanities',
      titleBn: 'মানবিক বিভাগ',
      titleEn: 'Humanities Stream',
      icon: Landmark,
      accentBg: 'bg-[#D1FAE5] dark:bg-[#0D332B]',
      accentIcon: 'text-[#059669] dark:text-[#A7F3D0]',
      subjectsBn: ['ইতিহাস ও বিশ্বসভ্যতা', 'ভূগোল ও পরিবেশ', 'পৌরনীতি', 'অর্থনীতি'],
      subjectsEn: ['History', 'Geography', 'Civics', 'Economics'],
    },
    {
      id: 'business',
      titleBn: 'ব্যবসায় শিক্ষা বিভাগ',
      titleEn: 'Business Studies',
      icon: Briefcase,
      accentBg: 'bg-[#FEF3C7] dark:bg-[#332409]',
      accentIcon: 'text-[#B45309] dark:text-[#FDE68A]',
      subjectsBn: ['হিসাববিজ্ঞান', 'ফিন্যান্স ও ব্যাংকিং', 'ব্যবসায় উদ্যোগ'],
      subjectsEn: ['Accounting', 'Finance & Banking', 'Business Ent.'],
    },
  ];

  const handleSelectStream = (streamKey: StreamType) => {
    const cls = streamModalClass;
    setStreamModalClass(null);

    const subscribed = hasActiveClassSubscription(
      profile,
      cls.id,
      streamKey,
      paymentRequests,
      externalSubs
    );

    setSelectedClassId(cls.id);
    setSelectedStream(streamKey);

    if (subscribed) {
      setSelectedCategory('all');
      if (profile) {
        void updateSelectedClassInProfile(profile.uid, cls, streamKey).catch(() => {});
      }
      setActiveTab('library');
    } else {
      setSubModalClass(cls);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-3xl bg-[#F8FAFC] dark:bg-[#091124] border border-[#CBD5E1] dark:border-[#2D3F6E] shadow-2xl overflow-hidden my-auto">
        {/* Full-Width Navy Info Banner */}
        <div className="bg-[#0A192F] text-white px-5 sm:px-8 py-5 sm:py-6 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#A7F3D0] mb-1">
              <BookOpenCheck className="w-4 h-4" />
              <span>{classTitle}</span>
            </div>
            <h2 className="text-lg sm:text-2xl font-bold text-white">
              {t.chooseStreamTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#E2E8F0] mt-1">
              {t.chooseStreamSubtitle} ·{' '}
              {language === 'bn'
                ? `মেয়াদ ৩১ ডিসেম্বর ${dhakaYear} পর্যন্ত`
                : `Valid until Dec 31, ${dhakaYear}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setStreamModalClass(null)}
            aria-label={t.closeReader}
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3 StreamCard Grid side-by-side on Desktop (lg:grid-cols-3) */}
        <div className="p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-3 gap-5">
          {streamCards.map((card) => {
            const Icon = card.icon;
            const subscribed = hasActiveClassSubscription(
              profile,
              streamModalClass.id,
              card.id,
              paymentRequests,
              externalSubs
            );
            const subjectsList = language === 'en' ? card.subjectsEn : card.subjectsBn;

            return (
              <div
                key={card.id}
                className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-5 flex flex-col justify-between hover:border-[#059669] hover:shadow-md transition-all"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-4">
                    <div className={`w-12 h-12 rounded-2xl ${card.accentBg} flex items-center justify-center shrink-0`}>
                      <Icon className={`w-6 h-6 ${card.accentIcon}`} />
                    </div>

                    <div className="flex items-center gap-1.5">
                      {card.popular && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F59E0B] text-[#060E1A] text-[11px] font-bold">
                          {t.popularBadge}
                        </span>
                      )}
                      {subscribed && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D1FAE5] dark:bg-[#0D332B] text-[#059669] dark:text-[#A7F3D0] text-[11px] font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          {t.activeBadge}
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="text-base font-bold text-[#0B1220] dark:text-[#F8FAFC]">
                    {language === 'en' ? card.titleEn : card.titleBn}
                  </h3>

                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="text-2xl font-bold font-mono tabular-nums text-[#0A192F] dark:text-white">
                      ৳{fee}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      / {language === 'bn' ? `৩১ ডিসেম্বর ${dhakaYear}` : `Dec 31, ${dhakaYear}`}
                    </span>
                  </div>

                  <div className="mt-4 pt-4 border-t border-[#E2E8F0] dark:border-[#2D3F6E]">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                      {t.keySubjectsLabel}
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                      {subjectsList.map((subj) => (
                        <li key={subj} className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#059669] shrink-0" />
                          <span>{subj}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleSelectStream(card.id)}
                  className={`mt-6 w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs font-bold transition-colors min-h-[44px] ${
                    subscribed
                      ? 'bg-[#0A192F] dark:bg-[#059669] text-white'
                      : 'bg-[#059669] hover:bg-[#047857] text-white'
                  }`}
                >
                  <span>
                    {subscribed
                      ? t.goToLibrary
                      : language === 'bn'
                      ? 'এই বিভাগ নির্বাচন করুন'
                      : 'Select This Stream'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
