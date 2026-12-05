import React, { useEffect, useState } from 'react';
import {
  BookMarked,
  Bookmark,
  Check,
  ChevronLeft,
  Gavel,
  Loader2,
  Scale,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { apiUrl, buildApiHeaders } from '../lib/dotnetClient';
import { speakEnglishTerm } from '../lib/exportUtils';
import {
  AiAnalysisResult,
  BRANCH_META,
  LegalTerm,
} from '../types/legal';

interface TermDetailContentProps {
  term: LegalTerm;
  allTerms: LegalTerm[];
  onSelectRelated: (term: LegalTerm) => void;
  onClose?: () => void;
  onToast: (msg: string) => void;
}

export const TermDetailContent: React.FC<TermDetailContentProps> = ({
  term,
  allTerms,
  onSelectRelated,
  onClose,
  onToast,
}) => {
  const {
    user,
    profile,
    savedTerms,
    signInWithGoogle,
    consumeAiCredit,
    saveTermBookmark,
    updateTermNoteAndMastery,
    removeTermBookmark,
    saveAiAnalysis,
  } = useFirebase();

  const savedRecord = savedTerms.find((item) => item.termId === term.id);
  const isBookmarked = Boolean(savedRecord);

  const [note, setNote] = useState(savedRecord?.note ?? '');
  const [mastery, setMastery] = useState<'learning' | 'mastered'>(
    savedRecord?.mastery ?? 'learning'
  );
  const [savingBookmark, setSavingBookmark] = useState(false);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiAnalysisResult | null>(null);
  const [savingAnalysis, setSavingAnalysis] = useState(false);
  const [analysisSaved, setAnalysisSaved] = useState(false);

  useEffect(() => {
    setNote(savedRecord?.note ?? '');
    setMastery(savedRecord?.mastery ?? 'learning');
  }, [term.id, savedRecord?.note, savedRecord?.mastery]);

  useEffect(() => {
    setAiResult(null);
    setAiError(null);
    setAnalysisSaved(false);
  }, [term.id]);

  const relatedTerms = term.relatedIds
    .map((id) => allTerms.find((t) => t.id === id))
    .filter((t): t is LegalTerm => Boolean(t));

  const handlePronounce = () => {
    const ok = speakEnglishTerm(term.titleEn);
    if (!ok) {
      onToast('پخش تلفظ صوتی در این مرورگر پشتیبانی نمی‌شود.');
    }
  };

  const handleToggleBookmark = async () => {
    if (!user) {
      const ok = await signInWithGoogle();
      if (!ok) return;
    }
    setSavingBookmark(true);
    try {
      if (isBookmarked) {
        await removeTermBookmark(term.id);
        onToast('اصطلاح از نشانک‌ها حذف شد.');
      } else {
        await saveTermBookmark(
          { ...term, source: 'glossary' },
          note,
          mastery
        );
        onToast('اصطلاح در حساب ابری شما ذخیره شد.');
      }
    } finally {
      setSavingBookmark(false);
    }
  };

  const handleSaveNoteAndMastery = async (nextMastery: 'learning' | 'mastered' = mastery) => {
    if (!user) {
      const ok = await signInWithGoogle();
      if (!ok) return;
    }
    setSavingBookmark(true);
    try {
      if (isBookmarked) {
        await updateTermNoteAndMastery(term.id, note, nextMastery);
      } else {
        await saveTermBookmark(
          { ...term, source: 'glossary' },
          note,
          nextMastery
        );
      }
      setMastery(nextMastery);
      onToast('یادداشت و وضعیت تسلط همگام‌سازی شد.');
    } finally {
      setSavingBookmark(false);
    }
  };

  const handleAskAi = async () => {
    if (!user) {
      const ok = await signInWithGoogle();
      if (!ok) {
        setAiError('برای استفاده از تحلیل هوشمند، لطفاً ابتدا از تب «حساب کاربری» وارد شوید.');
        return;
      }
    }
    if ((profile?.creditsRemaining ?? 0) <= 0) {
      setAiError('اعتبار تحلیل هوشمند شما به پایان رسیده است. از تب حساب کاربری می‌توانید بسته اعتباری یا اشتراک پرو تهیه کنید.');
      return;
    }

    setAiLoading(true);
    setAiError(null);
    setAnalysisSaved(false);
    try {
      const res = await fetch(apiUrl('/api/ai/analyze'), {
        method: 'POST',
        headers: buildApiHeaders({}, await user?.getIdToken()),
        body: JSON.stringify({
          term: term.titleFa,
          branchLabel: BRANCH_META[term.branch].labelFa,
          mode: 'term',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'خطا در دریافت تحلیل هوشمند.');
        return;
      }
      const creditCheck = await consumeAiCredit('analyze', term.titleFa, 1);
      if (!creditCheck.ok) {
        setAiError(creditCheck.error || 'اعتبار کافی نیست.');
        return;
      }
      setAiResult(data as AiAnalysisResult);
    } catch {
      setAiError('اتصال به سرور برقرار نشد. لطفاً وضعیت اینترنت را بررسی کنید.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveAiResult = async () => {
    if (!aiResult) return;
    if (!user) {
      const ok = await signInWithGoogle();
      if (!ok) return;
    }
    setSavingAnalysis(true);
    try {
      await saveAiAnalysis(aiResult);
      setAnalysisSaved(true);
      onToast('تحلیل هوشمند در بایگانی ابری ذخیره شد.');
    } finally {
      setSavingAnalysis(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
            <span>{BRANCH_META[term.branch].labelFa}</span>
            {term.subBranch && (
              <>
                <span aria-hidden="true">·</span>
                <span>{term.subBranch}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span dir="ltr" className="font-latin-legal text-sm italic text-[#5C6470] dark:text-[#A9B5C7]">
              {term.titleEn}
            </span>
          </div>
          <h2 className="mt-1.5 font-display-legal text-2xl sm:text-3xl font-bold text-[#13294B] dark:text-[#F5EFE4] leading-snug">
            {term.titleFa}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handlePronounce}
            aria-label="پخش تلفظ معادل انگلیسی"
            title="تلفظ صوتی معادل انگلیسی"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#0F1C30] text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] hover:bg-[#FAF7F0] dark:hover:bg-[#192B47] transition-colors"
          >
            <Volume2 className="w-5 h-5 text-[#B48A3E] dark:text-[#D4A95A]" />
          </button>

          <button
            type="button"
            onClick={handleToggleBookmark}
            disabled={savingBookmark}
            aria-label={isBookmarked ? 'حذف از نشانک‌ها' : 'افزودن به نشانک‌ها'}
            className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center border transition-colors ${
              isBookmarked
                ? 'bg-[#B48A3E]/15 border-[#B48A3E] text-[#9A7128] dark:text-[#D4A95A]'
                : 'bg-white dark:bg-[#0F1C30] border-[#E5DDD0] dark:border-[#243550] text-[#13294B] dark:text-[#F5EFE4] hover:bg-[#F3EEE3] dark:hover:bg-[#192B47]'
            }`}
          >
            <Bookmark className={`w-5 h-5 ${isBookmarked ? 'fill-[#B48A3E] text-[#B48A3E]' : ''}`} />
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن جزئیات"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#0F1C30] text-[#13294B] dark:text-[#F5EFE4] hover:bg-[#F3EEE3] dark:hover:bg-[#192B47] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Definition & Statutory Basis */}
      <div className="space-y-4">
        <p className="text-[15px] leading-7 text-[#13294B] dark:text-[#F5EFE4]">
          {term.definitionFa}
        </p>

        <div className="pt-3 border-t border-[#E5DDD0] dark:border-[#243550] flex flex-col gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
          <div className="flex items-start gap-2">
            <Scale className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A] shrink-0 mt-0.5" />
            <div>
              <span className="font-medium text-[#13294B] dark:text-[#F5EFE4] ml-1.5">مبنای قانونی:</span>
              <span className="tabular-nums">{term.legalBasis}</span>
            </div>
          </div>
        </div>

        <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] rounded-2xl p-4 border border-[#E5DDD0] dark:border-[#243550] space-y-1.5">
          <div className="text-xs font-semibold text-[#5C6470] dark:text-[#A9B5C7]">
            مثال کاربردی
          </div>
          <p className="text-sm leading-6 text-[#13294B] dark:text-[#F5EFE4]">{term.exampleFa}</p>
        </div>

        {/* Judicial Precedents & Exam Tips */}
        {(term.precedentFa || term.examTipFa) && (
          <div className="grid grid-cols-1 gap-3">
            {term.precedentFa && (
              <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] rounded-2xl p-4 border border-[#E5DDD0] dark:border-[#243550] space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#13294B] dark:text-[#D4A95A]">
                  <Gavel className="w-3.5 h-3.5 text-[#B48A3E] dark:text-[#D4A95A]" />
                  <span>رویه قضایی و آرای وحدت رویه</span>
                </div>
                <p className="text-xs sm:text-sm leading-6 text-[#5C6470] dark:text-[#C5CEDB]">
                  {term.precedentFa}
                </p>
              </div>
            )}
            {term.examTipFa && (
              <div className="bg-[#FBF7EE] dark:bg-[#192438] rounded-2xl p-4 border border-[#D8C39A] dark:border-[#3D4F6F] space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                  <BookMarked className="w-3.5 h-3.5 text-[#B48A3E] dark:text-[#D4A95A]" />
                  <span>نکته کلیدی آزمونی</span>
                </div>
                <p className="text-xs sm:text-sm leading-6 text-[#13294B] dark:text-[#E1E7F0]">
                  {term.examTipFa}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* AI Analysis Trigger & Result */}
      <div className="pt-2 border-t border-[#E5DDD0] dark:border-[#243550] space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#13294B] dark:text-[#F5EFE4]">
              تحلیل و مثال تکمیلی هوش مصنوعی
            </h3>
            <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] mt-0.5 tabular-nums">
              {user
                ? `اعتبار باقی‌مانده: ${(profile?.creditsRemaining ?? 0).toLocaleString('fa-IR')} (هزینه: ۱ اعتبار)`
                : 'نیازمند ورود با گوگل (۱۰ اعتبار رایگان)'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleAskAi}
            disabled={aiLoading}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center gap-2 hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {aiLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4 text-[#B48A3E] dark:text-[#0B1424]" />
            )}
            <span>{aiResult ? 'تحلیل مجدد' : 'مثال و تحلیل هوشمند'}</span>
          </button>
        </div>

        {aiLoading && (
          <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 space-y-2.5 animate-pulse">
            <div className="h-3.5 bg-[#E5DDD0] dark:bg-[#243550] rounded w-2/3" />
            <div className="h-3 bg-[#E5DDD0] dark:bg-[#243550] rounded w-full" />
            <div className="h-3 bg-[#E5DDD0] dark:bg-[#243550] rounded w-5/6" />
          </div>
        )}

        {aiError && (
          <div className="bg-[#FDF4F3] dark:bg-[#2E1614] border border-[#E2B5AF] dark:border-[#6B332D] rounded-2xl p-3.5 text-xs text-[#8A2C22] dark:text-[#F4B4AE] leading-relaxed">
            {aiError}
          </div>
        )}

        {aiResult && !aiLoading && (
          <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                <span>{aiResult.branchLabel}</span>
                {aiResult.titleEn && (
                  <>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span dir="ltr" className="font-latin-legal italic text-sm">
                      {aiResult.titleEn}
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={handleSaveAiResult}
                disabled={savingAnalysis || analysisSaved}
                className="min-h-[44px] px-3 py-1.5 rounded-lg border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:bg-[#F3EEE3] dark:hover:bg-[#1B2F4D] disabled:opacity-60 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {analysisSaved ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#13294B] dark:text-[#D4A95A]" />
                    <span>ذخیره شد</span>
                  </>
                ) : (
                  <span>ذخیره تحلیل</span>
                )}
              </button>
            </div>

            <p className="text-sm leading-7 text-[#13294B] dark:text-[#F5EFE4]">{aiResult.summary}</p>

            {aiResult.examples.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#5C6470] dark:text-[#A9B5C7]">
                  مثال‌های کاربردی در پرونده و قرارداد
                </div>
                <ul className="space-y-2 text-sm leading-6 text-[#13294B] dark:text-[#F5EFE4]">
                  {aiResult.examples.map((ex, idx) => (
                    <li key={idx} className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-xl p-3">
                      {ex}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {aiResult.comparisonPoints.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[#5C6470] dark:text-[#A9B5C7]">
                  نکات کلیدی و وجوه افتراق
                </div>
                <ul className="space-y-1.5 text-sm leading-6 text-[#13294B] dark:text-[#F5EFE4] list-disc pr-4">
                  {aiResult.comparisonPoints.map((pt, idx) => (
                    <li key={idx}>{pt}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Personal Note & Study Mastery */}
      <div className="pt-4 border-t border-[#E5DDD0] dark:border-[#243550] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`note-${term.id}`} className="text-sm font-semibold text-[#13294B] dark:text-[#F5EFE4]">
            یادداشت شخصی و وضعیت مرور
          </label>
          <div className="flex items-center gap-1 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-xl">
            <button
              type="button"
              onClick={() => handleSaveNoteAndMastery('learning')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                mastery === 'learning'
                  ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4] shadow-xs'
                  : 'text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
              }`}
            >
              در حال مرور
            </button>
            <button
              type="button"
              onClick={() => handleSaveNoteAndMastery('mastered')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                mastery === 'mastered'
                  ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] shadow-xs'
                  : 'text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
              }`}
            >
              مسلط شدم
            </button>
          </div>
        </div>

        <textarea
          id={`note-${term.id}`}
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={2000}
          placeholder="نکته آزمونی، شماره رای وحدت رویه یا یادداشت شخصی خود را بنویسید..."
          className="w-full rounded-2xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#0F1C30] p-3.5 text-sm text-[#13294B] dark:text-[#F5EFE4] placeholder:text-[#8E95A0] dark:placeholder:text-[#6E7C91] focus:outline-none focus:border-[#B48A3E]"
        />

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
            {user ? 'همگام‌سازی خودکار با حساب ابری' : 'برای ذخیره ابری با گوگل وارد شوید'}
          </span>
          <button
            type="button"
            onClick={() => handleSaveNoteAndMastery(mastery)}
            disabled={savingBookmark}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:bg-[#F3EEE3] dark:hover:bg-[#192B47] transition-colors whitespace-nowrap shrink-0"
          >
            {savingBookmark ? 'در حال ذخیره...' : 'ذخیره یادداشت'}
          </button>
        </div>
      </div>

      {/* Related Terms */}
      {relatedTerms.length > 0 && (
        <div className="pt-4 border-t border-[#E5DDD0] dark:border-[#243550] space-y-2.5">
          <div className="text-xs font-semibold text-[#5C6470] dark:text-[#A9B5C7]">
            اصطلاحات مرتبط
          </div>
          <div className="flex flex-wrap gap-2">
            {relatedTerms.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => onSelectRelated(rel)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] hover:bg-[#FAF7F0] dark:hover:bg-[#192B47] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{rel.titleFa}</span>
                <ChevronLeft className="w-3.5 h-3.5 text-[#B48A3E] dark:text-[#D4A95A]" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
