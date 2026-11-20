import { LegalBranch, LegalTerm } from '../types/legal';

const DB_NAME = 'legal-terminology-cache-v1';
const DB_VERSION = 1;
const STORE_NAME = 'terms';

function openGlossaryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadCachedCloudTerms(): Promise<LegalTerm[]> {
  try {
    const db = await openGlossaryDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as LegalTerm[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveCachedCloudTerms(terms: LegalTerm[]): Promise<void> {
  try {
    const db = await openGlossaryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      for (const term of terms) {
        store.put(term);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Cache failure is non-fatal
  }
}

const VALID_BRANCHES: LegalBranch[] = ['civil', 'criminal', 'commercial', 'procedure', 'public'];

export function normalizeLegalBranch(input?: string): LegalBranch {
  const val = (input ?? '').trim().toLowerCase();
  if (VALID_BRANCHES.includes(val as LegalBranch)) {
    return val as LegalBranch;
  }
  if (val.includes('جزا') || val.includes('کیفر') || val.includes('crim')) return 'criminal';
  if (val.includes('تجار') || val.includes('شرکت') || val.includes('comm')) return 'commercial';
  if (val.includes('دادرسی') || val.includes('آیین') || val.includes('ثبت') || val.includes('proc')) return 'procedure';
  if (val.includes('عمومی') || val.includes('اداری') || val.includes('بین') || val.includes('کار') || val.includes('pub')) return 'public';
  return 'civil';
}

function splitCsvRow(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseImportedTermsText(rawText: string): LegalTerm[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as unknown;
    const arr = Array.isArray(parsed)
      ? parsed
      : Array.isArray((parsed as { terms?: unknown[] })?.terms)
      ? (parsed as { terms: unknown[] }).terms
      : [];

    return arr
      .map((item, idx): LegalTerm | null => {
        const rec = item as Record<string, unknown>;
        const titleFa = String(rec.titleFa ?? rec.title ?? rec.term ?? '').trim();
        const definitionFa = String(rec.definitionFa ?? rec.definition ?? '').trim();
        if (!titleFa || !definitionFa) return null;
        const rawId = String(rec.id ?? rec.termId ?? `imp-${Date.now()}-${idx}`).trim();
        const safeId = /^[a-zA-Z0-9_-]+$/.test(rawId)
          ? rawId.slice(0, 96)
          : `imp-${Date.now()}-${idx}`;
        return {
          id: safeId,
          titleFa: titleFa.slice(0, 150),
          titleEn: String(rec.titleEn ?? rec.english ?? '').trim().slice(0, 150),
          branch: normalizeLegalBranch(String(rec.branch ?? 'civil')),
          subBranch: String(rec.subBranch ?? '').trim().slice(0, 100) || undefined,
          definitionFa: definitionFa.slice(0, 2000),
          legalBasis: String(rec.legalBasis ?? rec.basis ?? 'مقررات موضوعه حقوق ایران').trim().slice(0, 300),
          exampleFa: String(rec.exampleFa ?? rec.example ?? '').trim().slice(0, 1500),
          precedentFa: String(rec.precedentFa ?? '').trim().slice(0, 800) || undefined,
          examTipFa: String(rec.examTipFa ?? '').trim().slice(0, 600) || undefined,
          relatedIds: Array.isArray(rec.relatedIds)
            ? rec.relatedIds.map((x) => String(x)).slice(0, 10)
            : [],
        };
      })
      .filter((x): x is LegalTerm => x !== null);
  }

  // CSV fallback: titleFa,titleEn,branch,subBranch,definitionFa,legalBasis,exampleFa
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCols = splitCsvRow(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstCols.includes('titlefa') ||
    firstCols.includes('title') ||
    firstCols.includes('definitionfa');

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const results: LegalTerm[] = [];

  dataLines.forEach((line, idx) => {
    const cols = splitCsvRow(line);
    if (cols.length < 2) return;
    const titleFa = cols[0] ?? '';
    const titleEn = cols[1] ?? '';
    const branch = normalizeLegalBranch(cols[2] ?? 'civil');
    const subBranch = cols[3] ?? '';
    const definitionFa = cols[4] || cols[1] || '';
    const legalBasis = cols[5] || 'مقررات موضوعه حقوق ایران';
    const exampleFa = cols[6] || '';
    if (!titleFa || !definitionFa) return;

    results.push({
      id: `csv-${Date.now()}-${idx}`,
      titleFa: titleFa.slice(0, 150),
      titleEn: (cols.length >= 5 ? titleEn : '').slice(0, 150),
      branch,
      subBranch: subBranch.slice(0, 100) || undefined,
      definitionFa: definitionFa.slice(0, 2000),
      legalBasis: legalBasis.slice(0, 300),
      exampleFa: exampleFa.slice(0, 1500),
      relatedIds: [],
    });
  });

  return results;
}
