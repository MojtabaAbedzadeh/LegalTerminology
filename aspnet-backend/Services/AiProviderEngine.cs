using System.Diagnostics;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using LegalTerminology.Api.Data;
using LegalTerminology.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace LegalTerminology.Api.Services;

public record AiProviderCatalogItem(
    string Id,
    string NameFa,
    string NameEn,
    string Region, // "iran" | "foreign"
    string Protocol, // "gemini" | "openai" | "anthropic"
    string DescriptionFa,
    string Website,
    string DefaultBaseUrl,
    string DefaultModel,
    string[] ModelPresets,
    string EnvKey,
    bool AllowKeyInput,
    bool AllowCustomBaseUrl);

public record AiFeatureCatalogItem(string Id, string LabelFa, string DescriptionFa);

public record FeatureRouteDto(string ProviderId, string? Model);

public record PublicProviderView(
    string Id,
    string NameFa,
    string NameEn,
    string Region,
    string Protocol,
    string DescriptionFa,
    string Website,
    string BaseUrl,
    string DefaultBaseUrl,
    string Model,
    string DefaultModel,
    string[] ModelPresets,
    bool AllowKeyInput,
    bool AllowCustomBaseUrl,
    bool IsConfigured,
    string KeySource,
    string MaskedKey,
    bool IsActive,
    string? UpdatedAt);

public record PublicAiConfigResponse(
    string ActiveProviderId,
    bool FallbackToGemini,
    List<PublicProviderView> Providers,
    AiFeatureCatalogItem[] FeatureCatalog,
    Dictionary<string, FeatureRouteDto> FeatureRoutes);

public record ProviderTestOutcome(bool Ok, long LatencyMs, string Model, string MessageFa);

public class AiProviderEngine
{
    private readonly AppDbContext _db;
    private readonly HttpClient _http;
    private readonly IConfiguration _config;
    private readonly SecretCryptoService _crypto;
    private readonly ILogger<AiProviderEngine> _logger;

    public static readonly AiFeatureCatalogItem[] FeatureCatalog =
    [
        new("analyze", "تحلیل اصطلاح حقوقی", "تعریف دقیق، معادل انگلیسی، مثال عملی و مبنای قانونی اصطلاحات"),
        new("compare", "مقایسه تطبیقی اصطلاحات", "مقایسه دو نهاد یا اصطلاح حقوقی و استخراج وجوه افتراق آزمونی"),
        new("petition", "تنظیم دادخواست و لایحه", "نگارش پیش‌نویس رسمی دادخواست، شکواییه، لایحه دفاعیه و اظهارنامه"),
        new("clause", "تنظیم بند قراردادی دوزبانه", "نگارش بندهای استاندارد قرارداد به دو زبان فارسی و انگلیسی"),
        new("review_contract", "بررسی و ریسک‌سنجی قرارداد", "کشف بندهای پرریسک، تعارض با قوانین آمره و پیشنهاد متن اصلاح‌شده"),
        new("analyze_verdict", "خلاصه‌ساز رأی و جهات تجدیدنظر", "تحلیل رأی دادگاه و استخراج جهات نقض مطابق ماده ۳۴۸ ق.آ.د.م و ۴۳۴ ق.آ.د.ک"),
        new("translate", "مترجم تخصصی حقوقی", "ترجمه رسمی دوزبانه فارسی ⇄ انگلیسی متون قراردادی و قضایی"),
        new("scenario", "تحلیل سناریو و مشاوره معنایی", "تبدیل شرح مشکل روزمره به عنوان دعوا، مرجع صالح و نقشه راه اقدام"),
    ];

    public static readonly AiProviderCatalogItem[] ProviderCatalog =
    [
        // --- Iranian AI Providers ---
        new("avalai", "آوال‌ای‌آی", "AvalAI", "iran", "openai",
            "درگاه یکپارچه ایرانی با پشتیبانی از مدل‌های GPT، Claude، Gemini و DeepSeek با پرداخت ریالی و بدون تحریم.",
            "avalai.ir", "https://api.avalai.ir/v1", "gpt-4o-mini",
            ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "claude-3-5-sonnet-20241022", "gemini-2.0-flash", "deepseek-chat"],
            "AVALAI_API_KEY", true, true),

        new("gapgpt", "گپ‌جی‌پی‌تی", "GapGPT", "iran", "openai",
            "سرویس ایرانی ارائه‌دهنده API سازگار با OpenAI برای دسترسی پایدار به مدل‌های روز از داخل ایران.",
            "gapgpt.app", "https://api.gapgpt.app/v1", "gpt-4o-mini",
            ["gpt-4o-mini", "gpt-4o", "claude-3-5-sonnet", "gemini-2.0-flash", "deepseek-chat"],
            "GAPGPT_API_KEY", true, true),

        new("liara", "هوش مصنوعی لیارا", "Liara AI", "iran", "openai",
            "سرویس ابری ایرانی لیارا با پایداری بالا و دسترسی مستقیم به مدل‌های OpenAI، Anthropic و DeepSeek.",
            "liara.ir", "https://ai.liara.ir/api/v1", "openai/gpt-4o-mini",
            ["openai/gpt-4o-mini", "openai/gpt-4o", "anthropic/claude-3.5-sonnet", "google/gemini-2.0-flash-001", "deepseek/deepseek-chat"],
            "LIARA_AI_API_KEY", true, true),

        new("metis", "متیس", "MetisAI", "iran", "openai",
            "پلتفرم ایرانی ارائه API هوش مصنوعی با رابط استاندارد OpenAI و پشتیبانی ریالی.",
            "metisai.ir", "https://api.metisai.ir/openai/v1", "gpt-4o-mini",
            ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"],
            "METIS_API_KEY", true, true),

        new("iran_custom", "سرویس ایرانی سفارشی", "Custom Iranian API", "iran", "openai",
            "اتصال به سایر سرویس‌های ایرانی (مانند TalkBot، Gilas، سرور اختصاصی یا هر درگاه سازگار با OpenAI).",
            "talkbot.ir", "https://api.talkbot.ir/v1", "gpt-4o-mini",
            ["gpt-4o-mini", "gpt-4o", "deepseek-chat", "claude-3-5-sonnet"],
            "IRAN_CUSTOM_AI_API_KEY", true, true),

        // --- Foreign AI Providers ---
        new("gemini", "گوگل جمنای (موتور پیش‌فرض سرور)", "Google Gemini (Server Default)", "foreign", "gemini",
            "موتور پیش‌فرض متصل به محیط سرور؛ کلید آن به صورت خودکار از تنظیمات امن سرور خوانده می‌شود و نیازی به ورود دستی ندارد.",
            "ai.google.dev", "", "gemini-2.5-flash",
            ["gemini-2.5-flash", "gemini-2.5-pro"],
            "GEMINI_API_KEY", false, false),

        new("openai", "اوپن‌ای‌آی (ChatGPT)", "OpenAI", "foreign", "openai",
            "اتصال مستقیم به API رسمی OpenAI با پشتیبانی از خانواده مدل‌های GPT-4o و GPT-4.1.",
            "platform.openai.com", "https://api.openai.com/v1", "gpt-4o-mini",
            ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1", "o4-mini"],
            "OPENAI_API_KEY", true, true),

        new("anthropic", "آنتروپیک (Claude)", "Anthropic Claude", "foreign", "anthropic",
            "اتصال مستقیم به API رسمی Claude با دقت بسیار بالا در نگارش حقوقی و تحلیل متون فارسی.",
            "console.anthropic.com", "https://api.anthropic.com/v1", "claude-3-5-sonnet-latest",
            ["claude-3-5-sonnet-latest", "claude-3-5-haiku-latest", "claude-sonnet-4-20250514"],
            "ANTHROPIC_API_KEY", true, true),

        new("openrouter", "اوپن‌روتر", "OpenRouter", "foreign", "openai",
            "دسترسی یکپارچه به صدها مدل خارجی (OpenAI، Claude، DeepSeek، Llama و Qwen) با یک کلید.",
            "openrouter.ai", "https://openrouter.ai/api/v1", "openai/gpt-4o-mini",
            ["openai/gpt-4o-mini", "anthropic/claude-3.5-sonnet", "deepseek/deepseek-chat-v3-0324", "google/gemini-2.5-flash", "meta-llama/llama-3.3-70b-instruct"],
            "OPENROUTER_API_KEY", true, true),

        new("deepseek", "دیپ‌سیک", "DeepSeek", "foreign", "openai",
            "مدل‌های اقتصادی و قدرتمند استدلالی DeepSeek برای تحلیل‌های دقیق حقوقی.",
            "platform.deepseek.com", "https://api.deepseek.com/v1", "deepseek-chat",
            ["deepseek-chat", "deepseek-reasoner"],
            "DEEPSEEK_API_KEY", true, true),

        new("groq", "گروک (Groq)", "Groq Cloud", "foreign", "openai",
            "اجرای فوق‌سریع مدل‌های متن‌باز مانند Llama 3.3 و Qwen با تاخیر بسیار پایین.",
            "console.groq.com", "https://api.groq.com/openai/v1", "llama-3.3-70b-versatile",
            ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "qwen-qwq-32b"],
            "GROQ_API_KEY", true, true),

        new("xai", "ایکس‌ای‌آی (Grok)", "xAI Grok", "foreign", "openai",
            "اتصال مستقیم به API رسمی xAI برای استفاده از مدل‌های خانواده Grok.",
            "console.x.ai", "https://api.x.ai/v1", "grok-3-mini",
            ["grok-3-mini", "grok-3"],
            "XAI_API_KEY", true, true),

        new("foreign_custom", "سرویس خارجی سفارشی", "Custom Foreign OpenAI-Compatible", "foreign", "openai",
            "اتصال به هر سرویس خارجی سازگار با استاندارد OpenAI (مانند Together، Mistral، Fireworks یا سرور شخصی).",
            "openai.com", "", "gpt-4o-mini",
            ["gpt-4o-mini", "mistral-large-latest", "llama-3.3-70b"],
            "FOREIGN_CUSTOM_AI_API_KEY", true, true),
    ];

    public AiProviderEngine(
        AppDbContext db,
        HttpClient http,
        IConfiguration config,
        SecretCryptoService crypto,
        ILogger<AiProviderEngine> logger)
    {
        _db = db;
        _http = http;
        _config = config;
        _crypto = crypto;
        _logger = logger;
    }

    public static AiProviderCatalogItem? FindCatalogItem(string? id) =>
        ProviderCatalog.FirstOrDefault(p => p.Id.Equals(id?.Trim(), StringComparison.OrdinalIgnoreCase));

    private async Task<AiGlobalSetting> GetOrCreateGlobalSettingAsync(CancellationToken ct)
    {
        var setting = await _db.AiGlobalSettings.FirstOrDefaultAsync(s => s.Id == 1, ct);
        if (setting is not null) return setting;

        setting = new AiGlobalSetting { Id = 1, ActiveProviderId = "gemini", FallbackToGemini = true };
        _db.AiGlobalSettings.Add(setting);
        await _db.SaveChangesAsync(ct);
        return setting;
    }

    private string? GetEnvKey(AiProviderCatalogItem item)
    {
        var raw = Environment.GetEnvironmentVariable(item.EnvKey);
        if (string.IsNullOrWhiteSpace(raw) && item.Id == "gemini")
        {
            raw = _config["Gemini:ApiKey"] ?? Environment.GetEnvironmentVariable("API_KEY");
        }

        var clean = (raw ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(clean) ||
            clean == "MY_GEMINI_API_KEY" ||
            clean == "SET_VIA_ENVIRONMENT_OR_USER_SECRETS" ||
            clean.StartsWith("MY_", StringComparison.Ordinal))
        {
            return null;
        }
        return clean;
    }

    private sealed record ResolvedCreds(
        AiProviderCatalogItem Item,
        string? ApiKey,
        string KeySource,
        string MaskedKey,
        string BaseUrl,
        string Model,
        string? UpdatedAt);

    private ResolvedCreds Resolve(AiProviderCatalogItem item, AiProviderConfig? stored)
    {
        string? apiKey = null;
        var keySource = "none";
        var maskedKey = string.Empty;

        if (item.AllowKeyInput && !string.IsNullOrWhiteSpace(stored?.EncryptedApiKey))
        {
            var decrypted = _crypto.Decrypt(stored.EncryptedApiKey);
            if (!string.IsNullOrWhiteSpace(decrypted))
            {
                apiKey = decrypted;
                keySource = "admin";
                maskedKey = !string.IsNullOrWhiteSpace(stored.KeyPreview)
                    ? stored.KeyPreview
                    : SecretCryptoService.MaskKey(decrypted);
            }
        }

        if (string.IsNullOrEmpty(apiKey))
        {
            var envKey = GetEnvKey(item);
            if (!string.IsNullOrWhiteSpace(envKey))
            {
                apiKey = envKey;
                keySource = "env";
                maskedKey = item.AllowKeyInput ? SecretCryptoService.MaskKey(envKey) : "پیکربندی‌شده در سرور";
            }
        }

        var baseUrl = (!string.IsNullOrWhiteSpace(stored?.BaseUrl) ? stored.BaseUrl! : item.DefaultBaseUrl)
            .Trim()
            .TrimEnd('/');

        var model = !string.IsNullOrWhiteSpace(stored?.Model)
            ? stored.Model!.Trim()
            : item.Id == "gemini"
                ? (_config["Gemini:Model"] ?? item.DefaultModel)
                : item.DefaultModel;

        return new ResolvedCreds(
            item,
            apiKey,
            keySource,
            maskedKey,
            baseUrl,
            model,
            stored?.UpdatedAtUtc.ToString("O"));
    }

    public static (bool Ok, string Value, string? Error) ValidateBaseUrl(string? url)
    {
        var trimmed = (url ?? string.Empty).Trim().TrimEnd('/');
        if (string.IsNullOrEmpty(trimmed)) return (true, string.Empty, null);

        if (!Uri.TryCreate(trimmed, UriKind.Absolute, out var parsed) ||
            (parsed.Scheme != Uri.UriSchemeHttps && parsed.Scheme != Uri.UriSchemeHttp))
        {
            return (false, string.Empty, "آدرس سرویس باید با https:// یا http:// شروع شود.");
        }

        if (!string.IsNullOrEmpty(parsed.UserInfo))
        {
            return (false, string.Empty, "آدرس سرویس نباید شامل نام کاربری یا رمز عبور باشد.");
        }

        var host = parsed.Host.ToLowerInvariant();
        if (host is "169.254.169.254" or "metadata.google.internal" or "metadata" ||
            host.EndsWith(".internal", StringComparison.Ordinal))
        {
            return (false, string.Empty, "این آدرس مجاز نیست.");
        }

        return (true, trimmed, null);
    }

    public async Task<PublicAiConfigResponse> GetPublicConfigAsync(CancellationToken ct = default)
    {
        var global = await GetOrCreateGlobalSettingAsync(ct);
        var storedList = await _db.AiProviderConfigs.AsNoTracking().ToDictionaryAsync(x => x.ProviderId, ct);
        var routeList = await _db.AiFeatureRoutes.AsNoTracking().ToDictionaryAsync(x => x.FeatureId, ct);

        var providers = ProviderCatalog.Select(item =>
        {
            storedList.TryGetValue(item.Id, out var stored);
            var resolved = Resolve(item, stored);
            var hasEndpoint = item.Protocol == "gemini" || !string.IsNullOrWhiteSpace(resolved.BaseUrl);
            return new PublicProviderView(
                item.Id,
                item.NameFa,
                item.NameEn,
                item.Region,
                item.Protocol,
                item.DescriptionFa,
                item.Website,
                resolved.BaseUrl,
                item.DefaultBaseUrl,
                resolved.Model,
                item.DefaultModel,
                item.ModelPresets,
                item.AllowKeyInput,
                item.AllowCustomBaseUrl,
                !string.IsNullOrWhiteSpace(resolved.ApiKey) && hasEndpoint,
                resolved.KeySource,
                resolved.MaskedKey,
                string.Equals(global.ActiveProviderId, item.Id, StringComparison.OrdinalIgnoreCase),
                resolved.UpdatedAt);
        }).ToList();

        var featureRoutes = new Dictionary<string, FeatureRouteDto>();
        foreach (var feat in FeatureCatalog)
        {
            if (routeList.TryGetValue(feat.Id, out var r))
            {
                featureRoutes[feat.Id] = new FeatureRouteDto(r.ProviderId, r.ModelOverride);
            }
            else
            {
                featureRoutes[feat.Id] = new FeatureRouteDto("default", null);
            }
        }

        return new PublicAiConfigResponse(
            global.ActiveProviderId,
            global.FallbackToGemini,
            providers,
            FeatureCatalog,
            featureRoutes);
    }

    public async Task<(bool Ok, string? Error, PublicAiConfigResponse? Config)> UpdateProviderAsync(
        string providerId,
        string? apiKey,
        string? baseUrl,
        string? model,
        CancellationToken ct = default)
    {
        var item = FindCatalogItem(providerId);
        if (item is null) return (false, "سرویس‌دهنده مورد نظر یافت نشد.", null);

        var entity = await _db.AiProviderConfigs.FirstOrDefaultAsync(x => x.ProviderId == item.Id, ct);
        if (entity is null)
        {
            entity = new AiProviderConfig { ProviderId = item.Id };
            _db.AiProviderConfigs.Add(entity);
        }

        if (!string.IsNullOrWhiteSpace(apiKey))
        {
            if (!item.AllowKeyInput)
            {
                return (false, "کلید موتور پیش‌فرض Google Gemini تنها از طریق تنظیمات امن سرور مدیریت می‌شود.", null);
            }

            var cleanKey = apiKey.Trim();
            if (cleanKey.Length < 8 || cleanKey.Length > 500)
            {
                return (false, "طول کلید API نامعتبر است.", null);
            }

            entity.EncryptedApiKey = _crypto.Encrypt(cleanKey);
            entity.KeyPreview = SecretCryptoService.MaskKey(cleanKey);
        }

        if (baseUrl is not null && item.AllowCustomBaseUrl)
        {
            var check = ValidateBaseUrl(baseUrl);
            if (!check.Ok) return (false, check.Error, null);
            entity.BaseUrl = string.IsNullOrEmpty(check.Value) ? item.DefaultBaseUrl : check.Value;
        }

        if (model is not null)
        {
            var cleanModel = model.Trim();
            if (cleanModel.Length > 120) cleanModel = cleanModel[..120];
            if (!string.IsNullOrEmpty(cleanModel)) entity.Model = cleanModel;
        }

        entity.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        return (true, null, await GetPublicConfigAsync(ct));
    }

    public async Task<(bool Ok, string? Error, PublicAiConfigResponse? Config)> ClearProviderKeyAsync(
        string providerId,
        CancellationToken ct = default)
    {
        var item = FindCatalogItem(providerId);
        if (item is null) return (false, "سرویس‌دهنده مورد نظر یافت نشد.", null);
        if (!item.AllowKeyInput) return (false, "امکان حذف کلید موتور پیش‌فرض سرور وجود ندارد.", null);

        var entity = await _db.AiProviderConfigs.FirstOrDefaultAsync(x => x.ProviderId == item.Id, ct);
        if (entity is not null)
        {
            entity.EncryptedApiKey = null;
            entity.KeyPreview = null;
            entity.UpdatedAtUtc = DateTime.UtcNow;
            await _db.SaveChangesAsync(ct);
        }

        return (true, null, await GetPublicConfigAsync(ct));
    }

    public async Task<(bool Ok, string? Error, PublicAiConfigResponse? Config)> SetActiveProviderAsync(
        string providerId,
        CancellationToken ct = default)
    {
        var item = FindCatalogItem(providerId);
        if (item is null) return (false, "سرویس‌دهنده مورد نظر یافت نشد.", null);

        var stored = await _db.AiProviderConfigs.AsNoTracking().FirstOrDefaultAsync(x => x.ProviderId == item.Id, ct);
        var resolved = Resolve(item, stored);
        if (string.IsNullOrWhiteSpace(resolved.ApiKey))
        {
            return (false, $"برای فعال‌سازی «{item.NameFa}» ابتدا کلید API آن را وارد و ذخیره کنید.", null);
        }
        if (item.Protocol != "gemini" && string.IsNullOrWhiteSpace(resolved.BaseUrl))
        {
            return (false, $"برای فعال‌سازی «{item.NameFa}» وارد کردن آدرس سرویس (Base URL) الزامی است.", null);
        }

        var global = await GetOrCreateGlobalSettingAsync(ct);
        global.ActiveProviderId = item.Id;
        global.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        return (true, null, await GetPublicConfigAsync(ct));
    }

    public async Task<PublicAiConfigResponse> UpdateGlobalSettingsAsync(bool? fallbackToGemini, CancellationToken ct = default)
    {
        var global = await GetOrCreateGlobalSettingAsync(ct);
        if (fallbackToGemini.HasValue)
        {
            global.FallbackToGemini = fallbackToGemini.Value;
            global.UpdatedAtUtc = DateTime.UtcNow;
            await _db.SaveChangesAsync(ct);
        }
        return await GetPublicConfigAsync(ct);
    }

    public async Task<(bool Ok, string? Error, PublicAiConfigResponse? Config)> UpdateFeatureRoutesAsync(
        Dictionary<string, FeatureRouteDto> incoming,
        CancellationToken ct = default)
    {
        var existing = await _db.AiFeatureRoutes.ToDictionaryAsync(x => x.FeatureId, ct);

        foreach (var feat in FeatureCatalog)
        {
            if (!incoming.TryGetValue(feat.Id, out var route) || route is null) continue;

            var providerId = string.IsNullOrWhiteSpace(route.ProviderId) ? "default" : route.ProviderId.Trim();
            if (providerId != "default" && FindCatalogItem(providerId) is null)
            {
                return (false, $"سرویس‌دهنده انتخاب‌شده برای «{feat.LabelFa}» معتبر نیست.", null);
            }

            var cleanModel = string.IsNullOrWhiteSpace(route.Model)
                ? null
                : route.Model.Trim()[..Math.Min(120, route.Model.Trim().Length)];

            if (existing.TryGetValue(feat.Id, out var entity))
            {
                entity.ProviderId = providerId;
                entity.ModelOverride = cleanModel;
                entity.UpdatedAtUtc = DateTime.UtcNow;
            }
            else
            {
                _db.AiFeatureRoutes.Add(new AiFeatureRoute
                {
                    FeatureId = feat.Id,
                    ProviderId = providerId,
                    ModelOverride = cleanModel,
                    UpdatedAtUtc = DateTime.UtcNow
                });
            }
        }

        await _db.SaveChangesAsync(ct);
        return (true, null, await GetPublicConfigAsync(ct));
    }

    public async Task<ProviderTestOutcome> TestProviderConnectionAsync(string providerId, CancellationToken ct = default)
    {
        var item = FindCatalogItem(providerId);
        if (item is null) return new ProviderTestOutcome(false, 0, "", "سرویس‌دهنده مورد نظر یافت نشد.");

        var stored = await _db.AiProviderConfigs.AsNoTracking().FirstOrDefaultAsync(x => x.ProviderId == item.Id, ct);
        var resolved = Resolve(item, stored);

        if (string.IsNullOrWhiteSpace(resolved.ApiKey))
            return new ProviderTestOutcome(false, 0, resolved.Model, "ابتدا کلید API این سرویس را وارد و ذخیره کنید.");

        if (item.Protocol != "gemini" && string.IsNullOrWhiteSpace(resolved.BaseUrl))
            return new ProviderTestOutcome(false, 0, resolved.Model, "آدرس سرویس (Base URL) وارد نشده است.");

        var sw = Stopwatch.StartNew();
        try
        {
            const string sys = "You are a connectivity test endpoint. Return only {\"ok\":true}.";
            const string prompt = "Reply with {\"ok\":true}";
            const string contract = "{\"ok\": true}";

            await CallProviderAsync(resolved, sys, prompt, contract, 60, ct);
            sw.Stop();
            return new ProviderTestOutcome(
                true,
                sw.ElapsedMilliseconds,
                resolved.Model,
                $"اتصال به {item.NameFa} با مدل {resolved.Model} برقرار است ({sw.ElapsedMilliseconds} میلی‌ثانیه).");
        }
        catch (Exception ex)
        {
            sw.Stop();
            var raw = ex.Message;
            var msg = "اتصال برقرار نشد. آدرس سرویس، نام مدل و اعتبار کلید را بررسی کنید.";
            if (raw.Contains("401") || raw.Contains("403") || raw.Contains("API_KEY_INVALID"))
                msg = "کلید API نامعتبر است یا دسترسی لازم را ندارد (خطای ۴۰۱/۴۰۳).";
            else if (raw.Contains("429") || raw.Contains("RESOURCE_EXHAUSTED"))
                msg = "اعتبار حساب تمام شده یا سقف درخواست سرویس‌دهنده پر شده است (خطای ۴۲۹).";
            else if (raw.Contains("404"))
                msg = "نام مدل یا آدرس Endpoint (Base URL) در این سرویس یافت نشد (خطای ۴۰۴).";

            return new ProviderTestOutcome(false, sw.ElapsedMilliseconds, resolved.Model, msg);
        }
    }

    public async Task<(JsonElement Data, string ProviderId, string Model)> GenerateStructuredLegalJsonAsync(
        string? featureId,
        string systemInstruction,
        string userPrompt,
        string jsonContract,
        int maxTokens = 2400,
        CancellationToken ct = default)
    {
        var global = await GetOrCreateGlobalSettingAsync(ct);
        var storedMap = await _db.AiProviderConfigs.AsNoTracking().ToDictionaryAsync(x => x.ProviderId, ct);

        var globalItem = FindCatalogItem(global.ActiveProviderId) ?? FindCatalogItem("gemini")!;
        var geminiItem = FindCatalogItem("gemini")!;

        var candidates = new List<(AiProviderCatalogItem Item, string? ModelOverride)>();
        void AddCandidate(AiProviderCatalogItem item, string? modelOverride = null)
        {
            var clean = string.IsNullOrWhiteSpace(modelOverride) ? null : modelOverride.Trim();
            if (!candidates.Any(c => c.Item.Id == item.Id && string.Equals(c.ModelOverride, clean, StringComparison.Ordinal)))
            {
                candidates.Add((item, clean));
            }
        }

        if (!string.IsNullOrWhiteSpace(featureId))
        {
            var route = await _db.AiFeatureRoutes.AsNoTracking()
                .FirstOrDefaultAsync(r => r.FeatureId == featureId, ct);

            if (route is not null && route.ProviderId != "default")
            {
                var routedItem = FindCatalogItem(route.ProviderId);
                if (routedItem is not null) AddCandidate(routedItem, route.ModelOverride);
            }
            else if (!string.IsNullOrWhiteSpace(route?.ModelOverride))
            {
                AddCandidate(globalItem, route.ModelOverride);
            }
        }

        AddCandidate(globalItem);
        if (global.FallbackToGemini) AddCandidate(geminiItem);

        Exception? lastError = null;
        var anyConfigured = false;

        foreach (var (item, modelOverride) in candidates)
        {
            storedMap.TryGetValue(item.Id, out var stored);
            var resolved = Resolve(item, stored);
            if (!string.IsNullOrWhiteSpace(modelOverride) && item.Protocol != "gemini")
            {
                resolved = resolved with { Model = modelOverride! };
            }

            var hasEndpoint = item.Protocol == "gemini" || !string.IsNullOrWhiteSpace(resolved.BaseUrl);
            if (string.IsNullOrWhiteSpace(resolved.ApiKey) || !hasEndpoint) continue;

            anyConfigured = true;
            try
            {
                var json = await CallProviderAsync(resolved, systemInstruction, userPrompt, jsonContract, maxTokens, ct);
                using var doc = JsonDocument.Parse(json);
                return (doc.RootElement.Clone(), item.Id, resolved.Model);
            }
            catch (Exception ex)
            {
                lastError = ex;
                _logger.LogWarning(ex, "AI provider {ProviderId} ({Model}) failed", item.Id, resolved.Model);
            }
        }

        if (!anyConfigured)
            throw new InvalidOperationException("NO_PROVIDER_CONFIGURED");

        throw lastError ?? new InvalidOperationException("AI_GENERATION_FAILED");
    }

    private Task<string> CallProviderAsync(
        ResolvedCreds resolved,
        string systemInstruction,
        string userPrompt,
        string jsonContract,
        int maxTokens,
        CancellationToken ct) =>
        resolved.Item.Protocol switch
        {
            "gemini" => CallGeminiAsync(resolved, systemInstruction, userPrompt, jsonContract, ct),
            "anthropic" => CallAnthropicAsync(resolved, systemInstruction, userPrompt, jsonContract, maxTokens, ct),
            _ => CallOpenAiCompatibleAsync(resolved, systemInstruction, userPrompt, jsonContract, maxTokens, ct)
        };

    private async Task<string> CallGeminiAsync(
        ResolvedCreds resolved,
        string systemInstruction,
        string userPrompt,
        string jsonContract,
        CancellationToken ct)
    {
        var url = $"https://generativelanguage.googleapis.com/v1beta/models/{resolved.Model}:generateContent?key={Uri.EscapeDataString(resolved.ApiKey!)}";
        var fullSystem = $"{systemInstruction}\n\nپاسخ را دقیقاً در قالب یک شیء JSON معتبر مطابق ساختار زیر برگردان:\n{jsonContract}";

        var payload = new
        {
            systemInstruction = new { parts = new[] { new { text = fullSystem } } },
            contents = new[] { new { parts = new[] { new { text = userPrompt } } } },
            generationConfig = new { responseMimeType = "application/json", temperature = 0.25 }
        };

        using var req = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json")
        };
        using var resp = await _http.SendAsync(req, ct);
        var body = await resp.Content.ReadAsStringAsync(ct);

        if (!resp.IsSuccessStatusCode)
            throw new HttpRequestException($"PROVIDER_HTTP_{(int)resp.StatusCode} (gemini): {body[..Math.Min(260, body.Length)]}");

        using var doc = JsonDocument.Parse(body);
        var rawText = doc.RootElement
            .GetProperty("candidates")[0]
            .GetProperty("content")
            .GetProperty("parts")[0]
            .GetProperty("text")
            .GetString() ?? "{}";

        return ExtractJsonObject(rawText);
    }

    private async Task<string> CallOpenAiCompatibleAsync(
        ResolvedCreds resolved,
        string systemInstruction,
        string userPrompt,
        string jsonContract,
        int maxTokens,
        CancellationToken ct)
    {
        var endpoint = resolved.BaseUrl.EndsWith("/chat/completions", StringComparison.OrdinalIgnoreCase)
            ? resolved.BaseUrl
            : $"{resolved.BaseUrl}/chat/completions";

        var fullSystem = $"{systemInstruction}\n\nپاسخ را فقط و دقیقاً به صورت یک شیء JSON معتبر بدون هیچ متن اضافه یا Markdown برگردان. ساختار دقیق کلیدهای الزامی JSON:\n{jsonContract}";

        var payload = new
        {
            model = resolved.Model,
            temperature = 0.25,
            max_tokens = maxTokens,
            response_format = new { type = "json_object" },
            messages = new object[]
            {
                new { role = "system", content = fullSystem },
                new { role = "user", content = userPrompt }
            }
        };

        using var req = new HttpRequestMessage(HttpMethod.Post, endpoint)
        {
            Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json")
        };
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", resolved.ApiKey);

        using var resp = await _http.SendAsync(req, ct);
        var body = await resp.Content.ReadAsStringAsync(ct);

        if (!resp.IsSuccessStatusCode)
        {
            var snippet = body[..Math.Min(260, body.Length)];
            if ((int)resp.StatusCode is 401 or 403)
                throw new HttpRequestException($"API_KEY_INVALID ({resolved.Item.Id}): {snippet}");
            if ((int)resp.StatusCode == 429)
                throw new HttpRequestException($"RESOURCE_EXHAUSTED 429 ({resolved.Item.Id}): {snippet}");
            throw new HttpRequestException($"PROVIDER_HTTP_{(int)resp.StatusCode} ({resolved.Item.Id}): {snippet}");
        }

        using var doc = JsonDocument.Parse(body);
        var rawText = doc.RootElement
            .GetProperty("choices")[0]
            .GetProperty("message")
            .GetProperty("content")
            .GetString() ?? "{}";

        return ExtractJsonObject(rawText);
    }

    private async Task<string> CallAnthropicAsync(
        ResolvedCreds resolved,
        string systemInstruction,
        string userPrompt,
        string jsonContract,
        int maxTokens,
        CancellationToken ct)
    {
        var endpoint = $"{resolved.BaseUrl}/messages";
        var fullSystem = $"{systemInstruction}\n\nپاسخ را فقط و دقیقاً به صورت یک شیء JSON معتبر بدون هیچ متن اضافه برگردان. ساختار دقیق کلیدهای الزامی JSON:\n{jsonContract}";

        var payload = new
        {
            model = resolved.Model,
            max_tokens = maxTokens,
            temperature = 0.25,
            system = fullSystem,
            messages = new[] { new { role = "user", content = userPrompt } }
        };

        using var req = new HttpRequestMessage(HttpMethod.Post, endpoint)
        {
            Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json")
        };
        req.Headers.Add("x-api-key", resolved.ApiKey!);
        req.Headers.Add("anthropic-version", "2023-06-01");

        using var resp = await _http.SendAsync(req, ct);
        var body = await resp.Content.ReadAsStringAsync(ct);

        if (!resp.IsSuccessStatusCode)
        {
            var snippet = body[..Math.Min(260, body.Length)];
            if ((int)resp.StatusCode is 401 or 403)
                throw new HttpRequestException($"API_KEY_INVALID (anthropic): {snippet}");
            if ((int)resp.StatusCode == 429)
                throw new HttpRequestException($"RESOURCE_EXHAUSTED 429 (anthropic): {snippet}");
            throw new HttpRequestException($"PROVIDER_HTTP_{(int)resp.StatusCode} (anthropic): {snippet}");
        }

        using var doc = JsonDocument.Parse(body);
        var sb = new StringBuilder();
        foreach (var block in doc.RootElement.GetProperty("content").EnumerateArray())
        {
            if (block.TryGetProperty("type", out var t) && t.GetString() == "text" &&
                block.TryGetProperty("text", out var txt))
            {
                sb.Append(txt.GetString());
            }
        }

        return ExtractJsonObject(sb.ToString());
    }

    private static string ExtractJsonObject(string raw)
    {
        var trimmed = raw.Trim();
        var fenceMatch = Regex.Match(trimmed, @"```(?:json)?\s*([\s\S]*?)```", RegexOptions.IgnoreCase);
        if (fenceMatch.Success) trimmed = fenceMatch.Groups[1].Value.Trim();

        var start = trimmed.IndexOf('{');
        var end = trimmed.LastIndexOf('}');
        if (start >= 0 && end > start)
        {
            trimmed = trimmed[start..(end + 1)];
        }

        using var _ = JsonDocument.Parse(trimmed);
        return trimmed;
    }
}
