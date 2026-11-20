-- ============================================================================
-- Legal Terminology & AI Legal Workbench — Microsoft SQL Server Schema Script
-- Compatible with SQL Server 2019 / 2022 / Express (Windows Server)
-- Idempotent: Safe to run multiple times in SSMS
-- ============================================================================

IF DB_ID(N'LegalTerminologyDb') IS NULL
BEGIN
    CREATE DATABASE [LegalTerminologyDb] COLLATE Persian_100_CI_AI;
END
GO

USE [LegalTerminologyDb];
GO

IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[Users] (
        [Id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [PK_Users] PRIMARY KEY,
        [FullName] NVARCHAR(120) NOT NULL,
        [Email] NVARCHAR(180) NOT NULL,
        [PasswordHash] NVARCHAR(MAX) NOT NULL,
        [PreferredBranch] NVARCHAR(30) NOT NULL CONSTRAINT [DF_Users_PreferredBranch] DEFAULT (N'all'),
        [ReferralCode] NVARCHAR(24) NOT NULL,
        [Role] NVARCHAR(20) NOT NULL CONSTRAINT [DF_Users_Role] DEFAULT (N'User'),
        [Tier] NVARCHAR(20) NOT NULL CONSTRAINT [DF_Users_Tier] DEFAULT (N'Free'),
        [RemainingCredits] INT NOT NULL CONSTRAINT [DF_Users_RemainingCredits] DEFAULT (10),
        [UsedCredits] INT NOT NULL CONSTRAINT [DF_Users_UsedCredits] DEFAULT (0),
        [SubscriptionStatus] NVARCHAR(20) NOT NULL CONSTRAINT [DF_Users_SubscriptionStatus] DEFAULT (N'Active'),
        [SubscriptionExpiresAtUtc] DATETIME2 NULL,
        [CreatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_Users_CreatedAtUtc] DEFAULT (SYSUTCDATETIME()),
        [UpdatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_Users_UpdatedAtUtc] DEFAULT (SYSUTCDATETIME())
    );
    CREATE UNIQUE INDEX [IX_Users_Email] ON [dbo].[Users] ([Email]);
    CREATE UNIQUE INDEX [IX_Users_ReferralCode] ON [dbo].[Users] ([ReferralCode]);
END
GO

IF OBJECT_ID(N'dbo.SubscriptionPlans', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[SubscriptionPlans] (
        [Id] INT IDENTITY(1,1) NOT NULL CONSTRAINT [PK_SubscriptionPlans] PRIMARY KEY,
        [Code] NVARCHAR(60) NOT NULL,
        [TitleFa] NVARCHAR(120) NOT NULL,
        [Tier] INT NOT NULL,
        [IncludedCredits] INT NOT NULL,
        [DurationDays] INT NOT NULL,
        [PriceToman] DECIMAL(18,0) NOT NULL,
        [IsActive] BIT NOT NULL CONSTRAINT [DF_SubscriptionPlans_IsActive] DEFAULT (1)
    );
END
GO

IF OBJECT_ID(N'dbo.SubscriptionOrders', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[SubscriptionOrders] (
        [Id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [PK_SubscriptionOrders] PRIMARY KEY,
        [UserId] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [FK_SubscriptionOrders_Users] FOREIGN KEY REFERENCES [dbo].[Users]([Id]) ON DELETE CASCADE,
        [PlanId] INT NOT NULL CONSTRAINT [FK_SubscriptionOrders_Plans] FOREIGN KEY REFERENCES [dbo].[SubscriptionPlans]([Id]),
        [AmountToman] DECIMAL(18,0) NOT NULL,
        [CreditsGranted] INT NOT NULL,
        [Status] NVARCHAR(40) NOT NULL,
        [GatewayRefId] NVARCHAR(120) NULL,
        [CreatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_SubscriptionOrders_CreatedAtUtc] DEFAULT (SYSUTCDATETIME())
    );
END
GO

IF OBJECT_ID(N'dbo.SubscriptionRequests', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[SubscriptionRequests] (
        [Id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [PK_SubscriptionRequests] PRIMARY KEY,
        [UserId] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [FK_SubscriptionRequests_Users] FOREIGN KEY REFERENCES [dbo].[Users]([Id]) ON DELETE CASCADE,
        [UserDisplayName] NVARCHAR(120) NOT NULL,
        [TargetPlan] NVARCHAR(30) NOT NULL,
        [CreditsRequested] INT NOT NULL,
        [PackageCode] NVARCHAR(40) NOT NULL,
        [PackageTitle] NVARCHAR(120) NOT NULL,
        [AmountToman] DECIMAL(18,0) NOT NULL,
        [PaymentRef] NVARCHAR(120) NOT NULL CONSTRAINT [DF_SubReq_PaymentRef] DEFAULT (N''),
        [Status] NVARCHAR(20) NOT NULL CONSTRAINT [DF_SubReq_Status] DEFAULT (N'pending'),
        [CreatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_SubReq_CreatedAtUtc] DEFAULT (SYSUTCDATETIME()),
        [UpdatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_SubReq_UpdatedAtUtc] DEFAULT (SYSUTCDATETIME())
    );
    CREATE INDEX [IX_SubscriptionRequests_UserId_Status] ON [dbo].[SubscriptionRequests] ([UserId], [Status]);
    CREATE INDEX [IX_SubscriptionRequests_CreatedAtUtc] ON [dbo].[SubscriptionRequests] ([CreatedAtUtc] DESC);
END
GO

IF OBJECT_ID(N'dbo.SavedTerms', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[SavedTerms] (
        [Id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [PK_SavedTerms] PRIMARY KEY,
        [UserId] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [FK_SavedTerms_Users] FOREIGN KEY REFERENCES [dbo].[Users]([Id]) ON DELETE CASCADE,
        [TermKey] NVARCHAR(100) NOT NULL,
        [TitleFa] NVARCHAR(150) NOT NULL,
        [TitleEn] NVARCHAR(150) NOT NULL CONSTRAINT [DF_SavedTerms_TitleEn] DEFAULT (N''),
        [Branch] NVARCHAR(40) NOT NULL,
        [DefinitionFa] NVARCHAR(2000) NOT NULL,
        [LegalBasis] NVARCHAR(300) NOT NULL CONSTRAINT [DF_SavedTerms_LegalBasis] DEFAULT (N''),
        [PersonalNote] NVARCHAR(2000) NOT NULL CONSTRAINT [DF_SavedTerms_PersonalNote] DEFAULT (N''),
        [IsMastered] BIT NOT NULL CONSTRAINT [DF_SavedTerms_IsMastered] DEFAULT (0),
        [Source] NVARCHAR(20) NOT NULL CONSTRAINT [DF_SavedTerms_Source] DEFAULT (N'glossary'),
        [CreatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_SavedTerms_CreatedAtUtc] DEFAULT (SYSUTCDATETIME()),
        [UpdatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_SavedTerms_UpdatedAtUtc] DEFAULT (SYSUTCDATETIME())
    );
    CREATE UNIQUE INDEX [IX_SavedTerms_UserId_TermKey] ON [dbo].[SavedTerms] ([UserId], [TermKey]);
END
GO

IF OBJECT_ID(N'dbo.SavedAnalyses', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[SavedAnalyses] (
        [Id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [PK_SavedAnalyses] PRIMARY KEY,
        [UserId] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [FK_SavedAnalyses_Users] FOREIGN KEY REFERENCES [dbo].[Users]([Id]) ON DELETE CASCADE,
        [AnalysisKey] NVARCHAR(100) NOT NULL,
        [Mode] NVARCHAR(20) NOT NULL,
        [Query] NVARCHAR(250) NOT NULL,
        [TitleEn] NVARCHAR(150) NOT NULL CONSTRAINT [DF_SavedAnalyses_TitleEn] DEFAULT (N''),
        [BranchLabel] NVARCHAR(80) NOT NULL CONSTRAINT [DF_SavedAnalyses_BranchLabel] DEFAULT (N''),
        [Summary] NVARCHAR(3000) NOT NULL,
        [ExamplesJson] NVARCHAR(MAX) NOT NULL CONSTRAINT [DF_SavedAnalyses_ExamplesJson] DEFAULT (N'[]'),
        [ComparisonPointsJson] NVARCHAR(MAX) NOT NULL CONSTRAINT [DF_SavedAnalyses_CompJson] DEFAULT (N'[]'),
        [LegalBasis] NVARCHAR(300) NOT NULL CONSTRAINT [DF_SavedAnalyses_LegalBasis] DEFAULT (N''),
        [CreatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_SavedAnalyses_CreatedAtUtc] DEFAULT (SYSUTCDATETIME())
    );
    CREATE UNIQUE INDEX [IX_SavedAnalyses_UserId_AnalysisKey] ON [dbo].[SavedAnalyses] ([UserId], [AnalysisKey]);
END
GO

IF OBJECT_ID(N'dbo.SavedPetitions', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[SavedPetitions] (
        [Id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [PK_SavedPetitions] PRIMARY KEY,
        [UserId] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [FK_SavedPetitions_Users] FOREIGN KEY REFERENCES [dbo].[Users]([Id]) ON DELETE CASCADE,
        [Kind] NVARCHAR(20) NOT NULL,
        [DocumentType] NVARCHAR(80) NOT NULL,
        [CourtOrContext] NVARCHAR(150) NOT NULL CONSTRAINT [DF_SavedPetitions_Court] DEFAULT (N''),
        [SubjectTitle] NVARCHAR(250) NOT NULL,
        [EvidenceListJson] NVARCHAR(MAX) NOT NULL CONSTRAINT [DF_SavedPetitions_Evidence] DEFAULT (N'[]'),
        [BodyText] NVARCHAR(MAX) NOT NULL,
        [SecondaryText] NVARCHAR(MAX) NOT NULL CONSTRAINT [DF_SavedPetitions_Secondary] DEFAULT (N''),
        [ProceduralWarningsJson] NVARCHAR(MAX) NOT NULL CONSTRAINT [DF_SavedPetitions_Warnings] DEFAULT (N'[]'),
        [CreatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_SavedPetitions_CreatedAtUtc] DEFAULT (SYSUTCDATETIME())
    );
END
GO

IF OBJECT_ID(N'dbo.AiUsageLogs', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[AiUsageLogs] (
        [Id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [PK_AiUsageLogs] PRIMARY KEY,
        [UserId] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [FK_AiUsageLogs_Users] FOREIGN KEY REFERENCES [dbo].[Users]([Id]) ON DELETE CASCADE,
        [UserDisplayName] NVARCHAR(120) NOT NULL CONSTRAINT [DF_AiUsageLogs_Name] DEFAULT (N''),
        [Query] NVARCHAR(250) NOT NULL,
        [Mode] NVARCHAR(40) NOT NULL,
        [CreditsDeducted] INT NOT NULL CONSTRAINT [DF_AiUsageLogs_Credits] DEFAULT (1),
        [CreatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_AiUsageLogs_CreatedAtUtc] DEFAULT (SYSUTCDATETIME())
    );
END
GO

IF OBJECT_ID(N'dbo.LegalTerms', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[LegalTerms] (
        [Id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [PK_LegalTerms] PRIMARY KEY,
        [TermKey] NVARCHAR(100) NOT NULL,
        [TitleFa] NVARCHAR(150) NOT NULL,
        [TitleEn] NVARCHAR(150) NOT NULL CONSTRAINT [DF_LegalTerms_TitleEn] DEFAULT (N''),
        [Branch] NVARCHAR(40) NOT NULL,
        [SubBranch] NVARCHAR(100) NULL,
        [DefinitionFa] NVARCHAR(2000) NOT NULL,
        [LegalBasis] NVARCHAR(300) NOT NULL CONSTRAINT [DF_LegalTerms_LegalBasis] DEFAULT (N''),
        [ExampleFa] NVARCHAR(1500) NOT NULL CONSTRAINT [DF_LegalTerms_ExampleFa] DEFAULT (N''),
        [PrecedentFa] NVARCHAR(800) NULL,
        [ExamTipFa] NVARCHAR(600) NULL,
        [RelatedIdsCsv] NVARCHAR(400) NOT NULL CONSTRAINT [DF_LegalTerms_Related] DEFAULT (N''),
        [StageTag] NVARCHAR(60) NOT NULL CONSTRAINT [DF_LegalTerms_StageTag] DEFAULT (N'stage-1'),
        [UpdatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_LegalTerms_UpdatedAtUtc] DEFAULT (SYSUTCDATETIME())
    );
    CREATE UNIQUE INDEX [IX_LegalTerms_TermKey] ON [dbo].[LegalTerms] ([TermKey]);
    CREATE INDEX [IX_LegalTerms_Branch] ON [dbo].[LegalTerms] ([Branch]);
    CREATE INDEX [IX_LegalTerms_TitleFa] ON [dbo].[LegalTerms] ([TitleFa]);
END
GO

IF OBJECT_ID(N'dbo.AiGlobalSettings', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[AiGlobalSettings] (
        [Id] INT NOT NULL CONSTRAINT [PK_AiGlobalSettings] PRIMARY KEY,
        [ActiveProviderId] NVARCHAR(40) NOT NULL CONSTRAINT [DF_AiGlobal_Provider] DEFAULT (N'gemini'),
        [FallbackToGemini] BIT NOT NULL CONSTRAINT [DF_AiGlobal_Fallback] DEFAULT (1),
        [UpdatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_AiGlobal_UpdatedAtUtc] DEFAULT (SYSUTCDATETIME())
    );
END
GO

IF OBJECT_ID(N'dbo.AiProviderConfigs', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[AiProviderConfigs] (
        [ProviderId] NVARCHAR(40) NOT NULL CONSTRAINT [PK_AiProviderConfigs] PRIMARY KEY,
        [EncryptedApiKey] NVARCHAR(2000) NULL,
        [KeyPreview] NVARCHAR(80) NULL,
        [BaseUrl] NVARCHAR(300) NULL,
        [Model] NVARCHAR(120) NULL,
        [UpdatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_AiProviders_UpdatedAtUtc] DEFAULT (SYSUTCDATETIME())
    );
END
GO

IF OBJECT_ID(N'dbo.AiFeatureRoutes', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[AiFeatureRoutes] (
        [FeatureId] NVARCHAR(40) NOT NULL CONSTRAINT [PK_AiFeatureRoutes] PRIMARY KEY,
        [ProviderId] NVARCHAR(40) NOT NULL CONSTRAINT [DF_AiRoutes_Provider] DEFAULT (N'default'),
        [ModelOverride] NVARCHAR(120) NULL,
        [UpdatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_AiRoutes_UpdatedAtUtc] DEFAULT (SYSUTCDATETIME())
    );
END
GO

IF OBJECT_ID(N'dbo.Coupons', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[Coupons] (
        [Code] NVARCHAR(24) NOT NULL CONSTRAINT [PK_Coupons] PRIMARY KEY,
        [TitleFa] NVARCHAR(120) NOT NULL,
        [DiscountPercent] INT NOT NULL,
        [BonusCredits] INT NOT NULL CONSTRAINT [DF_Coupons_Bonus] DEFAULT (0),
        [MaxUses] INT NOT NULL CONSTRAINT [DF_Coupons_MaxUses] DEFAULT (0),
        [UsedCount] INT NOT NULL CONSTRAINT [DF_Coupons_UsedCount] DEFAULT (0),
        [MinAmountToman] DECIMAL(18,0) NOT NULL CONSTRAINT [DF_Coupons_MinAmount] DEFAULT (0),
        [ExpiresAtUtc] DATETIME2 NULL,
        [Active] BIT NOT NULL CONSTRAINT [DF_Coupons_Active] DEFAULT (1),
        [CreatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_Coupons_CreatedAtUtc] DEFAULT (SYSUTCDATETIME()),
        [UpdatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_Coupons_UpdatedAtUtc] DEFAULT (SYSUTCDATETIME())
    );
END
GO

IF OBJECT_ID(N'dbo.CouponRedemptions', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[CouponRedemptions] (
        [Id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [PK_CouponRedemptions] PRIMARY KEY,
        [CouponCode] NVARCHAR(24) NOT NULL,
        [UserId] UNIQUEIDENTIFIER NOT NULL,
        [UserDisplayName] NVARCHAR(120) NOT NULL,
        [OriginalAmountToman] DECIMAL(18,0) NOT NULL,
        [DiscountAmountToman] DECIMAL(18,0) NOT NULL,
        [FinalAmountToman] DECIMAL(18,0) NOT NULL,
        [BonusCredits] INT NOT NULL,
        [RedeemedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_CouponRedemptions_Date] DEFAULT (SYSUTCDATETIME())
    );
    CREATE INDEX [IX_CouponRedemptions_CouponCode] ON [dbo].[CouponRedemptions] ([CouponCode]);
END
GO

IF OBJECT_ID(N'dbo.Referrals', N'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[Referrals] (
        [Id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [PK_Referrals] PRIMARY KEY,
        [ReferralCode] NVARCHAR(24) NOT NULL,
        [ReferrerUserId] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [FK_Referrals_Referrer] FOREIGN KEY REFERENCES [dbo].[Users]([Id]) ON DELETE NO ACTION,
        [InviteeUserId] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [FK_Referrals_Invitee] FOREIGN KEY REFERENCES [dbo].[Users]([Id]) ON DELETE NO ACTION,
        [RewardReferrerCredits] INT NOT NULL CONSTRAINT [DF_Referrals_RefCredits] DEFAULT (15),
        [RewardInviteeCredits] INT NOT NULL CONSTRAINT [DF_Referrals_InvCredits] DEFAULT (10),
        [Status] NVARCHAR(30) NOT NULL CONSTRAINT [DF_Referrals_Status] DEFAULT (N'pending_reward'),
        [CreatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_Referrals_CreatedAtUtc] DEFAULT (SYSUTCDATETIME()),
        [RewardedAtUtc] DATETIME2 NULL
    );
    CREATE UNIQUE INDEX [IX_Referrals_InviteeUserId] ON [dbo].[Referrals] ([InviteeUserId]);
    CREATE INDEX [IX_Referrals_ReferrerUserId] ON [dbo].[Referrals] ([ReferrerUserId]);
END
GO

-- --- Seed Initial Data (Idempotent) ---
IF NOT EXISTS (SELECT 1 FROM [dbo].[AiGlobalSettings] WHERE [Id] = 1)
BEGIN
    INSERT INTO [dbo].[AiGlobalSettings] ([Id], [ActiveProviderId], [FallbackToGemini])
    VALUES (1, N'gemini', 1);
END
GO

IF NOT EXISTS (SELECT 1 FROM [dbo].[Coupons] WHERE [Code] = N'WELCOME20')
BEGIN
    INSERT INTO [dbo].[Coupons] ([Code], [TitleFa], [DiscountPercent], [BonusCredits], [MaxUses], [UsedCount], [MinAmountToman], [Active])
    VALUES (N'WELCOME20', N'تخفیف خوش‌آمدگویی ۲۰٪ + ۱۰ اعتبار هدیه', 20, 10, 200, 0, 0, 1);
END
GO

IF NOT EXISTS (SELECT 1 FROM [dbo].[SubscriptionPlans])
BEGIN
    SET IDENTITY_INSERT [dbo].[SubscriptionPlans] ON;
    INSERT INTO [dbo].[SubscriptionPlans] ([Id], [Code], [TitleFa], [Tier], [IncludedCredits], [DurationDays], [PriceToman], [IsActive])
    VALUES
        (1, N'free', N'اشتراک پایه رایگان', 0, 10, 3650, 0, 1),
        (2, N'pack-50', N'بسته ۵۰ اعتبار مصرفی', 0, 50, 3650, 99000, 1),
        (3, N'pro-monthly', N'اشتراک حرفه‌ای ماهانه (Pro)', 1, 200, 30, 249000, 1),
        (4, N'pro-quarterly', N'اشتراک فصلی آزمون‌یار (۹۰ روزه)', 1, 700, 90, 590000, 1),
        (5, N'team-office', N'بسته سازمانی و دفاتر حقوقی (B2B)', 1, 2000, 180, 1490000, 1);
    SET IDENTITY_INSERT [dbo].[SubscriptionPlans] OFF;
END
GO
