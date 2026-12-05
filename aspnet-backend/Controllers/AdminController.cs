using LegalTerminology.Api.Data;
using LegalTerminology.Api.Models;
using LegalTerminology.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LegalTerminology.Api.Controllers;

[ApiController]
[Route("api/admin")]
[Authorize(Roles = "Admin")]
public class AdminController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly AiProviderEngine _aiEngine;

    public AdminController(AppDbContext db, AiProviderEngine aiEngine)
    {
        _db = db;
        _aiEngine = aiEngine;
    }

    // --- Overview & Users ---

    [HttpGet("overview")]
    public async Task<IActionResult> GetOverview(CancellationToken ct)
    {
        var totalUsers = await _db.Users.CountAsync(ct);
        var proUsers = await _db.Users.CountAsync(u => u.Tier == AccountTier.Pro, ct);
        var totalRemainingCredits = await _db.Users.SumAsync(u => (long)u.RemainingCredits, ct);
        var totalUsedCredits = await _db.Users.SumAsync(u => (long)u.UsedCredits, ct);
        var approvedRevenueToman = await _db.SubscriptionRequests
            .Where(r => r.Status == "approved")
            .SumAsync(r => (long)r.AmountToman, ct);

        return Ok(new
        {
            totalUsers,
            freeUsers = totalUsers - proUsers,
            proUsers,
            totalRemainingCredits,
            totalUsedCredits,
            approvedRevenueToman
        });
    }

    [HttpGet("users")]
    public async Task<IActionResult> GetUsers(
        [FromQuery] string? tier = null,
        [FromQuery] string? search = null,
        CancellationToken ct = default)
    {
        var query = _db.Users.AsNoTracking().AsQueryable();

        if (Enum.TryParse<AccountTier>(tier, ignoreCase: true, out var parsedTier))
            query = query.Where(u => u.Tier == parsedTier);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(u => u.FullName.Contains(term) || u.Email.Contains(term));
        }

        var users = await query
            .OrderByDescending(u => u.UpdatedAtUtc)
            .Select(u => new
            {
                uid = u.Id.ToString(),
                id = u.Id,
                displayName = u.FullName,
                email = u.Email,
                preferredBranch = u.PreferredBranch,
                plan = u.Tier == AccountTier.Pro ? "pro" : "free",
                creditsRemaining = u.RemainingCredits,
                creditsUsed = u.UsedCredits,
                subscriptionStatus = u.SubscriptionStatus == SubscriptionStatus.Expired ? "expired" : "active",
                subscriptionExpiresAtUtc = u.SubscriptionExpiresAtUtc,
                createdAt = u.CreatedAtUtc,
                updatedAt = u.UpdatedAtUtc
            })
            .ToListAsync(ct);

        return Ok(users);
    }

    public record UpdateUserSubscriptionRequest(
        string Plan,
        int CreditsRemaining,
        string SubscriptionStatus);

    [HttpPut("users/{userId:guid}/subscription")]
    public async Task<IActionResult> UpdateUserSubscription(
        Guid userId,
        [FromBody] UpdateUserSubscriptionRequest req,
        CancellationToken ct)
    {
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null) return NotFound(new { error = "کاربر مورد نظر یافت نشد." });

        user.Tier = string.Equals(req.Plan, "pro", StringComparison.OrdinalIgnoreCase)
            ? AccountTier.Pro
            : AccountTier.Free;
        user.RemainingCredits = Math.Clamp(req.CreditsRemaining, 0, 100000);
        user.SubscriptionStatus = string.Equals(req.SubscriptionStatus, "expired", StringComparison.OrdinalIgnoreCase)
            ? SubscriptionStatus.Expired
            : SubscriptionStatus.Active;
        user.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            uid = user.Id.ToString(),
            plan = user.Tier == AccountTier.Pro ? "pro" : "free",
            creditsRemaining = user.RemainingCredits,
            subscriptionStatus = user.SubscriptionStatus == SubscriptionStatus.Expired ? "expired" : "active"
        });
    }

    // --- Subscription Upgrade Requests ---

    [HttpGet("subscription-requests")]
    public async Task<IActionResult> GetSubscriptionRequests(CancellationToken ct)
    {
        var list = await _db.SubscriptionRequests.AsNoTracking()
            .OrderByDescending(r => r.CreatedAtUtc)
            .Select(r => new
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
            })
            .ToListAsync(ct);

        return Ok(list);
    }

    public record ResolveRequestDto(string Decision); // "approved" | "rejected"

    [HttpPost("subscription-requests/{requestId:guid}/resolve")]
    public async Task<IActionResult> ResolveSubscriptionRequest(
        Guid requestId,
        [FromBody] ResolveRequestDto req,
        CancellationToken ct)
    {
        var decision = (req.Decision ?? string.Empty).Trim().ToLowerInvariant();
        if (decision is not ("approved" or "rejected"))
            return BadRequest(new { error = "وضعیت تصمیم باید approved یا rejected باشد." });

        await using var tx = await _db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);

        var subReq = await _db.SubscriptionRequests.FirstOrDefaultAsync(r => r.Id == requestId, ct);
        if (subReq is null) return NotFound(new { error = "سفارش مورد نظر یافت نشد." });
        if (subReq.Status != "pending")
            return BadRequest(new { error = "این سفارش قبلاً تعیین تکلیف شده است." });

        if (decision == "approved")
        {
            var plan = await _db.SubscriptionPlans.AsNoTracking().FirstOrDefaultAsync(p => p.Code == subReq.PackageCode && p.IsActive && p.PriceToman > 0, ct);
            if (plan is null || subReq.AmountToman != plan.PriceToman || subReq.CreditsRequested != plan.IncludedCredits || string.IsNullOrWhiteSpace(subReq.PaymentRef))
                return BadRequest(new { error = "اطلاعات سفارش یا مرجع پرداخت معتبر نیست." });
            if (await _db.SubscriptionRequests.AnyAsync(r => r.Id != subReq.Id && r.Status == "approved" && r.PaymentRef == subReq.PaymentRef, ct))
                return Conflict(new { error = "این مرجع پرداخت قبلاً تایید شده است." });

            var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == subReq.UserId, ct);
            if (user is null) return NotFound(new { error = "کاربر یافت نشد." });
            if (plan.Tier == AccountTier.Pro)
            {
                user.Tier = AccountTier.Pro;
                var now = DateTime.UtcNow;
                var expiry = user.SubscriptionExpiresAtUtc;
                user.SubscriptionExpiresAtUtc = (expiry.HasValue && expiry.Value > now ? expiry.Value : now).AddDays(plan.DurationDays);
            }
            user.RemainingCredits = Math.Min(100000, user.RemainingCredits + plan.IncludedCredits);
            user.SubscriptionStatus = SubscriptionStatus.Active;
            user.UpdatedAtUtc = DateTime.UtcNow;
        }

        subReq.Status = decision;
        subReq.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return Ok(new { ok = true, requestId = subReq.Id.ToString(), status = subReq.Status });
    }

    // --- Usage Logs ---

    [HttpGet("usage-logs")]
    public async Task<IActionResult> GetRecentUsageLogs([FromQuery] int take = 60, CancellationToken ct = default)
    {
        var logs = await _db.AiUsageLogs
            .AsNoTracking()
            .Include(l => l.User)
            .OrderByDescending(l => l.CreatedAtUtc)
            .Take(Math.Clamp(take, 1, 200))
            .Select(l => new
            {
                logId = l.Id.ToString(),
                userId = l.UserId.ToString(),
                userDisplayName = string.IsNullOrWhiteSpace(l.UserDisplayName) ? l.User.FullName : l.UserDisplayName,
                feature = l.Mode,
                querySummary = l.Query,
                creditsDeducted = l.CreditsDeducted,
                createdAt = l.CreatedAtUtc
            })
            .ToListAsync(ct);

        return Ok(logs);
    }

    // --- AI Providers (Iranian & Foreign Keys Vault) + Per-Feature Routing ---

    [HttpGet("ai-providers")]
    public async Task<IActionResult> GetAiProviders(CancellationToken ct) =>
        Ok(await _aiEngine.GetPublicConfigAsync(ct));

    public record UpdateProviderDto(string? ApiKey, string? BaseUrl, string? Model);

    [HttpPut("ai-providers/{providerId}")]
    public async Task<IActionResult> UpdateAiProvider(
        string providerId,
        [FromBody] UpdateProviderDto req,
        CancellationToken ct)
    {
        var result = await _aiEngine.UpdateProviderAsync(providerId, req.ApiKey, req.BaseUrl, req.Model, ct);
        if (!result.Ok) return BadRequest(new { error = result.Error });
        return Ok(result.Config);
    }

    [HttpDelete("ai-providers/{providerId}/key")]
    public async Task<IActionResult> ClearAiProviderKey(string providerId, CancellationToken ct)
    {
        var result = await _aiEngine.ClearProviderKeyAsync(providerId, ct);
        if (!result.Ok) return BadRequest(new { error = result.Error });
        return Ok(result.Config);
    }

    [HttpPost("ai-providers/{providerId}/activate")]
    public async Task<IActionResult> ActivateAiProvider(string providerId, CancellationToken ct)
    {
        var result = await _aiEngine.SetActiveProviderAsync(providerId, ct);
        if (!result.Ok) return BadRequest(new { error = result.Error });
        return Ok(result.Config);
    }

    [HttpPost("ai-providers/{providerId}/test")]
    public async Task<IActionResult> TestAiProvider(string providerId, CancellationToken ct)
    {
        var outcome = await _aiEngine.TestProviderConnectionAsync(providerId, ct);
        return Ok(outcome);
    }

    public record UpdateGlobalAiSettingsDto(bool? FallbackToGemini);

    [HttpPut("ai-settings")]
    public async Task<IActionResult> UpdateAiSettings([FromBody] UpdateGlobalAiSettingsDto req, CancellationToken ct) =>
        Ok(await _aiEngine.UpdateGlobalSettingsAsync(req.FallbackToGemini, ct));

    public record UpdateFeatureRoutesDto(Dictionary<string, FeatureRouteDto>? FeatureRoutes);

    [HttpPut("ai-feature-routes")]
    public async Task<IActionResult> UpdateFeatureRoutes([FromBody] UpdateFeatureRoutesDto req, CancellationToken ct)
    {
        var result = await _aiEngine.UpdateFeatureRoutesAsync(req.FeatureRoutes ?? new(), ct);
        if (!result.Ok) return BadRequest(new { error = result.Error });
        return Ok(result.Config);
    }
}
