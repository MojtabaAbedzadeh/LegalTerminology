import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Copy,
  Gavel,
  Plus,
  RotateCcw,
  Scale,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  AVAILABLE_CPI_YEARS,
  calculateCourtFees,
  calculateDelayDamages,
  calculateDiyehSummary,
  calculateFirstClassInheritance,
  calculateLegalDeadline,
  CBI_CPI_TABLE,
  CourtClaimType,
  CourtStage,
  DIYEH_INJURY_PRESETS,
  DIYEH_RATE_PRESETS,
  formatRial,
  formatToman,
  getTodayJalali,
  JALALI_MONTHS,
  jalaliMonthLength,
  LEGAL_DEADLINE_PRESETS,
  parseNumericInput,
  SelectedDiyehItem,
} from '../lib/legalCalculators';

interface LegalCalculatorsViewProps {
  onToast: (msg: string) => void;
}

type CalculatorTab = 'delay' | 'fees' | 'deadlines' | 'diyeh_inheritance';
type DiyehSubTab = 'diyeh' | 'inheritance';

export const LegalCalculatorsView: React.FC<LegalCalculatorsViewProps> = ({ onToast }) => {
  const [activeCalc, setActiveCalc] = useState<CalculatorTab>('delay');

  // --- 1. Delay Damages & Mehrieh State ---
  const [delayMode, setDelayMode] = useState<'debt_522' | 'mehrieh_1082'>('debt_522');
  const [principalRaw, setPrincipalRaw] = useState('100000000');
  const [startYear, setStartYear] = useState<number>(1398);
  const [endYear, setEndYear] = useState<number>(1404);
  const [useCustomIndex, setUseCustomIndex] = useState(false);
  const [customStartIndexRaw, setCustomStartIndexRaw] = useState('');
  const [customEndIndexRaw, setCustomEndIndexRaw] = useState('');

  // --- 2. Court Fees & Attorney Tariff State ---
  const [claimType, setClaimType] = useState<CourtClaimType>('financial');
  const [courtStage, setCourtStage] = useState<CourtStage>('first_instance');
  const [claimAmountRaw, setClaimAmountRaw] = useState('500000000');
  const [isPeaceCourt, setIsPeaceCourt] = useState(false);

  // --- 3. Jalali Legal Deadlines State ---
  const todayJalali = useMemo(() => getTodayJalali(), []);
  const [noticeYear, setNoticeYear] = useState<number>(todayJalali.jy);
  const [noticeMonth, setNoticeMonth] = useState<number>(todayJalali.jm);
  const [noticeDay, setNoticeDay] = useState<number>(todayJalali.jd);
  const [presetId, setPresetId] = useState<string>('appeal_20d');
  const [customDurationAmount, setCustomDurationAmount] = useState<string>('20');
  const [customDurationUnit, setCustomDurationUnit] = useState<'days' | 'months'>('days');
  const [excludeNoticeAndActionDays, setExcludeNoticeAndActionDays] = useState(true);
  const [extraLunarHoliday, setExtraLunarHoliday] = useState(false);

  // --- 4A. Diyeh & Arsh State ---
  const [diyehSubTab, setDiyehSubTab] = useState<DiyehSubTab>('diyeh');
  const [diyehBaseRaw, setDiyehBaseRaw] = useState<string>(
    String(DIYEH_RATE_PRESETS[0].regularMonthToman)
  );
  const [isSacredMonth, setIsSacredMonth] = useState(false);
  const [selectedPresetInjuryId, setSelectedPresetInjuryId] = useState<string>(
    DIYEH_INJURY_PRESETS[5].id
  );
  const [customArshTitle, setCustomArshTitle] = useState('');
  const [customArshPercentRaw, setCustomArshPercentRaw] = useState('');
  const [diyehItems, setDiyehItems] = useState<SelectedDiyehItem[]>([
    {
      uid: 'init-1',
      labelFa: DIYEH_INJURY_PRESETS[5].labelFa,
      percent: DIYEH_INJURY_PRESETS[5].fractionPercent,
      legalBasis: DIYEH_INJURY_PRESETS[5].legalBasis,
      eligibleForSacredMonth: DIYEH_INJURY_PRESETS[5].eligibleForSacredMonth,
    },
  ]);

  // --- 4B. Inheritance State ---
  const [estateRaw, setEstateRaw] = useState('2000000000');
  const [deceasedGender, setDeceasedGender] = useState<'male' | 'female'>('male');
  const [hasSpouse, setHasSpouse] = useState(true);
  const [wivesCount, setWivesCount] = useState(1);
  const [hasFather, setHasFather] = useState(true);
  const [hasMother, setHasMother] = useState(true);
  const [sonsCount, setSonsCount] = useState(1);
  const [daughtersCount, setDaughtersCount] = useState(2);

  // --- Derived Computations ---
  const delayResult = useMemo(() => {
    const principal = parseNumericInput(principalRaw);
    const customStart = useCustomIndex ? parseNumericInput(customStartIndexRaw) : null;
    const customEnd = useCustomIndex ? parseNumericInput(customEndIndexRaw) : null;
    return calculateDelayDamages({
      mode: delayMode,
      principalToman: principal,
      startYear,
      endYear: Math.max(startYear, endYear),
      customStartIndex: customStart,
      customEndIndex: customEnd,
    });
  }, [delayMode, principalRaw, startYear, endYear, useCustomIndex, customStartIndexRaw, customEndIndexRaw]);

  const courtFeeResult = useMemo(() => {
    return calculateCourtFees({
      claimType,
      stage: courtStage,
      claimAmountToman: parseNumericInput(claimAmountRaw),
      isPeaceCourt,
    });
  }, [claimType, courtStage, claimAmountRaw, isPeaceCourt]);

  const selectedDeadlinePreset = useMemo(
    () => LEGAL_DEADLINE_PRESETS.find((p) => p.id === presetId) ?? LEGAL_DEADLINE_PRESETS[0],
    [presetId]
  );

  const maxDayInNoticeMonth = useMemo(
    () => jalaliMonthLength(noticeYear, noticeMonth),
    [noticeYear, noticeMonth]
  );

  const deadlineResult = useMemo(() => {
    const isCustom = presetId === 'custom';
    const amount = isCustom
      ? Math.max(1, parseNumericInput(customDurationAmount) || 1)
      : selectedDeadlinePreset.amount;
    const unit = isCustom ? customDurationUnit : selectedDeadlinePreset.unit;

    return calculateLegalDeadline({
      noticeDate: {
        jy: noticeYear,
        jm: noticeMonth,
        jd: Math.min(noticeDay, maxDayInNoticeMonth),
      },
      amount,
      unit,
      excludeNoticeAndActionDays,
      extraLunarHolidayOnFinalDay: extraLunarHoliday,
      legalBasis: selectedDeadlinePreset.legalBasis,
    });
  }, [
    presetId,
    customDurationAmount,
    customDurationUnit,
    selectedDeadlinePreset,
    noticeYear,
    noticeMonth,
    noticeDay,
    maxDayInNoticeMonth,
    excludeNoticeAndActionDays,
    extraLunarHoliday,
  ]);

  const diyehSummary = useMemo(() => {
    const base = Math.max(0, parseNumericInput(diyehBaseRaw));
    return calculateDiyehSummary(base, isSacredMonth, diyehItems);
  }, [diyehBaseRaw, isSacredMonth, diyehItems]);

  const inheritanceResult = useMemo(() => {
    return calculateFirstClassInheritance({
      netEstateToman: parseNumericInput(estateRaw),
      deceasedGender,
      hasSpouse,
      wivesCount,
      hasFather,
      hasMother,
      sonsCount,
      daughtersCount,
    });
  }, [estateRaw, deceasedGender, hasSpouse, wivesCount, hasFather, hasMother, sonsCount, daughtersCount]);

  // --- Helpers ---
  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(`${label} در حافظه کپی شد.`);
    } catch {
      onToast('امکان کپی خودکار وجود ندارد؛ لطفاً متن را دستی انتخاب کنید.');
    }
  };

  const handleAddPresetInjury = () => {
    const preset = DIYEH_INJURY_PRESETS.find((p) => p.id === selectedPresetInjuryId);
    if (!preset) return;
    setDiyehItems((prev) => [
      ...prev,
      {
        uid: `inj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        labelFa: preset.labelFa,
        percent: preset.fractionPercent,
        legalBasis: preset.legalBasis,
        eligibleForSacredMonth: preset.eligibleForSacredMonth,
      },
    ]);
  };

  const handleAddCustomArsh = (e: React.FormEvent) => {
    e.preventDefault();
    const pct = parseNumericInput(customArshPercentRaw);
    if (pct <= 0 || pct > 300) {
      onToast('لطفاً درصد ارش معتبر (بین ۰.۰۱ تا ۳۰۰ درصد) وارد کنید.');
      return;
    }
    setDiyehItems((prev) => [
      ...prev,
      {
        uid: `arsh-${Date.now()}`,
        labelFa: customArshTitle.trim()
          ? `${customArshTitle.trim()} (${pct.toLocaleString('fa-IR')}٪ ارش)`
          : `ارش پزشکی قانونی (${pct.toLocaleString('fa-IR')}٪ دیه کامل)`,
        percent: pct,
        legalBasis: 'نظریه پزشکی قانونی و ماده ۵۶۲ قانون مجازات اسلامی (ارش)',
        eligibleForSacredMonth: false,
      },
    ]);
    setCustomArshTitle('');
    setCustomArshPercentRaw('');
  };

  const calcTabs: Array<{
    id: CalculatorTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'delay', label: 'خسارت تأخیر و مهریه', icon: TrendingUp },
    { id: 'fees', label: 'هزینه دادرسی و وکیل', icon: Gavel },
    { id: 'deadlines', label: 'مواعید قانونی (شمسی)', icon: CalendarClock },
    { id: 'diyeh_inheritance', label: 'دیه، ارش و سهم‌الارث', icon: Scale },
  ];

  const jalaliYearOptions = useMemo(() => {
    const arr: number[] = [];
    for (let y = 1395; y <= 1410; y += 1) arr.push(y);
    return arr;
  }, []);

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <header className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div className="space-y-1">
            <h1 className="font-display-legal text-2xl sm:text-3xl font-bold text-[#13294B] dark:text-[#F5EFE4] text-balance">
              محاسبه‌گر تخصصی حقوقی
            </h1>
            <p className="text-xs sm:text-sm text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
              محاسبه فوری و کاملاً آفلاین خسارت تأخیر تأدیه، مهریه به نرخ روز، هزینه دادرسی، مواعد شمسی، دیه و سهم‌الارث
            </p>
          </div>
          <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7] flex items-center gap-2 shrink-0">
            <span>آفلاین و رایگان</span>
            <span aria-hidden="true">·</span>
            <span>بدون مصرف اعتبار AI</span>
          </div>
        </div>

        {/* Segmented Calculator Switcher */}
        <div
          role="tablist"
          aria-label="انواع محاسبه‌گرهای حقوقی"
          className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-[#F3EEE3] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550]"
        >
          {calcTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeCalc === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveCalc(tab.id)}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4] shadow-xs'
                    : 'text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active
                      ? 'text-[#B48A3E] dark:text-[#D4A95A]'
                      : 'text-[#8E95A0] dark:text-[#7E8EA6]'
                  }`}
                />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* =================================================================== */}
      {/* CALCULATOR 1: DELAY DAMAGES (ART. 522) & MEHRIEH (ART. 1082)        */}
      {/* =================================================================== */}
      {activeCalc === 'delay' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-6 items-start">
          {/* Input Panel */}
          <section className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#13294B] dark:text-[#F5EFE4]">
                تنظیمات محاسبه تعدیل تورم
              </h2>
              <div className="flex items-center gap-1 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-xl self-start">
                {[
                  { id: 'debt_522', label: 'چک، سفته و دین (م ۵۲۲)' },
                  { id: 'mehrieh_1082', label: 'مهریه وجه نقد (م ۱۰۸۲)' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDelayMode(opt.id as 'debt_522' | 'mehrieh_1082')}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      delayMode === opt.id
                        ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4]'
                        : 'text-[#5C6470] dark:text-[#A9B5C7]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                  {delayMode === 'mehrieh_1082'
                    ? 'مبلغ مهریه مندرج در سند ازدواج (تومان)'
                    : 'مبلغ اصل طلب / وجه چک یا سفته (تومان)'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={principalRaw}
                  onChange={(e) => setPrincipalRaw(e.target.value)}
                  placeholder="مثلاً 100000000"
                  className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3.5 text-sm font-mono tabular-nums text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                />
                <p className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                  معادل: {formatToman(parseNumericInput(principalRaw))} ({formatRial(parseNumericInput(principalRaw))})
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                    {delayMode === 'mehrieh_1082' ? 'سال وقوع عقد نکاح' : 'سال سررسید یا مطالبه'}
                  </label>
                  <select
                    value={startYear}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setStartYear(next);
                      if (endYear < next) setEndYear(next);
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-sm tabular-nums text-[#13294B] dark:text-[#F5EFE4]"
                  >
                    {AVAILABLE_CPI_YEARS.map((yr) => (
                      <option key={yr} value={yr}>
                        سال {yr.toLocaleString('fa-IR').replace(/٬/g, '')} (شاخص: {CBI_CPI_TABLE[yr]})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                    {delayMode === 'mehrieh_1082' ? 'سال مطالبه مهریه' : 'سال تأدیه / پرداخت'}
                  </label>
                  <select
                    value={endYear}
                    onChange={(e) => setEndYear(Number(e.target.value))}
                    className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-sm tabular-nums text-[#13294B] dark:text-[#F5EFE4]"
                  >
                    {AVAILABLE_CPI_YEARS.filter((yr) => yr >= startYear).map((yr) => (
                      <option key={yr} value={yr}>
                        سال {yr.toLocaleString('fa-IR').replace(/٬/g, '')} (شاخص: {CBI_CPI_TABLE[yr]})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Optional Exact Monthly Central Bank Index Override */}
              <div className="pt-2 border-t border-[#EFE9DE] dark:border-[#203049] space-y-3">
                <label className="flex items-center gap-2.5 cursor-pointer text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                  <input
                    type="checkbox"
                    checked={useCustomIndex}
                    onChange={(e) => setUseCustomIndex(e.target.checked)}
                    className="w-4 h-4 accent-[#B48A3E] rounded"
                  />
                  <span>ورود دستی شاخص ماهانه دقیق بانک مرکزی (برای محاسبه دقیق اجرای احکام)</span>
                </label>

                {useCustomIndex && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
                        شاخص ماه سررسید / عقد
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        value={customStartIndexRaw}
                        onChange={(e) => setCustomStartIndexRaw(e.target.value)}
                        placeholder={String(CBI_CPI_TABLE[startYear])}
                        className="w-full min-h-[40px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs font-mono tabular-nums text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
                        شاخص ماه تأدیه / سال قبل مطالبه
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        value={customEndIndexRaw}
                        onChange={(e) => setCustomEndIndexRaw(e.target.value)}
                        placeholder={String(CBI_CPI_TABLE[endYear])}
                        className="w-full min-h-[40px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs font-mono tabular-nums text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Result Panel */}
          <section className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-5">
            {delayResult ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                      {delayMode === 'mehrieh_1082'
                        ? 'ارزش به‌روزشده مهریه به نرخ روز'
                        : 'جمع کل اصل دین + خسارت تأخیر تأدیه'}
                    </div>
                    <div className="text-2xl sm:text-3xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                      {formatToman(delayResult.updatedTotalToman)}
                    </div>
                    <div className="text-xs text-[#B48A3E] dark:text-[#D4A95A] tabular-nums">
                      {formatRial(delayResult.updatedTotalToman)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        `گزارش محاسبه ${delayMode === 'mehrieh_1082' ? 'مهریه به نرخ روز' : 'خسارت تأخیر تأدیه'}:\n` +
                          `اصل مبلغ: ${formatToman(delayResult.principalToman)}\n` +
                          `خسارت/تعدیل تورم: ${formatToman(delayResult.damagesOnlyToman)}\n` +
                          `جمع کل به‌روزشده: ${formatToman(delayResult.updatedTotalToman)} (${formatRial(delayResult.updatedTotalToman)})\n` +
                          `ضریب تعدیل: ${delayResult.multiplier.toFixed(3)} برابر\n` +
                          `مستند قانونی: ${delayResult.legalBasis}`,
                        'گزارش محاسبه خسارت تأخیر'
                      )
                    }
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#B48A3E]" />
                    <span>کپی گزارش</span>
                  </button>
                </div>

                <div className="divide-y divide-[#EFE9DE] dark:divide-[#203049] border-t border-b border-[#EFE9DE] dark:border-[#203049] text-xs">
                  <div className="py-3 flex items-center justify-between gap-3">
                    <span className="text-[#5C6470] dark:text-[#A9B5C7]">اصل طلب / مهریه اولیه</span>
                    <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                      {formatToman(delayResult.principalToman)}
                    </span>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-3">
                    <span className="text-[#5C6470] dark:text-[#A9B5C7]">
                      {delayMode === 'mehrieh_1082' ? 'افزایش ناشی از تعدیل' : 'خسارت تأخیر تأدیه خالص'}
                    </span>
                    <span className="font-bold text-[#B48A3E] dark:text-[#D4A95A] tabular-nums">
                      {formatToman(delayResult.damagesOnlyToman)}
                    </span>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-3">
                    <span className="text-[#5C6470] dark:text-[#A9B5C7]">ضریب تعدیل و رشد شاخص</span>
                    <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                      {delayResult.multiplier.toFixed(2).replace('.', '/')} برابر (+
                      {Math.round(delayResult.inflationPercent).toLocaleString('fa-IR')}٪)
                    </span>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-3">
                    <span className="text-[#5C6470] dark:text-[#A9B5C7]">شاخص مبدأ / مقصد</span>
                    <span dir="ltr" className="font-mono text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                      {delayResult.startIndex} → {delayResult.endIndex}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
                  <p>
                    <strong className="text-[#13294B] dark:text-[#F5EFE4]">فرمول: </strong>
                    {delayResult.formulaNote}
                  </p>
                  <p>
                    <strong className="text-[#13294B] dark:text-[#F5EFE4]">مستند قانونی: </strong>
                    {delayResult.legalBasis}
                  </p>
                  <p className="text-[11px]">
                    توجه: جدول داخلی بر اساس شاخص متوسط سالانه بانک مرکزی (پایه ۱۴۰۰) است؛ برای احکام قطعی می‌توانید شاخص ماهانه دقیق را از گزینه بالا وارد کنید.
                  </p>
                </div>
              </>
            ) : (
              <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] py-6 text-center">
                مبلغ معتبر وارد کنید تا محاسبه خسارت تأخیر تأدیه نمایش داده شود.
              </p>
            )}
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* CALCULATOR 2: COURT FEES & ATTORNEY TARIFF / TAX STAMP              */}
      {/* =================================================================== */}
      {activeCalc === 'fees' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-6 items-start">
          <section className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-5">
            <h2 className="text-base font-bold text-[#13294B] dark:text-[#F5EFE4]">
              مشخصات دعوا و مرحله رسیدگی
            </h2>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                  نوع دعوا یا اقدام قضایی
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-xl">
                  {[
                    { id: 'financial', label: 'دعوای مالی' },
                    { id: 'non_financial', label: 'غیرمالی' },
                    { id: 'criminal', label: 'شکواییه کیفری' },
                    { id: 'declaration', label: 'اظهارنامه' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setClaimType(opt.id as CourtClaimType)}
                      className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        claimType === opt.id
                          ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4]'
                          : 'text-[#5C6470] dark:text-[#A9B5C7]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {claimType !== 'declaration' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                    مرحله رسیدگی
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-xl">
                    {[
                      { id: 'first_instance', label: 'مرحله بدوی' },
                      { id: 'appeal', label: 'تجدیدنظر / واخواهی' },
                      { id: 'cassation', label: 'فرجام / اعاده دادرسی' },
                      { id: 'execution', label: 'اجرای احکام (نیم‌عشر)' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCourtStage(opt.id as CourtStage)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          courtStage === opt.id
                            ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4]'
                            : 'text-[#5C6470] dark:text-[#A9B5C7]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {claimType === 'financial' && (
                <>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                      بهای خواسته یا مبلغ محکوم‌به (تومان)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={claimAmountRaw}
                      onChange={(e) => setClaimAmountRaw(e.target.value)}
                      placeholder="مثلاً 500000000"
                      className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3.5 text-sm font-mono tabular-nums text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                    />
                    <p className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                      معادل: {formatToman(parseNumericInput(claimAmountRaw))}
                    </p>
                  </div>

                  {courtStage === 'first_instance' && (
                    <label className="flex items-center gap-2.5 cursor-pointer text-xs text-[#13294B] dark:text-[#F5EFE4]">
                      <input
                        type="checkbox"
                        checked={isPeaceCourt}
                        onChange={(e) => setIsPeaceCourt(e.target.checked)}
                        className="w-4 h-4 accent-[#B48A3E] rounded"
                      />
                      <span>صلاحیت دادگاه صلح / شورای حل اختلاف (اعمال نرخ ۲.۵٪)</span>
                    </label>
                  )}
                </>
              )}
            </div>
          </section>

          <section className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                  {courtStage === 'execution' && claimType === 'financial'
                    ? 'نیم‌عشر اجرایی (حق اجرا)'
                    : 'هزینه دادرسی برآوردی'}
                </div>
                <div className="text-2xl sm:text-3xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                  {formatToman(courtFeeResult.courtFeeToman)}
                </div>
                <div className="text-xs text-[#B48A3E] dark:text-[#D4A95A] tabular-nums">
                  {formatRial(courtFeeResult.courtFeeToman)}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    `برآورد هزینه‌های قضایی و وکالت:\n` +
                      `نرخ اعمال‌شده: ${courtFeeResult.courtFeeRateLabel}\n` +
                      `هزینه دادرسی / اجرا: ${formatToman(courtFeeResult.courtFeeToman)}\n` +
                      `حق‌الوکاله تعرفه‌ای (آیین‌نامه ۱۳۹۸): ${formatToman(courtFeeResult.attorneyTariffToman)}\n` +
                      `تمبر مالیاتی وکیل (۵٪): ${formatToman(courtFeeResult.attorneyTaxStampToman)}\n` +
                      `مستند: ${courtFeeResult.legalBasis}`,
                    'گزارش هزینه دادرسی و تمبر وکیل'
                  )
                }
                className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5 text-[#B48A3E]" />
                <span>کپی گزارش</span>
              </button>
            </div>

            <div className="divide-y divide-[#EFE9DE] dark:divide-[#203049] border-t border-b border-[#EFE9DE] dark:border-[#203049] text-xs">
              <div className="py-3 flex items-center justify-between gap-3">
                <span className="text-[#5C6470] dark:text-[#A9B5C7]">مبنای نرخ</span>
                <span className="font-medium text-[#13294B] dark:text-[#F5EFE4] text-left">
                  {courtFeeResult.courtFeeRateLabel}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-3">
                <span className="text-[#5C6470] dark:text-[#A9B5C7]">
                  حق‌الوکاله تعرفه‌ای مرحله انتخابی
                </span>
                <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                  {formatToman(courtFeeResult.attorneyTariffToman)}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-3">
                <span className="text-[#5C6470] dark:text-[#A9B5C7]">
                  تمبر مالیاتی وکالت‌نامه (۵٪ ماده ۱۰۳ ق.م.م)
                </span>
                <span className="font-bold text-[#B48A3E] dark:text-[#D4A95A] tabular-nums">
                  {formatToman(courtFeeResult.attorneyTaxStampToman)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 text-xs text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
              <p>
                <strong className="text-[#13294B] dark:text-[#F5EFE4]">مستند قانونی: </strong>
                {courtFeeResult.legalBasis}
              </p>
              {courtFeeResult.notes.map((note, idx) => (
                <p key={idx} className="text-[11px]">
                  • {note}
                </p>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* CALCULATOR 3: JALALI STATUTORY LEGAL DEADLINES                      */}
      {/* =================================================================== */}
      {activeCalc === 'deadlines' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-6 items-start">
          <section className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#13294B] dark:text-[#F5EFE4]">
                تاریخ ابلاغ و نوع موعد قانونی
              </h2>
              <button
                type="button"
                onClick={() => {
                  const t = getTodayJalali();
                  setNoticeYear(t.jy);
                  setNoticeMonth(t.jm);
                  setNoticeDay(t.jd);
                }}
                className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#B48A3E] dark:text-[#D4A95A] hover:bg-[#FAF7F0] dark:hover:bg-[#0F1C30] flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تاریخ امروز</span>
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                  تاریخ ابلاغ در سامانه ثنا (شمسی)
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  <select
                    aria-label="روز ابلاغ"
                    value={Math.min(noticeDay, maxDayInNoticeMonth)}
                    onChange={(e) => setNoticeDay(Number(e.target.value))}
                    className="min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-sm tabular-nums text-[#13294B] dark:text-[#F5EFE4]"
                  >
                    {Array.from({ length: maxDayInNoticeMonth }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        {d.toLocaleString('fa-IR')}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="ماه ابلاغ"
                    value={noticeMonth}
                    onChange={(e) => {
                      const nextMonth = Number(e.target.value);
                      setNoticeMonth(nextMonth);
                      const maxD = jalaliMonthLength(noticeYear, nextMonth);
                      if (noticeDay > maxD) setNoticeDay(maxD);
                    }}
                    className="min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-sm text-[#13294B] dark:text-[#F5EFE4]"
                  >
                    {JALALI_MONTHS.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="سال ابلاغ"
                    value={noticeYear}
                    onChange={(e) => setNoticeYear(Number(e.target.value))}
                    className="min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-sm tabular-nums text-[#13294B] dark:text-[#F5EFE4]"
                  >
                    {jalaliYearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y.toLocaleString('fa-IR').replace(/٬/g, '')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                  انتخاب موعد قانونی
                </label>
                <select
                  value={presetId}
                  onChange={(e) => setPresetId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs sm:text-sm text-[#13294B] dark:text-[#F5EFE4]"
                >
                  {LEGAL_DEADLINE_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.labelFa}
                    </option>
                  ))}
                </select>
              </div>

              {presetId === 'custom' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
                      تعداد
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={customDurationAmount}
                      onChange={(e) => setCustomDurationAmount(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-sm font-mono tabular-nums text-[#13294B] dark:text-[#F5EFE4]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
                      واحد زمان
                    </label>
                    <select
                      value={customDurationUnit}
                      onChange={(e) => setCustomDurationUnit(e.target.value as 'days' | 'months')}
                      className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-sm text-[#13294B] dark:text-[#F5EFE4]"
                    >
                      <option value="days">روز</option>
                      <option value="months">ماه (هر ماه ۳۰ روز)</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-[#EFE9DE] dark:border-[#203049] space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#13294B] dark:text-[#F5EFE4]">
                  <input
                    type="checkbox"
                    checked={excludeNoticeAndActionDays}
                    onChange={(e) => setExcludeNoticeAndActionDays(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-[#B48A3E] rounded shrink-0"
                  />
                  <span>
                    اعمال قاعده ماده ۴۴۵ ق.آ.د.م (روز ابلاغ و روز اقدام جزو مدت محسوب نمی‌شود)
                  </span>
                </label>
                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#13294B] dark:text-[#F5EFE4]">
                  <input
                    type="checkbox"
                    checked={extraLunarHoliday}
                    onChange={(e) => setExtraLunarHoliday(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-[#B48A3E] rounded shrink-0"
                  />
                  <span>
                    روز پایانی مصادف با تعطیلی رسمی قمری یا تعطیلی اضطراری است (انتقال به روز اداری بعد)
                  </span>
                </label>
              </div>
            </div>
          </section>

          <section className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                  آخرین روز قانونی مجاز برای اقدام (ثبت لایحه / دادخواست)
                </div>
                <div className="text-xl sm:text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
                  {deadlineResult.finalActionDateFormatted}
                </div>
                <div dir="ltr" className="text-sm font-mono font-semibold text-[#B48A3E] dark:text-[#D4A95A] text-right tabular-nums">
                  {deadlineResult.finalActionDateSlash}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    `محاسبه موعد قانونی (${selectedDeadlinePreset.labelFa}):\n` +
                      `تاریخ ابلاغ: ${deadlineResult.noticeDateFormatted} (${deadlineResult.noticeDateSlash})\n` +
                      `شروع شمارش موعد: ${deadlineResult.firstCountDayFormatted}\n` +
                      `آخرین مهلت اقدام قانونی: ${deadlineResult.finalActionDateFormatted} (${deadlineResult.finalActionDateSlash})\n` +
                      `مستند قانونی: ${deadlineResult.legalBasis} و مواد ۴۴۳ تا ۴۴۵ ق.آ.د.م`,
                    'گزارش موعد قانونی'
                  )
                }
                className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5 text-[#B48A3E]" />
                <span>کپی گزارش</span>
              </button>
            </div>

            {deadlineResult.shiftedForHoliday && (
              <div className="rounded-2xl border border-[#D8C39A] dark:border-[#6B5427] bg-[#FBF5E8] dark:bg-[#231D11] px-4 py-3 text-xs text-[#6E5119] dark:text-[#E8C884] leading-relaxed">
                <strong>تمدید خودکار مطابق ماده ۴۴۴ ق.آ.د.م:</strong> روز پایانی اولیه مصادف با{' '}
                {deadlineResult.holidayReasons.join(' و ')} بود و مهلت به اولین روز اداری بعد منتقل شد.
              </div>
            )}

            <div className="divide-y divide-[#EFE9DE] dark:divide-[#203049] border-t border-b border-[#EFE9DE] dark:border-[#203049] text-xs">
              <div className="py-3 flex items-center justify-between gap-3">
                <span className="text-[#5C6470] dark:text-[#A9B5C7]">تاریخ ابلاغ</span>
                <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                  {deadlineResult.noticeDateFormatted}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-3">
                <span className="text-[#5C6470] dark:text-[#A9B5C7]">اولین روز شمارش موعد</span>
                <span className="font-medium text-[#13294B] dark:text-[#F5EFE4]">
                  {deadlineResult.firstCountDayFormatted}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-3">
                <span className="text-[#5C6470] dark:text-[#A9B5C7]">کل فاصله تقویمی تا آخرین روز</span>
                <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                  {deadlineResult.totalCalendarDays.toLocaleString('fa-IR')} روز
                </span>
              </div>
            </div>

            <div className="space-y-1 text-xs text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
              <p>
                <strong className="text-[#13294B] dark:text-[#F5EFE4]">مستند قانونی: </strong>
                {deadlineResult.legalBasis} — مواد ۴۴۳، ۴۴۴ و ۴۴۵ ق.آ.د.م
              </p>
              <p className="text-[11px]">
                توصیه حرفه‌ای: با توجه به احتمالات تعطیلی مناسبتی قمری و قطعی سامانه ثنا، همیشه حداقل ۱ تا ۲ روز پیش از روز پایانی نسبت به ثبت لایحه اقدام کنید.
              </p>
            </div>
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* CALCULATOR 4: DIYEH / ARSH & CIVIL CODE INHERITANCE                 */}
      {/* =================================================================== */}
      {activeCalc === 'diyeh_inheritance' && (
        <div className="space-y-5">
          {/* Sub-mode Toggle */}
          <div className="flex items-center gap-1 p-1 bg-[#F3EEE3] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-xl w-fit">
            {[
              { id: 'diyeh', label: 'محاسبه‌گر دیه و ارش' },
              { id: 'inheritance', label: 'محاسبه‌گر سهم‌الارث (طبقه اول)' },
            ].map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setDiyehSubTab(sub.id as DiyehSubTab)}
                className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  diyehSubTab === sub.id
                    ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4]'
                    : 'text-[#5C6470] dark:text-[#A9B5C7]'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {diyehSubTab === 'diyeh' ? (
            <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-6 items-start">
              {/* Diyeh Inputs */}
              <section className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-5">
                <h2 className="text-base font-bold text-[#13294B] dark:text-[#F5EFE4]">
                  نرخ دیه سال و انتخاب آسیب‌ها / ارش
                </h2>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                        نرخ دیه کامل ماه غیرحرام (تومان)
                      </label>
                      <div className="flex items-center gap-1.5">
                        {DIYEH_RATE_PRESETS.map((preset) => (
                          <button
                            key={preset.year}
                            type="button"
                            onClick={() => setDiyehBaseRaw(String(preset.regularMonthToman))}
                            className="px-2 py-1 rounded-md text-[11px] border border-[#E5DDD0] dark:border-[#243550] text-[#5C6470] dark:text-[#A9B5C7] hover:border-[#B48A3E] hover:text-[#13294B] dark:hover:text-[#F5EFE4] tabular-nums"
                          >
                            سال {preset.year.toLocaleString('fa-IR').replace(/٬/g, '')}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={diyehBaseRaw}
                      onChange={(e) => setDiyehBaseRaw(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3.5 text-sm font-mono tabular-nums text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                    />
                  </div>

                  <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#13294B] dark:text-[#F5EFE4]">
                    <input
                      type="checkbox"
                      checked={isSacredMonth}
                      onChange={(e) => setIsSacredMonth(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-[#B48A3E] rounded shrink-0"
                    />
                    <span>
                      وقوع جنایت و فوت در ماه‌های حرام (محرم، رجب، ذیقعده، ذیحجه) — اعمال تغلیظ دیه نفس (ماده ۵۵۵ ق.م.ا)
                    </span>
                  </label>

                  {/* Add Statutory Injury */}
                  <div className="pt-3 border-t border-[#EFE9DE] dark:border-[#203049] space-y-2">
                    <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                      افزودن دیه مقدر (جراحات، شکستگی، اعضا)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={selectedPresetInjuryId}
                        onChange={(e) => setSelectedPresetInjuryId(e.target.value)}
                        className="flex-1 min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
                      >
                        {DIYEH_INJURY_PRESETS.map((inj) => (
                          <option key={inj.id} value={inj.id}>
                            {inj.categoryFa} — {inj.labelFa}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddPresetInjury}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        <span>افزودن</span>
                      </button>
                    </div>
                  </div>

                  {/* Add Custom Arsh Percentage */}
                  <form
                    onSubmit={handleAddCustomArsh}
                    className="pt-3 border-t border-[#EFE9DE] dark:border-[#203049] space-y-2"
                  >
                    <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                      افزودن درصد ارش پزشکی قانونی (دلخواه)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px_auto] gap-2">
                      <input
                        type="text"
                        value={customArshTitle}
                        onChange={(e) => setCustomArshTitle(e.target.value)}
                        placeholder="شرح آسیب (مثلاً آسیب بافت نرم زانو)"
                        className="min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
                      />
                      <input
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        value={customArshPercentRaw}
                        onChange={(e) => setCustomArshPercentRaw(e.target.value)}
                        placeholder="درصد مثلاً 2.5"
                        className="min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs font-mono tabular-nums text-[#13294B] dark:text-[#F5EFE4]"
                      />
                      <button
                        type="submit"
                        className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] whitespace-nowrap"
                      >
                        ثبت ارش
                      </button>
                    </div>
                  </form>
                </div>
              </section>

              {/* Diyeh Result */}
              <section className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                      مجموع دیه و ارش محاسبه‌شده ({diyehSummary.totalPercent.toFixed(2).replace(/\.00$/, '')}٪ دیه کامل)
                    </div>
                    <div className="text-2xl sm:text-3xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                      {formatToman(diyehSummary.totalToman)}
                    </div>
                    <div className="text-xs text-[#B48A3E] dark:text-[#D4A95A] tabular-nums">
                      {formatRial(diyehSummary.totalToman)}
                    </div>
                  </div>
                  {diyehSummary.rows.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          `گزارش محاسبه دیه و ارش (نرخ پایه ${formatToman(parseNumericInput(diyehBaseRaw))}):\n` +
                            diyehSummary.rows
                              .map(
                                (r, i) =>
                                  `${i + 1}. ${r.labelFa} — ${formatToman(r.amountToman)} (${r.legalBasis})`
                              )
                              .join('\n') +
                            `\nجمع کل: ${formatToman(diyehSummary.totalToman)} (${formatRial(diyehSummary.totalToman)})`,
                          'گزارش محاسبه دیه و ارش'
                        )
                      }
                      className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5 text-[#B48A3E]" />
                      <span>کپی گزارش</span>
                    </button>
                  )}
                </div>

                {diyehSummary.rows.length === 0 ? (
                  <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] py-6 text-center">
                    هنوز موردی انتخاب نشده است؛ از بخش مقابل یک جراحت یا درصد ارش اضافه کنید.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EFE9DE] dark:divide-[#203049] border-t border-b border-[#EFE9DE] dark:border-[#203049]">
                    {diyehSummary.rows.map((row) => (
                      <div
                        key={row.uid}
                        className="py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                            {row.labelFa}
                          </div>
                          <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
                            {row.legalBasis}
                            {row.appliedTaghliz ? ' · با تغلیظ ماه حرام' : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                            {formatToman(row.amountToman)}
                          </span>
                          <button
                            type="button"
                            aria-label={`حذف ${row.labelFa}`}
                            onClick={() =>
                              setDiyehItems((prev) => prev.filter((item) => item.uid !== row.uid))
                            }
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#8E95A0] hover:text-[#8A2C22] dark:hover:text-[#F4B4AE]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <p className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
                  مطابق ماده ۴۹۰ قانون مجازات اسلامی، میزان دیه به نرخ روز زمان پرداخت (یوم‌الاداء) محاسبه می‌شود و تغلیظ ماه حرام صرفاً شامل دیه نفس است و در دیه اعضا و جراحات اعمال نمی‌گردد.
                </p>
              </section>
            </div>
          ) : (
            /* Inheritance Sub-Tab */
            <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-6 items-start">
              <section className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-5">
                <h2 className="text-base font-bold text-[#13294B] dark:text-[#F5EFE4]">
                  مشخصات ماترک و وراث طبقه اول
                </h2>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                      ارزش خالص ماترک پس از کسر دیون و واجبات مالی (تومان)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={estateRaw}
                      onChange={(e) => setEstateRaw(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3.5 text-sm font-mono tabular-nums text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                    />
                    <p className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                      معادل: {formatToman(parseNumericInput(estateRaw))}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                      جنسیت متوفی
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-xl">
                      {[
                        { id: 'male', label: 'متوفی مرد است' },
                        { id: 'female', label: 'متوفی زن است' },
                      ].map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setDeceasedGender(g.id as 'male' | 'female')}
                          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                            deceasedGender === g.id
                              ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4]'
                              : 'text-[#5C6470] dark:text-[#A9B5C7]'
                          }`}
                        >
                          {g.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] flex items-center gap-2 text-xs text-[#13294B] dark:text-[#F5EFE4] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hasSpouse}
                        onChange={(e) => setHasSpouse(e.target.checked)}
                        className="w-4 h-4 accent-[#B48A3E] rounded"
                      />
                      <span>{deceasedGender === 'male' ? 'همسر (زوجه)' : 'شوهر (زوج)'}</span>
                    </label>
                    <label className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] flex items-center gap-2 text-xs text-[#13294B] dark:text-[#F5EFE4] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hasFather}
                        onChange={(e) => setHasFather(e.target.checked)}
                        className="w-4 h-4 accent-[#B48A3E] rounded"
                      />
                      <span>پدر در قید حیات</span>
                    </label>
                    <label className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] flex items-center gap-2 text-xs text-[#13294B] dark:text-[#F5EFE4] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hasMother}
                        onChange={(e) => setHasMother(e.target.checked)}
                        className="w-4 h-4 accent-[#B48A3E] rounded"
                      />
                      <span>مادر در قید حیات</span>
                    </label>
                  </div>

                  {deceasedGender === 'male' && hasSpouse && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                        تعداد همسران دائم (زوجه)
                      </label>
                      <select
                        value={wivesCount}
                        onChange={(e) => setWivesCount(Number(e.target.value))}
                        className="w-full sm:w-44 min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-sm tabular-nums text-[#13294B] dark:text-[#F5EFE4]"
                      >
                        {[1, 2, 3, 4].map((n) => (
                          <option key={n} value={n}>
                            {n.toLocaleString('fa-IR')} نفر
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                        تعداد پسران
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={sonsCount}
                        onChange={(e) => setSonsCount(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-sm tabular-nums text-[#13294B] dark:text-[#F5EFE4]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                        تعداد دختران
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={daughtersCount}
                        onChange={(e) =>
                          setDaughtersCount(Math.max(0, Number(e.target.value) || 0))
                        }
                        className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-sm tabular-nums text-[#13294B] dark:text-[#F5EFE4]"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Inheritance Result */}
              <section className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-5">
                {inheritanceResult ? (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                          جدول تقسیم سهم‌الارث قانونی
                        </div>
                        <div className="text-xl sm:text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                          {formatToman(inheritanceResult.totalDistributedToman)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(
                            `جدول تقسیم سهم‌الارث طبقه اول (ارزش خالص ماترک: ${formatToman(parseNumericInput(estateRaw))}):\n` +
                              inheritanceResult.rows
                                .map(
                                  (r) =>
                                    `- ${r.heirLabelFa}: ${r.totalPercent.toFixed(2)}٪ | جمع: ${formatToman(r.totalToman)}` +
                                    (r.count > 1 ? ` (سهم هر نفر: ${formatToman(r.perPersonToman)})` : '')
                                )
                                .join('\n') +
                              `\nمستند: ${inheritanceResult.legalBasis}`,
                            'جدول سهم‌الارث'
                          )
                        }
                        className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Copy className="w-3.5 h-3.5 text-[#B48A3E]" />
                        <span>کپی جدول</span>
                      </button>
                    </div>

                    <div className="divide-y divide-[#EFE9DE] dark:divide-[#203049] border-t border-b border-[#EFE9DE] dark:border-[#203049]">
                      {inheritanceResult.rows.map((row) => (
                        <div
                          key={row.heirLabelFa}
                          className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="font-bold text-[#13294B] dark:text-[#F5EFE4]">
                              {row.heirLabelFa}{' '}
                              <span className="font-normal text-[#B48A3E] dark:text-[#D4A95A] tabular-nums">
                                ({row.totalPercent.toFixed(2).replace(/\.00$/, '')}٪)
                              </span>
                            </div>
                            <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
                              {row.shareDescription}
                            </div>
                          </div>
                          <div className="text-right sm:text-left shrink-0 tabular-nums">
                            <div className="font-bold text-[#13294B] dark:text-[#F5EFE4]">
                              {formatToman(row.totalToman)}
                            </div>
                            {row.count > 1 && (
                              <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
                                سهم هر نفر: {formatToman(row.perPersonToman)}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {inheritanceResult.undistributedToman > 100 && (
                      <div className="rounded-xl border border-[#D8C39A] dark:border-[#6B5427] bg-[#FBF5E8] dark:bg-[#231D11] px-3.5 py-2.5 text-xs text-[#6E5119] dark:text-[#E8C884] tabular-nums">
                        مبلغ {formatToman(inheritanceResult.undistributedToman)} در حکم مال بلاوارث (ماده ۸۶۶ و ۹۴۹ ق.م) است.
                      </div>
                    )}

                    <div className="space-y-1 text-xs text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
                      <p>{inheritanceResult.specialRuleNote}</p>
                      <p className="text-[11px]">
                        <strong className="text-[#13294B] dark:text-[#F5EFE4]">مستند قانونی: </strong>
                        {inheritanceResult.legalBasis} — مطابق ماده ۹۴۶ ق.م اصلاحی ۱۳۸۷، زوجه از عین اموال منقول و از قیمت اموال غیرمنقول (اعم از عرصه و اعیان) ارث می‌برد.
                      </p>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] py-6 text-center">
                    مبلغ ماترک و حداقل یک وارث طبقه اول را انتخاب کنید تا سهم‌الارث محاسبه شود.
                  </p>
                )}
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
