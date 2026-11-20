using System.Text.Json;
using LegalTerminology.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace LegalTerminology.Api.Data;

/// <summary>
/// Automatically ensures SQL Server database & tables exist on startup,
/// and seeds all 4,520 legal terms from Database/LegalTerms.json if LegalTerms is empty.
/// Safe and idempotent: if SqlServerInit.sql & SeedLegalTerms.sql were already run, does nothing.
/// </summary>
public static class DatabaseInitializer
{
    public static string? LastInitError { get; private set; }
    public static bool IsInitialized { get; private set; }

    private sealed class RawTermItem
    {
        public string? Id { get; set; }
        public string? TitleFa { get; set; }
        public string? TitleEn { get; set; }
        public string? Branch { get; set; }
        public string? SubBranch { get; set; }
        public string? DefinitionFa { get; set; }
        public string? LegalBasis { get; set; }
        public string? ExampleFa { get; set; }
        public string? PrecedentFa { get; set; }
        public string? ExamTipFa { get; set; }
        public string[]? RelatedIds { get; set; }
        public string? StageTag { get; set; }
    }

    public static async Task InitializeAsync(WebApplication app)
    {
        using var scope = app.Services.CreateScope();
        var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DatabaseInitializer");
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        try
        {
            // 1. Create database & all 15 tables (plus seed plans, WELCOME20, AiGlobalSettings) if missing
            var created = await db.Database.EnsureCreatedAsync();
            if (created)
            {
                logger.LogInformation("SQL Server database and schema were automatically created by EF Core.");
            }

            // 2. Ensure core seed rows exist even if tables were created manually without seed statements
            if (!await db.AiGlobalSettings.AnyAsync(s => s.Id == 1))
            {
                db.AiGlobalSettings.Add(new AiGlobalSetting
                {
                    Id = 1,
                    ActiveProviderId = "gemini",
                    FallbackToGemini = true,
                    UpdatedAtUtc = DateTime.UtcNow
                });
                await db.SaveChangesAsync();
            }

            // 3. Auto-seed 4,520 legal terms from Database/LegalTerms.json if LegalTerms table is empty
            if (!await db.LegalTerms.AnyAsync())
            {
                var jsonPath = Path.Combine(app.Environment.ContentRootPath, "Database", "LegalTerms.json");
                if (File.Exists(jsonPath))
                {
                    logger.LogInformation("LegalTerms table is empty. Seeding terms from {Path}...", jsonPath);
                    await SeedLegalTermsFromJsonAsync(db, jsonPath, logger);
                }
            }

            IsInitialized = true;
            LastInitError = null;
        }
        catch (Exception ex)
        {
            IsInitialized = false;
            LastInitError = ex.InnerException?.Message ?? ex.Message;
            logger.LogError(ex, "Automatic SQL Server initialization failed. Check ConnectionStrings:DefaultConnection in appsettings.json.");
        }
    }

    private static async Task SeedLegalTermsFromJsonAsync(AppDbContext db, string jsonPath, ILogger logger)
    {
        await using var stream = File.OpenRead(jsonPath);
        var items = await JsonSerializer.DeserializeAsync<List<RawTermItem>>(
            stream,
            new JsonSerializerOptions { PropertyNameCaseInsensitive = true });

        if (items is null || items.Count == 0) return;

        var seenKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var entities = new List<LegalTermEntity>(items.Count);
        var now = DateTime.UtcNow;

        foreach (var raw in items)
        {
            var key = Clamp(raw.Id, 100);
            var titleFa = Clamp(raw.TitleFa, 150);
            var defFa = Clamp(raw.DefinitionFa, 2000);
            if (string.IsNullOrEmpty(key) || string.IsNullOrEmpty(titleFa) || string.IsNullOrEmpty(defFa))
                continue;
            if (!seenKeys.Add(key))
                continue;

            var branch = Clamp(string.IsNullOrWhiteSpace(raw.Branch) ? "civil" : raw.Branch.ToLowerInvariant(), 40);
            entities.Add(new LegalTermEntity
            {
                Id = Guid.NewGuid(),
                TermKey = key,
                TitleFa = titleFa,
                TitleEn = Clamp(raw.TitleEn, 150),
                Branch = branch,
                SubBranch = string.IsNullOrWhiteSpace(raw.SubBranch) ? null : Clamp(raw.SubBranch, 100),
                DefinitionFa = defFa,
                LegalBasis = Clamp(raw.LegalBasis, 300),
                ExampleFa = Clamp(raw.ExampleFa, 1500),
                PrecedentFa = string.IsNullOrWhiteSpace(raw.PrecedentFa) ? null : Clamp(raw.PrecedentFa, 800),
                ExamTipFa = string.IsNullOrWhiteSpace(raw.ExamTipFa) ? null : Clamp(raw.ExamTipFa, 600),
                RelatedIdsCsv = Clamp(string.Join(",", raw.RelatedIds ?? Array.Empty<string>()), 400),
                StageTag = Clamp(string.IsNullOrWhiteSpace(raw.StageTag) ? "stage-1" : raw.StageTag, 60),
                UpdatedAtUtc = now
            });
        }

        const int batchSize = 500;
        for (var i = 0; i < entities.Count; i += batchSize)
        {
            var batch = entities.Skip(i).Take(batchSize).ToList();
            db.LegalTerms.AddRange(batch);
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
        }

        logger.LogInformation("Seeded {Count} legal terms into SQL Server.", entities.Count);
    }

    private static string Clamp(string? value, int max)
    {
        if (string.IsNullOrWhiteSpace(value)) return string.Empty;
        var clean = value.Trim();
        return clean.Length <= max ? clean : clean[..max];
    }
}
