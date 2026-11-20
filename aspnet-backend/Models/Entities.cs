using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace LegalTerminology.Api.Models;

public enum AccountTier
{
    Free = 0,
    Pro = 1
}

public enum UserRole
{
    User = 0,
    Admin = 1
}

public enum SubscriptionStatus
{
    Active = 0,
    Expired = 1,
    Cancelled = 2
}

public class AppUser
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    [Required, MaxLength(120)]
    public string FullName { get; set; } = string.Empty;

    [Required, MaxLength(180)]
    public string Email { get; set; } = string.Empty;

    [Required]
    public string PasswordHash { get; set; } = string.Empty;

    [Required, MaxLength(30)]
    public string PreferredBranch { get; set; } = "all"; // all | civil | criminal | commercial | procedure | public

    [Required, MaxLength(24)]
    public string ReferralCode { get; set; } = string.Empty;

    public UserRole Role { get; set; } = UserRole.User;
    public AccountTier Tier { get; set; } = AccountTier.Free;
    public int RemainingCredits { get; set; } = 10;
    public int UsedCredits { get; set; } = 0;
    public SubscriptionStatus SubscriptionStatus { get; set; } = SubscriptionStatus.Active;
    public DateTime? SubscriptionExpiresAtUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<SavedLegalTerm> SavedTerms { get; set; } = new List<SavedLegalTerm>();
    public ICollection<SavedAiAnalysis> SavedAnalyses { get; set; } = new List<SavedAiAnalysis>();
    public ICollection<SavedPetition> SavedPetitions { get; set; } = new List<SavedPetition>();
    public ICollection<AiUsageLog> UsageLogs { get; set; } = new List<AiUsageLog>();
    public ICollection<SubscriptionOrder> Orders { get; set; } = new List<SubscriptionOrder>();
    public ICollection<SubscriptionRequest> SubscriptionRequests { get; set; } = new List<SubscriptionRequest>();
}

public class SubscriptionPlan
{
    [Key]
    public int Id { get; set; }

    [Required, MaxLength(60)]
    public string Code { get; set; } = string.Empty; // "free" | "pack-50" | "pro-monthly" | "pro-quarterly" | "team-office"

    [Required, MaxLength(120)]
    public string TitleFa { get; set; } = string.Empty;

    public AccountTier Tier { get; set; }
    public int IncludedCredits { get; set; }
    public int DurationDays { get; set; }

    [Column(TypeName = "decimal(18,0)")]
    public decimal PriceToman { get; set; }

    public bool IsActive { get; set; } = true;
}

public class SubscriptionOrder
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid UserId { get; set; }
    public AppUser User { get; set; } = null!;

    public int PlanId { get; set; }
    public SubscriptionPlan Plan { get; set; } = null!;

    [Column(TypeName = "decimal(18,0)")]
    public decimal AmountToman { get; set; }

    public int CreditsGranted { get; set; }

    [MaxLength(40)]
    public string Status { get; set; } = "Paid"; // Pending | Paid | Failed

    [MaxLength(120)]
    public string? GatewayRefId { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class SubscriptionRequest
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid UserId { get; set; }
    public AppUser User { get; set; } = null!;

    [Required, MaxLength(120)]
    public string UserDisplayName { get; set; } = string.Empty;

    [Required, MaxLength(30)]
    public string TargetPlan { get; set; } = "pro"; // pro | credit_pack | team

    public int CreditsRequested { get; set; } = 50;

    [MaxLength(40)]
    public string PackageCode { get; set; } = "pro-monthly";

    [MaxLength(120)]
    public string PackageTitle { get; set; } = string.Empty;

    [Column(TypeName = "decimal(18,0)")]
    public decimal AmountToman { get; set; }

    [MaxLength(120)]
    public string PaymentRef { get; set; } = string.Empty;

    [Required, MaxLength(20)]
    public string Status { get; set; } = "pending"; // pending | approved | rejected

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class SavedLegalTerm
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid UserId { get; set; }
    public AppUser User { get; set; } = null!;

    [Required, MaxLength(100)]
    public string TermKey { get; set; } = string.Empty;

    [Required, MaxLength(150)]
    public string TitleFa { get; set; } = string.Empty;

    [MaxLength(150)]
    public string TitleEn { get; set; } = string.Empty;

    [Required, MaxLength(40)]
    public string Branch { get; set; } = "civil";

    [Required, MaxLength(2000)]
    public string DefinitionFa { get; set; } = string.Empty;

    [MaxLength(300)]
    public string LegalBasis { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string PersonalNote { get; set; } = string.Empty;

    public bool IsMastered { get; set; } = false;

    [MaxLength(20)]
    public string Source { get; set; } = "glossary"; // glossary | ai

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class SavedAiAnalysis
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid UserId { get; set; }
    public AppUser User { get; set; } = null!;

    [Required, MaxLength(100)]
    public string AnalysisKey { get; set; } = string.Empty;

    [Required, MaxLength(20)]
    public string Mode { get; set; } = "term"; // term | compare

    [Required, MaxLength(250)]
    public string Query { get; set; } = string.Empty;

    [MaxLength(150)]
    public string TitleEn { get; set; } = string.Empty;

    [MaxLength(80)]
    public string BranchLabel { get; set; } = string.Empty;

    [Required, MaxLength(3000)]
    public string Summary { get; set; } = string.Empty;

    public string ExamplesJson { get; set; } = "[]";
    public string ComparisonPointsJson { get; set; } = "[]";

    [MaxLength(300)]
    public string LegalBasis { get; set; } = string.Empty;

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class SavedPetition
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid UserId { get; set; }
    public AppUser User { get; set; } = null!;

    [Required, MaxLength(20)]
    public string Kind { get; set; } = "petition"; // "petition" | "clause"

    [Required, MaxLength(80)]
    public string DocumentType { get; set; } = string.Empty;

    [MaxLength(150)]
    public string CourtOrContext { get; set; } = string.Empty;

    [Required, MaxLength(250)]
    public string SubjectTitle { get; set; } = string.Empty;

    public string EvidenceListJson { get; set; } = "[]";

    [Required]
    public string BodyText { get; set; } = string.Empty;

    public string SecondaryText { get; set; } = string.Empty;

    public string ProceduralWarningsJson { get; set; } = "[]";

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class AiUsageLog
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid UserId { get; set; }
    public AppUser User { get; set; } = null!;

    [MaxLength(120)]
    public string UserDisplayName { get; set; } = string.Empty;

    [Required, MaxLength(250)]
    public string Query { get; set; } = string.Empty;

    [MaxLength(40)]
    public string Mode { get; set; } = "analyze"; // analyze | compare | petition | clause | review_contract | analyze_verdict | translate | scenario

    public int CreditsDeducted { get; set; } = 1;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class LegalTermEntity
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    [Required, MaxLength(100)]
    public string TermKey { get; set; } = string.Empty;

    [Required, MaxLength(150)]
    public string TitleFa { get; set; } = string.Empty;

    [MaxLength(150)]
    public string TitleEn { get; set; } = string.Empty;

    [Required, MaxLength(40)]
    public string Branch { get; set; } = "civil";

    [MaxLength(100)]
    public string? SubBranch { get; set; }

    [Required, MaxLength(2000)]
    public string DefinitionFa { get; set; } = string.Empty;

    [MaxLength(300)]
    public string LegalBasis { get; set; } = string.Empty;

    [MaxLength(1500)]
    public string ExampleFa { get; set; } = string.Empty;

    [MaxLength(800)]
    public string? PrecedentFa { get; set; }

    [MaxLength(600)]
    public string? ExamTipFa { get; set; }

    [MaxLength(400)]
    public string RelatedIdsCsv { get; set; } = string.Empty;

    [MaxLength(60)]
    public string StageTag { get; set; } = "stage-1";

    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

// --- Stage 5: Multi-Provider AI Vault & Per-Feature Routing ---

public class AiGlobalSetting
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.None)]
    public int Id { get; set; } = 1;

    [Required, MaxLength(40)]
    public string ActiveProviderId { get; set; } = "gemini";

    public bool FallbackToGemini { get; set; } = true;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class AiProviderConfig
{
    [Key, MaxLength(40)]
    public string ProviderId { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string? EncryptedApiKey { get; set; }

    [MaxLength(80)]
    public string? KeyPreview { get; set; }

    [MaxLength(300)]
    public string? BaseUrl { get; set; }

    [MaxLength(120)]
    public string? Model { get; set; }

    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class AiFeatureRoute
{
    [Key, MaxLength(40)]
    public string FeatureId { get; set; } = string.Empty;

    [Required, MaxLength(40)]
    public string ProviderId { get; set; } = "default";

    [MaxLength(120)]
    public string? ModelOverride { get; set; }

    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

// --- Stage 5: Discount Coupons & Referral Links ---

public class CouponEntity
{
    [Key, MaxLength(24)]
    public string Code { get; set; } = string.Empty;

    [Required, MaxLength(120)]
    public string TitleFa { get; set; } = string.Empty;

    public int DiscountPercent { get; set; }
    public int BonusCredits { get; set; }
    public int MaxUses { get; set; } // 0 = unlimited
    public int UsedCount { get; set; }

    [Column(TypeName = "decimal(18,0)")]
    public decimal MinAmountToman { get; set; }

    public DateTime? ExpiresAtUtc { get; set; }
    public bool Active { get; set; } = true;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class CouponRedemptionEntity
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    [Required, MaxLength(24)]
    public string CouponCode { get; set; } = string.Empty;

    public Guid UserId { get; set; }

    [Required, MaxLength(120)]
    public string UserDisplayName { get; set; } = string.Empty;

    [Column(TypeName = "decimal(18,0)")]
    public decimal OriginalAmountToman { get; set; }

    [Column(TypeName = "decimal(18,0)")]
    public decimal DiscountAmountToman { get; set; }

    [Column(TypeName = "decimal(18,0)")]
    public decimal FinalAmountToman { get; set; }

    public int BonusCredits { get; set; }
    public DateTime RedeemedAtUtc { get; set; } = DateTime.UtcNow;
}

public class ReferralEntity
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    [Required, MaxLength(24)]
    public string ReferralCode { get; set; } = string.Empty;

    public Guid ReferrerUserId { get; set; }
    public AppUser ReferrerUser { get; set; } = null!;

    public Guid InviteeUserId { get; set; }
    public AppUser InviteeUser { get; set; } = null!;

    public int RewardReferrerCredits { get; set; } = 15;
    public int RewardInviteeCredits { get; set; } = 10;

    [Required, MaxLength(30)]
    public string Status { get; set; } = "pending_reward"; // pending_reward | rewarded

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? RewardedAtUtc { get; set; }
}
