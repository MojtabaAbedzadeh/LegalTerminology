using LegalTerminology.Api.Data;
using LegalTerminology.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LegalTerminology.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class GlossaryController : ControllerBase
{
    private readonly AppDbContext _db;

    public GlossaryController(AppDbContext db)
    {
        _db = db;
    }

    public record LegalTermDto(
        string Id,
        string TitleFa,
        string TitleEn,
        string Branch,
        string? SubBranch,
        string DefinitionFa,
        string LegalBasis,
        string ExampleFa,
        string? PrecedentFa,
        string? ExamTipFa,
        string[] RelatedIds,
        string? StageTag);

    [HttpGet]
    public async Task<IActionResult> GetTerms(
        [FromQuery] string? search = null,
        [FromQuery] string? branch = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 100)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 500);

        var query = _db.LegalTerms.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(branch) && !string.Equals(branch, "all", StringComparison.OrdinalIgnoreCase))
        {
            var b = branch.Trim().ToLowerInvariant();
            query = query.Where(t => t.Branch == b);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            query = query.Where(t =>
                t.TitleFa.Contains(s) ||
                t.TitleEn.Contains(s) ||
                t.DefinitionFa.Contains(s) ||
                t.LegalBasis.Contains(s));
        }

        var total = await query.CountAsync();
        var items = await query
            .OrderBy(t => t.TitleFa)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        var dtoList = items.Select(t => new LegalTermDto(
            t.TermKey,
            t.TitleFa,
            t.TitleEn,
            t.Branch,
            t.SubBranch,
            t.DefinitionFa,
            t.LegalBasis,
            t.ExampleFa,
            t.PrecedentFa,
            t.ExamTipFa,
            string.IsNullOrWhiteSpace(t.RelatedIdsCsv)
                ? Array.Empty<string>()
                : t.RelatedIdsCsv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries),
            t.StageTag
        ));

        return Ok(new { total, page, pageSize, items = dtoList });
    }

    [Authorize(Roles = "Admin")]
    [HttpPost]
    public async Task<IActionResult> UpsertSingleTerm([FromBody] LegalTermDto req)
    {
        if (string.IsNullOrWhiteSpace(req.Id) || string.IsNullOrWhiteSpace(req.TitleFa) || string.IsNullOrWhiteSpace(req.DefinitionFa))
        {
            return BadRequest(new { message = "شناسه، عنوان فارسی و تعریف حقوقی الزامی است." });
        }

        var key = req.Id.Trim()[..Math.Min(100, req.Id.Trim().Length)];
        var existing = await _db.LegalTerms.FirstOrDefaultAsync(t => t.TermKey == key);

        if (existing is null)
        {
            existing = new LegalTermEntity { TermKey = key };
            _db.LegalTerms.Add(existing);
        }

        ApplyDto(existing, req);
        await _db.SaveChangesAsync();

        return Ok(new { message = "واژه با موفقیت در SQL Server ذخیره شد.", termKey = existing.TermKey });
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("bulk-import")]
    public async Task<IActionResult> BulkImport([FromBody] List<LegalTermDto> terms)
    {
        if (terms is null || terms.Count == 0)
        {
            return BadRequest(new { message = "لیست واژگان خالی است." });
        }

        var valid = terms
            .Where(t => !string.IsNullOrWhiteSpace(t.Id) && !string.IsNullOrWhiteSpace(t.TitleFa) && !string.IsNullOrWhiteSpace(t.DefinitionFa))
            .Take(1000)
            .ToList();

        var keys = valid.Select(v => v.Id.Trim()[..Math.Min(100, v.Id.Trim().Length)]).Distinct().ToList();
        var existingMap = await _db.LegalTerms
            .Where(t => keys.Contains(t.TermKey))
            .ToDictionaryAsync(t => t.TermKey);

        int inserted = 0;
        int updated = 0;

        foreach (var item in valid)
        {
            var key = item.Id.Trim()[..Math.Min(100, item.Id.Trim().Length)];
            if (!existingMap.TryGetValue(key, out var entity))
            {
                entity = new LegalTermEntity { TermKey = key };
                _db.LegalTerms.Add(entity);
                existingMap[key] = entity;
                inserted++;
            }
            else
            {
                updated++;
            }
            ApplyDto(entity, item);
        }

        await _db.SaveChangesAsync();
        return Ok(new { inserted, updated, totalProcessed = valid.Count });
    }

    [Authorize(Roles = "Admin")]
    [HttpDelete("{termKey}")]
    public async Task<IActionResult> DeleteTerm(string termKey)
    {
        var entity = await _db.LegalTerms.FirstOrDefaultAsync(t => t.TermKey == termKey);
        if (entity is null) return NotFound();

        _db.LegalTerms.Remove(entity);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    private static void ApplyDto(LegalTermEntity entity, LegalTermDto dto)
    {
        static string Clamp(string? v, int max) =>
            string.IsNullOrWhiteSpace(v) ? string.Empty : (v.Trim().Length <= max ? v.Trim() : v.Trim()[..max]);

        entity.TitleFa = Clamp(dto.TitleFa, 150);
        entity.TitleEn = Clamp(dto.TitleEn, 150);
        entity.Branch = Clamp(string.IsNullOrWhiteSpace(dto.Branch) ? "civil" : dto.Branch.ToLowerInvariant(), 40);
        entity.SubBranch = string.IsNullOrWhiteSpace(dto.SubBranch) ? null : Clamp(dto.SubBranch, 100);
        entity.DefinitionFa = Clamp(dto.DefinitionFa, 2000);
        entity.LegalBasis = Clamp(dto.LegalBasis, 300);
        entity.ExampleFa = Clamp(dto.ExampleFa, 1500);
        entity.PrecedentFa = string.IsNullOrWhiteSpace(dto.PrecedentFa) ? null : Clamp(dto.PrecedentFa, 800);
        entity.ExamTipFa = string.IsNullOrWhiteSpace(dto.ExamTipFa) ? null : Clamp(dto.ExamTipFa, 600);
        entity.RelatedIdsCsv = Clamp(string.Join(",", dto.RelatedIds ?? Array.Empty<string>()), 400);
        entity.StageTag = Clamp(string.IsNullOrWhiteSpace(dto.StageTag) ? "stage-1" : dto.StageTag, 60);
        entity.UpdatedAtUtc = DateTime.UtcNow;
    }
}
