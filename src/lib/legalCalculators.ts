// Pure offline Iranian legal calculation engine (inflation delay damages, court fees,
// Jalali statutory deadlines, Diyeh/Arsh, and Civil Code inheritance shares).

// ============================================================================
// 1. Central Bank of Iran Annual CPI Index (Base Year 1400 = 100)
// ============================================================================
export const CBI_CPI_TABLE: Record<number, number> = {
  1370: 0.30,
  1371: 0.38,
  1372: 0.46,
  1373: 0.62,
  1374: 0.93,
  1375: 1.15,
  1376: 1.35,
  1377: 1.59,
  1378: 1.91,
  1379: 2.15,
  1380: 2.40,
  1381: 2.78,
  1382: 3.21,
  1383: 3.70,
  1384: 4.09,
  1385: 4.58,
  1386: 5.42,
  1387: 6.79,
  1388: 7.53,
  1389: 8.46,
  1390: 10.28,
  1391: 13.42,
  1392: 18.08,
  1393: 20.90,
  1394: 23.38,
  1395: 25.50,
  1396: 27.95,
  1397: 36.66,
  1398: 51.78,
  1399: 71.33,
  1400: 100.0,
  1401: 146.5,
  1402: 206.1,
  1403: 273.1,
  1404: 360.5,
};

export const AVAILABLE_CPI_YEARS = Object.keys(CBI_CPI_TABLE)
  .map(Number)
  .sort((a, b) => a - b);

export interface DelayDamagesInput {
  mode: 'debt_522' | 'mehrieh_1082';
  principalToman: number;
  startYear: number;
  endYear: number;
  customStartIndex?: number | null;
  customEndIndex?: number | null;
}

export interface DelayDamagesResult {
  principalToman: number;
  updatedTotalToman: number;
  damagesOnlyToman: number;
  startIndex: number;
  endIndex: number;
  multiplier: number;
  inflationPercent: number;
  effectiveEndYear: number;
  legalBasis: string;
  formulaNote: string;
}

export function calculateDelayDamages(input: DelayDamagesInput): DelayDamagesResult | null {
  const principal = Math.max(0, input.principalToman);
  if (!Number.isFinite(principal) || principal <= 0) return null;

  // Under Art. 1082 Executive Regulation (Mehrieh), the numerator uses the index of the year prior to demand.
  const effectiveEndYear =
    input.mode === 'mehrieh_1082'
      ? Math.max(input.startYear, input.endYear - 1)
      : input.endYear;

  const startIndex =
    input.customStartIndex && input.customStartIndex > 0
      ? input.customStartIndex
      : CBI_CPI_TABLE[input.startYear];

  const endIndex =
    input.customEndIndex && input.customEndIndex > 0
      ? input.customEndIndex
      : CBI_CPI_TABLE[effectiveEndYear];

  if (!startIndex || !endIndex || startIndex <= 0 || endIndex <= 0) return null;

  const multiplier = Math.max(1, endIndex / startIndex);
  const updatedTotalToman = Math.round(principal * multiplier);
  const damagesOnlyToman = Math.max(0, updatedTotalToman - principal);
  const inflationPercent = Math.max(0, (multiplier - 1) * 100);

  if (input.mode === 'mehrieh_1082') {
    return {
      principalToman: principal,
      updatedTotalToman,
      damagesOnlyToman,
      startIndex,
      endIndex,
      multiplier,
      inflationPercent,
      effectiveEndYear,
      legalBasis:
        'تبصره الحاقی ماده ۱۰۸۲ قانون مدنی و آیین‌نامه اجرایی محاسبه مهریه به نرخ روز',
      formulaNote: `مبلغ مهریه × (شاخص سال قبل از مطالبه [${effectiveEndYear.toLocaleString('fa-IR')}] ÷ شاخص سال عقد [${input.startYear.toLocaleString('fa-IR')}])`,
    };
  }

  return {
    principalToman: principal,
    updatedTotalToman,
    damagesOnlyToman,
    startIndex,
    endIndex,
    multiplier,
    inflationPercent,
    effectiveEndYear,
    legalBasis:
      'ماده ۵۲۲ قانون آیین دادرسی مدنی و آرای وحدت رویه شماره ۷۳۳ و ۸۱۲ دیوان عالی کشور',
    formulaNote: `اصل دین × (شاخص زمان تأدیه [${effectiveEndYear.toLocaleString('fa-IR')}] ÷ شاخص زمان سررسید [${input.startYear.toLocaleString('fa-IR')}])`,
  };
}

// ============================================================================
// 2. Court Fees (هزینه دادرسی) & Attorney Statutory Fee / Tax Stamp
// ============================================================================
export type CourtClaimType = 'financial' | 'non_financial' | 'criminal' | 'declaration';
export type CourtStage = 'first_instance' | 'appeal' | 'cassation' | 'execution';

export interface CourtFeeInput {
  claimType: CourtClaimType;
  stage: CourtStage;
  claimAmountToman: number;
  isPeaceCourt?: boolean;
}

export interface CourtFeeResult {
  courtFeeToman: number;
  courtFeeRateLabel: string;
  attorneyTariffToman: number;
  attorneyTaxStampToman: number;
  legalBasis: string;
  notes: string[];
}

/**
 * Progressive statutory attorney fee under the 1398 Tariff Regulation (آیین‌نامه تعرفه حق‌الوکاله)
 */
export function calculateAttorneyTariffToman(
  claimAmountToman: number,
  stage: CourtStage
): number {
  if (claimAmountToman <= 0) return 0;

  let remaining = claimAmountToman;
  let total = 0;

  const brackets: Array<{ cap: number; rate: number }> = [
    { cap: 50_000_000, rate: 0.08 },
    { cap: 150_000_000, rate: 0.07 }, // 50M to 200M
    { cap: 800_000_000, rate: 0.05 }, // 200M to 1B
    { cap: 4_000_000_000, rate: 0.04 }, // 1B to 5B
    { cap: Infinity, rate: 0.03 }, // above 5B
  ];

  for (const b of brackets) {
    if (remaining <= 0) break;
    const slice = Math.min(remaining, b.cap);
    total += slice * b.rate;
    remaining -= slice;
  }

  // Stage share: 60% first instance, 40% appeal, 40% cassation, 2% (capped) execution
  if (stage === 'first_instance') {
    return Math.round(total * 0.6);
  }
  if (stage === 'appeal' || stage === 'cassation') {
    return Math.round(total * 0.4);
  }
  // Execution stage: 2% of claim amount (capped at 100M Toman)
  return Math.min(100_000_000, Math.round(claimAmountToman * 0.02));
}

export function calculateCourtFees(input: CourtFeeInput): CourtFeeResult {
  if (input.claimType === 'non_financial') {
    const baseFee =
      input.stage === 'first_instance'
        ? 300_000
        : input.stage === 'appeal'
        ? 450_000
        : input.stage === 'cassation'
        ? 600_000
        : 150_000;
    const tariff = input.stage === 'first_instance' ? 1_500_000 : 1_000_000;
    return {
      courtFeeToman: baseFee,
      courtFeeRateLabel: 'تعرفه ثابت دعاوی غیرمالی (تقریبی)',
      attorneyTariffToman: tariff,
      attorneyTaxStampToman: Math.round(tariff * 0.05),
      legalBasis: 'قانون وصول برخی از درآمدهای دولت و جدول تعرفه خدمات قضایی قانون بودجه',
      notes: [
        'هزینه دادرسی دعاوی غیرمالی بسته به نوع دعوا (خانواده، تخلیه، اعسار و...) در بازه حدود ۱۵۰ تا ۴۰۰ هزار تومان در قانون بودجه سالانه تعیین می‌شود.',
        'تمبر مالیاتی وکالت‌نامه مطابق ماده ۱۰۳ قانون مالیات‌های مستقیم معادل ۵٪ حق‌الوکاله است.',
      ],
    };
  }

  if (input.claimType === 'criminal') {
    const fee = input.stage === 'first_instance' ? 150_000 : 200_000;
    const tariff = 2_000_000;
    return {
      courtFeeToman: fee,
      courtFeeRateLabel: 'تعرفه شکواییه و اعتراض کیفری',
      attorneyTariffToman: tariff,
      attorneyTaxStampToman: Math.round(tariff * 0.05),
      legalBasis: 'جدول تعرفه خدمات قضایی در امور کیفری (قانون بودجه سالانه)',
      notes: [
        'هزینه ثبت شکواییه کیفری در دادسرا ثابت و مستقل از مبلغ ضرر و زیان است (به جز مطالبه ضرر و زیان ناشی از جرم که مشمول تعرفه مالی است).',
        'هزینه خدمات دفتر خدمات الکترونیک قضایی جداگانه دریافت می‌شود.',
      ],
    };
  }

  if (input.claimType === 'declaration') {
    return {
      courtFeeToman: 80_000,
      courtFeeRateLabel: 'تعرفه ثبت و ابلاغ اظهارنامه رسمی',
      attorneyTariffToman: 500_000,
      attorneyTaxStampToman: 25_000,
      legalBasis: 'ماده ۱۵۶ قانون آیین دادرسی مدنی و تعرفه خدمات الکترونیک قضایی',
      notes: [
        'هزینه ثبت اظهارنامه به ازای هر صفحه و هر مخاطب در دفاتر خدمات الکترونیک قضایی اندکی متغیر است.',
      ],
    };
  }

  // Financial Claims
  const amount = Math.max(0, input.claimAmountToman);
  let rate = 0.035;
  let rateLabel = '۳.۵٪ بهای خواسته (مرحله بدوی)';
  let legalBasis = 'ماده ۳ قانون وصول برخی از درآمدهای دولت و احکام قانون بودجه سالانه';

  if (input.stage === 'first_instance') {
    if (amount <= 20_000_000 || input.isPeaceCourt) {
      rate = 0.025;
      rateLabel = '۲.۵٪ بهای خواسته (تا سقف ۲۰ میلیون تومان / دادگاه صلح)';
    } else {
      rate = 0.035;
      rateLabel = '۳.۵٪ بهای خواسته (دعاوی مالی بالای ۲۰ میلیون تومان)';
    }
  } else if (input.stage === 'appeal') {
    rate = 0.045;
    rateLabel = '۴.۵٪ محکوم‌به مورد اعتراض (تجدیدنظر / واخواهی)';
  } else if (input.stage === 'cassation') {
    rate = 0.055;
    rateLabel = '۵.۵٪ محکوم‌به مورد اعتراض (فرجام / اعاده دادرسی / اعتراض ثالث)';
  } else {
    rate = 0.05;
    rateLabel = '۵٪ محکوم‌به (نیم‌عشر اجرایی — اجرای احکام مدنی)';
    legalBasis = 'مواد ۱۵۸ و ۱۶۰ قانون اجرای احکام مدنی (نیم‌عشر اجرایی)';
  }

  const courtFeeToman = Math.round(amount * rate);
  const attorneyTariffToman = calculateAttorneyTariffToman(amount, input.stage);
  const attorneyTaxStampToman = Math.round(attorneyTariffToman * 0.05);

  return {
    courtFeeToman,
    courtFeeRateLabel: rateLabel,
    attorneyTariffToman,
    attorneyTaxStampToman,
    legalBasis,
    notes: [
      'در دعاوی مالی راجع به اموال غیرمنقول، مبنای محاسبه هزینه دادرسی ارزش منطقه‌ای ملک (تقویم معاملاتی) و نه ارزش روز بازار است (ماده ۶۲ ق.آ.د.م).',
      'تمبر مالیاتی وکیل طبق ماده ۱۰۳ قانون مالیات‌های مستقیم معادل ۵٪ حق‌الوکاله مندرج در قرارداد یا تعرفه (هرکدام بیشتر باشد) محاسبه می‌شود.',
    ],
  };
}

// ============================================================================
// 3. Jalali Calendar Math & Legal Deadlines (مواعید قانونی — مواد ۴۴۳ و ۴۴۴ ق.آ.د.م)
// ============================================================================
export const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

export const PERSIAN_WEEKDAYS = [
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
  'شنبه',
] as const;

// Fixed Solar Hijri official public holidays in Iran (month-day)
const FIXED_IRAN_HOLIDAYS: Record<string, string> = {
  '1-1': 'آغاز نوروز',
  '1-2': 'عید نوروز',
  '1-3': 'عید نوروز',
  '1-4': 'عید نوروز',
  '1-12': 'روز جمهوری اسلامی',
  '1-13': 'روز طبیعت',
  '3-14': 'رحلت امام خمینی (ره)',
  '3-15': 'قیام ۱۵ خرداد',
  '11-22': 'پیروزی انقلاب اسلامی',
  '12-29': 'ملی شدن صنعت نفت',
};

export interface JalaliDate {
  jy: number;
  jm: number;
  jd: number;
}

const JALALI_BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097,
  2192, 2262, 2324, 2394, 2456, 3178,
];

function div(a: number, b: number): number {
  return Math.trunc(a / b);
}

function jalCal(jy: number): { leap: number; gy: number; march: number } {
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0];
  let jump = 0;

  for (let i = 1; i < JALALI_BREAKS.length; i += 1) {
    const jm = JALALI_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(jump % 33, 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div((n % 33) + 3, 4);
  if (jump % 33 === 4 && jump - n === 4) {
    leapJ += 1;
  }

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) {
    n = n - jump + div(jump + 4, 33) * 33;
  }
  let leap = (((n + 1) % 33) - 1) % 4;
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

export function isJalaliLeapYear(jy: number): boolean {
  return jalCal(jy).leap === 0;
}

export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function gregorianToJdn(gy: number, gm: number, gd: number): number {
  const a = div(14 - gm, 12);
  const y = gy + 4800 - a;
  const m = gm + 12 * a - 3;
  return gd + div(153 * m + 2, 5) + 365 * y + div(y, 4) - div(y, 100) + div(y, 400) - 32045;
}

function jdnToGregorianYear(jdn: number): number {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(j % 1461, 4) * 5 + 308;
  const gm = (div(i, 153) % 12) + 1;
  return div(j, 1461) - 100100 + div(8 - gm, 6);
}

export function jalaliToJdn(jy: number, jm: number, jd: number): number {
  const r = jalCal(jy);
  return gregorianToJdn(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

export function jdnToJalali(jdn: number): JalaliDate {
  const gy = jdnToGregorianYear(jdn);
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = gregorianToJdn(gy, 3, r.march);
  let k = jdn - jdn1f;

  if (k >= 0) {
    if (k <= 185) {
      const jm = 1 + div(k, 31);
      const jd = (k % 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }

  const jm = 7 + div(k, 30);
  const jd = (k % 30) + 1;
  return { jy, jm, jd };
}

export function getTodayJalali(): JalaliDate {
  const now = new Date();
  const jdn = gregorianToJdn(now.getFullYear(), now.getMonth() + 1, now.getDate());
  return jdnToJalali(jdn);
}

export function jdnWeekdayIndex(jdn: number): number {
  // JDN % 7: 0=Mon, 1=Tue, 2=Wed, 3=Thu, 4=Fri, 5=Sat, 6=Sun
  // Map to JS getDay style: 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
  const map = [1, 2, 3, 4, 5, 6, 0];
  return map[((jdn % 7) + 7) % 7];
}

export function formatJalaliFull(d: JalaliDate, jdn?: number): string {
  const dayNum = d.jd.toLocaleString('fa-IR');
  const yearNum = d.jy.toLocaleString('fa-IR').replace(/٬/g, '');
  const monthName = JALALI_MONTHS[d.jm - 1] || '';
  if (typeof jdn === 'number') {
    const weekday = PERSIAN_WEEKDAYS[jdnWeekdayIndex(jdn)];
    return `${weekday}، ${dayNum} ${monthName} ${yearNum}`;
  }
  return `${dayNum} ${monthName} ${yearNum}`;
}

export function formatJalaliSlash(d: JalaliDate): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.jy}/${pad(d.jm)}/${pad(d.jd)}`;
}

export interface LegalDeadlinePreset {
  id: string;
  labelFa: string;
  unit: 'days' | 'months';
  amount: number;
  legalBasis: string;
}

export const LEGAL_DEADLINE_PRESETS: LegalDeadlinePreset[] = [
  {
    id: 'appeal_20d',
    labelFa: 'تجدیدنظرخواهی و واخواهی (مقیم ایران — ۲۰ روز)',
    unit: 'days',
    amount: 20,
    legalBasis: 'مواد ۳۰۶ و ۳۳۶ قانون آیین دادرسی مدنی و ماده ۴۳۱ ق.آ.د.ک',
  },
  {
    id: 'appeal_2m_abroad',
    labelFa: 'تجدیدنظرخواهی و واخواهی (مقیم خارج — ۲ ماه)',
    unit: 'months',
    amount: 2,
    legalBasis: 'مواد ۳۰۶ و ۳۳۶ قانون آیین دادرسی مدنی',
  },
  {
    id: 'cassation_20d',
    labelFa: 'فرجام‌خواهی و اعاده دادرسی (۲۰ روز)',
    unit: 'days',
    amount: 20,
    legalBasis: 'مواد ۳۹۷ و ۴۲۷ قانون آیین دادرسی مدنی',
  },
  {
    id: 'prosecutor_objection_10d',
    labelFa: 'اعتراض به قرارهای دادسرا (۱۰ روز)',
    unit: 'days',
    amount: 10,
    legalBasis: 'ماده ۲۷۰ قانون آیین دادرسی کیفری',
  },
  {
    id: 'expert_objection_7d',
    labelFa: 'اعتراض به نظریه کارشناس رسمی (۷ روز)',
    unit: 'days',
    amount: 7,
    legalBasis: 'ماده ۲۶۰ قانون آیین دادرسی مدنی',
  },
  {
    id: 'attachment_lawsuit_10d',
    labelFa: 'اقامه دعوای اصلی پس از تأمین خواسته (۱۰ روز)',
    unit: 'days',
    amount: 10,
    legalBasis: 'ماده ۱۱۲ قانون آیین دادرسی مدنی',
  },
  {
    id: 'execution_10d',
    labelFa: 'مهلت اجرای اختیاری اجراییه (۱۰ روز)',
    unit: 'days',
    amount: 10,
    legalBasis: 'ماده ۳۴ قانون اجرای احکام مدنی',
  },
  {
    id: 'cheque_6m',
    labelFa: 'شکایت کیفری چک بلامحل (۶ ماه)',
    unit: 'months',
    amount: 6,
    legalBasis: 'ماده ۱۱ قانون صدور چک',
  },
  {
    id: 'custom',
    labelFa: 'موعد دلخواه (روز یا ماه)',
    unit: 'days',
    amount: 15,
    legalBasis: 'مواد ۴۴۳ تا ۴۴۵ قانون آیین دادرسی مدنی',
  },
];

export interface DeadlineCalculationResult {
  noticeDateFormatted: string;
  noticeDateSlash: string;
  firstCountDayFormatted: string;
  rawFinalDateFormatted: string;
  finalActionDateFormatted: string;
  finalActionDateSlash: string;
  shiftedForHoliday: boolean;
  holidayReasons: string[];
  totalCalendarDays: number;
  legalBasis: string;
}

export function calculateLegalDeadline(params: {
  noticeDate: JalaliDate;
  amount: number;
  unit: 'days' | 'months';
  excludeNoticeAndActionDays: boolean;
  extraLunarHolidayOnFinalDay: boolean;
  legalBasis: string;
}): DeadlineCalculationResult {
  const safeAmount = Math.max(1, Math.min(3650, Math.floor(params.amount)));
  const safeJd = Math.min(
    Math.max(1, params.noticeDate.jd),
    jalaliMonthLength(params.noticeDate.jy, params.noticeDate.jm)
  );
  const startDate: JalaliDate = {
    jy: params.noticeDate.jy,
    jm: params.noticeDate.jm,
    jd: safeJd,
  };
  const startJdn = jalaliToJdn(startDate.jy, startDate.jm, startDate.jd);
  const firstCountJdn = startJdn + 1;

  // Under Art. 445 CPC:
  // Day-based deadlines: neither notice day nor action day is counted -> full N days between notice & action day => action day = startJdn + N + 1 (if excludeNoticeAndActionDays is true, else startJdn + N).
  // Month-based deadlines (Art. 443 CPC): 1 month = 30 days.
  const durationDays = params.unit === 'months' ? safeAmount * 30 : safeAmount;
  const rawFinalJdn = params.excludeNoticeAndActionDays
    ? startJdn + durationDays + 1
    : startJdn + durationDays;

  let finalJdn = rawFinalJdn;
  const holidayReasons: string[] = [];

  const checkHoliday = (jdn: number, allowExtraLunar: boolean): string | null => {
    const d = jdnToJalali(jdn);
    const weekday = jdnWeekdayIndex(jdn);
    const fixedKey = `${d.jm}-${d.jd}`;
    if (FIXED_IRAN_HOLIDAYS[fixedKey]) {
      return `${FIXED_IRAN_HOLIDAYS[fixedKey]} (${formatJalaliSlash(d)})`;
    }
    if (weekday === 5) {
      return `جمعه (${formatJalaliSlash(d)})`;
    }
    if (allowExtraLunar && jdn === rawFinalJdn) {
      return `تعطیلی مناسبتی/قمری انتخاب‌شده (${formatJalaliSlash(d)})`;
    }
    return null;
  };

  // Art. 444 CPC: If final day falls on a public holiday, extends to the first working day after
  let guard = 0;
  while (guard < 10) {
    const reason = checkHoliday(finalJdn, params.extraLunarHolidayOnFinalDay);
    if (!reason) break;
    holidayReasons.push(reason);
    finalJdn += 1;
    guard += 1;
  }

  const firstCountDate = jdnToJalali(firstCountJdn);
  const rawFinalDate = jdnToJalali(rawFinalJdn);
  const finalDate = jdnToJalali(finalJdn);

  return {
    noticeDateFormatted: formatJalaliFull(startDate, startJdn),
    noticeDateSlash: formatJalaliSlash(startDate),
    firstCountDayFormatted: formatJalaliFull(firstCountDate, firstCountJdn),
    rawFinalDateFormatted: formatJalaliFull(rawFinalDate, rawFinalJdn),
    finalActionDateFormatted: formatJalaliFull(finalDate, finalJdn),
    finalActionDateSlash: formatJalaliSlash(finalDate),
    shiftedForHoliday: finalJdn !== rawFinalJdn,
    holidayReasons,
    totalCalendarDays: finalJdn - startJdn,
    legalBasis: params.legalBasis,
  };
}

// ============================================================================
// 4A. Diyeh & Arsh Calculator (محاسبه‌گر دیه و ارش — قانون مجازات اسلامی)
// ============================================================================
export interface DiyehRatePreset {
  year: number;
  regularMonthToman: number;
  sacredMonthToman: number;
}

export const DIYEH_RATE_PRESETS: DiyehRatePreset[] = [
  { year: 1404, regularMonthToman: 1_600_000_000, sacredMonthToman: 2_133_333_333 },
  { year: 1403, regularMonthToman: 1_200_000_000, sacredMonthToman: 1_600_000_000 },
  { year: 1402, regularMonthToman: 900_000_000, sacredMonthToman: 1_200_000_000 },
];

export interface DiyehInjuryPreset {
  id: string;
  categoryFa: string;
  labelFa: string;
  fractionPercent: number; // percentage of full Diyeh
  legalBasis: string;
  eligibleForSacredMonth: boolean;
}

export const DIYEH_INJURY_PRESETS: DiyehInjuryPreset[] = [
  {
    id: 'full_life',
    categoryFa: 'دیه نفس',
    labelFa: 'دیه کامل نفس (۱۰۰٪)',
    fractionPercent: 100,
    legalBasis: 'ماده ۵۴۹ و ۵۵۵ قانون مجازات اسلامی',
    eligibleForSacredMonth: true,
  },
  {
    id: 'haresseh_head',
    categoryFa: 'جراحات سر و صورت',
    labelFa: 'حارصه — خراشیدگی پوست سر یا صورت (۱٪)',
    fractionPercent: 1,
    legalBasis: 'بند الف ماده ۷۰۹ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
  {
    id: 'damieh_head',
    categoryFa: 'جراحات سر و صورت',
    labelFa: 'دامیه — جراحت همراه با خونریزی کم یا زیاد (۲٪)',
    fractionPercent: 2,
    legalBasis: 'بند ب ماده ۷۰۹ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
  {
    id: 'motelahemeh_head',
    categoryFa: 'جراحات سر و صورت',
    labelFa: 'متلاحمه — بریدگی عمیق گوشت بدون رسیدن به پوست استخوان (۳٪)',
    fractionPercent: 3,
    legalBasis: 'بند پ ماده ۷۰۹ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
  {
    id: 'semhagh_head',
    categoryFa: 'جراحات سر و صورت',
    labelFa: 'سمحاق — جراحت منتهی به پوست نازک روی استخوان (۴٪)',
    fractionPercent: 4,
    legalBasis: 'بند ت ماده ۷۰۹ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
  {
    id: 'mozeheh_head',
    categoryFa: 'جراحات سر و صورت',
    labelFa: 'موضحه — آشکار شدن استخوان سر یا صورت (۵٪)',
    fractionPercent: 5,
    legalBasis: 'بند ث ماده ۷۰۹ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
  {
    id: 'hashemeh_head',
    categoryFa: 'جراحات سر و صورت',
    labelFa: 'هاشمه — شکستن استخوان سر یا صورت (۱۰٪)',
    fractionPercent: 10,
    legalBasis: 'بند ج ماده ۷۰۹ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
  {
    id: 'monagheleh_head',
    categoryFa: 'جراحات سر و صورت',
    labelFa: 'منقله — جابه‌جایی استخوان نیازمند جااندازی (۱۵٪)',
    fractionPercent: 15,
    legalBasis: 'بند چ ماده ۷۰۹ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
  {
    id: 'mamoumeh_head',
    categoryFa: 'جراحات سر و صورت',
    labelFa: 'مأمومه — جراحت منتهی به کیسه مغز (۳۳.۳۳٪ / یک‌سوم)',
    fractionPercent: 100 / 3,
    legalBasis: 'بند ح ماده ۷۰۹ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
  {
    id: 'bruise_face_red',
    categoryFa: 'تغییر رنگ پوست',
    labelFa: 'سرخ‌شدگی صورت (۰.۱۵٪ — یک‌ونیم هزارم)',
    fractionPercent: 0.15,
    legalBasis: 'بند الف ماده ۷۱۴ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
  {
    id: 'bruise_face_purple',
    categoryFa: 'تغییر رنگ پوست',
    labelFa: 'کبودی صورت (۰.۳٪ — سه‌هزارم)',
    fractionPercent: 0.3,
    legalBasis: 'بند الف ماده ۷۱۴ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
  {
    id: 'bruise_face_black',
    categoryFa: 'تغییر رنگ پوست',
    labelFa: 'سیاه‌شدگی صورت (۰.۶٪ — شش‌هزارم)',
    fractionPercent: 0.6,
    legalBasis: 'بند الف ماده ۷۱۴ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
  {
    id: 'bruise_body_black',
    categoryFa: 'تغییر رنگ پوست',
    labelFa: 'سیاه‌شدگی سایر اعضای بدن (۰.۳٪ — سه‌هزارم)',
    fractionPercent: 0.3,
    legalBasis: 'بند ب ماده ۷۱۴ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
  {
    id: 'limb_fracture_healed',
    categoryFa: 'شکستگی اعضا',
    labelFa: 'شکستگی یک استخوان عضو با بهبودی بدون عیب (۸٪)',
    fractionPercent: 8,
    legalBasis: 'ماده ۵۶۹ قانون مجازات اسلامی (چهارپنجمِ یک‌دهم دیه کامل برای عضو با دیه نصف)',
    eligibleForSacredMonth: false,
  },
  {
    id: 'hand_or_foot_full',
    categoryFa: 'دیه اعضا',
    labelFa: 'از بین رفتن یک دست یا یک پا (۵۰٪)',
    fractionPercent: 50,
    legalBasis: 'مواد ۶۳۵ و ۶۵۰ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
  {
    id: 'eye_one',
    categoryFa: 'دیه منافع و حواس',
    labelFa: 'از بین رفتن بینایی یک چشم (۵۰٪)',
    fractionPercent: 50,
    legalBasis: 'ماده ۵۸۷ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
  {
    id: 'tooth_front',
    categoryFa: 'دندان',
    labelFa: 'از بین رفتن یک دندان جلو (۵٪)',
    fractionPercent: 5,
    legalBasis: 'ماده ۶۱۶ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
  {
    id: 'tooth_back',
    categoryFa: 'دندان',
    labelFa: 'از بین رفتن یک دندان عقب (۲.۵٪)',
    fractionPercent: 2.5,
    legalBasis: 'ماده ۶۱۶ قانون مجازات اسلامی',
    eligibleForSacredMonth: false,
  },
];

export interface SelectedDiyehItem {
  uid: string;
  labelFa: string;
  percent: number;
  legalBasis: string;
  eligibleForSacredMonth: boolean;
}

export function calculateDiyehSummary(
  baseFullDiyehToman: number,
  isSacredMonth: boolean,
  items: SelectedDiyehItem[]
) {
  const rows = items.map((item) => {
    const effectiveBase =
      isSacredMonth && item.eligibleForSacredMonth
        ? Math.round((baseFullDiyehToman * 4) / 3)
        : baseFullDiyehToman;
    const amountToman = Math.round((effectiveBase * item.percent) / 100);
    return {
      ...item,
      amountToman,
      appliedTaghliz: isSacredMonth && item.eligibleForSacredMonth,
    };
  });

  const totalToman = rows.reduce((sum, r) => sum + r.amountToman, 0);
  const totalPercent = rows.reduce((sum, r) => sum + r.percent, 0);

  return {
    rows,
    totalToman,
    totalPercent,
  };
}

// ============================================================================
// 4B. Inheritance Calculator (سهم‌الارث طبقه اول — قانون مدنی ایران)
// ============================================================================
export interface InheritanceInput {
  netEstateToman: number;
  deceasedGender: 'male' | 'female';
  hasSpouse: boolean;
  wivesCount: number; // only used when deceasedGender === 'male' && hasSpouse
  hasFather: boolean;
  hasMother: boolean;
  sonsCount: number;
  daughtersCount: number;
}

export interface InheritanceShareRow {
  heirLabelFa: string;
  count: number;
  shareDescription: string;
  totalPercent: number;
  totalToman: number;
  perPersonToman: number;
}

export interface InheritanceResult {
  rows: InheritanceShareRow[];
  totalDistributedToman: number;
  undistributedToman: number;
  specialRuleNote: string;
  legalBasis: string;
}

export function calculateFirstClassInheritance(input: InheritanceInput): InheritanceResult | null {
  const estate = Math.max(0, input.netEstateToman);
  if (estate <= 0) return null;

  const sons = Math.max(0, Math.floor(input.sonsCount));
  const daughters = Math.max(0, Math.floor(input.daughtersCount));
  const hasChildren = sons + daughters > 0;
  const wivesCount = input.deceasedGender === 'male' && input.hasSpouse ? Math.max(1, Math.min(4, Math.floor(input.wivesCount))) : 0;
  const hasHusband = input.deceasedGender === 'female' && input.hasSpouse;
  const hasAnyHeir =
    hasHusband || wivesCount > 0 || input.hasFather || input.hasMother || hasChildren;

  if (!hasAnyHeir) return null;

  // Fractions represented as numbers out of 1.0 (precise enough for Toman rounding)
  let spouseFrac = 0;
  let spouseDesc = '';
  if (hasHusband) {
    spouseFrac = hasChildren ? 1 / 4 : 1 / 2;
    spouseDesc = hasChildren ? 'فرض شوهر با وجود فرزند (۱/۴)' : 'فرض شوهر بدون فرزند (۱/۲)';
  } else if (wivesCount > 0) {
    spouseFrac = hasChildren ? 1 / 8 : 1 / 4;
    spouseDesc = hasChildren
      ? wivesCount > 1
        ? `فرض مشترک ${wivesCount.toLocaleString('fa-IR')} زوجه با فرزند (۱/۸ بالسویه)`
        : 'فرض زوجه با وجود فرزند (۱/۸)'
      : wivesCount > 1
      ? `فرض مشترک ${wivesCount.toLocaleString('fa-IR')} زوجه بدون فرزند (۱/۴ بالسویه)`
      : 'فرض زوجه بدون فرزند (۱/۴)';
  }

  let fatherFrac = 0;
  let motherFrac = 0;
  let sonsTotalFrac = 0;
  let daughtersTotalFrac = 0;
  let fatherDesc = '';
  let motherDesc = '';
  let sonsDesc = '';
  let daughtersDesc = '';
  let specialRuleNote = 'تقسیم مطابق مقررات طبقه اول ارث در قانون مدنی ایران انجام شد.';

  const remainderAfterSpouse = 1 - spouseFrac;

  if (!hasChildren) {
    // No children -> Father & Mother only (plus optional spouse)
    if (input.hasFather && input.hasMother) {
      // Art. 906 & 913 Civil Code: Mother takes 1/3 (without brothers blocking), Father takes remainder
      motherFrac = 1 / 3;
      fatherFrac = remainderAfterSpouse - motherFrac;
      // If spouse is husband (1/2), remainder is 1/2 -> mother 1/3, father 1/6
      motherDesc = 'فرض مادر بدون فرزند و حاجب (۱/۳)';
      fatherDesc = 'باقیمانده پس از فرض همسر و مادر به قرابت';
      if (hasHusband) {
        specialRuleNote = 'در صورت وجود شوهر (۱/۲) و ابوین، مادر ۱/۳ و پدر باقیمانده (۱/۶) را می‌برد (ماده ۹۱۳ ق.م).';
      }
    } else if (input.hasFather) {
      fatherFrac = remainderAfterSpouse;
      fatherDesc = 'تمام ماترک (یا باقیمانده پس از فرض همسر) به قرابت';
    } else if (input.hasMother) {
      motherFrac = remainderAfterSpouse;
      motherDesc = '۱/۳ به فرض و باقیمانده به رد (در نبود پدر و فرزند)';
    } else if (hasHusband) {
      // Husband alone: 1/2 by Fard + 1/2 by Radd (Art. 905 & 949 Civil Code)
      spouseFrac = 1;
      spouseDesc = '۱/۲ به فرض و ۱/۲ به رد (ماده ۹۴۹ قانون مدنی)';
      specialRuleNote = 'طبق ماده ۹۴۹ ق.م در نبود هیچ وارث دیگری، شوهر تمام ترکه را به فرض و رد می‌برد.';
    } else if (wivesCount > 0) {
      // Wife alone: strictly takes only 1/4 (Art. 949 Civil Code - rest goes to state / حاکم)
      specialRuleNote = 'طبق ماده ۹۴۹ قانون مدنی، زوجه فقط نصیب فرض خود (۱/۴) را می‌برد و باقیمانده در حکم مال بلاوارث است.';
    }
  } else {
    // Children exist!
    if (input.hasFather) {
      fatherFrac = 1 / 6;
      fatherDesc = 'فرض پدر با وجود فرزند (۱/۶)';
    }
    if (input.hasMother) {
      motherFrac = 1 / 6;
      motherDesc = 'فرض مادر با وجود فرزند (۱/۶)';
    }

    if (sons > 0) {
      // Sons (with or without daughters) take remainder by Qarabat (2:1 ratio)
      const remainingForChildren = Math.max(0, 1 - spouseFrac - fatherFrac - motherFrac);
      const totalUnits = sons * 2 + daughters;
      sonsTotalFrac = (remainingForChildren * (sons * 2)) / totalUnits;
      daughtersTotalFrac = (remainingForChildren * daughters) / totalUnits;
      sonsDesc =
        daughters > 0
          ? 'باقیمانده به قرابت با نسبت ۲ به ۱ نسبت به دختر (ماده ۹۰۷ ق.م)'
          : 'باقیمانده ماترک به قرابت بالسویه (ماده ۹۰۷ ق.م)';
      if (daughters > 0) {
        daughtersDesc = 'باقیمانده به قرابت با نسبت ۱ به ۲ نسبت به پسر (ماده ۹۰۷ ق.م)';
      }
    } else {
      // Only daughter(s), no sons -> Fard rules (1/2 for 1 daughter, 2/3 for 2+ daughters) + Radd / Owl
      const daughterBaseFard = daughters === 1 ? 1 / 2 : 2 / 3;
      const totalAssigned = spouseFrac + fatherFrac + motherFrac + daughterBaseFard;

      if (Math.abs(totalAssigned - 1) < 1e-9) {
        daughtersTotalFrac = daughterBaseFard;
        daughtersDesc =
          daughters === 1 ? 'فرض تک‌دختر (۱/۲)' : 'فرض مشترک دختران (۲/۳ بالسویه)';
      } else if (totalAssigned > 1) {
        // Deficit (عول) — Under Iranian Civil Code (Art. 909 & 914), deficit is deducted from daughter(s)
        const deficit = totalAssigned - 1;
        daughtersTotalFrac = Math.max(0, daughterBaseFard - deficit);
        daughtersDesc =
          daughters === 1
            ? 'فرض تک‌دختر پس از کسر نقص/عول (ماده ۹۱۴ ق.م)'
            : 'فرض دختران پس از کسر نقص/عول (ماده ۹۱۴ ق.م)';
        specialRuleNote =
          'مجموع فروض از کل ترکه بیشتر شد؛ طبق ماده ۹۱۴ قانون مدنی (فقه امامیه)، نقص منحصراً بر سهم دختر یا دختران وارد می‌شود.';
      } else {
        // Surplus (رد) — Distributed proportionally among non-spouse Fard holders (father, mother, daughter(s))
        const surplus = 1 - totalAssigned;
        const raddBase = fatherFrac + motherFrac + daughterBaseFard;
        if (raddBase > 0) {
          if (input.hasFather) {
            fatherFrac += surplus * (fatherFrac / raddBase);
            fatherDesc = 'فرض (۱/۶) + سهم از رد مازاد (ماده ۹۰۵ ق.م)';
          }
          if (input.hasMother) {
            motherFrac += surplus * (motherFrac / raddBase);
            motherDesc = 'فرض (۱/۶) + سهم از رد مازاد (ماده ۹۰۵ ق.م)';
          }
          daughtersTotalFrac = daughterBaseFard + surplus * (daughterBaseFard / raddBase);
          daughtersDesc =
            daughters === 1
              ? 'فرض تک‌دختر (۱/۲) + سهم از رد مازاد'
              : 'فرض دختران (۲/۳) + سهم از رد مازاد';
          specialRuleNote =
            'باقیمانده ترکه (رد) مطابق ماده ۹۰۵ قانون مدنی به نسبت فروض میان وراث به جز همسر تقسیم شد.';
        }
      }
    }
  }

  const rows: InheritanceShareRow[] = [];

  if (hasHusband && spouseFrac > 0) {
    const amt = Math.round(estate * spouseFrac);
    rows.push({
      heirLabelFa: 'شوهر',
      count: 1,
      shareDescription: spouseDesc,
      totalPercent: spouseFrac * 100,
      totalToman: amt,
      perPersonToman: amt,
    });
  } else if (wivesCount > 0 && spouseFrac > 0) {
    const amt = Math.round(estate * spouseFrac);
    rows.push({
      heirLabelFa: wivesCount > 1 ? `همسران (${wivesCount.toLocaleString('fa-IR')} نفر)` : 'همسر (زوجه)',
      count: wivesCount,
      shareDescription: spouseDesc,
      totalPercent: spouseFrac * 100,
      totalToman: amt,
      perPersonToman: Math.round(amt / wivesCount),
    });
  }

  if (input.hasFather && fatherFrac > 0) {
    const amt = Math.round(estate * fatherFrac);
    rows.push({
      heirLabelFa: 'پدر',
      count: 1,
      shareDescription: fatherDesc,
      totalPercent: fatherFrac * 100,
      totalToman: amt,
      perPersonToman: amt,
    });
  }

  if (input.hasMother && motherFrac > 0) {
    const amt = Math.round(estate * motherFrac);
    rows.push({
      heirLabelFa: 'مادر',
      count: 1,
      shareDescription: motherDesc,
      totalPercent: motherFrac * 100,
      totalToman: amt,
      perPersonToman: amt,
    });
  }

  if (sons > 0 && sonsTotalFrac > 0) {
    const amt = Math.round(estate * sonsTotalFrac);
    rows.push({
      heirLabelFa: sons > 1 ? `پسران (${sons.toLocaleString('fa-IR')} نفر)` : 'پسر',
      count: sons,
      shareDescription: sonsDesc,
      totalPercent: sonsTotalFrac * 100,
      totalToman: amt,
      perPersonToman: Math.round(amt / sons),
    });
  }

  if (daughters > 0 && daughtersTotalFrac > 0) {
    const amt = Math.round(estate * daughtersTotalFrac);
    rows.push({
      heirLabelFa: daughters > 1 ? `دختران (${daughters.toLocaleString('fa-IR')} نفر)` : 'دختر',
      count: daughters,
      shareDescription: daughtersDesc,
      totalPercent: daughtersTotalFrac * 100,
      totalToman: amt,
      perPersonToman: Math.round(amt / daughters),
    });
  }

  const totalDistributedToman = rows.reduce((sum, r) => sum + r.totalToman, 0);
  const undistributedToman = Math.max(0, estate - totalDistributedToman);

  return {
    rows,
    totalDistributedToman,
    undistributedToman,
    specialRuleNote,
    legalBasis: 'مواد ۸۹۹ تا ۹۱۵ و ۹۴۶ تا ۹۴۹ قانون مدنی ایران (ارث طبقه اول)',
  };
}

// ============================================================================
// Formatting Helpers
// ============================================================================
export function formatToman(value: number): string {
  return `${Math.round(value).toLocaleString('fa-IR')} تومان`;
}

export function formatRial(tomanValue: number): string {
  return `${Math.round(tomanValue * 10).toLocaleString('fa-IR')} ریال`;
}

export function parseNumericInput(raw: string): number {
  const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  let normalized = raw.trim();
  for (let i = 0; i < 10; i += 1) {
    normalized = normalized
      .replaceAll(persianDigits[i], String(i))
      .replaceAll(arabicDigits[i], String(i));
  }
  const clean = normalized.replace(/[^0-9.]/g, '');
  const parsed = Number(clean);
  return Number.isFinite(parsed) ? parsed : 0;
}
