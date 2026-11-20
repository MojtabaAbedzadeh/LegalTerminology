using System.Security.Claims;
using System.Text.Json;
using LegalTerminology.Api.Data;
using LegalTerminology.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LegalTerminology.Api.Controllers;

[ApiController]
[Route("api/user")]
[Authorize]
public class UserLibraryController : ControllerBase
{
    private readonly AppDbContext _db;

    public UserLibraryController(AppDbContext db)
    {
        _db = db;
    }

    private Guid GetUserId() => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    public record ConsumeCreditRequest(string Feature = "analyze", string QuerySummary = "درخواست هوشمند", int Cost = 1);

    [HttpPost("consume-credit")]
    public async Task<IActionResult> ConsumeCredit([FromBody] ConsumeCreditRequest req, CancellationToken ct)
    {
        var uid = GetUserId();
        var cost = req.Cost == 2 ? 2 : 1;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == uid, ct);
        if (user is null) return Unauthorized(new { ok = false, error = "کاربر یافت نشد." });

        if (user.SubscriptionStatus != SubscriptionStatus.Active || user.RemainingCredits < cost)
        {
            return StatusCode(StatusCodes.Status402PaymentRequired, new
            {
                ok = false,
                error = cost == 2 && user.RemainingCredits == 1
                    ? "برای تنظیم دادخواست کامل حداقل ۲ اعتبار نیاز است (اعتبار شما: ۱). لطفاً اشتراک یا بسته اعتباری تهیه کنید."
                    : "اعتبار هوش مصنوعی شما به پایان رسیده است. از بخش حساب کاربری بسته اعتباری یا اشتراک پرو تهیه کنید.",
                creditsRemaining = user.RemainingCredits
            });
        }

        user.RemainingCredits -= cost;
        user.UsedCredits += cost;
        user.UpdatedAtUtc = DateTime.UtcNow;

        var cleanFeature = string.IsNullOrWhiteSpace(req.Feature) ? "analyze" : req.Feature.Trim();
        if (cleanFeature.Length > 40) cleanFeature = cleanFeature[..40];

        var cleanSummary = string.IsNullOrWhiteSpace(req.QuerySummary) ? "درخواست هوشمند" : req.QuerySummary.Trim();
        if (cleanSummary.Length > 250) cleanSummary = cleanSummary[..250];

        _db.AiUsageLogs.Add(new AiUsageLog
        {
            UserId = user.Id,
            UserDisplayName = user.FullName,
            Mode = cleanFeature,
            Query = cleanSummary,
            CreditsDeducted = cost,
            CreatedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return Ok(new
        {
            ok = true,
            creditsRemaining = user.RemainingCredits,
            creditsUsed = user.UsedCredits
        });
    }

    [HttpGet("library")]
    public async Task<IActionResult> GetFullLibrary(CancellationToken ct)
    {
        var uid = GetUserId();

        var savedTerms = await _db.SavedTerms.AsNoTracking()
            .Where(t => t.UserId == uid)
            .OrderByDescending(t => t.UpdatedAtUtc)
            .ToListAsync(ct);

        var savedAnalyses = await _db.SavedAnalyses.AsNoTracking()
            .Where(a => a.UserId == uid)
            .OrderByDescending(a => a.CreatedAtUtc)
            .ToListAsync(ct);

        var savedPetitions = await _db.SavedPetitions.AsNoTracking()
            .Where(p => p.UserId == uid)
            .OrderByDescending(p => p.CreatedAtUtc)
            .ToListAsync(ct);

        var myRequests = await _db.SubscriptionRequests.AsNoTracking()
            .Where(r => r.UserId == uid)
            .OrderByDescending(r => r.CreatedAtUtc)
            .ToListAsync(ct);

        return Ok(new
        {
            savedTerms = savedTerms.Select(ToSavedTermDto),
            savedAnalyses = savedAnalyses.Select(ToSavedAnalysisDto),
            savedPetitions = savedPetitions.Select(ToSavedPetitionDto),
            myUpgradeRequests = myRequests.Select(ToSubRequestDto)
        });
    }

    public record SaveTermRequest(
        string TermId,
        string TitleFa,
        string? TitleEn,
        string Branch,
        string DefinitionFa,
        string? LegalBasis,
        string? Note,
        string? Mastery,
        string? Source);

    [HttpPost("saved-terms")]
    public async Task<IActionResult> SaveTerm([FromBody] SaveTermRequest req, CancellationToken ct)
    {
        var uid = GetUserId();
        var termKey = Clamp(req.TermId, 100, Guid.NewGuid().ToString("N"));
        var existing = await _db.SavedTerms.FirstOrDefaultAsync(t => t.UserId == uid && t.TermKey == termKey, ct);

        if (existing is not null)
        {
            existing.PersonalNote = Clamp(req.Note, 2000, "");
            existing.IsMastered = string.Equals(req.Mastery, "mastered", StringComparison.OrdinalIgnoreCase);
            existing.UpdatedAtUtc = DateTime.UtcNow;
        }
        else
        {
            existing = new SavedLegalTerm
            {
                UserId = uid,
                TermKey = termKey,
                TitleFa = Clamp(req.TitleFa, 150, "اصطلاح حقوقی"),
                TitleEn = Clamp(req.TitleEn, 150, ""),
                Branch = Clamp(req.Branch, 40, "civil"),
                DefinitionFa = Clamp(req.DefinitionFa, 2000, "تعریف ثبت‌شده"),
                LegalBasis = Clamp(req.LegalBasis, 300, ""),
                PersonalNote = Clamp(req.Note, 2000, ""),
                IsMastered = string.Equals(req.Mastery, "mastered", StringComparison.OrdinalIgnoreCase),
                Source = string.Equals(req.Source, "ai", StringComparison.OrdinalIgnoreCase) ? "ai" : "glossary",
                CreatedAtUtc = DateTime.UtcNow,
                UpdatedAtUtc = DateTime.UtcNow
            };
            _db.SavedTerms.Add(existing);
        }

        await _db.SaveChangesAsync(ct);
        return Ok(ToSavedTermDto(existing));
    }

    public record UpdateTermNoteRequest(string? Note, string? Mastery);

    [HttpPut("saved-terms/{termId}")]
    public async Task<IActionResult> UpdateTermNote(string termId, [FromBody] UpdateTermNoteRequest req, CancellationToken ct)
    {
        var uid = GetUserId();
        var existing = await _db.SavedTerms.FirstOrDefaultAsync(t => t.UserId == uid && t.TermKey == termId, ct);
        if (existing is null) return NotFound();

        existing.PersonalNote = Clamp(req.Note, 2000, "");
        existing.IsMastered = string.Equals(req.Mastery, "mastered", StringComparison.OrdinalIgnoreCase);
        existing.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync(ct);
        return Ok(ToSavedTermDto(existing));
    }

    [HttpDelete("saved-terms/{termId}")]
    public async Task<IActionResult> DeleteTerm(string termId, CancellationToken ct)
    {
        var uid = GetUserId();
        var existing = await _db.SavedTerms.FirstOrDefaultAsync(t => t.UserId == uid && t.TermKey == termId, ct);
        if (existing is null) return NoContent();

        _db.SavedTerms.Remove(existing);
        await _db.SaveChangesAsync(ct);
        return NoContent();
    }

    public record SaveAnalysisRequest(
        string AnalysisId,
        string Mode,
        string Query,
        string? TitleEn,
        string? BranchLabel,
        string Summary,
        string[]? Examples,
        string[]? ComparisonPoints,
        string? LegalBasis);

    [HttpPost("saved-analyses")]
    public async Task<IActionResult> SaveAnalysis([FromBody] SaveAnalysisRequest req, CancellationToken ct)
    {
        var uid = GetUserId();
        var key = Clamp(req.AnalysisId, 100, $"ai-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}");
        var existing = await _db.SavedAnalyses.FirstOrDefaultAsync(a => a.UserId == uid && a.AnalysisKey == key, ct);

        var examplesJson = JsonSerializer.Serialize((req.Examples ?? []).Take(5).ToArray());
        var comparisonJson = JsonSerializer.Serialize((req.ComparisonPoints ?? []).Take(6).ToArray());

        if (existing is not null)
        {
            existing.Summary = Clamp(req.Summary, 3000, "خلاصه تحلیل");
            existing.ExamplesJson = examplesJson;
            existing.ComparisonPointsJson = comparisonJson;
            existing.LegalBasis = Clamp(req.LegalBasis, 300, "");
        }
        else
        {
            existing = new SavedAiAnalysis
            {
                UserId = uid,
                AnalysisKey = key,
                Mode = string.Equals(req.Mode, "compare", StringComparison.OrdinalIgnoreCase) ? "compare" : "term",
                Query = Clamp(req.Query, 250, "تحلیل حقوقی"),
                TitleEn = Clamp(req.TitleEn, 150, ""),
                BranchLabel = Clamp(req.BranchLabel, 80, "حقوق عمومی و خصوصی"),
                Summary = Clamp(req.Summary, 3000, "خلاصه تحلیل"),
                ExamplesJson = examplesJson,
                ComparisonPointsJson = comparisonJson,
                LegalBasis = Clamp(req.LegalBasis, 300, ""),
                CreatedAtUtc = DateTime.UtcNow
            };
            _db.SavedAnalyses.Add(existing);
        }

        await _db.SaveChangesAsync(ct);
        return Ok(ToSavedAnalysisDto(existing));
    }

    [HttpDelete("saved-analyses/{analysisId}")]
    public async Task<IActionResult> DeleteAnalysis(string analysisId, CancellationToken ct)
    {
        var uid = GetUserId();
        var existing = await _db.SavedAnalyses.FirstOrDefaultAsync(a => a.UserId == uid && a.AnalysisKey == analysisId, ct);
        if (existing is null) return NoContent();

        _db.SavedAnalyses.Remove(existing);
        await _db.SaveChangesAsync(ct);
        return NoContent();
    }

    public record SavePetitionRequest(
        string Kind,
        string DocumentType,
        string? CourtOrContext,
        string SubjectTitle,
        string[]? EvidenceList,
        string BodyText,
        string? SecondaryText,
        string[]? ProceduralWarnings);

    [HttpPost("petitions")]
    public async Task<IActionResult> SavePetition([FromBody] SavePetitionRequest req, CancellationToken ct)
    {
        var uid = GetUserId();
        var entity = new SavedPetition
        {
            UserId = uid,
            Kind = string.Equals(req.Kind, "clause", StringComparison.OrdinalIgnoreCase) ? "clause" : "petition",
            DocumentType = Clamp(req.DocumentType, 80, "دادخواست"),
            CourtOrContext = Clamp(req.CourtOrContext, 150, "دادگاه عمومی"),
            SubjectTitle = Clamp(req.SubjectTitle, 250, "خواسته"),
            EvidenceListJson = JsonSerializer.Serialize((req.EvidenceList ?? []).Take(12).ToArray()),
            BodyText = Clamp(req.BodyText, 12000, "متن دادخواست"),
            SecondaryText = Clamp(req.SecondaryText, 8000, ""),
            ProceduralWarningsJson = JsonSerializer.Serialize((req.ProceduralWarnings ?? []).Take(10).ToArray()),
            CreatedAtUtc = DateTime.UtcNow
        };

        _db.SavedPetitions.Add(entity);
        await _db.SaveChangesAsync(ct);
        return Ok(ToSavedPetitionDto(entity));
    }

    [HttpDelete("petitions/{petitionId:guid}")]
    public async Task<IActionResult> DeletePetition(Guid petitionId, CancellationToken ct)
    {
        var uid = GetUserId();
        var existing = await _db.SavedPetitions.FirstOrDefaultAsync(p => p.UserId == uid && p.Id == petitionId, ct);
        if (existing is null) return NoContent();

        _db.SavedPetitions.Remove(existing);
        await _db.SaveChangesAsync(ct);
        return NoContent();
    }

    private static object ToSavedTermDto(SavedLegalTerm t) => new
    {
        termId = t.TermKey,
        userId = t.UserId.ToString(),
        titleFa = t.TitleFa,
        titleEn = t.TitleEn,
        branch = t.Branch,
        definitionFa = t.DefinitionFa,
        legalBasis = t.LegalBasis,
        note = t.PersonalNote,
        mastery = t.IsMastered ? "mastered" : "learning",
        source = t.Source,
        createdAt = t.CreatedAtUtc,
        updatedAt = t.UpdatedAtUtc
    };

    private static object ToSavedAnalysisDto(SavedAiAnalysis a) => new
    {
        analysisId = a.AnalysisKey,
        userId = a.UserId.ToString(),
        mode = a.Mode,
        query = a.Query,
        titleEn = a.TitleEn,
        branchLabel = a.BranchLabel,
        summary = a.Summary,
        examples = SafeDeserializeArray(a.ExamplesJson),
        comparisonPoints = SafeDeserializeArray(a.ComparisonPointsJson),
        legalBasis = a.LegalBasis,
        createdAt = a.CreatedAtUtc
    };

    private static object ToSavedPetitionDto(SavedPetition p) => new
    {
        petitionId = p.Id.ToString(),
        userId = p.UserId.ToString(),
        kind = p.Kind,
        documentType = p.DocumentType,
        courtOrContext = p.CourtOrContext,
        subjectTitle = p.SubjectTitle,
        evidenceList = SafeDeserializeArray(p.EvidenceListJson),
        bodyText = p.BodyText,
        secondaryText = p.SecondaryText,
        proceduralWarnings = SafeDeserializeArray(p.ProceduralWarningsJson),
        createdAt = p.CreatedAtUtc
    };

    private static object ToSubRequestDto(SubscriptionRequest r) => new
    {
        requestId = r.Id.ToString(),
        userId = r.UserId.ToString(),
        userDisplayName = r.UserDisplayName,
        targetPlan = r.TargetPlan,
        creditsRequested = r.CreditsRequested,
        packageCode = r.PackageCode,
        packageTitle = r.PackageTitle,
        amountToman = (long)r.AmountToman,
        paymentRef = r.PaymentRef,
        status = r.Status,
        createdAt = r.CreatedAtUtc,
        updatedAt = r.UpdatedAtUtc
    };

    private static string[] SafeDeserializeArray(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<string[]>(json) ?? [];
        }
        catch
        {
            return [];
        }
    }

    private static string Clamp(string? v, int max, string fallback)
    {
        var clean = (v ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(clean)) return fallback;
        return clean.Length <= max ? clean : clean[..max];
    }
}
