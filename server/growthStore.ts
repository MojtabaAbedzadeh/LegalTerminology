import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '..', '.data');
const GROWTH_FILE = path.join(DATA_DIR, 'growth-store.json');

export const REFERRAL_REWARD_REFERRER_CREDITS = 15;
export const REFERRAL_REWARD_INVITEE_CREDITS = 10;

export interface CouponRecord {
  code: string;
  titleFa: string;
  discountPercent: number;
  bonusCredits: number;
  maxUses: number; // 0 = unlimited
  usedCount: number;
  minAmountToman: number;
  expiresAt: string | null; // ISO date string or null
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CouponRedemptionLog {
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

export interface ReferralUserProfile {
  uid: string;
  displayName: string;
  email: string;
  referralCode: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReferralRecord {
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

interface GrowthStoreState {
  coupons: CouponRecord[];
  redemptions: CouponRedemptionLog[];
  users: Record<string, ReferralUserProfile>;
  referrals: ReferralRecord[];
}

function createInitialStore(): GrowthStoreState {
  const now = new Date().toISOString();
  return {
    coupons: [
      {
        code: 'WELCOME20',
        titleFa: 'تخفیف خوش‌آمدگویی ۲۰٪ + ۱۰ اعتبار هدیه',
        discountPercent: 20,
        bonusCredits: 10,
        maxUses: 200,
        usedCount: 0,
        minAmountToman: 0,
        expiresAt: null,
        active: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    redemptions: [],
    users: {},
    referrals: [],
  };
}

function loadStore(): GrowthStoreState {
  try {
    if (!fs.existsSync(GROWTH_FILE)) {
      const initial = createInitialStore();
      saveStore(initial);
      return initial;
    }
    const raw = fs.readFileSync(GROWTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<GrowthStoreState>;
    return {
      coupons: Array.isArray(parsed.coupons) ? parsed.coupons : [],
      redemptions: Array.isArray(parsed.redemptions) ? parsed.redemptions : [],
      users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
      referrals: Array.isArray(parsed.referrals) ? parsed.referrals : [],
    };
  } catch {
    return createInitialStore();
  }
}

function saveStore(state: GrowthStoreState): void {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const tmpPath = `${GROWTH_FILE}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, GROWTH_FILE);
}

export function normalizeCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export function generateUserReferralCode(uid: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(`legal-ref-v1:${uid}`)
    .digest('hex')
    .slice(0, 6)
    .toUpperCase();
  return `LAW-${digest}`;
}

// --- Coupon Functions ---

export function listCoupons(): {
  coupons: CouponRecord[];
  recentRedemptions: CouponRedemptionLog[];
} {
  const store = loadStore();
  return {
    coupons: [...store.coupons].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    recentRedemptions: store.redemptions.slice(0, 40),
  };
}

export function upsertCoupon(input: {
  code: string;
  titleFa: string;
  discountPercent: number;
  bonusCredits?: number;
  maxUses?: number;
  minAmountToman?: number;
  expiresAt?: string | null;
  active?: boolean;
}): { ok: boolean; error?: string; coupon?: CouponRecord } {
  const cleanCode = normalizeCode(input.code || '');
  if (cleanCode.length < 3 || cleanCode.length > 24) {
    return { ok: false, error: 'کد تخفیف باید بین ۳ تا ۲۴ کاراکتر انگلیسی/عدد باشد.' };
  }

  const cleanTitle = String(input.titleFa || '').trim().slice(0, 120);
  if (!cleanTitle) {
    return { ok: false, error: 'عنوان فارسی کد تخفیف الزامی است.' };
  }

  const discountPercent = Math.floor(Number(input.discountPercent));
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 90) {
    return { ok: false, error: 'درصد تخفیف باید عددی بین ۰ تا ۹۰ باشد.' };
  }

  const bonusCredits = Math.max(0, Math.min(500, Math.floor(Number(input.bonusCredits) || 0)));
  if (discountPercent === 0 && bonusCredits === 0) {
    return { ok: false, error: 'حداقل یکی از درصد تخفیف یا اعتبار هدیه باید بیشتر از صفر باشد.' };
  }

  const maxUses = Math.max(0, Math.min(100000, Math.floor(Number(input.maxUses) || 0)));
  const minAmountToman = Math.max(0, Math.min(1000000000, Math.floor(Number(input.minAmountToman) || 0)));

  let expiresAt: string | null = null;
  if (typeof input.expiresAt === 'string' && input.expiresAt.trim()) {
    const d = new Date(input.expiresAt.trim());
    if (Number.isNaN(d.getTime())) {
      return { ok: false, error: 'فرمت تاریخ انقضا معتبر نیست.' };
    }
    expiresAt = d.toISOString();
  }

  const store = loadStore();
  const now = new Date().toISOString();
  const idx = store.coupons.findIndex((c) => c.code === cleanCode);

  if (idx >= 0) {
    const updated: CouponRecord = {
      ...store.coupons[idx],
      titleFa: cleanTitle,
      discountPercent,
      bonusCredits,
      maxUses,
      minAmountToman,
      expiresAt,
      active: typeof input.active === 'boolean' ? input.active : store.coupons[idx].active,
      updatedAt: now,
    };
    store.coupons[idx] = updated;
    saveStore(store);
    return { ok: true, coupon: updated };
  }

  const created: CouponRecord = {
    code: cleanCode,
    titleFa: cleanTitle,
    discountPercent,
    bonusCredits,
    maxUses,
    usedCount: 0,
    minAmountToman,
    expiresAt,
    active: input.active !== false,
    createdAt: now,
    updatedAt: now,
  };
  store.coupons.unshift(created);
  saveStore(store);
  return { ok: true, coupon: created };
}

export function toggleCouponActive(
  rawCode: string
): { ok: boolean; error?: string; coupon?: CouponRecord } {
  const cleanCode = normalizeCode(rawCode);
  const store = loadStore();
  const found = store.coupons.find((c) => c.code === cleanCode);
  if (!found) {
    return { ok: false, error: 'کد تخفیف مورد نظر یافت نشد.' };
  }
  found.active = !found.active;
  found.updatedAt = new Date().toISOString();
  saveStore(store);
  return { ok: true, coupon: found };
}

export function deleteCoupon(rawCode: string): { ok: boolean; error?: string } {
  const cleanCode = normalizeCode(rawCode);
  const store = loadStore();
  const before = store.coupons.length;
  store.coupons = store.coupons.filter((c) => c.code !== cleanCode);
  if (store.coupons.length === before) {
    return { ok: false, error: 'کد تخفیف مورد نظر یافت نشد.' };
  }
  saveStore(store);
  return { ok: true };
}

export interface CouponValidationResult {
  ok: boolean;
  error?: string;
  code?: string;
  titleFa?: string;
  discountPercent?: number;
  bonusCredits?: number;
  originalAmountToman?: number;
  discountAmountToman?: number;
  finalAmountToman?: number;
}

export function validateCouponForAmount(
  rawCode: string,
  amountToman: number
): CouponValidationResult {
  const cleanCode = normalizeCode(rawCode || '');
  if (!cleanCode) {
    return { ok: false, error: 'لطفاً کد تخفیف را وارد کنید.' };
  }

  const safeAmount = Math.max(0, Math.floor(Number(amountToman) || 0));
  const store = loadStore();
  const coupon = store.coupons.find((c) => c.code === cleanCode);
  if (!coupon) {
    return { ok: false, error: 'کد تخفیف واردشده معتبر نیست.' };
  }
  if (!coupon.active) {
    return { ok: false, error: 'این کد تخفیف در حال حاضر غیرفعال است.' };
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
    return { ok: false, error: 'مهلت استفاده از این کد تخفیف به پایان رسیده است.' };
  }
  if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) {
    return { ok: false, error: 'ظرفیت استفاده از این کد تخفیف تکمیل شده است.' };
  }
  if (coupon.minAmountToman > 0 && safeAmount < coupon.minAmountToman) {
    return {
      ok: false,
      error: `این کد تخفیف برای سفارش‌های بالای ${coupon.minAmountToman.toLocaleString('fa-IR')} تومان معتبر است.`,
    };
  }

  const discountAmountToman = Math.round((safeAmount * coupon.discountPercent) / 100);
  const finalAmountToman = Math.max(0, safeAmount - discountAmountToman);

  return {
    ok: true,
    code: coupon.code,
    titleFa: coupon.titleFa,
    discountPercent: coupon.discountPercent,
    bonusCredits: coupon.bonusCredits,
    originalAmountToman: safeAmount,
    discountAmountToman,
    finalAmountToman,
  };
}

export function redeemCoupon(params: {
  code: string;
  amountToman: number;
  userUid: string;
  userDisplayName: string;
}): CouponValidationResult {
  const checked = validateCouponForAmount(params.code, params.amountToman);
  if (!checked.ok || !checked.code) {
    return checked;
  }

  const store = loadStore();
  const coupon = store.coupons.find((c) => c.code === checked.code);
  if (!coupon) {
    return { ok: false, error: 'کد تخفیف یافت نشد.' };
  }

  coupon.usedCount += 1;
  coupon.updatedAt = new Date().toISOString();

  const log: CouponRedemptionLog = {
    id: `red-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    code: coupon.code,
    userUid: params.userUid,
    userDisplayName: params.userDisplayName.slice(0, 120) || 'کاربر حقوقی',
    originalAmountToman: checked.originalAmountToman || 0,
    discountAmountToman: checked.discountAmountToman || 0,
    finalAmountToman: checked.finalAmountToman || 0,
    bonusCredits: coupon.bonusCredits,
    redeemedAt: new Date().toISOString(),
  };

  store.redemptions.unshift(log);
  store.redemptions = store.redemptions.slice(0, 200);
  saveStore(store);

  return checked;
}

// --- Referral Functions ---

export interface UserReferralSummary {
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

export function registerOrGetUserReferral(params: {
  uid: string;
  displayName: string;
  email: string;
}): UserReferralSummary {
  const store = loadStore();
  const now = new Date().toISOString();
  const existing = store.users[params.uid];
  const referralCode = existing?.referralCode || generateUserReferralCode(params.uid);

  store.users[params.uid] = {
    uid: params.uid,
    displayName: (params.displayName || params.email.split('@')[0] || 'کاربر حقوقی').slice(0, 120),
    email: params.email.toLowerCase().slice(0, 160),
    referralCode,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  saveStore(store);

  const myInvites = store.referrals.filter((r) => r.referrerUid === params.uid);
  const pendingRewardCount = myInvites.filter((r) => r.status === 'pending_reward').length;
  const rewardedCount = myInvites.filter((r) => r.status === 'rewarded').length;
  const totalCreditsEarned = myInvites
    .filter((r) => r.status === 'rewarded')
    .reduce((sum, r) => sum + r.rewardReferrerCredits, 0);

  const claimed = store.referrals.find((r) => r.inviteeUid === params.uid) || null;

  return {
    referralCode,
    referredCount: myInvites.length,
    pendingRewardCount,
    rewardedCount,
    totalCreditsEarned,
    rewardReferrerCredits: REFERRAL_REWARD_REFERRER_CREDITS,
    rewardInviteeCredits: REFERRAL_REWARD_INVITEE_CREDITS,
    claimedReferral: claimed
      ? {
          referralCode: claimed.referralCode,
          referrerName: claimed.referrerName,
          status: claimed.status,
          createdAt: claimed.createdAt,
        }
      : null,
    recentInvites: myInvites.slice(0, 12).map((r) => ({
      id: r.id,
      inviteeName: r.inviteeName,
      status: r.status,
      createdAt: r.createdAt,
    })),
  };
}

export function claimReferralCode(params: {
  inviteeUid: string;
  inviteeName: string;
  inviteeEmail: string;
  rawCode: string;
}): { ok: boolean; error?: string; summary?: UserReferralSummary } {
  const cleanCode = normalizeCode(params.rawCode || '');
  if (!cleanCode) {
    return { ok: false, error: 'لطفاً کد دعوت معتبر وارد کنید.' };
  }

  // Ensure invitee is registered
  registerOrGetUserReferral({
    uid: params.inviteeUid,
    displayName: params.inviteeName,
    email: params.inviteeEmail,
  });

  const store = loadStore();

  const alreadyClaimed = store.referrals.find((r) => r.inviteeUid === params.inviteeUid);
  if (alreadyClaimed) {
    return {
      ok: false,
      error: `شما قبلاً کد دعوت ${alreadyClaimed.referralCode} را ثبت کرده‌اید.`,
    };
  }

  const referrer = Object.values(store.users).find((u) => u.referralCode === cleanCode);
  if (!referrer) {
    return {
      ok: false,
      error: 'کد دعوت واردشده در سامانه یافت نشد. از دوست خود بخواهید ابتدا وارد بخش حساب کاربری شود.',
    };
  }

  if (referrer.uid === params.inviteeUid) {
    return {
      ok: false,
      error: 'امکان ثبت کد دعوت خودتان وجود ندارد.',
    };
  }

  const now = new Date().toISOString();
  const inviteeProfile = store.users[params.inviteeUid];
  const record: ReferralRecord = {
    id: `ref-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    referralCode: referrer.referralCode,
    referrerUid: referrer.uid,
    referrerName: referrer.displayName,
    referrerEmail: referrer.email,
    inviteeUid: params.inviteeUid,
    inviteeName: inviteeProfile?.displayName || params.inviteeName || 'کاربر حقوقی',
    inviteeEmail: inviteeProfile?.email || params.inviteeEmail.toLowerCase(),
    rewardReferrerCredits: REFERRAL_REWARD_REFERRER_CREDITS,
    rewardInviteeCredits: REFERRAL_REWARD_INVITEE_CREDITS,
    status: 'pending_reward',
    createdAt: now,
    rewardedAt: null,
  };

  store.referrals.unshift(record);
  saveStore(store);

  const summary = registerOrGetUserReferral({
    uid: params.inviteeUid,
    displayName: params.inviteeName,
    email: params.inviteeEmail,
  });
  return { ok: true, summary };
}

export function listAdminReferrals(): {
  referrals: ReferralRecord[];
  totalRegisteredUsers: number;
  pendingCount: number;
  rewardedCount: number;
} {
  const store = loadStore();
  const referrals = [...store.referrals].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    referrals,
    totalRegisteredUsers: Object.keys(store.users).length,
    pendingCount: referrals.filter((r) => r.status === 'pending_reward').length,
    rewardedCount: referrals.filter((r) => r.status === 'rewarded').length,
  };
}

export function markReferralRewarded(
  referralId: string
): { ok: boolean; error?: string; referral?: ReferralRecord } {
  const cleanId = String(referralId || '').trim();
  const store = loadStore();
  const found = store.referrals.find((r) => r.id === cleanId);
  if (!found) {
    return { ok: false, error: 'رکورد دعوت مورد نظر یافت نشد.' };
  }
  found.status = 'rewarded';
  found.rewardedAt = new Date().toISOString();
  saveStore(store);
  return { ok: true, referral: found };
}
