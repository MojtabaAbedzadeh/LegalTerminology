import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Type } from '@google/genai';
import {
  clearProviderKey,
  generateStructuredLegalJson,
  getPublicAiConfig,
  setActiveProvider,
  testProviderConnection,
  updateFeatureRoutes,
  updateGlobalAiSettings,
  updateProviderConfig,
} from './server/aiProviders';
import {
  claimReferralCode,
  deleteCoupon,
  listAdminReferrals,
  listCoupons,
  markReferralRewarded,
  redeemCoupon,
  registerOrGetUserReferral,
  toggleCouponActive,
  upsertCoupon,
  validateCouponForAmount,
} from './server/growthStore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const ADMIN_EMAILS = new Set([
  'stellarwanderer2000@gmail.com',
  'mojtabaa.abedzadeh@gmail.com',
]);

function loadFirebaseWebApiKey(): string | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return typeof parsed.apiKey === 'string' && parsed.apiKey.trim() ? parsed.apiKey.trim() : null;
  } catch {
    return null;
  }
}

const FIREBASE_WEB_API_KEY = loadFirebaseWebApiKey();

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  isAdmin: boolean;
}

type AuthenticatedRequest = express.Request & {
  authUser?: VerifiedFirebaseUser;
};

async function verifyFirebaseUserToken(
  idToken: string
): Promise<{ ok: boolean; user?: VerifiedFirebaseUser; status: number; error?: string }> {
  if (!FIREBASE_WEB_API_KEY) {
    return { ok: false, status: 500, error: 'پیکربندی احراز هویت سرور یافت نشد.' };
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!resp.ok) {
      return { ok: false, status: 401, error: 'نشست کاربری نامعتبر یا منقضی شده است. لطفاً دوباره وارد شوید.' };
    }

    const data = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        displayName?: string;
        emailVerified?: boolean;
      }>;
    };
    const account = data.users?.[0];
    const uid = (account?.localId || '').trim();
    const email = (account?.email || '').toLowerCase().trim();
    const displayName = (account?.displayName || email.split('@')[0] || 'کاربر حقوقی').trim();
    const emailVerified = Boolean(account?.emailVerified);

    if (!account || !uid || !email) {
      return { ok: false, status: 401, error: 'اطلاعات حساب کاربری معتبر نیست.' };
    }

    return {
      ok: true,
      status: 200,
      user: {
        uid,
        email,
        displayName,
        emailVerified,
        isAdmin: emailVerified && ADMIN_EMAILS.has(email),
      },
    };
  } catch {
    return { ok: false, status: 503, error: 'خطا در بررسی احراز هویت کاربر. لطفاً دوباره تلاش کنید.' };
  }
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    res.status(401).json({ error: 'توکن احراز هویت ارسال نشده است.' });
    return;
  }

  const check = await verifyFirebaseUserToken(match[1].trim());
  if (!check.ok || !check.user) {
    res.status(check.status).json({ error: check.error });
    return;
  }

  req.authUser = check.user;
  next();
}

async function requireAdmin(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    res.status(401).json({ error: 'توکن احراز هویت ارسال نشده است.' });
    return;
  }

  const check = await verifyFirebaseUserToken(match[1].trim());
  if (!check.ok || !check.user) {
    res.status(check.status).json({ error: check.error });
    return;
  }

  if (!check.user.isAdmin) {
    res.status(403).json({
      error: 'دسترسی غیرمجاز: فقط مدیر سیستم مجاز به انجام این عملیات است.',
    });
    return;
  }

  req.authUser = check.user;
  next();
}

function handleAiError(res: express.Response, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  console.warn('AI request failed:', message);

  if (message.includes('NO_PROVIDER_CONFIGURED')) {
    res.status(503).json({
      error:
        'سرویس دستیار هوشمند در حال حاضر فعال نیست. مدیر سیستم می‌تواند از پنل مدیریت یک سرویس هوش مصنوعی ایرانی یا خارجی را تنظیم کند.',
    });
    return;
  }

  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
    res.status(503).json({
      error: 'کلید سرویس هوش مصنوعی فعال نامعتبر است یا دسترسی ندارد. لطفاً از پنل مدیریت بررسی کنید.',
    });
    return;
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    res.status(429).json({
      error: 'سقف درخواست‌ها یا اعتبار سرویس هوش مصنوعی پر شده است. لطفاً کمی بعد دوباره امتحان کنید.',
    });
    return;
  }

  res.status(500).json({
    error: 'خطا در ارتباط با دستیار هوش مصنوعی. لطفاً اتصال اینترنت یا تنظیمات سرویس را بررسی کنید.',
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // --- Admin AI Providers Management Endpoints (Iranian & Foreign) ---
  app.get('/api/admin/ai-providers', requireAdmin, (_req, res) => {
    res.json(getPublicAiConfig());
  });

  app.put('/api/admin/ai-providers/:providerId', requireAdmin, (req, res) => {
    const providerId = String(req.params.providerId || '').trim();
    const { apiKey, baseUrl, model } = (req.body || {}) as {
      apiKey?: string;
      baseUrl?: string;
      model?: string;
    };

    const result = updateProviderConfig(providerId, { apiKey, baseUrl, model });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.config);
  });

  app.delete('/api/admin/ai-providers/:providerId/key', requireAdmin, (req, res) => {
    const providerId = String(req.params.providerId || '').trim();
    const result = clearProviderKey(providerId);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.config);
  });

  app.post('/api/admin/ai-providers/:providerId/activate', requireAdmin, (req, res) => {
    const providerId = String(req.params.providerId || '').trim();
    const result = setActiveProvider(providerId);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.config);
  });

  app.post('/api/admin/ai-providers/:providerId/test', requireAdmin, async (req, res) => {
    const providerId = String(req.params.providerId || '').trim();
    const result = await testProviderConnection(providerId);
    res.json(result);
  });

  app.put('/api/admin/ai-settings', requireAdmin, (req, res) => {
    const { fallbackToGemini } = (req.body || {}) as { fallbackToGemini?: boolean };
    const config = updateGlobalAiSettings({ fallbackToGemini });
    res.json(config);
  });

  app.put('/api/admin/ai-feature-routes', requireAdmin, (req, res) => {
    const { featureRoutes } = (req.body || {}) as {
      featureRoutes?: Record<string, { providerId?: string; model?: string }>;
    };
    const result = updateFeatureRoutes(featureRoutes || {});
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.config);
  });

  // --- Growth: Discount Codes (Coupons) & Referral Links ---
  app.post('/api/coupons/validate', (req, res) => {
    const { code, amountToman } = (req.body || {}) as {
      code?: string;
      amountToman?: number;
    };
    const result = validateCouponForAmount(String(code || ''), Number(amountToman) || 0);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/coupons/redeem', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { code, amountToman } = (req.body || {}) as {
      code?: string;
      amountToman?: number;
    };
    const result = redeemCoupon({
      code: String(code || ''),
      amountToman: Number(amountToman) || 0,
      userUid: authUser.uid,
      userDisplayName: authUser.displayName,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.get('/api/admin/coupons', requireAdmin, (_req, res) => {
    res.json(listCoupons());
  });

  app.post('/api/admin/coupons', requireAdmin, (req, res) => {
    const body = (req.body || {}) as {
      code?: string;
      titleFa?: string;
      discountPercent?: number;
      bonusCredits?: number;
      maxUses?: number;
      minAmountToman?: number;
      expiresAt?: string | null;
      active?: boolean;
    };
    const result = upsertCoupon({
      code: String(body.code || ''),
      titleFa: String(body.titleFa || ''),
      discountPercent: Number(body.discountPercent ?? 0),
      bonusCredits: Number(body.bonusCredits ?? 0),
      maxUses: Number(body.maxUses ?? 0),
      minAmountToman: Number(body.minAmountToman ?? 0),
      expiresAt: body.expiresAt ?? null,
      active: body.active,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ coupon: result.coupon, ...listCoupons() });
  });

  app.patch('/api/admin/coupons/:code/toggle', requireAdmin, (req, res) => {
    const result = toggleCouponActive(String(req.params.code || ''));
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({ coupon: result.coupon, ...listCoupons() });
  });

  app.delete('/api/admin/coupons/:code', requireAdmin, (req, res) => {
    const result = deleteCoupon(String(req.params.code || ''));
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json(listCoupons());
  });

  app.get('/api/referrals/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const summary = registerOrGetUserReferral({
      uid: authUser.uid,
      displayName: authUser.displayName,
      email: authUser.email,
    });
    res.json(summary);
  });

  app.post('/api/referrals/claim', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { code } = (req.body || {}) as { code?: string };
    const result = claimReferralCode({
      inviteeUid: authUser.uid,
      inviteeName: authUser.displayName,
      inviteeEmail: authUser.email,
      rawCode: String(code || ''),
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.summary);
  });

  app.get('/api/admin/referrals', requireAdmin, (_req, res) => {
    res.json(listAdminReferrals());
  });

  app.post('/api/admin/referrals/:referralId/mark-rewarded', requireAdmin, (req, res) => {
    const result = markReferralRewarded(String(req.params.referralId || ''));
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({ referral: result.referral, ...listAdminReferrals() });
  });

  // 1. Term Analysis & Comparison
  app.post('/api/ai/analyze', requireAuth, async (req, res) => {
    try {
      const { term, branchLabel, mode, secondTerm } = req.body as {
        term?: string;
        branchLabel?: string;
        mode?: 'term' | 'compare';
        secondTerm?: string;
      };

      const cleanTerm = typeof term === 'string' ? term.trim() : '';
      const cleanSecond = typeof secondTerm === 'string' ? secondTerm.trim() : '';
      const cleanBranch = typeof branchLabel === 'string' ? branchLabel.trim() : 'حقوق عمومی و خصوصی';
      const activeMode = mode === 'compare' && cleanSecond ? 'compare' : 'term';

      if (!cleanTerm || cleanTerm.length > 200) {
        res.status(400).json({ error: 'لطفاً یک اصطلاح حقوقی معتبر (حداکثر ۲۰۰ کاراکتر) وارد کنید.' });
        return;
      }

      if (activeMode === 'compare' && cleanSecond.length > 200) {
        res.status(400).json({ error: 'اصطلاح دوم بیش از حد مجاز طولانی است.' });
        return;
      }

      const systemInstruction =
        'تو یک استاد تمام حقوق و وکیل پایه یک دادگستری مسلط به نظام حقوقی ایران و اصطلاحات حقوق تطبیقی انگلیسی/لاتین هستی. ' +
        'پاسخ‌ها باید کاملاً مستند، دقیق، به زبان فارسی فصیح حقوقی و کوتاه و کاربردی برای مطالعه در گوشی هوشمند باشند. ' +
        'اگر استناد قانونی مشخصی در قوانین ایران یا آرای وحدت رویه وجود دارد ذکر کن، و در صورت تطبیقی بودن یا عدم قطعیت به جای ساختن شماره ماده جعلی، به اصول کلی یا عنوان قانون اشاره کن.';

      const userPrompt =
        activeMode === 'compare'
          ? `دو اصطلاح حقوقی «${cleanTerm}» و «${cleanSecond}» را در شاخه ${cleanBranch} مقایسه و تحلیل کن. تعریف فشرده و دقیق، معادل‌های انگلیسی، ۲ مثال عملی و ملموس (در قرارداد یا دادگاه) و مهم‌ترین وجوه افتراق آن‌ها را در قالب ساختار خروجی ارائه بده.`
          : `اصطلاح حقوقی «${cleanTerm}» (در گرایش ${cleanBranch}) را تحلیل کن. تعریف دقیق، معادل انگلیسی/لاتین معتبر، ۲ مثال کاربردی در قرارداد یا پرونده قضایی، مبنای قانونی مرتبط و تفاوت کلیدی آن با مفاهیم نزدیک را ارائه بده.`;

      const { data: parsed } = await generateStructuredLegalJson({
        featureId: activeMode === 'compare' ? 'compare' : 'analyze',
        systemInstruction,
        userPrompt,
        maxTokens: 1600,
        jsonContract: `{
  "titleFa": "عنوان فارسی اصطلاح یا عنوان مقایسه دو اصطلاح",
  "titleEn": "معادل انگلیسی یا لاتین دقیق",
  "branch": "یکی از مقادیر: civil | criminal | commercial | procedure | public",
  "branchLabel": "نام فارسی شاخه حقوقی",
  "summary": "تعریف دقیق و تحلیلی به فارسی فصیح (۳ تا ۵ جمله)",
  "legalBasis": "مبنای قانونی یا مواد مرتبط در قوانین ایران",
  "examples": ["مثال عملی ۱", "مثال عملی ۲"],
  "comparisonPoints": ["نکته آزمونی یا وجه افتراق ۱", "نکته ۲", "نکته ۳"]
}`,
        geminiSchema: {
          type: Type.OBJECT,
          properties: {
            titleFa: {
              type: Type.STRING,
              description: 'عنوان فارسی اصطلاح یا عنوان مقایسه دو اصطلاح',
            },
            titleEn: {
              type: Type.STRING,
              description: 'معادل انگلیسی یا لاتین دقیق (در حالت مقایسه هر دو معادل با vs جدا شوند)',
            },
            branch: {
              type: Type.STRING,
              description: 'یکی از مقادیر: civil, criminal, commercial, procedure, public',
            },
            branchLabel: {
              type: Type.STRING,
              description: 'نام فارسی شاخه حقوقی',
            },
            summary: {
              type: Type.STRING,
              description: 'تعریف دقیق و تحلیلی به فارسی فصیح (۳ تا ۵ جمله)',
            },
            legalBasis: {
              type: Type.STRING,
              description: 'مبنای قانونی یا مواد مرتبط در قوانین ایران یا اصول حقوقی',
            },
            examples: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'حداقل ۲ مثال عملی و ملموس در پرونده قضایی یا متن قرارداد',
            },
            comparisonPoints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'نکات آزمونی و وجوه افتراق با اصطلاحات مشابه (۳ تا ۴ نکته کوتاه)',
            },
          },
          required: [
            'titleFa',
            'titleEn',
            'branch',
            'branchLabel',
            'summary',
            'legalBasis',
            'examples',
            'comparisonPoints',
          ],
        },
      });

      res.json({
        mode: activeMode,
        query: activeMode === 'compare' ? `${cleanTerm} در برابر ${cleanSecond}` : cleanTerm,
        ...parsed,
      });
    } catch (err: unknown) {
      handleAiError(res, err);
    }
  });

  // 2. AI Petition & Legal Brief Drafter (تنظیم دادخواست، شکواییه و لایحه)
  app.post('/api/ai/petition', requireAuth, async (req, res) => {
    try {
      const {
        documentType,
        courtType,
        subjectTitle,
        partyRole,
        claimAmount,
        facts,
        evidenceNotes,
      } = req.body as {
        documentType?: string;
        courtType?: string;
        subjectTitle?: string;
        partyRole?: string;
        claimAmount?: string;
        facts?: string;
        evidenceNotes?: string;
      };

      const cleanDocType = typeof documentType === 'string' ? documentType.trim().slice(0, 80) : 'دادخواست حقوقی بدوی';
      const cleanCourt = typeof courtType === 'string' ? courtType.trim().slice(0, 120) : 'دادگاه عمومی حقوقی';
      const cleanSubject = typeof subjectTitle === 'string' ? subjectTitle.trim() : '';
      const cleanRole = typeof partyRole === 'string' ? partyRole.trim().slice(0, 60) : 'خواهان / شاکی';
      const cleanAmount = typeof claimAmount === 'string' ? claimAmount.trim().slice(0, 120) : '';
      const cleanFacts = typeof facts === 'string' ? facts.trim() : '';
      const cleanEvidence = typeof evidenceNotes === 'string' ? evidenceNotes.trim().slice(0, 500) : '';

      if (!cleanSubject || cleanSubject.length > 250) {
        res.status(400).json({ error: 'لطفاً عنوان خواسته یا موضوع دعوا را مشخص کنید (حداکثر ۲۵۰ کاراکتر).' });
        return;
      }

      if (!cleanFacts || cleanFacts.length < 15 || cleanFacts.length > 3500) {
        res.status(400).json({ error: 'لطفاً شرح ماوقع را با جزئیات کافی (حداقل ۱۵ و حداکثر ۳۵۰۰ کاراکتر) وارد کنید.' });
        return;
      }

      const systemInstruction =
        'تو یک وکیل پایه یک دادگستری با تجربه و مسلط به آیین نگارش دادخواست، شکواییه، لایحه دفاعیه و اظهارنامه در محاکم قضایی ایران (نظام ثنا / دفاتر خدمات الکترونیک قضایی) هستی. ' +
        'متن باید کاملاً رسمی، مستدل، مطابق با ساختار استاندارد فرم‌های قضایی ایران، دارای استناد دقیق به مواد قانون مدنی، قانون آیین دادرسی مدنی/کیفری، قانون تجارت یا قوانین خاص مرتبط و عاری از حاشیه‌پردازی باشد. ' +
        'در جاهایی که مشخصات هویتی واقعی نیاز است از عبارات جایگزین استاندارد مثل [نام و نام خانوادگی] یا [شماره ملی] استفاده کن و هرگز شماره ماده یا شماره رأی وحدت رویه جعلی نساز.';

      const userPrompt = `
یک پیش‌نویس کامل و قابل استفاده در دفاتر خدمات الکترونیک قضایی تنظیم کن:
- نوع برگه قضایی: ${cleanDocType}
- مرجع رسیدگی پیشنهادی: ${cleanCourt}
- سمت متقاضی: ${cleanRole}
- موضوع خواسته / عنوان: ${cleanSubject}
- بهای خواسته / مبلغ مورد مطالبه: ${cleanAmount || 'تعیین‌نشده / غیرمالی یا نیازمند تقویم'}
- شرح ماوقع و وقایع پرونده: ${cleanFacts}
- مدارک و مستندات اعلام‌شده: ${cleanEvidence || 'بر اساس شرح ماوقع پیشنهاد شود'}
`;

      const { data: parsed } = await generateStructuredLegalJson({
        featureId: 'petition',
        systemInstruction,
        userPrompt,
        maxTokens: 2800,
        jsonContract: `{
  "documentType": "نوع برگه قضایی تنظیم‌شده",
  "courtTitle": "عنوان دقیق مرجع قضایی",
  "plaintiffRole": "عنوان سمت اول",
  "defendantRole": "عنوان سمت مقابل",
  "subjectTitle": "عبارت استاندارد ستون خواسته",
  "claimValuation": "نحوه تقویم و بهای خواسته",
  "evidenceList": ["دلیل ۱", "دلیل ۲", "دلیل ۳", "دلیل ۴"],
  "legalCitations": ["ماده قانونی ۱", "ماده قانونی ۲", "ماده قانونی ۳"],
  "bodyText": "متن کامل و رسمی شرح دادخواست یا لایحه",
  "proceduralWarnings": ["نکته شکلی یا هشدار ۱", "نکته ۲", "نکته ۳"]
}`,
        geminiSchema: {
          type: Type.OBJECT,
          properties: {
            documentType: { type: Type.STRING, description: 'نوع برگه قضایی تنظیم‌شده' },
            courtTitle: { type: Type.STRING, description: 'عنوان دقیق مرجع قضایی خطاب قرار گرفته‌شده' },
            plaintiffRole: { type: Type.STRING, description: 'عنوان سمت اول (مثلاً خواهان یا شاکی یا تجدیدنظرخواه)' },
            defendantRole: { type: Type.STRING, description: 'عنوان سمت مقابل (مثلاً خوانده یا مشتکی‌عنه یا تجدیدنظرخوانده)' },
            subjectTitle: { type: Type.STRING, description: 'عبارت استاندارد ستون خواسته در فرم دادخواست' },
            claimValuation: { type: Type.STRING, description: 'نحوه تقویم و بهای خواسته (مالی یا غیرمالی)' },
            evidenceList: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'فهرست دلایل و منضمات استاندارد برای درج در ستون دلایل (۴ تا ۸ مورد)',
            },
            legalCitations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'مواد قانونی و اصول مرتبط مستند در متن (۳ تا ۶ مورد)',
            },
            bodyText: {
              type: Type.STRING,
              description: 'متن کامل و رسمی شرح دادخواست یا لایحه با خطاب «ریاست محترم ...»، مقدمه، شرح حقوقی مستدل و خواسته نهایی «صدور حکم مقتضی»',
            },
            proceduralWarnings: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'نکات شکلی، صلاحیت دادگاه، مواعد قانونی، هزینه دادرسی یا هشدارهای پیش از ثبت (۳ تا ۵ نکته)',
            },
          },
          required: [
            'documentType',
            'courtTitle',
            'plaintiffRole',
            'defendantRole',
            'subjectTitle',
            'claimValuation',
            'evidenceList',
            'legalCitations',
            'bodyText',
            'proceduralWarnings',
          ],
        },
      });

      res.json({ kind: 'petition', ...parsed });
    } catch (err: unknown) {
      handleAiError(res, err);
    }
  });

  // 3. Bilingual Contract Clause Drafter (پیش‌نویس بندهای قراردادی دوزبانه)
  app.post('/api/ai/clause', requireAuth, async (req, res) => {
    try {
      const { contractContext, selectedTerms, customGoal } = req.body as {
        contractContext?: string;
        selectedTerms?: string[];
        customGoal?: string;
      };

      const cleanContext = typeof contractContext === 'string' ? contractContext.trim().slice(0, 150) : 'قرارداد تجاری و خدمات';
      const termsList = Array.isArray(selectedTerms)
        ? selectedTerms.map((t) => String(t).trim()).filter(Boolean).slice(0, 5)
        : [];
      const cleanGoal = typeof customGoal === 'string' ? customGoal.trim().slice(0, 800) : '';

      if (termsList.length === 0 && !cleanGoal) {
        res.status(400).json({ error: 'لطفاً حداقل یک اصطلاح حقوقی یا هدف قراردادی را مشخص کنید.' });
        return;
      }

      const { data: parsed } = await generateStructuredLegalJson({
        featureId: 'clause',
        systemInstruction:
          'تو یک مشاور ارشد قراردادهای داخلی و بین‌المللی مسلط به نگارش حقوقی دوزبانه فارسی و انگلیسی هستی. خروجی باید دقیق، عملیاتی و آماده درج در متن قرارداد باشد.',
        userPrompt: `برای «${cleanContext}» یک بند قراردادی استاندارد و حرفه‌ای به دو زبان فارسی (مطابق قانون مدنی و تجارت ایران) و انگلیسی (مطابق استاندارد قراردادهای بین‌المللی) بر اساس مفاهیم زیر تنظیم کن:
مفاهیم انتخاب‌شده: ${termsList.join('، ') || 'توافقی'}
توضیحات تکمیلی: ${cleanGoal || 'پوشش کامل حقوق و تعهدات طرفین و ضمانت اجرا'}`,
        maxTokens: 2000,
        jsonContract: `{
  "clauseTitleFa": "عنوان فارسی ماده یا بند قراردادی",
  "clauseTitleEn": "Exact English Contract Clause Title",
  "clauseTextFa": "متن حقوقی کامل و مستحکم بند به زبان فارسی",
  "clauseTextEn": "Full standard legal English clause text",
  "riskNotes": ["نکته ریسک ۱", "نکته ریسک ۲", "نکته ریسک ۳"]
}`,
        geminiSchema: {
          type: Type.OBJECT,
          properties: {
            clauseTitleFa: { type: Type.STRING, description: 'عنوان فارسی ماده یا بند قراردادی' },
            clauseTitleEn: { type: Type.STRING, description: 'عنوان انگلیسی دقیق ماده قراردادی' },
            clauseTextFa: { type: Type.STRING, description: 'متن حقوقی کامل و مستحکم بند به زبان فارسی' },
            clauseTextEn: { type: Type.STRING, description: 'متن معادل استاندارد به زبان انگلیسی حقوقی' },
            riskNotes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '۳ تا ۴ نکته ریسک و توصیه پیش از امضا',
            },
          },
          required: ['clauseTitleFa', 'clauseTitleEn', 'clauseTextFa', 'clauseTextEn', 'riskNotes'],
        },
      });

      res.json({
        kind: 'clause',
        contractContext: cleanContext,
        ...parsed,
      });
    } catch (err: unknown) {
      handleAiError(res, err);
    }
  });

  // 4. AI Contract Risk Reviewer (بررسی و ریسک‌سنجی قرارداد)
  app.post('/api/ai/review-contract', requireAuth, async (req, res) => {
    try {
      const { contractText, contractType, partyRole } = req.body as {
        contractText?: string;
        contractType?: string;
        partyRole?: string;
      };

      const cleanText = typeof contractText === 'string' ? contractText.trim() : '';
      const cleanType = typeof contractType === 'string' ? contractType.trim().slice(0, 120) : 'قرارداد عمومی / تجاری';
      const cleanRole = typeof partyRole === 'string' ? partyRole.trim().slice(0, 80) : 'طرف اول / کارفرما';

      if (!cleanText || cleanText.length < 30 || cleanText.length > 15000) {
        res.status(400).json({
          error: 'لطفاً متن قرارداد یا بندهای مورد بررسی را وارد کنید (حداقل ۳۰ و حداکثر ۱۵٬۰۰۰ کاراکتر).',
        });
        return;
      }

      const systemInstruction =
        'تو یک وکیل ارشد قراردادهای تجاری و مدنی مسلط به قانون مدنی، قانون تجارت، قانون کار، قانون روابط موجر و مستأجر و قوانین آمره ایران هستی. ' +
        'متن قرارداد ارائه‌شده را از دیدگاه حقوقی طرف مشخص‌شده تحلیل کن، بندهای پرریسک، ابهامات خطرناک و تعارض با قوانین آمره را کشف کن و متن اصلاح‌شده دقیق و قابل جایگزینی برای هر ریسک پیشنهاد بده. هرگز شماره ماده جعلی نساز.';

      const userPrompt = `
قرارداد زیر را از زاویه منافع «${cleanRole}» در قالب «${cleanType}» بررسی و ریسک‌سنجی کن:

--- متن قرارداد ---
${cleanText}
--- پایان متن ---
`;

      const { data: parsed } = await generateStructuredLegalJson({
        featureId: 'review_contract',
        systemInstruction,
        userPrompt,
        maxTokens: 3200,
        jsonContract: `{
  "overallRiskLevel": "یکی از مقادیر: low | medium | high",
  "summaryFa": "ارزیابی کلی قرارداد و مهم‌ترین خطرها در ۳ تا ۴ جمله",
  "risks": [
    {
      "clauseRef": "اشاره به ماده یا موضوع بند",
      "title": "عنوان کوتاه ریسک",
      "severity": "high | medium | low",
      "issueFa": "توضیح دقیق ریسک یا ابهام",
      "legalConflictFa": "تعارض با قانون آمره یا اثر حقوقی نامطلوب",
      "suggestedRewriteFa": "متن جایگزین و اصلاح‌شده پیشنهادی برای درج در قرارداد"
    }
  ],
  "missingClauses": ["بند حفاظتی مهمی که در قرارداد جا افتاده ۱", "بند ۲", "بند ۳"],
  "negotiationTips": ["توصیه عملی پیش از امضا ۱", "توصیه ۲", "توصیه ۳"]
}`,
        geminiSchema: {
          type: Type.OBJECT,
          properties: {
            overallRiskLevel: { type: Type.STRING, description: 'low یا medium یا high' },
            summaryFa: { type: Type.STRING, description: 'جمع‌بندی مدیریتی و حقوقی ریسک قرارداد' },
            risks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  clauseRef: { type: Type.STRING, description: 'شماره ماده یا بخش مرتبط در متن' },
                  title: { type: Type.STRING, description: 'عنوان ریسک' },
                  severity: { type: Type.STRING, description: 'high یا medium یا low' },
                  issueFa: { type: Type.STRING, description: 'شرح ریسک یا ابهام قراردادی' },
                  legalConflictFa: { type: Type.STRING, description: 'تعارض با قوانین آمره یا تبعات حقوقی' },
                  suggestedRewriteFa: { type: Type.STRING, description: 'متن اصلاح‌شده آماده جایگزینی' },
                },
                required: ['clauseRef', 'title', 'severity', 'issueFa', 'legalConflictFa', 'suggestedRewriteFa'],
              },
            },
            missingClauses: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'بندهای حفاظتی مهم که در متن وجود ندارند (۳ تا ۵ مورد)',
            },
            negotiationTips: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'توصیه‌های عملی پیش از امضا (۲ تا ۴ مورد)',
            },
          },
          required: ['overallRiskLevel', 'summaryFa', 'risks', 'missingClauses', 'negotiationTips'],
        },
      });

      res.json(parsed);
    } catch (err: unknown) {
      handleAiError(res, err);
    }
  });

  // 5. AI Court Verdict & Case Analyzer (خلاصه‌ساز رأی دادگاه و استخراج جهات تجدیدنظر)
  app.post('/api/ai/analyze-verdict', requireAuth, async (req, res) => {
    try {
      const { verdictText, caseType, clientPosition } = req.body as {
        verdictText?: string;
        caseType?: string;
        clientPosition?: string;
      };

      const cleanText = typeof verdictText === 'string' ? verdictText.trim() : '';
      const cleanCaseType = typeof caseType === 'string' ? caseType.trim().slice(0, 100) : 'دعوای حقوقی';
      const cleanPosition = typeof clientPosition === 'string' ? clientPosition.trim().slice(0, 100) : 'محکوم‌علیه (متقاضی تجدیدنظر/نقض)';

      if (!cleanText || cleanText.length < 30 || cleanText.length > 15000) {
        res.status(400).json({
          error: 'لطفاً متن رأی دادگاه یا شرح پرونده را وارد کنید (حداقل ۳۰ و حداکثر ۱۵٬۰۰۰ کاراکتر).',
        });
        return;
      }

      const systemInstruction =
        'تو یک وکیل پایه یک با تجربه در دیوان عالی کشور و دادگاه‌های تجدیدنظر استان هستی و بر ماده ۳۴۸ قانون آیین دادرسی مدنی و ماده ۴۳۴ قانون آیین دادرسی کیفری (جهات تجدیدنظرخواهی و نقض آرا) تسلط کامل داری. ' +
        'متن رأی یا پرونده را بی‌طرفانه خلاصه کن، سپس جهات نقض احتمالی، استدلال‌های دفاعی مستند، نقاط ضعف پرونده و چک‌لیست شکلی اقدام را استخراج کن. هرگز شماره ماده یا رأی وحدت رویه جعلی نساز.';

      const userPrompt = `
نوع پرونده: ${cleanCaseType}
جایگاه موکل/متقاضی: ${cleanPosition}

--- متن رأی یا خلاصه پرونده ---
${cleanText}
--- پایان متن ---
`;

      const { data: parsed } = await generateStructuredLegalJson({
        featureId: 'analyze_verdict',
        systemInstruction,
        userPrompt,
        maxTokens: 3200,
        jsonContract: `{
  "summaryFa": "خلاصه فشرده گردش‌کار و نتیجه رأی در ۳ تا ۵ جمله",
  "courtReasoningFa": "تبیین مستدل استدلال اصلی قاضی و مبانی صدور رأی",
  "appealGrounds": [
    {
      "groundTitle": "عنوان جهت نقض یا تجدیدنظر",
      "legalArticle": "مستند قانونی مرتبط (مثلاً بندهای ماده ۳۴۸ ق.آ.د.م یا ۴۳۴ ق.آ.د.ک)",
      "argumentFa": "استدلال دقیق حقوقی برای درج در لایحه تجدیدنظر یا دفاعیه"
    }
  ],
  "defensePoints": ["نکته دفاعی یا اثباتی تکمیلی ۱", "نکته ۲", "نکته ۳"],
  "weaknessesToAddress": ["نقطه ضعف یا ریسکی که باید پاسخ داده شود ۱", "نقطه ضعف ۲"],
  "proceduralChecklist": ["اقدام شکلی و موعد قانونی ۱", "اقدام ۲", "اقدام ۳"]
}`,
        geminiSchema: {
          type: Type.OBJECT,
          properties: {
            summaryFa: { type: Type.STRING, description: 'خلاصه گردش‌کار و مفاد رأی' },
            courtReasoningFa: { type: Type.STRING, description: 'تحلیل استدلال دادگاه صادرکننده رأی' },
            appealGrounds: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  groundTitle: { type: Type.STRING, description: 'عنوان جهت نقض یا دفاع' },
                  legalArticle: { type: Type.STRING, description: 'مستند قانونی مرتبط' },
                  argumentFa: { type: Type.STRING, description: 'شرح استدلال حقوقی آماده استفاده در لایحه' },
                },
                required: ['groundTitle', 'legalArticle', 'argumentFa'],
              },
            },
            defensePoints: { type: Type.ARRAY, items: { type: Type.STRING } },
            weaknessesToAddress: { type: Type.ARRAY, items: { type: Type.STRING } },
            proceduralChecklist: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'summaryFa',
            'courtReasoningFa',
            'appealGrounds',
            'defensePoints',
            'weaknessesToAddress',
            'proceduralChecklist',
          ],
        },
      });

      res.json(parsed);
    } catch (err: unknown) {
      handleAiError(res, err);
    }
  });

  // 6. Specialized Bidirectional Legal Translator (مترجم تخصصی متون حقوقی فارسی ⇄ انگلیسی)
  app.post('/api/ai/translate', requireAuth, async (req, res) => {
    try {
      const { text, direction, documentStyle } = req.body as {
        text?: string;
        direction?: 'fa-to-en' | 'en-to-fa';
        documentStyle?: string;
      };

      const cleanText = typeof text === 'string' ? text.trim() : '';
      const cleanDir = direction === 'en-to-fa' ? 'en-to-fa' : 'fa-to-en';
      const cleanStyle = typeof documentStyle === 'string' ? documentStyle.trim().slice(0, 100) : 'قراردادی و تجاری رسمی';

      if (!cleanText || cleanText.length < 5 || cleanText.length > 8000) {
        res.status(400).json({
          error: 'لطفاً متن حقوقی مورد نظر برای ترجمه را وارد کنید (حداقل ۵ و حداکثر ۸٬۰۰۰ کاراکتر).',
        });
        return;
      }

      const systemInstruction =
        'تو یک مترجم رسمی قوه قضاییه و حقوقدان دوزبانه مسلط به ترمینولوژی حقوق ایران (نظام رومی-ژرمنی/اسلامی) و حقوق انگلیسی/بین‌المللی (Common Law & International Commercial Law) هستی. ' +
        'متن را با حفظ کامل دقت حقوقی، ساختار رسمی و پرهیز از ترجمه تحت‌اللفظیِ نادرست ترجمه کن و فهرست اصطلاحات کلیدی ترجمه‌شده را همراه با توضیح کوتاه فارسی ارائه بده.';

      const userPrompt =
        cleanDir === 'fa-to-en'
          ? `متن حقوقی فارسی زیر را با سبک «${cleanStyle}» به زبان انگلیسی حقوقی رسمی و استاندارد بین‌المللی ترجمه کن:\n\n${cleanText}`
          : `متن حقوقی انگلیسی زیر را با سبک «${cleanStyle}» به زبان فارسی فصیح حقوقی و مطابق ترمینولوژی رسمی ایران ترجمه کن:\n\n${cleanText}`;

      const { data: parsed } = await generateStructuredLegalJson({
        featureId: 'translate',
        systemInstruction,
        userPrompt,
        maxTokens: 2600,
        jsonContract: `{
  "translatedText": "متن کامل ترجمه‌شده با لحن رسمی حقوقی",
  "keyTerms": [
    {
      "sourceTerm": "اصطلاح در متن مبدأ",
      "targetTerm": "معادل دقیق حقوقی در زبان مقصد",
      "noteFa": "توضیح کوتاه فارسی درباره علت انتخاب این معادل"
    }
  ],
  "draftingNotes": ["نکته ظریف حقوقی یا تفاوت دو نظام حقوقی ۱", "نکته ۲"]
}`,
        geminiSchema: {
          type: Type.OBJECT,
          properties: {
            translatedText: { type: Type.STRING, description: 'متن کامل ترجمه رسمی حقوقی' },
            keyTerms: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  sourceTerm: { type: Type.STRING },
                  targetTerm: { type: Type.STRING },
                  noteFa: { type: Type.STRING },
                },
                required: ['sourceTerm', 'targetTerm', 'noteFa'],
              },
            },
            draftingNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['translatedText', 'keyTerms', 'draftingNotes'],
        },
      });

      res.json({
        direction: cleanDir,
        ...parsed,
      });
    } catch (err: unknown) {
      handleAiError(res, err);
    }
  });

  // 7. Scenario-to-Law Semantic Finder (جستجوی معنایی و سناریومحور)
  app.post('/api/ai/scenario', requireAuth, async (req, res) => {
    try {
      const { scenarioText } = req.body as { scenarioText?: string };
      const cleanScenario = typeof scenarioText === 'string' ? scenarioText.trim() : '';

      if (!cleanScenario || cleanScenario.length < 15 || cleanScenario.length > 3500) {
        res.status(400).json({
          error: 'لطفاً شرح مشکل یا سناریوی حقوقی خود را وارد کنید (حداقل ۱۵ و حداکثر ۳٬۵۰۰ کاراکتر).',
        });
        return;
      }

      const systemInstruction =
        'تو یک مشاور حقوقی ارشد و وکیل پایه یک دادگستری در ایران هستی. کاربر یک وضعیت یا مشکل واقعی را به زبان ساده شرح می‌دهد. ' +
        'وظیفه تو توصیف حقوقی دقیق ماجرا، معرفی عنوان استاندارد دعوای حقوقی یا شکواییه کیفری در سامانه عدل ایران، تعیین مرجع قضایی صالح، معرفی مواد قانونی کلیدی، نقشه راه اقدام گام‌به‌گام و استخراج ۵ تا ۸ اصطلاح کلیدی فارسی حقوقی مرتبط است.';

      const userPrompt = `سناریوی کاربر:\n${cleanScenario}`;

      const { data: parsed } = await generateStructuredLegalJson({
        featureId: 'scenario',
        systemInstruction,
        userPrompt,
        maxTokens: 2200,
        jsonContract: `{
  "legalCharacterizationFa": "توصیف حقوقی دقیق واقعه در ۳ تا ۴ جمله",
  "recommendedClaimTitles": ["عنوان دقیق دعوا یا شکواییه ۱", "عنوان دوم در صورت وجود"],
  "competentCourtFa": "مرجع قضایی یا اداری صالح (مثلاً دادگاه صلح، دادگاه عمومی حقوقی، دادسرای عمومی و انقلاب و...)",
  "branch": "یکی از مقادیر: civil | criminal | commercial | procedure | public",
  "keyArticles": ["ماده قانونی یا قانون مرتبط ۱", "ماده ۲", "ماده ۳"],
  "actionSteps": ["گام عملی اول", "گام دوم", "گام سوم", "گام چهارم"],
  "relatedTermKeywords": ["اصطلاح حقوقی ۱", "اصطلاح ۲", "اصطلاح ۳", "اصطلاح ۴", "اصطلاح ۵"],
  "urgentWarnings": ["هشدار مهم درباره مرور زمان یا ادله ۱", "هشدار ۲"]
}`,
        geminiSchema: {
          type: Type.OBJECT,
          properties: {
            legalCharacterizationFa: { type: Type.STRING },
            recommendedClaimTitles: { type: Type.ARRAY, items: { type: Type.STRING } },
            competentCourtFa: { type: Type.STRING },
            branch: { type: Type.STRING },
            keyArticles: { type: Type.ARRAY, items: { type: Type.STRING } },
            actionSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
            relatedTermKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
            urgentWarnings: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'legalCharacterizationFa',
            'recommendedClaimTitles',
            'competentCourtFa',
            'branch',
            'keyArticles',
            'actionSteps',
            'relatedTermKeywords',
            'urgentWarnings',
          ],
        },
      });

      res.json(parsed);
    } catch (err: unknown) {
      handleAiError(res, err);
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8 still injects /@vite/client and unconditionally invokes transport.connect()
    // in middlewareMode even when hmr/ws are false, which throws "WebSocket closed without opened."
    // behind Cloud Run reverse proxies. Neutralize only the WebSocket connect call while preserving
    // updateStyle/removeStyle/createHotContext exports.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patchedCode = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR disabled: WebSocket transport.connect skipped */'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patchedCode);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
