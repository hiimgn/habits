import assert from 'node:assert/strict';
import test from 'node:test';
import { SEED_UPDATED_AT, restampUntouchedSeeds } from './seedSync';

const seed = '2026-12-01T00:00:00.000Z';
const edited = '2026-12-05T00:00:00.000Z';

test('restamps only untouched demo records', () => {
  const result = restampUntouchedSeeds(
    [
      { id: 'demo-a', createdAt: seed, updatedAt: seed },
      { id: 'demo-b', createdAt: seed, updatedAt: edited },
      { id: 'mine', createdAt: seed, updatedAt: seed },
    ],
    [
      { id: 'demo-entry-1', updatedAt: seed },
      { id: 'demo-entry-2', updatedAt: edited },
      { id: 'mine-entry', updatedAt: seed },
    ],
  );
  assert.deepEqual(result.habits.map((h) => h.id), ['demo-a']);
  assert.deepEqual(result.entries.map((e) => e.id), ['demo-entry-1']);
  assert.equal(result.habits[0].updatedAt, SEED_UPDATED_AT);
});
