import { LegalBranch } from '../types/legal';

export type CaseStatus = 'active' | 'waiting' | 'closed';

export interface CaseTaskItem {
  id: string;
  title: string;
  dueDateFa?: string;
  done: boolean;
  createdAt: number;
}

export interface CaseDocumentItem {
  id: string;
  kind: 'petition' | 'clause' | 'analysis' | 'note';
  title: string;
  subtitle?: string;
  bodyText: string;
  secondaryText?: string;
  createdAt: number;
}

export interface LegalCaseFolder {
  id: string;
  caseNumber: string;
  title: string;
  clientName: string;
  opposingParty: string;
  courtBranch: string;
  branch: LegalBranch;
  status: CaseStatus;
  nextHearingDateFa: string;
  summaryNote: string;
  tasks: CaseTaskItem[];
  documents: CaseDocumentItem[];
  createdAt: number;
  updatedAt: number;
}

export const CASE_STATUS_META: Record<CaseStatus, { labelFa: string }> = {
  active: { labelFa: 'جاری (در دست اقدام)' },
  waiting: { labelFa: 'در انتظار موعد / رأی' },
  closed: { labelFa: 'مختومه' },
};

function caseStorageKey(scopeId: string): string {
  return `law_glossary_cases_v1_${scopeId || 'guest'}`;
}

export function loadCaseFolders(scopeId: string): LegalCaseFolder[] {
  try {
    const raw = window.localStorage.getItem(caseStorageKey(scopeId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as LegalCaseFolder[]).sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function saveCaseFolders(scopeId: string, folders: LegalCaseFolder[]): void {
  try {
    window.localStorage.setItem(caseStorageKey(scopeId), JSON.stringify(folders));
  } catch {
    // Ignore storage quota errors
  }
}

export function createCaseFolder(
  scopeId: string,
  input: {
    caseNumber: string;
    title: string;
    clientName: string;
    opposingParty: string;
    courtBranch: string;
    branch: LegalBranch;
    nextHearingDateFa: string;
    summaryNote: string;
  }
): LegalCaseFolder[] {
  const now = Date.now();
  const folder: LegalCaseFolder = {
    id: `case-${now}-${Math.random().toString(36).slice(2, 6)}`,
    caseNumber: input.caseNumber.trim() || `۱۴۰۴/${Math.floor(100 + Math.random() * 899)}`,
    title: input.title.trim(),
    clientName: input.clientName.trim() || 'مشخص‌نشده',
    opposingParty: input.opposingParty.trim() || 'مشخص‌نشده',
    courtBranch: input.courtBranch.trim() || 'دادگاه عمومی حقوقی',
    branch: input.branch,
    status: 'active',
    nextHearingDateFa: input.nextHearingDateFa.trim(),
    summaryNote: input.summaryNote.trim(),
    tasks: [],
    documents: [],
    createdAt: now,
    updatedAt: now,
  };
  const next = [folder, ...loadCaseFolders(scopeId)];
  saveCaseFolders(scopeId, next);
  return next;
}

export function createSampleCaseFolder(scopeId: string): LegalCaseFolder[] {
  const now = Date.now();
  const sample: LegalCaseFolder = {
    id: `case-sample-${now}`,
    caseNumber: '۱۴۰۴/۱۱۲/ح',
    title: 'الزام به تنظیم سند رسمی انتقال آپارتمان و مطالبه خسارت تأخیر',
    clientName: 'آقای رضا کریمی (خواهان)',
    opposingParty: 'شرکت ساختمانی افق گستر (خوانده)',
    courtBranch: 'شعبه ۱۲ دادگاه عمومی حقوقی تهران',
    branch: 'civil',
    status: 'active',
    nextHearingDateFa: '۱۴۰۴/۰۳/۱۸',
    summaryNote:
      'مبایعه‌نامه عادی مورخ ۱۴۰۱/۰۵/۱۰ با پرداخت ۸۵٪ ثمن تنظیم شده است. گواهی عدم حضور دفترخانه ۲۴۱ تهران اخذ گردیده و استعلام ثبتی برای احراز وضعیت بازداشتی یا رهن پلاک ثبتی در جریان است.',
    tasks: [
      {
        id: `task-${now}-1`,
        title: 'اخذ گواهی عدم حضور از دفترخانه اسناد رسمی',
        dueDateFa: '۱۴۰۴/۰۲/۱۰',
        done: true,
        createdAt: now - 86400000 * 5,
      },
      {
        id: `task-${now}-2`,
        title: 'تقدیم لایحه تکمیلی به انضمام استناد به رأی وحدت رویه ۷۴۸',
        dueDateFa: '۱۴۰۴/۰۳/۱۲',
        done: false,
        createdAt: now - 86400000 * 2,
      },
      {
        id: `task-${now}-3`,
        title: 'حضور در جلسه اول دادرسی و ارائه اصل فیش‌های واریزی',
        dueDateFa: '۱۴۰۴/۰۳/۱۸',
        done: false,
        createdAt: now,
      },
    ],
    documents: [
      {
        id: `doc-${now}-1`,
        kind: 'note',
        title: 'خلاصه جلسه مشاوره اولیه و ارزیابی ادله',
        subtitle: 'یادداشت پرونده',
        bodyText:
          'اصل مبایعه‌نامه دارای کد رهگیری بررسی شد. وجه التزام روزانه ۲ میلیون ریال در بند ۶ قرارداد پیش‌بینی شده است. پیشنهاد می‌شود همزمان با خواسته الزام به تنظیم سند رسمی، مطالبه خسارت قراردادی تأخیر در انتقال سند و فک رهن نیز در ستون خواسته درج شود.',
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  const next = [sample, ...loadCaseFolders(scopeId)];
  saveCaseFolders(scopeId, next);
  return next;
}

export function attachDocumentToCase(
  scopeId: string,
  caseId: string,
  doc: Omit<CaseDocumentItem, 'id' | 'createdAt'>
): LegalCaseFolder[] {
  const now = Date.now();
  const folders = loadCaseFolders(scopeId);
  const next = folders.map((f) => {
    if (f.id !== caseId) return f;
    const newDoc: CaseDocumentItem = {
      ...doc,
      id: `doc-${now}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: now,
    };
    return {
      ...f,
      documents: [newDoc, ...f.documents],
      updatedAt: now,
    };
  });
  saveCaseFolders(scopeId, next);
  return next;
}

export function exportCasesBackupJson(folders: LegalCaseFolder[]): void {
  const payload = {
    app: 'legal-terminology-cases',
    version: 1,
    exportedAt: new Date().toISOString(),
    folders,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `legal-cases-backup-${Date.now()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseCasesBackupJson(rawText: string): LegalCaseFolder[] | null {
  try {
    const parsed = JSON.parse(rawText) as { folders?: unknown } | LegalCaseFolder[];
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.folders) ? parsed.folders : null;
    if (!list) return null;

    const valid: LegalCaseFolder[] = [];
    for (const item of list) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as LegalCaseFolder).id === 'string' &&
        typeof (item as LegalCaseFolder).title === 'string'
      ) {
        const f = item as LegalCaseFolder;
        valid.push({
          ...f,
          tasks: Array.isArray(f.tasks) ? f.tasks : [],
          documents: Array.isArray(f.documents) ? f.documents : [],
        });
      }
    }
    return valid;
  } catch {
    return null;
  }
}
