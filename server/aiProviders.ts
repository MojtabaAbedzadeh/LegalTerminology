import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, type Schema } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type AiProviderRegion = 'iran' | 'foreign';
export type AiProviderProtocol = 'gemini' | 'openai' | 'anthropic';

export type AiFeatureId =
  | 'analyze'
  | 'compare'
  | 'petition'
  | 'clause'
  | 'review_contract'
  | 'analyze_verdict'
  | 'translate'
  | 'scenario';

export interface AiFeatureCatalogItem {
  id: AiFeatureId;
  labelFa: string;
  descriptionFa: string;
}

export const AI_FEATURE_CATALOG: AiFeatureCatalogItem[] = [
  {
    id: 'analyze',
    labelFa: 'تحلیل اصطلاح حقوقی',
    descriptionFa: 'تعریف دقیق، معادل انگلیسی، مثال عملی و مبنای قانونی اصطلاحات',
  },
  {
    id: 'compare',
    labelFa: 'مقایسه تطبیقی اصطلاحات',
    descriptionFa: 'مقایسه دو نهاد یا اصطلاح حقوقی و استخراج وجوه افتراق آزمونی',
  },
  {
    id: 'petition',
    labelFa: 'تنظیم دادخواست و لایحه',
    descriptionFa: 'نگارش پیش‌نویس رسمی دادخواست، شکواییه، لایحه دفاعیه و اظهارنامه',
  },
  {
    id: 'clause',
    labelFa: 'تنظیم بند قراردادی دوزبانه',
    descriptionFa: 'نگارش بندهای استاندارد قرارداد به دو زبان فارسی و انگلیسی',
  },
  {
    id: 'review_contract',
    labelFa: 'بررسی و ریسک‌سنجی قرارداد',
    descriptionFa: 'کشف بندهای پرریسک، تعارض با قوانین آمره و پیشنهاد متن اصلاح‌شده',
  },
  {
    id: 'analyze_verdict',
    labelFa: 'خلاصه‌ساز رأی و جهات تجدیدنظر',
    descriptionFa: 'تحلیل رأی دادگاه و استخراج جهات نقض مطابق ماده ۳۴۸ ق.آ.د.م و ۴۳۴ ق.آ.د.ک',
  },
  {
    id: 'translate',
    labelFa: 'مترجم تخصصی حقوقی',
    descriptionFa: 'ترجمه رسمی دوزبانه فارسی ⇄ انگلیسی متون قراردادی و قضایی',
  },
  {
    id: 'scenario',
    labelFa: 'تحلیل سناریو و مشاوره معنایی',
    descriptionFa: 'تبدیل شرح مشکل روزمره به عنوان دعوا، مرجع صالح و نقشه راه اقدام',
  },
];

export interface FeatureRouteEntry {
  providerId: string; // 'default' or a catalog provider ID
  model?: string; // optional model override
}

export interface AiProviderCatalogItem {
  id: string;
  nameFa: string;
  nameEn: string;
  region: AiProviderRegion;
  protocol: AiProviderProtocol;
  descriptionFa: string;
  website: string;
  defaultBaseUrl: string;
  defaultModel: string;
  modelPresets: string[];
  envKey: string;
  allowKeyInput: boolean;
  allowCustomBaseUrl: boolean;
}

export const AI_PROVIDER_CATALOG: AiProviderCatalogItem[] = [
  // --- Iranian AI Providers ---
  {
    id: 'avalai',
    nameFa: 'آوال‌ای‌آی',
    nameEn: 'AvalAI',
    region: 'iran',
    protocol: 'openai',
    descriptionFa: 'درگاه یکپارچه ایرانی با پشتیبانی از مدل‌های GPT، Claude، Gemini و DeepSeek با پرداخت ریالی و بدون تحریم.',
    website: 'avalai.ir',
    defaultBaseUrl: 'https://api.avalai.ir/v1',
    defaultModel: 'gpt-4o-mini',
    modelPresets: [
      'gpt-4o-mini',
      'gpt-4o',
      'gpt-4.1-mini',
      'claude-3-5-sonnet-20241022',
      'gemini-2.0-flash',
      'deepseek-chat',
    ],
    envKey: 'AVALAI_API_KEY',
    allowKeyInput: true,
    allowCustomBaseUrl: true,
  },
  {
    id: 'gapgpt',
    nameFa: 'گپ‌جی‌پی‌تی',
    nameEn: 'GapGPT',
    region: 'iran',
    protocol: 'openai',
    descriptionFa: 'سرویس ایرانی ارائه‌دهنده API سازگار با OpenAI برای دسترسی پایدار به مدل‌های روز از داخل ایران.',
    website: 'gapgpt.app',
    defaultBaseUrl: 'https://api.gapgpt.app/v1',
    defaultModel: 'gpt-4o-mini',
    modelPresets: [
      'gpt-4o-mini',
      'gpt-4o',
      'claude-3-5-sonnet',
      'gemini-2.0-flash',
      'deepseek-chat',
    ],
    envKey: 'GAPGPT_API_KEY',
    allowKeyInput: true,
    allowCustomBaseUrl: true,
  },
  {
    id: 'liara',
    nameFa: 'هوش مصنوعی لیارا',
    nameEn: 'Liara AI',
    region: 'iran',
    protocol: 'openai',
    descriptionFa: 'سرویس ابری ایرانی لیارا با پایداری بالا و دسترسی مستقیم به مدل‌های OpenAI، Anthropic و DeepSeek.',
    website: 'liara.ir',
    defaultBaseUrl: 'https://ai.liara.ir/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    modelPresets: [
      'openai/gpt-4o-mini',
      'openai/gpt-4o',
      'anthropic/claude-3.5-sonnet',
      'google/gemini-2.0-flash-001',
      'deepseek/deepseek-chat',
    ],
    envKey: 'LIARA_AI_API_KEY',
    allowKeyInput: true,
    allowCustomBaseUrl: true,
  },
  {
    id: 'metis',
    nameFa: 'متیس',
    nameEn: 'MetisAI',
    region: 'iran',
    protocol: 'openai',
    descriptionFa: 'پلتفرم ایرانی ارائه API هوش مصنوعی با رابط استاندارد OpenAI و پشتیبانی ریالی.',
    website: 'metisai.ir',
    defaultBaseUrl: 'https://api.metisai.ir/openai/v1',
    defaultModel: 'gpt-4o-mini',
    modelPresets: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    envKey: 'METIS_API_KEY',
    allowKeyInput: true,
    allowCustomBaseUrl: true,
  },
  {
    id: 'iran_custom',
    nameFa: 'سرویس ایرانی سفارشی',
    nameEn: 'Custom Iranian API',
    region: 'iran',
    protocol: 'openai',
    descriptionFa: 'اتصال به سایر سرویس‌های ایرانی (مانند TalkBot، Gilas، سرور اختصاصی یا هر درگاه سازگار با OpenAI).',
    website: 'talkbot.ir',
    defaultBaseUrl: 'https://api.talkbot.ir/v1',
    defaultModel: 'gpt-4o-mini',
    modelPresets: ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat', 'claude-3-5-sonnet'],
    envKey: 'IRAN_CUSTOM_AI_API_KEY',
    allowKeyInput: true,
    allowCustomBaseUrl: true,
  },

  // --- Foreign AI Providers ---
  {
    id: 'gemini',
    nameFa: 'گوگل جمنای (موتور پیش‌فرض سرور)',
    nameEn: 'Google Gemini (Server Default)',
    region: 'foreign',
    protocol: 'gemini',
    descriptionFa: 'موتور پیش‌فرض متصل به محیط سرور؛ کلید آن به صورت خودکار از تنظیمات امن سرور خوانده می‌شود و نیازی به ورود دستی ندارد.',
    website: 'ai.google.dev',
    defaultBaseUrl: '',
    defaultModel: 'gemini-4-hydrogen',
    modelPresets: ['gemini-4-hydrogen'],
    envKey: 'GEMINI_API_KEY',
    allowKeyInput: false,
    allowCustomBaseUrl: false,
  },
  {
    id: 'openai',
    nameFa: 'اوپن‌ای‌آی (ChatGPT)',
    nameEn: 'OpenAI',
    region: 'foreign',
    protocol: 'openai',
    descriptionFa: 'اتصال مستقیم به API رسمی OpenAI با پشتیبانی از خانواده مدل‌های GPT-4o و GPT-4.1.',
    website: 'platform.openai.com',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    modelPresets: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1', 'o4-mini'],
    envKey: 'OPENAI_API_KEY',
    allowKeyInput: true,
    allowCustomBaseUrl: true,
  },
  {
    id: 'anthropic',
    nameFa: 'آنتروپیک (Claude)',
    nameEn: 'Anthropic Claude',
    region: 'foreign',
    protocol: 'anthropic',
    descriptionFa: 'اتصال مستقیم به API رسمی Claude با دقت بسیار بالا در نگارش حقوقی و تحلیل متون فارسی.',
    website: 'console.anthropic.com',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-3-5-sonnet-latest',
    modelPresets: [
      'claude-3-5-sonnet-latest',
      'claude-3-5-haiku-latest',
      'claude-sonnet-4-20250514',
    ],
    envKey: 'ANTHROPIC_API_KEY',
    allowKeyInput: true,
    allowCustomBaseUrl: true,
  },
  {
    id: 'openrouter',
    nameFa: 'اوپن‌روتر',
    nameEn: 'OpenRouter',
    region: 'foreign',
    protocol: 'openai',
    descriptionFa: 'دسترسی یکپارچه به صدها مدل خارجی (OpenAI، Claude، DeepSeek، Llama و Qwen) با یک کلید.',
    website: 'openrouter.ai',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    modelPresets: [
      'openai/gpt-4o-mini',
      'anthropic/claude-3.5-sonnet',
      'deepseek/deepseek-chat-v3-0324',
      'google/gemini-2.5-flash',
      'meta-llama/llama-3.3-70b-instruct',
    ],
    envKey: 'OPENROUTER_API_KEY',
    allowKeyInput: true,
    allowCustomBaseUrl: true,
  },
  {
    id: 'deepseek',
    nameFa: 'دیپ‌سیک',
    nameEn: 'DeepSeek',
    region: 'foreign',
    protocol: 'openai',
    descriptionFa: 'مدل‌های اقتصادی و قدرتمند استدلالی DeepSeek برای تحلیل‌های دقیق حقوقی.',
    website: 'platform.deepseek.com',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    modelPresets: ['deepseek-chat', 'deepseek-reasoner'],
    envKey: 'DEEPSEEK_API_KEY',
    allowKeyInput: true,
    allowCustomBaseUrl: true,
  },
  {
    id: 'groq',
    nameFa: 'گروک (Groq)',
    nameEn: 'Groq Cloud',
    region: 'foreign',
    protocol: 'openai',
    descriptionFa: 'اجرای فوق‌سریع مدل‌های متن‌باز مانند Llama 3.3 و Qwen با تاخیر بسیار پایین.',
    website: 'console.groq.com',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    modelPresets: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'qwen-qwq-32b'],
    envKey: 'GROQ_API_KEY',
    allowKeyInput: true,
    allowCustomBaseUrl: true,
  },
  {
    id: 'xai',
    nameFa: 'ایکس‌ای‌آی (Grok)',
    nameEn: 'xAI Grok',
    region: 'foreign',
    protocol: 'openai',
    descriptionFa: 'اتصال مستقیم به API رسمی xAI برای استفاده از مدل‌های خانواده Grok.',
    website: 'console.x.ai',
    defaultBaseUrl: 'https://api.x.ai/v1',
    defaultModel: 'grok-3-mini',
    modelPresets: ['grok-3-mini', 'grok-3'],
    envKey: 'XAI_API_KEY',
    allowKeyInput: true,
    allowCustomBaseUrl: true,
  },
  {
    id: 'foreign_custom',
    nameFa: 'سرویس خارجی سفارشی',
    nameEn: 'Custom Foreign OpenAI-Compatible',
    region: 'foreign',
    protocol: 'openai',
    descriptionFa: 'اتصال به هر سرویس خارجی سازگار با استاندارد OpenAI (مانند Together، Mistral، Fireworks یا سرور شخصی).',
    website: 'openai.com',
    defaultBaseUrl: '',
    defaultModel: 'gpt-4o-mini',
    modelPresets: ['gpt-4o-mini', 'mistral-large-latest', 'llama-3.3-70b'],
    envKey: 'FOREIGN_CUSTOM_AI_API_KEY',
    allowKeyInput: true,
    allowCustomBaseUrl: true,
  },
];

interface StoredProviderEntry {
  encryptedKey?: string;
  keyPreview?: string;
  baseUrl?: string;
  model?: string;
  updatedAt?: string;
}

interface StoredAiConfig {
  activeProviderId: string;
  fallbackToGemini: boolean;
  providers: Record<string, StoredProviderEntry>;
  featureRoutes?: Record<string, FeatureRouteEntry>;
}

export interface PublicProviderView {
  id: string;
  nameFa: string;
  nameEn: string;
  region: AiProviderRegion;
  protocol: AiProviderProtocol;
  descriptionFa: string;
  website: string;
  baseUrl: string;
  defaultBaseUrl: string;
  model: string;
  defaultModel: string;
  modelPresets: string[];
  allowKeyInput: boolean;
  allowCustomBaseUrl: boolean;
  isConfigured: boolean;
  keySource: 'admin' | 'env' | 'none';
  maskedKey: string;
  isActive: boolean;
  updatedAt: string | null;
}

export interface PublicAiConfigResponse {
  activeProviderId: string;
  fallbackToGemini: boolean;
  providers: PublicProviderView[];
  featureCatalog: AiFeatureCatalogItem[];
  featureRoutes: Record<AiFeatureId, FeatureRouteEntry>;
}

const DATA_DIR = path.resolve(__dirname, '..', '.data');
const CONFIG_FILE = path.join(DATA_DIR, 'ai-providers.json');

function getEncryptionKey(): Buffer {
  const seed =
    process.env.AI_CONFIG_SECRET ||
    process.env.APP_URL ||
    `legal-terminology-vault:${path.resolve(__dirname, '..')}`;
  return crypto.scryptSync(seed, 'legal-ai-providers-salt-v1', 32);
}

function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
}

function decryptSecret(payload: string): string | null {
  try {
    const parts = payload.split('.');
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(),
      Buffer.from(ivB64, 'base64')
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export function maskApiKey(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';
  if (clean.length <= 8) {
    return `${clean.slice(0, 2)}••••`;
  }
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

function defaultStoredConfig(): StoredAiConfig {
  return {
    activeProviderId: 'gemini',
    fallbackToGemini: true,
    providers: {},
    featureRoutes: {},
  };
}

function normalizeFeatureRoutes(
  raw: unknown
): Record<AiFeatureId, FeatureRouteEntry> {
  const result = {} as Record<AiFeatureId, FeatureRouteEntry>;
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  for (const feat of AI_FEATURE_CATALOG) {
    const entry = obj[feat.id] as Partial<FeatureRouteEntry> | undefined;
    const rawProvider = typeof entry?.providerId === 'string' ? entry.providerId.trim() : 'default';
    const validProvider =
      rawProvider === 'default' || AI_PROVIDER_CATALOG.some((c) => c.id === rawProvider)
        ? rawProvider
        : 'default';
    const cleanModel =
      typeof entry?.model === 'string' ? entry.model.trim().slice(0, 120) : '';
    result[feat.id] = {
      providerId: validProvider,
      ...(cleanModel ? { model: cleanModel } : {}),
    };
  }
  return result;
}

function loadStoredConfig(): StoredAiConfig {
  try {
    if (!fs.existsSync(CONFIG_FILE)) {
      return defaultStoredConfig();
    }
    const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredAiConfig>;
    return {
      activeProviderId:
        typeof parsed.activeProviderId === 'string' &&
        AI_PROVIDER_CATALOG.some((c) => c.id === parsed.activeProviderId)
          ? parsed.activeProviderId
          : 'gemini',
      fallbackToGemini: typeof parsed.fallbackToGemini === 'boolean' ? parsed.fallbackToGemini : true,
      providers: parsed.providers && typeof parsed.providers === 'object' ? parsed.providers : {},
      featureRoutes: normalizeFeatureRoutes(parsed.featureRoutes),
    };
  } catch {
    return defaultStoredConfig();
  }
}

function saveStoredConfig(config: StoredAiConfig): void {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const tempPath = `${CONFIG_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(config, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tempPath, CONFIG_FILE);
}

export function getCatalogItem(providerId: string): AiProviderCatalogItem | undefined {
  return AI_PROVIDER_CATALOG.find((p) => p.id === providerId);
}

function getEnvKeyForProvider(item: AiProviderCatalogItem): string | null {
  let raw = process.env[item.envKey] || '';
  if (item.id === 'gemini' && !raw) {
    raw = process.env.API_KEY || '';
  }
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed === 'MY_GEMINI_API_KEY' ||
    trimmed.startsWith('MY_')
  ) {
    return null;
  }
  return trimmed;
}

export function validateBaseUrl(url: string): { ok: boolean; value: string; error?: string } {
  const trimmed = url.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { ok: true, value: '' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, value: '', error: 'آدرس سرویس باید با https:// یا http:// شروع شود.' };
    }
    if (parsed.username || parsed.password) {
      return { ok: false, value: '', error: 'آدرس سرویس نباید شامل نام کاربری یا رمز عبور باشد.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === '169.254.169.254' ||
      host === 'metadata.google.internal' ||
      host === 'metadata' ||
      host.endsWith('.internal')
    ) {
      return { ok: false, value: '', error: 'این آدرس مجاز نیست.' };
    }
    return { ok: true, value: trimmed };
  } catch {
    return { ok: false, value: '', error: 'فرمت آدرس (Base URL) معتبر نیست.' };
  }
}

interface ResolvedProviderCredentials {
  item: AiProviderCatalogItem;
  apiKey: string | null;
  keySource: 'admin' | 'env' | 'none';
  maskedKey: string;
  baseUrl: string;
  model: string;
  updatedAt: string | null;
}

function resolveProvider(item: AiProviderCatalogItem, config: StoredAiConfig): ResolvedProviderCredentials {
  const stored = config.providers[item.id];
  const envKey = getEnvKeyForProvider(item);

  let apiKey: string | null = null;
  let keySource: 'admin' | 'env' | 'none' = 'none';
  let maskedKey = '';

  if (item.allowKeyInput && stored?.encryptedKey) {
    const decrypted = decryptSecret(stored.encryptedKey);
    if (decrypted) {
      apiKey = decrypted;
      keySource = 'admin';
      maskedKey = stored.keyPreview || maskApiKey(decrypted);
    }
  }

  if (!apiKey && envKey) {
    apiKey = envKey;
    keySource = 'env';
    maskedKey = item.allowKeyInput ? maskApiKey(envKey) : 'پیکربندی‌شده در سرور';
  }

  const baseUrl = (stored?.baseUrl?.trim() || item.defaultBaseUrl).replace(/\/+$/, '');
  const model = stored?.model?.trim() || item.defaultModel;

  return {
    item,
    apiKey,
    keySource,
    maskedKey,
    baseUrl,
    model,
    updatedAt: stored?.updatedAt ?? null,
  };
}

export function getPublicAiConfig(): PublicAiConfigResponse {
  const config = loadStoredConfig();
  const providers: PublicProviderView[] = AI_PROVIDER_CATALOG.map((item) => {
    const resolved = resolveProvider(item, config);
    const hasEndpoint = item.protocol === 'gemini' || Boolean(resolved.baseUrl);
    return {
      id: item.id,
      nameFa: item.nameFa,
      nameEn: item.nameEn,
      region: item.region,
      protocol: item.protocol,
      descriptionFa: item.descriptionFa,
      website: item.website,
      baseUrl: resolved.baseUrl,
      defaultBaseUrl: item.defaultBaseUrl,
      model: resolved.model,
      defaultModel: item.defaultModel,
      modelPresets: item.modelPresets,
      allowKeyInput: item.allowKeyInput,
      allowCustomBaseUrl: item.allowCustomBaseUrl,
      isConfigured: Boolean(resolved.apiKey && hasEndpoint),
      keySource: resolved.keySource,
      maskedKey: resolved.maskedKey,
      isActive: config.activeProviderId === item.id,
      updatedAt: resolved.updatedAt,
    };
  });

  return {
    activeProviderId: config.activeProviderId,
    fallbackToGemini: config.fallbackToGemini,
    providers,
    featureCatalog: AI_FEATURE_CATALOG,
    featureRoutes: normalizeFeatureRoutes(config.featureRoutes),
  };
}

export function updateFeatureRoutes(
  routes: Record<string, { providerId?: string; model?: string }>
): { ok: boolean; error?: string; config?: PublicAiConfigResponse } {
  if (!routes || typeof routes !== 'object') {
    return { ok: false, error: 'ساختار مسیریابی ابزارها نامعتبر است.' };
  }

  const config = loadStoredConfig();
  const nextRoutes = normalizeFeatureRoutes(config.featureRoutes);

  for (const feat of AI_FEATURE_CATALOG) {
    const incoming = routes[feat.id];
    if (!incoming || typeof incoming !== 'object') continue;
    const providerId =
      typeof incoming.providerId === 'string' ? incoming.providerId.trim() : 'default';
    if (providerId !== 'default' && !getCatalogItem(providerId)) {
      return {
        ok: false,
        error: `سرویس‌دهنده انتخاب‌شده برای «${feat.labelFa}» معتبر نیست.`,
      };
    }
    const cleanModel =
      typeof incoming.model === 'string' ? incoming.model.trim().slice(0, 120) : '';
    nextRoutes[feat.id] = {
      providerId,
      ...(cleanModel ? { model: cleanModel } : {}),
    };
  }

  config.featureRoutes = nextRoutes;
  saveStoredConfig(config);
  return { ok: true, config: getPublicAiConfig() };
}

export function updateProviderConfig(
  providerId: string,
  updates: { apiKey?: string; baseUrl?: string; model?: string }
): { ok: boolean; error?: string; config?: PublicAiConfigResponse } {
  const item = getCatalogItem(providerId);
  if (!item) {
    return { ok: false, error: 'سرویس‌دهنده مورد نظر یافت نشد.' };
  }

  const config = loadStoredConfig();
  const existing: StoredProviderEntry = { ...(config.providers[providerId] || {}) };

  if (typeof updates.apiKey === 'string' && updates.apiKey.trim().length > 0) {
    if (!item.allowKeyInput) {
      return {
        ok: false,
        error: 'کلید موتور پیش‌فرض Google Gemini تنها از طریق تنظیمات امن سرور مدیریت می‌شود.',
      };
    }
    const cleanKey = updates.apiKey.trim();
    if (cleanKey.length < 8 || cleanKey.length > 500) {
      return { ok: false, error: 'طول کلید API نامعتبر است.' };
    }
    existing.encryptedKey = encryptSecret(cleanKey);
    existing.keyPreview = maskApiKey(cleanKey);
  }

  if (typeof updates.baseUrl === 'string' && item.allowCustomBaseUrl) {
    const checked = validateBaseUrl(updates.baseUrl);
    if (!checked.ok) {
      return { ok: false, error: checked.error };
    }
    existing.baseUrl = checked.value || item.defaultBaseUrl;
  }

  if (typeof updates.model === 'string') {
    const cleanModel = updates.model.trim().slice(0, 120);
    if (cleanModel) {
      existing.model = cleanModel;
    }
  }

  existing.updatedAt = new Date().toISOString();
  config.providers[providerId] = existing;
  saveStoredConfig(config);

  return { ok: true, config: getPublicAiConfig() };
}

export function clearProviderKey(
  providerId: string
): { ok: boolean; error?: string; config?: PublicAiConfigResponse } {
  const item = getCatalogItem(providerId);
  if (!item) {
    return { ok: false, error: 'سرویس‌دهنده مورد نظر یافت نشد.' };
  }
  if (!item.allowKeyInput) {
    return { ok: false, error: 'امکان حذف کلید موتور پیش‌فرض سرور وجود ندارد.' };
  }

  const config = loadStoredConfig();
  const existing = config.providers[providerId];
  if (existing) {
    delete existing.encryptedKey;
    delete existing.keyPreview;
    existing.updatedAt = new Date().toISOString();
    config.providers[providerId] = existing;
  }

  const resolvedAfter = resolveProvider(item, config);
  if (config.activeProviderId === providerId && !resolvedAfter.apiKey) {
    config.activeProviderId = 'gemini';
  }

  saveStoredConfig(config);
  return { ok: true, config: getPublicAiConfig() };
}

export function setActiveProvider(
  providerId: string
): { ok: boolean; error?: string; config?: PublicAiConfigResponse } {
  const item = getCatalogItem(providerId);
  if (!item) {
    return { ok: false, error: 'سرویس‌دهنده مورد نظر یافت نشد.' };
  }
  const config = loadStoredConfig();
  const resolved = resolveProvider(item, config);

  if (!resolved.apiKey) {
    return {
      ok: false,
      error: `پیش از فعال‌سازی «${item.nameFa}»، ابتدا کلید API معتبر آن را وارد و ذخیره کنید.`,
    };
  }
  if (item.protocol !== 'gemini' && !resolved.baseUrl) {
    return {
      ok: false,
      error: `پیش از فعال‌سازی «${item.nameFa}»، آدرس سرویس (Base URL) را وارد کنید.`,
    };
  }

  config.activeProviderId = providerId;
  saveStoredConfig(config);
  return { ok: true, config: getPublicAiConfig() };
}

export function updateGlobalAiSettings(updates: {
  fallbackToGemini?: boolean;
}): PublicAiConfigResponse {
  const config = loadStoredConfig();
  if (typeof updates.fallbackToGemini === 'boolean') {
    config.fallbackToGemini = updates.fallbackToGemini;
  }
  saveStoredConfig(config);
  return getPublicAiConfig();
}

function extractJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const direct = JSON.parse(withoutFences);
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
  } catch {
    // Fall through to bracket extraction
  }

  const firstBrace = withoutFences.indexOf('{');
  const lastBrace = withoutFences.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const slice = withoutFences.slice(firstBrace, lastBrace + 1);
    const parsed = JSON.parse(slice);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  }

  throw new Error('INVALID_JSON_RESPONSE');
}

async function callGeminiStructured(
  resolved: ResolvedProviderCredentials,
  params: {
    systemInstruction: string;
    userPrompt: string;
    geminiSchema: Schema;
  }
): Promise<Record<string, unknown>> {
  if (!resolved.apiKey) {
    throw new Error('NO_API_KEY');
  }
  const ai = new GoogleGenAI({
    apiKey: resolved.apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const response = await ai.models.generateContent({
    model: resolved.model || 'gemini-4-hydrogen',
    contents: params.userPrompt,
    config: {
      systemInstruction: params.systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: params.geminiSchema,
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('EMPTY_AI_RESPONSE');
  }
  return extractJsonObject(rawText);
}

async function callOpenAiCompatibleStructured(
  resolved: ResolvedProviderCredentials,
  params: {
    systemInstruction: string;
    userPrompt: string;
    jsonContract: string;
    maxTokens?: number;
  }
): Promise<Record<string, unknown>> {
  if (!resolved.apiKey || !resolved.baseUrl) {
    throw new Error('PROVIDER_NOT_CONFIGURED');
  }

  const endpoint = `${resolved.baseUrl}/chat/completions`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${resolved.apiKey}`,
  };
  if (resolved.item.id === 'openrouter') {
    headers['HTTP-Referer'] = process.env.APP_URL || 'https://legal-terminology.local';
    headers['X-Title'] = 'Persian Legal Terminology';
  }

  const systemContent = `${params.systemInstruction}\n\nپاسخ را فقط و دقیقاً به صورت یک شیء JSON معتبر بدون هیچ متن اضافه یا توضیح بیرون از JSON برگردان. ساختار دقیق کلیدهای الزامی JSON:\n${params.jsonContract}`;

  const sendRequest = async (useResponseFormat: boolean) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 55000);
    try {
      const body: Record<string, unknown> = {
        model: resolved.model,
        messages: [
          { role: 'system', content: systemContent },
          { role: 'user', content: params.userPrompt },
        ],
        temperature: 0.25,
      };
      if (params.maxTokens) {
        body.max_tokens = params.maxTokens;
      }
      if (useResponseFormat) {
        body.response_format = { type: 'json_object' };
      }

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      const text = await resp.text();
      return { status: resp.status, ok: resp.ok, text };
    } finally {
      clearTimeout(timeout);
    }
  };

  let result = await sendRequest(true);

  // Some proxies/models reject response_format: json_object with HTTP 400
  if (!result.ok && result.status === 400 && /response_format|json_object/i.test(result.text)) {
    result = await sendRequest(false);
  }

  if (!result.ok) {
    const snippet = result.text.slice(0, 260);
    if (result.status === 401 || result.status === 403) {
      throw new Error(`API_KEY_INVALID (${resolved.item.id}): ${snippet}`);
    }
    if (result.status === 429) {
      throw new Error(`RESOURCE_EXHAUSTED 429 (${resolved.item.id}): ${snippet}`);
    }
    throw new Error(`PROVIDER_HTTP_${result.status} (${resolved.item.id}): ${snippet}`);
  }

  const payload = JSON.parse(result.text) as {
    choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
  };

  const content = payload.choices?.[0]?.message?.content;
  const rawText =
    typeof content === 'string'
      ? content
      : Array.isArray(content)
      ? content.map((part) => part?.text || '').join('')
      : '';

  if (!rawText.trim()) {
    throw new Error('EMPTY_AI_RESPONSE');
  }

  return extractJsonObject(rawText);
}

async function callAnthropicStructured(
  resolved: ResolvedProviderCredentials,
  params: {
    systemInstruction: string;
    userPrompt: string;
    jsonContract: string;
    maxTokens?: number;
  }
): Promise<Record<string, unknown>> {
  if (!resolved.apiKey || !resolved.baseUrl) {
    throw new Error('PROVIDER_NOT_CONFIGURED');
  }

  const endpoint = `${resolved.baseUrl}/messages`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 55000);

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': resolved.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: resolved.model,
        max_tokens: params.maxTokens || 2400,
        temperature: 0.25,
        system: `${params.systemInstruction}\n\nپاسخ را فقط و دقیقاً به صورت یک شیء JSON معتبر بدون هیچ متن اضافه یا توضیح بیرون از JSON برگردان. ساختار دقیق کلیدهای الزامی JSON:\n${params.jsonContract}`,
        messages: [{ role: 'user', content: params.userPrompt }],
      }),
      signal: controller.signal,
    });

    const text = await resp.text();
    if (!resp.ok) {
      const snippet = text.slice(0, 260);
      if (resp.status === 401 || resp.status === 403) {
        throw new Error(`API_KEY_INVALID (anthropic): ${snippet}`);
      }
      if (resp.status === 429) {
        throw new Error(`RESOURCE_EXHAUSTED 429 (anthropic): ${snippet}`);
      }
      throw new Error(`PROVIDER_HTTP_${resp.status} (anthropic): ${snippet}`);
    }

    const payload = JSON.parse(text) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const rawText = (payload.content || [])
      .filter((block) => block.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('');

    if (!rawText.trim()) {
      throw new Error('EMPTY_AI_RESPONSE');
    }

    return extractJsonObject(rawText);
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateStructuredLegalJson(params: {
  featureId?: AiFeatureId;
  systemInstruction: string;
  userPrompt: string;
  geminiSchema: Schema;
  jsonContract: string;
  maxTokens?: number;
}): Promise<{ data: Record<string, unknown>; providerId: string; model: string }> {
  const config = loadStoredConfig();
  const globalPrimaryItem = getCatalogItem(config.activeProviderId) || getCatalogItem('gemini')!;
  const geminiItem = getCatalogItem('gemini')!;

  const candidates: Array<{ item: AiProviderCatalogItem; modelOverride?: string }> = [];
  const pushCandidate = (item: AiProviderCatalogItem, modelOverride?: string) => {
    const cleanOverride = modelOverride?.trim() || undefined;
    if (
      candidates.some(
        (c) => c.item.id === item.id && (c.modelOverride || '') === (cleanOverride || '')
      )
    ) {
      return;
    }
    candidates.push({ item, modelOverride: cleanOverride });
  };

  if (params.featureId) {
    const route = normalizeFeatureRoutes(config.featureRoutes)[params.featureId];
    if (route && route.providerId !== 'default') {
      const routedItem = getCatalogItem(route.providerId);
      if (routedItem) {
        pushCandidate(routedItem, route.model);
      }
    } else if (route?.model) {
      pushCandidate(globalPrimaryItem, route.model);
    }
  }

  pushCandidate(globalPrimaryItem);

  if (config.fallbackToGemini) {
    pushCandidate(geminiItem);
  }

  let lastError: unknown = null;
  let anyConfigured = false;

  for (const candidate of candidates) {
    const resolvedBase = resolveProvider(candidate.item, config);
    const resolved: ResolvedProviderCredentials =
      candidate.modelOverride && candidate.item.protocol !== 'gemini'
        ? { ...resolvedBase, model: candidate.modelOverride }
        : resolvedBase;

    const hasEndpoint = candidate.item.protocol === 'gemini' || Boolean(resolved.baseUrl);
    if (!resolved.apiKey || !hasEndpoint) {
      continue;
    }
    anyConfigured = true;

    try {
      let data: Record<string, unknown>;
      if (candidate.item.protocol === 'gemini') {
        data = await callGeminiStructured(resolved, {
          systemInstruction: params.systemInstruction,
          userPrompt: params.userPrompt,
          geminiSchema: params.geminiSchema,
        });
      } else if (candidate.item.protocol === 'anthropic') {
        data = await callAnthropicStructured(resolved, {
          systemInstruction: params.systemInstruction,
          userPrompt: params.userPrompt,
          jsonContract: params.jsonContract,
          maxTokens: params.maxTokens,
        });
      } else {
        data = await callOpenAiCompatibleStructured(resolved, {
          systemInstruction: params.systemInstruction,
          userPrompt: params.userPrompt,
          jsonContract: params.jsonContract,
          maxTokens: params.maxTokens,
        });
      }
      return { data, providerId: candidate.item.id, model: resolved.model };
    } catch (err) {
      lastError = err;
      console.warn(
        `AI provider "${candidate.item.id}" (model: ${resolved.model}) failed:`,
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  if (!anyConfigured) {
    throw new Error('NO_PROVIDER_CONFIGURED');
  }

  throw lastError ?? new Error('AI_GENERATION_FAILED');
}

export async function testProviderConnection(providerId: string): Promise<{
  ok: boolean;
  latencyMs: number;
  model: string;
  messageFa: string;
}> {
  const item = getCatalogItem(providerId);
  if (!item) {
    return {
      ok: false,
      latencyMs: 0,
      model: '',
      messageFa: 'سرویس‌دهنده مورد نظر یافت نشد.',
    };
  }

  const config = loadStoredConfig();
  const resolved = resolveProvider(item, config);
  if (!resolved.apiKey) {
    return {
      ok: false,
      latencyMs: 0,
      model: resolved.model,
      messageFa: 'ابتدا کلید API این سرویس را وارد و ذخیره کنید.',
    };
  }
  if (item.protocol !== 'gemini' && !resolved.baseUrl) {
    return {
      ok: false,
      latencyMs: 0,
      model: resolved.model,
      messageFa: 'آدرس سرویس (Base URL) وارد نشده است.',
    };
  }

  const start = Date.now();
  try {
    const testSystem = 'You are a connectivity test endpoint. Return only {"ok":true}.';
    const testPrompt = 'Reply with {"ok":true}';
    const jsonContract = '{"ok": true}';

    if (item.protocol === 'gemini') {
      const ai = new GoogleGenAI({
        apiKey: resolved.apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      await ai.models.generateContent({
        model: resolved.model || 'gemini-4-hydrogen',
        contents: testPrompt,
        config: {
          systemInstruction: testSystem,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
        },
      });
    } else if (item.protocol === 'anthropic') {
      await callAnthropicStructured(resolved, {
        systemInstruction: testSystem,
        userPrompt: testPrompt,
        jsonContract,
        maxTokens: 60,
      });
    } else {
      await callOpenAiCompatibleStructured(resolved, {
        systemInstruction: testSystem,
        userPrompt: testPrompt,
        jsonContract,
        maxTokens: 60,
      });
    }

    const latencyMs = Date.now() - start;
    return {
      ok: true,
      latencyMs,
      model: resolved.model,
      messageFa: `اتصال به ${item.nameFa} با مدل ${resolved.model} برقرار است (${latencyMs.toLocaleString('fa-IR')} میلی‌ثانیه).`,
    };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const raw = err instanceof Error ? err.message : String(err);
    let messageFa = 'اتصال برقرار نشد. آدرس سرویس، نام مدل و اعتبار کلید را بررسی کنید.';
    if (raw.includes('API_KEY_INVALID') || raw.includes('401') || raw.includes('403')) {
      messageFa = 'کلید API نامعتبر است یا دسترسی لازم را ندارد (خطای ۴۰۱/۴۰۳).';
    } else if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
      messageFa = 'اعتبار حساب تمام شده یا سقف درخواست سرویس‌دهنده پر شده است (خطای ۴۲۹).';
    } else if (raw.includes('404')) {
      messageFa = 'نام مدل یا آدرس Endpoint (Base URL) در این سرویس یافت نشد (خطای ۴۰۴).';
    } else if (raw.includes('AbortError') || raw.includes('timeout')) {
      messageFa = 'پاسخ‌گویی سرویس بیش از حد طول کشید (Timeout).';
    }

    return {
      ok: false,
      latencyMs,
      model: resolved.model,
      messageFa,
    };
  }
}
