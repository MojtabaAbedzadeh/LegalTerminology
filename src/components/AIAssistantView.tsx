import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  Compass,
  Gavel,
  GitCompareArrows,
  Languages,
  Loader2,
  Scale,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { AILegalToolsPanel, Stage2AiToolMode } from './AILegalToolsPanel';
import { useFirebase } from '../context/FirebaseContext';
import { apiUrl, buildApiHeaders } from '../lib/dotnetClient';
import { toSafeDocId } from '../lib/firebase';
import {
  AiAnalysisResult,
  BRANCH_META,
  LegalBranch,
  LegalTerm,
} from '../types/legal';

interface AIAssistantViewProps {
  initialQuery?: string;
  onClearInitialQuery?: () => void;
  onGoToAccount?: () => void;
  onOpenGlossaryTerm?: (term: LegalTerm) => void;
  onGoToPetition?: () => void;
  onToast: (msg: string) => void;
}

const SUGGESTIONS: {
  label: string;
  mode: 'term' | 'compare';
  term: string;
  secondTerm?: string;
  branch: LegalBranch;
}[] = [
  {
    label: 'فسخ در برابر انفساخ',
    mode: 'compare',
    term: 'فسخ',
    secondTerm: 'انفساخ',
    branch: 'civil',
  },
  {
    label: 'کلاهبرداری در برابر خیانت در امانت',
    mode: 'compare',
    term: 'کلاهبرداری',
    secondTerm: 'خیانت در امانت',
    branch: 'criminal',
  },
  {
    label: 'تحلیل اصل استاپل (Estoppel)',
    mode: 'term',
    term: 'اصل استاپل (منع انکار بعد از اقرار)',
    branch: 'public',
  },
  {
    label: 'سفته و وصف تجریدی',
    mode: 'term',
    term: 'وصف تجریدی اسناد تجاری',
    branch: 'commercial',
  },
];

export const AIAssistantView: React.FC<AIAssistantViewProps> = ({
  initialQuery,
  onClearInitialQuery,
  onGoToAccount,
  onOpenGlossaryTerm,
  onGoToPetition,
  onToast,
}) => {
  const {
    backendMode,
    user,
    profile,
    signInWithGoogle,
    consumeAiCredit,
    saveAiAnalysis,
    saveTermBookmark,
  } = useFirebase();

  const [workbenchTool, setWorkbenchTool] = useState<'term_compare' | Stage2AiToolMode>('term_compare');
  const [mode, setMode] = useState<'term' | 'compare'>('term');
  const [term, setTerm] = useState('');
  const [secondTerm, setSecondTerm] = useState('');
  const [branch, setBranch] = useState<LegalBranch>('civil');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outOfCredits, setOutOfCredits] = useState(false);
  const [result, setResult] = useState<AiAnalysisResult | null>(null);
  const [savedAsAnalysis, setSavedAsAnalysis] = useState(false);
  const [savedAsTerm, setSavedAsTerm] = useState(false);

  const runAnalysis = async (
    targetMode: 'term' | 'compare',
    first: string,
    second: string,
    targetBranch: LegalBranch
  ) => {
    const cleanFirst = first.trim();
    const cleanSecond = second.trim();
    if (!cleanFirst) {
      setError('لطفاً اصطلاح حقوقی مورد نظر را وارد کنید.');
      return;
    }
    if (targetMode === 'compare' && !cleanSecond) {
      setError('برای مقایسه، لطفاً اصطلاح دوم را نیز وارد کنید.');
      return;
    }

    if (!user) {
      if (backendMode === 'dotnet') {
        setError('برای استفاده از دستیار هوشمند، لطفاً ابتدا وارد حساب کاربری خود شوید.');
        onGoToAccount?.();
        return;
      }
      const ok = await signInWithGoogle();
      if (!ok) return;
    }

    if ((profile?.creditsRemaining ?? 0) <= 0) {
      setOutOfCredits(true);
      setError('اعتبار تحلیل هوشمند شما به پایان رسیده است. برای ادامه، اشتراک پرو تهیه کنید.');
      return;
    }

    setLoading(true);
    setError(null);
    setOutOfCredits(false);
    setSavedAsAnalysis(false);
    setSavedAsTerm(false);

    try {
      const res = await fetch(apiUrl('/api/ai/analyze'), {
        method: 'POST',
        headers: buildApiHeaders({}, await user?.getIdToken()),
        body: JSON.stringify({
          mode: targetMode,
          term: cleanFirst,
          secondTerm: targetMode === 'compare' ? cleanSecond : undefined,
          branchLabel: BRANCH_META[targetBranch].labelFa,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'خطا در تحلیل اصطلاح حقوقی.');
        return;
      }

      const querySummary =
        targetMode === 'compare' ? `${cleanFirst} در برابر ${cleanSecond}` : cleanFirst;
      const creditCheck = await consumeAiCredit(
        targetMode === 'compare' ? 'compare' : 'analyze',
        querySummary,
        1
      );
      if (!creditCheck.ok) {
        setOutOfCredits(true);
        setError(creditCheck.error || 'اعتبار کافی نیست.');
        return;
      }

      setResult(data as AiAnalysisResult);
    } catch {
      setError('برقراری ارتباط با سرور امکان‌پذیر نشد. اتصال اینترنت را بررسی کنید.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery && initialQuery.trim()) {
      setWorkbenchTool('term_compare');
      setMode('term');
      setTerm(initialQuery.trim());
      if (user) {
        void runAnalysis('term', initialQuery.trim(), '', branch);
      }
      onClearInitialQuery?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runAnalysis(mode, term, secondTerm, branch);
  };

  const handleSuggestion = (s: (typeof SUGGESTIONS)[number]) => {
    setMode(s.mode);
    setTerm(s.term);
    setSecondTerm(s.secondTerm ?? '');
    setBranch(s.branch);
    void runAnalysis(s.mode, s.term, s.secondTerm ?? '', s.branch);
  };

  const handleSaveAnalysis = async () => {
    if (!result) return;
    if (!user) {
      const ok = await signInWithGoogle();
      if (!ok) return;
    }
    await saveAiAnalysis(result);
    setSavedAsAnalysis(true);
    onToast('تحلیل در بایگانی ابری ذخیره شد.');
  };

  const handleSaveToGlossaryBookmarks = async () => {
    if (!result) return;
    if (!user) {
      const ok = await signInWithGoogle();
      if (!ok) return;
    }
    const validBranch = (
      ['civil', 'criminal', 'commercial', 'procedure', 'public'].includes(result.branch)
        ? result.branch
        : branch
    ) as LegalBranch;

    await saveTermBookmark(
      {
        id: toSafeDocId('ai-term', result.titleFa || result.query),
        titleFa: result.titleFa || result.query,
        titleEn: result.titleEn || '',
        branch: validBranch,
        definitionFa: result.summary,
        legalBasis: result.legalBasis || 'بررسی تحلیلی هوش مصنوعی',
        source: 'ai',
      },
      '',
      'learning'
    );
    setSavedAsTerm(true);
    onToast('به فهرست نشانک‌های شما افزوده شد.');
  };

  const workbenchTabs: Array<{
    id: 'term_compare' | Stage2AiToolMode;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'term_compare', label: 'تحلیل و مقایسه اصطلاح', icon: Sparkles },
    { id: 'contract_review', label: 'ریسک‌سنجی قرارداد', icon: ShieldAlert },
    { id: 'verdict_analyzer', label: 'تحلیل رأی دادگاه', icon: Gavel },
    { id: 'translator', label: 'مترجم حقوقی (Fa ⇄ En)', icon: Languages },
    { id: 'scenario', label: 'جستجوی سناریومحور', icon: Compass },
  ];

  return (
    <div className="space-y-5">
      {/* AI Legal Workbench Tool Switcher */}
      <div
        role="tablist"
        aria-label="ابزارهای دستیار هوشمند حقوقی"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 p-1.5 rounded-2xl bg-[#F3EEE3] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550]"
      >
        {workbenchTabs.map((tab) => {
          const Icon = tab.icon;
          const active = workbenchTool === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setWorkbenchTool(tab.id)}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4] shadow-xs'
                  : 'text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active ? 'text-[#B48A3E] dark:text-[#D4A95A]' : 'text-[#8E95A0] dark:text-[#7E8EA6]'
                }`}
              />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {workbenchTool !== 'term_compare' ? (
        <AILegalToolsPanel
          activeTool={workbenchTool}
          onGoToAccount={onGoToAccount}
          onOpenGlossaryTerm={onOpenGlossaryTerm}
          onGoToPetition={onGoToPetition}
          onToast={onToast}
        />
      ) : (
        <div className="lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start space-y-6 lg:space-y-0">
      {/* Input Form Column */}
      <div className="lg:col-span-5 bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
            <span>{profile?.plan === 'pro' ? 'اشتراک حرفه‌ای (Pro)' : 'اشتراک رایگان'}</span>
            <span className="tabular-nums">
              {user
                ? `${(profile?.creditsRemaining ?? 0).toLocaleString('fa-IR')} اعتبار باقی‌مانده`
                : 'ورود برای دریافت ۱۰ اعتبار رایگان'}
            </span>
          </div>
          <h2 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
            دستیار تحلیلی ترمینولوژی حقوق
          </h2>
          <p className="text-xs sm:text-sm text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
            هر اصطلاح یا جفت مفهوم حقوقی را وارد کنید تا معادل انگلیسی، مبنای قانونی، مثال پرونده‌ای و وجه افتراق آن تولید شود.
          </p>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-2xl">
          <button
            type="button"
            onClick={() => setMode('term')}
            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              mode === 'term'
                ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4] shadow-xs'
                : 'text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
            }`}
          >
            <Sparkles className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
            <span>تحلیل یک اصطلاح</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('compare')}
            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              mode === 'compare'
                ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4] shadow-xs'
                : 'text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
            }`}
          >
            <GitCompareArrows className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
            <span>مقایسه دو اصطلاح</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="ai-term-1" className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
              {mode === 'compare' ? 'اصطلاح اول' : 'اصطلاح یا عبارت حقوقی'}
            </label>
            <input
              id="ai-term-1"
              type="text"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              maxLength={200}
              placeholder={mode === 'compare' ? 'مثلاً: فسخ' : 'مثلاً: حق حبس یا Estoppel'}
              className="w-full min-h-[48px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/60 dark:bg-[#0F1C30] px-3.5 py-2.5 text-sm text-[#13294B] dark:text-[#F5EFE4] placeholder:text-[#8E95A0] dark:placeholder:text-[#6E7C91] focus:outline-none focus:border-[#B48A3E]"
            />
          </div>

          {mode === 'compare' && (
            <div className="space-y-1.5">
              <label htmlFor="ai-term-2" className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                اصطلاح دوم
              </label>
              <input
                id="ai-term-2"
                type="text"
                value={secondTerm}
                onChange={(e) => setSecondTerm(e.target.value)}
                maxLength={200}
                placeholder="مثلاً: ابطال"
                className="w-full min-h-[48px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/60 dark:bg-[#0F1C30] px-3.5 py-2.5 text-sm text-[#13294B] dark:text-[#F5EFE4] placeholder:text-[#8E95A0] dark:placeholder:text-[#6E7C91] focus:outline-none focus:border-[#B48A3E]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="ai-branch" className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
              شاخه حقوقی مرتبط
            </label>
            <select
              id="ai-branch"
              value={branch}
              onChange={(e) => setBranch(e.target.value as LegalBranch)}
              className="w-full min-h-[48px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/60 dark:bg-[#0F1C30] px-3.5 py-2.5 text-sm text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
            >
              {(Object.keys(BRANCH_META) as LegalBranch[]).map((key) => (
                <option key={key} value={key}>
                  {BRANCH_META[key].labelFa}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] disabled:opacity-60 transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>در حال تحلیل حقوقی...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-[#B48A3E] dark:text-[#0B1424]" />
                <span>{mode === 'compare' ? 'مقایسه و تحلیل تخصصی' : 'دریافت مثال و تحلیل'}</span>
              </>
            )}
          </button>
        </form>

        {/* Quick Prompts */}
        <div className="pt-3 border-t border-[#E5DDD0] dark:border-[#243550] space-y-2">
          <div className="text-xs font-medium text-[#5C6470] dark:text-[#A9B5C7]">پیشنهادهای پرکاربرد</div>
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => handleSuggestion(s)}
                disabled={loading}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] transition-colors whitespace-nowrap shrink-0"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Output Column */}
      <div className="lg:col-span-7 space-y-4">
        {error && (
          <div className="bg-[#FDF4F3] dark:bg-[#2E1614] border border-[#E2B5AF] dark:border-[#6B332D] rounded-3xl p-5 space-y-3 text-sm text-[#8A2C22] dark:text-[#F4B4AE] leading-relaxed">
            <p>{error}</p>
            {outOfCredits && onGoToAccount && (
              <button
                type="button"
                onClick={onGoToAccount}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium"
              >
                مشاهده پلن‌ها و ارتقا به پرو
              </button>
            )}
          </div>
        )}

        {loading && (
          <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-6 space-y-4 animate-pulse">
            <div className="h-4 bg-[#E5DDD0] dark:bg-[#243550] rounded w-1/3" />
            <div className="h-7 bg-[#E5DDD0] dark:bg-[#243550] rounded w-2/3" />
            <div className="space-y-2 pt-2">
              <div className="h-3.5 bg-[#E5DDD0] dark:bg-[#243550] rounded w-full" />
              <div className="h-3.5 bg-[#E5DDD0] dark:bg-[#243550] rounded w-11/12" />
              <div className="h-3.5 bg-[#E5DDD0] dark:bg-[#243550] rounded w-4/5" />
            </div>
            <div className="h-24 bg-[#FAF7F0] dark:bg-[#0F1C30] rounded-2xl border border-[#E5DDD0] dark:border-[#243550]" />
          </div>
        )}

        {!loading && !error && !result && (
          <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] mx-auto flex items-center justify-center text-[#B48A3E] dark:text-[#D4A95A]">
              <Scale className="w-6 h-6" />
            </div>
            <h3 className="font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
              آماده تحلیل و مثال‌سازی حقوقی
            </h3>
            <p className="text-sm text-[#5C6470] dark:text-[#A9B5C7] max-w-md mx-auto leading-relaxed">
              یک اصطلاح حقوقی بنویسید یا یکی از پیشنهادهای آماده را انتخاب کنید تا تحلیل دقیق، معادل انگلیسی و مثال‌های واقعی پرونده‌ای را مشاهده کنید.
            </p>
          </div>
        )}

        {!loading && result && (
          <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-7 space-y-5">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                <span>{result.branchLabel}</span>
                {result.titleEn && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span dir="ltr" className="font-latin-legal italic text-sm">
                      {result.titleEn}
                    </span>
                  </>
                )}
              </div>
              <h3 className="font-display-legal text-2xl sm:text-3xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
                {result.titleFa}
              </h3>
            </div>

            <p className="text-[15px] leading-7 text-[#13294B] dark:text-[#F5EFE4]">{result.summary}</p>

            {result.legalBasis && (
              <div className="pt-3 border-t border-[#E5DDD0] dark:border-[#243550] flex items-center gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                <Scale className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A] shrink-0" />
                <span className="font-medium text-[#13294B] dark:text-[#F5EFE4]">مبنای قانونی:</span>
                <span className="tabular-nums">{result.legalBasis}</span>
              </div>
            )}

            {result.examples.length > 0 && (
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-[#5C6470] dark:text-[#A9B5C7]">
                  مثال‌های عملی در پرونده و قرارداد
                </div>
                <div className="space-y-2.5">
                  {result.examples.map((ex, idx) => (
                    <div
                      key={idx}
                      className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 text-sm leading-6 text-[#13294B] dark:text-[#F5EFE4]"
                    >
                      {ex}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {result.comparisonPoints.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#E5DDD0] dark:border-[#243550]">
                <div className="text-xs font-semibold text-[#5C6470] dark:text-[#A9B5C7]">
                  وجوه افتراق و نکات کلیدی
                </div>
                <ul className="space-y-2 text-sm leading-6 text-[#13294B] dark:text-[#F5EFE4] list-disc pr-5">
                  {result.comparisonPoints.map((pt, idx) => (
                    <li key={idx}>{pt}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Save Actions */}
            <div className="pt-4 border-t border-[#E5DDD0] dark:border-[#243550] flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleSaveAnalysis}
                disabled={savedAsAnalysis}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center gap-1.5 hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] disabled:opacity-65 transition-colors whitespace-nowrap shrink-0"
              >
                {savedAsAnalysis ? <Check className="w-4 h-4" /> : <Sparkles className="w-4 h-4 text-[#B48A3E] dark:text-[#0B1424]" />}
                <span>{savedAsAnalysis ? 'در بایگانی ذخیره شد' : 'ذخیره تحلیل در حساب'}</span>
              </button>

              <button
                type="button"
                onClick={handleSaveToGlossaryBookmarks}
                disabled={savedAsTerm}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1.5 hover:bg-[#FAF7F0] dark:hover:bg-[#192B47] disabled:opacity-65 transition-colors whitespace-nowrap shrink-0"
              >
                {savedAsTerm ? <Check className="w-4 h-4" /> : <Bookmark className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />}
                <span>{savedAsTerm ? 'به نشانک‌ها افزوده شد' : 'افزودن به واژگان نشان‌شده'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
      </div>
      )}
    </div>
  );
};
