using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using LegalTerminology.Api.Data;
using LegalTerminology.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

namespace LegalTerminology.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IConfiguration _config;

    private static readonly HashSet<string> ValidBranches =
        new(new[] { "all", "civil", "criminal", "commercial", "procedure", "public" }, StringComparer.OrdinalIgnoreCase);

    public AuthController(AppDbContext db, IConfiguration config)
    {
        _db = db;
        _config = config;
    }

    public record RegisterRequest(string FullName, string Email, string Password, string? ReferralCode = null);
    public record LoginRequest(string Email, string Password);
    public record UpdatePreferencesRequest(string? FullName, string? PreferredBranch);
    public record ChangePasswordRequest(string CurrentPassword, string NewPassword);

    [HttpPost("register")]
    public async Task<IActionResult> Register([FromBody] RegisterRequest req, CancellationToken ct)
    {
        var fullName = (req.FullName ?? string.Empty).Trim();
        var email = (req.Email ?? string.Empty).Trim().ToLowerInvariant();
        var password = req.Password ?? string.Empty;

        if (fullName.Length < 2 || fullName.Length > 120)
            return BadRequest(new { error = "لطفاً نام و نام خانوادگی معتبر (حداقل ۲ کاراکتر) وارد کنید." });

        if (!email.Contains('@') || email.Length > 180)
            return BadRequest(new { error = "لطفاً یک نشانی ایمیل معتبر وارد کنید." });

        if (password.Length < 6 || password.Length > 100)
            return BadRequest(new { error = "رمز عبور باید حداقل ۶ کاراکتر باشد." });

        if (await _db.Users.AnyAsync(u => u.Email == email, ct))
            return Conflict(new { error = "این ایمیل قبلاً ثبت شده است. لطفاً وارد شوید." });

        var isBootstrapAdmin = IsBootstrapAdminEmail(email);
        var userId = Guid.NewGuid();
        var referralCode = await GenerateUniqueReferralCodeAsync(userId, ct);

        var user = new AppUser
        {
            Id = userId,
            FullName = fullName,
            Email = email,
            PasswordHash = HashPassword(password),
            PreferredBranch = "all",
            ReferralCode = referralCode,
            Role = isBootstrapAdmin ? UserRole.Admin : UserRole.User,
            Tier = AccountTier.Free,
            RemainingCredits = 10,
            UsedCredits = 0,
            SubscriptionStatus = SubscriptionStatus.Active,
            CreatedAtUtc = DateTime.UtcNow,
            UpdatedAtUtc = DateTime.UtcNow
        };

        _db.Users.Add(user);

        // Optional referral code attribution at signup
        if (!string.IsNullOrWhiteSpace(req.ReferralCode))
        {
            var cleanRef = req.ReferralCode.Trim().ToUpperInvariant();
            var referrer = await _db.Users.FirstOrDefaultAsync(u => u.ReferralCode == cleanRef, ct);
            if (referrer is not null && referrer.Id != user.Id)
            {
                _db.Referrals.Add(new ReferralEntity
                {
                    ReferralCode = referrer.ReferralCode,
                    ReferrerUserId = referrer.Id,
                    InviteeUserId = user.Id,
                    RewardReferrerCredits = 15,
                    RewardInviteeCredits = 10,
                    Status = "pending_reward",
                    CreatedAtUtc = DateTime.UtcNow
                });
            }
        }

        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            token = GenerateJwt(user),
            user = ToUserDto(user)
        });
    }

    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest req, CancellationToken ct)
    {
        var email = (req.Email ?? string.Empty).Trim().ToLowerInvariant();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == email, ct);
        if (user is null || !VerifyPassword(req.Password ?? string.Empty, user.PasswordHash))
            return Unauthorized(new { error = "ایمیل یا رمز عبور نادرست است." });

        // Ensure legacy users have a referral code
        if (string.IsNullOrWhiteSpace(user.ReferralCode))
        {
            user.ReferralCode = await GenerateUniqueReferralCodeAsync(user.Id, ct);
            await _db.SaveChangesAsync(ct);
        }

        return Ok(new
        {
            token = GenerateJwt(user),
            user = ToUserDto(user)
        });
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<IActionResult> Me(CancellationToken ct)
    {
        var uid = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == uid, ct);
        if (user is null) return NotFound();
        return Ok(ToUserDto(user));
    }

    [Authorize]
    [HttpPut("preferences")]
    public async Task<IActionResult> UpdatePreferences([FromBody] UpdatePreferencesRequest req, CancellationToken ct)
    {
        var uid = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == uid, ct);
        if (user is null) return NotFound();

        if (!string.IsNullOrWhiteSpace(req.FullName))
        {
            var cleanName = req.FullName.Trim();
            if (cleanName.Length is >= 2 and <= 120) user.FullName = cleanName;
        }

        if (!string.IsNullOrWhiteSpace(req.PreferredBranch) && ValidBranches.Contains(req.PreferredBranch.Trim()))
        {
            user.PreferredBranch = req.PreferredBranch.Trim().ToLowerInvariant();
        }

        user.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
        return Ok(ToUserDto(user));
    }

    [Authorize]
    [HttpPost("change-password")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest req, CancellationToken ct)
    {
        var uid = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == uid, ct);
        if (user is null) return NotFound();

        if (!VerifyPassword(req.CurrentPassword ?? string.Empty, user.PasswordHash))
            return BadRequest(new { error = "رمز عبور فعلی نادرست است." });

        if (string.IsNullOrWhiteSpace(req.NewPassword) || req.NewPassword.Length < 6)
            return BadRequest(new { error = "رمز عبور جدید باید حداقل ۶ کاراکتر باشد." });

        user.PasswordHash = HashPassword(req.NewPassword);
        user.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
        return Ok(new { ok = true, message = "رمز عبور با موفقیت تغییر یافت." });
    }

    private bool IsBootstrapAdminEmail(string email)
    {
        var single = (_config["Admin:BootstrapEmail"] ?? string.Empty).Trim().ToLowerInvariant();
        if (!string.IsNullOrEmpty(single) && email == single) return true;

        var list = _config.GetSection("Admin:BootstrapEmails").Get<string[]>() ?? [];
        return list.Any(a => string.Equals(a?.Trim(), email, StringComparison.OrdinalIgnoreCase));
    }

    private async Task<string> GenerateUniqueReferralCodeAsync(Guid userId, CancellationToken ct)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes($"legal-ref-v1:{userId:N}"));
        var candidate = $"LAW-{Convert.ToHexString(hash)[..6]}";
        var suffix = 0;
        while (await _db.Users.AnyAsync(u => u.ReferralCode == candidate, ct))
        {
            suffix++;
            candidate = $"LAW-{Convert.ToHexString(hash)[..5]}{suffix}";
        }
        return candidate;
    }

    private static object ToUserDto(AppUser u) => new
    {
        uid = u.Id.ToString(),
        id = u.Id,
        displayName = u.FullName,
        fullName = u.FullName,
        email = u.Email,
        role = u.Role.ToString(),
        isAdmin = u.Role == UserRole.Admin,
        preferredBranch = u.PreferredBranch,
        referralCode = u.ReferralCode,
        plan = u.Tier == AccountTier.Pro ? "pro" : "free",
        tier = u.Tier.ToString(),
        creditsRemaining = u.RemainingCredits,
        remainingCredits = u.RemainingCredits,
        creditsUsed = u.UsedCredits,
        usedCredits = u.UsedCredits,
        subscriptionStatus = u.SubscriptionStatus == SubscriptionStatus.Expired ? "expired" : "active",
        subscriptionExpiresAtUtc = u.SubscriptionExpiresAtUtc,
        createdAtUtc = u.CreatedAtUtc
    };

    private string GenerateJwt(AppUser user)
    {
        var signingKey = _config["Jwt:SigningKey"];
        if (string.IsNullOrWhiteSpace(signingKey) || signingKey.Length < 16)
            throw new InvalidOperationException("Jwt:SigningKey must be configured with at least 32 characters.");

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Email, user.Email),
            new Claim(ClaimTypes.Name, user.FullName),
            new Claim(ClaimTypes.Role, user.Role.ToString())
        };

        var token = new JwtSecurityToken(
            issuer: _config["Jwt:Issuer"],
            audience: _config["Jwt:Audience"],
            claims: claims,
            expires: DateTime.UtcNow.AddDays(14),
            signingCredentials: creds);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    private static string HashPassword(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var hash = Rfc2898DeriveBytes.Pbkdf2(password, salt, 100_000, HashAlgorithmName.SHA256, 32);
        return $"{Convert.ToBase64String(salt)}.{Convert.ToBase64String(hash)}";
    }

    private static bool VerifyPassword(string password, string stored)
    {
        var parts = stored.Split('.');
        if (parts.Length != 2) return false;
        try
        {
            var salt = Convert.FromBase64String(parts[0]);
            var expected = Convert.FromBase64String(parts[1]);
            var actual = Rfc2898DeriveBytes.Pbkdf2(password, salt, 100_000, HashAlgorithmName.SHA256, 32);
            return CryptographicOperations.FixedTimeEquals(actual, expected);
        }
        catch
        {
            return false;
        }
    }
}
