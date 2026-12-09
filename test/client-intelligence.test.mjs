import assert from 'node:assert/strict';
import test from 'node:test';
import { domains, localDate, mondayOf, nextIntakeStep, summarizeRatings } from '../app/intelligence/model.mjs';

test('optimization has twelve transparent, equally weighted domains', () => {
  assert.equal(new Set(domains).size, 12);
  assert.deepEqual(summarizeRatings([1, 1, ...Array(10).fill(4)]), {
    mean: '3.5', lowest: ['Sleep', 'Energy'],
  });
  for (const invalid of [[1], [0, ...Array(11).fill(3)], [2.5, ...Array(11).fill(3)]]) {
    assert.throws(() => summarizeRatings(invalid), /each domain/);
  }
});

test('interview only selects approved unanswered prompts', () => {
  assert.equal(nextIntakeStep({}).key, 'priorities');
  assert.equal(nextIntakeStep({ priorities: 'Test' }, () => 'support').key, 'support');
  assert.equal(nextIntakeStep({ priorities: 'Test' }, () => 'diagnosis').key, 'routines');
  assert.equal(nextIntakeStep({ priorities: 'Test', routines: 'Test', barriers: 'Test', support: '' }), null);
});

test('check-in week follows the local Monday across month and year boundaries', () => {
  assert.equal(localDate(new Date(2027, 0, 3, 12)), '2027-01-03');
  assert.equal(mondayOf(new Date(2027, 0, 3, 12)), '2026-12-28');
  assert.equal(mondayOf(new Date(2027, 0, 4, 12)), '2027-01-04');
});
