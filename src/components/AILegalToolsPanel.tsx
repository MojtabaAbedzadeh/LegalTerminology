import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Compass,
  Copy,
  FileSearch,
  FileSignature,
  Gavel,
  Languages,
  Loader2,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { apiUrl, buildApiHeaders } from '../lib/dotnetClient';
import {
  BRANCH_META,
  ContractReviewResult,
  LegalTerm,
  LegalTranslationResult,
  ScenarioSearchResult,
  VerdictAnalysisResult,
} from '../types/legal';

export type Stage2AiToolMode =
  | 'contract_review'
  | 'verdict_analyzer'
  | 'translator'
  | 'scenario';

interface AILegalToolsPanelProps {
  activeTool: Stage2AiToolMode;
  onGoToAccount?: () => void;
  onOpenGlossaryTerm?: (term: LegalTerm) => void;
  onGoToPetition?: () => void;
  onToast: (msg: string) => void;
}

const SAMPLE_CONTRACT = `ماده ۳ — مبلغ و نحوه پرداخت: کل مبلغ قرارداد معادل ۵۰۰ میلیون تومان است که پرداخت آن منوط به رضایت کامل کارفرما بوده و کارفرما می‌تواند در هر زمان بدون اطلاع قبلی و بدون پرداخت هیچ‌گونه خسارتی قرارداد را یک‌طرفه فسخ نماید.
ماده ۵ — تضمین و خسارت: پیمانکار متعهد است در صورت هرگونه تأخیر، روزانه ۵ درصد از کل مبلغ قرارداد را به عنوان وجه التزام بپردازد و کلیه اختیارات قانونی خود از جمله طرح دعوا در مراجع قضایی را از خود سلب می‌نماید.`;

const SAMPLE_VERDICT = `رأی دادگاه: در خصوص دعوای خواهان آقای الف به طرفیت خوانده آقای ب به خواسته الزام به تنظیم سند رسمی یک دستگاه آپارتمان به استناد مبایعه‌نامه عادی مورخ ۱۴۰۱/۰۵/۱۲، نظر به اینکه استعلام ثبتی حکایت از در رهن بودن ملک نزد بانک دارد و خواهان دادخواست خود را صرفاً به طرفیت فروشنده مطرح کرده و بانک مرتهن را طرف دعوا قرار نداده است، دادگاه دعوا را به کیفیت مطروحه قابل استماع ندانسته و مستنداً به ماده ۲ قانون آیین دادرسی مدنی قرار عدم استماع دعوا صادر می‌نماید.`;

const SAMPLE_SCENARIOS = [
  'مستأجر پس از پایان قرارداد اجاره، ملک را تخلیه نمی‌کند و دو فقره چک بابت اجاره‌بهای ماه‌های آخر نیز برگشت خورده است.',
  'آپارتمانی را دو سال پیش به صورت عادی پیش‌خرید کرده‌ام اما سازنده نه واحد را تحویل می‌دهد و نه سند رسمی انتقال می‌دهد و از پاسخ‌گویی طفره می‌رود.',
  'کارفرما پس از ۳ سال همکاری بدون قرارداد کتبی، من را اخراج کرده و حق بیمه و سنوات و عیدی را پرداخت نمی‌کند.',
];

const SEVERITY_META: Record<'high' | 'medium' | 'low', { label: string; className: string }> = {
  high: {
    label: 'ریسک بالا',
    className:
      'text-[#8A2C22] dark:text-[#F4B4AE] bg-[#FDF4F3] dark:bg-[#2E1614] border-[#E2B5AF] dark:border-[#6B332D]',
  },
  medium: {
    label: 'ریسک متوسط',
    className:
      'text-[#6E5119] dark:text-[#E8C884] bg-[#FBF5E8] dark:bg-[#231D11] border-[#D8C39A] dark:border-[#6B5427]',
  },
  low: {
    label: 'ریسک پایین',
    className:
      'text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/60',
  },
};

export const AILegalToolsPanel: React.FC<AILegalToolsPanelProps> = ({
  activeTool,
  onGoToAccount,
  onOpenGlossaryTerm,
  onGoToPetition,
  onToast,
}) => {
  const { backendMode, user, profile, allTerms, signInWithGoogle, consumeAiCredit } = useFirebase();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outOfCredits, setOutOfCredits] = useState(false);

  // 1. Contract Reviewer State
  const [contractType, setContractType] = useState('قرارداد تجاری و خدمات');
  const [partyRole, setPartyRole] = useState('پیمانکار / طرف دوم');
  const [contractText, setContractText] = useState('');
  const [contractResult, setContractResult] = useState<ContractReviewResult | null>(null);

  // 2. Verdict Analyzer State
  const [caseType, setCaseType] = useState('دعوای حقوقی بدوی');
  const [clientPosition, setClientPosition] = useState('محکوم‌علیه (متقاضی تجدیدنظر / نقض رأی)');
  const [verdictText, setVerdictText] = useState('');
  const [verdictResult, setVerdictResult] = useState<VerdictAnalysisResult | null>(null);

  // 3. Legal Translator State
  const [direction, setDirection] = useState<'fa-to-en' | 'en-to-fa'>('fa-to-en');
  const [docStyle, setDocStyle] = useState('قراردادی و تجاری رسمی');
  const [sourceText, setSourceText] = useState('');
  const [translationResult, setTranslationResult] = useState<LegalTranslationResult | null>(null);

  // 4. Scenario Finder State
  const [scenarioText, setScenarioText] = useState('');
  const [scenarioResult, setScenarioResult] = useState<ScenarioSearchResult | null>(null);

  const matchedGlossaryTerms = useMemo(() => {
    if (!scenarioResult?.relatedTermKeywords?.length) return [];
    const keywords = scenarioResult.relatedTermKeywords
      .map((k) => k.trim().toLowerCase())
      .filter((k) => k.length >= 2);
    if (keywords.length === 0) return [];

    const scored: Array<{ term: LegalTerm; score: number }> = [];
    for (const term of allTerms) {
      const titleFa = term.titleFa.toLowerCase();
      const defFa = term.definitionFa.toLowerCase();
      let score = 0;
      for (const kw of keywords) {
        if (titleFa === kw) score += 10;
        else if (titleFa.includes(kw)) score += 6;
        else if (kw.includes(titleFa) && titleFa.length >= 3) score += 5;
        else if (defFa.includes(kw)) score += 1;
      }
      if (score > 0) {
        scored.push({ term, score });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 8).map((s) => s.term);
  }, [scenarioResult, allTerms]);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(`${label} کپی شد.`);
    } catch {
      onToast('امکان کپی خودکار نبود؛ لطفاً متن را دستی انتخاب کنید.');
    }
  };

  const handleTextFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 300_000) {
      onToast('حجم فایل متنی نباید بیشتر از ۳۰۰ کیلوبایت باشد.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setter(reader.result.slice(0, 14800));
        onToast(`فایل «${file.name}» بارگذاری شد.`);
      }
    };
    reader.onerror = () => onToast('خواندن فایل با خطا مواجه شد.');
    reader.readAsText(file, 'utf-8');
  };

  const ensureAuthAndCredits = async (cost: 1 | 2): Promise<boolean> => {
    setError(null);
    setOutOfCredits(false);

    if (!user) {
      if (backendMode === 'dotnet') {
        setError('برای استفاده از ابزارهای هوشمند، لطفاً ابتدا وارد حساب کاربری خود شوید.');
        onGoToAccount?.();
        return false;
      }
      const ok = await signInWithGoogle();
      if (!ok) return false;
    }

    if ((profile?.creditsRemaining ?? 0) < cost) {
      setOutOfCredits(true);
      setError(
        cost === 2
          ? 'برای اجرای این بررسی تخصصی حداقل ۲ اعتبار هوش مصنوعی نیاز است. از بخش حساب کاربری بسته اعتباری یا اشتراک پرو تهیه کنید.'
          : 'اعتبار هوش مصنوعی شما کافی نیست. لطفاً از بخش حساب کاربری اعتبار تهیه کنید.'
      );
      return false;
    }
    return true;
  };

  const runContractReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (contractText.trim().length < 30) {
      setError('لطفاً متن قرارداد یا بندهای مورد بررسی را وارد کنید (حداقل ۳۰ کاراکتر).');
      return;
    }
    if (!(await ensureAuthAndCredits(2))) return;

    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/ai/review-contract'), {
        method: 'POST',
        headers: buildApiHeaders({}, await user?.getIdToken()),
        body: JSON.stringify({ contractText, contractType, partyRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'بررسی قرارداد با خطا مواجه شد.');
        return;
      }
      const creditCheck = await consumeAiCredit(
        'clause',
        `ریسک‌سنجی قرارداد: ${contractType} (${partyRole})`,
        2
      );
      if (!creditCheck.ok) {
        setOutOfCredits(true);
        setError(creditCheck.error || 'اعتبار کافی نیست.');
        return;
      }
      setContractResult(data as ContractReviewResult);
    } catch {
      setError('برقراری ارتباط با سرور امکان‌پذیر نشد.');
    } finally {
      setLoading(false);
    }
  };

  const runVerdictAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verdictText.trim().length < 30) {
      setError('لطفاً متن رأی دادگاه یا خلاصه پرونده را وارد کنید (حداقل ۳۰ کاراکتر).');
      return;
    }
    if (!(await ensureAuthAndCredits(2))) return;

    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/ai/analyze-verdict'), {
        method: 'POST',
        headers: buildApiHeaders({}, await user?.getIdToken()),
        body: JSON.stringify({ verdictText, caseType, clientPosition }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تحلیل رأی دادگاه با خطا مواجه شد.');
        return;
      }
      const creditCheck = await consumeAiCredit(
        'petition',
        `تحلیل رأی دادگاه: ${caseType}`,
        2
      );
      if (!creditCheck.ok) {
        setOutOfCredits(true);
        setError(creditCheck.error || 'اعتبار کافی نیست.');
        return;
      }
      setVerdictResult(data as VerdictAnalysisResult);
    } catch {
      setError('برقراری ارتباط با سرور امکان‌پذیر نشد.');
    } finally {
      setLoading(false);
    }
  };

  const runTranslation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sourceText.trim().length < 5) {
      setError('لطفاً متن حقوقی مورد نظر برای ترجمه را وارد کنید.');
      return;
    }
    if (!(await ensureAuthAndCredits(1))) return;

    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/ai/translate'), {
        method: 'POST',
        headers: buildApiHeaders({}, await user?.getIdToken()),
        body: JSON.stringify({ text: sourceText, direction, documentStyle: docStyle }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'ترجمه تخصصی با خطا مواجه شد.');
        return;
      }
      const creditCheck = await consumeAiCredit(
        'analyze',
        `ترجمه حقوقی (${direction === 'fa-to-en' ? 'فارسی به انگلیسی' : 'انگلیسی به فارسی'})`,
        1
      );
      if (!creditCheck.ok) {
        setOutOfCredits(true);
        setError(creditCheck.error || 'اعتبار کافی نیست.');
        return;
      }
      setTranslationResult(data as LegalTranslationResult);
    } catch {
      setError('برقراری ارتباط با سرور امکان‌پذیر نشد.');
    } finally {
      setLoading(false);
    }
  };

  const runScenarioFinder = async (e?: React.FormEvent, overrideText?: string) => {
    e?.preventDefault();
    const target = (overrideText ?? scenarioText).trim();
    if (target.length < 15) {
      setError('لطفاً شرح وضعیت یا مشکل حقوقی خود را با جزئیات کافی وارد کنید (حداقل ۱۵ کاراکتر).');
      return;
    }
    if (!(await ensureAuthAndCredits(1))) return;

    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/ai/scenario'), {
        method: 'POST',
        headers: buildApiHeaders({}, await user?.getIdToken()),
        body: JSON.stringify({ scenarioText: target }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تحلیل سناریو با خطا مواجه شد.');
        return;
      }
      const creditCheck = await consumeAiCredit(
        'analyze',
        `جستجوی سناریومحور: ${target.slice(0, 80)}`,
        1
      );
      if (!creditCheck.ok) {
        setOutOfCredits(true);
        setError(creditCheck.error || 'اعتبار کافی نیست.');
        return;
      }
      setScenarioResult(data as ScenarioSearchResult);
    } catch {
      setError('برقراری ارتباط با سرور امکان‌پذیر نشد.');
    } finally {
      setLoading(false);
    }
  };

  const renderErrorBox = () =>
    error ? (
      <div className="bg-[#FDF4F3] dark:bg-[#2E1614] border border-[#E2B5AF] dark:border-[#6B332D] rounded-3xl p-5 space-y-3 text-sm text-[#8A2C22] dark:text-[#F4B4AE] leading-relaxed">
        <p>{error}</p>
        {outOfCredits && onGoToAccount && (
          <button
            type="button"
            onClick={onGoToAccount}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium"
          >
            مشاهده پلن‌ها و تهیه اعتبار
          </button>
        )}
      </div>
    ) : null;

  const renderLoadingBox = (label: string) => (
    <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-6 space-y-4 animate-pulse">
      <div className="text-xs font-medium text-[#B48A3E] dark:text-[#D4A95A]">{label}</div>
      <div className="h-6 bg-[#E5DDD0] dark:bg-[#243550] rounded w-2/3" />
      <div className="space-y-2 pt-1">
        <div className="h-3.5 bg-[#E5DDD0] dark:bg-[#243550] rounded w-full" />
        <div className="h-3.5 bg-[#E5DDD0] dark:bg-[#243550] rounded w-11/12" />
        <div className="h-3.5 bg-[#E5DDD0] dark:bg-[#243550] rounded w-4/5" />
      </div>
      <div className="h-24 bg-[#FAF7F0] dark:bg-[#0F1C30] rounded-2xl border border-[#E5DDD0] dark:border-[#243550]" />
    </div>
  );

  // =========================================================================
  // 1. CONTRACT RISK REVIEWER
  // =========================================================================
  if (activeTool === 'contract_review') {
    const overallMeta = contractResult
      ? SEVERITY_META[contractResult.overallRiskLevel] ?? SEVERITY_META.medium
      : null;

    return (
      <div className="lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start space-y-6 lg:space-y-0">
        <form
          onSubmit={(e) => void runContractReview(e)}
          className="lg:col-span-5 bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-4"
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
              <span>هزینه بررسی تخصصی: ۲ اعتبار</span>
              <span className="tabular-nums">
                {user
                  ? `${(profile?.creditsRemaining ?? 0).toLocaleString('fa-IR')} اعتبار`
                  : backendMode === 'dotnet' ? 'ورود به حساب' : 'ورود با گوگل'}
              </span>
            </div>
            <h2 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
              بررسی و ریسک‌سنجی قرارداد
            </h2>
            <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
              متن قرارداد یا شروط مشکوک را بچسبانید تا بندهای پرریسک، تعارض با قوانین آمره و متن جایگزین اصلاح‌شده استخراج شود.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                نوع قرارداد
              </label>
              <select
                value={contractType}
                onChange={(e) => setContractType(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
              >
                <option value="قرارداد تجاری و خدمات">قرارداد تجاری و خدمات</option>
                <option value="مبایعه‌نامه و پیش‌فروش ملک">مبایعه‌نامه و پیش‌فروش ملک</option>
                <option value="قرارداد اجاره مسکونی / تجاری">قرارداد اجاره مسکونی / تجاری</option>
                <option value="قرارداد مشارکت در ساخت">قرارداد مشارکت در ساخت</option>
                <option value="قرارداد پیمانکاری">قرارداد پیمانکاری</option>
                <option value="قرارداد کار و همکاری">قرارداد کار و همکاری</option>
                <option value="توافق‌نامه محرمانگی (NDA)">توافق‌نامه محرمانگی (NDA)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                بررسی به نفع کدام طرف؟
              </label>
              <input
                type="text"
                value={partyRole}
                onChange={(e) => setPartyRole(e.target.value)}
                placeholder="مثلاً خریدار، مستأجر، پیمانکار"
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                متن قرارداد یا بندها
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setContractText(SAMPLE_CONTRACT)}
                  className="text-[11px] font-medium text-[#B48A3E] dark:text-[#D4A95A] hover:underline"
                >
                  درج نمونه آزمایشی
                </button>
                <label className="text-[11px] font-medium text-[#13294B] dark:text-[#F5EFE4] hover:text-[#B48A3E] cursor-pointer inline-flex items-center gap-1">
                  <Upload className="w-3.5 h-3.5" />
                  <span>فایل متنی</span>
                  <input
                    type="file"
                    accept=".txt,.md,text/plain"
                    onChange={(e) => handleTextFileUpload(e, setContractText)}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
            <textarea
              rows={8}
              value={contractText}
              onChange={(e) => setContractText(e.target.value)}
              maxLength={15000}
              placeholder="متن کامل قرارداد یا ماده‌های حساس را اینجا بچسبانید..."
              className="w-full rounded-2xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/70 dark:bg-[#0F1C30] p-3.5 text-sm leading-6 text-[#13294B] dark:text-[#F5EFE4] placeholder:text-[#8E95A0] focus:outline-none focus:border-[#B48A3E]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] disabled:opacity-60 transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>در حال بررسی بندها و ریسک‌ها...</span>
              </>
            ) : (
              <>
                <ShieldAlert className="w-4 h-4 text-[#B48A3E] dark:text-[#0B1424]" />
                <span>شروع ریسک‌سنجی قرارداد</span>
              </>
            )}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          {renderErrorBox()}
          {loading && renderLoadingBox('در حال ممیزی حقوقی شروط قراردادی و تطبیق با قوانین آمره...')}

          {!loading && !error && !contractResult && (
            <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] mx-auto flex items-center justify-center text-[#B48A3E] dark:text-[#D4A95A]">
                <FileSearch className="w-6 h-6" />
              </div>
              <h3 className="font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
                ممیزی هوشمند قراردادها پیش از امضا
              </h3>
              <p className="text-sm text-[#5C6470] dark:text-[#A9B5C7] max-w-md mx-auto leading-relaxed">
                بندهای یک‌طرفه، جریمه‌های نامتعارف، شروط باطل و بندهای جاافتاده را شناسایی و متن اصلاح‌شده آماده جایگزینی دریافت کنید.
              </p>
            </div>
          )}

          {!loading && contractResult && overallMeta && (
            <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7] flex items-center gap-2">
                    <span>{contractType}</span>
                    <span aria-hidden="true">·</span>
                    <span>دیدگاه: {partyRole}</span>
                  </div>
                  <h3 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
                    گزارش ریسک‌سنجی قرارداد
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap ${overallMeta.className}`}
                  >
                    {overallMeta.label}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        `گزارش ریسک‌سنجی قرارداد (${contractType} - از دیدگاه ${partyRole}):\n` +
                          `ارزیابی کلی: ${overallMeta.label}\n${contractResult.summaryFa}\n\n` +
                          `بندهای پرریسک:\n` +
                          contractResult.risks
                            .map(
                              (r, i) =>
                                `${i + 1}. ${r.title} (${r.clauseRef}):\n- ایراد: ${r.issueFa}\n- اثر حقوقی: ${r.legalConflictFa}\n- متن پیشنهادی جایگزین: ${r.suggestedRewriteFa}`
                            )
                            .join('\n\n') +
                          `\n\nبندهای حفاظتی جاافتاده:\n- ${contractResult.missingClauses.join('\n- ')}`,
                        'گزارش ریسک‌سنجی قرارداد'
                      )
                    }
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E5DDD0] dark:border-[#243550] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#B48A3E]" />
                    <span>کپی گزارش</span>
                  </button>
                </div>
              </div>

              <p className="text-sm leading-7 text-[#13294B] dark:text-[#F5EFE4]">
                {contractResult.summaryFa}
              </p>

              {/* Risk Items */}
              {contractResult.risks.length > 0 && (
                <div className="divide-y divide-[#EFE9DE] dark:divide-[#203049] border-t border-b border-[#EFE9DE] dark:border-[#203049]">
                  {contractResult.risks.map((risk, idx) => {
                    const sev = SEVERITY_META[risk.severity] ?? SEVERITY_META.medium;
                    return (
                      <div key={idx} className="py-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-sm font-bold text-[#13294B] dark:text-[#F5EFE4]">
                            {idx + 1}. {risk.title}
                            {risk.clauseRef ? (
                              <span className="font-normal text-xs text-[#5C6470] dark:text-[#A9B5C7] mr-2">
                                ({risk.clauseRef})
                              </span>
                            ) : null}
                          </div>
                          <span className={`px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${sev.className}`}>
                            {sev.label}
                          </span>
                        </div>
                        <p className="text-xs leading-6 text-[#13294B] dark:text-[#F5EFE4]">
                          <strong className="text-[#5C6470] dark:text-[#A9B5C7]">شرح ریسک: </strong>
                          {risk.issueFa}
                        </p>
                        <p className="text-xs leading-6 text-[#8A2C22] dark:text-[#F4B4AE]">
                          <strong>تعارض / اثر حقوقی: </strong>
                          {risk.legalConflictFa}
                        </p>
                        <div className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] p-3.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#B48A3E] dark:text-[#D4A95A]">
                              متن جایگزین پیشنهادی (اصلاح‌شده)
                            </span>
                            <button
                              type="button"
                              onClick={() => void copyText(risk.suggestedRewriteFa, 'متن بند اصلاح‌شده')}
                              className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B] dark:hover:text-[#F5EFE4] inline-flex items-center gap-1"
                            >
                              <Copy className="w-3 h-3" />
                              <span>کپی بند</span>
                            </button>
                          </div>
                          <p className="text-xs leading-6 text-[#13294B] dark:text-[#F5EFE4]">
                            {risk.suggestedRewriteFa}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Missing Clauses & Negotiation Tips */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                {contractResult.missingClauses.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4]">
                      بندهای حفاظتی جاافتاده
                    </h4>
                    <ul className="space-y-1.5 text-xs leading-6 text-[#5C6470] dark:text-[#A9B5C7] list-disc pr-4">
                      {contractResult.missingClauses.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {contractResult.negotiationTips.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4]">
                      توصیه‌های مذاکره پیش از امضا
                    </h4>
                    <ul className="space-y-1.5 text-xs leading-6 text-[#5C6470] dark:text-[#A9B5C7] list-disc pr-4">
                      {contractResult.negotiationTips.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. COURT VERDICT & CASE ANALYZER
  // =========================================================================
  if (activeTool === 'verdict_analyzer') {
    return (
      <div className="lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start space-y-6 lg:space-y-0">
        <form
          onSubmit={(e) => void runVerdictAnalysis(e)}
          className="lg:col-span-5 bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-4"
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
              <span>هزینه تحلیل رأی: ۲ اعتبار</span>
              <span className="tabular-nums">
                {user
                  ? `${(profile?.creditsRemaining ?? 0).toLocaleString('fa-IR')} اعتبار`
                  : backendMode === 'dotnet' ? 'ورود به حساب' : 'ورود با گوگل'}
              </span>
            </div>
            <h2 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
              خلاصه‌ساز و تحلیل رأی دادگاه
            </h2>
            <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
              متن رأی بدوی یا پرونده را وارد کنید تا خلاصه، استدلال قاضی، جهات نقض (ماده ۳۴۸ ق.آ.د.م / ۴۳۴ ق.آ.د.ک) و محورهای لایحه تجدیدنظر استخراج شود.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                نوع پرونده
              </label>
              <select
                value={caseType}
                onChange={(e) => setCaseType(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
              >
                <option value="دعوای حقوقی بدوی">دعوای حقوقی بدوی</option>
                <option value="پرونده کیفری">پرونده کیفری</option>
                <option value="دعوای خانواده">دعوای خانواده</option>
                <option value="دعوای تجاری و اسناد">دعوای تجاری و اسناد</option>
                <option value="پرونده دیوان عدالت اداری">دیوان عدالت اداری</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                جایگاه موکل
              </label>
              <select
                value={clientPosition}
                onChange={(e) => setClientPosition(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
              >
                <option value="محکوم‌علیه (متقاضی تجدیدنظر / نقض رأی)">محکوم‌علیه (تجدیدنظرخواه)</option>
                <option value="محکوم‌له (دفاع و ابرام رأی در تجدیدنظر)">محکوم‌له (تجدیدنظرخوانده)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                متن دادنامه یا شرح پرونده
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVerdictText(SAMPLE_VERDICT)}
                  className="text-[11px] font-medium text-[#B48A3E] dark:text-[#D4A95A] hover:underline"
                >
                  درج رأی نمونه
                </button>
                <label className="text-[11px] font-medium text-[#13294B] dark:text-[#F5EFE4] hover:text-[#B48A3E] cursor-pointer inline-flex items-center gap-1">
                  <Upload className="w-3.5 h-3.5" />
                  <span>فایل متنی</span>
                  <input
                    type="file"
                    accept=".txt,.md,text/plain"
                    onChange={(e) => handleTextFileUpload(e, setVerdictText)}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
            <textarea
              rows={8}
              value={verdictText}
              onChange={(e) => setVerdictText(e.target.value)}
              maxLength={15000}
              placeholder="متن کامل رأی دادگاه (بدون نیاز به نام واقعی اشخاص) را اینجا وارد کنید..."
              className="w-full rounded-2xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/70 dark:bg-[#0F1C30] p-3.5 text-sm leading-6 text-[#13294B] dark:text-[#F5EFE4] placeholder:text-[#8E95A0] focus:outline-none focus:border-[#B48A3E]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] disabled:opacity-60 transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>در حال تحلیل دادنامه و جهات نقض...</span>
              </>
            ) : (
              <>
                <Gavel className="w-4 h-4 text-[#B48A3E] dark:text-[#0B1424]" />
                <span>تحلیل رأی و استخراج جهات نقض</span>
              </>
            )}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          {renderErrorBox()}
          {loading && renderLoadingBox('در حال استخراج استدلال دادگاه و تطبیق با جهات تجدیدنظرخواهی...')}

          {!loading && !error && !verdictResult && (
            <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] mx-auto flex items-center justify-center text-[#B48A3E] dark:text-[#D4A95A]">
                <Gavel className="w-6 h-6" />
              </div>
              <h3 className="font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
                کالبدشکافی دادنامه و طراحی دفاعیه تجدیدنظر
              </h3>
              <p className="text-sm text-[#5C6470] dark:text-[#A9B5C7] max-w-md mx-auto leading-relaxed">
                متن رأی را وارد کنید تا خلاصه پرونده، جهات قانونی نقض، استدلال‌های دفاعی و چک‌لیست اقدامات شکلی پیش از ثبت لایحه را دریافت کنید.
              </p>
            </div>
          )}

          {!loading && verdictResult && (
            <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                    {caseType} · {clientPosition}
                  </div>
                  <h3 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
                    تحلیل دادنامه و محورهای دفاعی
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      `خلاصه رأی:\n${verdictResult.summaryFa}\n\n` +
                        `استدلال دادگاه:\n${verdictResult.courtReasoningFa}\n\n` +
                        `جهات نقض و استدلال‌های لایحه:\n` +
                        verdictResult.appealGrounds
                          .map(
                            (g, i) =>
                              `${i + 1}. ${g.groundTitle} (${g.legalArticle}):\n${g.argumentFa}`
                          )
                          .join('\n\n') +
                        `\n\nنکات دفاعی تکمیلی:\n- ${verdictResult.defensePoints.join('\n- ')}`,
                      'گزارش تحلیل رأی'
                    )
                  }
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5 text-[#B48A3E]" />
                  <span>کپی محورهای لایحه</span>
                </button>
              </div>

              <div className="space-y-3 text-sm leading-7 text-[#13294B] dark:text-[#F5EFE4]">
                <p>{verdictResult.summaryFa}</p>
                <div className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] p-4 space-y-1">
                  <div className="text-xs font-bold text-[#B48A3E] dark:text-[#D4A95A]">
                    مبنای استدلال دادگاه صادرکننده رأی
                  </div>
                  <p className="text-xs leading-6 text-[#13294B] dark:text-[#F5EFE4]">
                    {verdictResult.courtReasoningFa}
                  </p>
                </div>
              </div>

              {verdictResult.appealGrounds.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-[#EFE9DE] dark:border-[#203049]">
                  <h4 className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4]">
                    جهات نقض و استدلال‌های مستند برای لایحه
                  </h4>
                  <div className="divide-y divide-[#EFE9DE] dark:divide-[#203049]">
                    {verdictResult.appealGrounds.map((g, i) => (
                      <div key={i} className="py-3 first:pt-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#13294B] dark:text-[#F5EFE4]">
                            {i + 1}. {g.groundTitle}
                          </span>
                          <span className="text-[11px] font-medium text-[#B48A3E] dark:text-[#D4A95A]">
                            {g.legalArticle}
                          </span>
                        </div>
                        <p className="text-xs leading-6 text-[#5C6470] dark:text-[#A9B5C7]">
                          {g.argumentFa}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#EFE9DE] dark:border-[#203049]">
                {verdictResult.defensePoints.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4]">
                      نکات دفاعی و اثباتی تکمیلی
                    </h4>
                    <ul className="space-y-1.5 text-xs leading-6 text-[#5C6470] dark:text-[#A9B5C7] list-disc pr-4">
                      {verdictResult.defensePoints.map((pt, i) => (
                        <li key={i}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {verdictResult.proceduralChecklist.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4]">
                      چک‌لیست شکلی و مواعد اقدام
                    </h4>
                    <ul className="space-y-1.5 text-xs leading-6 text-[#5C6470] dark:text-[#A9B5C7] list-disc pr-4">
                      {verdictResult.proceduralChecklist.map((pt, i) => (
                        <li key={i}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {verdictResult.weaknessesToAddress.length > 0 && (
                <div className="rounded-2xl border border-[#D8C39A] dark:border-[#6B5427] bg-[#FBF5E8] dark:bg-[#231D11] p-4 space-y-1.5">
                  <div className="text-xs font-bold text-[#6E5119] dark:text-[#E8C884]">
                    نقاط ضعف پرونده که باید در لایحه پاسخ داده شوند
                  </div>
                  <ul className="space-y-1 text-xs leading-6 text-[#6E5119] dark:text-[#E8C884] list-disc pr-4">
                    {verdictResult.weaknessesToAddress.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3. BIDIRECTIONAL LEGAL TRANSLATOR (FA <-> EN)
  // =========================================================================
  if (activeTool === 'translator') {
    return (
      <div className="lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start space-y-6 lg:space-y-0">
        <form
          onSubmit={(e) => void runTranslation(e)}
          className="lg:col-span-5 bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-4"
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
              <span>هزینه ترجمه تخصصی: ۱ اعتبار</span>
              <span className="tabular-nums">
                {user
                  ? `${(profile?.creditsRemaining ?? 0).toLocaleString('fa-IR')} اعتبار`
                  : backendMode === 'dotnet' ? 'ورود به حساب' : 'ورود با گوگل'}
              </span>
            </div>
            <h2 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
              مترجم تخصصی متون حقوقی
            </h2>
            <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
              ترجمه رسمی دوزبانه (فارسی ⇄ انگلیسی) با حفظ ترمینولوژی حقوقی، ساختار قراردادی و جدول معادل اصطلاحات کلیدی.
            </p>
          </div>

          {/* Direction Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-xl">
            <button
              type="button"
              onClick={() => setDirection('fa-to-en')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                direction === 'fa-to-en'
                  ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4]'
                  : 'text-[#5C6470] dark:text-[#A9B5C7]'
              }`}
            >
              فارسی ← انگلیسی حقوقی
            </button>
            <button
              type="button"
              onClick={() => setDirection('en-to-fa')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                direction === 'en-to-fa'
                  ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4]'
                  : 'text-[#5C6470] dark:text-[#A9B5C7]'
              }`}
            >
              انگلیسی ← فارسی حقوقی
            </button>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
              سبک نگارش ترجمه
            </label>
            <select
              value={docStyle}
              onChange={(e) => setDocStyle(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
            >
              <option value="قراردادی و تجاری رسمی">قراردادی و تجاری رسمی</option>
              <option value="دادرسی، دادنامه و اوراق قضایی">دادرسی، دادنامه و اوراق قضایی</option>
              <option value="اساسنامه و حقوق شرکت‌ها">اساسنامه و حقوق شرکت‌ها</option>
              <option value="حقوق بین‌الملل و داوری">حقوق بین‌الملل و داوری</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                متن مبدأ
              </label>
              <button
                type="button"
                onClick={() =>
                  setSourceText(
                    direction === 'fa-to-en'
                      ? 'طرفین توافق نمودند کلیه اختلافات ناشی از تفسیر یا اجرای این قرارداد، ابتدا از طریق مذاکره دوستانه و در صورت عدم حصول نتیجه ظرف سی روز، از طریق داوری مرکز داوری اتاق بازرگانی ایران به صورت قطعی و لازم‌الاجرا حل‌وفصل گردد.'
                      : 'Neither Party shall be liable for any failure or delay in performing its obligations under this Agreement to the extent that such failure or delay results from Force Majeure events beyond its reasonable control.'
                  )
                }
                className="text-[11px] font-medium text-[#B48A3E] dark:text-[#D4A95A] hover:underline"
              >
                درج متن نمونه
              </button>
            </div>
            <textarea
              rows={7}
              dir={direction === 'en-to-fa' ? 'ltr' : 'rtl'}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              maxLength={8000}
              placeholder={
                direction === 'fa-to-en'
                  ? 'بند قراردادی، متن لایحه یا مکاتبه فارسی را وارد کنید...'
                  : 'Paste English legal clause, contract excerpt, or judgment text...'
              }
              className="w-full rounded-2xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/70 dark:bg-[#0F1C30] p-3.5 text-sm leading-6 text-[#13294B] dark:text-[#F5EFE4] placeholder:text-[#8E95A0] focus:outline-none focus:border-[#B48A3E]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] disabled:opacity-60 transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>در حال ترجمه تخصصی حقوقی...</span>
              </>
            ) : (
              <>
                <Languages className="w-4 h-4 text-[#B48A3E] dark:text-[#0B1424]" />
                <span>ترجمه تخصصی + استخراج واژگان</span>
              </>
            )}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          {renderErrorBox()}
          {loading && renderLoadingBox('در حال معادل‌یابی دقیق حقوقی و بازنویسی رسمی...')}

          {!loading && !error && !translationResult && (
            <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] mx-auto flex items-center justify-center text-[#B48A3E] dark:text-[#D4A95A]">
                <ArrowLeftRight className="w-6 h-6" />
              </div>
              <h3 className="font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
                ترجمه دقیق با ترمینولوژی رسمی حقوقی
              </h3>
              <p className="text-sm text-[#5C6470] dark:text-[#A9B5C7] max-w-md mx-auto leading-relaxed">
                متن قرارداد یا سند حقوقی خود را به فارسی یا انگلیسی وارد کنید تا ترجمه استاندارد همراه با جدول اصطلاحات حقوقی استخراج‌شده دریافت کنید.
              </p>
            </div>
          )}

          {!loading && translationResult && (
            <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-7 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                    {translationResult.direction === 'fa-to-en'
                      ? 'ترجمه به انگلیسی حقوقی رسمی'
                      : 'ترجمه به فارسی حقوقی رسمی'}{' '}
                    · {docStyle}
                  </div>
                  <h3 className="font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4] mt-0.5">
                    متن ترجمه‌شده
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(translationResult.translatedText, 'متن ترجمه')}
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5 text-[#B48A3E]" />
                  <span>کپی ترجمه</span>
                </button>
              </div>

              <div
                dir={translationResult.direction === 'fa-to-en' ? 'ltr' : 'rtl'}
                className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] p-4 sm:p-5 text-sm leading-7 text-[#13294B] dark:text-[#F5EFE4] whitespace-pre-wrap"
              >
                {translationResult.translatedText}
              </div>

              {translationResult.keyTerms.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-[#EFE9DE] dark:border-[#203049]">
                  <h4 className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4]">
                    واژه‌نامه اصطلاحات کلیدی به‌کاررفته
                  </h4>
                  <div className="divide-y divide-[#EFE9DE] dark:divide-[#203049]">
                    {translationResult.keyTerms.map((item, idx) => (
                      <div key={idx} className="py-2.5 space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2 font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                          <span>{item.sourceTerm}</span>
                          <span className="text-[#B48A3E] dark:text-[#D4A95A]">⇄</span>
                          <span dir="auto" className="text-[#B48A3E] dark:text-[#D4A95A]">
                            {item.targetTerm}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
                          {item.noteFa}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {translationResult.draftingNotes.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-[#EFE9DE] dark:border-[#203049]">
                  <h4 className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4]">
                    نکات تطبیقی و نگارشی
                  </h4>
                  <ul className="space-y-1 text-xs leading-6 text-[#5C6470] dark:text-[#A9B5C7] list-disc pr-4">
                    {translationResult.draftingNotes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 4. SCENARIO-TO-LAW SEMANTIC FINDER
  // =========================================================================
  return (
    <div className="lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start space-y-6 lg:space-y-0">
      <form
        onSubmit={(e) => void runScenarioFinder(e)}
        className="lg:col-span-5 bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-4"
      >
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
            <span>هزینه مسیریابی حقوقی: ۱ اعتبار</span>
            <span className="tabular-nums">
              {user
                ? `${(profile?.creditsRemaining ?? 0).toLocaleString('fa-IR')} اعتبار`
                : backendMode === 'dotnet' ? 'ورود به حساب' : 'ورود با گوگل'}
            </span>
          </div>
          <h2 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
            جستجوی معنایی و سناریومحور
          </h2>
          <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
            مشکل حقوقی خود را به زبان ساده شرح دهید تا عنوان دقیق دعوا، مرجع صالح، مواد قانونی، نقشه راه اقدام و اصطلاحات مرتبط از بانک واژگان پیدا شود.
          </p>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
            شرح مشکل یا ماجرای پرونده
          </label>
          <textarea
            rows={6}
            value={scenarioText}
            onChange={(e) => setScenarioText(e.target.value)}
            maxLength={3500}
            placeholder="مثلاً: مستأجر پس از پایان قرارداد تخلیه نمی‌کند و دو چک اجاره برگشت خورده..."
            className="w-full rounded-2xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/70 dark:bg-[#0F1C30] p-3.5 text-sm leading-6 text-[#13294B] dark:text-[#F5EFE4] placeholder:text-[#8E95A0] focus:outline-none focus:border-[#B48A3E]"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[48px] rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] disabled:opacity-60 transition-colors"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>در حال توصیف حقوقی و یافتن عنوان دعوا...</span>
            </>
          ) : (
            <>
              <Compass className="w-4 h-4 text-[#B48A3E] dark:text-[#0B1424]" />
              <span>یافتن عنوان دعوا و نقشه راه قانونی</span>
            </>
          )}
        </button>

        <div className="pt-3 border-t border-[#E5DDD0] dark:border-[#243550] space-y-2">
          <div className="text-xs font-medium text-[#5C6470] dark:text-[#A9B5C7]">
            نمونه سناریوهای پرکاربرد
          </div>
          <div className="space-y-2">
            {SAMPLE_SCENARIOS.map((sample, idx) => (
              <button
                key={idx}
                type="button"
                disabled={loading}
                onClick={() => {
                  setScenarioText(sample);
                  void runScenarioFinder(undefined, sample);
                }}
                className="w-full text-right p-3 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs leading-5 text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] transition-colors"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>
      </form>

      <div className="lg:col-span-7 space-y-4">
        {renderErrorBox()}
        {loading && renderLoadingBox('در حال تطبیق سناریو با عناوین دعاوی، مراجع صالح و بانک واژگان...')}

        {!loading && !error && !scenarioResult && (
          <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] mx-auto flex items-center justify-center text-[#B48A3E] dark:text-[#D4A95A]">
              <Compass className="w-6 h-6" />
            </div>
            <h3 className="font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
              از شرح ساده ماجرا تا عنوان دقیق حقوقی
            </h3>
            <p className="text-sm text-[#5C6470] dark:text-[#A9B5C7] max-w-md mx-auto leading-relaxed">
              لازم نیست نام دقیق اصطلاح یا عنوان دعوا را بدانید؛ مشکل را به زبان عادی بنویسید تا مسیر قانونی، مرجع رسیدگی و واژه‌های مرتبط بانک دانشنامه به شما نمایش داده شود.
            </p>
          </div>
        )}

        {!loading && scenarioResult && (
          <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7] flex flex-wrap items-center gap-2">
                  <span>{BRANCH_META[scenarioResult.branch]?.labelFa || 'تحلیل حقوقی'}</span>
                  <span aria-hidden="true">·</span>
                  <span>مرجع صالح: {scenarioResult.competentCourtFa}</span>
                </div>
                <h3 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
                  توصیف حقوقی و عناوین پیشنهادی دعوا
                </h3>
              </div>
              {onGoToPetition && (
                <button
                  type="button"
                  onClick={onGoToPetition}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileSignature className="w-3.5 h-3.5" />
                  <span>تنظیم دادخواست</span>
                </button>
              )}
            </div>

            <p className="text-sm leading-7 text-[#13294B] dark:text-[#F5EFE4]">
              {scenarioResult.legalCharacterizationFa}
            </p>

            {/* Recommended Claim Titles */}
            {scenarioResult.recommendedClaimTitles.length > 0 && (
              <div className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] p-4 space-y-2">
                <div className="text-xs font-bold text-[#B48A3E] dark:text-[#D4A95A]">
                  عناوین استاندارد دعوا / شکواییه در دفاتر خدمات قضایی
                </div>
                <ul className="space-y-1.5 text-sm font-semibold text-[#13294B] dark:text-[#F5EFE4] list-disc pr-5">
                  {scenarioResult.recommendedClaimTitles.map((title, i) => (
                    <li key={i}>{title}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Action Plan & Articles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-[#EFE9DE] dark:border-[#203049]">
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4]">
                  نقشه راه اقدام گام‌به‌گام
                </h4>
                <ol className="space-y-1.5 text-xs leading-6 text-[#5C6470] dark:text-[#A9B5C7] list-decimal pr-4">
                  {scenarioResult.actionSteps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4]">
                  مواد و قوانین کلیدی مرتبط
                </h4>
                <ul className="space-y-1.5 text-xs leading-6 text-[#5C6470] dark:text-[#A9B5C7] list-disc pr-4">
                  {scenarioResult.keyArticles.map((art, i) => (
                    <li key={i}>{art}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Urgent Warnings */}
            {scenarioResult.urgentWarnings.length > 0 && (
              <div className="rounded-2xl border border-[#D8C39A] dark:border-[#6B5427] bg-[#FBF5E8] dark:bg-[#231D11] p-4 space-y-1.5">
                <div className="text-xs font-bold text-[#6E5119] dark:text-[#E8C884] flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>هشدارهای مهم درباره مواعد و ادله اثبات</span>
                </div>
                <ul className="space-y-1 text-xs leading-6 text-[#6E5119] dark:text-[#E8C884] list-disc pr-4">
                  {scenarioResult.urgentWarnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Matched Terms from 4,880-Term Local Glossary */}
            {matchedGlossaryTerms.length > 0 && (
              <div className="pt-3 border-t border-[#EFE9DE] dark:border-[#203049] space-y-2.5">
                <div className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-[#B48A3E]" />
                  <span>اصطلاحات مرتبط یافت‌شده در بانک واژگان ({matchedGlossaryTerms.length.toLocaleString('fa-IR')} مورد)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {matchedGlossaryTerms.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onOpenGlossaryTerm?.(t)}
                      className="text-right p-3 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] hover:border-[#B48A3E] transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#13294B] dark:text-[#F5EFE4] truncate">
                          {t.titleFa}
                        </span>
                        <span className="text-[10px] text-[#B48A3E] dark:text-[#D4A95A] shrink-0">
                          {BRANCH_META[t.branch]?.labelFa}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7] line-clamp-2 leading-5">
                        {t.definitionFa}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
