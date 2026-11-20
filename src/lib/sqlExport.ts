import { LegalTerm } from '../types/legal';

const VALID_BRANCHES = new Set(['civil', 'criminal', 'commercial', 'procedure', 'public']);

function clamp(value: string | undefined | null, maxLen: number): string {
  if (!value) return '';
  const cleaned = value.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  return cleaned.length <= maxLen ? cleaned : cleaned.slice(0, maxLen);
}

function sqlNVarChar(value: string | undefined | null, maxLen: number, nullable = false): string {
  const clamped = clamp(value, maxLen);
  if (!clamped && nullable) return 'NULL';
  // Escape single quotes for T-SQL and preserve newlines cleanly
  const escaped = clamped.replace(/'/g, "''");
  return `N'${escaped}'`;
}

/**
 * Generates an idempotent, SSMS-ready Microsoft SQL Server T-SQL seed script
 * for [dbo].[LegalTerms] using batched MERGE statements (200 rows per batch).
 * Compatible with SQL Server 2016 / 2019 / 2022 / Express.
 */
export function generateLegalTermsSqlScript(terms: LegalTerm[], databaseName = 'LegalTerminologyDb'): string {
  const lines: string[] = [];
  const nowIso = new Date().toISOString();

  // Deduplicate by clamped TermKey (case-insensitive for SQL Server Persian_100_CI_AI unique index)
  const seenKeys = new Set<string>();
  const uniqueTerms: Array<{ term: LegalTerm; key: string }> = [];
  for (const term of terms) {
    const rawKey = clamp(term.id, 100);
    if (!rawKey) continue;
    const normalizedKey = rawKey.toLowerCase();
    if (seenKeys.has(normalizedKey)) continue;
    seenKeys.add(normalizedKey);
    uniqueTerms.push({ term, key: rawKey });
  }

  lines.push('-- ============================================================================');
  lines.push('-- Legal Terminology & AI Legal Workbench — SQL Server Terms Import Script');
  lines.push(`-- Total Unique Legal Terms: ${uniqueTerms.length}`);
  lines.push(`-- Generated At (UTC): ${nowIso}`);
  lines.push('-- Idempotent MERGE (safe to run multiple times in SSMS without duplicates)');
  lines.push('-- Prerequisite: Run SqlServerInit.sql first to create database & tables.');
  lines.push('-- ============================================================================');
  lines.push('');
  lines.push(`USE [${databaseName}];`);
  lines.push('GO');
  lines.push('SET NOCOUNT ON;');
  lines.push('SET XACT_ABORT ON;');
  lines.push('GO');
  lines.push('');

  const batchSize = 200;
  const totalBatches = Math.ceil(uniqueTerms.length / batchSize);

  for (let b = 0; b < totalBatches; b++) {
    const start = b * batchSize;
    const batch = uniqueTerms.slice(start, start + batchSize);
    lines.push(`-- Batch ${b + 1} / ${totalBatches} (Rows ${start + 1}..${start + batch.length})`);
    lines.push('BEGIN TRANSACTION;');
    lines.push('MERGE [dbo].[LegalTerms] AS [Target]');
    lines.push('USING (VALUES');

    batch.forEach(({ term, key }, idx) => {
      const branch = VALID_BRANCHES.has(term.branch) ? term.branch : 'civil';
      const relatedCsv = Array.isArray(term.relatedIds) ? term.relatedIds.filter(Boolean).join(',') : '';
      const stageTag = clamp(term.stageTag, 60) || 'stage-1';

      const rowValues = [
        sqlNVarChar(key, 100, false),
        sqlNVarChar(term.titleFa || 'اصطلاح حقوقی', 150, false),
        sqlNVarChar(term.titleEn || '', 150, false),
        sqlNVarChar(branch, 40, false),
        sqlNVarChar(term.subBranch, 100, true),
        sqlNVarChar(term.definitionFa || 'تعریف حقوقی', 2000, false),
        sqlNVarChar(term.legalBasis || '', 300, false),
        sqlNVarChar(term.exampleFa || '', 1500, false),
        sqlNVarChar(term.precedentFa, 800, true),
        sqlNVarChar(term.examTipFa, 600, true),
        sqlNVarChar(relatedCsv, 400, false),
        sqlNVarChar(stageTag, 60, false),
      ].join(', ');

      const suffix = idx < batch.length - 1 ? ',' : '';
      lines.push(`  (${rowValues})${suffix}`);
    });

    lines.push(') AS [Source] ([TermKey], [TitleFa], [TitleEn], [Branch], [SubBranch], [DefinitionFa], [LegalBasis], [ExampleFa], [PrecedentFa], [ExamTipFa], [RelatedIdsCsv], [StageTag])');
    lines.push('ON [Target].[TermKey] = [Source].[TermKey]');
    lines.push('WHEN MATCHED THEN');
    lines.push('  UPDATE SET');
    lines.push('    [TitleFa] = [Source].[TitleFa],');
    lines.push('    [TitleEn] = [Source].[TitleEn],');
    lines.push('    [Branch] = [Source].[Branch],');
    lines.push('    [SubBranch] = [Source].[SubBranch],');
    lines.push('    [DefinitionFa] = [Source].[DefinitionFa],');
    lines.push('    [LegalBasis] = [Source].[LegalBasis],');
    lines.push('    [ExampleFa] = [Source].[ExampleFa],');
    lines.push('    [PrecedentFa] = [Source].[PrecedentFa],');
    lines.push('    [ExamTipFa] = [Source].[ExamTipFa],');
    lines.push('    [RelatedIdsCsv] = [Source].[RelatedIdsCsv],');
    lines.push('    [StageTag] = [Source].[StageTag],');
    lines.push('    [UpdatedAtUtc] = SYSUTCDATETIME()');
    lines.push('WHEN NOT MATCHED BY TARGET THEN');
    lines.push('  INSERT ([Id], [TermKey], [TitleFa], [TitleEn], [Branch], [SubBranch], [DefinitionFa], [LegalBasis], [ExampleFa], [PrecedentFa], [ExamTipFa], [RelatedIdsCsv], [StageTag], [UpdatedAtUtc])');
    lines.push('  VALUES (NEWID(), [Source].[TermKey], [Source].[TitleFa], [Source].[TitleEn], [Source].[Branch], [Source].[SubBranch], [Source].[DefinitionFa], [Source].[LegalBasis], [Source].[ExampleFa], [Source].[PrecedentFa], [Source].[ExamTipFa], [Source].[RelatedIdsCsv], [Source].[StageTag], SYSUTCDATETIME());');
    lines.push('COMMIT TRANSACTION;');
    lines.push('GO');
    lines.push('');
  }

  lines.push("PRINT N'درون‌ریزی واژگان حقوقی با موفقیت تکمیل شد.';");
  lines.push('SELECT COUNT(*) AS [TotalLegalTermsInSqlServer] FROM [dbo].[LegalTerms];');
  lines.push('GO');
  lines.push('');

  return lines.join('\r\n');
}

function triggerFileDownload(content: string, filename: string, mimeType: string) {
  // Include UTF-8 BOM (\uFEFF) so SSMS & Windows Excel/Notepad display Persian characters properly
  const blob = new Blob(['\uFEFF', content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadLegalTermsSql(terms: LegalTerm[]): number {
  const script = generateLegalTermsSqlScript(terms);
  triggerFileDownload(script, 'SeedLegalTerms_SqlServer.sql', 'application/sql');
  return terms.length;
}

export function downloadLegalTermsJson(terms: LegalTerm[]): number {
  const json = JSON.stringify(terms, null, 2);
  triggerFileDownload(json, 'LegalTerms_Export.json', 'application/json');
  return terms.length;
}
