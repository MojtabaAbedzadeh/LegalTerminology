import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LEGAL_TERMS } from '../src/data/legalTerms';

// This is the known technical debt at the start of the data-cleanup phase.
// Reduce the baseline only after reviewing and correcting the references.
const MAX_UNRESOLVED_REFERENCES = 712;
const MIN_TERM_COUNT = 4520;
const branches = new Set(['civil', 'criminal', 'commercial', 'procedure', 'public']);
const required = ['id', 'titleFa', 'titleEn', 'definitionFa', 'legalBasis', 'exampleFa'] as const;

const backup = JSON.parse(fs.readFileSync(
  new URL('../aspnet-backend/Database/LegalTerms.json', import.meta.url), 'utf8'
).replace(/^\uFEFF/, ''));

// Export must not silently drift from the actual source used by the app.
assert.deepEqual(backup, LEGAL_TERMS, 'JSON database snapshot differs from frontend; run npm run export:sql and review the diff');
assert.ok(LEGAL_TERMS.length >= MIN_TERM_COUNT, 'Legal term count unexpectedly decreased');

const ids = new Set<string>();
for (const term of LEGAL_TERMS) {
  for (const field of required) {
    assert.ok(typeof term[field] === 'string' && term[field].trim(), 'Missing required field: ' + field + ' in ' + term.id);
  }
  assert.ok(branches.has(term.branch), 'Invalid branch: ' + term.id);
  const normalized = term.id.trim().toLowerCase();
  assert.ok(term.id === term.id.trim() && normalized.length <= 100, 'Invalid term ID: ' + term.id);
  assert.ok(!ids.has(normalized), 'Duplicate term ID: ' + term.id);
  ids.add(normalized);
}
const exactIds = new Set(LEGAL_TERMS.map(term => term.id));
const missing: { source: string; target: string }[] = [];
for (const term of LEGAL_TERMS) {
  assert.ok(Array.isArray(term.relatedIds), 'Invalid relatedIds: ' + term.id);
  assert.equal(new Set(term.relatedIds).size, term.relatedIds.length, 'Duplicate reference: ' + term.id);
  assert.ok(!term.relatedIds.includes(term.id), 'Self-reference: ' + term.id);
  assert.ok(term.relatedIds.join(',').length <= 400, 'Related IDs exceed SQL column length: ' + term.id);
  for (const target of term.relatedIds) {
    assert.ok(typeof target === 'string' && target.trim() === target && target.length > 0, 'Invalid related ID: ' + term.id);
    if (!exactIds.has(target)) missing.push({ source: term.id, target });
  }
}
if (process.argv.includes('--report')) console.log(JSON.stringify(missing, null, 2));
console.log('Validated ' + LEGAL_TERMS.length + ' terms; unresolved references: ' + missing.length);
assert.ok(missing.length <= (process.argv.includes('--strict') ? 0 : MAX_UNRESOLVED_REFERENCES),
  'Unresolved legal references exceed the allowed baseline');
if (missing.length > 0) console.warn('Known data debt remains; run npm run validate:terms -- --report to review.');
