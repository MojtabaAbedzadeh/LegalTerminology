using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using System.Text.Json;
using LegalTerminology.Api.Data;
using LegalTerminology.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

// 1. Microsoft SQL Server (EF Core)
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection")));

// 2. AES-256-GCM Secret Vault & Multi-Provider AI Engine (Iranian + Foreign)
builder.Services.AddSingleton<SecretCryptoService>();
builder.Services.AddHttpClient<AiProviderEngine>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(65);
});
builder.Services.AddHttpClient<GeminiLegalService>();

// 3. JWT Bearer Authentication
var jwtSigningKey = RequireSecret(builder.Configuration, "Jwt:SigningKey");
var vaultKey = RequireSecret(builder.Configuration, "AiSecurity:EncryptionKey");
if (string.Equals(jwtSigningKey, vaultKey, StringComparison.Ordinal))
    throw new InvalidOperationException("JWT and vault secrets must be independent.");

static string RequireSecret(IConfiguration configuration, string name)
{
    var value = configuration[name];
    if (string.IsNullOrWhiteSpace(value) || Encoding.UTF8.GetByteCount(value) < 32 ||
        value.Contains("REPLACE_WITH", StringComparison.OrdinalIgnoreCase) ||
        value.Contains("change-in-prod", StringComparison.OrdinalIgnoreCase))
        throw new InvalidOperationException($"Configure a strong random secret for {name}.");
    return value;
}

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = builder.Configuration["Jwt:Issuer"],
            ValidAudience = builder.Configuration["Jwt:Audience"],
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSigningKey))
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("AuthPerIp", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            }));
});

builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    });

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

// 4. CORS (for local Vite dev or separate frontend origin)
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendPolicy", policy =>
    {
        if (allowedOrigins.Length > 0)
        {
            policy.WithOrigins(allowedOrigins)
                .AllowAnyHeader()
                .AllowAnyMethod();
        }

    });
});

var app = builder.Build();

// Ensure SQL Server database, schema & 4,520 legal terms exist on first run
await DatabaseInitializer.InitializeAsync(app);

// Global JSON error handler for /api/* routes so UI displays exact SQL / server diagnostics
app.UseExceptionHandler(errorApp =>
{
    errorApp.Run(async context =>
    {
        if (!context.Request.Path.StartsWithSegments("/api"))
        {
            context.Response.StatusCode = StatusCodes.Status500InternalServerError;
            return;
        }

        var feature = context.Features.Get<IExceptionHandlerPathFeature>();
        var ex = feature?.Error;
        var rootEx = ex?.GetBaseException() ?? ex;

        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        context.Response.ContentType = "application/json; charset=utf-8";

        string userMessage;
        if (rootEx is SqlException sqlEx)
        {
            userMessage = app.Environment.IsDevelopment()
                ? $"خطای اتصال به SQL Server (کد {sqlEx.Number}): {sqlEx.Message} — مقدار DefaultConnection در appsettings.json را بررسی کنید."
                : "خطا در ارتباط با پایگاه داده SQL Server. لطفاً تنظیمات سرور را بررسی کنید.";
        }
        else
        {
            userMessage = app.Environment.IsDevelopment() && rootEx is not null
                ? $"خطای سرور: {rootEx.Message}"
                : "خطای داخلی سرور رخ داد. لطفاً دوباره تلاش کنید.";
        }

        await context.Response.WriteAsJsonAsync(new
        {
            error = userMessage,
            detail = app.Environment.IsDevelopment() ? rootEx?.ToString() : null
        });
    });
});

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
else
{
    app.UseHttpsRedirection();
}

app.UseRouting();
app.UseCors("FrontendPolicy");

// 5. Serve React + Vite PWA Static Assets from wwwroot/ (Single-Site IIS Deployment)
var contentTypeProvider = new FileExtensionContentTypeProvider();
contentTypeProvider.Mappings[".webmanifest"] = "application/manifest+json";
contentTypeProvider.Mappings[".wasm"] = "application/wasm";

app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    ContentTypeProvider = contentTypeProvider
});

app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/api/health", async (AppDbContext db, IWebHostEnvironment env) =>
{
    var dbConnected = false;
    int? usersCount = null;
    int? termsCount = null;
    string? dbError = DatabaseInitializer.LastInitError;

    try
    {
        dbConnected = await db.Database.CanConnectAsync();
        if (dbConnected && env.IsDevelopment())
        {
            usersCount = await db.Users.CountAsync();
            termsCount = await db.LegalTerms.CountAsync();
            dbError = null;
        }
    }
    catch (Exception ex)
    {
        dbError = env.IsDevelopment() ? ex.GetBaseException().Message : "Database connection failed.";
    }

    return Results.Ok(new
    {
        ok = dbConnected,
        runtime = "aspnet-core-8",
        database = "sql-server",
        databaseConnected = dbConnected,
        usersCount,
        termsCount,
        databaseError = env.IsDevelopment() ? dbError : null
    });
});

app.MapControllers();

// SPA Client-Side Routing Fallback (excludes /api/*)
app.MapFallbackToFile("index.html");

app.Run();
