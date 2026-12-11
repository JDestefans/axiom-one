import assert from 'node:assert/strict';
import test from 'node:test';
import { extractCandidates, integrationCandidate, pairedAssociation, parseLabCSV, reviewResult } from '../app/bio/model.mjs';

const registry = [{ code: 'glucose', name: 'Glucose', canonical_unit: 'mg/dL', aliases: ['fasting glucose'] }];
const conversions = [{ biomarker_code: 'glucose', input_unit: 'mmol/l', factor: 18.0182 }];
const header = 'name,value,unit,collected_on,reference_low,reference_high\n';

test('CSV supports quoting, skips blank lines and rejects malformed rows', () => {
  const [result] = parseLabCSV('\uFEFF' + header + '"fasting glucose",5,mmol/L,2026-01-15,3,6\r\n');
  assert.equal(result.raw_name, 'fasting glucose');
  assert.equal(parseLabCSV(header + '"A ""quoted"", label",5,mg/dL,2026-01-15,,')[0].raw_name, 'A "quoted", label');
  assert.throws(() => parseLabCSV(header + 'Glucose,5'), /wrong number/);
  assert.throws(() => parseLabCSV(header + '"Glucose'), /unclosed/);
  assert.throws(() => parseLabCSV(header + 'Glucose,5,mg/dL,2026-01-15,,\n'.repeat(101)), /100 results/);
});

test('preview preserves raw values and uses registry normalization and date validation', () => {
  const [row] = parseLabCSV(header + 'FASTING GLUCOSE,5,mmol/L,2026-01-15,3,6');
  const result = reviewResult(row, registry, conversions);
  assert.equal(result.raw_value, 5);
  assert.equal(result.reference_high, 6);
  assert.equal(result.normalized, 90.091);
  assert.throws(() => reviewResult({ ...row, raw_unit: 'oz' }, registry, conversions), /supported source unit/);
  assert.throws(() => reviewResult({ ...row, date: '2026-02-30' }, registry, conversions), /valid collection date/);
});

test('PDF extraction accepts candidate values with a supported name and unit', () => {
  const rows = extractCandidates(['Fasting glucose 5 mmol/L', 'Glucose 10 oz', 'Glucose <3 mg/dL'], registry, conversions, '2026-01-15');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].raw_unit, 'mmol/L');
});

test('associations pair dates, average repeats, and avoid coefficients without enough variation', () => {
  const samples = [1,2,3].map(day => ({ observed_at: `2026-01-0${day}T00:00:00Z`, canonical_value: day }));
  const contexts = [1,2,3].map(day => ({ date: `2026-01-0${day}`, hours: day * 2 }));
  assert.deepEqual(pairedAssociation(samples.slice(0, 2), contexts, 'hours'), { count: 2, correlation: null });
  assert.deepEqual(pairedAssociation(samples, contexts, 'hours'), { count: 3, correlation: 1 });
  assert.equal(pairedAssociation(samples, contexts.map(row => ({ ...row, hours: 6 })), 'hours').correlation, null);
});

test('future connector adapters produce inert candidates with source identifiers', () => {
  const candidate = integrationCandidate({ provider: 'example', externalId: 'evt-1', collectedOn: '2026-01-15', name: 'Glucose', value: 0, unit: 'mg/dL' });
  assert.equal(candidate.externalId, 'evt-1');
  assert.equal(candidate.row.raw_value, '0');
  assert.throws(() => integrationCandidate({ provider: 'example' }), /source identifier/);
});
