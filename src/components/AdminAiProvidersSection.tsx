import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Landmark,
  Loader2,
  PlugZap,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { apiUrl } from '../lib/dotnetClient';

type ProviderRegion = 'iran' | 'foreign';

interface ProviderView {
  id: string;
  nameFa: string;
  nameEn: string;
  region: ProviderRegion;
  protocol: 'gemini' | 'openai' | 'anthropic';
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

interface FeatureCatalogItem {
  id: string;
  labelFa: string;
  descriptionFa: string;
}

interface FeatureRouteEntry {
  providerId: string;
  model?: string;
}

interface AiProvidersConfig {
  activeProviderId: string;
  fallbackToGemini: boolean;
  providers: ProviderView[];
  featureCatalog?: FeatureCatalogItem[];
  featureRoutes?: Record<string, FeatureRouteEntry>;
}

interface ProviderDraft {
  apiKey: string;
  baseUrl: string;
  model: string;
}

interface TestOutcome {
  ok: boolean;
  latencyMs: number;
  messageFa: string;
}

interface AdminAiProvidersSectionProps {
  onToast: (msg: string) => void;
}

export const AdminAiProvidersSection: React.FC<AdminAiProvidersSectionProps> = ({ onToast }) => {
  const { user } = useFirebase();

  const [config, setConfig] = useState<AiProvidersConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [regionFilter, setRegionFilter] = useState<'all' | ProviderRegion>('all');

  const [drafts, setDrafts] = useState<Record<string, ProviderDraft>>({});
  const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [deletingKeyId, setDeletingKeyId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, TestOutcome>>({});
  const [savingFallback, setSavingFallback] = useState(false);
  const [routeDrafts, setRouteDrafts] = useState<Record<string, { providerId: string; model: string }>>({});
  const [savingRoutes, setSavingRoutes] = useState(false);

  const authFetch = useCallback(
    async (url: string, init?: RequestInit) => {
      if (!user) {
        throw new Error('ابتدا وارد حساب کاربری مدیر شوید.');
      }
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
        throw new Error(
          typeof data?.error === 'string' && data.error
            ? data.error
            : 'درخواست با خطا مواجه شد.'
        );
      }
      return data;
    },
    [user]
  );

  const syncDraftsFromConfig = useCallback((nextConfig: AiProvidersConfig, resetKeys = false) => {
    setDrafts((prev) => {
      const updated: Record<string, ProviderDraft> = {};
      for (const p of nextConfig.providers) {
        updated[p.id] = {
          apiKey: resetKeys ? '' : prev[p.id]?.apiKey ?? '',
          baseUrl: p.baseUrl || p.defaultBaseUrl,
          model: p.model || p.defaultModel,
        };
      }
      return updated;
    });

    const catalog = nextConfig.featureCatalog || [];
    const routes = nextConfig.featureRoutes || {};
    const nextRouteDrafts: Record<string, { providerId: string; model: string }> = {};
    for (const feat of catalog) {
      const entry = routes[feat.id];
      nextRouteDrafts[feat.id] = {
        providerId: entry?.providerId || 'default',
        model: entry?.model || '',
      };
    }
    setRouteDrafts(nextRouteDrafts);
  }, []);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = (await authFetch('/api/admin/ai-providers')) as AiProvidersConfig;
      setConfig(data);
      syncDraftsFromConfig(data, false);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'دریافت تنظیمات سرویس‌های هوش مصنوعی ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, syncDraftsFromConfig]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const activeProvider = useMemo(
    () => config?.providers.find((p) => p.id === config.activeProviderId) ?? null,
    [config]
  );

  const iranProviders = useMemo(
    () => (config?.providers || []).filter((p) => p.region === 'iran'),
    [config]
  );

  const foreignProviders = useMemo(
    () => (config?.providers || []).filter((p) => p.region === 'foreign'),
    [config]
  );

  const summaryStats = useMemo(() => {
    const iranConfigured = iranProviders.filter((p) => p.isConfigured).length;
    const foreignConfigured = foreignProviders.filter((p) => p.isConfigured).length;
    return {
      iranConfigured,
      iranTotal: iranProviders.length,
      foreignConfigured,
      foreignTotal: foreignProviders.length,
    };
  }, [iranProviders, foreignProviders]);

  const updateDraftField = (providerId: string, field: keyof ProviderDraft, value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [providerId]: {
        apiKey: prev[providerId]?.apiKey ?? '',
        baseUrl: prev[providerId]?.baseUrl ?? '',
        model: prev[providerId]?.model ?? '',
        [field]: value,
      },
    }));
  };

  const handleSaveProvider = async (provider: ProviderView) => {
    const draft = drafts[provider.id];
    if (!draft) return;

    setSavingId(provider.id);
    try {
      const payload: { apiKey?: string; baseUrl?: string; model?: string } = {
        model: draft.model.trim(),
      };
      if (provider.allowCustomBaseUrl) {
        payload.baseUrl = draft.baseUrl.trim();
      }
      if (provider.allowKeyInput && draft.apiKey.trim()) {
        payload.apiKey = draft.apiKey.trim();
      }

      const updated = (await authFetch(`/api/admin/ai-providers/${provider.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      })) as AiProvidersConfig;

      setConfig(updated);
      setDrafts((prev) => ({
        ...prev,
        [provider.id]: {
          apiKey: '',
          baseUrl:
            updated.providers.find((p) => p.id === provider.id)?.baseUrl ?? draft.baseUrl,
          model: updated.providers.find((p) => p.id === provider.id)?.model ?? draft.model,
        },
      }));
      onToast(`تنظیمات سرویس «${provider.nameFa}» با امنیت روی سرور ذخیره شد.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ذخیره تنظیمات با خطا مواجه شد.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteKey = async (provider: ProviderView) => {
    setDeletingKeyId(provider.id);
    try {
      const updated = (await authFetch(`/api/admin/ai-providers/${provider.id}/key`, {
        method: 'DELETE',
      })) as AiProvidersConfig;
      setConfig(updated);
      setTestResults((prev) => {
        const next = { ...prev };
        delete next[provider.id];
        return next;
      });
      onToast(`کلید اختصاصی «${provider.nameFa}» از سرور حذف شد.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'حذف کلید انجام نشد.');
    } finally {
      setDeletingKeyId(null);
    }
  };

  const handleActivateProvider = async (provider: ProviderView) => {
    setActivatingId(provider.id);
    try {
      const updated = (await authFetch(`/api/admin/ai-providers/${provider.id}/activate`, {
        method: 'POST',
      })) as AiProvidersConfig;
      setConfig(updated);
      onToast(`«${provider.nameFa}» به عنوان موتور فعال هوش مصنوعی انتخاب شد.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'فعال‌سازی سرویس انجام نشد.');
    } finally {
      setActivatingId(null);
    }
  };

  const handleTestProvider = async (provider: ProviderView) => {
    setTestingId(provider.id);
    try {
      const result = (await authFetch(`/api/admin/ai-providers/${provider.id}/test`, {
        method: 'POST',
      })) as TestOutcome;
      setTestResults((prev) => ({ ...prev, [provider.id]: result }));
      onToast(result.ok ? `اتصال به ${provider.nameFa} موفق بود.` : result.messageFa);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تست اتصال ناموفق بود.';
      setTestResults((prev) => ({
        ...prev,
        [provider.id]: { ok: false, latencyMs: 0, messageFa: msg },
      }));
      onToast(msg);
    } finally {
      setTestingId(null);
    }
  };

  const handleToggleFallback = async () => {
    if (!config) return;
    setSavingFallback(true);
    try {
      const updated = (await authFetch('/api/admin/ai-settings', {
        method: 'PUT',
        body: JSON.stringify({ fallbackToGemini: !config.fallbackToGemini }),
      })) as AiProvidersConfig;
      setConfig(updated);
      onToast(
        updated.fallbackToGemini
          ? 'بازگشت خودکار به موتور پیش‌فرض در صورت خطا فعال شد.'
          : 'بازگشت خودکار غیرفعال شد؛ فقط موتور انتخابی استفاده می‌شود.'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تغییر تنظیمات انجام نشد.');
    } finally {
      setSavingFallback(false);
    }
  };

  const hasUnsavedRoutes = useMemo(() => {
    const catalog = config?.featureCatalog || [];
    const saved = config?.featureRoutes || {};
    return catalog.some((feat) => {
      const draft = routeDrafts[feat.id];
      if (!draft) return false;
      const savedEntry = saved[feat.id];
      const savedProvider = savedEntry?.providerId || 'default';
      const savedModel = savedEntry?.model || '';
      return draft.providerId !== savedProvider || draft.model.trim() !== savedModel;
    });
  }, [config, routeDrafts]);

  const customRoutedCount = useMemo(() => {
    const routes = config?.featureRoutes || {};
    return Object.values(routes).filter(
      (r) => (r.providerId && r.providerId !== 'default') || Boolean(r.model)
    ).length;
  }, [config]);

  const handleSaveFeatureRoutes = async () => {
    if (!config) return;
    setSavingRoutes(true);
    try {
      const payload: Record<string, { providerId: string; model: string }> = {};
      for (const feat of config.featureCatalog || []) {
        const draft = routeDrafts[feat.id];
        payload[feat.id] = {
          providerId: draft?.providerId || 'default',
          model: draft?.model?.trim() || '',
        };
      }
      const updated = (await authFetch('/api/admin/ai-feature-routes', {
        method: 'PUT',
        body: JSON.stringify({ featureRoutes: payload }),
      })) as AiProvidersConfig;
      setConfig(updated);
      syncDraftsFromConfig(updated, false);
      onToast('مسیریابی اختصاصی مدل‌های هوش مصنوعی برای ابزارها با موفقیت ذخیره شد.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ذخیره مسیریابی ابزارها انجام نشد.');
    } finally {
      setSavingRoutes(false);
    }
  };

  const handleResetAllFeatureRoutes = () => {
    const catalog = config?.featureCatalog || [];
    const reset: Record<string, { providerId: string; model: string }> = {};
    for (const feat of catalog) {
      reset[feat.id] = { providerId: 'default', model: '' };
    }
    setRouteDrafts(reset);
  };

  const renderProviderCard = (provider: ProviderView) => {
    const draft = drafts[provider.id] ?? {
      apiKey: '',
      baseUrl: provider.baseUrl || provider.defaultBaseUrl,
      model: provider.model || provider.defaultModel,
    };
    const isKeyVisible = Boolean(visibleKeys[provider.id]);
    const isSaving = savingId === provider.id;
    const isActivating = activatingId === provider.id;
    const isDeleting = deletingKeyId === provider.id;
    const isTesting = testingId === provider.id;
    const testResult = testResults[provider.id];

    const hasUnsavedChanges =
      draft.apiKey.trim().length > 0 ||
      draft.model.trim() !== provider.model ||
      (provider.allowCustomBaseUrl && draft.baseUrl.trim() !== provider.baseUrl);

    return (
      <div
        key={provider.id}
        className={`rounded-2xl border p-4 sm:p-5 space-y-4 transition-colors ${
          provider.isActive
            ? 'bg-[#FAF7F0] dark:bg-[#0F1E35] border-[#B48A3E] dark:border-[#D4A95A]'
            : 'bg-white dark:bg-[#132238] border-[#E5DDD0] dark:border-[#243550]'
        }`}
      >
        {/* Top Row: Identity & Status */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-bold text-[#13294B] dark:text-[#F5EFE4]">
                {provider.nameFa}
              </h4>
              <span
                dir="ltr"
                className="text-[11px] font-medium text-[#5C6470] dark:text-[#A9B5C7]"
              >
                {provider.nameEn}
              </span>
              {provider.isActive && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424]">
                  <Sparkles className="w-3 h-3" />
                  موتور فعال
                </span>
              )}
            </div>
            <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
              {provider.descriptionFa}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {provider.isConfigured ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {provider.keySource === 'admin'
                  ? 'کلید ثبت‌شده'
                  : provider.allowKeyInput
                  ? 'فعال از سرور (Env)'
                  : 'آماده روی سرور'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-lg bg-[#F3EEE3] dark:bg-[#0D1829] text-[#5C6470] dark:text-[#A9B5C7] whitespace-nowrap">
                بدون کلید
              </span>
            )}
          </div>
        </div>

        {/* Saved Masked Key Preview */}
        {provider.allowKeyInput && provider.maskedKey && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F3EEE3]/70 dark:bg-[#0B1526] border border-[#E5DDD0] dark:border-[#243550] px-3 py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <KeyRound className="w-3.5 h-3.5 text-[#B48A3E] dark:text-[#D4A95A] shrink-0" />
              <span className="text-[#5C6470] dark:text-[#A9B5C7]">کلید فعلی:</span>
              <code
                dir="ltr"
                className="font-mono text-[11px] font-semibold text-[#13294B] dark:text-[#F5EFE4] truncate"
              >
                {provider.maskedKey}
              </code>
            </div>
            {provider.keySource === 'admin' && (
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleDeleteKey(provider)}
                className="min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium text-[#8A2C22] dark:text-[#F4B4AE] hover:bg-white dark:hover:bg-[#132238] flex items-center gap-1 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeleting ? 'در حال حذف...' : 'حذف کلید'}</span>
              </button>
            )}
          </div>
        )}

        {/* Configuration Form Fields */}
        {provider.allowKeyInput ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* API Key Input */}
            <div className="space-y-1.5 md:col-span-2">
              <label className="block text-[11px] font-medium text-[#5C6470] dark:text-[#A9B5C7]">
                {provider.maskedKey
                  ? 'جایگزینی کلید API جدید (در صورت خالی بودن، کلید فعلی حفظ می‌شود)'
                  : `کلید API اکانت ${provider.nameFa}`}
              </label>
              <div className="relative">
                <input
                  type={isKeyVisible ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="new-password"
                  spellCheck={false}
                  value={draft.apiKey}
                  onChange={(e) => updateDraftField(provider.id, 'apiKey', e.target.value)}
                  placeholder={
                    provider.protocol === 'anthropic'
                      ? 'sk-ant-api03-...'
                      : 'sk-...'
                  }
                  className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0B1526] pl-11 pr-3 text-xs font-mono text-[#13294B] dark:text-[#F5EFE4] placeholder:text-[#8E95A0] focus:outline-none focus:border-[#B48A3E]"
                />
                <button
                  type="button"
                  aria-label={isKeyVisible ? 'مخفی کردن کلید' : 'نمایش کلید'}
                  onClick={() =>
                    setVisibleKeys((prev) => ({ ...prev, [provider.id]: !prev[provider.id] }))
                  }
                  className="absolute left-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B] dark:hover:text-[#F5EFE4]"
                >
                  {isKeyVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Model Selection + Custom Input */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium text-[#5C6470] dark:text-[#A9B5C7]">
                نام مدل هوش مصنوعی (Model)
              </label>
              <input
                type="text"
                dir="ltr"
                list={`models-${provider.id}`}
                value={draft.model}
                onChange={(e) => updateDraftField(provider.id, 'model', e.target.value)}
                placeholder={provider.defaultModel}
                className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0B1526] px-3 text-xs font-mono text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
              />
              <datalist id={`models-${provider.id}`}>
                {provider.modelPresets.map((preset) => (
                  <option key={preset} value={preset} />
                ))}
              </datalist>
              {provider.modelPresets.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {provider.modelPresets.slice(0, 4).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => updateDraftField(provider.id, 'model', preset)}
                      dir="ltr"
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono border transition-colors ${
                        draft.model === preset
                          ? 'bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] border-transparent'
                          : 'bg-white dark:bg-[#132238] text-[#5C6470] dark:text-[#A9B5C7] border-[#E5DDD0] dark:border-[#243550] hover:border-[#B48A3E]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Base URL */}
            {provider.allowCustomBaseUrl && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[11px] font-medium text-[#5C6470] dark:text-[#A9B5C7]">
                    آدرس سرویس (Base URL)
                  </label>
                  {provider.defaultBaseUrl && draft.baseUrl !== provider.defaultBaseUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        updateDraftField(provider.id, 'baseUrl', provider.defaultBaseUrl)
                      }
                      className="text-[10px] text-[#B48A3E] dark:text-[#D4A95A] flex items-center gap-0.5 hover:underline"
                    >
                      <RotateCcw className="w-3 h-3" />
                      بازگردانی پیش‌فرض
                    </button>
                  )}
                </div>
                <input
                  type="url"
                  dir="ltr"
                  value={draft.baseUrl}
                  onChange={(e) => updateDraftField(provider.id, 'baseUrl', e.target.value)}
                  placeholder={provider.defaultBaseUrl || 'https://api.example.com/v1'}
                  className="w-full min-h-[44px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0B1526] px-3 text-xs font-mono text-[#13294B] dark:text-[#F5EFE4] placeholder:text-[#8E95A0] focus:outline-none focus:border-[#B48A3E]"
                />
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl bg-[#F3EEE3]/70 dark:bg-[#0B1526] border border-[#E5DDD0] dark:border-[#243550] px-3.5 py-2.5 text-xs text-[#5C6470] dark:text-[#A9B5C7] flex flex-wrap items-center justify-between gap-2">
            <span>
              مدل فعال سرور:{' '}
              <code dir="ltr" className="font-mono font-semibold text-[#13294B] dark:text-[#F5EFE4]">
                {provider.model}
              </code>
            </span>
            <span className="text-[11px]">مدیریت خودکار کلید از طریق محیط سرور</span>
          </div>
        )}

        {/* Test Result Banner */}
        {testResult && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2 border ${
              testResult.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900/60 text-[#8A2C22] dark:text-[#F4B4AE]'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{testResult.messageFa}</span>
          </div>
        )}

        {/* Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#EFE9DE] dark:border-[#203049]">
          <div className="flex flex-wrap items-center gap-2">
            {provider.allowKeyInput && (
              <button
                type="button"
                disabled={isSaving || !hasUnsavedChanges}
                onClick={() => void handleSaveProvider(provider)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center gap-1.5 disabled:opacity-45 whitespace-nowrap"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{isSaving ? 'در حال ذخیره...' : 'ذخیره تنظیمات'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={isTesting || !provider.isConfigured}
              onClick={() => void handleTestProvider(provider)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 disabled:opacity-45 whitespace-nowrap"
            >
              {isTesting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#B48A3E]" />
              ) : (
                <PlugZap className="w-3.5 h-3.5 text-[#B48A3E]" />
              )}
              <span>{isTesting ? 'در حال تست...' : 'تست اتصال'}</span>
            </button>
          </div>

          <button
            type="button"
            disabled={provider.isActive || isActivating || !provider.isConfigured}
            onClick={() => void handleActivateProvider(provider)}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              provider.isActive
                ? 'bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 cursor-default'
                : 'border border-[#B48A3E]/60 text-[#13294B] dark:text-[#F5EFE4] hover:bg-[#13294B] hover:text-[#FAF7F0] dark:hover:bg-[#B48A3E] dark:hover:text-[#0B1424] disabled:opacity-40'
            }`}
          >
            {isActivating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5" />
            )}
            <span>{provider.isActive ? 'موتور فعال فعلی' : 'انتخاب به عنوان موتور فعال'}</span>
          </button>
        </div>
      </div>
    );
  };

  if (loading && !config) {
    return (
      <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-8 flex items-center justify-center gap-2.5 text-xs text-[#5C6470] dark:text-[#A9B5C7]">
        <Loader2 className="w-4 h-4 animate-spin text-[#B48A3E]" />
        <span>در حال بارگذاری تنظیمات سرویس‌های هوش مصنوعی...</span>
      </div>
    );
  }

  if (loadError && !config) {
    return (
      <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-6 space-y-3 text-center">
        <p className="text-xs text-[#8A2C22] dark:text-[#F4B4AE]">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadConfig()}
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
      {/* Header & Active Engine Control Card */}
      <div className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#B48A3E] dark:text-[#D4A95A]" />
              <span>مدیریت کلید اکانت‌های هوش مصنوعی ایرانی و خارجی</span>
            </h2>
            <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] mt-1 leading-relaxed">
              کلیدها به صورت رمزنگاری‌شده (AES-256) صرفاً روی سرور ذخیره می‌شوند و هرگز به مرورگر کاربران ارسال نمی‌گردند. موتور انتخاب‌شده برای تمام بخش‌های تحلیل، مقایسه، دادخواست و قرارداد اعمال می‌شود.
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadConfig()}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#13294B] dark:text-[#F5EFE4] hover:border-[#B48A3E] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 text-[#B48A3E] ${loading ? 'animate-spin' : ''}`} />
            <span>بروزرسانی وضعیت</span>
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-3.5 space-y-1">
            <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">موتور فعال فعلی</div>
            <div className="text-sm font-bold text-[#13294B] dark:text-[#F5EFE4] truncate">
              {activeProvider?.nameFa || 'گوگل جمنای'}
            </div>
            <div dir="ltr" className="text-[11px] font-mono text-[#B48A3E] dark:text-[#D4A95A] truncate text-right">
              {activeProvider?.model || 'gemini-4-hydrogen'}
            </div>
          </div>

          <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-3.5 space-y-1">
            <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">سرویس‌های ایرانی متصل</div>
            <div className="text-xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
              {summaryStats.iranConfigured.toLocaleString('fa-IR')}{' '}
              <span className="text-xs font-normal text-[#5C6470] dark:text-[#A9B5C7]">
                از {summaryStats.iranTotal.toLocaleString('fa-IR')}
              </span>
            </div>
          </div>

          <div className="bg-[#FAF7F0] dark:bg-[#0F1C30] border border-[#E5DDD0] dark:border-[#243550] rounded-2xl p-3.5 space-y-1">
            <div className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">سرویس‌های خارجی متصل</div>
            <div className="text-xl font-bold text-[#13294B] dark:text-[#F5EFE4] tabular-nums">
              {summaryStats.foreignConfigured.toLocaleString('fa-IR')}{' '}
              <span className="text-xs font-normal text-[#5C6470] dark:text-[#A9B5C7]">
                از {summaryStats.foreignTotal.toLocaleString('fa-IR')}
              </span>
            </div>
          </div>
        </div>

        {/* Fallback Toggle & Region Filter */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={savingFallback || !config}
            onClick={() => void handleToggleFallback()}
            className="min-h-[44px] px-3.5 py-2 rounded-2xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] flex items-center justify-between md:justify-start gap-3 text-right hover:border-[#B48A3E] transition-colors"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#B48A3E] shrink-0" />
              <span className="text-xs font-medium text-[#13294B] dark:text-[#F5EFE4]">
                بازگشت خودکار به موتور پیش‌فرض سرور در صورت خطای سرویس فعال
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap ${
                config?.fallbackToGemini
                  ? 'bg-emerald-600/15 text-emerald-800 dark:text-emerald-300'
                  : 'bg-[#E5DDD0] dark:bg-[#243550] text-[#5C6470] dark:text-[#A9B5C7]'
              }`}
            >
              {config?.fallbackToGemini ? 'فعال' : 'غیرفعال'}
            </span>
          </button>

          <div className="flex items-center gap-1 p-1 bg-[#F3EEE3] dark:bg-[#0D1829] rounded-xl self-start md:self-auto">
            {[
              { id: 'all', label: 'همه سرویس‌ها' },
              { id: 'iran', label: 'سرویس‌های ایرانی' },
              { id: 'foreign', label: 'سرویس‌های خارجی' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRegionFilter(opt.id as 'all' | ProviderRegion)}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  regionFilter === opt.id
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

      {/* Per-Feature AI Model Routing Card */}
      {config?.featureCatalog && config.featureCatalog.length > 0 && (
        <section className="bg-white dark:bg-[#132238] border border-[#E5DDD0] dark:border-[#243550] rounded-3xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1">
              <h3 className="text-sm sm:text-base font-bold text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
                <span>تخصیص موتور و مدل جداگانه به ازای هر ابزار</span>
              </h3>
              <p className="text-xs text-[#5C6470] dark:text-[#A9B5C7] leading-relaxed">
                می‌توانید برای ابزارهای سنگین‌تر (مثل تنظیم دادخواست یا ریسک‌سنجی قرارداد) مدل قوی‌تر و برای ابزارهای سریع‌تر (مثل تحلیل اصطلاح یا ترجمه) مدل اقتصادی‌تر انتخاب کنید. در صورت عدم انتخاب، موتور فعال سراسری استفاده می‌شود.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="text-xs font-medium text-[#5C6470] dark:text-[#A9B5C7] tabular-nums">
                مسیر اختصاصی فعال: {customRoutedCount.toLocaleString('fa-IR')} از{' '}
                {config.featureCatalog.length.toLocaleString('fa-IR')}
              </span>
              <button
                type="button"
                onClick={handleResetAllFeatureRoutes}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] text-xs font-medium text-[#5C6470] dark:text-[#A9B5C7] hover:text-[#13294B] dark:hover:text-[#F5EFE4] flex items-center gap-1 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>بازگشت همه به پیش‌فرض</span>
              </button>
              <button
                type="button"
                disabled={savingRoutes || !hasUnsavedRoutes}
                onClick={() => void handleSaveFeatureRoutes()}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#13294B] dark:bg-[#B48A3E] text-[#FAF7F0] dark:text-[#0B1424] text-xs font-medium flex items-center gap-1.5 disabled:opacity-45 whitespace-nowrap"
              >
                {savingRoutes ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{savingRoutes ? 'در حال ذخیره...' : 'ذخیره مسیریابی'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {config.featureCatalog.map((feat) => {
              const draft = routeDrafts[feat.id] || { providerId: 'default', model: '' };
              const targetProvider =
                draft.providerId === 'default'
                  ? activeProvider
                  : config.providers.find((p) => p.id === draft.providerId) || null;
              const isGeminiSelected = targetProvider?.protocol === 'gemini';
              const isConfigured = targetProvider?.isConfigured ?? false;

              return (
                <div
                  key={feat.id}
                  className="rounded-2xl border border-[#E5DDD0] dark:border-[#243550] bg-[#FAF7F0] dark:bg-[#0F1C30] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#13294B] dark:text-[#F5EFE4]">
                        {feat.labelFa}
                      </div>
                      <p className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7] mt-0.5 leading-relaxed">
                        {feat.descriptionFa}
                      </p>
                    </div>
                    {draft.providerId !== 'default' && !isConfigured && (
                      <span className="text-[10px] font-semibold text-[#8A2C22] dark:text-[#F4B4AE] shrink-0">
                        بدون کلید
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="block text-[10px] font-medium text-[#5C6470] dark:text-[#A9B5C7]">
                        سرویس‌دهنده
                      </label>
                      <select
                        value={draft.providerId}
                        onChange={(e) =>
                          setRouteDrafts((prev) => ({
                            ...prev,
                            [feat.id]: {
                              providerId: e.target.value,
                              model: '',
                            },
                          }))
                        }
                        className="w-full min-h-[40px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] px-2.5 text-xs text-[#13294B] dark:text-[#F5EFE4] focus:outline-none focus:border-[#B48A3E]"
                      >
                        <option value="default">
                          پیش‌فرض سراسری ({activeProvider?.nameFa || 'گوگل جمنای'})
                        </option>
                        <optgroup label="سرویس‌های ایرانی">
                          {iranProviders.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nameFa} {p.isConfigured ? '✓' : '(نیازمند کلید)'}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="سرویس‌های خارجی">
                          {foreignProviders.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nameFa} {p.isConfigured ? '✓' : '(نیازمند کلید)'}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[10px] font-medium text-[#5C6470] dark:text-[#A9B5C7]">
                        مدل اختصاصی (اختیاری)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        disabled={isGeminiSelected}
                        list={`route-models-${feat.id}`}
                        value={isGeminiSelected ? '' : draft.model}
                        onChange={(e) =>
                          setRouteDrafts((prev) => ({
                            ...prev,
                            [feat.id]: {
                              providerId: prev[feat.id]?.providerId || 'default',
                              model: e.target.value,
                            },
                          }))
                        }
                        placeholder={
                          isGeminiSelected
                            ? targetProvider?.model || 'gemini-4-hydrogen'
                            : targetProvider?.model || 'مدل پیش‌فرض سرویس'
                        }
                        className="w-full min-h-[40px] rounded-xl border border-[#E5DDD0] dark:border-[#243550] bg-white dark:bg-[#132238] px-2.5 text-xs font-mono text-[#13294B] dark:text-[#F5EFE4] placeholder:text-[#8E95A0] disabled:opacity-60 focus:outline-none focus:border-[#B48A3E]"
                      />
                      {targetProvider && targetProvider.modelPresets.length > 0 && !isGeminiSelected && (
                        <datalist id={`route-models-${feat.id}`}>
                          {targetProvider.modelPresets.map((preset) => (
                            <option key={preset} value={preset} />
                          ))}
                        </datalist>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Iranian AI Providers Section */}
      {(regionFilter === 'all' || regionFilter === 'iran') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <h3 className="text-sm font-bold text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-2">
              <Landmark className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
              <span>اکانت‌ها و درگاه‌های هوش مصنوعی ایرانی</span>
            </h3>
            <span className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
              پرداخت ریالی · بدون نیاز به تحریم‌شکن
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5">
            {iranProviders.map((provider) => renderProviderCard(provider))}
          </div>
        </section>
      )}

      {/* Foreign AI Providers Section */}
      {(regionFilter === 'all' || regionFilter === 'foreign') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <h3 className="text-sm font-bold text-[#13294B] dark:text-[#F5EFE4] flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#B48A3E] dark:text-[#D4A95A]" />
              <span>اکانت‌ها و سرویس‌های هوش مصنوعی خارجی</span>
            </h3>
            <span className="text-[11px] text-[#5C6470] dark:text-[#A9B5C7]">
              اتصال مستقیم سرور به API رسمی
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5">
            {foreignProviders.map((provider) => renderProviderCard(provider))}
          </div>
        </section>
      )}
    </div>
  );
};
