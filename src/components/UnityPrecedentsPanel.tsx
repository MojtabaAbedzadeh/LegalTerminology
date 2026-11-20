import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Gavel,
  Search,
} from 'lucide-react';
import { UNITY_PRECEDENTS, UnityPrecedent } from '../data/unityPrecedents';
import { copyTextToClipboard } from '../lib/exportUtils';
import { loadPrecedentBookmarks, savePrecedentBookmarks } from '../lib/studyEngine';
import { BRANCH_META, BranchFilter } from '../types/legal';

interface UnityPrecedentsPanelProps {
  scopeId: string;
  onToast: (msg: string) => void;
}

const PERSIAN_TO_LATIN_DIGITS: Record<string, string> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

function normalizeDigits(text: string): string {
  return text.replace(/[۰-۹]/g, (d) => PERSIAN_TO_LATIN_DIGITS[d] || d).toLowerCase().trim();
}

export const UnityPrecedentsPanel: React.FC<UnityPrecedentsPanelProps> = ({
  scopeId,
  onToast,
}) => {
  const [query, setQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState<BranchFilter>('all');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() => loadPrecedentBookmarks(scopeId));
  const [expandedId, setExpandedId] = useState<string | null>(UNITY_PRECEDENTS[0]?.id ?? null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setBookmarkedIds(loadPrecedentBookmarks(scopeId));
  }, [scopeId]);

  const toggleBookmark = (id: string) => {
    setBookmarkedIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [id, ...prev];
      savePrecedentBookmarks(scopeId, next);
      onToast(exists ? 'رأی وحدت رویه از نشان‌شده‌ها حذف شد.' : 'رأی وحدت رویه نشان‌گذاری شد.');
      return next;
    });
  };

  const handleCopyCitation = async (item: UnityPrecedent) => {
    const citation = `به استناد رأی وحدت رویه شماره ${item.number} مورخ ${item.dateFa} هیأت عمومی دیوان عالی کشور (${item.legalBasis})، ${item.holdingFa}`;
    const ok = await copyTextToClipboard(citation);
    if (ok) {
      setCopiedId(item.id);
      onToast(`متن استناد رأی وحدت رویه ${item.number} کپی شد.`);
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000);
    }
  };

  const filtered = useMemo(() => {
    const q = normalizeDigits(query);
    return UNITY_PRECEDENTS.filter((item) => {
      if (branchFilter !== 'all' && item.branch !== branchFilter) return false;
      if (onlyBookmarked && !bookmarkedIds.includes(item.id)) return false;
      if (!q) return true;

      const haystack = normalizeDigits(
        `${item.number} ${item.yearFa} ${item.topicFa} ${item.titleFa} ${item.summaryFa} ${item.holdingFa} ${item.legalBasis} ${item.keywords.join(' ')}`
      );
      return haystack.includes(q);
    });
  }, [query, branchFilter, onlyBookmarked, bookmarkedIds]);

  return (
    <div className="space-y-5">
      {/* Search & Branch Controls */}
      <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className="font-display-legal text-xl sm:text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-2">
              <Gavel className="w-5 h-5 text-[#B48A3E]" />
              <span>بانک آرای وحدت رویه هیأت عمومی دیوان عالی کشور</span>
            </h2>
            <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
              جستجو بر اساس شماره رأی (مثل ۷۳۳، ۸۱۱، ۸۱۲، ۸۳۲)، موضوع یا ماده قانونی — آماده استناد در لوایح و مرور آزمونی
            </p>
          </div>
          <span className="text-xs text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
            نمایش {filtered.length.toLocaleString('fa-IR')} از{' '}
            {UNITY_PRECEDENTS.length.toLocaleString('fa-IR')} رأی شاخص
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8E95A0] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجو با شماره رأی (مثلاً ۷۳۳ یا 812)، چک، خلع ید، مهریه، داوری..."
              className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] pr-10 pl-3 text-sm text-[#13294B] dark:text-[#F5EFE4] placeholder:text-[#8E95A0] focus:outline-none focus:border-[#B48A3E]"
            />
          </div>

          <button
            type="button"
            onClick={() => setOnlyBookmarked((v) => !v)}
            className={`min-h-[44px] px-4 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors tabular-nums ${
              onlyBookmarked
                ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] border-[#13294B] dark:border-[#B48A3E]'
                : 'bg-[#FAF7F0] dark:bg-[#0F1C30] text-[#13294B] dark:text-[#F5EFE4] border-[#E5DDD0] dark:border-[#243550] hover:border-[#B48A3E]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>نشان‌شده‌ها ({bookmarkedIds.length.toLocaleString('fa-IR')})</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(['all', 'civil', 'procedure', 'criminal', 'commercial', 'public'] as const).map((b) => {
            const active = branchFilter === b;
            return (
              <button
                key={b}
                type="button"
                onClick={() => setBranchFilter(b)}
                className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] border-[#13294B] dark:border-[#B48A3E]'
                    : 'bg-[#FAF7F0] dark:bg-[#0F1C30] text-[#5C6470] dark:text-[#A9B5C7] border-[#E5DDD0] dark:border-[#243550] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
                }`}
              >
                {b === 'all' ? 'همه گرایش‌ها' : BRANCH_META[b].labelFa}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results List */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-8 text-center space-y-2">
          <p className="text-sm text-[#5C6470] dark:text-[#A9B5C7]">
            رأی وحدت رویه‌ای مطابق با جستجو یا فیلتر فعلی یافت نشد.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((item) => {
            const isOpen = expandedId === item.id;
            const isSaved = bookmarkedIds.includes(item.id);
            const isCopied = copiedId === item.id;

            return (
              <article
                key={item.id}
                className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 transition-colors hover:border-[#B48A3E]"
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : item.id)}
                    className="text-right flex-1 min-w-0 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                      <span className="font-bold text-[#B48A3E] dark:text-[#D4A95A]">
                        رأی وحدت رویه شماره {item.number}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>مورخ {item.dateFa}</span>
                      <span aria-hidden="true">·</span>
                      <span>{BRANCH_META[item.branch].labelFa}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.topicFa}</span>
                    </div>
                    <h3 className="font-display-legal text-lg sm:text-xl font-bold text-[#13294B] dark:text-[#F5EFE4] leading-snug">
                      {item.titleFa}
                    </h3>
                    {!isOpen && (
                      <p className="text-xs leading-6 text-[#5C6470] dark:text-[#A9B5C7] line-clamp-2">
                        {item.summaryFa}
                      </p>
                    )}
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleBookmark(item.id)}
                      aria-label={isSaved ? 'حذف نشان' : 'نشان‌گذاری رأی'}
                      className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center transition-colors ${
                        isSaved
                          ? 'bg-[#FBF5E8] dark:bg-[#231D11] border-[#B48A3E] text-[#B48A3E]'
                          : 'border-[#E5DDD0] dark:border-[#243550] text-[#8E95A0] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
                      }`}
                    >
                      <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="mt-4 pt-4 border-t border-[#EFE9DE] dark:border-[#203049] space-y-4">
                    <div className="space-y-1.5">
                      <div className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4]">
                        قاعده لازم‌الاتباع و مفاد رأی
                      </div>
                      <p className="text-sm leading-7 text-[#13294B] dark:text-[#F5EFE4]">
                        {item.holdingFa}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] p-3.5 space-y-1">
                        <div className="text-xs font-bold text-[#5C6470] dark:text-[#A9B5C7]">
                          مستندات قانونی مرتبط
                        </div>
                        <div className="text-xs leading-6 font-medium text-[#13294B] dark:text-[#F5EFE4]">
                          {item.legalBasis}
                        </div>
                      </div>

                      <div className="rounded-2xl bg-[#FBF5E8] dark:bg-[#231D11] border border-[#D8C39A] dark:border-[#6B5427] p-3.5 space-y-1">
                        <div className="text-xs font-bold text-[#6E5119] dark:text-[#E8C884]">
                          نکته طلایی آزمون وکالت و قضاوت
                        </div>
                        <div className="text-xs leading-6 text-[#6E5119] dark:text-[#E8C884]">
                          {item.examTipFa}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
                        کلیدواژه‌ها: {item.keywords.join(' · ')}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyCitation(item)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>متن استناد کپی شد</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>کپی استناد برای لایحه</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
