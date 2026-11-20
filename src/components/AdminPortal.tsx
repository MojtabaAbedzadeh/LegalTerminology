import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Check,
  CloudUpload,
  CreditCard,
  Crown,
  Database,
  Download,
  FileSignature,
  Gift,
  KeyRound,
  LayoutDashboard,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { AdminAiProvidersSection } from './AdminAiProvidersSection';
import { AdminGrowthSection } from './AdminGrowthSection';
import { useFirebase } from '../context/FirebaseContext';
import { LEGAL_TERMS } from '../data/legalTerms';
import { ThemeMode } from '../hooks/useTheme';
import { toSafeDocId } from '../lib/firebase';
import { parseImportedTermsText } from '../lib/glossaryDb';
import { downloadLegalTermsJson, downloadLegalTermsSql } from '../lib/sqlExport';
import {
  AccountPlan,
  AiUsageLogRecord,
  BRANCH_META,
  LegalBranch,
  LegalTerm,
  UserProfileRecord,
} from '../types/legal';

interface AdminPortalProps {
  theme: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  onExitAdmin: () => void;
  onToast: (msg: string) => void;
}

type AdminSection = 'overview' | 'users' | 'orders' | 'growth' | 'ai-providers' | 'glossary' | 'logs';

const FEATURE_LABELS: Record<AiUsageLogRecord['feature'], string> = {
  analyze: 'تحلیل اصطلاح',
  compare: 'مقایسه تطبیقی',
  petition: 'تنظیم دادخواست/لایحه',
  clause: 'تنظیم بند قراردادی',
};

const TARGET_PLAN_LABELS: Record<string, string> = {
  pro: 'اشتراک حرفه‌ای (Pro)',
  credit_pack: 'بسته اعتباری',
  team: 'بسته سازمانی / دفاتر',
};

export const AdminPortal: React.FC<AdminPortalProps> = ({
  theme,
  onChangeTheme,
  onExitAdmin,
  onToast,
}) => {
  const {
    backendMode,
    user,
    adminUsers,
    adminUpgradeRequests,
    adminUsageLogs,
    cloudTerms,
    allTerms,
    cloudTermsLoading,
    refreshCloudTerms,
    adminBulkImportTerms,
    adminDeleteCloudTerm,
    adminUpdateUserSubscription,
    adminResolveUpgradeRequest,
  } = useFirebase();

  const [section, setSection] = useState<AdminSection>('overview');
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState<'all' | AccountPlan>('all');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [logFeatureFilter, setLogFeatureFilter] = useState<'all' | AiUsageLogRecord['feature']>('all');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [busyReqId, setBusyReqId] = useState<string | null>(null);

  // Glossary Management State
  const [syncProgress, setSyncProgress] = useState<{ done: number; total: number } | null>(null);
  const [importText, setImportText] = useState('');
  const [importStageTag, setImportStageTag] = useState('stage-2');
  const [importError, setImportError] = useState<string | null>(null);
  const [cloudSearch, setCloudSearch] = useState('');
  const [deletingTermId, setDeletingTermId] = useState<string | null>(null);

  // Single-term create form
  const [newTitleFa, setNewTitleFa] = useState('');
  const [newTitleEn, setNewTitleEn] = useState('');
  const [newBranch, setNewBranch] = useState<LegalBranch>('civil');
  const [newSubBranch, setNewSubBranch] = useState('');
  const [newDefinitionFa, setNewDefinitionFa] = useState('');
  const [newLegalBasis, setNewLegalBasis] = useState('');
  const [newExampleFa, setNewExampleFa] = useState('');
  const [isSavingSingle, setIsSavingSingle] = useState(false);

  const pendingRequests = useMemo(
    () => adminUpgradeRequests.filter((r) => r.status === 'pending'),
    [adminUpgradeRequests]
  );

  const stats = useMemo(() => {
    const totalUsers = adminUsers.length;
    const proUsers = adminUsers.filter((u) => u.plan === 'pro').length;
    const freeUsers = totalUsers - proUsers;
    const totalRemaining = adminUsers.reduce((acc, u) => acc + (u.creditsRemaining ?? 0), 0);
    const totalUsed = adminUsers.reduce((acc, u) => acc + (u.creditsUsed ?? 0), 0);
    const approvedRevenue = adminUpgradeRequests
      .filter((r) => r.status === 'approved')
      .reduce((acc, r) => acc + (r.amountToman ?? 0), 0);
    return {
      totalUsers,
      proUsers,
      freeUsers,
      totalRemaining,
      totalUsed,
      pendingCount: pendingRequests.length,
      approvedRevenue,
    };
  }, [adminUsers, adminUpgradeRequests, pendingRequests.length]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return adminUsers.filter((u) => {
      if (planFilter !== 'all' && u.plan !== planFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [adminUsers, search, planFilter]);

  const filteredOrders = useMemo(() => {
    if (orderStatusFilter === 'all') return adminUpgradeRequests;
    return adminUpgradeRequests.filter((r) => r.status === orderStatusFilter);
  }, [adminUpgradeRequests, orderStatusFilter]);

  const filteredLogs = useMemo(() => {
    if (logFeatureFilter === 'all') return adminUsageLogs;
    return adminUsageLogs.filter((l) => l.feature === logFeatureFilter);
  }, [adminUsageLogs, logFeatureFilter]);

  const handleQuickCredit = async (u: UserProfileRecord, delta: number) => {
    setBusyUid(u.uid);
    try {
      await adminUpdateUserSubscription(u.uid, {
        plan: u.plan ?? 'free',
        creditsRemaining: Math.max(0, (u.creditsRemaining ?? 0) + delta),
        subscriptionStatus: u.subscriptionStatus ?? 'active',
      });
      onToast(`${delta.toLocaleString('fa-IR')} اعتبار به حساب ${u.displayName} افزوده شد.`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleTogglePlan = async (u: UserProfileRecord) => {
    setBusyUid(u.uid);
    const nextPlan: AccountPlan = u.plan === 'pro' ? 'free' : 'pro';
    try {
      await adminUpdateUserSubscription(u.uid, {
        plan: nextPlan,
        creditsRemaining:
          nextPlan === 'pro' && (u.creditsRemaining ?? 0) < 200
            ? 200
            : u.creditsRemaining ?? 10,
        subscriptionStatus: 'active',
      });
      onToast(`نوع حساب ${u.displayName} به ${nextPlan === 'pro' ? 'پرو' : 'رایگان'} تغییر یافت.`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleStatus = async (u: UserProfileRecord) => {
    setBusyUid(u.uid);
    const nextStatus = u.subscriptionStatus === 'active' ? 'expired' : 'active';
    try {
      await adminUpdateUserSubscription(u.uid, {
        plan: u.plan ?? 'free',
        creditsRemaining: u.creditsRemaining ?? 0,
        subscriptionStatus: nextStatus,
      });
      onToast(`وضعیت اشتراک ${u.displayName} تغییر یافت.`);
    } finally {
      setBusyUid(null);
    }
  };

  const parsedImportPreview = useMemo(() => {
    if (!importText.trim()) return { items: [] as LegalTerm[], error: null as string | null };
    try {
      const items = parseImportedTermsText(importText);
      return { items, error: items.length === 0 ? 'فرمت متن یا ستون‌ها معتبر نیست.' : null };
    } catch {
      return { items: [] as LegalTerm[], error: 'ساختار JSON یا CSV قابل خواندن نیست.' };
    }
  }, [importText]);

  const branchDistribution = useMemo(() => {
    const counts: Record<LegalBranch, number> = {
      civil: 0,
      criminal: 0,
      commercial: 0,
      procedure: 0,
      public: 0,
    };
    for (const term of allTerms) {
      counts[term.branch] = (counts[term.branch] ?? 0) + 1;
    }
    return counts;
  }, [allTerms]);

  const filteredCloudTerms = useMemo(() => {
    const q = cloudSearch.trim().toLowerCase();
    if (!q) return cloudTerms;
    return cloudTerms.filter(
      (t) =>
        t.titleFa.toLowerCase().includes(q) ||
        t.titleEn.toLowerCase().includes(q) ||
        t.legalBasis.toLowerCase().includes(q)
    );
  }, [cloudTerms, cloudSearch]);

  const handleSyncStage1ToCloud = async () => {
    if (syncProgress) return;
    setSyncProgress({ done: 0, total: LEGAL_TERMS.length });
    try {
      const res = await adminBulkImportTerms(LEGAL_TERMS, 'stage-1', (done, total) => {
        setSyncProgress({ done, total });
      });
      onToast(
        `${res.imported.toLocaleString('fa-IR')} واژه مراحل اول تا دهم با موفقیت در دیتابیس ابری همگام‌سازی شد.`
      );
    } finally {
      setSyncProgress(null);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      setImportText(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      setImportError('خواندن فایل با خطا مواجه شد.');
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleBulkImportSubmit = async () => {
    if (parsedImportPreview.items.length === 0) {
      setImportError(parsedImportPreview.error ?? 'ابتدا فایل JSON/CSV بارگذاری یا متن را وارد کنید.');
      return;
    }
    setImportError(null);
    setSyncProgress({ done: 0, total: parsedImportPreview.items.length });
    try {
      const res = await adminBulkImportTerms(
        parsedImportPreview.items,
        importStageTag.trim() || 'custom-import',
        (done, total) => setSyncProgress({ done, total })
      );
      onToast(`${res.imported.toLocaleString('fa-IR')} واژه جدید وارد دیتابیس ابری شد.`);
      setImportText('');
    } finally {
      setSyncProgress(null);
    }
  };

  const handleCreateSingleTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitleFa.trim() || !newDefinitionFa.trim()) {
      onToast('عنوان فارسی و تعریف حقوقی الزامی است.');
      return;
    }
    setIsSavingSingle(true);
    try {
      const item: LegalTerm = {
        id: toSafeDocId('term', newTitleFa.trim()),
        titleFa: newTitleFa.trim(),
        titleEn: newTitleEn.trim() || 'Legal Term',
        branch: newBranch,
        subBranch: newSubBranch.trim() || undefined,
        definitionFa: newDefinitionFa.trim(),
        legalBasis: newLegalBasis.trim() || 'قوانین و مقررات موضوعه ایران',
        exampleFa: newExampleFa.trim(),
        relatedIds: [],
        stageTag: 'manual',
      };
      const res = await adminBulkImportTerms([item], 'manual');
      if (res.imported > 0) {
        onToast(`واژه «${item.titleFa}» در دیتابیس ابری ثبت شد.`);
        setNewTitleFa('');
        setNewTitleEn('');
        setNewSubBranch('');
        setNewDefinitionFa('');
        setNewLegalBasis('');
        setNewExampleFa('');
      }
    } finally {
      setIsSavingSingle(false);
    }
  };

  const navItems: {
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeCount?: number;
  }[] = [
    { id: 'overview', label: 'نمای کلی', icon: LayoutDashboard },
    { id: 'users', label: 'کاربران و اعتبارها', icon: Users },
    { id: 'orders', label: 'سفارشات و ارتقا', icon: CreditCard, badgeCount: stats.pendingCount },
    { id: 'growth', label: 'تخفیف‌ها و دعوت دوستان', icon: Gift },
    { id: 'ai-providers', label: 'کلیدهای هوش مصنوعی', icon: KeyRound },
    { id: 'glossary', label: 'واژگان و دیتابیس', icon: Database, badgeCount: allTerms.length },
    { id: 'logs', label: 'گزارش مصرف AI', icon: Activity },
  ];

  return (
    <div
      dir="rtl"
      className="min-h-dvh bg-[#F4F0E8] dark:bg-[#08101E] text-[#13294B] dark:text-[#F5EFE4] flex flex-col transition-colors"
    >
      {/* Dedicated Standalone Admin Header */}
      <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#0E1A2E]/95 backdrop-blur-md border-b border-[#E5DDD0] dark:border-[#243550]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#B48A3E] dark:text-[#0B1424]" />
            </div>
            <div className="min-w-0">
              <div className="font-display-legal text-lg font-bold text-[#13294B] dark:text-[#F5EFE4] truncate">
                پنل مدیریت مستقل
              </div>
              <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7] truncate">
                مدیریت کاربران، اشتراک‌ها و مصرف هوش مصنوعی
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:grid grid-cols-3 gap-0.5 p-1 bg-[#F3EEE3] dark:bg-[#08101E] border border-[#E5DDD0] dark:border-[#243550] rounded-xl">
              {[
                { id: 'light' as ThemeMode, icon: Sun, label: 'حالت روشن' },
                { id: 'dark' as ThemeMode, icon: Moon, label: 'حالت تاریک' },
                { id: 'system' as ThemeMode, icon: Monitor, label: 'هماهنگ با سیستم' },
              ].map((t) => {
                const Icon = t.icon;
                const active = theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-label={t.label}
                    onClick={() => onChangeTheme(t.id)}
                    className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors ${
                      active
                        ? 'bg-white dark:bg-[#192B47] text-[#B48A3E] dark:text-[#D4A95A] shadow-xs'
                        : 'text-[#5C6470] dark:text-[#A9B5C7]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onExitAdmin}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center gap-2 hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowRight className="w-4 h-4" />
              <span>بازگشت به اپلیکیشن</span>
            </button>
          </div>
        </div>
      </header>

      {/* Admin Workspace Layout: Sidebar + Content */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6 items-start">
        {/* Desktop Sidebar & Mobile Horizontal Tabs */}
        <aside className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-3 lg:sticky lg:top-21 space-y-3">
          <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5" aria-label="بخش‌های پنل مدیریت">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`min-h-[44px] px-3.5 py-2.5 rounded-2xl text-xs font-medium flex items-center justify-between gap-2 transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424]'
                      : 'text-[#5C6470] dark:text-[#A9B5C7] hover:bg-[#FAF7F0] dark:hover:bg-[#0F1C30] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#B48A3E] dark:text-[#0B1424]' : 'text-[#B48A3E] dark:text-[#D4A95A]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md tabular-nums ${
                        active
                          ? 'bg-[#FAF7F0]/20 dark:bg-[#0B1424]/20 text-inherit'
                          : 'bg-[#F3EEE3] dark:bg-[#0D1829] text-[#B48A3E] dark:text-[#D4A95A]'
                      }`}
                    >
                      {item.badgeCount.toLocaleString('fa-IR')}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="hidden lg:block pt-2 border-t border-[#EFE9DE] dark:border-[#243550] px-2 space-y-1 text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
            <div className="font-semibold text-[#13294B] dark:text-[#F5EFE4]">مدیر فعال:</div>
            <div dir="ltr" className="truncate text-right">
              {user?.email}
            </div>
          </div>
        </aside>

        {/* Main Panel Content */}
        <main className="space-y-5 min-w-0">
          {/* OVERVIEW SECTION */}
          {section === 'overview' && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5">
                <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 space-y-1">
                  <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">کل کاربران ثبت‌شده</div>
                  <div className="text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                    {stats.totalUsers.toLocaleString('fa-IR')}
                  </div>
                  <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                    {stats.freeUsers.toLocaleString('fa-IR')} رایگان · {stats.proUsers.toLocaleString('fa-IR')} پرو
                  </div>
                </div>

                <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 space-y-1">
                  <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">کاربران اشتراک حرفه‌ای (Pro)</div>
                  <div className="text-2xl font-bold text-[#B48A3E] dark:text-[#D4A95A] tabular-nums">
                    {stats.proUsers.toLocaleString('fa-IR')}
                  </div>
                  <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                    درآمد تاییدشده: {stats.approvedRevenue.toLocaleString('fa-IR')} تومان
                  </div>
                </div>

                <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 space-y-1">
                  <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">سفارشات در انتظار تایید</div>
                  <div className="text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                    {stats.pendingCount.toLocaleString('fa-IR')}
                  </div>
                  <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
                    آماده بررسی توسط مدیر
                  </div>
                </div>

                <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 space-y-1">
                  <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">مجموع اعتبار باقی‌مانده</div>
                  <div className="text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                    {stats.totalRemaining.toLocaleString('fa-IR')}
                  </div>
                  <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
                    اعتبار قابل استفاده کاربران
                  </div>
                </div>

                <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 space-y-1">
                  <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">مجموع مصرف هوش مصنوعی</div>
                  <div className="text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                    {stats.totalUsed.toLocaleString('fa-IR')}
                  </div>
                  <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                    {adminUsageLogs.length.toLocaleString('fa-IR')} تراکنش اخیر ثبت‌شده
                  </div>
                </div>

                <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 space-y-1">
                  <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">کل سفارشات ثبت‌شده</div>
                  <div className="text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                    {adminUpgradeRequests.length.toLocaleString('fa-IR')}
                  </div>
                  <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
                    بسته‌های اعتباری و اشتراک‌ها
                  </div>
                </div>
              </div>

              {/* Quick Pending Orders Preview */}
              <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                    سفارشات در انتظار تایید ({pendingRequests.length.toLocaleString('fa-IR')})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSection('orders')}
                    className="min-h-[36px] px-3 rounded-lg text-xs font-medium text-[#B48A3E] dark:text-[#D4A95A] hover:bg-[#FAF7F0] dark:hover:bg-[#0F1C30]"
                  >
                    مشاهده همه سفارشات
                  </button>
                </div>

                {pendingRequests.length === 0 ? (
                  <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                    در حال حاضر سفارش جدیدی در صف انتظار قرار ندارد.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {pendingRequests.slice(0, 5).map((req) => (
                      <div
                        key={req.requestId}
                        className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="text-sm font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                            {req.userDisplayName}
                          </div>
                          <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                            {req.packageTitle || TARGET_PLAN_LABELS[req.targetPlan] || 'اشتراک پرو'} ·{' '}
                            {req.creditsRequested.toLocaleString('fa-IR')} اعتبار
                            {req.amountToman ? ` · ${req.amountToman.toLocaleString('fa-IR')} تومان` : ''}
                            {req.paymentRef ? ` · کد پیگیری: ${req.paymentRef}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyReqId === req.requestId}
                            onClick={async () => {
                              setBusyReqId(req.requestId);
                              try {
                                await adminResolveUpgradeRequest(req, 'approved');
                                onToast(`سفارش ${req.userDisplayName} تایید و اعتبار افزوده شد.`);
                              } finally {
                                setBusyReqId(null);
                              }
                            }}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                          >
                            <Check className="w-4 h-4" />
                            <span>تایید و شارژ اعتبار</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyReqId === req.requestId}
                            onClick={async () => {
                              setBusyReqId(req.requestId);
                              try {
                                await adminResolveUpgradeRequest(req, 'rejected');
                                onToast('سفارش رد شد.');
                              } finally {
                                setBusyReqId(null);
                              }
                            }}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] text-xs font-medium text-[#8A2C22] dark:text-[#F4B4AE] flex items-center gap-1 disabled:opacity-60 whitespace-nowrap"
                          >
                            <X className="w-4 h-4" />
                            <span>رد</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent AI Usage Preview */}
              <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                    آخرین مصرف‌های هوش مصنوعی
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSection('logs')}
                    className="min-h-[36px] px-3 rounded-lg text-xs font-medium text-[#B48A3E] dark:text-[#D4A95A] hover:bg-[#FAF7F0] dark:hover:bg-[#0F1C30]"
                  >
                    مشاهده گزارش کامل
                  </button>
                </div>

                {adminUsageLogs.length === 0 ? (
                  <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                    هنوز درخواست هوش مصنوعی ثبت نشده است.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EFE9DE] dark:divide-[#203049]">
                    {adminUsageLogs.slice(0, 5).map((log) => (
                      <div key={log.logId} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                            {log.userDisplayName}
                          </span>
                          <span className="text-[#5C6470] dark:text-[#A9B5C7] mx-1.5">·</span>
                          <span className="text-[#B48A3E] dark:text-[#D4A95A]">
                            {FEATURE_LABELS[log.feature] || log.feature}
                          </span>
                          <p className="text-[#5C6470] dark:text-[#A9B5C7] truncate mt-0.5">
                            {log.querySummary}
                          </p>
                        </div>
                        <span className="font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums shrink-0">
                          -{log.creditsDeducted.toLocaleString('fa-IR')} اعتبار
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* USERS SECTION */}
          {section === 'users' && (
            <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#13294B] dark:text-[#F5EFE4]">
                    مدیریت کاربران و اعتبارها ({filteredUsers.length.toLocaleString('fa-IR')})
                  </h2>
                  <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] mt-0.5">
                    مشاهده اعتبار مانده، نوع اکانت رایگان یا پرو، شارژ دستی و تغییر وضعیت اشتراک
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:w-56">
                    <Search className="w-4 h-4 text-[#5C6470] dark:text-[#A9B5C7] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="جستجوی نام یا شناسه..."
                      className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] pr-9 pl-3 text-xs text-[#13294B] dark:text-[#F5EFE4] placeholder:text-[#8E95A0] focus:outline-none focus:border-[#B48A3E]"
                    />
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-xl">
                    {[
                      { id: 'all', label: 'همه' },
                      { id: 'free', label: 'رایگان' },
                      { id: 'pro', label: 'پرو' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPlanFilter(opt.id as 'all' | AccountPlan)}
                        className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          planFilter === opt.id
                            ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4]'
                            : 'text-[#5C6470] dark:text-[#A9B5C7]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredUsers.length === 0 ? (
                <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] py-6 text-center">
                  کاربری با این مشخصات یافت نشد.
                </p>
              ) : (
                <div className="divide-y divide-[#EFE9DE] dark:divide-[#203049]">
                  {filteredUsers.map((u) => {
                    const isBusy = busyUid === u.uid;
                    return (
                      <div
                        key={u.uid}
                        className="py-4 first:pt-1 last:pb-1 flex flex-col xl:flex-row xl:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-[#13294B] dark:text-[#F5EFE4] truncate">
                              {u.displayName}
                            </span>
                            {u.plan === 'pro' && (
                              <Crown className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A] shrink-0" />
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                            <span>نوع حساب: {u.plan === 'pro' ? 'پرو (Pro)' : 'رایگان (Free)'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                              اعتبار مانده: {(u.creditsRemaining ?? 0).toLocaleString('fa-IR')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>مصرف‌شده: {(u.creditsUsed ?? 0).toLocaleString('fa-IR')}</span>
                            <span aria-hidden="true">·</span>
                            <span>وضعیت: {u.subscriptionStatus === 'expired' ? 'معلق / منقضی' : 'فعال'}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickCredit(u, 50)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1 whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5 text-[#B48A3E]" />
                            <span className="tabular-nums">۵۰ اعتبار</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickCredit(u, 200)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1 whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5 text-[#B48A3E]" />
                            <span className="tabular-nums">۲۰۰ اعتبار</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleTogglePlan(u)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium whitespace-nowrap"
                          >
                            {u.plan === 'pro' ? 'تغییر به رایگان' : 'ارتقا به پرو'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleStatus(u)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] text-xs font-medium text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B] dark:hover:text-[#F5EFE4] whitespace-nowrap"
                          >
                            {u.subscriptionStatus === 'expired' ? 'فعال‌سازی' : 'تعلیق'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ORDERS SECTION */}
          {section === 'orders' && (
            <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#13294B] dark:text-[#F5EFE4]">
                    مدیریت سفارشات اشتراک و بسته‌های اعتباری
                  </h2>
                  <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] mt-0.5">
                    تایید یا رد درخواست‌های خرید کاربران با کدرهگیری و شارژ خودکار اعتبار
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-xl overflow-x-auto">
                  {[
                    { id: 'all', label: 'همه' },
                    { id: 'pending', label: 'در انتظار' },
                    { id: 'approved', label: 'تاییدشده' },
                    { id: 'rejected', label: 'ردشده' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setOrderStatusFilter(opt.id as 'all' | 'pending' | 'approved' | 'rejected')
                      }
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        orderStatusFilter === opt.id
                          ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4]'
                          : 'text-[#5C6470] dark:text-[#A9B5C7]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] py-6 text-center">
                  سفارشی با این فیلتر یافت نشد.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {filteredOrders.map((req) => {
                    const isPending = req.status === 'pending';
                    return (
                      <div
                        key={req.requestId}
                        className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                              {req.userDisplayName}
                            </span>
                            <span className="text-[11px] font-medium text-[#B48A3E] dark:text-[#D4A95A]">
                              · {req.packageTitle || TARGET_PLAN_LABELS[req.targetPlan] || 'اشتراک پرو'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                            <span>اعتبار درخواستی: {req.creditsRequested.toLocaleString('fa-IR')}</span>
                            {req.amountToman ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>مبلغ: {req.amountToman.toLocaleString('fa-IR')} تومان</span>
                              </>
                            ) : null}
                            {req.paymentRef ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span dir="ltr">پیگیری: {req.paymentRef}</span>
                              </>
                            ) : null}
                            <span aria-hidden="true">·</span>
                            <span>
                              وضعیت:{' '}
                              {req.status === 'approved'
                                ? 'تاییدشده'
                                : req.status === 'rejected'
                                ? 'ردشده'
                                : 'در انتظار بررسی'}
                            </span>
                          </div>
                        </div>

                        {isPending && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={busyReqId === req.requestId}
                              onClick={async () => {
                                setBusyReqId(req.requestId);
                                try {
                                  await adminResolveUpgradeRequest(req, 'approved');
                                  onToast(`سفارش ${req.userDisplayName} تایید و اعتبار فعال شد.`);
                                } finally {
                                  setBusyReqId(null);
                                }
                              }}
                              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                            >
                              <Check className="w-4 h-4" />
                              <span>تایید و شارژ</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyReqId === req.requestId}
                              onClick={async () => {
                                setBusyReqId(req.requestId);
                                try {
                                  await adminResolveUpgradeRequest(req, 'rejected');
                                  onToast('سفارش رد شد.');
                                } finally {
                                  setBusyReqId(null);
                                }
                              }}
                              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] text-xs font-medium text-[#8A2C22] dark:text-[#F4B4AE] flex items-center gap-1 disabled:opacity-60 whitespace-nowrap"
                            >
                              <X className="w-4 h-4" />
                              <span>رد</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* GROWTH (COUPONS & REFERRALS) SECTION */}
          {section === 'growth' && <AdminGrowthSection onToast={onToast} />}

          {/* AI PROVIDERS (IRANIAN & FOREIGN KEYS) SECTION */}
          {section === 'ai-providers' && <AdminAiProvidersSection onToast={onToast} />}

          {/* GLOSSARY & DATABASE MANAGEMENT SECTION */}
          {section === 'glossary' && (
            <div className="space-y-5">
              {/* Step 0 + Stage 1 Summary & One-Click Cloud Sync */}
              <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-2">
                      <BookOpen className="w-5 h-5 text-[#B48A3E] dark:text-[#D4A95A]" />
                      <span>مدیریت دانشنامه جامع واژگان و قواعد حقوقی</span>
                    </h2>
                    <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] mt-1 leading-relaxed">
                      گام صفر (زیرساخت دیتابیس Firestore + کش آفلاین IndexedDB + کنترلر SQL Server) و مراحل اول تا دهم توسعه دانشنامه ترمینولوژی حقوقی فعال است.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={cloudTermsLoading}
                      onClick={() => void refreshCloudTerms()}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <RefreshCw className={`w-4 h-4 text-[#B48A3E] ${cloudTermsLoading ? 'animate-spin' : ''}`} />
                      <span>{backendMode === 'dotnet' ? 'بروزرسانی از SQL Server' : 'بروزرسانی از ابر'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const count = downloadLegalTermsSql(allTerms);
                        onToast(`فایل SQL Server شامل ${count.toLocaleString('fa-IR')} واژه آماده اجرا در SSMS دانلود شد.`);
                      }}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#B48A3E]/60 bg-[#FBF5E8] dark:bg-[#231D11] text-xs font-medium text-[#6E5119] dark:text-[#E8C884] hover:border-[#B48A3E] flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-4 h-4 text-[#B48A3E]" />
                      <span>خروجی SQL Server ({allTerms.length.toLocaleString('fa-IR')} واژه)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const count = downloadLegalTermsJson(allTerms);
                        onToast(`فایل JSON شامل ${count.toLocaleString('fa-IR')} واژه دانلود شد.`);
                      }}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-4 h-4 text-[#B48A3E]" />
                      <span>خروجی JSON</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(syncProgress)}
                      onClick={() => void handleSyncStage1ToCloud()}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                    >
                      <CloudUpload className="w-4 h-4" />
                      <span>
                        همگام‌سازی ({LEGAL_TERMS.length.toLocaleString('fa-IR')} واژه) در {backendMode === 'dotnet' ? 'SQL Server' : 'ابر'}
                      </span>
                    </button>
                  </div>
                </div>

                {syncProgress && (
                  <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                      <span>در حال انتقال دسته‌ای به {backendMode === 'dotnet' ? 'SQL Server' : 'Firestore'}...</span>
                      <span>
                        {syncProgress.done.toLocaleString('fa-IR')} از {syncProgress.total.toLocaleString('fa-IR')}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#E5DDD0] dark:bg-[#243550] overflow-hidden">
                      <div
                        className="h-full bg-[#B48A3E] transition-all duration-200"
                        style={{
                          width: `${Math.round((syncProgress.done / Math.max(1, syncProgress.total)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-3.5">
                    <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">مجموع واژگان فعال اپ</div>
                    <div className="text-xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums mt-0.5">
                      {allTerms.length.toLocaleString('fa-IR')}
                    </div>
                  </div>
                  <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-3.5">
                    <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">هسته داخلی (مراحل ۱ تا ۱۰)</div>
                    <div className="text-xl font-bold text-[#B48A3E] dark:text-[#D4A95A] tabular-nums mt-0.5">
                      {LEGAL_TERMS.length.toLocaleString('fa-IR')}
                    </div>
                  </div>
                  <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-3.5">
                    <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">ثبت‌شده در دیتابیس ابری</div>
                    <div className="text-xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums mt-0.5">
                      {cloudTerms.length.toLocaleString('fa-IR')}
                    </div>
                  </div>
                  <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-3.5">
                    <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">پیشرفت نقشه راه ۱۶ مرحله</div>
                    <div className="text-xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums mt-0.5">
                      مرحله ۱۰ از ۱۶
                    </div>
                  </div>
                </div>

                {/* Branch Breakdown */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                  {(Object.keys(BRANCH_META) as LegalBranch[]).map((b) => (
                    <div
                      key={b}
                      className="rounded-xl border border-[#EFE9DE] dark:border-[#203049] px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <span className="text-[#5C6470] dark:text-[#A9B5C7]">{BRANCH_META[b].labelFa}</span>
                      <span className="font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                        {branchDistribution[b].toLocaleString('fa-IR')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Batch JSON / CSV Importer */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-2">
                      <Upload className="w-4 h-4 text-[#B48A3E]" />
                      <span>درون‌ریزی دسته‌ای واژگان (JSON / CSV)</span>
                    </h3>
                    <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] mt-1 leading-relaxed">
                      برای افزودن مراحل ۲ تا ۱۶ (یا فایل‌های ۵۰۰تایی JSON/CSV)، فایل را انتخاب کنید یا مستقیم در کادر زیر بچسبانید.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] cursor-pointer inline-flex items-center gap-2">
                      <Upload className="w-4 h-4 text-[#B48A3E]" />
                      <span>انتخاب فایل JSON یا CSV</span>
                      <input
                        type="file"
                        accept=".json,.csv,application/json,text/csv"
                        onChange={handleFileUpload}
                        className="sr-only"
                      />
                    </label>

                    <input
                      type="text"
                      value={importStageTag}
                      onChange={(e) => setImportStageTag(e.target.value)}
                      placeholder="برچسب مرحله (مثلاً stage-2)"
                      className="min-h-[44px] w-40 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                    />
                  </div>

                  <textarea
                    rows={6}
                    dir="auto"
                    value={importText}
                    onChange={(e) => {
                      setImportText(e.target.value);
                      setImportError(null);
                    }}
                    placeholder={'[{"id":"bey-kholase","titleFa":"بیع شرط","titleEn":"Conditional Sale","branch":"civil","definitionFa":"...","legalBasis":"ماده ۴۵۸ قانون مدنی","exampleFa":"..."}]'}
                    className="w-full rounded-2xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] p-3 text-xs font-mono text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                  />

                  {(importError || parsedImportPreview.error) && (
                    <p className="text-xs text-[#8A2C22] dark:text-[#F4B4AE]">
                      {importError || parsedImportPreview.error}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                      پیش‌نمایش معتبر: {parsedImportPreview.items.length.toLocaleString('fa-IR')} واژه
                    </span>
                    <button
                      type="button"
                      disabled={parsedImportPreview.items.length === 0 || Boolean(syncProgress)}
                      onClick={() => void handleBulkImportSubmit()}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium disabled:opacity-50"
                    >
                      ثبت دسته‌ای در دیتابیس ابری
                    </button>
                  </div>
                </div>

                {/* Single-Term Create Form */}
                <form
                  onSubmit={(e) => void handleCreateSingleTerm(e)}
                  className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-3"
                >
                  <h3 className="text-sm font-bold text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-2">
                    <Plus className="w-4 h-4 text-[#B48A3E]" />
                    <span>افزودن تکی اصطلاح جدید به دیتابیس ابری</span>
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      value={newTitleFa}
                      onChange={(e) => setNewTitleFa(e.target.value)}
                      placeholder="عنوان فارسی اصطلاح *"
                      className="min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={newTitleEn}
                      onChange={(e) => setNewTitleEn(e.target.value)}
                      placeholder="English / Latin Equivalent"
                      className="min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                    />
                    <select
                      value={newBranch}
                      onChange={(e) => setNewBranch(e.target.value as LegalBranch)}
                      className="min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4]"
                    >
                      {(Object.keys(BRANCH_META) as LegalBranch[]).map((b) => (
                        <option key={b} value={b}>
                          {BRANCH_META[b].labelFa}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newSubBranch}
                      onChange={(e) => setNewSubBranch(e.target.value)}
                      placeholder="زیرشاخه (مثلاً عقود معین)"
                      className="min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                    />
                  </div>

                  <textarea
                    rows={3}
                    required
                    value={newDefinitionFa}
                    onChange={(e) => setNewDefinitionFa(e.target.value)}
                    placeholder="تعریف حقوقی دقیق و مستند *"
                    className="w-full rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] p-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={newLegalBasis}
                      onChange={(e) => setNewLegalBasis(e.target.value)}
                      placeholder="مبنای قانونی (مثلاً ماده ۱۰ قانون مدنی)"
                      className="min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                    />
                    <input
                      type="text"
                      value={newExampleFa}
                      onChange={(e) => setNewExampleFa(e.target.value)}
                      placeholder="مثال کاربردی در رویه قضایی"
                      className="min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSavingSingle}
                    className="w-full min-h-[44px] rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium disabled:opacity-60"
                  >
                    {isSavingSingle ? 'در حال ثبت...' : 'ذخیره واژه در دیتابیس ابری'}
                  </button>
                </form>
              </div>

              {/* Cloud Terms Inspector & Delete */}
              <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                    واژگان ذخیره‌شده در دیتابیس {backendMode === 'dotnet' ? 'SQL Server' : 'ابری Firestore'} ({cloudTerms.length.toLocaleString('fa-IR')})
                  </h3>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-[#5C6470] dark:text-[#A9B5C7] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={cloudSearch}
                      onChange={(e) => setCloudSearch(e.target.value)}
                      placeholder="جستجو در واژگان ابری..."
                      className="w-full min-h-[40px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] pr-9 pl-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                    />
                  </div>
                </div>

                {filteredCloudTerms.length === 0 ? (
                  <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] py-4 text-center">
                    {cloudTerms.length === 0
                      ? `هنوز واژه‌ای در کلکسیون ابری Firestore ذخیره نشده است؛ می‌توانید با دکمه «همگام‌سازی بانک واژگان در ابر» کل ${LEGAL_TERMS.length.toLocaleString('fa-IR')} واژه فعلی را منتقل کنید.`
                      : 'موردی با این جستجو در واژگان ابری یافت نشد.'}
                  </p>
                ) : (
                  <div className="divide-y divide-[#EFE9DE] dark:divide-[#203049]">
                    {filteredCloudTerms.slice(0, 30).map((t) => (
                      <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold text-[#13294B] dark:text-[#F5EFE4]">{t.titleFa}</span>
                            {t.titleEn && (
                              <span dir="ltr" className="font-latin-legal italic text-[#5C6470] dark:text-[#A9B5C7]">
                                {t.titleEn}
                              </span>
                            )}
                            <span className="text-[#B48A3E] dark:text-[#D4A95A]">· {BRANCH_META[t.branch]?.labelFa}</span>
                          </div>
                          <p className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7] truncate mt-0.5">
                            {t.legalBasis} — {t.definitionFa}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={deletingTermId === t.id}
                          onClick={async () => {
                            setDeletingTermId(t.id);
                            try {
                              await adminDeleteCloudTerm(t.id);
                              onToast(`واژه «${t.titleFa}» از ابر حذف شد.`);
                            } finally {
                              setDeletingTermId(null);
                            }
                          }}
                          aria-label={`حذف ${t.titleFa}`}
                          className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#8E95A0] hover:text-[#8A2C22] dark:hover:text-[#F4B4AE] shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* AI USAGE LOGS SECTION */}
          {section === 'logs' && (
            <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#13294B] dark:text-[#F5EFE4]">
                    گزارش ریز مصرف هوش مصنوعی
                  </h2>
                  <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] mt-0.5">
                    ثبت خودکار درخواست‌های تحلیل اصطلاح، مقایسه، تنظیم دادخواست و بند قراردادی
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-xl overflow-x-auto">
                  {[
                    { id: 'all', label: 'همه' },
                    { id: 'analyze', label: 'تحلیل' },
                    { id: 'compare', label: 'مقایسه' },
                    { id: 'petition', label: 'دادخواست' },
                    { id: 'clause', label: 'قرارداد' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setLogFeatureFilter(opt.id as 'all' | AiUsageLogRecord['feature'])
                      }
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        logFeatureFilter === opt.id
                          ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4]'
                          : 'text-[#5C6470] dark:text-[#A9B5C7]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredLogs.length === 0 ? (
                <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] py-6 text-center">
                  تراکنش مصرفی با این فیلتر ثبت نشده است.
                </p>
              ) : (
                <div className="divide-y divide-[#EFE9DE] dark:divide-[#203049]">
                  {filteredLogs.map((log) => (
                    <div
                      key={log.logId}
                      className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {log.feature === 'petition' || log.feature === 'clause' ? (
                            <FileSignature className="w-3.5 h-3.5 text-[#B48A3E] dark:text-[#D4A95A] shrink-0" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5 text-[#B48A3E] dark:text-[#D4A95A] shrink-0" />
                          )}
                          <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                            {log.userDisplayName}
                          </span>
                          <span className="text-[#5C6470] dark:text-[#A9B5C7]">·</span>
                          <span className="text-[#B48A3E] dark:text-[#D4A95A] font-medium">
                            {FEATURE_LABELS[log.feature] || log.feature}
                          </span>
                        </div>
                        <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
                          {log.querySummary}
                        </p>
                      </div>

                      <div className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums shrink-0">
                        -{log.creditsDeducted.toLocaleString('fa-IR')} اعتبار
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
