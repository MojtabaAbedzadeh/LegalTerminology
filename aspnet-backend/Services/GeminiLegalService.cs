using System.Text;
using System.Text.Json;

namespace LegalTerminology.Api.Services;

public class GeminiLegalService
{
    private readonly HttpClient _http;
    private readonly IConfiguration _config;

    public GeminiLegalService(HttpClient http, IConfiguration config)
    {
        _http = http;
        _config = config;
    }

    public async Task<string> AnalyzeTermAsync(
        string term,
        string? secondTerm,
        string branchLabel,
        string mode,
        CancellationToken ct = default)
    {
        var prompt = mode == "compare" && !string.IsNullOrWhiteSpace(secondTerm)
            ? $"دو اصطلاح حقوقی «{term}» و «{secondTerm}» را در گرایش {branchLabel} مقایسه کن. خروجی JSON شامل titleFa, titleEn, branch, branchLabel, summary, legalBasis, examples (آرایه ۲ مثالی), comparisonPoints (آرایه ۳ تا ۴ نکته) باشد."
            : $"اصطلاح حقوقی «{term}» را در گرایش {branchLabel} تحلیل کن. خروجی JSON شامل titleFa, titleEn, branch, branchLabel, summary, legalBasis, examples (آرایه ۲ مثالی), comparisonPoints (آرایه ۳ نکته) باشد.";

        return await GenerateJsonAsync(
            "تو یک استاد حقوق ایران مسلط به اصطلاحات تطبیقی انگلیسی و لاتین هستی. پاسخ دقیق و فارسی ارائه بده.",
            prompt,
            ct);
    }

    public async Task<string> DraftPetitionAsync(
        string documentType,
        string courtType,
        string partyRole,
        string subjectTitle,
        string facts,
        string? claimAmount,
        string? evidenceNotes,
        CancellationToken ct = default)
    {
        var prompt =
            $"یک پیش‌نویس استاندارد و رسمی «{documentType}» برای تقدیم به «{courtType}» از طرف «{partyRole}» تنظیم کن.\n" +
            $"موضوع / خواسته: {subjectTitle}\n" +
            $"بهای خواسته / ارزش ریالی: {claimAmount ?? "تعیین بر اساس نصاب قانونی"}\n" +
            $"شرح ماوقع: {facts}\n" +
            $"دلایل و منضمات: {evidenceNotes ?? "مطابق اصول کلی آیین دادرسی"}\n" +
            "خروجی JSON شامل kind ('petition'), documentType, courtTitle, plaintiffRole, defendantRole, subjectTitle, claimValuation, evidenceList (آرایه), legalCitations (آرایه), bodyText, proceduralWarnings (آرایه) باشد.";

        return await GenerateJsonAsync(
            "تو یک وکیل پایه یک دادگستری و استاد آیین دادرسی مدنی و کیفری ایران هستی. اوراق قضایی را مطابق مواد قانونی ایران تنظیم کن.",
            prompt,
            ct);
    }

    public async Task<string> GenerateContractClauseAsync(
        string contractContext,
        string clauseTopic,
        string? partyPreference,
        CancellationToken ct = default)
    {
        var prompt =
            $"برای قرارداد با موضوع «{contractContext}» یک بند حقوقی دوزبانه (فارسی و انگلیسی) درباره «{clauseTopic}» با رویکرد «{partyPreference ?? "متوازن"}» بنویس.\n" +
            "خروجی JSON شامل kind ('clause'), contractContext, clauseTitleFa, clauseTitleEn, clauseTextFa, clauseTextEn, riskNotes (آرایه ۳ نکته) باشد.";

        return await GenerateJsonAsync(
            "تو یک وکیل متخصص قراردادهای تجاری داخلی و بین‌المللی هستی. متن دقیق فارسی و معادل استاندارد انگلیسی ارائه کن.",
            prompt,
            ct);
    }

    private async Task<string> GenerateJsonAsync(
        string systemInstruction,
        string prompt,
        CancellationToken ct)
    {
        var apiKey = _config["Gemini:ApiKey"];
        if (string.IsNullOrWhiteSpace(apiKey) || apiKey == "SET_VIA_ENVIRONMENT_OR_USER_SECRETS")
        {
            throw new InvalidOperationException("Gemini API key is not configured on the server.");
        }

        var model = _config["Gemini:Model"] ?? "gemini-4-hydrogen";
        var url = $"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={apiKey}";

        var payload = new
        {
            systemInstruction = new
            {
                parts = new[]
                {
                    new { text = systemInstruction }
                }
            },
            contents = new[]
            {
                new { parts = new[] { new { text = prompt } } }
            },
            generationConfig = new
            {
                responseMimeType = "application/json"
            }
        };

        using var content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");
        using var response = await _http.PostAsync(url, content, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            throw new HttpRequestException($"Gemini upstream error ({(int)response.StatusCode}): {body}");
        }

        using var doc = JsonDocument.Parse(body);
        var text = doc.RootElement
            .GetProperty("candidates")[0]
            .GetProperty("content")
            .GetProperty("parts")[0]
            .GetProperty("text")
            .GetString();

        return text ?? "{}";
    }
}
