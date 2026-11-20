import fs from 'node:fs';
import path from 'node:path';
import { LEGAL_TERMS } from '../src/data/legalTerms';
import { generateLegalTermsSqlScript } from '../src/lib/sqlExport';

const outDir = path.resolve(process.cwd(), 'aspnet-backend', 'Database');
fs.mkdirSync(outDir, { recursive: true });

const sqlPath = path.join(outDir, 'SeedLegalTerms.sql');
const jsonPath = path.join(outDir, 'LegalTerms.json');

const sqlContent = generateLegalTermsSqlScript(LEGAL_TERMS);
// Write with UTF-8 BOM so SQL Server Management Studio (SSMS) detects UTF-8 Persian strings automatically
fs.writeFileSync(sqlPath, `\uFEFF${sqlContent}`, 'utf8');
fs.writeFileSync(jsonPath, `\uFEFF${JSON.stringify(LEGAL_TERMS, null, 2)}`, 'utf8');

const sqlSizeMb = (Buffer.byteLength(sqlContent, 'utf8') / (1024 * 1024)).toFixed(2);
const jsonSizeMb = (fs.statSync(jsonPath).size / (1024 * 1024)).toFixed(2);

console.log(`Exported ${LEGAL_TERMS.length} legal terms successfully:`);
console.log(` - SQL Server script: ${sqlPath} (${sqlSizeMb} MB)`);
console.log(` - JSON backup:       ${jsonPath} (${jsonSizeMb} MB)`);
