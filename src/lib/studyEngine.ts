import { CURATED_BAR_QUESTIONS, CuratedBarQuestion } from '../data/unityPrecedents';
import { BRANCH_META, BranchFilter, LegalBranch, LegalTerm } from '../types/legal';

// =============================================================================
// 1. LEITNER 5-BOX SPACED REPETITION ENGINE
// =============================================================================

export type LeitnerRating = 'again' | 'hard' | 'good' | 'easy';

export interface LeitnerCardState {
  termId: string;
  box: 1 | 2 | 3 | 4 | 5;
  nextReviewAt: number; // epoch ms
  lastReviewedAt: number;
  reviewCount: number;
  lapseCount: number;
}

export interface LeitnerStore {
  cards: Record<string, LeitnerCardState>;
  streakDays: number;
  lastStudyDayKey: string; // YYYY-MM-DD local
  todayReviewedCount: number;
}

export const LEITNER_INTERVAL_DAYS: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 1,
  2: 2,
  3: 4,
  4: 8,
  5: 16,
};

export const LEITNER_BOX_LABELS: Record<1 | 2 | 3 | 4 | 5, { title: string; intervalLabel: string }> = {
  1: { title: 'خانه ۱', intervalLabel: 'روزانه' },
  2: { title: 'خانه ۲', intervalLabel: 'هر ۲ روز' },
  3: { title: 'خانه ۳', intervalLabel: 'هر ۴ روز' },
  4: { title: 'خانه ۴', intervalLabel: 'هر ۸ روز' },
  5: { title: 'خانه ۵', intervalLabel: 'تسلط ۱۶ روزه' },
};

const DAY_MS = 24 * 60 * 60 * 1000;

function getLocalDayKey(now = Date.now()): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function leitnerStorageKey(scopeId: string): string {
  return `law_glossary_leitner_v1_${scopeId || 'guest'}`;
}

export function loadLeitnerStore(scopeId: string): LeitnerStore {
  const today = getLocalDayKey();
  const empty: LeitnerStore = {
    cards: {},
    streakDays: 0,
    lastStudyDayKey: '',
    todayReviewedCount: 0,
  };
  try {
    const raw = window.localStorage.getItem(leitnerStorageKey(scopeId));
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<LeitnerStore>;
    const sameDay = parsed.lastStudyDayKey === today;
    return {
      cards: parsed.cards && typeof parsed.cards === 'object' ? parsed.cards : {},
      streakDays: typeof parsed.streakDays === 'number' ? parsed.streakDays : 0,
      lastStudyDayKey: typeof parsed.lastStudyDayKey === 'string' ? parsed.lastStudyDayKey : '',
      todayReviewedCount: sameDay && typeof parsed.todayReviewedCount === 'number' ? parsed.todayReviewedCount : 0,
    };
  } catch {
    return empty;
  }
}

export function saveLeitnerStore(scopeId: string, store: LeitnerStore): void {
  try {
    window.localStorage.setItem(leitnerStorageKey(scopeId), JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function applyLeitnerRating(
  store: LeitnerStore,
  termId: string,
  rating: LeitnerRating,
  now = Date.now()
): LeitnerStore {
  const prev = store.cards[termId];
  const currentBox = prev?.box ?? 1;

  let nextBox: 1 | 2 | 3 | 4 | 5 = currentBox;
  let intervalMs = DAY_MS;

  if (rating === 'again') {
    nextBox = 1;
    intervalMs = 0; // Due again immediately / same session
  } else if (rating === 'hard') {
    nextBox = currentBox;
    intervalMs = Math.max(1, Math.floor(LEITNER_INTERVAL_DAYS[currentBox] * 0.5)) * DAY_MS;
  } else if (rating === 'good') {
    nextBox = Math.min(5, currentBox + 1) as 1 | 2 | 3 | 4 | 5;
    intervalMs = LEITNER_INTERVAL_DAYS[nextBox] * DAY_MS;
  } else if (rating === 'easy') {
    nextBox = Math.min(5, currentBox + 2) as 1 | 2 | 3 | 4 | 5;
    intervalMs = LEITNER_INTERVAL_DAYS[nextBox] * DAY_MS;
  }

  const today = getLocalDayKey(now);
  const yesterday = getLocalDayKey(now - DAY_MS);
  let nextStreak = store.streakDays;
  let todayCount = store.lastStudyDayKey === today ? store.todayReviewedCount + 1 : 1;

  if (store.lastStudyDayKey !== today) {
    if (store.lastStudyDayKey === yesterday) {
      nextStreak = Math.max(1, store.streakDays + 1);
    } else {
      nextStreak = 1;
    }
  }

  const updatedCard: LeitnerCardState = {
    termId,
    box: nextBox,
    nextReviewAt: now + intervalMs,
    lastReviewedAt: now,
    reviewCount: (prev?.reviewCount ?? 0) + 1,
    lapseCount: (prev?.lapseCount ?? 0) + (rating === 'again' ? 1 : 0),
  };

  return {
    cards: {
      ...store.cards,
      [termId]: updatedCard,
    },
    streakDays: nextStreak,
    lastStudyDayKey: today,
    todayReviewedCount: todayCount,
  };
}

export function enqueueTermsToLeitnerBox1(
  store: LeitnerStore,
  termIds: string[],
  now = Date.now()
): LeitnerStore {
  const nextCards = { ...store.cards };
  for (const id of termIds) {
    const existing = nextCards[id];
    nextCards[id] = {
      termId: id,
      box: 1,
      nextReviewAt: now,
      lastReviewedAt: existing?.lastReviewedAt ?? 0,
      reviewCount: existing?.reviewCount ?? 0,
      lapseCount: (existing?.lapseCount ?? 0) + 1,
    };
  }
  return {
    ...store,
    cards: nextCards,
  };
}

export function getLeitnerStats(store: LeitnerStore, now = Date.now()) {
  const counts: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let dueCount = 0;
  let totalTracked = 0;

  for (const card of Object.values(store.cards)) {
    counts[card.box] += 1;
    totalTracked += 1;
    if (card.nextReviewAt <= now) {
      dueCount += 1;
    }
  }

  return { counts, dueCount, totalTracked };
}

// =============================================================================
// 2. BAR & JUDICIARY EXAM SIMULATOR ENGINE (WITH NEGATIVE MARKING)
// =============================================================================

export type ExamPreset = 'bar_comprehensive' | 'judiciary' | 'single_branch';

export interface ExamConfig {
  preset: ExamPreset;
  branch: BranchFilter;
  questionCount: 10 | 20 | 40;
  negativeMarking: boolean;
  timed: boolean;
}

export interface ExamQuestionItem {
  id: string;
  branch: LegalBranch;
  sourceLabel: string;
  stemFa: string;
  options: { labelFa: string; subLabelEn?: string }[];
  correctIndex: number;
  legalBasis: string;
  explanationFa: string;
  linkedTermId?: string;
}

export interface ExamBranchBreakdown {
  branch: LegalBranch;
  total: number;
  correct: number;
  wrong: number;
  blank: number;
  netPercent: number;
}

export interface ExamScoreSummary {
  total: number;
  correct: number;
  wrong: number;
  blank: number;
  rawPercent: number;
  netPercent: number; // Official Sanjesh formula: ((3 * correct - wrong) / (3 * total)) * 100
  durationSeconds: number;
  byBranch: ExamBranchBreakdown[];
}

export interface ExamAttemptRecord {
  attemptId: string;
  createdAt: number;
  presetLabel: string;
  negativeMarking: boolean;
  total: number;
  correct: number;
  wrong: number;
  blank: number;
  netPercent: number;
  durationSeconds: number;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function curatedToExamItem(q: CuratedBarQuestion): ExamQuestionItem {
  return {
    id: q.id,
    branch: q.branch,
    sourceLabel: q.sourceLabel,
    stemFa: q.stemFa,
    options: q.options.map((text) => ({ labelFa: text })),
    correctIndex: q.correctIndex,
    legalBasis: q.legalBasis,
    explanationFa: q.explanationFa,
  };
}

function termToExamItem(term: LegalTerm, fullPool: LegalTerm[], variant: 'def' | 'en'): ExamQuestionItem {
  const sameBranchDistractors = fullPool.filter((t) => t.id !== term.id && t.branch === term.branch);
  const distractorPool = sameBranchDistractors.length >= 3 ? sameBranchDistractors : fullPool.filter((t) => t.id !== term.id);
  const pickedDistractors = shuffleArray(distractorPool).slice(0, 3);
  const mixed = shuffleArray([term, ...pickedDistractors]);
  const correctIndex = mixed.findIndex((t) => t.id === term.id);

  if (variant === 'en' && term.titleEn && term.titleEn.trim().length > 2) {
    return {
      id: `term-en-${term.id}-${Math.random().toString(36).slice(2, 6)}`,
      branch: term.branch,
      sourceLabel: `ترمینولوژی دوزبانه · ${BRANCH_META[term.branch].labelFa}`,
      stemFa: `معادل فارسی اصطلاح حقوقی «${term.titleEn}» کدام است؟`,
      options: mixed.map((t) => ({ labelFa: t.titleFa })),
      correctIndex,
      legalBasis: term.legalBasis,
      explanationFa: `${term.definitionFa}${term.examTipFa ? ` — نکته آزمونی: ${term.examTipFa}` : ''}`,
      linkedTermId: term.id,
    };
  }

  return {
    id: `term-def-${term.id}-${Math.random().toString(36).slice(2, 6)}`,
    branch: term.branch,
    sourceLabel: `ترمینولوژی و مفاهیم · ${BRANCH_META[term.branch].labelFa}`,
    stemFa: `تعریف زیر مربوط به کدام اصطلاح حقوقی در ${BRANCH_META[term.branch].labelFa} است؟\n«${term.definitionFa}»`,
    options: mixed.map((t) => ({ labelFa: t.titleFa, subLabelEn: t.titleEn })),
    correctIndex,
    legalBasis: term.legalBasis,
    explanationFa: `${term.examTipFa || term.exampleFa || term.definitionFa}`,
    linkedTermId: term.id,
  };
}

export function generateExamQuestions(config: ExamConfig, allTerms: LegalTerm[]): ExamQuestionItem[] {
  const targetBranch: BranchFilter = config.preset === 'single_branch' ? config.branch : 'all';

  // 1. Pull curated Bar/Judiciary exam questions first (up to ~50% of exam)
  const matchingCurated = CURATED_BAR_QUESTIONS.filter((q) => {
    if (targetBranch !== 'all') return q.branch === targetBranch;
    if (config.preset === 'judiciary') {
      return q.branch === 'civil' || q.branch === 'criminal' || q.branch === 'procedure';
    }
    return true;
  });

  const maxCurated = Math.min(matchingCurated.length, Math.ceil(config.questionCount * 0.55));
  const pickedCurated = shuffleArray(matchingCurated)
    .slice(0, maxCurated)
    .map(curatedToExamItem);

  const remainingNeeded = Math.max(0, config.questionCount - pickedCurated.length);

  // 2. Build weighted term pool for remaining questions
  const termPool = allTerms.filter((t) => {
    if (targetBranch !== 'all') return t.branch === targetBranch;
    if (config.preset === 'judiciary') {
      return t.branch === 'civil' || t.branch === 'criminal' || t.branch === 'procedure';
    }
    return true;
  });

  // Prioritize terms with examTipFa or rich definitions
  const richTerms = termPool.filter((t) => Boolean(t.examTipFa) || t.definitionFa.length > 60);
  const sourceTerms = richTerms.length >= remainingNeeded ? richTerms : termPool;
  const pickedTerms = shuffleArray(sourceTerms).slice(0, remainingNeeded);

  const termQuestions = pickedTerms.map((term, idx) =>
    termToExamItem(term, allTerms, idx % 5 === 4 ? 'en' : 'def')
  );

  return shuffleArray([...pickedCurated, ...termQuestions]).slice(0, config.questionCount);
}

export function calculateExamScore(
  questions: ExamQuestionItem[],
  answers: Record<string, number | undefined>,
  negativeMarking: boolean,
  durationSeconds: number
): ExamScoreSummary {
  const total = questions.length;
  let correct = 0;
  let wrong = 0;
  let blank = 0;

  const branchMap = new Map<LegalBranch, { total: number; correct: number; wrong: number; blank: number }>();

  for (const q of questions) {
    const entry = branchMap.get(q.branch) || { total: 0, correct: 0, wrong: 0, blank: 0 };
    entry.total += 1;

    const chosen = answers[q.id];
    if (chosen === undefined) {
      blank += 1;
      entry.blank += 1;
    } else if (chosen === q.correctIndex) {
      correct += 1;
      entry.correct += 1;
    } else {
      wrong += 1;
      entry.wrong += 1;
    }

    branchMap.set(q.branch, entry);
  }

  const rawPercent = total > 0 ? Math.round((correct / total) * 1000) / 10 : 0;
  const netPercent =
    total > 0
      ? Math.round(
          ((negativeMarking ? correct * 3 - wrong : correct * 3) / (total * 3)) * 1000
        ) / 10
      : 0;

  const byBranch: ExamBranchBreakdown[] = Array.from(branchMap.entries()).map(([branch, b]) => ({
    branch,
    total: b.total,
    correct: b.correct,
    wrong: b.wrong,
    blank: b.blank,
    netPercent:
      b.total > 0
        ? Math.round(
            ((negativeMarking ? b.correct * 3 - b.wrong : b.correct * 3) / (b.total * 3)) * 1000
          ) / 10
        : 0,
  }));

  return {
    total,
    correct,
    wrong,
    blank,
    rawPercent,
    netPercent,
    durationSeconds,
    byBranch,
  };
}

function examHistoryKey(scopeId: string): string {
  return `law_glossary_exam_history_v1_${scopeId || 'guest'}`;
}

export function loadExamHistory(scopeId: string): ExamAttemptRecord[] {
  try {
    const raw = window.localStorage.getItem(examHistoryKey(scopeId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ExamAttemptRecord[]) : [];
  } catch {
    return [];
  }
}

export function appendExamHistory(scopeId: string, record: ExamAttemptRecord): ExamAttemptRecord[] {
  const current = loadExamHistory(scopeId);
  const next = [record, ...current].slice(0, 20);
  try {
    window.localStorage.setItem(examHistoryKey(scopeId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

// =============================================================================
// 3. UNITY OF PRECEDENT BOOKMARKS (LOCAL PERSISTENCE)
// =============================================================================

function precedentBookmarkKey(scopeId: string): string {
  return `law_glossary_precedent_bookmarks_v1_${scopeId || 'guest'}`;
}

export function loadPrecedentBookmarks(scopeId: string): string[] {
  try {
    const raw = window.localStorage.getItem(precedentBookmarkKey(scopeId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function savePrecedentBookmarks(scopeId: string, ids: string[]): void {
  try {
    window.localStorage.setItem(precedentBookmarkKey(scopeId), JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}
