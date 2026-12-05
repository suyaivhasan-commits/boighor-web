import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  ImagePlus,
  X,
} from 'lucide-react';
import { isClassStreamEnabled } from '../constants/defaults';
import { useApp } from '../context/AppContext';
import { submitPaymentRequest } from '../services/firebaseDataService';
import type { StreamType } from '../types';
import { getDhakaYear } from '../utils/dateTime';

export const SubscriptionModal: React.FC = () => {
  const {
    subModalClass,
    setSubModalClass,
    profile,
    paymentMethods,
    paymentRequests,
    selectedStream,
    t,
    language,
  } = useApp();

  const [stream, setStream] = useState<StreamType>('all');
  const [selectedMethodId, setSelectedMethodId] = useState<string>('');
  const [senderNumber, setSenderNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [amount, setAmount] = useState<string>('');
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!subModalClass) return;
    setStream(
      isClassStreamEnabled(subModalClass.id, subModalClass.hasStreams ?? subModalClass.hasStream)
        ? selectedStream === 'all'
          ? 'science'
          : selectedStream
        : 'all'
    );
    setSelectedMethodId(paymentMethods[0]?.id || '');
    setAmount(String(subModalClass.subscriptionFee || 299));
    setSenderNumber(profile?.phone || '');
    setTransactionId('');
    setScreenshotPreview(null);
    setError(null);
    setSubmitted(false);
  }, [subModalClass, paymentMethods, profile?.phone, selectedStream]);

  if (!subModalClass || !profile) return null;

  const streamEnabled = isClassStreamEnabled(
    subModalClass.id,
    subModalClass.hasStreams ?? subModalClass.hasStream
  );
  const selectedMethod = paymentMethods.find((m) => m.id === selectedMethodId) || paymentMethods[0];
  const hasPendingForClass = paymentRequests.some(
    (r) => r.classId === subModalClass.id && r.status === 'PENDING'
  );

  const dhakaYear = getDhakaYear();

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleScreenshotChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setScreenshotPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMethod) return;
    setError(null);

    if (!senderNumber.trim() || senderNumber.trim().length < 8) {
      setError(language === 'bn' ? 'সঠিক প্রেরক মোবাইল নম্বর দিন।' : 'Enter a valid sender phone number.');
      return;
    }
    if (!transactionId.trim() || transactionId.trim().length < 4) {
      setError(language === 'bn' ? 'সঠিক ট্রানজেকশন আইডি (TrxID) লিখুন।' : 'Enter a valid Transaction ID.');
      return;
    }

    setSubmitting(true);
    try {
      await submitPaymentRequest({
        profile,
        classItem: subModalClass,
        stream: streamEnabled ? stream : 'all',
        method: selectedMethod,
        senderNumber,
        transactionId,
        amount: Number(amount) || subModalClass.subscriptionFee || 299,
      });
      setSubmitted(true);
    } catch (err) {
      setError((err as Error)?.message || 'Failed to submit payment request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/60 backdrop-blur-sm p-0 lg:p-6">
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-t-3xl lg:rounded-3xl bg-[#F8FAFC] dark:bg-[#091124] border border-[#CBD5E1] dark:border-[#2D3F6E] shadow-2xl">
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 bg-[#0A192F] text-white px-5 lg:px-7 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 text-[#F59E0B] flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base lg:text-lg font-bold text-white">
                {t.subModalTitle}
              </h2>
              <p className="text-xs text-[#A7F3D0]">
                {language === 'en' && subModalClass.nameEn ? subModalClass.nameEn : subModalClass.name}
                {' · '}
                {language === 'bn' ? `৩১ ডিসেম্বর ${dhakaYear} পর্যন্ত` : `Until Dec 31, ${dhakaYear}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSubModalClass(null)}
            aria-label={t.closeReader}
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 lg:p-7">
          {submitted ? (
            <div className="max-w-lg mx-auto rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-emerald-200 dark:border-emerald-900 p-6 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-[#059669] mx-auto" />
              <h3 className="text-lg font-bold text-[#0B1220] dark:text-[#F8FAFC]">
                {language === 'bn' ? 'আবেদন জমা হয়েছে' : 'Request Submitted'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.paymentPendingSuccess}
              </p>
              <button
                type="button"
                onClick={() => setSubModalClass(null)}
                className="mt-2 px-6 py-2.5 rounded-xl bg-[#059669] text-white text-sm font-semibold min-h-[44px]"
              >
                {t.closeReader}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column (lg:col-span-5): Package Summary + Live Payment Methods */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#059669] dark:text-[#A7F3D0]">
                      {language === 'en' && subModalClass.nameEn ? subModalClass.nameEn : subModalClass.name}
                    </span>
                    <span className="text-lg font-bold font-mono tabular-nums text-[#0B1220] dark:text-white">
                      ৳{amount || subModalClass.subscriptionFee || 299}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {t.subModalSubtitle}
                  </p>
                </div>

                {hasPendingForClass && (
                  <div className="rounded-xl bg-[#FEF3C7] dark:bg-[#332409] border border-[#FDE68A] dark:border-[#78350F] px-4 py-3 text-xs text-[#78350F] dark:text-[#FDE68A] flex items-start gap-2.5">
                    <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{t.pendingNotice}</span>
                  </div>
                )}

                <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-4 space-y-3">
                  <div className="text-xs font-bold text-[#0B1220] dark:text-[#F8FAFC]">
                    {t.selectPaymentMethod}
                  </div>
                  {paymentMethods.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t.noPaymentMethods}</p>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2">
                        {paymentMethods.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setSelectedMethodId(m.id)}
                            className={`p-3 rounded-xl border text-left transition-colors min-h-[44px] ${
                              selectedMethod?.id === m.id
                                ? 'border-[#059669] bg-[#059669]/10'
                                : 'border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124]'
                            }`}
                          >
                            <div className="text-xs font-bold text-[#0B1220] dark:text-[#F8FAFC] truncate">
                              {m.name}
                            </div>
                            {m.type && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {m.type}
                              </div>
                            )}
                          </button>
                        ))}
                      </div>

                      {selectedMethod && (
                        <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#091124] border border-[#CBD5E1] dark:border-[#2D3F6E] p-3.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {selectedMethod.name} ({selectedMethod.type || 'Personal'})
                            </div>
                            <div className="text-base font-bold font-mono tabular-nums text-[#0B1220] dark:text-white mt-0.5">
                              {selectedMethod.accountNumber}
                            </div>
                            {(selectedMethod.instructions || selectedMethod.instructionsEn) && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                                {language === 'en' && selectedMethod.instructionsEn
                                  ? selectedMethod.instructionsEn
                                  : selectedMethod.instructions}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopy(selectedMethod.accountNumber, selectedMethod.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] text-xs font-medium text-[#0B1220] dark:text-white shrink-0 min-h-[38px]"
                          >
                            {copiedId === selectedMethod.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#059669]" />
                                <span className="text-[#059669]">{t.copied}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>{t.copyNumber}</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Right Column (lg:col-span-7): Transaction Form & Screenshot */}
              <form
                onSubmit={handleSubmit}
                className="lg:col-span-7 rounded-2xl bg-[#FFFFFF] dark:bg-[#121E3A] border border-[#CBD5E1] dark:border-[#2D3F6E] p-5 space-y-4"
              >
                {streamEnabled && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.streamLabel}
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['science', 'humanities', 'business'] as StreamType[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStream(st)}
                          className={`py-2 px-3 rounded-xl text-xs font-medium border transition-colors min-h-[40px] ${
                            stream === st
                              ? 'border-[#059669] bg-[#059669]/10 text-[#059669] dark:text-emerald-400 font-bold'
                              : 'border-[#CBD5E1] dark:border-[#2D3F6E] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {st === 'science'
                            ? t.streamScience
                            : st === 'humanities'
                            ? t.streamHumanities
                            : t.streamBusiness}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.senderNumber}
                    </label>
                    <input
                      type="tel"
                      required
                      value={senderNumber}
                      onChange={(e) => setSenderNumber(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#059669] min-h-[44px]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.amountLabel}
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#059669] min-h-[44px]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    {t.transactionId}
                  </label>
                  <input
                    type="text"
                    required
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="e.g. BGD9K2M1X0"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#059669] min-h-[44px]"
                  />
                </div>

                {/* Screenshot Upload / Preview */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    {t.screenshotOptional}
                  </label>
                  <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#2D3F6E] bg-[#F8FAFC] dark:bg-[#091124] p-3 text-xs text-slate-600 dark:text-slate-300 cursor-pointer hover:border-[#059669]">
                    <ImagePlus className="w-4 h-4 text-[#059669]" />
                    <span>
                      {screenshotPreview
                        ? language === 'bn'
                          ? 'স্ক্রিনশট পরিবর্তন করুন'
                          : 'Change Screenshot'
                        : language === 'bn'
                        ? 'পেমেন্ট স্ক্রিনশট নির্বাচন করুন'
                        : 'Select Screenshot Image'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleScreenshotChange}
                      className="hidden"
                    />
                  </label>
                  {screenshotPreview && (
                    <div className="mt-2 relative inline-block">
                      <img
                        src={screenshotPreview}
                        alt="Payment screenshot preview"
                        className="h-24 rounded-xl border border-[#CBD5E1] dark:border-[#2D3F6E] object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setScreenshotPreview(null)}
                        className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {error && (
                  <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || paymentMethods.length === 0}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white font-semibold text-sm py-3 px-4 transition-colors min-h-[48px]"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>{submitting ? t.loading : t.submitPaymentBtn}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
