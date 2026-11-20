import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Gift,
  Loader2,
  Percent,
  Plus,
  RefreshCw,
  Tag,
  Trash2,
  Users,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { apiUrl } from '../lib/dotnetClient';

interface CouponRecord {
  code: string;
  titleFa: string;
  discountPercent: number;
  bonusCredits: number;
  maxUses: number;
  usedCount: number;
  minAmountToman: number;
  expiresAt: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

interface CouponRedemptionLog {
  id: string;
  code: string;
  userUid: string;
  userDisplayName: string;
  originalAmountToman: number;
  discountAmountToman: number;
  finalAmountToman: number;
  bonusCredits: number;
  redeemedAt: string;
}

interface ReferralRecord {
  id: string;
  referralCode: string;
  referrerUid: string;
  referrerName: string;
  referrerEmail: string;
  inviteeUid: string;
  inviteeName: string;
  inviteeEmail: string;
  rewardReferrerCredits: number;
  rewardInviteeCredits: number;
  status: 'pending_reward' | 'rewarded';
  createdAt: string;
  rewardedAt: string | null;
}

interface AdminGrowthSectionProps {
  onToast: (msg: string) => void;
}

export const AdminGrowthSection: React.FC<AdminGrowthSectionProps> = ({ onToast }) => {
  const { user, adminUsers, adminUpdateUserSubscription } = useFirebase();

  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [redemptions, setRedemptions] = useState<CouponRedemptionLog[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [totalRegisteredUsers, setTotalRegisteredUsers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Coupon form state
  const [code, setCode] = useState('');
  const [titleFa, setTitleFa] = useState('');
  const [discountPercent, setDiscountPercent] = useState('20');
  const [bonusCredits, setBonusCredits] = useState('10');
  const [maxUses, setMaxUses] = useState('100');
  const [minAmountToman, setMinAmountToman] = useState('0');
  const [expiresAt, setExpiresAt] = useState('');
  const [creatingCoupon, setCreatingCoupon] = useState(false);

  const [busyCouponCode, setBusyCouponCode] = useState<string | null>(null);
  const [busyReferralId, setBusyReferralId] = useState<string | null>(null);

  const authFetch = useCallback(
    async (url: string, init?: RequestInit) => {
      if (!user) throw new Error('ابتدا با حساب مدیر وارد شوید.');
      const token = await user.getIdToken();
      const resp = await fetch(apiUrl(url), {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(init?.headers || {}),
        },
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(typeof data?.error === 'string' && data.error ? data.error : 'درخواست با خطا مواجه شد.');
      }
      return data;
    },
    [user]
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [couponRes, refRes] = await Promise.all([
        authFetch('/api/admin/coupons') as Promise<{
          coupons: CouponRecord[];
          recentRedemptions: CouponRedemptionLog[];
        }>,
        authFetch('/api/admin/referrals') as Promise<{
          referrals: ReferralRecord[];
          totalRegisteredUsers: number;
        }>,
      ]);
      setCoupons(couponRes.coupons || []);
      setRedemptions(couponRes.recentRedemptions || []);
      setReferrals(refRes.referrals || []);
      setTotalRegisteredUsers(refRes.totalRegisteredUsers || 0);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'دریافت اطلاعات تخفیف‌ها و دعوت دوستان ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !titleFa.trim()) {
      onToast('کد تخفیف و عنوان فارسی الزامی هستند.');
      return;
    }

    setCreatingCoupon(true);
    try {
      const res = (await authFetch('/api/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          titleFa: titleFa.trim(),
          discountPercent: Number(discountPercent) || 0,
          bonusCredits: Number(bonusCredits) || 0,
          maxUses: Number(maxUses) || 0,
          minAmountToman: Number(minAmountToman) || 0,
          expiresAt: expiresAt.trim() ? new Date(`${expiresAt}T23:59:59`).toISOString() : null,
          active: true,
        }),
      })) as { coupons: CouponRecord[]; recentRedemptions: CouponRedemptionLog[] };

      setCoupons(res.coupons || []);
      setRedemptions(res.recentRedemptions || []);
      setCode('');
      setTitleFa('');
      setDiscountPercent('20');
      setBonusCredits('10');
      setMaxUses('100');
      setMinAmountToman('0');
      setExpiresAt('');
      onToast('کد تخفیف با موفقیت ثبت و فعال شد.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ثبت کد تخفیف انجام نشد.');
    } finally {
      setCreatingCoupon(false);
    }
  };

  const handleToggleCoupon = async (couponCode: string) => {
    setBusyCouponCode(couponCode);
    try {
      const res = (await authFetch(`/api/admin/coupons/${encodeURIComponent(couponCode)}/toggle`, {
        method: 'PATCH',
      })) as { coupons: CouponRecord[] };
      setCoupons(res.coupons || []);
      onToast(`وضعیت کد تخفیف ${couponCode} بروزرسانی شد.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تغییر وضعیت کد تخفیف انجام نشد.');
    } finally {
      setBusyCouponCode(null);
    }
  };

  const handleDeleteCoupon = async (couponCode: string) => {
    setBusyCouponCode(couponCode);
    try {
      const res = (await authFetch(`/api/admin/coupons/${encodeURIComponent(couponCode)}`, {
        method: 'DELETE',
      })) as { coupons: CouponRecord[] };
      setCoupons(res.coupons || []);
      onToast(`کد تخفیف ${couponCode} حذف شد.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'حذف کد تخفیف انجام نشد.');
    } finally {
      setBusyCouponCode(null);
    }
  };

  const handleRewardReferral = async (ref: ReferralRecord) => {
    setBusyReferralId(ref.id);
    try {
      const referrerUser = adminUsers.find((u) => u.uid === ref.referrerUid);
      const inviteeUser = adminUsers.find((u) => u.uid === ref.inviteeUid);

      if (referrerUser) {
        await adminUpdateUserSubscription(referrerUser.uid, {
          plan: referrerUser.plan ?? 'free',
          creditsRemaining: (referrerUser.creditsRemaining ?? 0) + ref.rewardReferrerCredits,
          subscriptionStatus: referrerUser.subscriptionStatus ?? 'active',
        });
      }

      if (inviteeUser) {
        await adminUpdateUserSubscription(inviteeUser.uid, {
          plan: inviteeUser.plan ?? 'free',
          creditsRemaining: (inviteeUser.creditsRemaining ?? 0) + ref.rewardInviteeCredits,
          subscriptionStatus: inviteeUser.subscriptionStatus ?? 'active',
        });
      }

      const res = (await authFetch(`/api/admin/referrals/${encodeURIComponent(ref.id)}/mark-rewarded`, {
        method: 'POST',
      })) as { referrals: ReferralRecord[] };

      setReferrals(res.referrals || []);
      onToast(
        `پاداش دعوت ثبت شد (+${ref.rewardReferrerCredits.toLocaleString('fa-IR')} اعتبار معرف و +${ref.rewardInviteeCredits.toLocaleString('fa-IR')} اعتبار دوست دعوت‌شده).`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ثبت پاداش دعوت با خطا مواجه شد.');
    } finally {
      setBusyReferralId(null);
    }
  };

  const activeCouponsCount = coupons.filter((c) => c.active).length;
  const totalCouponUses = coupons.reduce((sum, c) => sum + c.usedCount, 0);
  const pendingReferralsCount = referrals.filter((r) => r.status === 'pending_reward').length;

  if (loading && coupons.length === 0 && referrals.length === 0) {
    return (
      <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-8 flex items-center justify-center gap-2.5 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
        <Loader2 className="w-4 h-4 animate-spin text-[#B48A3E]" />
        <span>در حال بارگذاری کدهای تخفیف و گزارش دعوت دوستان...</span>
      </div>
    );
  }

  if (loadError && coupons.length === 0) {
    return (
      <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-6 text-center space-y-3">
        <p className="text-xs text-[#8A2C22] dark:text-[#F4B4AE]">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>تلاش مجدد</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* KPI Header Card */}
      <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-2">
              <Gift className="w-5 h-5 text-[#B48A3E] dark:text-[#D4A95A]" />
              <span>مدیریت کدهای تخفیف و سیستم دعوت دوستان</span>
            </h2>
            <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] mt-1 leading-relaxed">
              ساخت کدهای تخفیف درصدی و اعتبار هدیه برای بسته‌های اشتراک، رصد لینک‌های دعوت کاربران و واریز یک‌کلیکی پاداش اعتبار.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAll()}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 text-[#B48A3E] ${loading ? 'animate-spin' : ''}`} />
            <span>بروزرسانی</span>
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-3.5 space-y-1">
            <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">کدهای تخفیف فعال</div>
            <div className="text-xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
              {activeCouponsCount.toLocaleString('fa-IR')}{' '}
              <span className="text-xs font-normal text-[#5C6470] dark:text-[#A9B5C7]">
                از {coupons.length.toLocaleString('fa-IR')}
              </span>
            </div>
          </div>
          <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-3.5 space-y-1">
            <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">کل استفاده از کوپن‌ها</div>
            <div className="text-xl font-bold text-[#B48A3E] dark:text-[#D4A95A] tabular-nums">
              {totalCouponUses.toLocaleString('fa-IR')}
            </div>
          </div>
          <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-3.5 space-y-1">
            <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">دعوت‌های در انتظار پاداش</div>
            <div className="text-xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
              {pendingReferralsCount.toLocaleString('fa-IR')}
            </div>
          </div>
          <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-3.5 space-y-1">
            <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">کاربران دارای لینک دعوت</div>
            <div className="text-xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
              {totalRegisteredUsers.toLocaleString('fa-IR')}
            </div>
          </div>
        </div>
      </div>

      {/* Create Coupon Form */}
      <form
        onSubmit={handleCreateCoupon}
        className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-[#13294B] dark:text-[#F5EFE4]">
          <Percent className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
          <span>ساخت یا ویرایش کد تخفیف جدید</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[#5C6470] dark:text-[#A9B5C7]">
              کد تخفیف (حروف انگلیسی/عدد)
            </label>
            <input
              type="text"
              dir="ltr"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="مثلاً BAREXAM30"
              className="w-full min-h-[42px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs font-mono text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
            />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label className="block text-[11px] font-medium text-[#5C6470] dark:text-[#A9B5C7]">
              عنوان نمایشی کد تخفیف برای کاربر
            </label>
            <input
              type="text"
              value={titleFa}
              onChange={(e) => setTitleFa(e.target.value)}
              placeholder="مثلاً تخفیف ویژه داوطلبان آزمون وکالت ۱۴۰۵"
              className="w-full min-h-[42px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[#5C6470] dark:text-[#A9B5C7]">
              درصد تخفیف (۰ تا ۹۰٪)
            </label>
            <input
              type="number"
              min={0}
              max={90}
              value={discountPercent}
              onChange={(e) => setDiscountPercent(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs tabular-nums text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[#5C6470] dark:text-[#A9B5C7]">
              اعتبار هدیه همراه کد (عدد)
            </label>
            <input
              type="number"
              min={0}
              max={500}
              value={bonusCredits}
              onChange={(e) => setBonusCredits(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs tabular-nums text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[#5C6470] dark:text-[#A9B5C7]">
              سقف دفعات استفاده (۰ = نامحدود)
            </label>
            <input
              type="number"
              min={0}
              max={100000}
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs tabular-nums text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[#5C6470] dark:text-[#A9B5C7]">
              حداقل مبلغ سفارش (تومان)
            </label>
            <input
              type="number"
              min={0}
              step={10000}
              value={minAmountToman}
              onChange={(e) => setMinAmountToman(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs tabular-nums text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[#5C6470] dark:text-[#A9B5C7]">
              تاریخ انقضا (اختیاری)
            </label>
            <input
              type="date"
              dir="ltr"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] px-3 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={creatingCoupon}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
            >
              {creatingCoupon ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>{creatingCoupon ? 'در حال ثبت...' : 'ثبت و فعال‌سازی کد تخفیف'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Active Coupons List */}
      <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
            <span>فهرست کدهای تخفیف ({coupons.length.toLocaleString('fa-IR')})</span>
          </h3>
        </div>

        {coupons.length === 0 ? (
          <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] py-4 text-center">
            هنوز کد تخفیفی ثبت نشده است.
          </p>
        ) : (
          <div className="divide-y divide-[#EFE9DE] dark:divide-[#203049]">
            {coupons.map((c) => {
              const busy = busyCouponCode === c.code;
              return (
                <div
                  key={c.code}
                  className="py-3.5 first:pt-1 last:pb-1 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <code
                        dir="ltr"
                        className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-lg bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] text-[#13294B] dark:text-[#F5EFE4]"
                      >
                        {c.code}
                      </code>
                      <span className="text-xs font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                        {c.titleFa}
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          c.active
                            ? 'text-[#1E6B45] dark:text-[#7CE0AD]'
                            : 'text-[#8A2C22] dark:text-[#F4B4AE]'
                        }`}
                      >
                        · {c.active ? 'فعال' : 'غیرفعال'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                      <span>تخفیف: {c.discountPercent.toLocaleString('fa-IR')}٪</span>
                      {c.bonusCredits > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>اعتبار هدیه: +{c.bonusCredits.toLocaleString('fa-IR')}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>
                        مصرف: {c.usedCount.toLocaleString('fa-IR')}
                        {c.maxUses > 0 ? ` از ${c.maxUses.toLocaleString('fa-IR')}` : ' (نامحدود)'}
                      </span>
                      {c.minAmountToman > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>حداقل سفارش: {c.minAmountToman.toLocaleString('fa-IR')} تومان</span>
                        </>
                      )}
                      {c.expiresAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            انقضا: {new Date(c.expiresAt).toLocaleDateString('fa-IR')}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleCoupon(c.code)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] disabled:opacity-50 whitespace-nowrap"
                    >
                      {c.active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteCoupon(c.code)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] text-xs font-medium text-[#8A2C22] dark:text-[#F4B4AE] flex items-center gap-1 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Referrals Management Section */}
      <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-3.5">
        <div>
          <h3 className="text-sm font-bold text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
            <span>گزارش دعوت دوستان و واریز پاداش ({referrals.length.toLocaleString('fa-IR')})</span>
          </h3>
          <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] mt-0.5">
            با تایید هر دعوت، ۱۵ اعتبار به حساب معرف و ۱۰ اعتبار خوش‌آمدگویی به حساب دوست دعوت‌شده اضافه می‌شود.
          </p>
        </div>

        {referrals.length === 0 ? (
          <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] py-4 text-center">
            هنوز دعوت ثبت‌شده‌ای از طریق لینک دعوت کاربران وجود ندارد.
          </p>
        ) : (
          <div className="space-y-2.5">
            {referrals.map((ref) => {
              const isBusy = busyReferralId === ref.id;
              return (
                <div
                  key={ref.id}
                  className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-[#13294B] dark:text-[#F5EFE4]">
                        معرف: {ref.referrerName}
                      </span>
                      <span className="text-[#5C6470] dark:text-[#A9B5C7]">←</span>
                      <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                        دعوت‌شده: {ref.inviteeName}
                      </span>
                      <code
                        dir="ltr"
                        className="font-mono text-[11px] text-[#B48A3E] dark:text-[#D4A95A]"
                      >
                        {ref.referralCode}
                      </code>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                      <span>تاریخ: {new Date(ref.createdAt).toLocaleDateString('fa-IR')}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        پاداش: +{ref.rewardReferrerCredits.toLocaleString('fa-IR')} معرف / +
                        {ref.rewardInviteeCredits.toLocaleString('fa-IR')} مهمان
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          ref.status === 'rewarded'
                            ? 'text-[#1E6B45] dark:text-[#7CE0AD] font-semibold'
                            : 'text-[#B48A3E] dark:text-[#D4A95A] font-semibold'
                        }
                      >
                        {ref.status === 'rewarded' ? 'پاداش واریز شد' : 'در انتظار واریز پاداش'}
                      </span>
                    </div>
                  </div>

                  {ref.status === 'pending_reward' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRewardReferral(ref)}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                      <span>واریز پاداش اعتبار و تایید</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent Coupon Redemptions Log */}
      {redemptions.length > 0 && (
        <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#13294B] dark:text-[#F5EFE4]">
            آخرین استفاده‌ها از کدهای تخفیف
          </h3>
          <div className="divide-y divide-[#EFE9DE] dark:divide-[#203049]">
            {redemptions.slice(0, 10).map((log) => (
              <div
                key={log.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums"
              >
                <div>
                  <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                    {log.userDisplayName}
                  </span>
                  <span className="mx-1.5 text-[#5C6470] dark:text-[#A9B5C7]">·</span>
                  <code dir="ltr" className="font-mono font-semibold text-[#B48A3E] dark:text-[#D4A95A]">
                    {log.code}
                  </code>
                </div>
                <div className="text-[#5C6470] dark:text-[#A9B5C7]">
                  تخفیف {log.discountAmountToman.toLocaleString('fa-IR')} تومان · پرداختی{' '}
                  <span className="font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                    {log.finalAmountToman.toLocaleString('fa-IR')} تومان
                  </span>
                  {log.bonusCredits > 0 ? ` (+${log.bonusCredits.toLocaleString('fa-IR')} اعتبار)` : ''}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
