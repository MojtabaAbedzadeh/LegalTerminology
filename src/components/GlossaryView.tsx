import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  Mic,
  MicOff,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import {
  BRANCH_META,
  BranchFilter,
  LegalTerm,
} from '../types/legal';
import { TermDetailContent } from './TermDetailPanel';

interface GlossaryViewProps {
  selectedTerm: LegalTerm | null;
  onSelectTerm: (term: LegalTerm | null) => void;
  onJumpToAi: (prefillQuery: string) => void;
  onToast: (msg: string) => void;
}

const BRANCH_OPTIONS: { id: BranchFilter; label: string }[] = [
  { id: 'all', label: 'همه گرایش‌ها' },
  { id: 'civil', label: 'مدنی' },
  { id: 'criminal', label: 'جزا' },
  { id: 'commercial', label: 'تجارت' },
  { id: 'procedure', label: 'آیین دادرسی' },
  { id: 'public', label: 'عمومی و بین‌الملل' },
];

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const GlossaryView: React.FC<GlossaryViewProps> = ({
  selectedTerm,
  onSelectTerm,
  onJumpToAi,
  onToast,
}) => {
  const { savedTerms, profile, allTerms, cloudTermsLoading } = useFirebase();
  const [searchQuery, setSearchQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState<BranchFilter>(
    profile?.preferredBranch ?? 'all'
  );
  const [hasManualFilter, setHasManualFilter] = useState(false);
  const [onlyPrecedents, setOnlyPrecedents] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(40);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    if (!hasManualFilter && profile?.preferredBranch) {
      setBranchFilter(profile.preferredBranch);
    }
  }, [profile?.preferredBranch, hasManualFilter]);

  useEffect(() => {
    setVisibleLimit(40);
  }, [searchQuery, branchFilter, onlyPrecedents]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const savedIds = useMemo(
    () => new Set(savedTerms.map((t) => t.termId)),
    [savedTerms]
  );

  const filteredTerms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTerms.filter((term) => {
      if (branchFilter !== 'all' && term.branch !== branchFilter) {
        return false;
      }
      if (onlyPrecedents && !term.precedentFa) {
        return false;
      }
      if (!q) return true;
      return (
        term.titleFa.toLowerCase().includes(q) ||
        term.titleEn.toLowerCase().includes(q) ||
        term.definitionFa.toLowerCase().includes(q) ||
        term.legalBasis.toLowerCase().includes(q) ||
        (term.subBranch?.toLowerCase().includes(q) ?? false) ||
        (term.precedentFa?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [allTerms, searchQuery, branchFilter, onlyPrecedents]);

  const displayedTerms = filteredTerms.slice(0, visibleLimit);
  const activeDesktopTerm = selectedTerm ?? filteredTerms[0] ?? allTerms[0];

  const handleToggleVoiceSearch = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      onToast('جستجوی صوتی در این مرورگر پشتیبانی نمی‌شود.');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'fa-IR';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript ?? '';
        if (transcript.trim()) {
          setSearchQuery(transcript.trim());
          onToast(`جستجوی صوتی: «${transcript.trim()}»`);
        }
      };
      rec.onerror = () => {
        setListening(false);
        onToast('دریافت صدا ناموفق بود. دسترسی میکروفون را بررسی کنید.');
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      onToast('امکان فعال‌سازی میکروفون وجود ندارد.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Search & Branch Filter Controls */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="w-5 h-5 text-[#5C6470] dark:text-[#A9B5C7] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجوی اصطلاح فارسی، معادل انگلیسی، ماده قانونی یا رأی وحدت رویه..."
            className="w-full min-h-[48px] rounded-2xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] pr-11 pl-24 py-2.5 text-sm text-[#13294B] dark:text-[#F5EFE4] placeholder:text-[#8E95A0] dark:placeholder:text-[#6E7C91] focus:outline-none focus:border-[#B48A3E] transition-colors"
          />
          <div className="absolute left-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="پاک کردن جستجو"
                className="min-h-[44px] min-w-[40px] flex items-center justify-center text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B] dark:hover:text-[#F5EFE4]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleVoiceSearch}
              aria-label={listening ? 'توقف جستجوی صوتی' : 'جستجوی صوتی'}
              title="جستجوی صوتی"
              className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors ${
                listening
                  ? 'bg-[#8A2C22] text-white'
                  : 'text-[#5C6470] dark:text-[#A9B5C7] hover:bg-[#FAF7F0] dark:hover:bg-[#192B47] hover:text-[#B48A3E]'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Interactive Branch Filter Segmented Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 max-w-full"
            role="tablist"
            aria-label="فیلتر شاخه حقوقی"
          >
            {BRANCH_OPTIONS.map((opt) => {
              const active = branchFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setHasManualFilter(true);
                    setBranchFilter(opt.id);
                  }}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                    active
                      ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] border-[#13294B] dark:border-[#B48A3E]'
                      : 'bg-white dark:bg-[#132238] text-[#5C6470] dark:text-[#A9B5C7] border-[#E5DDD0] dark:border-[#243550] hover:text-[#13294B] dark:hover:text-[#F5EFE4] hover:border-[#C8BEAD]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setOnlyPrecedents((v) => !v)}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              onlyPrecedents
                ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] border-[#13294B] dark:border-[#B48A3E]'
                : 'bg-white dark:bg-[#132238] text-[#5C6470] dark:text-[#A9B5C7] border-[#E5DDD0] dark:border-[#243550] hover:border-[#B48A3E]'
            }`}
          >
            دارای رأی وحدت رویه
          </button>
        </div>
      </div>

      {/* Result Count Meta */}
      <div className="flex items-center justify-between text-xs text-[#5C6470] dark:text-[#A9B5C7]">
        <span className="tabular-nums">
          {filteredTerms.length.toLocaleString('fa-IR')} اصطلاح حقوقی (از مجموعه جامع {allTerms.length.toLocaleString('fa-IR')} واژه
          {cloudTermsLoading ? ' · در حال همگام‌سازی ابری...' : ''})
        </span>
        {searchQuery.trim() && (
          <button
            type="button"
            onClick={() => onJumpToAi(searchQuery.trim())}
            className="min-h-[44px] px-2 flex items-center gap-1.5 font-medium text-[#13294B] dark:text-[#F5EFE4] hover:text-[#B48A3E] transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#B48A3E] dark:text-[#D4A95A]" />
            <span>جستجوی «{searchQuery.trim()}» در دستیار هوشمند</span>
          </button>
        )}
      </div>

      {/* Main Content Grid */}
      <div className="lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start">
        <div className="lg:col-span-5 bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl overflow-hidden">
          {filteredTerms.length === 0 ? (
            <div className="p-8 text-center space-y-4">
              <p className="text-sm text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
                اصطلاحی با عبارت «{searchQuery}» در واژه‌نامه پایه یافت نشد.
              </p>
              <button
                type="button"
                onClick={() => onJumpToAi(searchQuery.trim())}
                className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-sm font-medium inline-flex items-center gap-2 hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[#B48A3E] dark:text-[#0B1424]" />
                <span>تحلیل با دستیار هوشمند</span>
              </button>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-[#EFE9DE] dark:divide-[#203049]">
                {displayedTerms.map((term) => {
                  const isSelected = activeDesktopTerm?.id === term.id;
                  const isSaved = savedIds.has(term.id);
                  return (
                    <li key={term.id}>
                      <button
                        type="button"
                        onClick={() => onSelectTerm(term)}
                        className={`w-full min-h-[68px] px-4 py-3.5 text-right flex items-center justify-between gap-3 transition-colors ${
                          isSelected
                            ? 'lg:bg-[#FAF7F0] lg:dark:bg-[#0F1C30]'
                            : 'hover:bg-[#FAF7F0]/70 dark:hover:bg-[#0F1C30]/70 active:bg-[#F3EEE3] dark:active:bg-[#192B47]'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-display-legal text-lg font-bold text-[#13294B] dark:text-[#F5EFE4] truncate">
                              {term.titleFa}
                            </span>
                            {isSaved && (
                              <Bookmark
                                className="w-3.5 h-3.5 fill-[#B48A3E] text-[#B48A3E] shrink-0"
                                aria-label="نشان‌شده"
                              />
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-[#5C6470] dark:text-[#A9B5C7] truncate">
                            <span className="shrink-0">
                              {BRANCH_META[term.branch].labelFa}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              dir="ltr"
                              className="font-latin-legal italic text-[13px] truncate"
                            >
                              {term.titleEn}
                            </span>
                          </div>
                        </div>

                        <ChevronLeft className="w-4 h-4 text-[#8E95A0] shrink-0" />
                      </button>
                    </li>
                  );
                })}
              </ul>
              {filteredTerms.length > visibleLimit && (
                <div className="p-3 border-t border-[#EFE9DE] dark:border-[#203049] bg-[#FAF7F0] dark:bg-[#0F1C30]">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 40)}
                    className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] transition-colors tabular-nums"
                  >
                    نمایش اصطلاحات بیشتر ({(filteredTerms.length - visibleLimit).toLocaleString('fa-IR')} مورد باقی‌مانده)
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Desktop Inline Reading Pane */}
        <div className="hidden lg:block lg:col-span-7 lg:sticky lg:top-20 bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-7">
          {activeDesktopTerm && (
            <TermDetailContent
              term={activeDesktopTerm}
              allTerms={allTerms}
              onSelectRelated={(rel) => onSelectTerm(rel)}
              onToast={onToast}
            />
          )}
        </div>
      </div>

      {/* Mobile Bottom Sheet */}
      {selectedTerm && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center bg-[#0D1E38]/55 backdrop-blur-xs"
          onClick={() => onSelectTerm(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={selectedTerm.titleFa}
            className="w-full max-h-[88dvh] bg-white dark:bg-[#132238] rounded-t-3xl border-t border-[#E5DDD0] dark:border-[#243550] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 pb-1 shrink-0">
              <div className="w-10 h-1.5 bg-[#D8CFC0] dark:bg-[#344A6E] rounded-full mx-auto" />
            </div>

            <div className="overflow-y-auto px-5 pt-2 pb-8">
              <TermDetailContent
                term={selectedTerm}
                allTerms={allTerms}
                onSelectRelated={(rel) => onSelectTerm(rel)}
                onClose={() => onSelectTerm(null)}
                onToast={onToast}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
