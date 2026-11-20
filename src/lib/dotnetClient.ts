import {
  AccountPlan,
  AiAnalysisResult,
  AiUsageLogRecord,
  BranchFilter,
  ContractClauseResult,
  LegalBranch,
  LegalTerm,
  PetitionDraftResult,
  SavedAiAnalysisRecord,
  SavedPetitionRecord,
  SavedTermRecord,
  SubscriptionPackage,
  SubscriptionRequestRecord,
  SubscriptionStatus,
  UserProfileRecord,
} from '../types/legal';

export type BackendMode = 'firebase' | 'dotnet';

export const BACKEND_MODE: BackendMode =
  import.meta.env.VITE_BACKEND_MODE === 'dotnet' ? 'dotnet' : 'firebase';

export const IS_DOTNET_MODE = BACKEND_MODE === 'dotnet';

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '';
export const API_BASE_URL = RAW_API_BASE.replace(/\/+$/, '');

const TOKEN_STORAGE_KEY = 'legal_workbench_dotnet_jwt';

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

export function getStoredDotnetToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredDotnetToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function buildApiHeaders(
  extra: Record<string, string> = {},
  overrideToken?: string | null
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra,
  };
  const token = overrideToken ?? getStoredDotnetToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export interface DotnetUserDto {
  uid: string;
  id: string;
  displayName: string;
  fullName: string;
  email: string;
  role: string;
  isAdmin: boolean;
  preferredBranch: BranchFilter;
  referralCode: string;
  plan: AccountPlan;
  creditsRemaining: number;
  creditsUsed: number;
  subscriptionStatus: SubscriptionStatus;
}

export interface DotnetAuthResponse {
  token: string;
  user: DotnetUserDto;
}

export interface DotnetLibraryResponse {
  savedTerms: SavedTermRecord[];
  savedAnalyses: SavedAiAnalysisRecord[];
  savedPetitions: SavedPetitionRecord[];
  myUpgradeRequests: SubscriptionRequestRecord[];
}

export function mapDotnetUserToProfile(dto: DotnetUserDto): UserProfileRecord {
  return {
    uid: dto.uid,
    displayName: dto.displayName || dto.fullName || 'کاربر حقوقی',
    preferredBranch: dto.preferredBranch || 'all',
    plan: dto.plan === 'pro' ? 'pro' : 'free',
    creditsRemaining: Number(dto.creditsRemaining ?? 0),
    creditsUsed: Number(dto.creditsUsed ?? 0),
    subscriptionStatus: dto.subscriptionStatus === 'expired' ? 'expired' : 'active',
  };
}

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function extractError(data: unknown, fallback: string): string {
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    if (typeof obj.error === 'string' && obj.error.trim()) return obj.error;
    if (typeof obj.message === 'string' && obj.message.trim()) return obj.message;
  }
  return fallback;
}

export async function dotnetLogin(
  email: string,
  password: string
): Promise<{ ok: true; data: DotnetAuthResponse } | { ok: false; error: string }> {
  try {
    const res = await fetch(apiUrl('/api/auth/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await parseJsonSafe<DotnetAuthResponse>(res);
    if (!res.ok || !data?.token) {
      return { ok: false, error: extractError(data, 'ایمیل یا رمز عبور نادرست است.') };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: 'ارتباط با سرور ASP.NET Core برقرار نشد.' };
  }
}

export async function dotnetRegister(
  fullName: string,
  email: string,
  password: string,
  referralCode?: string
): Promise<{ ok: true; data: DotnetAuthResponse } | { ok: false; error: string }> {
  try {
    const res = await fetch(apiUrl('/api/auth/register'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName,
        email,
        password,
        referralCode: referralCode?.trim() ? referralCode.trim().toUpperCase() : undefined,
      }),
    });
    const data = await parseJsonSafe<DotnetAuthResponse>(res);
    if (!res.ok || !data?.token) {
      return { ok: false, error: extractError(data, 'ثبت‌نام انجام نشد. لطفاً اطلاعات را بررسی کنید.') };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: 'ارتباط با سرور ASP.NET Core برقرار نشد.' };
  }
}

export async function dotnetFetchMe(): Promise<DotnetUserDto | null> {
  const token = getStoredDotnetToken();
  if (!token) return null;
  try {
    const res = await fetch(apiUrl('/api/auth/me'), {
      headers: buildApiHeaders({}, token),
    });
    if (res.status === 401 || res.status === 403) {
      setStoredDotnetToken(null);
      return null;
    }
    if (!res.ok) return null;
    return await parseJsonSafe<DotnetUserDto>(res);
  } catch {
    return null;
  }
}

export async function dotnetUpdatePreferences(
  preferredBranch: BranchFilter,
  fullName?: string
): Promise<DotnetUserDto | null> {
  const res = await fetch(apiUrl('/api/auth/preferences'), {
    method: 'PUT',
    headers: buildApiHeaders(),
    body: JSON.stringify({ preferredBranch, fullName }),
  });
  if (!res.ok) return null;
  return await parseJsonSafe<DotnetUserDto>(res);
}

export async function dotnetFetchLibrary(): Promise<DotnetLibraryResponse | null> {
  const res = await fetch(apiUrl('/api/user/library'), {
    headers: buildApiHeaders(),
  });
  if (!res.ok) return null;
  return await parseJsonSafe<DotnetLibraryResponse>(res);
}

export async function dotnetConsumeCredit(
  feature: 'analyze' | 'compare' | 'petition' | 'clause',
  querySummary: string,
  cost: 1 | 2
): Promise<{ ok: boolean; error?: string; creditsRemaining?: number; creditsUsed?: number }> {
  try {
    const res = await fetch(apiUrl('/api/user/consume-credit'), {
      method: 'POST',
      headers: buildApiHeaders(),
      body: JSON.stringify({ feature, querySummary, cost }),
    });
    const data = await parseJsonSafe<{
      ok?: boolean;
      error?: string;
      creditsRemaining?: number;
      creditsUsed?: number;
    }>(res);
    if (!res.ok || !data?.ok) {
      return { ok: false, error: extractError(data, 'اعتبار کافی نیست یا نشست منقضی شده است.') };
    }
    return {
      ok: true,
      creditsRemaining: data.creditsRemaining,
      creditsUsed: data.creditsUsed,
    };
  } catch {
    return { ok: false, error: 'ارتباط با سرور برای کسر اعتبار برقرار نشد.' };
  }
}

export async function dotnetSaveTermBookmark(
  term: Pick<LegalTerm, 'id' | 'titleFa' | 'titleEn' | 'branch' | 'definitionFa' | 'legalBasis'> & {
    source?: 'glossary' | 'ai';
  },
  note: string,
  mastery: 'learning' | 'mastered'
): Promise<SavedTermRecord | null> {
  const res = await fetch(apiUrl('/api/user/saved-terms'), {
    method: 'POST',
    headers: buildApiHeaders(),
    body: JSON.stringify({
      termId: term.id,
      titleFa: term.titleFa,
      titleEn: term.titleEn,
      branch: term.branch,
      definitionFa: term.definitionFa,
      legalBasis: term.legalBasis,
      note,
      mastery,
      source: term.source ?? 'glossary',
    }),
  });
  if (!res.ok) return null;
  return await parseJsonSafe<SavedTermRecord>(res);
}

export async function dotnetUpdateTermNote(
  termId: string,
  note: string,
  mastery: 'learning' | 'mastered'
): Promise<SavedTermRecord | null> {
  const res = await fetch(apiUrl(`/api/user/saved-terms/${encodeURIComponent(termId)}`), {
    method: 'PUT',
    headers: buildApiHeaders(),
    body: JSON.stringify({ note, mastery }),
  });
  if (!res.ok) return null;
  return await parseJsonSafe<SavedTermRecord>(res);
}

export async function dotnetRemoveTermBookmark(termId: string): Promise<boolean> {
  const res = await fetch(apiUrl(`/api/user/saved-terms/${encodeURIComponent(termId)}`), {
    method: 'DELETE',
    headers: buildApiHeaders(),
  });
  return res.ok;
}

export async function dotnetSaveAiAnalysis(
  analysisId: string,
  analysis: AiAnalysisResult
): Promise<SavedAiAnalysisRecord | null> {
  const res = await fetch(apiUrl('/api/user/saved-analyses'), {
    method: 'POST',
    headers: buildApiHeaders(),
    body: JSON.stringify({
      analysisId,
      mode: analysis.mode,
      query: analysis.query,
      titleEn: analysis.titleEn,
      branchLabel: analysis.branchLabel,
      summary: analysis.summary,
      examples: analysis.examples,
      comparisonPoints: analysis.comparisonPoints,
      legalBasis: analysis.legalBasis,
    }),
  });
  if (!res.ok) return null;
  return await parseJsonSafe<SavedAiAnalysisRecord>(res);
}

export async function dotnetRemoveAiAnalysis(analysisId: string): Promise<boolean> {
  const res = await fetch(apiUrl(`/api/user/saved-analyses/${encodeURIComponent(analysisId)}`), {
    method: 'DELETE',
    headers: buildApiHeaders(),
  });
  return res.ok;
}

export async function dotnetSavePetitionDraft(
  draft: PetitionDraftResult | ContractClauseResult
): Promise<SavedPetitionRecord | null> {
  const payload =
    draft.kind === 'petition'
      ? {
          kind: 'petition',
          documentType: draft.documentType,
          courtOrContext: draft.courtTitle,
          subjectTitle: draft.subjectTitle,
          evidenceList: draft.evidenceList,
          bodyText: draft.bodyText,
          secondaryText: draft.claimValuation,
          proceduralWarnings: draft.proceduralWarnings,
        }
      : {
          kind: 'clause',
          documentType: 'بند قراردادی دوزبانه',
          courtOrContext: draft.contractContext,
          subjectTitle: `${draft.clauseTitleFa} (${draft.clauseTitleEn})`,
          evidenceList: [],
          bodyText: draft.clauseTextFa,
          secondaryText: draft.clauseTextEn,
          proceduralWarnings: draft.riskNotes,
        };

  const res = await fetch(apiUrl('/api/user/petitions'), {
    method: 'POST',
    headers: buildApiHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) return null;
  return await parseJsonSafe<SavedPetitionRecord>(res);
}

export async function dotnetRemovePetitionDraft(petitionId: string): Promise<boolean> {
  const res = await fetch(apiUrl(`/api/user/petitions/${encodeURIComponent(petitionId)}`), {
    method: 'DELETE',
    headers: buildApiHeaders(),
  });
  return res.ok;
}

export async function dotnetCreateUpgradeRequest(
  pkg: SubscriptionPackage,
  paymentRef: string
): Promise<SubscriptionRequestRecord | null> {
  const res = await fetch(apiUrl('/api/subscriptions/requests'), {
    method: 'POST',
    headers: buildApiHeaders(),
    body: JSON.stringify({
      packageCode: pkg.code,
      packageTitle: pkg.titleFa,
      targetPlan: pkg.targetPlan,
      creditsRequested: pkg.credits,
      amountToman: pkg.priceToman,
      paymentRef,
    }),
  });
  if (!res.ok) return null;
  return await parseJsonSafe<SubscriptionRequestRecord>(res);
}

const VALID_BRANCHES: LegalBranch[] = ['civil', 'criminal', 'commercial', 'procedure', 'public'];

export async function dotnetFetchAllGlossaryTerms(): Promise<LegalTerm[]> {
  const collected: LegalTerm[] = [];
  const pageSize = 500;
  let page = 1;
  let total = Infinity;

  while (collected.length < total && page <= 30) {
    const res = await fetch(apiUrl(`/api/glossary?page=${page}&pageSize=${pageSize}`));
    if (!res.ok) break;
    const data = await parseJsonSafe<{ total: number; items: LegalTerm[] }>(res);
    if (!data || !Array.isArray(data.items) || data.items.length === 0) break;
    total = Number(data.total ?? data.items.length);
    for (const t of data.items) {
      collected.push({
        id: String(t.id),
        titleFa: String(t.titleFa || ''),
        titleEn: String(t.titleEn || ''),
        branch: (VALID_BRANCHES.includes(t.branch as LegalBranch) ? t.branch : 'civil') as LegalBranch,
        subBranch: t.subBranch || undefined,
        definitionFa: String(t.definitionFa || ''),
        legalBasis: String(t.legalBasis || ''),
        exampleFa: String(t.exampleFa || ''),
        precedentFa: t.precedentFa || undefined,
        examTipFa: t.examTipFa || undefined,
        relatedIds: Array.isArray(t.relatedIds) ? t.relatedIds.map(String) : [],
        stageTag: t.stageTag || undefined,
      });
    }
    if (data.items.length < pageSize) break;
    page++;
  }

  return collected;
}

export async function dotnetBulkImportTerms(
  terms: LegalTerm[],
  stageTag: string,
  onProgress?: (done: number, total: number) => void
): Promise<{ imported: number; failed: number }> {
  let imported = 0;
  let failed = 0;
  const chunkSize = 500;
  const total = terms.length;

  for (let i = 0; i < total; i += chunkSize) {
    const chunk = terms.slice(i, i + chunkSize).map((item) => ({
      ...item,
      stageTag: item.stageTag || stageTag,
      relatedIds: item.relatedIds || [],
    }));
    try {
      const res = await fetch(apiUrl('/api/glossary/bulk-import'), {
        method: 'POST',
        headers: buildApiHeaders(),
        body: JSON.stringify(chunk),
      });
      if (res.ok) {
        imported += chunk.length;
      } else {
        failed += chunk.length;
      }
    } catch {
      failed += chunk.length;
    }
    onProgress?.(Math.min(total, i + chunk.length), total);
  }

  return { imported, failed };
}

export async function dotnetDeleteGlossaryTerm(termId: string): Promise<boolean> {
  const res = await fetch(apiUrl(`/api/glossary/${encodeURIComponent(termId)}`), {
    method: 'DELETE',
    headers: buildApiHeaders(),
  });
  return res.ok;
}

export async function dotnetFetchAdminSnapshot(): Promise<{
  users: UserProfileRecord[];
  upgradeRequests: SubscriptionRequestRecord[];
  usageLogs: AiUsageLogRecord[];
}> {
  const headers = buildApiHeaders();
  const [usersRes, reqRes, logsRes] = await Promise.all([
    fetch(apiUrl('/api/admin/users'), { headers }),
    fetch(apiUrl('/api/admin/subscription-requests'), { headers }),
    fetch(apiUrl('/api/admin/usage-logs?take=80'), { headers }),
  ]);

  const users = usersRes.ok ? (await parseJsonSafe<UserProfileRecord[]>(usersRes)) || [] : [];
  const upgradeRequests = reqRes.ok
    ? (await parseJsonSafe<SubscriptionRequestRecord[]>(reqRes)) || []
    : [];
  const usageLogs = logsRes.ok ? (await parseJsonSafe<AiUsageLogRecord[]>(logsRes)) || [] : [];

  return { users, upgradeRequests, usageLogs };
}

export async function dotnetAdminUpdateUserSubscription(
  targetUid: string,
  updates: {
    plan: AccountPlan;
    creditsRemaining: number;
    subscriptionStatus: SubscriptionStatus;
  }
): Promise<boolean> {
  const res = await fetch(apiUrl(`/api/admin/users/${encodeURIComponent(targetUid)}/subscription`), {
    method: 'PUT',
    headers: buildApiHeaders(),
    body: JSON.stringify(updates),
  });
  return res.ok;
}

export async function dotnetAdminResolveUpgradeRequest(
  requestId: string,
  decision: 'approved' | 'rejected'
): Promise<boolean> {
  const res = await fetch(
    apiUrl(`/api/admin/subscription-requests/${encodeURIComponent(requestId)}/resolve`),
    {
      method: 'POST',
      headers: buildApiHeaders(),
      body: JSON.stringify({ decision }),
    }
  );
  return res.ok;
}
