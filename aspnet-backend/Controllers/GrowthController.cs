using System.Security.Claims;
using System.Text.RegularExpressions;
using LegalTerminology.Api.Data;
using LegalTerminology.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LegalTerminology.Api.Controllers;

[ApiController]
public class GrowthController : ControllerBase
{
    private readonly AppDbContext _db;

    public GrowthController(AppDbContext db)
    {
        _db = db;
    }

    private static string NormalizeCode(string? raw)
    {
        var clean = Regex.Replace((raw ?? string.Empty).Trim().ToUpperInvariant(), @"[^A-Z0-9_-]", "");
        return clean.Length <= 24 ? clean : clean[..24];
    }

    // --- Public / User Coupons ---

    public record CouponCheckRequest(string Code, decimal AmountToman);

    [HttpPost("api/coupons/validate")]
    public async Task<IActionResult> ValidateCoupon([FromBody] CouponCheckRequest req, CancellationToken ct)
    {
        var result = await CheckCouponInternalAsync(req.Code, req.AmountToman, ct);
        if (!result.Ok) return BadRequest(new { error = result.Error });
        return Ok(result.Payload);
    }

    [Authorize]
    [HttpPost("api/coupons/redeem")]
    public async Task<IActionResult> RedeemCoupon([FromBody] CouponCheckRequest req, CancellationToken ct)
    {
        var uid = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == uid, ct);
        if (user is null) return Unauthorized();

        var check = await CheckCouponInternalAsync(req.Code, req.AmountToman, ct);
        if (!check.Ok || check.Coupon is null) return BadRequest(new { error = check.Error });

        check.Coupon.UsedCount += 1;
        check.Coupon.UpdatedAtUtc = DateTime.UtcNow;

        _db.CouponRedemptions.Add(new CouponRedemptionEntity
        {
            CouponCode = check.Coupon.Code,
            UserId = user.Id,
            UserDisplayName = user.FullName,
            OriginalAmountToman = check.OriginalAmount,
            DiscountAmountToman = check.DiscountAmount,
            FinalAmountToman = check.FinalAmount,
            BonusCredits = check.Coupon.BonusCredits,
            RedeemedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync(ct);
        return Ok(check.Payload);
    }

    // --- Admin Coupons ---

    [Authorize(Roles = "Admin")]
    [HttpGet("api/admin/coupons")]
    public async Task<IActionResult> ListAdminCoupons(CancellationToken ct) =>
        Ok(await BuildCouponsListResponseAsync(ct));

    public record UpsertCouponRequest(
        string Code,
        string TitleFa,
        int DiscountPercent,
        int BonusCredits = 0,
        int MaxUses = 0,
        decimal MinAmountToman = 0,
        string? ExpiresAt = null,
        bool? Active = true);

    [Authorize(Roles = "Admin")]
    [HttpPost("api/admin/coupons")]
    public async Task<IActionResult> UpsertCoupon([FromBody] UpsertCouponRequest req, CancellationToken ct)
    {
        var cleanCode = NormalizeCode(req.Code);
        if (cleanCode.Length is < 3 or > 24)
            return BadRequest(new { error = "کد تخفیف باید بین ۳ تا ۲۴ کاراکتر انگلیسی/عدد باشد." });

        var cleanTitle = (req.TitleFa ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(cleanTitle))
            return BadRequest(new { error = "عنوان فارسی کد تخفیف الزامی است." });
        if (cleanTitle.Length > 120) cleanTitle = cleanTitle[..120];

        if (req.DiscountPercent is < 0 or > 90)
            return BadRequest(new { error = "درصد تخفیف باید عددی بین ۰ تا ۹۰ باشد." });

        var bonusCredits = Math.Clamp(req.BonusCredits, 0, 500);
        if (req.DiscountPercent == 0 && bonusCredits == 0)
            return BadRequest(new { error = "حداقل یکی از درصد تخفیف یا اعتبار هدیه باید بیشتر از صفر باشد." });

        DateTime? expiresUtc = null;
        if (!string.IsNullOrWhiteSpace(req.ExpiresAt))
        {
            if (!DateTime.TryParse(req.ExpiresAt, out var parsed))
                return BadRequest(new { error = "فرمت تاریخ انقضا معتبر نیست." });
            expiresUtc = DateTime.SpecifyKind(parsed, DateTimeKind.Utc);
        }

        var existing = await _db.Coupons.FirstOrDefaultAsync(c => c.Code == cleanCode, ct);
        if (existing is null)
        {
            existing = new CouponEntity
            {
                Code = cleanCode,
                CreatedAtUtc = DateTime.UtcNow,
                Active = req.Active ?? true
            };
            _db.Coupons.Add(existing);
        }
        else if (req.Active.HasValue)
        {
            existing.Active = req.Active.Value;
        }

        existing.TitleFa = cleanTitle;
        existing.DiscountPercent = req.DiscountPercent;
        existing.BonusCredits = bonusCredits;
        existing.MaxUses = Math.Clamp(req.MaxUses, 0, 100000);
        existing.MinAmountToman = Math.Max(0, Math.Min(1_000_000_000, Math.Floor(req.MinAmountToman)));
        existing.ExpiresAtUtc = expiresUtc;
        existing.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync(ct);
        return Ok(await BuildCouponsListResponseAsync(ct));
    }

    [Authorize(Roles = "Admin")]
    [HttpPatch("api/admin/coupons/{code}/toggle")]
    public async Task<IActionResult> ToggleCoupon(string code, CancellationToken ct)
    {
        var cleanCode = NormalizeCode(code);
        var coupon = await _db.Coupons.FirstOrDefaultAsync(c => c.Code == cleanCode, ct);
        if (coupon is null) return NotFound(new { error = "کد تخفیف مورد نظر یافت نشد." });

        coupon.Active = !coupon.Active;
        coupon.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        return Ok(await BuildCouponsListResponseAsync(ct));
    }

    [Authorize(Roles = "Admin")]
    [HttpDelete("api/admin/coupons/{code}")]
    public async Task<IActionResult> DeleteCoupon(string code, CancellationToken ct)
    {
        var cleanCode = NormalizeCode(code);
        var coupon = await _db.Coupons.FirstOrDefaultAsync(c => c.Code == cleanCode, ct);
        if (coupon is null) return NotFound(new { error = "کد تخفیف مورد نظر یافت نشد." });

        _db.Coupons.Remove(coupon);
        await _db.SaveChangesAsync(ct);

        return Ok(await BuildCouponsListResponseAsync(ct));
    }

    // --- User Referrals ---

    [Authorize]
    [HttpGet("api/referrals/me")]
    public async Task<IActionResult> GetMyReferralSummary(CancellationToken ct)
    {
        var uid = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var summary = await BuildUserReferralSummaryAsync(uid, ct);
        if (summary is null) return NotFound();
        return Ok(summary);
    }

    public record ClaimReferralRequest(string Code);

    [Authorize]
    [HttpPost("api/referrals/claim")]
    public async Task<IActionResult> ClaimReferral([FromBody] ClaimReferralRequest req, CancellationToken ct)
    {
        var uid = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var cleanCode = NormalizeCode(req.Code);
        if (string.IsNullOrEmpty(cleanCode))
            return BadRequest(new { error = "لطفاً کد دعوت معتبر وارد کنید." });

        var already = await _db.Referrals.AsNoTracking().FirstOrDefaultAsync(r => r.InviteeUserId == uid, ct);
        if (already is not null)
            return BadRequest(new { error = $"شما قبلاً کد دعوت {already.ReferralCode} را ثبت کرده‌اید." });

        var referrer = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.ReferralCode == cleanCode, ct);
        if (referrer is null)
            return BadRequest(new { error = "کد دعوت واردشده در سامانه یافت نشد." });

        if (referrer.Id == uid)
            return BadRequest(new { error = "امکان ثبت کد دعوت خودتان وجود ندارد." });

        _db.Referrals.Add(new ReferralEntity
        {
            ReferralCode = referrer.ReferralCode,
            ReferrerUserId = referrer.Id,
            InviteeUserId = uid,
            RewardReferrerCredits = 15,
            RewardInviteeCredits = 10,
            Status = "pending_reward",
            CreatedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync(ct);
        return Ok(await BuildUserReferralSummaryAsync(uid, ct));
    }

    // --- Admin Referrals ---

    [Authorize(Roles = "Admin")]
    [HttpGet("api/admin/referrals")]
    public async Task<IActionResult> ListAdminReferrals(CancellationToken ct) =>
        Ok(await BuildAdminReferralsResponseAsync(ct));

    [Authorize(Roles = "Admin")]
    [HttpPost("api/admin/referrals/{referralId:guid}/mark-rewarded")]
    public async Task<IActionResult> MarkReferralRewarded(Guid referralId, CancellationToken ct)
    {
        var referral = await _db.Referrals.FirstOrDefaultAsync(r => r.Id == referralId, ct);
        if (referral is null) return NotFound(new { error = "رکورد دعوت مورد نظر یافت نشد." });

        if (referral.Status != "rewarded")
        {
            referral.Status = "rewarded";
            referral.RewardedAtUtc = DateTime.UtcNow;
            await _db.SaveChangesAsync(ct);
        }

        return Ok(await BuildAdminReferralsResponseAsync(ct));
    }

    // --- Private Helpers ---

    private async Task<(bool Ok, string? Error, CouponEntity? Coupon, decimal OriginalAmount, decimal DiscountAmount, decimal FinalAmount, object? Payload)>
        CheckCouponInternalAsync(string? rawCode, decimal amountToman, CancellationToken ct)
    {
        var cleanCode = NormalizeCode(rawCode);
        if (string.IsNullOrEmpty(cleanCode))
            return (false, "لطفاً کد تخفیف را وارد کنید.", null, 0, 0, 0, null);

        var safeAmount = Math.Max(0, Math.Floor(amountToman));
        var coupon = await _db.Coupons.FirstOrDefaultAsync(c => c.Code == cleanCode, ct);
        if (coupon is null)
            return (false, "کد تخفیف واردشده معتبر نیست.", null, 0, 0, 0, null);

        if (!coupon.Active)
            return (false, "این کد تخفیف در حال حاضر غیرفعال است.", null, 0, 0, 0, null);

        if (coupon.ExpiresAtUtc.HasValue && coupon.ExpiresAtUtc.Value < DateTime.UtcNow)
            return (false, "مهلت استفاده از این کد تخفیف به پایان رسیده است.", null, 0, 0, 0, null);

        if (coupon.MaxUses > 0 && coupon.UsedCount >= coupon.MaxUses)
            return (false, "ظرفیت استفاده از این کد تخفیف تکمیل شده است.", null, 0, 0, 0, null);

        if (coupon.MinAmountToman > 0 && safeAmount < coupon.MinAmountToman)
            return (false, $"این کد تخفیف برای سفارش‌های بالای {coupon.MinAmountToman:N0} تومان معتبر است.", null, 0, 0, 0, null);

        var discountAmount = Math.Round(safeAmount * coupon.DiscountPercent / 100m, 0);
        var finalAmount = Math.Max(0, safeAmount - discountAmount);

        var payload = new
        {
            ok = true,
            code = coupon.Code,
            titleFa = coupon.TitleFa,
            discountPercent = coupon.DiscountPercent,
            bonusCredits = coupon.BonusCredits,
            originalAmountToman = (long)safeAmount,
            discountAmountToman = (long)discountAmount,
            finalAmountToman = (long)finalAmount
        };

        return (true, null, coupon, safeAmount, discountAmount, finalAmount, payload);
    }

    private async Task<object> BuildCouponsListResponseAsync(CancellationToken ct)
    {
        var coupons = await _db.Coupons.AsNoTracking()
            .OrderByDescending(c => c.UpdatedAtUtc)
            .Select(c => new
            {
                code = c.Code,
                titleFa = c.TitleFa,
                discountPercent = c.DiscountPercent,
                bonusCredits = c.BonusCredits,
                maxUses = c.MaxUses,
                usedCount = c.UsedCount,
                minAmountToman = (long)c.MinAmountToman,
                expiresAt = c.ExpiresAtUtc,
                active = c.Active,
                createdAt = c.CreatedAtUtc,
                updatedAt = c.UpdatedAtUtc
            })
            .ToListAsync(ct);

        var recentRedemptions = await _db.CouponRedemptions.AsNoTracking()
            .OrderByDescending(r => r.RedeemedAtUtc)
            .Take(40)
            .Select(r => new
            {
                id = r.Id.ToString(),
                code = r.CouponCode,
                userUid = r.UserId.ToString(),
                userDisplayName = r.UserDisplayName,
                originalAmountToman = (long)r.OriginalAmountToman,
                discountAmountToman = (long)r.DiscountAmountToman,
                finalAmountToman = (long)r.FinalAmountToman,
                bonusCredits = r.BonusCredits,
                redeemedAt = r.RedeemedAtUtc
            })
            .ToListAsync(ct);

        return new { coupons, recentRedemptions };
    }

    private async Task<object?> BuildUserReferralSummaryAsync(Guid uid, CancellationToken ct)
    {
        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == uid, ct);
        if (user is null) return null;

        var myInvites = await _db.Referrals.AsNoTracking()
            .Include(r => r.InviteeUser)
            .Where(r => r.ReferrerUserId == uid)
            .OrderByDescending(r => r.CreatedAtUtc)
            .ToListAsync(ct);

        var claimed = await _db.Referrals.AsNoTracking()
            .Include(r => r.ReferrerUser)
            .FirstOrDefaultAsync(r => r.InviteeUserId == uid, ct);

        return new
        {
            referralCode = user.ReferralCode,
            referredCount = myInvites.Count,
            pendingRewardCount = myInvites.Count(r => r.Status == "pending_reward"),
            rewardedCount = myInvites.Count(r => r.Status == "rewarded"),
            totalCreditsEarned = myInvites.Where(r => r.Status == "rewarded").Sum(r => r.RewardReferrerCredits),
            rewardReferrerCredits = 15,
            rewardInviteeCredits = 10,
            claimedReferral = claimed is null
                ? null
                : new
                {
                    referralCode = claimed.ReferralCode,
                    referrerName = claimed.ReferrerUser.FullName,
                    status = claimed.Status,
                    createdAt = claimed.CreatedAtUtc
                },
            recentInvites = myInvites.Take(12).Select(r => new
            {
                id = r.Id.ToString(),
                inviteeName = r.InviteeUser.FullName,
                status = r.Status,
                createdAt = r.CreatedAtUtc
            })
        };
    }

    private async Task<object> BuildAdminReferralsResponseAsync(CancellationToken ct)
    {
        var referrals = await _db.Referrals.AsNoTracking()
            .Include(r => r.ReferrerUser)
            .Include(r => r.InviteeUser)
            .OrderByDescending(r => r.CreatedAtUtc)
            .Select(r => new
            {
                id = r.Id.ToString(),
                referralCode = r.ReferralCode,
                referrerUid = r.ReferrerUserId.ToString(),
                referrerName = r.ReferrerUser.FullName,
                referrerEmail = r.ReferrerUser.Email,
                inviteeUid = r.InviteeUserId.ToString(),
                inviteeName = r.InviteeUser.FullName,
                inviteeEmail = r.InviteeUser.Email,
                rewardReferrerCredits = r.RewardReferrerCredits,
                rewardInviteeCredits = r.RewardInviteeCredits,
                status = r.Status,
                createdAt = r.CreatedAtUtc,
                rewardedAt = r.RewardedAtUtc
            })
            .ToListAsync(ct);

        var totalRegisteredUsers = await _db.Users.CountAsync(ct);
        return new
        {
            referrals,
            totalRegisteredUsers,
            pendingCount = referrals.Count(r => r.status == "pending_reward"),
            rewardedCount = referrals.Count(r => r.status == "rewarded")
        };
    }
}
