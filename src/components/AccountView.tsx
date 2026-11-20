import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Cloud,
  Copy,
  Crown,
  Download,
  Gift,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  Scale,
  ShieldCheck,
  Smartphone,
  Sun,
  Tag,
  UserPlus,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ThemeMode } from '../hooks/useTheme';
import { apiUrl } from '../lib/dotnetClient';
import {
  BRANCH_META,
  BranchFilter,
  SUBSCRIPTION_PACKAGES,
  SubscriptionPackage,
} from '../types/legal';

interface AccountViewProps {
  theme: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  onEnterAdminPortal?: () => void;
  onToast: (msg: string) => void;
}

const EMBLEM_SRC = '/src/assets/images/legal_seal_emblem_1795019785772.jpg';

interface AppliedCouponState {
  code: string;
  titleFa: string;
  discountPercent: number;
  bonusCredits: number;
  originalAmountToman: number;
  discountAmountToman: number;
  finalAmountToman: number;
}

interface UserReferralSummary {
  referralCode: string;
  referredCount: number;
  pendingRewardCount: number;
  rewardedCount: number;
  totalCreditsEarned: number;
  rewardReferrerCredits: number;
  rewardInviteeCredits: number;
  claimedReferral: {
    referralCode: string;
    referrerName: string;
    status: 'pending_reward' | 'rewarded';
    createdAt: string;
  } | null;
  recentInvites: Array<{
    id: string;
    inviteeName: string;
    status: 'pending_reward' | 'rewarded';
    createdAt: string;
  }>;
}

const PENDING_REF_STORAGE_KEY = 'pending_referral_code';

export const AccountView: React.FC<AccountViewProps> = ({
  theme,
  onChangeTheme,
  onEnterAdminPortal,
  onToast,
}) => {
  const {
    backendMode,
    user,
    isAdmin,
    isSigningIn,
    authError,
    profile,
    savedTerms,
    savedAnalyses,
    savedPetitions,
    myUpgradeRequests,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    signOutUser,
    updatePreferredBranch,
    requestPackageUpgrade,
    clearAuthError,
  } = useFirebase();

  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [authFullName, setAuthFullName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authReferralCode, setAuthReferralCode] = useState(() => {
    try {
      return localStorage.getItem(PENDING_REF_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [selectedPkg, setSelectedPkg] = useState<SubscriptionPackage>(SUBSCRIPTION_PACKAGES[1]);
  const [paymentRef, setPaymentRef] = useState('');
  const [requestingUpgrade, setRequestingUpgrade] = useState(false);

  // Coupon state
  const [couponInput, setCouponInput] = useState('');
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponState | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);

  // Referral state
  const [referralSummary, setReferralSummary] = useState<UserReferralSummary | null>(null);
  const [loadingReferral, setLoadingReferral] = useState(false);
  const [friendCodeInput, setFriendCodeInput] = useState(() => {
    try {
      return localStorage.getItem(PENDING_REF_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [claimingReferral, setClaimingReferral] = useState(false);
  const [referralError, setReferralError] = useState<string | null>(null);

  const masteredCount = savedTerms.filter((t) => t.mastery === 'mastered').length;
  const hasPendingRequest = myUpgradeRequests.some((r) => r.status === 'pending');

  const loadReferralSummary = useCallback(async () => {
    if (!user || !isOnline) return;
    setLoadingReferral(true);
    try {
      const token = await user.getIdToken();
      const resp = await fetch(apiUrl('/api/referrals/me'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const data = (await resp.json()) as UserReferralSummary;
        setReferralSummary(data);
      }
    } catch {
      // Ignore offline/network errors silently
    } finally {
      setLoadingReferral(false);
    }
  }, [user, isOnline]);

  useEffect(() => {
    if (user && isOnline) {
      void loadReferralSummary();
    } else if (!user) {
      setReferralSummary(null);
    }
  }, [user, isOnline, loadReferralSummary]);

  const validateAndApplyCoupon = useCallback(
    async (rawCode: string, pkg: SubscriptionPackage, silent = false) => {
      const clean = rawCode.trim().toUpperCase();
      if (!clean) {
        setCouponError('لطفاً کد تخفیف را وارد کنید.');
        return;
      }
      setValidatingCoupon(true);
      setCouponError(null);
      try {
        const resp = await fetch(apiUrl('/api/coupons/validate'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: clean, amountToman: pkg.priceToman }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          setAppliedCoupon(null);
          setCouponError(typeof data?.error === 'string' ? data.error : 'کد تخفیف معتبر نیست.');
          return;
        }
        setAppliedCoupon(data as AppliedCouponState);
        setCouponInput(clean);
        if (!silent) {
          onToast(`کد تخفیف ${clean} با موفقیت اعمال شد.`);
        }
      } catch {
        setCouponError('خطا در بررسی کد تخفیف. اتصال اینترنت را بررسی کنید.');
      } finally {
        setValidatingCoupon(false);
      }
    },
    [onToast]
  );

  // Re-calculate coupon discount if user switches package
  const handleSelectPackage = (pkg: SubscriptionPackage) => {
    setSelectedPkg(pkg);
    if (appliedCoupon) {
      void validateAndApplyCoupon(appliedCoupon.code, pkg, true);
    }
  };

  const handleBranchChange = async (next: BranchFilter) => {
    if (!user) return;
    await updatePreferredBranch(next);
    onToast('گرایش پیش‌فرض مطالعه در حساب ابری ذخیره شد.');
  };

  const effectiveAmountToman = appliedCoupon
    ? appliedCoupon.finalAmountToman
    : selectedPkg.priceToman;
  const effectiveCredits = selectedPkg.credits + (appliedCoupon?.bonusCredits || 0);

  const handleSubmitPackageRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setRequestingUpgrade(true);
    try {
      const pkgToSubmit: SubscriptionPackage = appliedCoupon
        ? {
            ...selectedPkg,
            priceToman: effectiveAmountToman,
            credits: effectiveCredits,
            titleFa: `${selectedPkg.titleFa} (کد ${appliedCoupon.code})`.slice(0, 120),
          }
        : selectedPkg;

      const refNote = appliedCoupon
        ? `${paymentRef.trim() ? `${paymentRef.trim()} | ` : ''}کد:${appliedCoupon.code}`.slice(0, 100)
        : paymentRef;

      const ok = await requestPackageUpgrade(pkgToSubmit, refNote);
      if (ok) {
        if (appliedCoupon) {
          try {
            const token = await user.getIdToken();
            await fetch(apiUrl('/api/coupons/redeem'), {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                code: appliedCoupon.code,
                amountToman: selectedPkg.priceToman,
              }),
            });
          } catch {
            // Non-blocking coupon telemetry update
          }
        }
        setPaymentRef('');
        setCouponInput('');
        setAppliedCoupon(null);
        setCouponError(null);
        onToast('سفارش بسته با موفقیت ثبت شد و پس از تایید مدیر شارژ می‌شود.');
      }
    } finally {
      setRequestingUpgrade(false);
    }
  };

  const handleCopyReferralLink = async () => {
    if (!referralSummary) return;
    const inviteUrl = `${window.location.origin}/?ref=${encodeURIComponent(referralSummary.referralCode)}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      onToast('لینک دعوت اختصاصی شما کپی شد.');
    } catch {
      onToast(`کد دعوت شما: ${referralSummary.referralCode}`);
    }
  };

  const handleCopyReferralCode = async () => {
    if (!referralSummary) return;
    try {
      await navigator.clipboard.writeText(referralSummary.referralCode);
      onToast(`کد دعوت ${referralSummary.referralCode} کپی شد.`);
    } catch {
      onToast(`کد دعوت شما: ${referralSummary.referralCode}`);
    }
  };

  const handleClaimFriendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !friendCodeInput.trim()) return;
    setClaimingReferral(true);
    setReferralError(null);
    try {
      const token = await user.getIdToken();
      const resp = await fetch(apiUrl('/api/referrals/claim'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ code: friendCodeInput.trim().toUpperCase() }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setReferralError(typeof data?.error === 'string' ? data.error : 'ثبت کد دعوت ناموفق بود.');
        return;
      }
      setReferralSummary(data as UserReferralSummary);
      setFriendCodeInput('');
      try {
        localStorage.removeItem(PENDING_REF_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      onToast('کد دعوت با موفقیت ثبت شد! پس از تایید، اعتبار هدیه به حساب شما و دوستتان واریز می‌شود.');
    } catch {
      setReferralError('خطا در برقراری ارتباط با سرور.');
    } finally {
      setClaimingReferral(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Standalone Admin Portal Entry (Admin Only) */}
      {isAdmin && onEnterAdminPortal && (
        <div className="bg-[#13294B] dark:bg-[#192B47] border border-[#B48A3E]/50 rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[#FAF7F0]">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FAF7F0]/10 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#D4A95A]" />
            </div>
            <div className="space-y-0.5">
              <div className="text-sm font-bold">پنل مدیریت مستقل سامانه</div>
              <p className="text-xs text-[#D5DFEE] leading-relaxed">
                مدیریت کاربران، مشاهده اعتبارهای مانده، تایید سفارشات و گزارش ریز مصرف هوش مصنوعی در محیط مجزا
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onEnterAdminPortal}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#B48A3E] text-[#0B1424] text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#C79C4D] transition-colors whitespace-nowrap shrink-0"
          >
            <span>ورود به پنل مدیریت</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Identity & Emblem Card */}
      <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-7 flex flex-col sm:flex-row items-center gap-5">
        <div className="w-24 h-24 rounded-2xl overflow-hidden border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] shrink-0 flex items-center justify-center">
          {!imgFailed ? (
            <img
              src={EMBLEM_SRC}
              alt="نشان ترازوی عدالت و کتاب قانون"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <Scale className="w-10 h-10 text-[#B48A3E]" />
          )}
        </div>

        <div className="flex-1 text-center sm:text-right space-y-1.5 min-w-0">
          {user ? (
            <>
              <div className="flex items-center justify-center sm:justify-start gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                <Cloud className="w-3.5 h-3.5 text-[#B48A3E] dark:text-[#D4A95A]" />
                <span>
                  {profile?.plan === 'pro' ? 'اشتراک حرفه‌ای (Pro)' : 'اشتراک رایگان (Free)'}
                </span>
                <span aria-hidden="true">·</span>
                <span>همگام‌سازی ابری فعال</span>
              </div>
              <h2 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4] truncate">
                {profile?.displayName || user.displayName || 'کاربر حقوقی'}
              </h2>
              <p dir="ltr" className="text-xs text-[#5C6470] dark:text-[#A9B5C7] truncate">
                {user.email}
              </p>
            </>
          ) : (
            <>
              <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
                همگام‌سازی بین گوشی و دسکتاپ
              </div>
              <h2 className="font-display-legal text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
                ورود به حساب کاربری
              </h2>
              <p className="text-xs sm:text-sm text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
                {backendMode === 'dotnet'
                  ? 'با ایمیل و رمز عبور وارد شوید یا حساب جدید بسازید تا ۱۰ اعتبار رایگان دریافت کرده و واژگان و اوراق خود را در SQL Server ذخیره کنید.'
                  : 'با ورود از طریق گوگل، ۱۰ اعتبار تحلیل و دادخواست رایگان دریافت کنید و نشانک‌ها و اوراق خود را بین دستگاه‌ها همگام نگه دارید.'}
              </p>
            </>
          )}
        </div>

        <div className="shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:bg-[#FAF7F0] dark:hover:bg-[#192B47] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4 text-[#5C6470] dark:text-[#A9B5C7]" />
              <span>خروج از حساب</span>
            </button>
          ) : backendMode === 'firebase' ? (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={isSigningIn}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-sm font-medium hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] disabled:opacity-60 flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4 text-[#B48A3E] dark:text-[#0B1424]" />
              <span>{isSigningIn ? 'در حال ورود...' : 'ورود با گوگل'}</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Native Email & Password Authentication Card (ASP.NET Core / SQL Server Mode) */}
      {!user && backendMode === 'dotnet' && (
        <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setAuthTab('login');
                clearAuthError();
              }}
              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                authTab === 'login'
                  ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4] shadow-xs'
                  : 'text-[#5C6470] dark:text-[#A9B5C7]'
              }`}
            >
              ورود با ایمیل
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab('register');
                clearAuthError();
              }}
              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                authTab === 'register'
                  ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4] shadow-xs'
                  : 'text-[#5C6470] dark:text-[#A9B5C7]'
              }`}
            >
              ثبت‌نام حساب جدید
            </button>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (authTab === 'login') {
                const ok = await signInWithEmail(authEmail, authPassword);
                if (ok) {
                  setAuthPassword('');
                  onToast('با موفقیت وارد حساب کاربری شدید.');
                }
              } else {
                const ok = await registerWithEmail(
                  authFullName,
                  authEmail,
                  authPassword,
                  authReferralCode
                );
                if (ok) {
                  setAuthPassword('');
                  try {
                    localStorage.removeItem(PENDING_REF_STORAGE_KEY);
                  } catch {
                    // Ignore storage error
                  }
                  onToast('حساب کاربری شما با ۱۰ اعتبار هدیه ساخته شد.');
                }
              }
            }}
            className="space-y-3"
          >
            {authTab === 'register' && (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                  نام و نام خانوادگی
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={authFullName}
                  onChange={(e) => setAuthFullName(e.target.value)}
                  placeholder="مثلاً: علی رضایی"
                  className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3.5 text-sm text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                  نشانی ایمیل
                </label>
                <input
                  type="email"
                  dir="ltr"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3.5 text-sm text-left text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                  رمز عبور (حداقل ۶ کاراکتر)
                </label>
                <input
                  type="password"
                  dir="ltr"
                  required
                  minLength={6}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3.5 text-sm text-left text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                />
              </div>
            </div>

            {authTab === 'register' && (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                  کد دعوت دوست (اختیاری)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={authReferralCode}
                  onChange={(e) => setAuthReferralCode(e.target.value.toUpperCase())}
                  placeholder="LAW-A1B2C3"
                  className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3.5 text-xs font-mono text-right text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={isSigningIn}
              className="w-full min-h-[46px] rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-sm font-medium hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] disabled:opacity-60 flex items-center justify-center gap-2 transition-colors"
            >
              {isSigningIn ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>
                {isSigningIn
                  ? 'لطفاً صبر کنید...'
                  : authTab === 'login'
                  ? 'ورود به حساب کاربری'
                  : 'ساخت حساب و دریافت ۱۰ اعتبار هدیه'}
              </span>
            </button>
          </form>
        </div>
      )}

      {authError && (
        <div className="bg-[#FDF4F3] dark:bg-[#2E1614] border border-[#E2B5AF] dark:border-[#6B332D] rounded-2xl p-4 flex items-center justify-between gap-3 text-xs text-[#8A2C22] dark:text-[#F4B4AE]">
          <span>{authError}</span>
          <button
            type="button"
            onClick={clearAuthError}
            className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#132238] border border-[#E2B5AF] dark:border-[#6B332D] font-medium shrink-0"
          >
            بستن
          </button>
        </div>
      )}

      {/* Theme Switcher (Light / Dark / System) */}
      <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-[#13294B] dark:text-[#F5EFE4]">
            پوسته ظاهری برنامه
          </h3>
          <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] mt-0.5">
            انتخاب حالت روشن، تاریک یا هماهنگ با تنظیمات گوشی
          </p>
        </div>
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-2xl shrink-0">
          {[
            { id: 'light' as ThemeMode, label: 'روشن', Icon: Sun },
            { id: 'dark' as ThemeMode, label: 'تاریک', Icon: Moon },
            { id: 'system' as ThemeMode, label: 'سیستم', Icon: Monitor },
          ].map((item) => {
            const active = theme === item.id;
            const Icon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTheme(item.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-[#192B47] text-[#13294B] dark:text-[#F5EFE4] shadow-xs'
                    : 'text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-[#B48A3E] dark:text-[#D4A95A]" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Study Statistics Row */}
      {user && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 text-center space-y-1">
            <div className="text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
              {savedTerms.length.toLocaleString('fa-IR')}
            </div>
            <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">واژه نشان‌شده</div>
          </div>
          <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 text-center space-y-1">
            <div className="text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
              {masteredCount.toLocaleString('fa-IR')}
            </div>
            <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">تسلط کامل</div>
          </div>
          <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 text-center space-y-1">
            <div className="text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
              {savedAnalyses.length.toLocaleString('fa-IR')}
            </div>
            <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">تحلیل هوشمند</div>
          </div>
          <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 text-center space-y-1">
            <div className="text-2xl font-bold text-[#B48A3E] dark:text-[#D4A95A] tabular-nums">
              {savedPetitions.length.toLocaleString('fa-IR')}
            </div>
            <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">دادخواست و قرارداد</div>
          </div>
        </div>
      )}

      {/* Commercial Subscription & Credit Packs */}
      {user && (
        <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                <Crown className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
                <span>اشتراک، بسته‌های اعتباری و تجاری‌سازی</span>
              </div>
              <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                نوع حساب: {profile?.plan === 'pro' ? 'حرفه‌ای (Pro)' : 'رایگان (Free)'} · وضعیت:{' '}
                {profile?.subscriptionStatus === 'expired' ? 'معلق / منقضی' : 'فعال'}
              </p>
            </div>

            <div className="text-left">
              <div className="text-2xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
                {(profile?.creditsRemaining ?? 0).toLocaleString('fa-IR')}
              </div>
              <div className="text-xs text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                اعتبار مانده (مصرف: {(profile?.creditsUsed ?? 0).toLocaleString('fa-IR')})
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {SUBSCRIPTION_PACKAGES.map((pkg) => {
              const isSelected = selectedPkg.code === pkg.code;
              return (
                <button
                  key={pkg.code}
                  type="button"
                  onClick={() => handleSelectPackage(pkg)}
                  className={`text-right rounded-2xl p-4 border transition-colors flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'bg-[#FAF7F0] dark:bg-[#0F1C30] border-[#B48A3E] ring-1 ring-[#B48A3E]/40'
                      : 'bg-[#FAF7F0]/60 dark:bg-[#0F1C30]/60 border-[#E5DDD0] dark:border-[#243550] hover:border-[#B48A3E]/60'
                  }`}
                >
                  <div className="space-y-1.5 w-full">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4]">
                        {pkg.titleFa}
                      </span>
                      {isSelected && (
                        <Check className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
                      {pkg.audienceFa}
                    </p>
                    <ul className="space-y-1 pt-1">
                      {pkg.features.map((feat, idx) => (
                        <li
                          key={idx}
                          className="text-[11px] text-[#4E5A6B] dark:text-[#C5CFDF] leading-relaxed"
                        >
                          • {feat}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-2 border-t border-[#E5DDD0] dark:border-[#243550] w-full flex items-center justify-between text-xs tabular-nums">
                    <span className="font-bold text-[#B48A3E] dark:text-[#D4A95A]">
                      {pkg.priceToman.toLocaleString('fa-IR')} تومان
                    </span>
                    <span className="text-[#5C6470] dark:text-[#A9B5C7]">
                      {pkg.credits.toLocaleString('fa-IR')} اعتبار · {pkg.durationLabel}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <form
            onSubmit={handleSubmitPackageRequest}
            className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 space-y-3.5"
          >
            {/* Package Summary with Live Discount Math */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
              <div className="text-[#13294B] dark:text-[#F5EFE4] font-medium">
                بسته انتخاب‌شده: <span className="font-bold">{selectedPkg.titleFa}</span> ·{' '}
                <span className="font-semibold text-[#B48A3E] dark:text-[#D4A95A]">
                  {effectiveCredits.toLocaleString('fa-IR')} اعتبار
                </span>
                {appliedCoupon && appliedCoupon.bonusCredits > 0 && (
                  <span className="text-[#1E6B45] dark:text-[#7CE0AD] mr-1">
                    (شامل +{appliedCoupon.bonusCredits.toLocaleString('fa-IR')} هدیه)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {appliedCoupon && appliedCoupon.discountAmountToman > 0 && (
                  <span className="line-through text-[#8E95A0]">
                    {selectedPkg.priceToman.toLocaleString('fa-IR')} تومان
                  </span>
                )}
                <span className="font-bold text-sm text-[#13294B] dark:text-[#F5EFE4]">
                  {effectiveAmountToman.toLocaleString('fa-IR')} تومان
                </span>
              </div>
            </div>

            {/* Discount Code Input Bar */}
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Tag className="w-3.5 h-3.5 text-[#B48A3E] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    dir="ltr"
                    value={couponInput}
                    onChange={(e) => {
                      setCouponInput(e.target.value.toUpperCase());
                      if (couponError) setCouponError(null);
                    }}
                    placeholder="کد تخفیف (مثلاً WELCOME20)"
                    className="w-full min-h-[42px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] pr-9 pl-3 text-xs font-mono text-right text-[#13294B] dark:text-[#F5EFE4] placeholder:font-sans placeholder:text-[#8E95A0] focus:outline-none focus:border-[#B48A3E]"
                  />
                </div>
                <button
                  type="button"
                  disabled={validatingCoupon || !couponInput.trim() || !isOnline}
                  onClick={() => void validateAndApplyCoupon(couponInput, selectedPkg)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#B48A3E]/60 bg-white dark:bg-[#132238] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {validatingCoupon ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#B48A3E]" />
                  ) : (
                    <Check className="w-3.5 h-3.5 text-[#B48A3E]" />
                  )}
                  <span>اعمال کد تخفیف</span>
                </button>
              </div>

              {couponError && (
                <p className="text-[11px] text-[#8A2C22] dark:text-[#F4B4AE]">{couponError}</p>
              )}

              {appliedCoupon && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/60 px-3 py-2 flex items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-200">
                  <div className="tabular-nums">
                    <span className="font-bold ml-1">{appliedCoupon.code}</span>
                    <span>— {appliedCoupon.titleFa}</span>
                    {appliedCoupon.discountAmountToman > 0 && (
                      <span className="mr-1 font-semibold">
                        ({appliedCoupon.discountAmountToman.toLocaleString('fa-IR')} تومان صرفه‌جویی)
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="حذف کد تخفیف"
                    onClick={() => {
                      setAppliedCoupon(null);
                      setCouponInput('');
                    }}
                    className="p-1 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/50 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="شماره پیگیری پرداخت یا توضیح سفارش (اختیاری)"
                className="flex-1 min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] px-3.5 text-xs text-[#13294B] dark:text-[#F5EFE4] placeholder:text-[#8E95A0] focus:outline-none focus:border-[#B48A3E]"
              />
              <button
                type="submit"
                disabled={requestingUpgrade || hasPendingRequest}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {hasPendingRequest
                  ? 'یک سفارش در انتظار تایید است'
                  : requestingUpgrade
                  ? 'در حال ثبت...'
                  : 'ثبت درخواست خرید / شارژ اعتبار'}
              </button>
            </div>
          </form>

          {myUpgradeRequests.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="text-xs font-semibold text-[#5C6470] dark:text-[#A9B5C7]">
                تاریخچه درخواست‌های اشتراک من
              </div>
              <div className="divide-y divide-[#EFE9DE] dark:divide-[#203049]">
                {myUpgradeRequests.slice(0, 5).map((req) => (
                  <div
                    key={req.requestId}
                    className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <span className="text-[#13294B] dark:text-[#F5EFE4]">
                      {req.packageTitle || 'ارتقای اشتراک'} ·{' '}
                      {req.creditsRequested.toLocaleString('fa-IR')} اعتبار
                    </span>
                    <span
                      className={
                        req.status === 'approved'
                          ? 'text-[#1E6B45] dark:text-[#7CE0AD] font-medium'
                          : req.status === 'rejected'
                          ? 'text-[#8A2C22] dark:text-[#F4B4AE] font-medium'
                          : 'text-[#B48A3E] dark:text-[#D4A95A] font-medium'
                      }
                    >
                      {req.status === 'approved'
                        ? 'تایید و شارژ شد'
                        : req.status === 'rejected'
                        ? 'رد شد'
                        : 'در انتظار تایید مدیر'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Invite Friends / Referral Links Card */}
      {user && (
        <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                <Gift className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
                <span>دعوت از دوستان و دریافت اعتبار هدیه</span>
              </div>
              <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
                لینک اختصاصی خود را برای همکاران و دانشجویان حقوق بفرستید؛ به ازای هر دعوت موفق{' '}
                <strong className="text-[#13294B] dark:text-[#F5EFE4]">۱۵ اعتبار هدیه</strong> برای شما و{' '}
                <strong className="text-[#13294B] dark:text-[#F5EFE4]">۱۰ اعتبار</strong> برای دوست شما ثبت می‌شود.
              </p>
            </div>
          </div>

          {loadingReferral && !referralSummary ? (
            <div className="flex items-center gap-2 text-xs text-[#5C6470] dark:text-[#A9B5C7] py-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#B48A3E]" />
              <span>در حال دریافت کد دعوت اختصاصی شما...</span>
            </div>
          ) : referralSummary ? (
            <div className="space-y-4">
              {/* Referral Code & Link Box */}
              <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
                      کد دعوت اختصاصی شما
                    </div>
                    <code
                      dir="ltr"
                      className="text-lg font-mono font-bold tracking-wider text-[#13294B] dark:text-[#F5EFE4]"
                    >
                      {referralSummary.referralCode}
                    </code>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyReferralCode()}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5 text-[#B48A3E]" />
                      <span>کپی کد</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyReferralLink()}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>کپی لینک دعوت</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E5DDD0] dark:border-[#243550] text-center tabular-nums">
                  <div>
                    <div className="text-base font-bold text-[#13294B] dark:text-[#F5EFE4]">
                      {referralSummary.referredCount.toLocaleString('fa-IR')}
                    </div>
                    <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">کل دعوت‌ها</div>
                  </div>
                  <div>
                    <div className="text-base font-bold text-[#B48A3E] dark:text-[#D4A95A]">
                      {referralSummary.pendingRewardCount.toLocaleString('fa-IR')}
                    </div>
                    <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">در انتظار واریز</div>
                  </div>
                  <div>
                    <div className="text-base font-bold text-[#1E6B45] dark:text-[#7CE0AD]">
                      {referralSummary.totalCreditsEarned.toLocaleString('fa-IR')}
                    </div>
                    <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">اعتبار دریافتی</div>
                  </div>
                </div>
              </div>

              {/* Claim a Friend's Referral Code */}
              {referralSummary.claimedReferral ? (
                <div className="rounded-2xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0]/70 dark:bg-[#0F1C30]/70 px-4 py-3 text-xs text-[#5C6470] dark:text-[#A9B5C7] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    شما با کد دعوت{' '}
                    <code dir="ltr" className="font-mono font-bold text-[#13294B] dark:text-[#F5EFE4]">
                      {referralSummary.claimedReferral.referralCode}
                    </code>{' '}
                    (معرف: {referralSummary.claimedReferral.referrerName}) عضو شده‌اید.
                  </span>
                  <span
                    className={
                      referralSummary.claimedReferral.status === 'rewarded'
                        ? 'font-semibold text-[#1E6B45] dark:text-[#7CE0AD]'
                        : 'font-semibold text-[#B48A3E] dark:text-[#D4A95A]'
                    }
                  >
                    {referralSummary.claimedReferral.status === 'rewarded'
                      ? 'پاداش واریز شد'
                      : 'در صف تایید پاداش'}
                  </span>
                </div>
              ) : (
                <form onSubmit={handleClaimFriendCode} className="space-y-2">
                  <label className="block text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                    کد دعوت از طرف یکی از دوستانتان دارید؟
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <UserPlus className="w-4 h-4 text-[#B48A3E] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        dir="ltr"
                        value={friendCodeInput}
                        onChange={(e) => {
                          setFriendCodeInput(e.target.value.toUpperCase());
                          if (referralError) setReferralError(null);
                        }}
                        placeholder="مثلاً LAW-A1B2C3"
                        className="w-full min-h-[42px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] pr-9 pl-3 text-xs font-mono text-right text-[#13294B] dark:text-[#F5EFE4] placeholder:font-sans placeholder:text-[#8E95A0] focus:outline-none focus:border-[#B48A3E]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={claimingReferral || !friendCodeInput.trim() || !isOnline}
                      className="min-h-[42px] px-4 py-2 rounded-xl border border-[#B48A3E]/60 bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      {claimingReferral ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#B48A3E]" />
                      ) : (
                        <Check className="w-3.5 h-3.5 text-[#B48A3E]" />
                      )}
                      <span>ثبت کد دعوت دوست</span>
                    </button>
                  </div>
                  {referralError && (
                    <p className="text-[11px] text-[#8A2C22] dark:text-[#F4B4AE]">{referralError}</p>
                  )}
                </form>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7]">
              برای دریافت کد دعوت اختصاصی، اتصال به اینترنت لازم است.
            </p>
          )}
        </div>
      )}

      {/* Preferred Branch Setting */}
      {user && (
        <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-[#13294B] dark:text-[#F5EFE4]">
              گرایش پیش‌فرض مطالعه
            </h3>
            <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] mt-0.5">
              واژه‌نامه در ورود بعدی به‌صورت خودکار روی این شاخه باز می‌شود
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleBranchChange('all')}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                (profile?.preferredBranch ?? 'all') === 'all'
                  ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] border-[#13294B] dark:border-[#B48A3E]'
                  : 'bg-[#FAF7F0] dark:bg-[#0F1C30] text-[#5C6470] dark:text-[#A9B5C7] border-[#E5DDD0] dark:border-[#243550] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
              }`}
            >
              همه گرایش‌ها
            </button>
            {(Object.keys(BRANCH_META) as (keyof typeof BRANCH_META)[]).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => void handleBranchChange(b)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  profile?.preferredBranch === b
                    ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] border-[#13294B] dark:border-[#B48A3E]'
                    : 'bg-[#FAF7F0] dark:bg-[#0F1C30] text-[#5C6470] dark:text-[#A9B5C7] border-[#E5DDD0] dark:border-[#243550] hover:text-[#13294B] dark:hover:text-[#F5EFE4]'
                }`}
              >
                {BRANCH_META[b].labelFa}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* PWA Install & Offline Status */}
      <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#13294B] dark:text-[#F5EFE4]">
              <Smartphone className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
              <span>نصب وب‌اپلیکیشن روی گوشی هوشمند</span>
            </div>
            <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
              {isInstalled
                ? 'برنامه هم‌اکنون به عنوان اپلیکیشن مستقل (PWA) نصب شده و فعال است.'
                : 'اپلیکیشن را در صفحه اصلی گوشی نصب کنید تا مانند یک نرم‌افزار مستقل اجرا شود و واژه‌نامه جامع در حالت آفلاین در دسترس باشد.'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-[#5C6470] dark:text-[#A9B5C7] shrink-0">
            {isOnline ? (
              <>
                <Wifi className="w-4 h-4 text-[#13294B] dark:text-[#D4A95A]" />
                <span>آنلاین</span>
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4 text-[#9A7128] dark:text-[#D4A95A]" />
                <span>حالت آفلاین</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => void install()}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-sm font-medium inline-flex items-center gap-2 hover:bg-[#0D1E38] dark:hover:bg-[#C79C4D] transition-colors"
            >
              <Download className="w-4 h-4 text-[#B48A3E] dark:text-[#0B1424]" />
              <span>نصب روی دستگاه</span>
            </button>
          )}

          {!isInstalled && !isInstallable && isIOS && (
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] inline-flex items-center gap-2 hover:border-[#B48A3E] transition-colors"
            >
              <Download className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
              <span>راهنمای نصب در آیفون و آیپد (Safari)</span>
            </button>
          )}

          <button
            type="button"
            onClick={async () => {
              if ('serviceWorker' in navigator) {
                const reg = await navigator.serviceWorker.getRegistration();
                if (reg) {
                  await reg.update();
                  onToast('بررسی بروزرسانی انجام شد؛ آخرین نسخه آماده استفاده است.');
                  return;
                }
              }
              onToast('اپلیکیشن روی آخرین نسخه به‌روز است.');
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] inline-flex items-center gap-1.5 hover:border-[#B48A3E] transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#B48A3E]" />
            <span>بررسی بروزرسانی نسخه آفلاین</span>
          </button>
        </div>

        <div className="rounded-2xl bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] p-3.5 text-xs leading-6 text-[#5C6470] dark:text-[#A9B5C7]">
          <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4] ml-1">ماژول‌های کاملاً آفلاین پس از نصب:</span>
          واژه‌نامه جامع، ۴ محاسبه‌گر حقوقی، فلش‌کارت لایتنر، شبیه‌ساز آزمون وکالت، بانک آرای وحدت رویه و پوشه پرونده‌ها.
        </div>

        {!isInstalled && !isInstallable && !isIOS && (
          <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
            در مرورگر کروم یا اج، از منوی مرورگر گزینه «Add to Home Screen» یا «Install App» را برای نصب سریع انتخاب کنید.
          </p>
        )}
      </div>

      {/* iOS Safari Install Guide Modal */}
      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1E38]/55 backdrop-blur-xs p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display-legal text-xl font-bold text-[#13294B] dark:text-[#F5EFE4]">
              نصب در آیفون و آیپد
            </h3>
            <ol className="space-y-2 text-sm text-[#5C6470] dark:text-[#A9B5C7] list-decimal pr-5 leading-relaxed">
              <li>
                در نوار پایین مرورگر Safari، دکمه اشتراک‌گذاری (<strong>Share</strong>) را لمس کنید.
              </li>
              <li>
                صفحه را به بالا بکشید و گزینه <strong>Add to Home Screen</strong> را انتخاب نمایید.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-sm font-medium"
            >
              متوجه شدم
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
