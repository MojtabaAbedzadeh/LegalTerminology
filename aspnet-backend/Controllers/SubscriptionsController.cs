using System.Security.Claims;
using LegalTerminology.Api.Data;
using LegalTerminology.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LegalTerminology.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class SubscriptionsController : ControllerBase
{
    private readonly AppDbContext _db;

    public SubscriptionsController(AppDbContext db)
    {
        _db = db;
    }

    [HttpGet("plans")]
    public async Task<IActionResult> GetPlans(CancellationToken ct)
    {
        var plans = await _db.SubscriptionPlans
            .AsNoTracking()
            .Where(p => p.IsActive)
            .OrderBy(p => p.PriceToman)
            .ToListAsync(ct);
        return Ok(plans);
    }

    public record CreateUpgradeRequestDto(
        string PackageCode,
        string PackageTitle,
        string TargetPlan,
        int CreditsRequested,
        decimal AmountToman,
        string? PaymentRef);

    [Authorize]
    [HttpPost("requests")]
    public async Task<IActionResult> CreateUpgradeRequest([FromBody] CreateUpgradeRequestDto req, CancellationToken ct)
    {
        var uid = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == uid, ct);
        if (user is null) return Unauthorized();

        var hasPending = await _db.SubscriptionRequests.AnyAsync(r => r.UserId == uid && r.Status == "pending", ct);
        if (hasPending)
            return BadRequest(new { error = "در حال حاضر یک سفارش در انتظار تایید دارید." });

        var targetPlan = req.TargetPlan is "pro" or "credit_pack" or "team" ? req.TargetPlan : "pro";
        var entity = new SubscriptionRequest
        {
            UserId = user.Id,
            UserDisplayName = user.FullName,
            TargetPlan = targetPlan,
            CreditsRequested = Math.Clamp(req.CreditsRequested, 1, 10000),
            PackageCode = Clamp(req.PackageCode, 40, "pro-monthly"),
            PackageTitle = Clamp(req.PackageTitle, 120, "اشتراک حرفه‌ای"),
            AmountToman = Math.Max(0, Math.Min(1_000_000_000, Math.Floor(req.AmountToman))),
            PaymentRef = Clamp(req.PaymentRef, 100, ""),
            Status = "pending",
            CreatedAtUtc = DateTime.UtcNow,
            UpdatedAtUtc = DateTime.UtcNow
        };

        _db.SubscriptionRequests.Add(entity);
        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            requestId = entity.Id.ToString(),
            userId = entity.UserId.ToString(),
            userDisplayName = entity.UserDisplayName,
            targetPlan = entity.TargetPlan,
            creditsRequested = entity.CreditsRequested,
            packageCode = entity.PackageCode,
            packageTitle = entity.PackageTitle,
            amountToman = (long)entity.AmountToman,
            paymentRef = entity.PaymentRef,
            status = entity.Status,
            createdAt = entity.CreatedAtUtc,
            updatedAt = entity.UpdatedAtUtc
        });
    }

    [Authorize]
    [HttpGet("requests/me")]
    public async Task<IActionResult> GetMyUpgradeRequests(CancellationToken ct)
    {
        var uid = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var list = await _db.SubscriptionRequests.AsNoTracking()
            .Where(r => r.UserId == uid)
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

    public record SubscribeRequest(string PlanCode, string? GatewayRefId);

    [Authorize]
    [HttpPost("activate")]
    public async Task<IActionResult> ActivateSubscription([FromBody] SubscribeRequest req, CancellationToken ct)
    {
        var uid = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == uid, ct);
        if (user is null) return Unauthorized();

        var plan = await _db.SubscriptionPlans
            .FirstOrDefaultAsync(p => p.Code == req.PlanCode && p.IsActive, ct);
        if (plan is null)
            return NotFound(new { error = "پلن انتخاب‌شده یافت نشد." });

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        user.Tier = plan.Tier;
        user.RemainingCredits += plan.IncludedCredits;
        user.SubscriptionStatus = SubscriptionStatus.Active;
        user.SubscriptionExpiresAtUtc = DateTime.UtcNow.AddDays(plan.DurationDays);
        user.UpdatedAtUtc = DateTime.UtcNow;

        _db.SubscriptionOrders.Add(new SubscriptionOrder
        {
            UserId = user.Id,
            PlanId = plan.Id,
            AmountToman = plan.PriceToman,
            CreditsGranted = plan.IncludedCredits,
            Status = "Paid",
            GatewayRefId = req.GatewayRefId
        });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return Ok(new
        {
            message = "اشتراک با موفقیت فعال شد.",
            tier = user.Tier.ToString(),
            remainingCredits = user.RemainingCredits,
            expiresAtUtc = user.SubscriptionExpiresAtUtc
        });
    }

    private static string Clamp(string? v, int max, string fallback)
    {
        var clean = (v ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(clean)) return fallback;
        return clean.Length <= max ? clean : clean[..max];
    }
}
