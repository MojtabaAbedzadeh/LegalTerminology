export type LegalBranch = 'civil' | 'criminal' | 'commercial' | 'procedure' | 'public';

export type BranchFilter = 'all' | LegalBranch;

export type AccountPlan = 'free' | 'pro';
export type SubscriptionStatus = 'active' | 'expired';

export interface LegalTerm {
  id: string;
  titleFa: string;
  titleEn: string;
  branch: LegalBranch;
  subBranch?: string;
  definitionFa: string;
  legalBasis: string;
  exampleFa: string;
  precedentFa?: string;
  examTipFa?: string;
  relatedIds: string[];
  stageTag?: string;
}

export interface AiAnalysisResult {
  mode: 'term' | 'compare';
  query: string;
  titleFa: string;
  titleEn: string;
  branch: LegalBranch;
  branchLabel: string;
  summary: string;
  legalBasis: string;
  examples: string[];
  comparisonPoints: string[];
}

export type PetitionDocumentType =
  | 'دادخواست حقوقی بدوی'
  | 'دادخواست تجدیدنظر'
  | 'دادخواست تامین خواسته'
  | 'دادخواست دستور موقت'
  | 'شکواییه کیفری'
  | 'لایحه دفاعیه'
  | 'اظهارنامه رسمی';

export interface PetitionDraftResult {
  kind: 'petition';
  documentType: string;
  courtTitle: string;
  plaintiffRole: string;
  defendantRole: string;
  subjectTitle: string;
  claimValuation: string;
  evidenceList: string[];
  legalCitations: string[];
  bodyText: string;
  proceduralWarnings: string[];
}

export interface ContractClauseResult {
  kind: 'clause';
  contractContext: string;
  clauseTitleFa: string;
  clauseTitleEn: string;
  clauseTextFa: string;
  clauseTextEn: string;
  riskNotes: string[];
}

export interface ContractRiskItem {
  clauseRef: string;
  title: string;
  severity: 'high' | 'medium' | 'low';
  issueFa: string;
  legalConflictFa: string;
  suggestedRewriteFa: string;
}

export interface ContractReviewResult {
  overallRiskLevel: 'low' | 'medium' | 'high';
  summaryFa: string;
  risks: ContractRiskItem[];
  missingClauses: string[];
  negotiationTips: string[];
}

export interface AppealGroundItem {
  groundTitle: string;
  legalArticle: string;
  argumentFa: string;
}

export interface VerdictAnalysisResult {
  summaryFa: string;
  courtReasoningFa: string;
  appealGrounds: AppealGroundItem[];
  defensePoints: string[];
  weaknessesToAddress: string[];
  proceduralChecklist: string[];
}

export interface TranslatedLegalTermItem {
  sourceTerm: string;
  targetTerm: string;
  noteFa: string;
}

export interface LegalTranslationResult {
  direction: 'fa-to-en' | 'en-to-fa';
  translatedText: string;
  keyTerms: TranslatedLegalTermItem[];
  draftingNotes: string[];
}

export interface ScenarioSearchResult {
  legalCharacterizationFa: string;
  recommendedClaimTitles: string[];
  competentCourtFa: string;
  branch: LegalBranch;
  keyArticles: string[];
  actionSteps: string[];
  relatedTermKeywords: string[];
  urgentWarnings: string[];
}

export interface SavedTermRecord {
  termId: string;
  userId: string;
  titleFa: string;
  titleEn: string;
  branch: LegalBranch;
  definitionFa: string;
  legalBasis: string;
  note: string;
  mastery: 'learning' | 'mastered';
  source: 'glossary' | 'ai';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavedAiAnalysisRecord {
  analysisId: string;
  userId: string;
  mode: 'term' | 'compare';
  query: string;
  titleEn: string;
  branchLabel: string;
  summary: string;
  examples: string[];
  comparisonPoints: string[];
  legalBasis: string;
  createdAt?: unknown;
}

export interface SavedPetitionRecord {
  petitionId: string;
  userId: string;
  kind: 'petition' | 'clause';
  documentType: string;
  courtOrContext: string;
  subjectTitle: string;
  evidenceList: string[];
  bodyText: string;
  secondaryText: string;
  proceduralWarnings: string[];
  createdAt?: unknown;
}

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  preferredBranch: BranchFilter;
  plan: AccountPlan;
  creditsRemaining: number;
  creditsUsed: number;
  subscriptionStatus: SubscriptionStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionRequestRecord {
  requestId: string;
  userId: string;
  userDisplayName: string;
  targetPlan: 'pro' | 'credit_pack' | 'team';
  creditsRequested: number;
  packageCode?: string;
  packageTitle?: string;
  amountToman?: number;
  paymentRef?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiUsageLogRecord {
  logId: string;
  userId: string;
  userDisplayName: string;
  feature: 'analyze' | 'compare' | 'petition' | 'clause';
  querySummary: string;
  creditsDeducted: number;
  createdAt?: unknown;
}

export interface SubscriptionPackage {
  code: string;
  titleFa: string;
  audienceFa: string;
  targetPlan: 'pro' | 'credit_pack' | 'team';
  credits: number;
  priceToman: number;
  durationLabel: string;
  features: string[];
}

export const SUBSCRIPTION_PACKAGES: SubscriptionPackage[] = [
  {
    code: 'pack-50',
    titleFa: 'بسته ۵۰ اعتبار مصرفی',
    audienceFa: 'مناسب مصرف موردی و پژوهش‌های کوتاه',
    targetPlan: 'credit_pack',
    credits: 50,
    priceToman: 99000,
    durationLabel: 'بدون محدودیت زمانی',
    features: [
      '۵۰ اعتبار برای تحلیل، مقایسه و تنظیم دادخواست',
      'عدم انقضای اعتبارهای خریداری‌شده',
      'قابل استفاده روی موبایل و دسکتاپ',
    ],
  },
  {
    code: 'pro-monthly',
    titleFa: 'اشتراک حرفه‌ای ماهانه (Pro)',
    audienceFa: 'مناسب وکلا، کارآموزان و داوطلبان آزمون',
    targetPlan: 'pro',
    credits: 200,
    priceToman: 249000,
    durationLabel: '۳۰ روزه',
    features: [
      '۲۰۰ اعتبار دستیار هوشمند و دادخواست‌نویس',
      'تنظیم نامحدود پیش‌نویس بندهای قراردادی دوزبانه',
      'بایگانی کامل اوراق قضایی و جزوه شخصی',
    ],
  },
  {
    code: 'pro-quarterly',
    titleFa: 'اشتراک فصلی آزمون‌یار (۹۰ روزه)',
    audienceFa: 'مناسب داوطلبان آزمون وکالت، قضاوت و ارشد',
    targetPlan: 'pro',
    credits: 700,
    priceToman: 590000,
    durationLabel: '۹۰ روزه',
    features: [
      '۷۰۰ اعتبار هوش مصنوعی (۳۵٪ به‌صرفه‌تر)',
      'دسترسی کامل به فلش‌کارت، آزمون‌ساز و آرای وحدت رویه',
      'خروجی PDF/Word جزوه شخصی',
    ],
  },
  {
    code: 'team-office',
    titleFa: 'بسته سازمانی و دفاتر حقوقی (B2B)',
    audienceFa: 'مناسب موسسات حقوقی و شرکت‌های تجاری',
    targetPlan: 'team',
    credits: 2000,
    priceToman: 1490000,
    durationLabel: '۶ ماهه',
    features: [
      '۲۰۰۰ اعتبار برای تنظیم دادخواست و قراردادهای تجاری',
      'اولویت تایید و پشتیبانی اختصاصی حساب',
      'مناسب حجم بالای لوایح و قراردادهای شرکتی',
    ],
  },
];

export const BRANCH_META: Record<LegalBranch, { labelFa: string; labelEn: string }> = {
  civil: { labelFa: 'حقوق مدنی', labelEn: 'Civil Law' },
  criminal: { labelFa: 'حقوق جزا', labelEn: 'Criminal Law' },
  commercial: { labelFa: 'حقوق تجارت', labelEn: 'Commercial Law' },
  procedure: { labelFa: 'آیین دادرسی', labelEn: 'Procedural Law' },
  public: { labelFa: 'عمومی و بین‌الملل', labelEn: 'Public & Intl' },
};
