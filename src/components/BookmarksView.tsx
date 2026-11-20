import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  FolderKanban,
  Gavel,
  GraduationCap,
  Layers,
  LogIn,
  Printer,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import {
  copyTextToClipboard,
  downloadPetitionWordDoc,
  downloadStudyBookletWordDoc,
  printPetitionPdf,
  printStudyBookletPdf,
} from '../lib/exportUtils';
import {
  BRANCH_META,
  LegalTerm,
  SavedTermRecord,
} from '../types/legal';
import { BarExamSimulatorPanel } from './BarExamSimulatorPanel';
import { CaseWorkspacePanel } from './CaseWorkspacePanel';
import { LeitnerFlashcardsPanel } from './LeitnerFlashcardsPanel';
import { UnityPrecedentsPanel } from './UnityPrecedentsPanel';

interface BookmarksViewProps {
  onOpenGlossaryTerm: (term: LegalTerm) => void;
  onToast: (msg: string) => void;
}

export const BookmarksView: React.FC<BookmarksViewProps> = ({
  onOpenGlossaryTerm,
  onToast,
}) => {
  const {
    user,
    isSigningIn,
    savedTerms,
    savedAnalyses,
    savedPetitions,
    allTerms,
    signInWithGoogle,
    updateTermNoteAndMastery,
    removeTermBookmark,
    removeAiAnalysis,
    removePetitionDraft,
  } = useFirebase();

  const [section, setSection] = useState<'cases' | 'terms' | 'flashcards' | 'quiz' | 'precedents' | 'archive'>('cases');
  const [masteryFilter, setMasteryFilter] = useState<'all' | 'learning' | 'mastered'>('all');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');

  const studyScopeId = user?.uid || 'guest';

  const filteredTerms = useMemo(() => {
    if (masteryFilter === 'all') return savedTerms;
    return savedTerms.filter((t) => t.mastery === masteryFilter);
  }, [savedTerms, masteryFilter]);

  const handleOpenSavedTerm = (record: SavedTermRecord) => {
    const found = allTerms.find((t) => t.id === record.termId);
    if (found) {
      onOpenGlossaryTerm(found);
      return;
    }
    onOpenGlossaryTerm({
      id: record.termId,
      titleFa: record.titleFa,
      titleEn: record.titleEn,
      branch: record.branch,
      definitionFa: record.definitionFa,
      legalBasis: record.legalBasis,
      exampleFa: 'اصطلاح افزوده‌شده از بخش تحلیل هوشمند هوش مصنوعی.',
      relatedIds: [],
    });
  };

  const handleToggleMastery = async (record: SavedTermRecord) => {
    const next = record.mastery === 'mastered' ? 'learning' : 'mastered';
    await updateTermNoteAndMastery(record.termId, record.note, next);
    onToast(next === 'mastered' ? 'وضعیت به «مسلط شدم» تغییر یافت.' : 'وضعیت به «در حال مرور» تغییر یافت.');
  };

  const handleSaveInlineNote = async (record: SavedTermRecord) => {
    await updateTermNoteAndMastery(record.termId, draftNote, record.mastery);
    setEditingNoteId(null);
    onToast('یادداشت به‌روزرسانی شد.');
  };

  const handleDownloadBooklet = () => {
    if (savedTerms.length === 0 && savedAnalyses.length === 0 && savedPetitions.length === 0) {
      onToast('برای دانلود جزوه، حداقل یک واژه، تحلیل یا دادخواست ذخیره کنید.');
      return;
    }
    downloadStudyBookletWordDoc(savedTerms, savedAnalyses, savedPetitions);
    onToast('جزوه شخصی مطالعه در قالب Word دانلود شد.');
  };

  const handlePrintBookletPdf = () => {
    if (savedTerms.length === 0 && savedAnalyses.length === 0 && savedPetitions.length === 0) {
      onToast('برای چاپ جزوه، حداقل یک واژه، تحلیل یا دادخواست ذخیره کنید.');
      return;
    }
    const ok = printStudyBookletPdf(savedTerms, savedAnalyses, savedPetitions);
    if (ok) onToast('پنجره چاپ / ذخیره PDF جزوه شخصی باز شد.');
  };

  return (
    <div className="space-y-5">
      {/* Top Section Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-2xl w-full lg:w-auto overflow-x-auto no-scrollbar">
          {[
            { id: 'cases' as const, label: 'پوشه پرونده‌ها', Icon: FolderKanban },
            { id: 'flashcards' as const, label: 'فلش‌کارت لایتنر', Icon: Layers },
            { id: 'quiz' as const, label: 'شبیه‌ساز آزمون', Icon: GraduationCap },
            { id: 'precedents' as const, label: 'آرای وحدت رویه', Icon: Gavel },
            { id: 'terms' as const, label: `نشانک‌ها (${savedTerms.length.toLocaleString('fa-IR')})`, Icon: Bookmark },
            {
              id: 'archive' as const,
              label: `بایگانی (${(savedAnalyses.length + savedPetitions.length).toLocaleString('fa-IR')})`,
              Icon: FileText,
            },
          ].map((tab) => {
            const Icon = tab.Icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  active
                    ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4] shadow-xs'
                    : 'text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-[#B48A3E] dark:text-[#D4A95A]" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {user && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadBooklet}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
              <span>جزوه (Word)</span>
            </button>
            <button
              type="button"
              onClick={handlePrintBookletPdf}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
              <span>چاپ / PDF</span>
            </button>
          </div>
        )}
      </div>

      {/* SECTION 0: CASE WORKSPACE FOLDERS */}
      {section === 'cases' && (
        <CaseWorkspacePanel
          scopeId={studyScopeId}
          savedPetitions={savedPetitions}
          savedAnalyses={savedAnalyses}
          onToast={onToast}
        />
      )}

      {/* SECTION 1: SAVED BOOKMARKS */}
      {section === 'terms' && (
        <>
          {!user ? (
            <div className="max-w-lg mx-auto bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-7 text-center space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] mx-auto flex items-center justify-center text-[#B48A3E] dark:text-[#D4A95A]">
                <Bookmark className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <h2 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
                  همگام‌سازی ابری نشانک‌ها و جزوه شخصی
                </h2>
                <p className="text-sm text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
                  با ورود از طریق گوگل، نشانک‌ها و یادداشت‌های خود را همگام‌سازی کنید؛ همچنین بدون ورود می‌توانید از تب‌های فلش‌کارت و آزمون‌ساز استفاده نمایید.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={isSigningIn}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] disabled:opacity-60 transition-colors"
              >
                <LogIn className="w-4 h-4 text-[#B48A3E] dark:text-[#0B1424]" />
                <span>{isSigningIn ? 'در حال اتصال...' : 'ورود با حساب گوگل'}</span>
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { id: 'all', label: 'همه' },
                  { id: 'learning', label: 'در حال مرور' },
                  { id: 'mastered', label: 'مسلط‌شده' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMasteryFilter(item.id as 'all' | 'learning' | 'mastered')}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      masteryFilter === item.id
                        ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] border-[#13294B] dark:border-[#B48A3E]'
                        : 'bg-white dark:bg-[#132238] text-[#5C6470] dark:text-[#A9B5C7] border-[#E5DDD0] dark:border-[#243550] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {filteredTerms.length === 0 ? (
                <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-8 text-center space-y-2">
                  <p className="text-sm text-[#5C6470] dark:text-[#A9B5C7]">
                    هنوز اصطلاحی در این بخش ذخیره نشده است. در واژه‌نامه روی آیکون نشانک ضربه بزنید.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredTerms.map((record) => {
                    const isEditing = editingNoteId === record.termId;
                    return (
                      <div
                        key={record.termId}
                        className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-3.5 flex flex-col justify-between"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenSavedTerm(record)}
                              className="text-right min-w-0 flex-1 group"
                            >
                              <div className="flex items-center gap-1.5 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                                <span>{BRANCH_META[record.branch]?.labelFa || 'حقوق'}</span>
                                {record.titleEn && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span dir="ltr" className="font-latin-legal italic text-[13px] truncate">
                                      {record.titleEn}
                                    </span>
                                  </>
                                )}
                              </div>
                              <h3 className="mt-1 font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4] group-hover:text-[#B48A3E] transition-colors">
                                {record.titleFa}
                              </h3>
                            </button>

                            <button
                              type="button"
                              onClick={async () => {
                                await removeTermBookmark(record.termId);
                                onToast('نشانک حذف شد.');
                              }}
                              aria-label="حذف نشانک"
                              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#8E95A0] hover:text-[#8A2C22] dark:hover:text-[#F4B4AE] hover:bg-[#FDF4F3] dark:hover:bg-[#2E1614] transition-colors shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <p className="text-sm leading-6 text-[#5C6470] dark:text-[#A9B5C7] line-clamp-3">
                            {record.definitionFa}
                          </p>

                          {isEditing ? (
                            <div className="space-y-2 pt-1">
                              <textarea
                                rows={2}
                                value={draftNote}
                                onChange={(e) => setDraftNote(e.target.value)}
                                maxLength={2000}
                                className="w-full rounded-xl border border-[#B48A3E] bg-[#FAF7F0] dark:bg-[#0F1C30] p-2.5 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleSaveInlineNote(record)}
                                  className="min-h-[40px] px-3.5 rounded-lg bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium"
                                >
                                  ذخیره
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingNoteId(null)}
                                  className="min-h-[40px] px-3.5 rounded-lg border border-[#E5DDD0] dark:border-[#243550] text-xs text-[#5C6470] dark:text-[#A9B5C7]"
                                >
                                  انصراف
                                </button>
                              </div>
                            </div>
                          ) : record.note ? (
                            <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-3 text-xs leading-6 text-[#13294B] dark:text-[#F5EFE4]">
                              <span className="font-semibold text-[#5C6470] dark:text-[#A9B5C7]">یادداشت: </span>
                              {record.note}
                            </div>
                          ) : null}
                        </div>

                        <div className="pt-3 border-t border-[#EFE9DE] dark:border-[#203049] flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => void handleToggleMastery(record)}
                            className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 ${
                              record.mastery === 'mastered'
                                ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] border-[#13294B] dark:border-[#B48A3E]'
                                : 'bg-white dark:bg-[#0F1C30] text-[#5C6470] dark:text-[#A9B5C7] border-[#E5DDD0] dark:border-[#243550] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {record.mastery === 'mastered' ? 'مسلط شدم' : 'در حال مرور'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingNoteId(record.termId);
                              setDraftNote(record.note);
                            }}
                            className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:bg-[#FAF7F0] dark:hover:bg-[#192B47] transition-colors whitespace-nowrap shrink-0"
                          >
                            {record.note ? 'ویرایش یادداشت' : 'افزودن یادداشت'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* SECTION 2: LEITNER SPACED REPETITION FLASHCARDS */}
      {section === 'flashcards' && (
        <LeitnerFlashcardsPanel
          scopeId={studyScopeId}
          allTerms={allTerms}
          savedTerms={savedTerms}
          onOpenGlossaryTerm={onOpenGlossaryTerm}
          onToast={onToast}
        />
      )}

      {/* SECTION 3: TIMED BAR & JUDICIARY EXAM SIMULATOR */}
      {section === 'quiz' && (
        <BarExamSimulatorPanel
          scopeId={studyScopeId}
          allTerms={allTerms}
          onToast={onToast}
        />
      )}

      {/* SECTION 3.5: SUPREME COURT UNITY OF PRECEDENT BANK */}
      {section === 'precedents' && (
        <UnityPrecedentsPanel scopeId={studyScopeId} onToast={onToast} />
      )}

      {/* SECTION 4: AI & PETITION ARCHIVE */}
      {section === 'archive' && (
        <div className="space-y-6">
          {!user ? (
            <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-8 text-center">
              <p className="text-sm text-[#5C6470] dark:text-[#A9B5C7]">
                برای مشاهده دادخواست‌ها و تحلیل‌های ذخیره‌شده، وارد حساب کاربری شوید.
              </p>
            </div>
          ) : (
            <>
              {/* Saved Petitions & Contract Clauses */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                  دادخواست‌ها و بندهای قراردادی ذخیره‌شده ({savedPetitions.length.toLocaleString('fa-IR')})
                </h3>
                {savedPetitions.length === 0 ? (
                  <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-6 text-center text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                    هنوز دادخواست یا بند قراردادی ذخیره نکرده‌اید. از تب «دادخواست» پیش‌نویس جدید بسازید.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {savedPetitions.map((pet) => (
                      <div
                        key={pet.petitionId}
                        className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                              {pet.documentType} · {pet.courtOrContext}
                            </div>
                            <h4 className="mt-1 font-display-legal text-lg font-bold text-[#13294B] dark:text-[#F5EFE4] truncate">
                              {pet.subjectTitle}
                            </h4>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await removePetitionDraft(pet.petitionId);
                              onToast('پیش‌نویس از بایگانی حذف شد.');
                            }}
                            aria-label="حذف پیش‌نویس"
                            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#8E95A0] hover:text-[#8A2C22]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <p className="text-xs leading-6 text-[#5C6470] dark:text-[#A9B5C7] line-clamp-4 whitespace-pre-line">
                          {pet.bodyText}
                        </p>

                        <div className="flex items-center gap-2 pt-2 border-t border-[#EFE9DE] dark:border-[#203049]">
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyTextToClipboard(`${pet.subjectTitle}\n\n${pet.bodyText}`);
                              if (ok) onToast('متن در حافظه کپی شد.');
                            }}
                            className="min-h-[40px] px-3 rounded-xl border border-[#E5DDD0] dark:border-[#243550] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1"
                          >
                            <Copy className="w-3.5 h-3.5 text-[#B48A3E]" />
                            <span>کپی</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadPetitionWordDoc({
                                title: pet.subjectTitle,
                                documentType: pet.documentType,
                                courtOrContext: pet.courtOrContext,
                                evidenceList: pet.evidenceList,
                                bodyText: pet.bodyText,
                                secondaryText: pet.secondaryText,
                                proceduralWarnings: pet.proceduralWarnings,
                              })
                            }
                            className="min-h-[40px] px-3 rounded-xl border border-[#E5DDD0] dark:border-[#243550] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5 text-[#B48A3E]" />
                            <span>Word</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const ok = printPetitionPdf({
                                title: pet.subjectTitle,
                                documentType: pet.documentType,
                                courtOrContext: pet.courtOrContext,
                                evidenceList: pet.evidenceList,
                                bodyText: pet.bodyText,
                                secondaryText: pet.secondaryText,
                                proceduralWarnings: pet.proceduralWarnings,
                              });
                              if (ok) onToast('پنجره چاپ / PDF باز شد.');
                            }}
                            className="min-h-[40px] px-3 rounded-xl border border-[#E5DDD0] dark:border-[#243550] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1"
                          >
                            <Printer className="w-3.5 h-3.5 text-[#B48A3E]" />
                            <span>چاپ / PDF</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Saved AI Term Analyses */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                  تحلیل‌های هوشمند ذخیره‌شده ({savedAnalyses.length.toLocaleString('fa-IR')})
                </h3>
                {savedAnalyses.length === 0 ? (
                  <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-6 text-center text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                    هنوز تحلیلی از دستیار هوشمند ذخیره نکرده‌اید.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {savedAnalyses.map((item) => (
                      <div
                        key={item.analysisId}
                        className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                              <Sparkles className="w-3.5 h-3.5 text-[#B48A3E] dark:text-[#D4A95A] shrink-0" />
                              <span>{item.branchLabel}</span>
                              {item.titleEn && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span dir="ltr" className="font-latin-legal italic text-[13px] truncate">
                                    {item.titleEn}
                                  </span>
                                </>
                              )}
                            </div>
                            <h3 className="mt-1 font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
                              {item.query}
                            </h3>
                          </div>

                          <button
                            type="button"
                            onClick={async () => {
                              await removeAiAnalysis(item.analysisId);
                              onToast('تحلیل از بایگانی حذف شد.');
                            }}
                            aria-label="حذف تحلیل"
                            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#8E95A0] hover:text-[#8A2C22] dark:hover:text-[#F4B4AE] hover:bg-[#FDF4F3] dark:hover:bg-[#2E1614] transition-colors shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <p className="text-sm leading-6 text-[#13294B] dark:text-[#F5EFE4]">{item.summary}</p>

                        {item.examples.length > 0 && (
                          <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-3 text-xs leading-6 text-[#13294B] dark:text-[#F5EFE4]">
                            <span className="font-semibold text-[#5C6470] dark:text-[#A9B5C7]">مثال: </span>
                            {item.examples[0]}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
