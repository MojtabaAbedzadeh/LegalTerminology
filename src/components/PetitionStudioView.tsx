import React, { useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  Check,
  Copy,
  Download,
  FileSignature,
  FileText,
  FolderPlus,
  Gavel,
  Loader2,
  Printer,
  Scale,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { apiUrl, buildApiHeaders } from '../lib/dotnetClient';
import {
  attachDocumentToCase,
  createCaseFolder,
  LegalCaseFolder,
  loadCaseFolders,
} from '../lib/caseWorkspace';
import {
  copyTextToClipboard,
  downloadPetitionWordDoc,
  printPetitionPdf,
} from '../lib/exportUtils';
import {
  ContractClauseResult,
  PetitionDocumentType,
  PetitionDraftResult,
} from '../types/legal';

interface PetitionStudioViewProps {
  onGoToAccount: () => void;
  onToast: (msg: string) => void;
}

const DOC_TYPES: PetitionDocumentType[] = [
  'دادخواست حقوقی بدوی',
  'دادخواست تجدیدنظر',
  'دادخواست تامین خواسته',
  'دادخواست دستور موقت',
  'شکواییه کیفری',
  'لایحه دفاعیه',
  'اظهارنامه رسمی',
];

const COURT_TYPES = [
  'دادگاه عمومی حقوقی',
  'دادگاه خانواده',
  'دادسرا و دادگاه کیفری',
  'دیوان عدالت اداری',
  'شورای حل اختلاف',
  'هیئت تشخیص اداره کار',
];

const PETITION_PRESETS = [
  {
    label: 'مطالبه وجه چک + تامین خواسته',
    documentType: 'دادخواست حقوقی بدوی' as PetitionDocumentType,
    courtType: 'دادگاه عمومی حقوقی',
    partyRole: 'خواهان',
    subjectTitle: 'مطالبه وجه یک فقره چک صیادی بلامحل به انضمام خسارت تاخیر تادیه و تامین خواسته',
    claimAmount: '۵۰۰ میلیون تومان',
    facts:
      'خوانده بابت ثمن معامله خرید کالا یک فقره چک صیادی به مبلغ ۵۰۰ میلیون تومان صادر کرده که در تاریخ سررسید به بانک ارائه شد اما به علت کسری موجودی منتهی به صدور گواهی عدم پرداخت گردید. علی‌رغم ارسال اظهارنامه رسمی تاکنون وجه چک پرداخت نشده است.',
    evidenceNotes: 'تصویر مصدق چک صیادی، گواهی عدم پرداخت بانک با کد رهگیری، اظهارنامه رسمی',
  },
  {
    label: 'الزام به تنظیم سند رسمی ملک',
    documentType: 'دادخواست حقوقی بدوی' as PetitionDocumentType,
    courtType: 'دادگاه عمومی حقوقی',
    partyRole: 'خواهان',
    subjectTitle: 'الزام به تنظیم سند رسمی انتقال یک دستگاه آپارتمان و فک رهن',
    claimAmount: 'تقویم‌شده به نصاب دادگاه عمومی',
    facts:
      'اینجانب به موجب مبایعه‌نامه عادی مورخ ۱۴۰۳/۰۴/۱۰ یک واحد آپارتمان را از خوانده خریداری کرده و بخش عمده ثمن را پرداخت نموده‌ام. مقرر بود همزمان با حضور در دفترخانه اسناد رسمی و تنظیم سند، باقی‌مانده ثمن تادیه شود اما خوانده در موعد مقرر در دفترخانه حاضر نشده و گواهی عدم حضور صادر گردیده است.',
    evidenceNotes: 'اصل مبایعه‌نامه عادی، فیش‌های واریزی بانکی، گواهی عدم حضور دفترخانه',
  },
  {
    label: 'شکواییه کلاهبرداری و انتقال مال غیر',
    documentType: 'شکواییه کیفری' as PetitionDocumentType,
    courtType: 'دادسرا و دادگاه کیفری',
    partyRole: 'شاکی',
    subjectTitle: 'تعقیب کیفری به اتهام انتقال مال غیر و کلاهبرداری',
    claimAmount: '۸۰۰ میلیون تومان',
    facts:
      'مشتکی‌عنه بدون داشتن مالکیت یا وکالت قانونی از مالک اصلی، یک قطعه زمین متعلق به شخص ثالث را با ارائه اسناد جعلی و مانور متقلبانه به اینجانب فروخته و مبلغ ۸۰۰ میلیون تومان دریافت کرده است.',
    evidenceNotes: 'قرارداد عادی فروش، رسیدهای واریز وجه، استعلام ثبتی و شهادت شهود',
  },
];

const CLAUSE_TOPICS = [
  'قوه قاهره (فورس ماژور)',
  'وجه التزام قراردادی',
  'حق حبس و تعلیق اجرا',
  'شرط فاسخ',
  'داوری تجاری',
  'محرمانگی و عدم افشا (NDA)',
  'مالکیت فکری',
  'تعدیل و تغییر اوضاع',
];

export const PetitionStudioView: React.FC<PetitionStudioViewProps> = ({
  onGoToAccount,
  onToast,
}) => {
  const {
    backendMode,
    user,
    profile,
    signInWithGoogle,
    consumeAiCredit,
    savePetitionDraft,
  } = useFirebase();

  const [studioMode, setStudioMode] = useState<'petition' | 'clause'>('petition');

  // Petition Form State
  const [documentType, setDocumentType] = useState<PetitionDocumentType>('دادخواست حقوقی بدوی');
  const [courtType, setCourtType] = useState<string>('دادگاه عمومی حقوقی');
  const [partyRole, setPartyRole] = useState<string>('خواهان / شاکی');
  const [subjectTitle, setSubjectTitle] = useState('');
  const [claimAmount, setClaimAmount] = useState('');
  const [facts, setFacts] = useState('');
  const [evidenceNotes, setEvidenceNotes] = useState('');

  // Clause Form State
  const [contractContext, setContractContext] = useState('قرارداد تجاری و ارائه خدمات');
  const [selectedConcepts, setSelectedConcepts] = useState<string[]>(['قوه قاهره (فورس ماژور)', 'وجه التزام قراردادی']);
  const [customGoal, setCustomGoal] = useState('');

  // Shared Output State
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outOfCredits, setOutOfCredits] = useState(false);
  const [petitionResult, setPetitionResult] = useState<PetitionDraftResult | null>(null);
  const [clauseResult, setClauseResult] = useState<ContractClauseResult | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [caseFolders, setCaseFolders] = useState<LegalCaseFolder[]>(() =>
    loadCaseFolders(user?.uid || 'guest')
  );
  const [targetCaseId, setTargetCaseId] = useState<string>('');
  const [attachedToCaseFlag, setAttachedToCaseFlag] = useState(false);

  const toggleConcept = (concept: string) => {
    setSelectedConcepts((prev) =>
      prev.includes(concept)
        ? prev.filter((c) => c !== concept)
        : prev.length >= 4
          ? [...prev.slice(1), concept]
          : [...prev, concept]
    );
  };

  const handleApplyPreset = (preset: (typeof PETITION_PRESETS)[number]) => {
    setStudioMode('petition');
    setDocumentType(preset.documentType);
    setCourtType(preset.courtType);
    setPartyRole(preset.partyRole);
    setSubjectTitle(preset.subjectTitle);
    setClaimAmount(preset.claimAmount);
    setFacts(preset.facts);
    setEvidenceNotes(preset.evidenceNotes);
    setError(null);
  };

  const handleSubmitPetition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectTitle.trim() || facts.trim().length < 15) {
      setError('لطفاً عنوان خواسته و شرح ماوقع (حداقل ۱۵ کاراکتر) را وارد کنید.');
      return;
    }

    if (!user) {
      if (backendMode === 'dotnet') {
        setError('برای تنظیم دادخواست هوشمند، لطفاً ابتدا وارد حساب کاربری خود شوید.');
        onGoToAccount();
        return;
      }
      const ok = await signInWithGoogle();
      if (!ok) return;
    }

    if ((profile?.creditsRemaining ?? 0) < 2) {
      setOutOfCredits(true);
      setError('تنظیم دادخواست و لایحه کامل نیازمند ۲ اعتبار است. لطفاً بسته اعتباری یا اشتراک پرو تهیه کنید.');
      return;
    }

    setLoading(true);
    setError(null);
    setOutOfCredits(false);
    setSavedFlag(false);
    setCopiedFlag(false);
    setAttachedToCaseFlag(false);
    setCaseFolders(loadCaseFolders(user?.uid || 'guest'));
    setClauseResult(null);

    try {
      const res = await fetch(apiUrl('/api/ai/petition'), {
        method: 'POST',
        headers: buildApiHeaders({}, await user?.getIdToken()),
        body: JSON.stringify({
          documentType,
          courtType,
          subjectTitle: subjectTitle.trim(),
          partyRole,
          claimAmount: claimAmount.trim(),
          facts: facts.trim(),
          evidenceNotes: evidenceNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'خطا در تنظیم پیش‌نویس دادخواست.');
        return;
      }

      const creditCheck = await consumeAiCredit(
        'petition',
        `${documentType}: ${subjectTitle.trim()}`.slice(0, 200),
        2
      );
      if (!creditCheck.ok) {
        setOutOfCredits(true);
        setError(creditCheck.error || 'اعتبار کافی نیست.');
        return;
      }

      setPetitionResult(data as PetitionDraftResult);
    } catch {
      setError('ارتباط با سرور برقرار نشد. لطفاً اینترنت خود را بررسی کنید.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitClause = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedConcepts.length === 0 && !customGoal.trim()) {
      setError('لطفاً حداقل یک مفهوم قراردادی انتخاب کرده یا هدف بند را بنویسید.');
      return;
    }

    if (!user) {
      if (backendMode === 'dotnet') {
        setError('برای تولید بند قراردادی هوشمند، لطفاً ابتدا وارد حساب کاربری خود شوید.');
        onGoToAccount();
        return;
      }
      const ok = await signInWithGoogle();
      if (!ok) return;
    }

    if ((profile?.creditsRemaining ?? 0) < 1) {
      setOutOfCredits(true);
      setError('اعتبار هوش مصنوعی شما به پایان رسیده است. لطفاً اشتراک یا بسته اعتباری تهیه کنید.');
      return;
    }

    setLoading(true);
    setError(null);
    setOutOfCredits(false);
    setSavedFlag(false);
    setCopiedFlag(false);
    setAttachedToCaseFlag(false);
    setCaseFolders(loadCaseFolders(user?.uid || 'guest'));
    setPetitionResult(null);

    try {
      const res = await fetch(apiUrl('/api/ai/clause'), {
        method: 'POST',
        headers: buildApiHeaders({}, await user?.getIdToken()),
        body: JSON.stringify({
          contractContext: contractContext.trim(),
          selectedTerms: selectedConcepts,
          customGoal: customGoal.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'خطا در تنظیم بند قراردادی.');
        return;
      }

      const creditCheck = await consumeAiCredit(
        'clause',
        `بند قراردادی: ${selectedConcepts.join('، ') || contractContext}`.slice(0, 200),
        1
      );
      if (!creditCheck.ok) {
        setOutOfCredits(true);
        setError(creditCheck.error || 'اعتبار کافی نیست.');
        return;
      }

      setClauseResult(data as ContractClauseResult);
    } catch {
      setError('ارتباط با سرور برقرار نشد.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyOutput = async () => {
    let textToCopy = '';
    if (petitionResult) {
      textToCopy = [
        `${petitionResult.documentType} — ${petitionResult.courtTitle}`,
        `خواسته: ${petitionResult.subjectTitle}`,
        `بهای خواسته: ${petitionResult.claimValuation}`,
        `دلایل و منضمات:\n- ${petitionResult.evidenceList.join('\n- ')}`,
        `\nشرح:\n${petitionResult.bodyText}`,
      ].join('\n\n');
    } else if (clauseResult) {
      textToCopy = `${clauseResult.clauseTitleFa}\n${clauseResult.clauseTextFa}\n\n${clauseResult.clauseTitleEn}\n${clauseResult.clauseTextEn}`;
    }
    if (!textToCopy) return;
    const ok = await copyTextToClipboard(textToCopy);
    if (ok) {
      setCopiedFlag(true);
      onToast('متن کامل در حافظه کپی شد.');
      window.setTimeout(() => setCopiedFlag(false), 2000);
    }
  };

  const handleDownloadDoc = () => {
    if (petitionResult) {
      downloadPetitionWordDoc({
        title: petitionResult.subjectTitle,
        documentType: petitionResult.documentType,
        courtOrContext: petitionResult.courtTitle,
        evidenceList: petitionResult.evidenceList,
        bodyText: petitionResult.bodyText,
        secondaryText: `بهای خواسته: ${petitionResult.claimValuation}`,
        proceduralWarnings: petitionResult.proceduralWarnings,
      });
      onToast('فایل Word دادخواست دانلود شد.');
    } else if (clauseResult) {
      downloadPetitionWordDoc({
        title: clauseResult.clauseTitleFa,
        documentType: 'پیش‌نویس بند قراردادی دوزبانه',
        courtOrContext: clauseResult.contractContext,
        bodyText: clauseResult.clauseTextFa,
        secondaryText: `${clauseResult.clauseTitleEn}\n${clauseResult.clauseTextEn}`,
        proceduralWarnings: clauseResult.riskNotes,
      });
      onToast('فایل Word بند قراردادی دانلود شد.');
    }
  };

  const handlePrintPdf = () => {
    if (petitionResult) {
      const ok = printPetitionPdf({
        title: petitionResult.subjectTitle,
        documentType: petitionResult.documentType,
        courtOrContext: petitionResult.courtTitle,
        evidenceList: petitionResult.evidenceList,
        bodyText: petitionResult.bodyText,
        secondaryText: `بهای خواسته: ${petitionResult.claimValuation}`,
        proceduralWarnings: petitionResult.proceduralWarnings,
      });
      if (ok) onToast('پنجره چاپ / ذخیره PDF رسمی A4 باز شد.');
    } else if (clauseResult) {
      const ok = printPetitionPdf({
        title: clauseResult.clauseTitleFa,
        documentType: 'پیش‌نویس بند قراردادی دوزبانه',
        courtOrContext: clauseResult.contractContext,
        bodyText: clauseResult.clauseTextFa,
        secondaryText: `${clauseResult.clauseTitleEn}\n${clauseResult.clauseTextEn}`,
        proceduralWarnings: clauseResult.riskNotes,
      });
      if (ok) onToast('پنجره چاپ / ذخیره PDF بند قراردادی باز شد.');
    }
  };

  const handleAttachToCase = () => {
    const scopeId = user?.uid || 'guest';
    let currentFolders = loadCaseFolders(scopeId);
    let chosenId = targetCaseId || currentFolders[0]?.id;

    if (!chosenId) {
      const autoTitle = petitionResult?.subjectTitle || clauseResult?.clauseTitleFa || 'پرونده جدید';
      const autoCourt = petitionResult?.courtTitle || clauseResult?.contractContext || 'دادگاه عمومی حقوقی';
      currentFolders = createCaseFolder(scopeId, {
        caseNumber: '',
        title: autoTitle,
        clientName: partyRole || 'موکل',
        opposingParty: 'طرف مقابل',
        courtBranch: autoCourt,
        branch: 'civil',
        nextHearingDateFa: '',
        summaryNote: 'ایجادشده خودکار از کارگاه دادخواست و قرارداد',
      });
      chosenId = currentFolders[0]?.id;
    }

    if (!chosenId) return;

    if (petitionResult) {
      const next = attachDocumentToCase(scopeId, chosenId, {
        kind: 'petition',
        title: petitionResult.subjectTitle,
        subtitle: `${petitionResult.documentType} · ${petitionResult.courtTitle}`,
        bodyText: petitionResult.bodyText,
        secondaryText: petitionResult.claimValuation
          ? `بهای خواسته: ${petitionResult.claimValuation}`
          : undefined,
      });
      setCaseFolders(next);
    } else if (clauseResult) {
      const next = attachDocumentToCase(scopeId, chosenId, {
        kind: 'clause',
        title: clauseResult.clauseTitleFa,
        subtitle: `بند قراردادی · ${clauseResult.contractContext}`,
        bodyText: clauseResult.clauseTextFa,
        secondaryText: `${clauseResult.clauseTitleEn}\n${clauseResult.clauseTextEn}`,
      });
      setCaseFolders(next);
    }

    setAttachedToCaseFlag(true);
    onToast('پیش‌نویس در پوشه پرونده (تب استودیو مطالعه) پیوست شد.');
  };

  const handleSaveCloud = async () => {
    const active = petitionResult || clauseResult;
    if (!active) return;
    await savePetitionDraft(active);
    setSavedFlag(true);
    onToast('پیش‌نویس در بایگانی ابری شما ذخیره شد.');
  };

  return (
    <div className="lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start space-y-6 lg:space-y-0">
      {/* Left Column: Structured Court & Clause Input */}
      <div className="lg:col-span-5 bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
            <span>{studioMode === 'petition' ? 'هزینه تنظیم دادخواست: ۲ اعتبار' : 'هزینه تنظیم بند قراردادی: ۱ اعتبار'}</span>
            <span className="tabular-nums">
              {user
                ? `${(profile?.creditsRemaining ?? 0).toLocaleString('fa-IR')} اعتبار مانده`
                : backendMode === 'dotnet'
                ? 'نیازمند ورود به حساب'
                : 'نیازمند ورود با گوگل'}
            </span>
          </div>
          <h2 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
            کارگاه هوشمند دادخواست و قرارداد
          </h2>
          <p className="text-xs sm:text-sm text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
            تنظیم پیش‌نویس استاندارد دادخواست، شکواییه و لایحه قضایی مطابق رویه محاکم ایران و بندهای قراردادی دوزبانه.
          </p>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-2xl">
          <button
            type="button"
            onClick={() => {
              setStudioMode('petition');
              setError(null);
            }}
            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              studioMode === 'petition'
                ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4] shadow-xs'
                : 'text-[#5C6470] dark:text-[#A9B5C7]'
            }`}
          >
            <Gavel className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
            <span>تنظیم دادخواست و لایحه</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setStudioMode('clause');
              setError(null);
            }}
            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              studioMode === 'clause'
                ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4] shadow-xs'
                : 'text-[#5C6470] dark:text-[#A9B5C7]'
            }`}
          >
            <FileSignature className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
            <span>بند قراردادی دوزبانه</span>
          </button>
        </div>

        {studioMode === 'petition' ? (
          <form onSubmit={handleSubmitPetition} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="doc-type" className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                  نوع برگه قضایی
                </label>
                <select
                  id="doc-type"
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value as PetitionDocumentType)}
                  className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/60 dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                >
                  {DOC_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="court-type" className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                  مرجع رسیدگی
                </label>
                <select
                  id="court-type"
                  value={courtType}
                  onChange={(e) => setCourtType(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/60 dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                >
                  {COURT_TYPES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="party-role" className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                  سمت متقاضی
                </label>
                <select
                  id="party-role"
                  value={partyRole}
                  onChange={(e) => setPartyRole(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/60 dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                >
                  <option value="خواهان / شاکی">خواهان / شاکی</option>
                  <option value="خوانده / مشتکی‌عنه">خوانده / مشتکی‌عنه (دفاعیه)</option>
                  <option value="تجدیدنظرخواه">تجدیدنظرخواه</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="claim-amount" className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                  بهای خواسته / مبلغ (اختیاری)
                </label>
                <input
                  id="claim-amount"
                  type="text"
                  value={claimAmount}
                  onChange={(e) => setClaimAmount(e.target.value)}
                  placeholder="مثلاً: ۴۰۰ میلیون تومان یا غیرمالی"
                  className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/60 dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="subject-title" className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                موضوع خواسته یا عنوان شکایت
              </label>
              <input
                id="subject-title"
                type="text"
                value={subjectTitle}
                onChange={(e) => setSubjectTitle(e.target.value)}
                maxLength={250}
                placeholder="مثلاً: مطالبه وجه سفته واخواست‌شده و خسارت تاخیر تادیه"
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/60 dark:bg-[#0F1C30] px-3.5 text-sm text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="facts-text" className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                شرح ماوقع و جزئیات پرونده
              </label>
              <textarea
                id="facts-text"
                rows={4}
                value={facts}
                onChange={(e) => setFacts(e.target.value)}
                maxLength={3500}
                placeholder="تاریخ وقوع معامله یا حادثه، تعهدات طرفین و تخلف انجام‌شده را بنویسید..."
                className="w-full rounded-2xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/60 dark:bg-[#0F1C30] p-3 text-sm text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="evidence-notes" className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                مدارک و مستندات موجود (اختیاری)
              </label>
              <input
                id="evidence-notes"
                type="text"
                value={evidenceNotes}
                onChange={(e) => setEvidenceNotes(e.target.value)}
                maxLength={500}
                placeholder="مثلاً: مبایعه‌نامه، فیش واریزی، اظهارنامه، گواهی شهود"
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/60 dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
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
                  <span>در حال نگارش حقوقی...</span>
                </>
              ) : (
                <>
                  <Gavel className="w-4 h-4 text-[#B48A3E] dark:text-[#0B1424]" />
                  <span>تنظیم پیش‌نویس استاندارد دادخواست</span>
                </>
              )}
            </button>

            <div className="pt-3 border-t border-[#E5DDD0] dark:border-[#243550] space-y-2">
              <div className="text-xs font-medium text-[#5C6470] dark:text-[#A9B5C7]">
                نمونه‌های آماده برای شروع سریع:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PETITION_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => handleApplyPreset(p)}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] transition-colors"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmitClause} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="contract-ctx" className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                نوع یا موضوع قرارداد
              </label>
              <input
                id="contract-ctx"
                type="text"
                value={contractContext}
                onChange={(e) => setContractContext(e.target.value)}
                maxLength={150}
                placeholder="مثلاً: قرارداد توسعه نرم‌افزار، مشارکت در ساخت، فروش کالا"
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/60 dark:bg-[#0F1C30] px-3.5 text-sm text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                مفاهیم حقوقی مورد نیاز در بند (حداکثر ۴ مورد)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CLAUSE_TOPICS.map((topic) => {
                  const selected = selectedConcepts.includes(topic);
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => toggleConcept(topic)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                        selected
                          ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] border-[#13294B] dark:border-[#B48A3E]'
                          : 'bg-[#FAF7F0] dark:bg-[#0F1C30] text-[#5C6470] dark:text-[#A9B5C7] border-[#E5DDD0] dark:border-[#243550]'
                      }`}
                    >
                      {topic}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="clause-goal" className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                توضیحات و شروط اختصاصی (اختیاری)
              </label>
              <textarea
                id="clause-goal"
                rows={3}
                value={customGoal}
                onChange={(e) => setCustomGoal(e.target.value)}
                maxLength={800}
                placeholder="مثلاً: مبلغ خسارت روزانه ۵ میلیون ریال و داوری اتاق بازرگانی تهران لحاظ شود..."
                className="w-full rounded-2xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/60 dark:bg-[#0F1C30] p-3 text-sm text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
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
                  <span>در حال نگارش بند قراردادی...</span>
                </>
              ) : (
                <>
                  <FileSignature className="w-4 h-4 text-[#B48A3E] dark:text-[#0B1424]" />
                  <span>تولید بند قراردادی فارسی و انگلیسی</span>
                </>
              )}
            </button>
          </form>
        )}
      </div>

      {/* Right Column: Generated Petition or Bilingual Clause */}
      <div className="lg:col-span-7 space-y-4">
        {error && (
          <div className="bg-[#FDF4F3] dark:bg-[#2E1614] border border-[#E2B5AF] dark:border-[#6B332D] rounded-3xl p-5 space-y-3 text-sm text-[#8A2C22] dark:text-[#F4B4AE] leading-relaxed">
            <p>{error}</p>
            {outOfCredits && (
              <button
                type="button"
                onClick={onGoToAccount}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium"
              >
                مشاهده بسته‌های اعتباری و اشتراک پرو
              </button>
            )}
          </div>
        )}

        {loading && (
          <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-6 space-y-4 animate-pulse">
            <div className="h-4 bg-[#E5DDD0] dark:bg-[#243550] rounded w-1/3" />
            <div className="h-7 bg-[#E5DDD0] dark:bg-[#243550] rounded w-3/4" />
            <div className="h-40 bg-[#FAF7F0] dark:bg-[#0F1C30] rounded-2xl border border-[#E5DDD0] dark:border-[#243550]" />
          </div>
        )}

        {!loading && !error && !petitionResult && !clauseResult && (
          <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] mx-auto flex items-center justify-center text-[#B48A3E] dark:text-[#D4A95A]">
              <FileText className="w-6 h-6" />
            </div>
            <h3 className="font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
              پیش‌نویس رسمی آماده ثبت و خروجی Word
            </h3>
            <p className="text-sm text-[#5C6470] dark:text-[#A9B5C7] max-w-md mx-auto leading-relaxed">
              شرح پرونده را بنویسید یا از نمونه‌های آماده استفاده کنید تا ستون خواسته، دلایل و منضمات، متن استدلالی دادخواست و هشدارهای شکلی برای شما آماده شود.
            </p>
          </div>
        )}

        {!loading && petitionResult && (
          <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5DDD0] dark:border-[#243550] pb-4">
              <div className="space-y-1">
                <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                  {petitionResult.documentType} · {petitionResult.courtTitle}
                </div>
                <h3 className="font-display-legal text-xl sm:text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
                  {petitionResult.subjectTitle}
                </h3>
                <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                  {petitionResult.plaintiffRole} علیه {petitionResult.defendantRole} · بهای خواسته: {petitionResult.claimValuation}
                </div>
              </div>
            </div>

            {petitionResult.evidenceList.length > 0 && (
              <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 space-y-2">
                <div className="text-xs font-semibold text-[#5C6470] dark:text-[#A9B5C7]">
                  دلایل و منضمات پیشنهادی فرم دادخواست
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs sm:text-sm text-[#13294B] dark:text-[#F5EFE4] list-disc pr-4">
                  {petitionResult.evidenceList.map((ev, i) => (
                    <li key={i}>{ev}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#5C6470] dark:text-[#A9B5C7]">
                متن رسمی دادخواست / لایحه
              </div>
              <div className="bg-[#FAF7F0]/70 dark:bg-[#0B1424] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 sm:p-5 text-[15px] leading-8 text-[#13294B] dark:text-[#F5EFE4] whitespace-pre-line">
                {petitionResult.bodyText}
              </div>
            </div>

            {petitionResult.legalCitations.length > 0 && (
              <div className="flex items-start gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                <Scale className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4] ml-1">مستندات قانونی:</span>
                  <span>{petitionResult.legalCitations.join(' · ')}</span>
                </div>
              </div>
            )}

            {petitionResult.proceduralWarnings.length > 0 && (
              <div className="bg-[#FBF7EE] dark:bg-[#192438] border border-[#D8C39A] dark:border-[#3D4F6F] rounded-2xl p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#13294B] dark:text-[#D4A95A]">
                  <AlertTriangle className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
                  <span>نکات شکلی و هشدارهای پیش از ثبت</span>
                </div>
                <ul className="space-y-1.5 text-xs leading-6 text-[#13294B] dark:text-[#E1E7F0] list-disc pr-4">
                  {petitionResult.proceduralWarnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="pt-3 border-t border-[#E5DDD0] dark:border-[#243550] flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyOutput}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1.5 hover:border-[#B48A3E] whitespace-nowrap"
              >
                {copiedFlag ? <Check className="w-4 h-4 text-[#B48A3E]" /> : <Copy className="w-4 h-4 text-[#B48A3E]" />}
                <span>{copiedFlag ? 'کپی شد' : 'کپی متن'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadDoc}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1.5 hover:border-[#B48A3E] whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-[#B48A3E]" />
                <span>دانلود Word</span>
              </button>

              <button
                type="button"
                onClick={handlePrintPdf}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1.5 hover:border-[#B48A3E] whitespace-nowrap"
              >
                <Printer className="w-4 h-4 text-[#B48A3E]" />
                <span>چاپ / PDF رسمی</span>
              </button>

              {caseFolders.length > 0 && (
                <select
                  value={targetCaseId || caseFolders[0]?.id || ''}
                  onChange={(e) => {
                    setTargetCaseId(e.target.value);
                    setAttachedToCaseFlag(false);
                  }}
                  aria-label="انتخاب پوشه پرونده"
                  className="min-h-[44px] max-w-[180px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-2.5 text-xs text-[#13294B] dark:text-[#F5EFE4]"
                >
                  {caseFolders.map((cf) => (
                    <option key={cf.id} value={cf.id}>
                      پوشه: {cf.title.slice(0, 28)}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                disabled={attachedToCaseFlag}
                onClick={handleAttachToCase}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#B48A3E]/60 bg-[#FBF5E8] dark:bg-[#231D11] text-xs font-medium text-[#6E5119] dark:text-[#E8C884] flex items-center gap-1.5 disabled:opacity-65 whitespace-nowrap"
              >
                {attachedToCaseFlag ? <Check className="w-4 h-4" /> : <FolderPlus className="w-4 h-4" />}
                <span>{attachedToCaseFlag ? 'به پرونده پیوست شد' : 'پیوست به پوشه پرونده'}</span>
              </button>

              <button
                type="button"
                disabled={savedFlag}
                onClick={handleSaveCloud}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center gap-1.5 disabled:opacity-65 whitespace-nowrap"
              >
                {savedFlag ? <Check className="w-4 h-4" /> : <BookmarkCheck className="w-4 h-4" />}
                <span>{savedFlag ? 'ذخیره در بایگانی شد' : 'ذخیره در حساب ابری'}</span>
              </button>
            </div>
          </div>
        )}

        {!loading && clauseResult && (
          <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-7 space-y-5">
            <div className="space-y-1 border-b border-[#E5DDD0] dark:border-[#243550] pb-4">
              <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                {clauseResult.contractContext} · <span dir="ltr" className="font-latin-legal italic">{clauseResult.clauseTitleEn}</span>
              </div>
              <h3 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
                {clauseResult.clauseTitleFa}
              </h3>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#5C6470] dark:text-[#A9B5C7]">متن فارسی بند قراردادی</div>
              <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 text-[15px] leading-7 text-[#13294B] dark:text-[#F5EFE4] whitespace-pre-line">
                {clauseResult.clauseTextFa}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#5C6470] dark:text-[#A9B5C7]">معادل انگلیسی (English Clause)</div>
              <div dir="ltr" className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 text-sm leading-7 text-[#13294B] dark:text-[#F5EFE4] font-latin-legal whitespace-pre-line text-left">
                {clauseResult.clauseTextEn}
              </div>
            </div>

            {clauseResult.riskNotes.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[#5C6470] dark:text-[#A9B5C7]">نکات ریسک و توصیه‌های قراردادی</div>
                <ul className="space-y-1.5 text-xs sm:text-sm leading-6 text-[#13294B] dark:text-[#F5EFE4] list-disc pr-4">
                  {clauseResult.riskNotes.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="pt-3 border-t border-[#E5DDD0] dark:border-[#243550] flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyOutput}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1.5 whitespace-nowrap"
              >
                {copiedFlag ? <Check className="w-4 h-4 text-[#B48A3E]" /> : <Copy className="w-4 h-4 text-[#B48A3E]" />}
                <span>{copiedFlag ? 'کپی شد' : 'کپی دوزبانه'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadDoc}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-[#B48A3E]" />
                <span>دانلود Word</span>
              </button>

              <button
                type="button"
                onClick={handlePrintPdf}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="w-4 h-4 text-[#B48A3E]" />
                <span>چاپ / PDF رسمی</span>
              </button>

              <button
                type="button"
                disabled={attachedToCaseFlag}
                onClick={handleAttachToCase}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#B48A3E]/60 bg-[#FBF5E8] dark:bg-[#231D11] text-xs font-medium text-[#6E5119] dark:text-[#E8C884] flex items-center gap-1.5 disabled:opacity-65 whitespace-nowrap"
              >
                {attachedToCaseFlag ? <Check className="w-4 h-4" /> : <FolderPlus className="w-4 h-4" />}
                <span>{attachedToCaseFlag ? 'به پرونده پیوست شد' : 'پیوست به پوشه پرونده'}</span>
              </button>

              <button
                type="button"
                disabled={savedFlag}
                onClick={handleSaveCloud}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center gap-1.5 disabled:opacity-65 whitespace-nowrap"
              >
                {savedFlag ? <Check className="w-4 h-4" /> : <BookmarkCheck className="w-4 h-4" />}
                <span>{savedFlag ? 'ذخیره در بایگانی شد' : 'ذخیره در حساب ابری'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
