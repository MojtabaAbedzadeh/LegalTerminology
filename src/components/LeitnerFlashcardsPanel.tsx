import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Flame,
  Layers,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { speakEnglishTerm } from '../lib/exportUtils';
import {
  applyLeitnerRating,
  getLeitnerStats,
  LEITNER_BOX_LABELS,
  LeitnerRating,
  LeitnerStore,
  loadLeitnerStore,
  saveLeitnerStore,
} from '../lib/studyEngine';
import { BRANCH_META, BranchFilter, LegalTerm, SavedTermRecord } from '../types/legal';

interface LeitnerFlashcardsPanelProps {
  scopeId: string;
  allTerms: LegalTerm[];
  savedTerms: SavedTermRecord[];
  onOpenGlossaryTerm: (term: LegalTerm) => void;
  onToast: (msg: string) => void;
}

type DeckSource = 'due' | 'bookmarks' | BranchFilter;

export const LeitnerFlashcardsPanel: React.FC<LeitnerFlashcardsPanelProps> = ({
  scopeId,
  allTerms,
  savedTerms,
  onOpenGlossaryTerm,
  onToast,
}) => {
  const [store, setStore] = useState<LeitnerStore>(() => loadLeitnerStore(scopeId));
  const [source, setSource] = useState<DeckSource>('due');
  const [boxFilter, setBoxFilter] = useState<0 | 1 | 2 | 3 | 4 | 5>(0);
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  // Sync store when scope changes (sign in / sign out)
  useEffect(() => {
    setStore(loadLeitnerStore(scopeId));
  }, [scopeId]);

  const termMap = useMemo(() => {
    const m = new Map<string, LegalTerm>();
    for (const t of allTerms) m.set(t.id, t);
    return m;
  }, [allTerms]);

  const stats = useMemo(() => getLeitnerStats(store), [store]);

  const deck: LegalTerm[] = useMemo(() => {
    const now = Date.now();

    if (boxFilter !== 0) {
      const matchingIds = Object.values(store.cards)
        .filter((c) => c.box === boxFilter)
        .sort((a, b) => a.nextReviewAt - b.nextReviewAt)
        .map((c) => c.termId);
      const found = matchingIds
        .map((id) => termMap.get(id))
        .filter((t): t is LegalTerm => Boolean(t));
      return found;
    }

    if (source === 'due') {
      const dueIds = Object.values(store.cards)
        .filter((c) => c.nextReviewAt <= now)
        .sort((a, b) => a.box - b.box || a.nextReviewAt - b.nextReviewAt)
        .map((c) => c.termId);
      const dueTerms = dueIds
        .map((id) => termMap.get(id))
        .filter((t): t is LegalTerm => Boolean(t));

      // If user has fewer than 15 due cards, append fresh high-yield unseen terms with examTipFa
      if (dueTerms.length >= 15) return dueTerms;
      const seenSet = new Set(Object.keys(store.cards));
      const freshPriority = allTerms.filter((t) => !seenSet.has(t.id) && Boolean(t.examTipFa));
      const freshFallback = allTerms.filter((t) => !seenSet.has(t.id) && !t.examTipFa);
      return [...dueTerms, ...freshPriority.slice(0, 30), ...freshFallback.slice(0, 20)];
    }

    if (source === 'bookmarks') {
      if (savedTerms.length === 0) return [];
      return savedTerms.map((st) => {
        const match = termMap.get(st.termId);
        if (match) return match;
        return {
          id: st.termId,
          titleFa: st.titleFa,
          titleEn: st.titleEn,
          branch: st.branch,
          definitionFa: st.definitionFa,
          legalBasis: st.legalBasis,
          exampleFa: st.note || 'ذخیره‌شده در نشانک‌های شخصی',
          relatedIds: [],
        };
      });
    }

    if (source === 'all') return allTerms;
    return allTerms.filter((t) => t.branch === source);
  }, [source, boxFilter, store.cards, termMap, allTerms, savedTerms]);

  const safeIndex = deck.length > 0 ? cardIndex % deck.length : 0;
  const currentCard = deck[safeIndex] ?? null;
  const currentCardState = currentCard ? store.cards[currentCard.id] : undefined;

  const handleRate = useCallback(
    (rating: LeitnerRating) => {
      if (!currentCard) return;
      const updated = applyLeitnerRating(store, currentCard.id, rating);
      setStore(updated);
      saveLeitnerStore(scopeId, updated);
      setCardFlipped(false);

      if (rating === 'again') {
        setCardIndex((i) => i + 1);
      } else {
        // If filtering by due or specific box, current card may leave the deck naturally; keep index aligned
        if (source === 'due' || boxFilter !== 0) {
          setCardIndex((i) => (deck.length > 1 ? i % Math.max(1, deck.length - 1) : 0));
        } else {
          setCardIndex((i) => i + 1);
        }
      }
    },
    [currentCard, store, scopeId, source, boxFilter, deck.length]
  );

  // Keyboard shortcuts (Space to flip, 1-4 to rate when flipped)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if (e.code === 'Space' && currentCard) {
        e.preventDefault();
        setCardFlipped((f) => !f);
      } else if (cardFlipped && currentCard) {
        if (e.key === '1') handleRate('again');
        else if (e.key === '2') handleRate('hard');
        else if (e.key === '3') handleRate('good');
        else if (e.key === '4') handleRate('easy');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cardFlipped, currentCard, handleRate]);

  const handleResetProgress = () => {
    const empty: LeitnerStore = {
      cards: {},
      streakDays: 0,
      lastStudyDayKey: '',
      todayReviewedCount: 0,
    };
    setStore(empty);
    saveLeitnerStore(scopeId, empty);
    setBoxFilter(0);
    setCardIndex(0);
    setCardFlipped(false);
    onToast('پیشرفت جعبه لایتنر بازنشانی شد.');
  };

  return (
    <div className="space-y-5">
      {/* Top Leitner Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 space-y-1">
          <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">سررسید مرور امروز</div>
          <div className="text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
            {stats.dueCount.toLocaleString('fa-IR')} کارت
          </div>
        </div>
        <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 space-y-1">
          <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">مرور‌شده امروز</div>
          <div className="text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
            {store.todayReviewedCount.toLocaleString('fa-IR')} کارت
          </div>
        </div>
        <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 space-y-1">
          <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">تسلط بلندمدت (خانه ۵)</div>
          <div className="text-2xl font-bold text-[#1F7A45] dark:text-[#7AD99E] tabular-nums">
            {stats.counts[5].toLocaleString('fa-IR')} واژه
          </div>
        </div>
        <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 space-y-1">
          <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7] flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-[#B48A3E]" />
            <span>زنجیره مطالعه پیوسته</span>
          </div>
          <div className="text-2xl font-bold text-[#B48A3E] dark:text-[#D4A95A] tabular-nums">
            {store.streakDays.toLocaleString('fa-IR')} روز
          </div>
        </div>
      </div>

      {/* Interactive 5-Box Leitner Bar */}
      <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#B48A3E]" />
            <span>جعبه‌های ۵‌گانه لایتنر (برای فیلتر کردن هر خانه کلیک کنید)</span>
          </div>
          <div className="flex items-center gap-2">
            {boxFilter !== 0 && (
              <button
                type="button"
                onClick={() => {
                  setBoxFilter(0);
                  setCardIndex(0);
                  setCardFlipped(false);
                }}
                className="text-xs font-medium text-[#B48A3E] dark:text-[#D4A95A] hover:underline whitespace-nowrap"
              >
                بازگشت به صف اصلی
              </button>
            )}
            {stats.totalTracked > 0 && (
              <button
                type="button"
                onClick={handleResetProgress}
                className="text-xs text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#8A2C22] dark:hover:text-[#F4B4AE] flex items-center gap-1 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>بازنشانی پیشرفت</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {([1, 2, 3, 4, 5] as const).map((boxNum) => {
            const active = boxFilter === boxNum;
            const count = stats.counts[boxNum];
            const meta = LEITNER_BOX_LABELS[boxNum];
            return (
              <button
                key={boxNum}
                type="button"
                onClick={() => {
                  setBoxFilter(active ? 0 : boxNum);
                  setCardIndex(0);
                  setCardFlipped(false);
                }}
                className={`min-h-[68px] p-2.5 rounded-2xl border text-center flex flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] border-[#13294B] dark:border-[#B48A3E]'
                    : 'bg-[#FAF7F0] dark:bg-[#0F1C30] text-[#13294B] dark:text-[#F5EFE4] border-[#E5DDD0] dark:border-[#243550] hover:border-[#B48A3E]'
                }`}
              >
                <span className="text-[11px] font-semibold whitespace-nowrap">{meta.title}</span>
                <span className="text-lg font-bold tabular-nums leading-none">
                  {count.toLocaleString('fa-IR')}
                </span>
                <span
                  className={`text-[10px] whitespace-nowrap ${
                    active ? 'opacity-80' : 'text-[#5C6470] dark:text-[#A9B5C7]'
                  }`}
                >
                  {meta.intervalLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Flashcard Stage */}
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <select
            value={boxFilter !== 0 ? 'due' : source}
            onChange={(e) => {
              setBoxFilter(0);
              setSource(e.target.value as DeckSource);
              setCardIndex(0);
              setCardFlipped(false);
            }}
            aria-label="منبع کارت‌های لایتنر"
            className="min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] px-3 text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]"
          >
            <option value="due">صف هوشمند مرور امروز (سررسیدها + واژگان جدید)</option>
            <option value="all">کل بانک واژگان ({allTerms.length.toLocaleString('fa-IR')})</option>
            {savedTerms.length > 0 && (
              <option value="bookmarks">فقط نشانک‌های من ({savedTerms.length.toLocaleString('fa-IR')})</option>
            )}
            {(Object.keys(BRANCH_META) as (keyof typeof BRANCH_META)[]).map((b) => (
              <option key={b} value={b}>
                {BRANCH_META[b].labelFa}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
            {boxFilter !== 0 && <span>فیلتر: {LEITNER_BOX_LABELS[boxFilter].title}</span>}
            {boxFilter !== 0 && <span aria-hidden="true">·</span>}
            <span>
              کارت {deck.length > 0 ? (safeIndex + 1).toLocaleString('fa-IR') : '۰'} از{' '}
              {deck.length.toLocaleString('fa-IR')}
            </span>
          </div>
        </div>

        {!currentCard ? (
          <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-8 text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 text-[#1F7A45] dark:text-[#7AD99E] mx-auto" />
            <h3 className="font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
              کارتی در این فیلتر باقی نمانده است
            </h3>
            <p className="text-sm text-[#5C6470] dark:text-[#A9B5C7]">
              فیلتر خانه را پاک کنید یا از منوی بالا یک گرایش دیگر را برای شروع مرور انتخاب کنید.
            </p>
            <button
              type="button"
              onClick={() => {
                setBoxFilter(0);
                setSource('due');
                setCardIndex(0);
              }}
              className="min-h-[44px] px-5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium"
            >
              نمایش صف هوشمند مرور
            </button>
          </div>
        ) : (
          <>
            <div
              onClick={() => setCardFlipped((f) => !f)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setCardFlipped((f) => !f);
                }
              }}
              className="cursor-pointer bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-6 sm:p-8 min-h-[290px] flex flex-col justify-between transition-colors hover:border-[#B48A3E]"
            >
              {!cardFlipped ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                    <div className="flex items-center gap-2">
                      <span>{BRANCH_META[currentCard.branch]?.labelFa || 'حقوق'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {currentCardState
                          ? `${LEITNER_BOX_LABELS[currentCardState.box].title} (${currentCardState.reviewCount.toLocaleString('fa-IR')} مرور)`
                          : 'کارت جدید'}
                      </span>
                    </div>
                    <span>برای نمایش تعریف و نکته آزمونی لمس کنید (Space)</span>
                  </div>

                  <div className="my-auto text-center space-y-2.5 py-6">
                    <h3 className="font-display-legal text-3xl sm:text-4xl font-bold text-[#13294B] dark:text-[#F5EFE4] text-balance">
                      {currentCard.titleFa}
                    </h3>
                    {currentCard.titleEn && (
                      <p dir="ltr" className="font-latin-legal italic text-sm sm:text-base text-[#5C6470] dark:text-[#A9B5C7]">
                        {currentCard.titleEn}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {currentCard.titleEn && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          speakEnglishTerm(currentCard.titleEn);
                        }}
                        className="min-h-[40px] px-3.5 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1.5 hover:border-[#B48A3E]"
                      >
                        <Volume2 className="w-4 h-4 text-[#B48A3E]" />
                        <span>تلفظ معادل انگلیسی</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenGlossaryTerm(currentCard);
                      }}
                      className="min-h-[40px] px-3.5 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1.5 hover:border-[#B48A3E]"
                    >
                      <BookOpen className="w-4 h-4 text-[#B48A3E]" />
                      <span>باز کردن در واژه‌نامه</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                    <span className="font-bold text-[#13294B] dark:text-[#F5EFE4]">
                      {currentCard.titleFa}
                    </span>
                    <span className="tabular-nums">{currentCard.legalBasis}</span>
                  </div>

                  <p className="text-sm sm:text-[15px] leading-7 text-[#13294B] dark:text-[#F5EFE4]">
                    {currentCard.definitionFa}
                  </p>

                  {currentCard.exampleFa && (
                    <div className="text-xs leading-6 text-[#5C6470] dark:text-[#A9B5C7]">
                      <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4] ml-1">مثال کاربردی:</span>
                      {currentCard.exampleFa}
                    </div>
                  )}

                  {currentCard.examTipFa && (
                    <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-3.5 text-xs leading-6 text-[#13294B] dark:text-[#E1E7F0]">
                      <span className="font-semibold text-[#B48A3E] dark:text-[#D4A95A] ml-1">نکته طلایی آزمون:</span>
                      {currentCard.examTipFa}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Spaced Repetition Rating Buttons */}
            {cardFlipped ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleRate('again')}
                  className="min-h-[54px] px-3 py-2 rounded-2xl border border-[#E8C5C0] dark:border-[#5D2A24] bg-[#FDF4F3] dark:bg-[#2E1614] text-[#8A2C22] dark:text-[#F4B4AE] text-xs font-semibold flex flex-col items-center justify-center gap-0.5 hover:border-[#C95C50] transition-colors"
                >
                  <span>۱. فراموش کردم</span>
                  <span className="text-[10px] font-normal opacity-80">بازگشت به خانه ۱</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRate('hard')}
                  className="min-h-[54px] px-3 py-2 rounded-2xl border border-[#D8C39A] dark:border-[#6B5427] bg-[#FBF5E8] dark:bg-[#231D11] text-[#6E5119] dark:text-[#E8C884] text-xs font-semibold flex flex-col items-center justify-center gap-0.5 hover:border-[#B48A3E] transition-colors"
                >
                  <span>۲. سخت بود</span>
                  <span className="text-[10px] font-normal opacity-80">تثبیت در خانه فعلی</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRate('good')}
                  className="min-h-[54px] px-3 py-2 rounded-2xl border border-[#1F7A45]/40 dark:border-[#2A6F46] bg-[#ECF7F0] dark:bg-[#122D1E] text-[#11502B] dark:text-[#8EE0AD] text-xs font-semibold flex flex-col items-center justify-center gap-0.5 hover:border-[#1F7A45] transition-colors"
                >
                  <span>۳. خوب بود</span>
                  <span className="text-[10px] font-normal opacity-80">ارتقا به خانه بعد</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRate('easy')}
                  className="min-h-[54px] px-3 py-2 rounded-2xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-semibold flex flex-col items-center justify-center gap-0.5 hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] transition-colors"
                >
                  <span>۴. مسلط کامل</span>
                  <span className="text-[10px] font-normal opacity-80">پرش ۲ خانه</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setCardFlipped(true)}
                  className="flex-1 min-h-[48px] rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-sm font-medium hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] transition-colors"
                >
                  نمایش پاسخ و ارزیابی حافظه
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCardIndex((i) => i + 1);
                    setCardFlipped(false);
                  }}
                  className="min-h-[48px] px-4 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1 whitespace-nowrap"
                >
                  <span>کارت بعدی</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
