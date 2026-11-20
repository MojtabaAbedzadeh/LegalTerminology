import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  CheckSquare,
  Copy,
  Download,
  FilePlus2,
  FileText,
  FolderKanban,
  FolderPlus,
  Plus,
  Printer,
  Search,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CASE_STATUS_META,
  CaseDocumentItem,
  CaseStatus,
  createCaseFolder,
  createSampleCaseFolder,
  exportCasesBackupJson,
  LegalCaseFolder,
  loadCaseFolders,
  parseCasesBackupJson,
  saveCaseFolders,
} from '../lib/caseWorkspace';
import {
  copyTextToClipboard,
  downloadCaseDossierWordDoc,
  downloadPetitionWordDoc,
  printCaseDossierPdf,
  printPetitionPdf,
} from '../lib/exportUtils';
import {
  BRANCH_META,
  LegalBranch,
  SavedAiAnalysisRecord,
  SavedPetitionRecord,
} from '../types/legal';

interface CaseWorkspacePanelProps {
  scopeId: string;
  savedPetitions: SavedPetitionRecord[];
  savedAnalyses: SavedAiAnalysisRecord[];
  onToast: (msg: string) => void;
}

export const CaseWorkspacePanel: React.FC<CaseWorkspacePanelProps> = ({
  scopeId,
  savedPetitions,
  savedAnalyses,
  onToast,
}) => {
  const [folders, setFolders] = useState<LegalCaseFolder[]>(() => loadCaseFolders(scopeId));
  const [selectedId, setSelectedId] = useState<string | null>(() => loadCaseFolders(scopeId)[0]?.id ?? null);
  const [statusFilter, setStatusFilter] = useState<'all' | CaseStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Create new case modal/form toggle
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newCaseNumber, setNewCaseNumber] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newClientName, setNewClientName] = useState('');
  const [newOpposingParty, setNewOpposingParty] = useState('');
  const [newCourtBranch, setNewCourtBranch] = useState('دادگاه عمومی حقوقی');
  const [newBranch, setNewBranch] = useState<LegalBranch>('civil');
  const [newHearingDate, setNewHearingDate] = useState('');
  const [newSummaryNote, setNewSummaryNote] = useState('');

  // Add Task state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDueFa, setTaskDueFa] = useState('');

  // Add Note / Attach Cloud Doc state
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [showCloudAttach, setShowCloudAttach] = useState(false);

  // Inline edit summary/hearing
  const [editingMeta, setEditingMeta] = useState(false);
  const [editHearing, setEditHearing] = useState('');
  const [editCourt, setEditCourt] = useState('');
  const [editSummary, setEditSummary] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const loaded = loadCaseFolders(scopeId);
    setFolders(loaded);
    setSelectedId((prev) => (loaded.some((f) => f.id === prev) ? prev : loaded[0]?.id ?? null));
  }, [scopeId]);

  const persist = (next: LegalCaseFolder[]) => {
    setFolders(next);
    saveCaseFolders(scopeId, next);
  };

  const filteredFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return folders.filter((f) => {
      if (statusFilter !== 'all' && f.status !== statusFilter) return false;
      if (!q) return true;
      return `${f.caseNumber} ${f.title} ${f.clientName} ${f.opposingParty} ${f.courtBranch}`
        .toLowerCase()
        .includes(q);
    });
  }, [folders, statusFilter, searchQuery]);

  const selectedFolder = useMemo(
    () => folders.find((f) => f.id === selectedId) ?? filteredFolders[0] ?? null,
    [folders, selectedId, filteredFolders]
  );

  const handleCreateCase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      onToast('لطفاً عنوان پرونده را وارد کنید.');
      return;
    }
    const next = createCaseFolder(scopeId, {
      caseNumber: newCaseNumber,
      title: newTitle,
      clientName: newClientName,
      opposingParty: newOpposingParty,
      courtBranch: newCourtBranch,
      branch: newBranch,
      nextHearingDateFa: newHearingDate,
      summaryNote: newSummaryNote,
    });
    setFolders(next);
    setSelectedId(next[0]?.id ?? null);
    setShowCreateForm(false);
    setNewCaseNumber('');
    setNewTitle('');
    setNewClientName('');
    setNewOpposingParty('');
    setNewCourtBranch('دادگاه عمومی حقوقی');
    setNewHearingDate('');
    setNewSummaryNote('');
    onToast('پوشه پرونده جدید ایجاد شد.');
  };

  const handleCreateSample = () => {
    const next = createSampleCaseFolder(scopeId);
    setFolders(next);
    setSelectedId(next[0]?.id ?? null);
    onToast('یک پرونده نمونه با چک‌لیست و یادداشت ایجاد شد.');
  };

  const updateSelected = (updater: (folder: LegalCaseFolder) => LegalCaseFolder) => {
    if (!selectedFolder) return;
    const now = Date.now();
    const next = folders.map((f) =>
      f.id === selectedFolder.id ? { ...updater(f), updatedAt: now } : f
    );
    persist(next);
  };

  const handleDeleteFolder = (folderId: string) => {
    const next = folders.filter((f) => f.id !== folderId);
    persist(next);
    if (selectedId === folderId) {
      setSelectedId(next[0]?.id ?? null);
    }
    onToast('پوشه پرونده حذف شد.');
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !selectedFolder) return;
    const now = Date.now();
    updateSelected((f) => ({
      ...f,
      tasks: [
        {
          id: `task-${now}`,
          title: taskTitle.trim(),
          dueDateFa: taskDueFa.trim() || undefined,
          done: false,
          createdAt: now,
        },
        ...f.tasks,
      ],
    }));
    setTaskTitle('');
    setTaskDueFa('');
    onToast('اقدام جدید به پرونده اضافه شد.');
  };

  const handleAddManualNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteBody.trim() || !selectedFolder) return;
    const now = Date.now();
    const newDoc: CaseDocumentItem = {
      id: `doc-${now}`,
      kind: 'note',
      title: noteTitle.trim(),
      subtitle: 'یادداشت / صورتجلسه پرونده',
      bodyText: noteBody.trim(),
      createdAt: now,
    };
    updateSelected((f) => ({
      ...f,
      documents: [newDoc, ...f.documents],
    }));
    setNoteTitle('');
    setNoteBody('');
    setShowNoteForm(false);
    onToast('یادداشت در پوشه پرونده ذخیره شد.');
  };

  const handleAttachPetition = (pet: SavedPetitionRecord) => {
    if (!selectedFolder) return;
    const now = Date.now();
    updateSelected((f) => ({
      ...f,
      documents: [
        {
          id: `doc-pet-${now}-${Math.random().toString(36).slice(2, 5)}`,
          kind: pet.kind,
          title: pet.subjectTitle,
          subtitle: `${pet.documentType} · ${pet.courtOrContext}`,
          bodyText: pet.bodyText,
          secondaryText: pet.secondaryText || undefined,
          createdAt: now,
        },
        ...f.documents,
      ],
    }));
    onToast(`«${pet.subjectTitle}» به پرونده پیوست شد.`);
  };

  const handleAttachAnalysis = (item: SavedAiAnalysisRecord) => {
    if (!selectedFolder) return;
    const now = Date.now();
    const body = [
      item.summary,
      item.legalBasis ? `مبنای قانونی: ${item.legalBasis}` : '',
      item.examples.length > 0 ? `مثال‌ها:\n- ${item.examples.join('\n- ')}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    updateSelected((f) => ({
      ...f,
      documents: [
        {
          id: `doc-ai-${now}-${Math.random().toString(36).slice(2, 5)}`,
          kind: 'analysis',
          title: item.query,
          subtitle: `تحلیل هوشمند · ${item.branchLabel}`,
          bodyText: body,
          createdAt: now,
        },
        ...f.documents,
      ],
    }));
    onToast(`تحلیل «${item.query}» به پرونده پیوست شد.`);
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseCasesBackupJson(text);
      if (!imported || imported.length === 0) {
        onToast('فایل پشتیبان معتبر نیست یا پرونده‌ای در آن یافت نشد.');
        return;
      }
      const existingIds = new Set(folders.map((f) => f.id));
      const merged = [
        ...imported.filter((f) => !existingIds.has(f.id)),
        ...folders,
      ];
      persist(merged);
      setSelectedId(merged[0]?.id ?? null);
      onToast(`${imported.length.toLocaleString('fa-IR')} پرونده با موفقیت بازیابی شد.`);
    } catch {
      onToast('خطا در خواندن فایل پشتیبان.');
    }
  };

  const startEditMeta = () => {
    if (!selectedFolder) return;
    setEditHearing(selectedFolder.nextHearingDateFa);
    setEditCourt(selectedFolder.courtBranch);
    setEditSummary(selectedFolder.summaryNote);
    setEditingMeta(true);
  };

  const saveEditMeta = () => {
    updateSelected((f) => ({
      ...f,
      nextHearingDateFa: editHearing.trim(),
      courtBranch: editCourt.trim() || f.courtBranch,
      summaryNote: editSummary.trim(),
    }));
    setEditingMeta(false);
    onToast('مشخصات و خلاصه پرونده به‌روزرسانی شد.');
  };

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="font-display-legal text-xl sm:text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-2">
            <FolderKanban className="w-5 h-5 text-[#B48A3E]" />
            <span>فضای کار و پوشه‌بندی پرونده‌ها</span>
          </h2>
          <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
            سازماندهی پرونده‌های موکلین، چک‌لیست مواعد، پیوست اوراق و خروجی کامل Word / PDF رسمی A4 (ذخیره آفلاین + پشتیبان JSON)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="min-h-[42px] px-4 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            <span>پرونده جدید</span>
          </button>

          {folders.length > 0 && (
            <button
              type="button"
              onClick={() => {
                exportCasesBackupJson(folders);
                onToast('فایل پشتیبان JSON پرونده‌ها دانلود شد.');
              }}
              className="min-h-[42px] px-3.5 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#B48A3E]" />
              <span>پشتیبان JSON</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[42px] px-3.5 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-[#B48A3E]" />
            <span>بازیابی</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportBackup(e)}
            className="hidden"
          />
        </div>
      </div>

      {/* Create Case Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateCase}
          className="bg-white dark:bg-[#132238] border border-[#B48A3E]/60 rounded-3xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display-legal text-lg font-bold text-[#13294B] dark:text-[#F5EFE4]">
              تشکیل پوشه پرونده جدید
            </h3>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-xs text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B]"
            >
              انصراف
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                عنوان پرونده / موضوع دعوا
              </label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="مثلاً: مطالبه وجه چک و تأمین خواسته — پرونده شرکت آلفا"
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-sm text-[#13294B] dark:text-[#F5EFE4]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                شماره کلاسه / بایگانی
              </label>
              <input
                type="text"
                value={newCaseNumber}
                onChange={(e) => setNewCaseNumber(e.target.value)}
                placeholder="مثلاً: ۱۴۰۴/۲۱۴/ح"
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-sm text-[#13294B] dark:text-[#F5EFE4]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                موکل / خواهان
              </label>
              <input
                type="text"
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                placeholder="نام موکل"
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                طرف مقابل / خوانده
              </label>
              <input
                type="text"
                value={newOpposingParty}
                onChange={(e) => setNewOpposingParty(e.target.value)}
                placeholder="نام طرف مقابل"
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                مرجع و شعبه
              </label>
              <input
                type="text"
                value={newCourtBranch}
                onChange={(e) => setNewCourtBranch(e.target.value)}
                placeholder="شعبه و دادگاه"
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                گرایش حقوقی
              </label>
              <select
                value={newBranch}
                onChange={(e) => setNewBranch(e.target.value as LegalBranch)}
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
              >
                {(Object.keys(BRANCH_META) as LegalBranch[]).map((b) => (
                  <option key={b} value={b}>
                    {BRANCH_META[b].labelFa}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                تاریخ جلسه یا موعد بعدی (شمسی)
              </label>
              <input
                type="text"
                value={newHearingDate}
                onChange={(e) => setNewHearingDate(e.target.value)}
                placeholder="مثلاً: ۱۴۰۴/۰۴/۱۲"
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
              />
            </div>
            <div className="sm:col-span-2 space-y-1">
              <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                خلاصه پرونده و استراتژی دفاع (اختیاری)
              </label>
              <input
                type="text"
                value={newSummaryNote}
                onChange={(e) => setNewSummaryNote(e.target.value)}
                placeholder="نکات کلیدی پرونده، مستندات اصلی یا استراتژی حقوقی..."
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[44px] px-6 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-semibold"
            >
              ثبت پوشه پرونده
            </button>
          </div>
        </form>
      )}

      {/* Empty State */}
      {folders.length === 0 ? (
        <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] mx-auto flex items-center justify-center text-[#B48A3E]">
            <FolderKanban className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
              هنوز پوشه پرونده‌ای تشکیل نداده‌اید
            </h3>
            <p className="text-sm text-[#5C6470] dark:text-[#A9B5C7] max-w-md mx-auto leading-relaxed">
              برای هر پرونده یک پوشه مجزا بسازید تا لوایح، دادخواست‌ها، تحلیل‌های هوشمند، چک‌لیست مواعد و خروجی چاپی A4 آن را یکجا مدیریت کنید.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="min-h-[46px] px-5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-semibold flex items-center gap-1.5"
            >
              <FolderPlus className="w-4 h-4" />
              <span>ایجاد اولین پرونده</span>
            </button>
            <button
              type="button"
              onClick={handleCreateSample}
              className="min-h-[46px] px-5 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E]"
            >
              بارگذاری یک پرونده نمونه برای مشاهده ساختار
            </button>
          </div>
        </div>
      ) : (
        <div className="lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start space-y-5 lg:space-y-0">
          {/* Case List Sidebar */}
          <div className="lg:col-span-4 space-y-3">
            <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-4 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#8E95A0] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جستجوی پرونده، موکل یا کلاسه..."
                  className="w-full min-h-[42px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] pr-9 pl-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
                />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'all', label: 'همه' },
                    { id: 'active', label: 'جاری' },
                    { id: 'waiting', label: 'منتظر موعد' },
                    { id: 'closed', label: 'مختومه' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    className={`min-h-[36px] px-3 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                      statusFilter === st.id
                        ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424]'
                        : 'bg-[#FAF7F0] dark:bg-[#0F1C30] text-[#5C6470] dark:text-[#A9B5C7]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2 max-h-[520px] overflow-y-auto pl-0.5">
                {filteredFolders.map((folder) => {
                  const active = selectedFolder?.id === folder.id;
                  const openTasks = folder.tasks.filter((t) => !t.done).length;
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(folder.id);
                        setEditingMeta(false);
                        setShowNoteForm(false);
                        setShowCloudAttach(false);
                      }}
                      className={`w-full text-right p-3.5 rounded-2xl border transition-colors space-y-1.5 ${
                        active
                          ? 'bg-[#FAF7F0] dark:bg-[#0F1C30] border-[#B48A3E]'
                          : 'bg-white dark:bg-[#132238] border-[#E5DDD0] dark:border-[#243550] hover:border-[#B48A3E]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                        <span className="font-semibold text-[#B48A3E] dark:text-[#D4A95A]">
                          کلاسه {folder.caseNumber}
                        </span>
                        <span>{CASE_STATUS_META[folder.status].labelFa}</span>
                      </div>
                      <div className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4] line-clamp-2 leading-5">
                        {folder.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                        <span>{folder.clientName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{folder.documents.length.toLocaleString('fa-IR')} سند</span>
                        {openTasks > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{openTasks.toLocaleString('fa-IR')} اقدام باز</span>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Active Case Dossier Details */}
          {selectedFolder && (
            <div className="lg:col-span-8 space-y-5">
              {/* Case Header & Exports */}
              <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                      <span className="font-bold text-[#B48A3E] dark:text-[#D4A95A]">
                        کلاسه {selectedFolder.caseNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{BRANCH_META[selectedFolder.branch]?.labelFa}</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedFolder.courtBranch}</span>
                    </div>
                    <h3 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
                      {selectedFolder.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={selectedFolder.status}
                      onChange={(e) => {
                        const nextStatus = e.target.value as CaseStatus;
                        updateSelected((f) => ({ ...f, status: nextStatus }));
                        onToast(`وضعیت پرونده به «${CASE_STATUS_META[nextStatus].labelFa}» تغییر یافت.`);
                      }}
                      aria-label="وضعیت پرونده"
                      className="min-h-[40px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-2.5 text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]"
                    >
                      {(Object.keys(CASE_STATUS_META) as CaseStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {CASE_STATUS_META[st].labelFa}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => handleDeleteFolder(selectedFolder.id)}
                      aria-label="حذف پرونده"
                      className="min-h-[40px] min-w-[40px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] flex items-center justify-center text-[#8E95A0] hover:text-[#8A2C22] hover:border-[#C95C50]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Parties & Next Hearing Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] p-3">
                    <div className="text-[#5C6470] dark:text-[#A9B5C7]">موکل / خواهان</div>
                    <div className="font-semibold text-[#13294B] dark:text-[#F5EFE4] mt-0.5">
                      {selectedFolder.clientName}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] p-3">
                    <div className="text-[#5C6470] dark:text-[#A9B5C7]">طرف مقابل / خوانده</div>
                    <div className="font-semibold text-[#13294B] dark:text-[#F5EFE4] mt-0.5">
                      {selectedFolder.opposingParty}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#FBF5E8] dark:bg-[#231D11] border border-[#D8C39A] dark:border-[#6B5427] p-3">
                    <div className="text-[#6E5119] dark:text-[#E8C884] flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>موعد / جلسه بعدی</span>
                    </div>
                    <div className="font-bold text-[#6E5119] dark:text-[#E8C884] mt-0.5 tabular-nums">
                      {selectedFolder.nextHearingDateFa || 'ثبت نشده'}
                    </div>
                  </div>
                </div>

                {/* Strategy / Summary Note */}
                {editingMeta ? (
                  <div className="space-y-3 pt-2 border-t border-[#EFE9DE] dark:border-[#203049]">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={editCourt}
                        onChange={(e) => setEditCourt(e.target.value)}
                        placeholder="مرجع و شعبه رسیدگی"
                        className="min-h-[42px] rounded-xl border border-[#B48A3E] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
                      />
                      <input
                        type="text"
                        value={editHearing}
                        onChange={(e) => setEditHearing(e.target.value)}
                        placeholder="موعد بعدی (مثلاً ۱۴۰۴/۰۵/۲۰)"
                        className="min-h-[42px] rounded-xl border border-[#B48A3E] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
                      />
                    </div>
                    <textarea
                      rows={3}
                      value={editSummary}
                      onChange={(e) => setEditSummary(e.target.value)}
                      placeholder="خلاصه وضعیت و استراتژی حقوقی پرونده..."
                      className="w-full rounded-xl border border-[#B48A3E] bg-[#FAF7F0] dark:bg-[#0F1C30] p-3 text-xs leading-6 text-[#13294B] dark:text-[#F5EFE4]"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={saveEditMeta}
                        className="min-h-[38px] px-4 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-semibold"
                      >
                        ذخیره تغییرات
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingMeta(false)}
                        className="min-h-[38px] px-4 rounded-xl border border-[#E5DDD0] dark:border-[#243550] text-xs text-[#5C6470]"
                      >
                        انصراف
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3 text-xs leading-6 text-[#5C6470] dark:text-[#A9B5C7]">
                    <p className="flex-1">
                      <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4] ml-1">
                        خلاصه و استراتژی:
                      </span>
                      {selectedFolder.summaryNote || 'توضیحی ثبت نشده است.'}
                    </p>
                    <button
                      type="button"
                      onClick={startEditMeta}
                      className="text-[#B48A3E] dark:text-[#D4A95A] font-medium hover:underline whitespace-nowrap shrink-0"
                    >
                      ویرایش مشخصات
                    </button>
                  </div>
                )}

                {/* Dossier Export Buttons */}
                <div className="pt-3 border-t border-[#EFE9DE] dark:border-[#203049] flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      downloadCaseDossierWordDoc(selectedFolder);
                      onToast('فایل Word کامل پرونده دانلود شد.');
                    }}
                    className="min-h-[42px] px-4 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 text-[#B48A3E]" />
                    <span>خروجی کامل پرونده (Word)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const ok = printCaseDossierPdf(selectedFolder);
                      if (ok) onToast('پنجره چاپ / ذخیره PDF رسمی A4 باز شد.');
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Printer className="w-4 h-4" />
                    <span>چاپ / ذخیره PDF رسمی (A4)</span>
                  </button>
                </div>
              </div>

              {/* Tasks & Deadlines Card */}
              <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#13294B] dark:text-[#F5EFE4]">
                    چک‌لیست اقدامات و مواعد پرونده ({selectedFolder.tasks.length.toLocaleString('fa-IR')})
                  </h4>
                </div>

                <form onSubmit={handleAddTask} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="اقدام جدید (مثلاً: پرداخت هزینه کارشناسی، ثبت لایحه دفاعیه...)"
                    className="flex-1 min-h-[42px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
                  />
                  <input
                    type="text"
                    value={taskDueFa}
                    onChange={(e) => setTaskDueFa(e.target.value)}
                    placeholder="موعد شمسی (اختیاری)"
                    className="sm:w-36 min-h-[42px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>افزودن</span>
                  </button>
                </form>

                {selectedFolder.tasks.length === 0 ? (
                  <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                    هنوز اقدامی برای این پرونده ثبت نشده است.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedFolder.tasks.map((task) => (
                      <div
                        key={task.id}
                        className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            updateSelected((f) => ({
                              ...f,
                              tasks: f.tasks.map((t) =>
                                t.id === task.id ? { ...t, done: !t.done } : t
                              ),
                            }))
                          }
                          className="flex items-center gap-2.5 text-right flex-1 min-w-0"
                        >
                          {task.done ? (
                            <CheckSquare className="w-4 h-4 text-[#1F7A45] dark:text-[#7AD99E] shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-[#8E95A0] shrink-0" />
                          )}
                          <span
                            className={`text-xs leading-5 ${
                              task.done
                                ? 'line-through text-[#8E95A0]'
                                : 'text-[#13294B] dark:text-[#F5EFE4] font-medium'
                            }`}
                          >
                            {task.title}
                          </span>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          {task.dueDateFa && (
                            <span className="text-[11px] text-[#B48A3E] dark:text-[#D4A95A] tabular-nums">
                              {task.dueDateFa}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              updateSelected((f) => ({
                                ...f,
                                tasks: f.tasks.filter((t) => t.id !== task.id),
                              }))
                            }
                            aria-label="حذف اقدام"
                            className="p-1.5 text-[#8E95A0] hover:text-[#8A2C22]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Attached Documents & Briefs */}
              <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#13294B] dark:text-[#F5EFE4]">
                    اوراق، لوایح و یادداشت‌های پیوست ({selectedFolder.documents.length.toLocaleString('fa-IR')})
                  </h4>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowNoteForm((v) => !v);
                        setShowCloudAttach(false);
                      }}
                      className="min-h-[38px] px-3 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <FilePlus2 className="w-3.5 h-3.5 text-[#B48A3E]" />
                      <span>یادداشت / صورتجلسه</span>
                    </button>
                    {(savedPetitions.length > 0 || savedAnalyses.length > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowCloudAttach((v) => !v);
                          setShowNoteForm(false);
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-[#B48A3E]/60 bg-[#FBF5E8] dark:bg-[#231D11] text-xs font-medium text-[#6E5119] dark:text-[#E8C884] flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>پیوست از بایگانی ابری</span>
                      </button>
                    )}
                  </div>
                </div>

                {showNoteForm && (
                  <form
                    onSubmit={handleAddManualNote}
                    className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#B48A3E]/60 p-4 space-y-3"
                  >
                    <input
                      type="text"
                      required
                      value={noteTitle}
                      onChange={(e) => setNoteTitle(e.target.value)}
                      placeholder="عنوان یادداشت یا صورتجلسه (مثلاً: خلاصه جلسه رسیدگی اول)"
                      className="w-full min-h-[40px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
                    />
                    <textarea
                      rows={4}
                      required
                      value={noteBody}
                      onChange={(e) => setNoteBody(e.target.value)}
                      placeholder="متن یادداشت، اظهارات طرفین، شماره ابلاغیه یا نکات لایحه..."
                      className="w-full rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] p-3 text-xs leading-6 text-[#13294B] dark:text-[#F5EFE4]"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        className="min-h-[38px] px-4 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-semibold"
                      >
                        ذخیره در پرونده
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowNoteForm(false)}
                        className="min-h-[38px] px-3 text-xs text-[#5C6470]"
                      >
                        انصراف
                      </button>
                    </div>
                  </form>
                )}

                {showCloudAttach && (
                  <div className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] p-4 space-y-3">
                    <div className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4]">
                      انتخاب سند از بایگانی ابری برای پیوست به این پرونده:
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                      {savedPetitions.map((pet) => (
                        <button
                          key={pet.petitionId}
                          type="button"
                          onClick={() => handleAttachPetition(pet)}
                          className="text-right p-3 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] hover:border-[#B48A3E] space-y-0.5"
                        >
                          <div className="text-[11px] text-[#B48A3E]">{pet.documentType}</div>
                          <div className="text-xs font-semibold text-[#13294B] dark:text-[#F5EFE4] truncate">
                            {pet.subjectTitle}
                          </div>
                        </button>
                      ))}
                      {savedAnalyses.map((an) => (
                        <button
                          key={an.analysisId}
                          type="button"
                          onClick={() => handleAttachAnalysis(an)}
                          className="text-right p-3 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] hover:border-[#B48A3E] space-y-0.5"
                        >
                          <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
                            تحلیل هوشمند · {an.branchLabel}
                          </div>
                          <div className="text-xs font-semibold text-[#13294B] dark:text-[#F5EFE4] truncate">
                            {an.query}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedFolder.documents.length === 0 ? (
                  <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                    سندی در این پرونده پیوست نشده است. می‌توانید یادداشت جدید بنویسید یا از بخش «تنظیم دادخواست» و «بایگانی ابری» اوراق را به این پوشه اضافه کنید.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedFolder.documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] p-4 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            {doc.subtitle && (
                              <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
                                {doc.subtitle}
                              </div>
                            )}
                            <h5 className="text-sm font-bold text-[#13294B] dark:text-[#F5EFE4]">
                              {doc.title}
                            </h5>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateSelected((f) => ({
                                ...f,
                                documents: f.documents.filter((d) => d.id !== doc.id),
                              }))
                            }
                            aria-label="حذف سند پیوست"
                            className="p-1.5 text-[#8E95A0] hover:text-[#8A2C22]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <p className="text-xs leading-6 text-[#13294B] dark:text-[#E1E7F0] whitespace-pre-line line-clamp-5">
                          {doc.bodyText}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E5DDD0] dark:border-[#243550]">
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyTextToClipboard(`${doc.title}\n\n${doc.bodyText}`);
                              if (ok) onToast('متن سند کپی شد.');
                            }}
                            className="min-h-[36px] px-3 rounded-lg border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] text-[11px] font-medium text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3 text-[#B48A3E]" />
                            <span>کپی</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              downloadPetitionWordDoc({
                                title: doc.title,
                                documentType: doc.subtitle || 'سند پرونده',
                                courtOrContext: `${selectedFolder.courtBranch} (کلاسه ${selectedFolder.caseNumber})`,
                                bodyText: doc.bodyText,
                                secondaryText: doc.secondaryText,
                              });
                              onToast('فایل Word سند دانلود شد.');
                            }}
                            className="min-h-[36px] px-3 rounded-lg border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] text-[11px] font-medium text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1"
                          >
                            <Download className="w-3 h-3 text-[#B48A3E]" />
                            <span>Word</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const ok = printPetitionPdf({
                                title: doc.title,
                                documentType: doc.subtitle || 'سند پرونده',
                                courtOrContext: `${selectedFolder.courtBranch} (کلاسه ${selectedFolder.caseNumber})`,
                                bodyText: doc.bodyText,
                                secondaryText: doc.secondaryText,
                              });
                              if (ok) onToast('پنجره چاپ / PDF سند باز شد.');
                            }}
                            className="min-h-[36px] px-3 rounded-lg border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] text-[11px] font-medium text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-1"
                          >
                            <Printer className="w-3 h-3 text-[#B48A3E]" />
                            <span>چاپ / PDF</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
