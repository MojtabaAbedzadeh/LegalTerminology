import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Flag,
  GraduationCap,
  Layers,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import {
  appendExamHistory,
  calculateExamScore,
  enqueueTermsToLeitnerBox1,
  ExamAttemptRecord,
  ExamConfig,
  ExamPreset,
  ExamQuestionItem,
  ExamScoreSummary,
  generateExamQuestions,
  loadExamHistory,
  loadLeitnerStore,
  saveLeitnerStore,
} from '../lib/studyEngine';
import { BRANCH_META, BranchFilter, LegalTerm } from '../types/legal';

interface BarExamSimulatorPanelProps {
  scopeId: string;
  allTerms: LegalTerm[];
  onToast: (msg: string) => void;
}

type ExamPhase = 'setup' | 'running' | 'result';
type ReviewFilter = 'all' | 'wrong' | 'blank' | 'flagged';

const PRESET_META: Record<ExamPreset, { title: string; subtitle: string }> = {
  bar_comprehensive: {
    title: 'آزمون جامع وکالت (کانون / مرکز)',
    subtitle: 'ترکیب سوالات تحلیلی وکالت و ترمینولوژی از تمام ۵ گرایش حقوقی',
  },
  judiciary: {
    title: 'شبیه‌ساز آزمون قضاوت (تستی)',
    subtitle: 'تمرکز ویژه بر حقوق مدنی، حقوق جزا و آیین دادرسی مدنی و کیفری',
  },
  single_branch: {
    title: 'آزمون تخصصی یک درس',
    subtitle: 'سنجش متمرکز تسلط بر یک گرایش انتخابی',
  },
};

function formatClock(totalSec: number): string {
  const safe = Math.max(0, totalSec);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const BarExamSimulatorPanel: React.FC<BarExamSimulatorPanelProps> = ({
  scopeId,
  allTerms,
  onToast,
}) => {
  const [phase, setPhase] = useState<ExamPhase>('setup');
  const [config, setConfig] = useState<ExamConfig>({
    preset: 'bar_comprehensive',
    branch: 'civil',
    questionCount: 10,
    negativeMarking: true,
    timed: true,
  });

  const [questions, setQuestions] = useState<ExamQuestionItem[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number | undefined>>({});
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState(600);
  const [startedAt, setStartedAt] = useState<number>(Date.now());
  const [resultSummary, setResultSummary] = useState<ExamScoreSummary | null>(null);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [history, setHistory] = useState<ExamAttemptRecord[]>(() => loadExamHistory(scopeId));
  const [sentMissedToLeitner, setSentMissedToLeitner] = useState(false);

  useEffect(() => {
    setHistory(loadExamHistory(scopeId));
  }, [scopeId]);

  const finishExam = (timedOut = false) => {
    const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    const summary = calculateExamScore(questions, answers, config.negativeMarking, durationSec);
    setResultSummary(summary);
    setPhase('result');
    setReviewFilter('all');
    setSentMissedToLeitner(false);

    const presetLabel =
      config.preset === 'single_branch'
        ? `تخصصی ${BRANCH_META[config.branch === 'all' ? 'civil' : config.branch].labelFa}`
        : PRESET_META[config.preset].title;

    const nextHistory = appendExamHistory(scopeId, {
      attemptId: `ex-${Date.now()}`,
      createdAt: Date.now(),
      presetLabel,
      negativeMarking: config.negativeMarking,
      total: summary.total,
      correct: summary.correct,
      wrong: summary.wrong,
      blank: summary.blank,
      netPercent: summary.netPercent,
      durationSeconds: durationSec,
    });
    setHistory(nextHistory);

    if (timedOut) {
      onToast('زمان آزمون به پایان رسید و پاسخ‌برگ به صورت خودکار تصحیح شد.');
    }
  };

  // Countdown timer during running exam
  useEffect(() => {
    if (phase !== 'running' || !config.timed) return;
    if (secondsLeft <= 0) {
      finishExam(true);
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => s - 1);
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, config.timed, secondsLeft]);

  const startExam = () => {
    const generated = generateExamQuestions(config, allTerms);
    if (generated.length === 0) {
      onToast('سوال کافی برای این فیلتر یافت نشد.');
      return;
    }
    setQuestions(generated);
    setCurrentIdx(0);
    setAnswers({});
    setFlaggedIds({});
    setSecondsLeft(generated.length * 60); // 1 minute per question (authentic Bar Exam pacing)
    setStartedAt(Date.now());
    setResultSummary(null);
    setPhase('running');
  };

  const currentQuestion = questions[currentIdx];

  const answeredCount = useMemo(
    () => questions.filter((q) => answers[q.id] !== undefined).length,
    [questions, answers]
  );

  const missedTermIds = useMemo(() => {
    return questions
      .filter((q) => {
        const chosen = answers[q.id];
        return Boolean(q.linkedTermId) && chosen !== q.correctIndex;
      })
      .map((q) => q.linkedTermId!)
      .filter((id, idx, arr) => arr.indexOf(id) === idx);
  }, [questions, answers]);

  const handleSendMissedToLeitner = () => {
    if (missedTermIds.length === 0) return;
    const currentStore = loadLeitnerStore(scopeId);
    const updated = enqueueTermsToLeitnerBox1(currentStore, missedTermIds);
    saveLeitnerStore(scopeId, updated);
    setSentMissedToLeitner(true);
    onToast(
      `${missedTermIds.length.toLocaleString('fa-IR')} واژه اشتباه یا نزده به خانه ۱ لایتنر ارسال شد.`
    );
  };

  const filteredReviewQuestions = useMemo(() => {
    return questions.filter((q) => {
      const chosen = answers[q.id];
      if (reviewFilter === 'wrong') return chosen !== undefined && chosen !== q.correctIndex;
      if (reviewFilter === 'blank') return chosen === undefined;
      if (reviewFilter === 'flagged') return Boolean(flaggedIds[q.id]);
      return true;
    });
  }, [questions, answers, flaggedIds, reviewFilter]);

  // =========================================================================
  // PHASE 1: EXAM SETUP
  // =========================================================================
  if (phase === 'setup') {
    return (
      <div className="lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start space-y-6 lg:space-y-0">
        <div className="lg:col-span-7 bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-7 space-y-6">
          <div className="space-y-1">
            <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
              شبیه‌سازی استاندارد آزمون وکالت کانون / مرکز و قضاوت · محاسبه نمره منفی (۳ غلط = ۱ درست منفی)
            </div>
            <h2 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
              تنظیمات شبیه‌ساز آزمون
            </h2>
          </div>

          {/* Preset Selection */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#13294B] dark:text-[#F5EFE4]">
              ۱. الگوی آزمون
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              {(Object.keys(PRESET_META) as ExamPreset[]).map((key) => {
                const active = config.preset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setConfig((c) => ({ ...c, preset: key }))}
                    className={`text-right p-3.5 rounded-2xl border transition-colors ${
                      active
                        ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] border-[#13294B] dark:border-[#B48A3E]'
                        : 'bg-[#FAF7F0] dark:bg-[#0F1C30] text-[#13294B] dark:text-[#F5EFE4] border-[#E5DDD0] dark:border-[#243550] hover:border-[#B48A3E]'
                    }`}
                  >
                    <div className="text-sm font-semibold">{PRESET_META[key].title}</div>
                    <div
                      className={`text-xs mt-0.5 ${
                        active ? 'opacity-85' : 'text-[#5C6470] dark:text-[#A9B5C7]'
                      }`}
                    >
                      {PRESET_META[key].subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {config.preset === 'single_branch' && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                انتخاب درس تخصصی
              </label>
              <select
                value={config.branch}
                onChange={(e) => setConfig((c) => ({ ...c, branch: e.target.value as BranchFilter }))}
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-sm text-[#13294B] dark:text-[#F5EFE4]"
              >
                {(Object.keys(BRANCH_META) as (keyof typeof BRANCH_META)[]).map((b) => (
                  <option key={b} value={b}>
                    {BRANCH_META[b].labelFa}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Question Count */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#13294B] dark:text-[#F5EFE4]">
              ۲. تعداد سوالات و زمان استاندارد
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {([10, 20, 40] as const).map((cnt) => {
                const active = config.questionCount === cnt;
                return (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setConfig((c) => ({ ...c, questionCount: cnt }))}
                    className={`min-h-[52px] rounded-xl border text-center flex flex-col items-center justify-center transition-colors tabular-nums ${
                      active
                        ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] border-[#13294B] dark:border-[#B48A3E]'
                        : 'bg-[#FAF7F0] dark:bg-[#0F1C30] text-[#13294B] dark:text-[#F5EFE4] border-[#E5DDD0] dark:border-[#243550] hover:border-[#B48A3E]'
                    }`}
                  >
                    <span className="text-sm font-bold">{cnt.toLocaleString('fa-IR')} سوال</span>
                    <span className={`text-[11px] ${active ? 'opacity-80' : 'text-[#5C6470] dark:text-[#A9B5C7]'}`}>
                      {cnt.toLocaleString('fa-IR')} دقیقه
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rules Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setConfig((c) => ({ ...c, negativeMarking: !c.negativeMarking }))}
              className={`min-h-[54px] px-4 py-3 rounded-2xl border text-right flex items-center justify-between gap-2 transition-colors ${
                config.negativeMarking
                  ? 'border-[#B48A3E] bg-[#FBF5E8] dark:bg-[#231D11] text-[#13294B] dark:text-[#F5EFE4]'
                  : 'border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-[#5C6470] dark:text-[#A9B5C7]'
              }`}
            >
              <div>
                <div className="text-xs font-semibold">نمره منفی رسمی (۳ به ۱)</div>
                <div className="text-[11px] opacity-80">
                  {config.negativeMarking ? 'فعال (هر ۳ غلط = ۱ درست منفی)' : 'غیرفعال'}
                </div>
              </div>
              <span className="text-xs font-bold">{config.negativeMarking ? 'فعال' : 'خاموش'}</span>
            </button>

            <button
              type="button"
              onClick={() => setConfig((c) => ({ ...c, timed: !c.timed }))}
              className={`min-h-[54px] px-4 py-3 rounded-2xl border text-right flex items-center justify-between gap-2 transition-colors ${
                config.timed
                  ? 'border-[#B48A3E] bg-[#FBF5E8] dark:bg-[#231D11] text-[#13294B] dark:text-[#F5EFE4]'
                  : 'border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-[#5C6470] dark:text-[#A9B5C7]'
              }`}
            >
              <div>
                <div className="text-xs font-semibold">تایمر شمارش معکوس</div>
                <div className="text-[11px] opacity-80">
                  {config.timed ? '۱ دقیقه به ازای هر سوال' : 'بدون محدودیت زمان'}
                </div>
              </div>
              <span className="text-xs font-bold">{config.timed ? 'فعال' : 'خاموش'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={startExam}
            className="w-full min-h-[52px] rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] transition-colors"
          >
            <Play className="w-4 h-4" />
            <span>شروع آزمون شبیه‌سازی‌شده</span>
          </button>
        </div>

        {/* History Sidebar */}
        <div className="lg:col-span-5 bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-2">
              <Award className="w-5 h-5 text-[#B48A3E]" />
              <span>کارنامه‌های اخیر شما</span>
            </h3>
            <span className="text-xs text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
              {history.length.toLocaleString('fa-IR')} آزمون
            </span>
          </div>

          {history.length === 0 ? (
            <div className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] p-5 text-center space-y-2">
              <GraduationCap className="w-7 h-7 text-[#B48A3E] mx-auto" />
              <p className="text-xs leading-6 text-[#5C6470] dark:text-[#A9B5C7]">
                هنوز آزمونی ثبت نشده است. با اولین آزمون، درصد خالص با نمره منفی و تحلیل نقطه‌ضعف دروس شما ذخیره می‌شود.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pl-1">
              {history.slice(0, 8).map((item) => (
                <div
                  key={item.attemptId}
                  className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#13294B] dark:text-[#F5EFE4] truncate">
                      {item.presetLabel}
                    </span>
                    <span
                      className={`text-sm font-bold tabular-nums shrink-0 ${
                        item.netPercent >= 60
                          ? 'text-[#1F7A45] dark:text-[#7AD99E]'
                          : item.netPercent >= 35
                          ? 'text-[#B48A3E] dark:text-[#D4A95A]'
                          : 'text-[#8A2C22] dark:text-[#F4B4AE]'
                      }`}
                    >
                      {item.netPercent.toLocaleString('fa-IR')}٪
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                    <span>صحیح: {item.correct.toLocaleString('fa-IR')}</span>
                    <span aria-hidden="true">·</span>
                    <span>غلط: {item.wrong.toLocaleString('fa-IR')}</span>
                    <span aria-hidden="true">·</span>
                    <span>نزده: {item.blank.toLocaleString('fa-IR')}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatClock(item.durationSeconds)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // PHASE 2: RUNNING EXAM
  // =========================================================================
  if (phase === 'running' && currentQuestion) {
    const selectedOption = answers[currentQuestion.id];
    const isFlagged = Boolean(flaggedIds[currentQuestion.id]);
    const isLowTime = config.timed && secondsLeft <= 60;

    return (
      <div className="lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start space-y-5 lg:space-y-0">
        {/* Main Question Card */}
        <div className="lg:col-span-8 bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
            <div className="flex items-center gap-2 tabular-nums">
              <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                سوال {(currentIdx + 1).toLocaleString('fa-IR')} از {questions.length.toLocaleString('fa-IR')}
              </span>
              <span aria-hidden="true">·</span>
              <span>{currentQuestion.sourceLabel}</span>
            </div>

            <button
              type="button"
              onClick={() =>
                setFlaggedIds((prev) => ({ ...prev, [currentQuestion.id]: !prev[currentQuestion.id] }))
              }
              className={`min-h-[36px] px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                isFlagged
                  ? 'border-[#B48A3E] bg-[#FBF5E8] dark:bg-[#231D11] text-[#6E5119] dark:text-[#E8C884]'
                  : 'border-[#E5DDD0] dark:border-[#243550] text-[#5C6470] dark:text-[#A9B5C7] hover:border-[#B48A3E]'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>{isFlagged ? 'نشانه‌گذاری‌شده' : 'نشانه‌گذاری'}</span>
            </button>
          </div>

          <p className="text-[15px] sm:text-base leading-8 font-medium text-[#13294B] dark:text-[#F5EFE4] whitespace-pre-line">
            {currentQuestion.stemFa}
          </p>

          <div className="space-y-2.5">
            {currentQuestion.options.map((opt, idx) => {
              const isChosen = selectedOption === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    setAnswers((prev) => ({
                      ...prev,
                      [currentQuestion.id]: isChosen ? undefined : idx,
                    }))
                  }
                  className={`w-full min-h-[54px] px-4 py-3 rounded-2xl border text-right flex items-center justify-between gap-3 transition-colors ${
                    isChosen
                      ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] border-[#13294B] dark:border-[#B48A3E]'
                      : 'bg-[#FAF7F0] dark:bg-[#0F1C30] text-[#13294B] dark:text-[#F5EFE4] border-[#E5DDD0] dark:border-[#243550] hover:border-[#B48A3E]'
                  }`}
                >
                  <div className="flex items-start gap-2.5 text-sm leading-6">
                    <span className="font-bold tabular-nums shrink-0">
                      {(idx + 1).toLocaleString('fa-IR')})
                    </span>
                    <span className={isChosen ? 'font-semibold' : ''}>{opt.labelFa}</span>
                  </div>
                  {opt.subLabelEn && (
                    <span dir="ltr" className="font-latin-legal italic text-xs opacity-75 shrink-0 hidden sm:inline">
                      {opt.subLabelEn}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-[#EFE9DE] dark:border-[#203049] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="min-h-[44px] px-4 rounded-xl border border-[#E5DDD0] dark:border-[#243550] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] disabled:opacity-40 hover:border-[#B48A3E]"
              >
                سوال قبلی
              </button>
              {selectedOption !== undefined && (
                <button
                  type="button"
                  onClick={() =>
                    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: undefined }))
                  }
                  className="min-h-[44px] px-3.5 rounded-xl border border-[#E5DDD0] dark:border-[#243550] text-xs text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#8A2C22]"
                >
                  پاک کردن گزینه (نزده)
                </button>
              )}
            </div>

            {currentIdx + 1 < questions.length ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                className="min-h-[44px] px-5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-semibold"
              >
                سوال بعدی
              </button>
            ) : (
              <button
                type="button"
                onClick={() => finishExam(false)}
                className="min-h-[44px] px-5 rounded-xl bg-[#1F7A45] text-white text-xs font-semibold"
              >
                اتمام و تصحیح آزمون
              </button>
            )}
          </div>
        </div>

        {/* Right Sidebar: Timer & Interactive Answer Sheet Grid */}
        <div className="lg:col-span-4 bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4">
          {config.timed && (
            <div
              className={`rounded-2xl border p-3.5 flex items-center justify-between ${
                isLowTime
                  ? 'border-[#C95C50] bg-[#FDF4F3] dark:bg-[#2E1614] text-[#8A2C22] dark:text-[#F4B4AE]'
                  : 'border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-[#13294B] dark:text-[#F5EFE4]'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-medium">
                <Clock className="w-4 h-4 text-[#B48A3E]" />
                <span>زمان باقی‌مانده</span>
              </div>
              <span dir="ltr" className="text-xl font-bold font-mono tabular-nums">
                {formatClock(secondsLeft)}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
            <span>پاسخ‌برگ کلیدی</span>
            <span>
              پاسخ‌داده‌شده: {answeredCount.toLocaleString('fa-IR')} از{' '}
              {questions.length.toLocaleString('fa-IR')}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {questions.map((q, idx) => {
              const isCurrent = idx === currentIdx;
              const isAnswered = answers[q.id] !== undefined;
              const flagged = Boolean(flaggedIds[q.id]);

              let btnStyle =
                'bg-[#FAF7F0] dark:bg-[#0F1C30] text-[#5C6470] dark:text-[#A9B5C7] border-[#E5DDD0] dark:border-[#243550]';
              if (isCurrent) {
                btnStyle =
                  'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] border-[#13294B] dark:border-[#B48A3E]';
              } else if (isAnswered) {
                btnStyle =
                  'bg-[#ECF7F0] dark:bg-[#122D1E] text-[#11502B] dark:text-[#8EE0AD] border-[#1F7A45]/50';
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  className={`relative min-h-[40px] rounded-xl border text-xs font-semibold tabular-nums transition-colors ${btnStyle}`}
                >
                  {(idx + 1).toLocaleString('fa-IR')}
                  {flagged && (
                    <span
                      aria-label="نشانه‌گذاری‌شده"
                      className="absolute top-1 left-1 text-[9px] text-[#B48A3E]"
                    >
                      ★
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {config.negativeMarking && (
            <div className="text-[11px] leading-5 text-[#5C6470] dark:text-[#A9B5C7]">
              نمره منفی فعال است: در صورت تردید، خالی گذاشتن سوال (نزده) بهتر از پاسخ غلط است.
            </div>
          )}

          <button
            type="button"
            onClick={() => finishExam(false)}
            className="w-full min-h-[46px] rounded-xl border border-[#13294B] dark:border-[#B48A3E] text-xs font-semibold text-[#13294B] dark:text-[#F5EFE4] hover:bg-[#13294B] hover:text-[#FAF7F0] dark:hover:bg-[#B48A3E] dark:hover:text-[#0B1424] transition-colors"
          >
            پایان آزمون و مشاهده کارنامه
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PHASE 3: ANALYTICAL RESULT & FULL EXPLANATIONS
  // =========================================================================
  if (phase === 'result' && resultSummary) {
    return (
      <div className="space-y-6">
        {/* Top Score Summary Card */}
        <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7] flex flex-wrap items-center gap-2 tabular-nums">
                <span>{config.negativeMarking ? 'با احتساب نمره منفی (۳ به ۱)' : 'بدون نمره منفی'}</span>
                <span aria-hidden="true">·</span>
                <span>مدت زمان: {formatClock(resultSummary.durationSeconds)}</span>
              </div>
              <h2 className="font-display-legal text-2xl sm:text-3xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
                کارنامه تحلیلی شبیه‌ساز آزمون
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {missedTermIds.length > 0 && !sentMissedToLeitner && (
                <button
                  type="button"
                  onClick={handleSendMissedToLeitner}
                  className="min-h-[44px] px-4 rounded-xl border border-[#B48A3E] bg-[#FBF5E8] dark:bg-[#231D11] text-[#6E5119] dark:text-[#E8C884] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Layers className="w-4 h-4" />
                  <span>ارسال {missedTermIds.length.toLocaleString('fa-IR')} واژه اشتباه به لایتنر</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setPhase('setup')}
                className="min-h-[44px] px-4 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span>آزمون جدید</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] p-4 space-y-1">
              <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">درصد خالص نهایی</div>
              <div
                className={`text-3xl font-bold tabular-nums ${
                  resultSummary.netPercent >= 60
                    ? 'text-[#1F7A45] dark:text-[#7AD99E]'
                    : resultSummary.netPercent >= 35
                    ? 'text-[#B48A3E] dark:text-[#D4A95A]'
                    : 'text-[#8A2C22] dark:text-[#F4B4AE]'
                }`}
              >
                {resultSummary.netPercent.toLocaleString('fa-IR')}٪
              </div>
              {config.negativeMarking && (
                <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                  بدون منفی: {resultSummary.rawPercent.toLocaleString('fa-IR')}٪
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-[#ECF7F0] dark:bg-[#122D1E] border border-[#1F7A45]/30 p-4 space-y-1">
              <div className="text-xs text-[#11502B] dark:text-[#8EE0AD] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>پاسخ صحیح</span>
              </div>
              <div className="text-3xl font-bold text-[#11502B] dark:text-[#8EE0AD] tabular-nums">
                {resultSummary.correct.toLocaleString('fa-IR')}
              </div>
            </div>

            <div className="rounded-2xl bg-[#FDF4F3] dark:bg-[#2E1614] border border-[#C95C50]/30 p-4 space-y-1">
              <div className="text-xs text-[#8A2C22] dark:text-[#F4B4AE] flex items-center gap-1">
                <XCircle className="w-3.5 h-3.5" />
                <span>پاسخ نادرست</span>
              </div>
              <div className="text-3xl font-bold text-[#8A2C22] dark:text-[#F4B4AE] tabular-nums">
                {resultSummary.wrong.toLocaleString('fa-IR')}
              </div>
            </div>

            <div className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] p-4 space-y-1">
              <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7] flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>پاسخ‌داده‌نشده (نزده)</span>
              </div>
              <div className="text-3xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                {resultSummary.blank.toLocaleString('fa-IR')}
              </div>
            </div>
          </div>

          {/* Per-Branch Breakdown Table */}
          {resultSummary.byBranch.length > 0 && (
            <div className="pt-3 border-t border-[#EFE9DE] dark:border-[#203049] space-y-2.5">
              <h3 className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4]">
                عملکرد به تفکیک گرایش حقوقی
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5DDD0] dark:border-[#243550] text-[#5C6470] dark:text-[#A9B5C7]">
                      <th className="py-2 pl-3 font-medium">درس / گرایش</th>
                      <th className="py-2 px-2 font-medium">تعداد</th>
                      <th className="py-2 px-2 font-medium">صحیح</th>
                      <th className="py-2 px-2 font-medium">غلط</th>
                      <th className="py-2 px-2 font-medium">نزده</th>
                      <th className="py-2 pr-2 font-medium">درصد خالص</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE9DE] dark:divide-[#203049] tabular-nums">
                    {resultSummary.byBranch.map((row) => (
                      <tr key={row.branch}>
                        <td className="py-2.5 pl-3 font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                          {BRANCH_META[row.branch]?.labelFa}
                        </td>
                        <td className="py-2.5 px-2">{row.total.toLocaleString('fa-IR')}</td>
                        <td className="py-2.5 px-2 text-[#1F7A45] dark:text-[#7AD99E]">
                          {row.correct.toLocaleString('fa-IR')}
                        </td>
                        <td className="py-2.5 px-2 text-[#8A2C22] dark:text-[#F4B4AE]">
                          {row.wrong.toLocaleString('fa-IR')}
                        </td>
                        <td className="py-2.5 px-2 text-[#5C6470] dark:text-[#A9B5C7]">
                          {row.blank.toLocaleString('fa-IR')}
                        </td>
                        <td className="py-2.5 pr-2 font-bold text-[#13294B] dark:text-[#F5EFE4]">
                          {row.netPercent.toLocaleString('fa-IR')}٪
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Full Answer Key & Explanations */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
              پاسخنامه تشریحی سوالات
            </h3>
            <div className="flex items-center gap-1 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-xl">
              {(
                [
                  { id: 'all', label: 'همه' },
                  { id: 'wrong', label: 'غلط‌ها' },
                  { id: 'blank', label: 'نزده‌ها' },
                  { id: 'flagged', label: 'نشانه‌گذاری‌شده' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReviewFilter(tab.id)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    reviewFilter === tab.id
                      ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4]'
                      : 'text-[#5C6470] dark:text-[#A9B5C7]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredReviewQuestions.length === 0 ? (
            <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-6 text-center text-xs text-[#5C6470] dark:text-[#A9B5C7]">
              سوالی در این دسته‌بندی وجود ندارد.
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredReviewQuestions.map((q) => {
                const originalIndex = questions.findIndex((item) => item.id === q.id);
                const chosen = answers[q.id];
                const isCorrect = chosen === q.correctIndex;
                const isBlank = chosen === undefined;

                return (
                  <div
                    key={q.id}
                    className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                        <span className="font-bold text-[#13294B] dark:text-[#F5EFE4]">
                          سوال {(originalIndex + 1).toLocaleString('fa-IR')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{q.sourceLabel}</span>
                      </div>

                      <span
                        className={`font-semibold flex items-center gap-1 ${
                          isCorrect
                            ? 'text-[#1F7A45] dark:text-[#7AD99E]'
                            : isBlank
                            ? 'text-[#5C6470] dark:text-[#A9B5C7]'
                            : 'text-[#8A2C22] dark:text-[#F4B4AE]'
                        }`}
                      >
                        {isCorrect ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>پاسخ صحیح</span>
                          </>
                        ) : isBlank ? (
                          <span>پاسخ‌داده‌نشده</span>
                        ) : (
                          <>
                            <XCircle className="w-3.5 h-3.5" />
                            <span>پاسخ نادرست</span>
                          </>
                        )}
                      </span>
                    </div>

                    <p className="text-sm leading-7 font-medium text-[#13294B] dark:text-[#F5EFE4] whitespace-pre-line">
                      {q.stemFa}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, idx) => {
                        const isAns = idx === q.correctIndex;
                        const wasChosen = idx === chosen;
                        let style =
                          'border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-[#5C6470] dark:text-[#A9B5C7]';
                        if (isAns) {
                          style =
                            'border-[#1F7A45] bg-[#ECF7F0] dark:bg-[#122D1E] text-[#11502B] dark:text-[#8EE0AD] font-semibold';
                        } else if (wasChosen) {
                          style =
                            'border-[#C95C50] bg-[#FDF4F3] dark:bg-[#2E1614] text-[#8A2C22] dark:text-[#F4B4AE] font-semibold';
                        }

                        return (
                          <div
                            key={idx}
                            className={`rounded-xl border px-3 py-2 text-xs leading-6 ${style}`}
                          >
                            <span className="tabular-nums ml-1">{(idx + 1).toLocaleString('fa-IR')})</span>
                            <span>{opt.labelFa}</span>
                            {isAns && <span className="mr-1.5">(گزینه صحیح)</span>}
                            {wasChosen && !isAns && <span className="mr-1.5">(انتخاب شما)</span>}
                          </div>
                        );
                      })}
                    </div>

                    <div className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] p-3.5 space-y-1 text-xs leading-6">
                      <div className="font-semibold text-[#B48A3E] dark:text-[#D4A95A]">
                        مستند قانونی: {q.legalBasis}
                      </div>
                      <p className="text-[#13294B] dark:text-[#E1E7F0]">{q.explanationFa}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
};
