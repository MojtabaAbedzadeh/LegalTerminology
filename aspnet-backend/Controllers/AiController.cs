using System.Text.Json;
using System.Security.Claims;
using LegalTerminology.Api.Data;
using LegalTerminology.Api.Models;
using Microsoft.EntityFrameworkCore;
using LegalTerminology.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LegalTerminology.Api.Controllers;

[ApiController]
[Route("api/ai")]
[Authorize]
public class AiController : ControllerBase
{
    private readonly AiProviderEngine _ai;

    private readonly AppDbContext _db;

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<AiController> _logger;

    public AiController(AiProviderEngine ai, AppDbContext db, IServiceScopeFactory scopeFactory, ILogger<AiController> logger)
    {
        _ai = ai;
        _db = db;
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    public record AnalyzeRequest(string Term, string? SecondTerm, string? BranchLabel, string? Mode = "term");

    [HttpPost("analyze")]
    public async Task<IActionResult> Analyze([FromBody] AnalyzeRequest req, CancellationToken ct)
    {
        var cleanTerm = (req.Term ?? string.Empty).Trim();
        var cleanSecond = (req.SecondTerm ?? string.Empty).Trim();
        var cleanBranch = string.IsNullOrWhiteSpace(req.BranchLabel) ? "حقوق عمومی و خصوصی" : req.BranchLabel.Trim();
        var activeMode = string.Equals(req.Mode, "compare", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrEmpty(cleanSecond)
            ? "compare"
            : "term";

        if (string.IsNullOrEmpty(cleanTerm) || cleanTerm.Length > 200)
            return BadRequest(new { error = "لطفاً یک اصطلاح حقوقی معتبر (حداکثر ۲۰۰ کاراکتر) وارد کنید." });

        if (activeMode == "compare" && cleanSecond.Length > 200)
            return BadRequest(new { error = "اصطلاح دوم بیش از حد مجاز طولانی است." });

        const string systemInstruction =
            "تو یک استاد تمام حقوق و وکیل پایه یک دادگستری مسلط به نظام حقوقی ایران و اصطلاحات حقوق تطبیقی انگلیسی/لاتین هستی. " +
            "پاسخ‌ها باید کاملاً مستند، دقیق، به زبان فارسی فصیح حقوقی و کوتاه و کاربردی برای مطالعه در گوشی هوشمند باشند. " +
            "اگر استناد قانونی مشخصی در قوانین ایران یا آرای وحدت رویه وجود دارد ذکر کن و هرگز شماره ماده جعلی نساز.";

        var userPrompt = activeMode == "compare"
            ? $"دو اصطلاح حقوقی «{cleanTerm}» و «{cleanSecond}» را در شاخه {cleanBranch} مقایسه و تحلیل کن. تعریف فشرده و دقیق، معادل‌های انگلیسی، ۲ مثال عملی و ملموس و مهم‌ترین وجوه افتراق آن‌ها را ارائه بده."
            : $"اصطلاح حقوقی «{cleanTerm}» (در گرایش {cleanBranch}) را تحلیل کن. تعریف دقیق، معادل انگلیسی/لاتین معتبر، ۲ مثال کاربردی در قرارداد یا پرونده قضایی، مبنای قانونی مرتبط و تفاوت کلیدی آن با مفاهیم نزدیک را ارائه بده.";

        const string contract = """
        {
          "titleFa": "عنوان فارسی اصطلاح یا عنوان مقایسه دو اصطلاح",
          "titleEn": "معادل انگلیسی یا لاتین دقیق",
          "branch": "یکی از مقادیر: civil | criminal | commercial | procedure | public",
          "branchLabel": "نام فارسی شاخه حقوقی",
          "summary": "تعریف دقیق و تحلیلی به فارسی فصیح (۳ تا ۵ جمله)",
          "legalBasis": "مبنای قانونی یا مواد مرتبط در قوانین ایران",
          "examples": ["مثال عملی ۱", "مثال عملی ۲"],
          "comparisonPoints": ["نکته آزمونی یا وجه افتراق ۱", "نکته ۲", "نکته ۳"]
        }
        """;

        return await ExecuteAiAsync(
            activeMode == "compare" ? "compare" : "analyze",
            systemInstruction,
            userPrompt,
            contract,
            1600,
            new Dictionary<string, object?>
            {
                ["mode"] = activeMode,
                ["query"] = activeMode == "compare" ? $"{cleanTerm} در برابر {cleanSecond}" : cleanTerm
            },
            ct);
    }

    public record PetitionDraftRequest(
        string? DocumentType,
        string? CourtType,
        string? SubjectTitle,
        string? PartyRole,
        string? ClaimAmount,
        string? Facts,
        string? EvidenceNotes);

    [HttpPost("petition")]
    public async Task<IActionResult> DraftPetition([FromBody] PetitionDraftRequest req, CancellationToken ct)
    {
        var cleanDocType = Clamp(req.DocumentType, 80, "دادخواست حقوقی بدوی");
        var cleanCourt = Clamp(req.CourtType, 120, "دادگاه عمومی حقوقی");
        var cleanSubject = (req.SubjectTitle ?? string.Empty).Trim();
        var cleanRole = Clamp(req.PartyRole, 60, "خواهان / شاکی");
        var cleanAmount = Clamp(req.ClaimAmount, 120, "");
        var cleanFacts = (req.Facts ?? string.Empty).Trim();
        var cleanEvidence = Clamp(req.EvidenceNotes, 500, "");

        if (string.IsNullOrEmpty(cleanSubject) || cleanSubject.Length > 250)
            return BadRequest(new { error = "لطفاً عنوان خواسته یا موضوع دعوا را مشخص کنید (حداکثر ۲۵۰ کاراکتر)." });

        if (cleanFacts.Length is < 15 or > 3500)
            return BadRequest(new { error = "لطفاً شرح ماوقع را با جزئیات کافی (حداقل ۱۵ و حداکثر ۳۵۰۰ کاراکتر) وارد کنید." });

        const string systemInstruction =
            "تو یک وکیل پایه یک دادگستری با تجربه و مسلط به آیین نگارش دادخواست، شکواییه، لایحه دفاعیه و اظهارنامه در محاکم قضایی ایران (نظام ثنا) هستی. " +
            "متن باید کاملاً رسمی، مستدل، مطابق با ساختار استاندارد فرم‌های قضایی ایران، دارای استناد دقیق به مواد قانونی و عاری از حاشیه‌پردازی باشد. هرگز شماره ماده جعلی نساز.";

        var userPrompt =
            $"یک پیش‌نویس کامل و قابل استفاده در دفاتر خدمات الکترونیک قضایی تنظیم کن:\n" +
            $"- نوع برگه قضایی: {cleanDocType}\n" +
            $"- مرجع رسیدگی پیشنهادی: {cleanCourt}\n" +
            $"- سمت متقاضی: {cleanRole}\n" +
            $"- موضوع خواسته / عنوان: {cleanSubject}\n" +
            $"- بهای خواسته: {(string.IsNullOrEmpty(cleanAmount) ? "تعیین‌نشده / نیازمند تقویم" : cleanAmount)}\n" +
            $"- شرح ماوقع: {cleanFacts}\n" +
            $"- مدارک و مستندات: {(string.IsNullOrEmpty(cleanEvidence) ? "بر اساس شرح ماوقع پیشنهاد شود" : cleanEvidence)}";

        const string contract = """
        {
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
        }
        """;

        return await ExecuteAiAsync(
            "petition",
            systemInstruction,
            userPrompt,
            contract,
            2800,
            new Dictionary<string, object?> { ["kind"] = "petition" },
            ct);
    }

    public record ClauseDraftRequest(
        string? ContractContext,
        string[]? SelectedTerms,
        string? CustomGoal);

    [HttpPost("clause")]
    public async Task<IActionResult> DraftClause([FromBody] ClauseDraftRequest req, CancellationToken ct)
    {
        var cleanContext = Clamp(req.ContractContext, 150, "قرارداد تجاری و خدمات");
        var termsList = (req.SelectedTerms ?? [])
            .Select(t => (t ?? string.Empty).Trim())
            .Where(t => !string.IsNullOrEmpty(t))
            .Take(5)
            .ToArray();
        var cleanGoal = Clamp(req.CustomGoal, 800, "");

        if (termsList.Length == 0 && string.IsNullOrEmpty(cleanGoal))
            return BadRequest(new { error = "لطفاً حداقل یک اصطلاح حقوقی یا هدف قراردادی را مشخص کنید." });

        const string systemInstruction =
            "تو یک مشاور ارشد قراردادهای داخلی و بین‌المللی مسلط به نگارش حقوقی دوزبانه فارسی و انگلیسی هستی. خروجی باید دقیق، عملیاتی و آماده درج در متن قرارداد باشد.";

        var userPrompt =
            $"برای «{cleanContext}» یک بند قراردادی استاندارد و حرفه‌ای به دو زبان فارسی (مطابق قانون مدنی و تجارت ایران) و انگلیسی (مطابق استاندارد قراردادهای بین‌المللی) بر اساس مفاهیم زیر تنظیم کن:\n" +
            $"مفاهیم انتخاب‌شده: {(termsList.Length > 0 ? string.Join("، ", termsList) : "توافقی")}\n" +
            $"توضیحات تکمیلی: {(string.IsNullOrEmpty(cleanGoal) ? "پوشش کامل حقوق و تعهدات طرفین و ضمانت اجرا" : cleanGoal)}";

        const string contract = """
        {
          "clauseTitleFa": "عنوان فارسی ماده یا بند قراردادی",
          "clauseTitleEn": "Exact English Contract Clause Title",
          "clauseTextFa": "متن حقوقی کامل و مستحکم بند به زبان فارسی",
          "clauseTextEn": "Full standard legal English clause text",
          "riskNotes": ["نکته ریسک ۱", "نکته ریسک ۲", "نکته ریسک ۳"]
        }
        """;

        return await ExecuteAiAsync(
            "clause",
            systemInstruction,
            userPrompt,
            contract,
            2000,
            new Dictionary<string, object?>
            {
                ["kind"] = "clause",
                ["contractContext"] = cleanContext
            },
            ct);
    }

    public record ReviewContractRequest(string? ContractText, string? ContractType, string? PartyRole);

    [HttpPost("review-contract")]
    public async Task<IActionResult> ReviewContract([FromBody] ReviewContractRequest req, CancellationToken ct)
    {
        var cleanText = (req.ContractText ?? string.Empty).Trim();
        var cleanType = Clamp(req.ContractType, 120, "قرارداد عمومی / تجاری");
        var cleanRole = Clamp(req.PartyRole, 80, "طرف اول / کارفرما");

        if (cleanText.Length is < 30 or > 15000)
            return BadRequest(new { error = "لطفاً متن قرارداد یا بندهای مورد بررسی را وارد کنید (حداقل ۳۰ و حداکثر ۱۵٬۰۰۰ کاراکتر)." });

        const string systemInstruction =
            "تو یک وکیل ارشد قراردادهای تجاری و مدنی مسلط به قانون مدنی، قانون تجارت، قانون کار، قانون روابط موجر و مستأجر و قوانین آمره ایران هستی. " +
            "متن قرارداد ارائه‌شده را از دیدگاه حقوقی طرف مشخص‌شده تحلیل کن، بندهای پرریسک و تعارض با قوانین آمره را کشف کن و متن اصلاح‌شده دقیق پیشنهاد بده.";

        var userPrompt = $"قرارداد زیر را از زاویه منافع «{cleanRole}» در قالب «{cleanType}» بررسی و ریسک‌سنجی کن:\n\n{cleanText}";

        const string contract = """
        {
          "overallRiskLevel": "low | medium | high",
          "summaryFa": "ارزیابی کلی قرارداد در ۳ تا ۴ جمله",
          "risks": [
            {
              "clauseRef": "ماده یا موضوع بند",
              "title": "عنوان کوتاه ریسک",
              "severity": "high | medium | low",
              "issueFa": "توضیح دقیق ریسک یا ابهام",
              "legalConflictFa": "تعارض با قانون آمره یا اثر حقوقی نامطلوب",
              "suggestedRewriteFa": "متن جایگزین و اصلاح‌شده پیشنهادی"
            }
          ],
          "missingClauses": ["بند حفاظتی جاافتاده ۱", "بند ۲"],
          "negotiationTips": ["توصیه عملی پیش از امضا ۱", "توصیه ۲"]
        }
        """;

        return await ExecuteAiAsync("review_contract", systemInstruction, userPrompt, contract, 3200, null, ct);
    }

    public record AnalyzeVerdictRequest(string? VerdictText, string? CaseType, string? ClientPosition);

    [HttpPost("analyze-verdict")]
    public async Task<IActionResult> AnalyzeVerdict([FromBody] AnalyzeVerdictRequest req, CancellationToken ct)
    {
        var cleanText = (req.VerdictText ?? string.Empty).Trim();
        var cleanType = Clamp(req.CaseType, 100, "دعوای حقوقی");
        var cleanPos = Clamp(req.ClientPosition, 100, "محکوم‌علیه (متقاضی تجدیدنظر/نقض)");

        if (cleanText.Length is < 30 or > 15000)
            return BadRequest(new { error = "لطفاً متن رأی دادگاه یا شرح پرونده را وارد کنید (حداقل ۳۰ و حداکثر ۱۵٬۰۰۰ کاراکتر)." });

        const string systemInstruction =
            "تو یک وکیل پایه یک با تجربه در دیوان عالی کشور و دادگاه‌های تجدیدنظر استان هستی و بر ماده ۳۴۸ ق.آ.د.م و ماده ۴۳۴ ق.آ.د.ک تسلط کامل داری. " +
            "متن رأی یا پرونده را بی‌طرفانه خلاصه کن و جهات نقض احتمالی، استدلال‌های دفاعی مستند، نقاط ضعف و چک‌لیست شکلی را استخراج کن.";

        var userPrompt = $"نوع پرونده: {cleanType}\nجایگاه موکل: {cleanPos}\n\n{cleanText}";

        const string contract = """
        {
          "summaryFa": "خلاصه فشرده گردش‌کار و نتیجه رأی",
          "courtReasoningFa": "تحلیل استدلال اصلی قاضی و مبانی صدور رأی",
          "appealGrounds": [
            {
              "groundTitle": "عنوان جهت نقض یا تجدیدنظر",
              "legalArticle": "مستند قانونی مرتبط",
              "argumentFa": "استدلال دقیق حقوقی برای لایحه"
            }
          ],
          "defensePoints": ["نکته دفاعی ۱", "نکته ۲"],
          "weaknessesToAddress": ["نقطه ضعف ۱", "نقطه ضعف ۲"],
          "proceduralChecklist": ["اقدام شکلی و موعد قانونی ۱", "اقدام ۲"]
        }
        """;

        return await ExecuteAiAsync("analyze_verdict", systemInstruction, userPrompt, contract, 3200, null, ct);
    }

    public record TranslateRequest(string? Text, string? Direction, string? DocumentStyle);

    [HttpPost("translate")]
    public async Task<IActionResult> Translate([FromBody] TranslateRequest req, CancellationToken ct)
    {
        var cleanText = (req.Text ?? string.Empty).Trim();
        var cleanDir = string.Equals(req.Direction, "en-to-fa", StringComparison.OrdinalIgnoreCase) ? "en-to-fa" : "fa-to-en";
        var cleanStyle = Clamp(req.DocumentStyle, 100, "قراردادی و تجاری رسمی");

        if (cleanText.Length is < 5 or > 8000)
            return BadRequest(new { error = "لطفاً متن حقوقی مورد نظر برای ترجمه را وارد کنید (حداقل ۵ و حداکثر ۸٬۰۰۰ کاراکتر)." });

        const string systemInstruction =
            "تو یک مترجم رسمی قوه قضاییه و حقوقدان دوزبانه مسلط به ترمینولوژی حقوق ایران و حقوق انگلیسی/بین‌المللی هستی. " +
            "متن را با حفظ کامل دقت حقوقی ترجمه کن و فهرست اصطلاحات کلیدی را با توضیح فارسی ارائه بده.";

        var userPrompt = cleanDir == "fa-to-en"
            ? $"متن حقوقی فارسی زیر را با سبک «{cleanStyle}» به انگلیسی حقوقی رسمی ترجمه کن:\n\n{cleanText}"
            : $"متن حقوقی انگلیسی زیر را با سبک «{cleanStyle}» به فارسی فصیح حقوقی ترجمه کن:\n\n{cleanText}";

        const string contract = """
        {
          "translatedText": "متن کامل ترجمه‌شده با لحن رسمی حقوقی",
          "keyTerms": [
            {
              "sourceTerm": "اصطلاح مبدأ",
              "targetTerm": "معادل دقیق مقصد",
              "noteFa": "توضیح کوتاه فارسی"
            }
          ],
          "draftingNotes": ["نکته ظریف حقوقی ۱", "نکته ۲"]
        }
        """;

        return await ExecuteAiAsync(
            "translate",
            systemInstruction,
            userPrompt,
            contract,
            2600,
            new Dictionary<string, object?> { ["direction"] = cleanDir },
            ct);
    }

    public record ScenarioRequest(string? ScenarioText);

    [HttpPost("scenario")]
    public async Task<IActionResult> AnalyzeScenario([FromBody] ScenarioRequest req, CancellationToken ct)
    {
        var cleanScenario = (req.ScenarioText ?? string.Empty).Trim();
        if (cleanScenario.Length is < 15 or > 3500)
            return BadRequest(new { error = "لطفاً شرح مشکل یا سناریوی حقوقی خود را وارد کنید (حداقل ۱۵ و حداکثر ۳٬۵۰۰ کاراکتر)." });

        const string systemInstruction =
            "تو یک مشاور حقوقی ارشد و وکیل پایه یک دادگستری در ایران هستی. سناریوی کاربر را به توصیف حقوقی دقیق، عنوان استاندارد دعوا/شکواییه در سامانه عدل ایران، مرجع صالح، مواد قانونی، نقشه راه اقدام و اصطلاحات کلیدی فارسی تبدیل کن.";

        const string contract = """
        {
          "legalCharacterizationFa": "توصیف حقوقی دقیق واقعه",
          "recommendedClaimTitles": ["عنوان دقیق دعوا یا شکواییه ۱"],
          "competentCourtFa": "مرجع قضایی یا اداری صالح",
          "branch": "civil | criminal | commercial | procedure | public",
          "keyArticles": ["ماده قانونی ۱", "ماده ۲"],
          "actionSteps": ["گام عملی اول", "گام دوم", "گام سوم"],
          "relatedTermKeywords": ["اصطلاح ۱", "اصطلاح ۲", "اصطلاح ۳"],
          "urgentWarnings": ["هشدار مهم ۱"]
        }
        """;

        return await ExecuteAiAsync("scenario", systemInstruction, $"سناریوی کاربر:\n{cleanScenario}", contract, 2200, null, ct);
    }

    private async Task<IActionResult> ExecuteAiAsync(
        string featureId,
        string systemInstruction,
        string userPrompt,
        string jsonContract,
        int maxTokens,
        Dictionary<string, object?>? extraFields,
        CancellationToken ct)
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var uid))
            return Unauthorized();

        var cost = featureId is "petition" or "review_contract" or "analyze_verdict" ? 2 : 1;
        var usageId = Guid.NewGuid();
        await using (var tx = await _db.Database.BeginTransactionAsync(ct))
        {
            var now = DateTime.UtcNow;
            var updated = await _db.Users.Where(u => u.Id == uid &&
                u.SubscriptionStatus == SubscriptionStatus.Active && u.RemainingCredits >= cost &&
                (u.SubscriptionExpiresAtUtc == null || u.SubscriptionExpiresAtUtc > now))
                .ExecuteUpdateAsync(set => set
                    .SetProperty(u => u.RemainingCredits, u => u.RemainingCredits - cost)
                    .SetProperty(u => u.UsedCredits, u => u.UsedCredits + cost)
                    .SetProperty(u => u.UpdatedAtUtc, now), ct);
            if (updated != 1)
                return StatusCode(402, new { error = "اعتبار کافی یا اشتراک فعال ندارید." });

            var name = await _db.Users.Where(u => u.Id == uid).Select(u => u.FullName).SingleAsync(ct);
            _db.AiUsageLogs.Add(new AiUsageLog
            {
                Id = usageId, UserId = uid, UserDisplayName = name, Mode = featureId,
                Query = "AI request", CreditsDeducted = cost, CreatedAtUtc = now
            });
            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }

        try
        {
            var (data, _, _) = await _ai.GenerateStructuredLegalJsonAsync(
                featureId,
                systemInstruction,
                userPrompt,
                jsonContract,
                maxTokens,
                ct);

            if (data.ValueKind != JsonValueKind.Object)
                throw new InvalidOperationException("INVALID_PROVIDER_RESPONSE");

            var merged = new Dictionary<string, object?>();
            if (extraFields is not null)
            {
                foreach (var kv in extraFields) merged[kv.Key] = kv.Value;
            }
            if (data.ValueKind == JsonValueKind.Object)
            {
                foreach (var prop in data.EnumerateObject())
                {
                    merged[prop.Name] = prop.Value;
                }
            }

            return Ok(merged);
        }
        catch (Exception ex)
        {
            try
            {
                await RefundCreditsAsync(uid, usageId, cost);
            }
            catch (Exception refundError)
            {
                _logger.LogError("AI credit refund failed for usage {UsageId}; error type: {ErrorType}", usageId, refundError.GetType().Name);
                return StatusCode(500, new { error = "بازگشت اعتبار با خطا مواجه شد. لطفاً با پشتیبانی تماس بگیرید." });
            }

            var msg = ex.Message;
            if (msg.Contains("NO_PROVIDER_CONFIGURED"))
            {
                return StatusCode(503, new
                {
                    error = "سرویس دستیار هوشمند در حال حاضر فعال نیست. مدیر سیستم می‌تواند از پنل مدیریت یک سرویس هوش مصنوعی ایرانی یا خارجی را تنظیم کند."
                });
            }
            if (msg.Contains("API_KEY_INVALID") || msg.Contains("PERMISSION_DENIED"))
            {
                return StatusCode(503, new
                {
                    error = "کلید سرویس هوش مصنوعی فعال نامعتبر است یا دسترسی ندارد. لطفاً از پنل مدیریت بررسی کنید."
                });
            }
            if (msg.Contains("RESOURCE_EXHAUSTED") || msg.Contains("429"))
            {
                return StatusCode(429, new
                {
                    error = "سقف درخواست‌ها یا اعتبار سرویس هوش مصنوعی پر شده است. لطفاً کمی بعد دوباره امتحان کنید."
                });
            }
            return StatusCode(500, new
            {
                error = "خطا در ارتباط با دستیار هوش مصنوعی. لطفاً اتصال اینترنت یا تنظیمات سرویس را بررسی کنید."
            });
        }
    }

    // A separate context and timeout allow compensation even after client cancellation.
    // Marking the usage entry and restoring the balance in one transaction prevents double refunds.
    private async Task RefundCreditsAsync(Guid uid, Guid usageId, int cost)
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
        var refundCt = timeout.Token;
        await using var scope = _scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await using var tx = await db.Database.BeginTransactionAsync(refundCt);

        var marked = await db.AiUsageLogs
            .Where(l => l.Id == usageId && l.UserId == uid && l.CreditsDeducted == cost)
            .ExecuteUpdateAsync(set => set
                .SetProperty(l => l.CreditsDeducted, 0)
                .SetProperty(l => l.Query, "AI request refunded"), refundCt);
        if (marked == 0) return;

        var now = DateTime.UtcNow;
        var restored = await db.Users.Where(u => u.Id == uid)
            .ExecuteUpdateAsync(set => set
                .SetProperty(u => u.RemainingCredits, u => u.RemainingCredits + cost)
                .SetProperty(u => u.UsedCredits, u => u.UsedCredits >= cost ? u.UsedCredits - cost : 0)
                .SetProperty(u => u.UpdatedAtUtc, now), refundCt);
        if (restored != 1)
            throw new InvalidOperationException("Credit refund user not found.");

        await tx.CommitAsync(refundCt);
    }

    private static string Clamp(string? v, int max, string fallback)
    {
        var clean = (v ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(clean)) return fallback;
        return clean.Length <= max ? clean : clean[..max];
    }
}
