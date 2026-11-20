using LegalTerminology.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace LegalTerminology.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<SubscriptionPlan> SubscriptionPlans => Set<SubscriptionPlan>();
    public DbSet<SubscriptionOrder> SubscriptionOrders => Set<SubscriptionOrder>();
    public DbSet<SubscriptionRequest> SubscriptionRequests => Set<SubscriptionRequest>();
    public DbSet<SavedLegalTerm> SavedTerms => Set<SavedLegalTerm>();
    public DbSet<SavedAiAnalysis> SavedAnalyses => Set<SavedAiAnalysis>();
    public DbSet<SavedPetition> SavedPetitions => Set<SavedPetition>();
    public DbSet<AiUsageLog> AiUsageLogs => Set<AiUsageLog>();
    public DbSet<LegalTermEntity> LegalTerms => Set<LegalTermEntity>();

    public DbSet<AiGlobalSetting> AiGlobalSettings => Set<AiGlobalSetting>();
    public DbSet<AiProviderConfig> AiProviderConfigs => Set<AiProviderConfig>();
    public DbSet<AiFeatureRoute> AiFeatureRoutes => Set<AiFeatureRoute>();

    public DbSet<CouponEntity> Coupons => Set<CouponEntity>();
    public DbSet<CouponRedemptionEntity> CouponRedemptions => Set<CouponRedemptionEntity>();
    public DbSet<ReferralEntity> Referrals => Set<ReferralEntity>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<AppUser>(entity =>
        {
            entity.HasIndex(u => u.Email).IsUnique();
            entity.HasIndex(u => u.ReferralCode).IsUnique();
            entity.Property(u => u.Role).HasConversion<string>().HasMaxLength(20);
            entity.Property(u => u.Tier).HasConversion<string>().HasMaxLength(20);
            entity.Property(u => u.SubscriptionStatus).HasConversion<string>().HasMaxLength(20);
        });

        modelBuilder.Entity<SavedLegalTerm>(entity =>
        {
            entity.HasIndex(t => new { t.UserId, t.TermKey }).IsUnique();
        });

        modelBuilder.Entity<SavedAiAnalysis>(entity =>
        {
            entity.HasIndex(a => new { a.UserId, a.AnalysisKey }).IsUnique();
        });

        modelBuilder.Entity<SubscriptionRequest>(entity =>
        {
            entity.HasIndex(r => new { r.UserId, r.Status });
            entity.HasIndex(r => r.CreatedAtUtc);
        });

        modelBuilder.Entity<LegalTermEntity>(entity =>
        {
            entity.HasIndex(t => t.TermKey).IsUnique();
            entity.HasIndex(t => t.Branch);
            entity.HasIndex(t => t.TitleFa);
        });

        modelBuilder.Entity<CouponRedemptionEntity>(entity =>
        {
            entity.HasIndex(r => r.CouponCode);
            entity.HasIndex(r => r.RedeemedAtUtc);
        });

        // SQL Server forbids multiple cascade paths to the same table (Users)
        modelBuilder.Entity<ReferralEntity>(entity =>
        {
            entity.HasIndex(r => r.InviteeUserId).IsUnique();
            entity.HasIndex(r => r.ReferrerUserId);

            entity.HasOne(r => r.ReferrerUser)
                .WithMany()
                .HasForeignKey(r => r.ReferrerUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(r => r.InviteeUser)
                .WithMany()
                .HasForeignKey(r => r.InviteeUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        var seedDate = new DateTime(2025, 1, 1, 0, 0, 0, DateTimeKind.Utc);

        modelBuilder.Entity<AiGlobalSetting>().HasData(
            new AiGlobalSetting
            {
                Id = 1,
                ActiveProviderId = "gemini",
                FallbackToGemini = true,
                UpdatedAtUtc = seedDate
            }
        );

        modelBuilder.Entity<CouponEntity>().HasData(
            new CouponEntity
            {
                Code = "WELCOME20",
                TitleFa = "تخفیف خوش‌آمدگویی ۲۰٪ + ۱۰ اعتبار هدیه",
                DiscountPercent = 20,
                BonusCredits = 10,
                MaxUses = 200,
                UsedCount = 0,
                MinAmountToman = 0,
                ExpiresAtUtc = null,
                Active = true,
                CreatedAtUtc = seedDate,
                UpdatedAtUtc = seedDate
            }
        );

        modelBuilder.Entity<SubscriptionPlan>().HasData(
            new SubscriptionPlan
            {
                Id = 1,
                Code = "free",
                TitleFa = "اشتراک پایه رایگان",
                Tier = AccountTier.Free,
                IncludedCredits = 10,
                DurationDays = 3650,
                PriceToman = 0,
                IsActive = true
            },
            new SubscriptionPlan
            {
                Id = 2,
                Code = "pack-50",
                TitleFa = "بسته ۵۰ اعتبار مصرفی",
                Tier = AccountTier.Free,
                IncludedCredits = 50,
                DurationDays = 3650,
                PriceToman = 99000,
                IsActive = true
            },
            new SubscriptionPlan
            {
                Id = 3,
                Code = "pro-monthly",
                TitleFa = "اشتراک حرفه‌ای ماهانه (Pro)",
                Tier = AccountTier.Pro,
                IncludedCredits = 200,
                DurationDays = 30,
                PriceToman = 249000,
                IsActive = true
            },
            new SubscriptionPlan
            {
                Id = 4,
                Code = "pro-quarterly",
                TitleFa = "اشتراک فصلی آزمون‌یار (۹۰ روزه)",
                Tier = AccountTier.Pro,
                IncludedCredits = 700,
                DurationDays = 90,
                PriceToman = 590000,
                IsActive = true
            },
            new SubscriptionPlan
            {
                Id = 5,
                Code = "team-office",
                TitleFa = "بسته سازمانی و دفاتر حقوقی (B2B)",
                Tier = AccountTier.Pro,
                IncludedCredits = 2000,
                DurationDays = 180,
                PriceToman = 1490000,
                IsActive = true
            }
        );
    }
}
