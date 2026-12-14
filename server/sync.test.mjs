import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createHabitsServer } from './index.mjs';

function makeTempDbPath(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'habits-sync-test-'));
  return { dir, dbPath: path.join(dir, `${name}.sqlite`) };
}

test('health endpoint reports server ok and optional PIN requirement', async () => {
  const { dir, dbPath } = makeTempDbPath('health');
  const srv = createHabitsServer({ port: 0, host: '127.0.0.1', dbPath, syncPin: '' });
  const { port } = await srv.start();

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.pinRequired, false);
  } finally {
    await srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('two-way sync merges offline phone and PC entries without overwriting and respects sinceSeq', async () => {
  const { dir, dbPath } = makeTempDbPath('merge');
  const srv = createHabitsServer({ port: 0, host: '127.0.0.1', dbPath, syncPin: '' });
  const { port } = await srv.start();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const habit = {
      id: 'h-study',
      name: 'Học bài',
      type: 'timer',
      section: 'daily',
      target: 90,
      unit: 'min',
      weeklyDays: [0, 1, 2, 3, 4, 5, 6],
      quitStartedAt: null,
      sortOrder: 0,
      archived: false,
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
      deletedAt: null,
    };

    const phoneEntry = {
      id: 'e-phone-30',
      habitId: 'h-study',
      dateKey: '2026-12-06',
      kind: 'progress',
      value: 30,
      note: 'Học sáng trên giảng đường',
      occurredAt: '2026-12-06T09:00:00.000Z',
      updatedAt: '2026-12-06T09:00:00.000Z',
      deletedAt: null,
    };

    const pcEntry = {
      id: 'e-pc-60',
      habitId: 'h-study',
      dateKey: '2026-12-06',
      kind: 'progress',
      value: 60,
      note: 'Ôn bài buổi tối trên laptop',
      occurredAt: '2026-12-06T20:00:00.000Z',
      updatedAt: '2026-12-06T20:00:00.000Z',
      deletedAt: null,
    };

    // Phone syncs first while PC is still offline.
    const r1 = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sinceSeq: 0, habits: [habit], entries: [phoneEntry] }),
    });
    assert.equal(r1.status, 200);
    const d1 = await r1.json();
    assert.equal(d1.serverSeq, 2);
    assert.equal(d1.habits.length, 1);
    assert.equal(d1.entries.length, 1);

    // PC syncs later from sinceSeq: 0 with its own offline entry.
    const r2 = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sinceSeq: 0, habits: [], entries: [pcEntry] }),
    });
    assert.equal(r2.status, 200);
    const d2 = await r2.json();
    assert.equal(d2.serverSeq, 3);
    assert.equal(d2.entries.length, 2);
    const totalMinutes = d2.entries.reduce((sum, e) => sum + e.value, 0);
    assert.equal(totalMinutes, 90);

    // Phone syncs incrementally using sinceSeq: 2 -> receives only pcEntry.
    const r3 = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sinceSeq: d1.serverSeq, habits: [], entries: [] }),
    });
    const d3 = await r3.json();
    assert.equal(d3.habits.length, 0);
    assert.equal(d3.entries.length, 1);
    assert.equal(d3.entries[0].id, 'e-pc-60');

    // Soft-delete propagates cleanly when updatedAt is newer.
    const deletedHabit = {
      ...habit,
      updatedAt: '2026-12-06T21:00:00.000Z',
      deletedAt: '2026-12-06T21:00:00.000Z',
    };
    const r4 = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sinceSeq: d3.serverSeq, habits: [deletedHabit], entries: [] }),
    });
    const d4 = await r4.json();
    assert.equal(d4.habits.length, 1);
    assert.equal(d4.habits[0].deletedAt, '2026-12-06T21:00:00.000Z');
  } finally {
    await srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SYNC_PIN blocks unauthorized LAN clients with 401 and allows matching header', async () => {
  const { dir, dbPath } = makeTempDbPath('pin');
  const srv = createHabitsServer({ port: 0, host: '127.0.0.1', dbPath, syncPin: '1606' });
  const { port } = await srv.start();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const health = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.equal(health.pinRequired, true);
    assert.equal('pinValid' in health, false);

    const noPinRes = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sinceSeq: 0, habits: [], entries: [] }),
    });
    assert.equal(noPinRes.status, 401);

    const wrongPinRes = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-sync-pin': '9999' },
      body: JSON.stringify({ sinceSeq: 0, habits: [], entries: [] }),
    });
    assert.equal(wrongPinRes.status, 401);

    const goodPinRes = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-sync-pin': '1606' },
      body: JSON.stringify({ sinceSeq: 0, habits: [], entries: [] }),
    });
    assert.equal(goodPinRes.status, 200);
    const data = await goodPinRes.json();
    assert.equal(data.ok, true);
  } finally {
    await srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('OMV sync preserves Weight habit goal fields, new measure timestamp/note, and legacy measure records', async () => {
  const { dir, dbPath } = makeTempDbPath('weight-sync');
  const srv = createHabitsServer({ port: 0, host: '127.0.0.1', dbPath, syncPin: '' });
  const { port } = await srv.start();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const weightHabit = {
      id: 'h-weight',
      name: 'Cân nặng',
      type: 'weight',
      section: 'other',
      target: 0,
      unit: 'kg',
      weeklyDays: [0, 1, 2, 3, 4, 5, 6],
      goalPeriod: 'week',
      weightGoalEnabled: true,
      weightGoalKg: 62.5,
      quitStartedAt: null,
      sortOrder: 0,
      archived: false,
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-09T08:00:00.000Z',
      deletedAt: null,
    };

    const newWeightEntry = {
      id: 'w-new-1',
      habitId: 'h-weight',
      dateKey: '2026-12-09',
      kind: 'measure',
      value: 63.4,
      timestamp: '2026-12-09T07:15:00.000Z',
      note: 'Sau ngủ dậy',
      occurredAt: '2026-12-09T07:15:00.000Z',
      updatedAt: '2026-12-09T07:16:00.000Z',
      deletedAt: null,
    };

    const legacyWeightEntry = {
      id: 'w-legacy-1',
      habitId: 'h-weight',
      dateKey: '2026-12-05',
      kind: 'measure',
      value: 64.1,
      occurredAt: '2026-12-05T12:00:00.000Z',
      updatedAt: '2026-12-05T12:00:00.000Z',
      deletedAt: null,
    };

    // Device A pushes Weight habit + new-format entry
    const pushA = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sinceSeq: 0, habits: [weightHabit], entries: [newWeightEntry] }),
    });
    assert.equal(pushA.status, 200);
    const dA = await pushA.json();
    assert.equal(dA.habits[0].goalPeriod, 'week');
    assert.equal(dA.habits[0].weightGoalEnabled, true);
    assert.equal(dA.habits[0].weightGoalKg, 62.5);
    assert.equal(dA.entries[0].timestamp, '2026-12-09T07:15:00.000Z');
    assert.equal(dA.entries[0].note, 'Sau ngủ dậy');

    // Device B pushes a legacy v1 Weight entry without timestamp/note fields
    const pushB = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sinceSeq: 0, habits: [], entries: [legacyWeightEntry] }),
    });
    assert.equal(pushB.status, 200);
    const dB = await pushB.json();
    assert.equal(dB.entries.length, 2);

    // Device A incremental pull receives legacyWeightEntry intact
    const pullA = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sinceSeq: dA.serverSeq, habits: [], entries: [] }),
    });
    assert.equal(pullA.status, 200);
    const pulled = await pullA.json();
    assert.equal(pulled.entries.length, 1);
    assert.equal(pulled.entries[0].id, 'w-legacy-1');
    assert.equal(pulled.entries[0].value, 64.1);

    // /api/export preserves all Weight habit fields and both entries
    const expRes = await fetch(`${baseUrl}/api/export`);
    assert.equal(expRes.status, 200);
    const expJson = await expRes.json();
    assert.equal(expJson.habits[0].weightGoalKg, 62.5);
    assert.equal(expJson.entries.length, 2);
  } finally {
    await srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('OMV sync preserves Mood moodFactors, 0-100 scale entries, factorIds, and legacy 1..5 entries', async () => {
  const { dir, dbPath } = makeTempDbPath('mood-sync');
  const srv = createHabitsServer({ port: 0, host: '127.0.0.1', dbPath, syncPin: '' });
  const { port } = await srv.start();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const moodHabit = {
      id: 'h-mood',
      name: 'Tâm trạng',
      type: 'mood',
      section: 'other',
      target: 100,
      unit: '',
      weeklyDays: [0, 1, 2, 3, 4, 5, 6],
      goalPeriod: 'day',
      moodFactors: [
        { id: 'cf_coffee', label: 'Cà phê sáng' },
        { id: 'cf_walk', label: 'Đi dạo' },
      ],
      quitStartedAt: null,
      sortOrder: 0,
      archived: false,
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-09T08:00:00.000Z',
      deletedAt: null,
    };

    const newMoodEntry = {
      id: 'm-new-1',
      habitId: 'h-mood',
      dateKey: '2026-12-09',
      kind: 'measure',
      value: 78,
      valueScale: 100,
      factorIds: ['sleep', 'cf_coffee'],
      timestamp: '2026-12-09T09:15:00.000Z',
      occurredAt: '2026-12-09T09:15:00.000Z',
      note: 'Ngủ sâu, uống cà phê',
      updatedAt: '2026-12-09T09:16:00.000Z',
      deletedAt: null,
    };

    const legacyMoodEntry = {
      id: 'm-legacy-1',
      habitId: 'h-mood',
      dateKey: '2026-12-04',
      kind: 'measure',
      value: 4,
      occurredAt: '2026-12-04T19:00:00.000Z',
      updatedAt: '2026-12-04T19:00:00.000Z',
      deletedAt: null,
    };

    // Device A pushes Mood habit + new 0–100 entry
    const pushA = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sinceSeq: 0, habits: [moodHabit], entries: [newMoodEntry] }),
    });
    assert.equal(pushA.status, 200);
    const dA = await pushA.json();
    assert.equal(dA.habits[0].moodFactors.length, 2);
    assert.equal(dA.habits[0].moodFactors[0].label, 'Cà phê sáng');
    assert.equal(dA.entries[0].value, 78);
    assert.equal(dA.entries[0].valueScale, 100);
    assert.deepEqual(dA.entries[0].factorIds, ['sleep', 'cf_coffee']);

    // Device B pushes a legacy 1..5 Mood entry without valueScale
    const pushB = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sinceSeq: 0, habits: [], entries: [legacyMoodEntry] }),
    });
    assert.equal(pushB.status, 200);
    const dB = await pushB.json();
    assert.equal(dB.entries.length, 2);

    // Device A incremental pull receives legacyMoodEntry intact so client normalizer can convert 4 -> 70
    const pullA = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sinceSeq: dA.serverSeq, habits: [], entries: [] }),
    });
    assert.equal(pullA.status, 200);
    const pulled = await pullA.json();
    assert.equal(pulled.entries.length, 1);
    assert.equal(pulled.entries[0].id, 'm-legacy-1');
    assert.equal(pulled.entries[0].value, 4);
    assert.equal(pulled.entries[0].valueScale, undefined);

    // /api/export preserves custom moodFactors and both entries
    const expRes = await fetch(`${baseUrl}/api/export`);
    assert.equal(expRes.status, 200);
    const expJson = await expRes.json();
    assert.equal(expJson.habits[0].moodFactors.length, 2);
    assert.equal(expJson.entries.length, 2);
  } finally {
    await srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('OMV sync persists and exports free-note entries (journal-free-note) without a parent habit row', async () => {
  const { dir, dbPath } = makeTempDbPath('free-note-sync');
  const srv = createHabitsServer({ port: 0, host: '127.0.0.1', dbPath, syncPin: '' });
  const { port } = await srv.start();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const freeNote = {
      id: 'free-note-1',
      habitId: 'journal-free-note',
      dateKey: '2026-12-10',
      kind: 'note',
      value: 0,
      note: 'Ghi chú tự do đồng bộ hai thiết bị',
      hasTime: true,
      occurredAt: '2026-12-10T08:30:00.000Z',
      updatedAt: '2026-12-10T08:30:00.000Z',
      deletedAt: null,
    };

    // Device A pushes free note with zero rows in habits table
    const pushA = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sinceSeq: 0, habits: [], entries: [freeNote] }),
    });
    assert.equal(pushA.status, 200);
    const dA = await pushA.json();
    assert.equal(dA.habits.length, 0);
    assert.equal(dA.entries.length, 1);
    assert.equal(dA.entries[0].habitId, 'journal-free-note');
    assert.equal(dA.entries[0].note, 'Ghi chú tự do đồng bộ hai thiết bị');

    // Device B pulls incrementally from sinceSeq: 0 and receives the free note intact
    const pullB = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sinceSeq: 0, habits: [], entries: [] }),
    });
    assert.equal(pullB.status, 200);
    const dB = await pullB.json();
    assert.equal(dB.habits.length, 0);
    assert.equal(dB.entries.length, 1);
    assert.equal(dB.entries[0].id, 'free-note-1');
    assert.equal(dB.entries[0].habitId, 'journal-free-note');

    // /api/export returns the free note with zero synthetic hidden habits
    const expRes = await fetch(`${baseUrl}/api/export`);
    assert.equal(expRes.status, 200);
    const expJson = await expRes.json();
    assert.equal(expJson.habits.length, 0);
    assert.equal(expJson.entries.length, 1);
    assert.equal(expJson.entries[0].habitId, 'journal-free-note');
  } finally {
    await srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('OMV sync preserves Task priority, note, completedAt, completedDateKey, and legacy tasks', async () => {
  const { dir, dbPath } = makeTempDbPath('task-sync');
  const srv = createHabitsServer({ port: 0, host: '127.0.0.1', dbPath, syncPin: '' });
  const { port } = await srv.start();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const richTask = {
      id: 'task-rich-1',
      name: 'Nộp báo cáo cuối kỳ',
      type: 'task',
      section: 'other',
      target: 1,
      unit: 'task',
      weeklyDays: [0, 1, 2, 3, 4, 5, 6],
      quitStartedAt: null,
      dueDateKey: '2026-12-12',
      priority: 'high',
      note: 'Kiểm tra phụ lục và chữ ký',
      completedAt: '2026-12-11T14:20:00.000Z',
      completedDateKey: '2026-12-11',
      sortOrder: 0,
      archived: false,
      createdAt: '2026-12-10T08:00:00.000Z',
      updatedAt: '2026-12-11T14:20:00.000Z',
      deletedAt: null,
    };

    const legacyTask = {
      id: 'task-legacy-1',
      name: 'Việc cũ chưa có trường mới',
      type: 'task',
      section: 'other',
      target: 1,
      unit: 'task',
      weeklyDays: [0, 1, 2, 3, 4, 5, 6],
      quitStartedAt: null,
      dueDateKey: '2026-12-11',
      sortOrder: 1,
      archived: false,
      createdAt: '2026-12-09T08:00:00.000Z',
      updatedAt: '2026-12-09T08:00:00.000Z',
      deletedAt: null,
    };

    const pushA = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sinceSeq: 0, habits: [richTask, legacyTask], entries: [] }),
    });
    assert.equal(pushA.status, 200);
    const dA = await pushA.json();
    assert.equal(dA.habits.length, 2);

    const pullB = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sinceSeq: 0, habits: [], entries: [] }),
    });
    assert.equal(pullB.status, 200);
    const dB = await pullB.json();
    const pulledRich = dB.habits.find((h) => h.id === 'task-rich-1');
    const pulledLegacy = dB.habits.find((h) => h.id === 'task-legacy-1');

    assert.equal(pulledRich.priority, 'high');
    assert.equal(pulledRich.note, 'Kiểm tra phụ lục và chữ ký');
    assert.equal(pulledRich.completedAt, '2026-12-11T14:20:00.000Z');
    assert.equal(pulledRich.completedDateKey, '2026-12-11');
    assert.equal(pulledLegacy.dueDateKey, '2026-12-11');

    const expRes = await fetch(`${baseUrl}/api/export`);
    assert.equal(expRes.status, 200);
    const expJson = await expRes.json();
    assert.equal(expJson.habits.length, 2);
  } finally {
    await srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});



test('sync reports a stable database id and the sequence before writing', async () => {
  const { dir, dbPath } = makeTempDbPath('server-id');
  const call = async (habits) => {
    const srv = createHabitsServer({ port: 0, host: '127.0.0.1', dbPath, syncPin: '' });
    const { port } = await srv.start();
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sinceSeq: 0, habits, entries: [] }),
      });
      return await res.json();
    } finally {
      await srv.close();
    }
  };
  try {
    const first = await call([{ id: 'h1', updatedAt: '2026-12-01T00:00:00.000Z' }]);
    const second = await call([]);
    assert.ok(first.serverId);
    assert.equal(second.serverId, first.serverId);
    assert.equal(first.baseSeq, 0);
    assert.equal(second.baseSeq, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('POST /api/pin updates OMV SYNC_PIN with scrypt hash and persists across server restarts', async () => {
  const { dir, dbPath } = makeTempDbPath('pin-change');
  let srv = createHabitsServer({ port: 0, host: '127.0.0.1', dbPath, syncPin: 'initPin123' });
  let { port } = await srv.start();
  let baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Wrong currentPin rejected with 401
    const badRes = await fetch(`${baseUrl}/api/pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPin: 'wrong', newPin: 'newStrongPin456' }),
    });
    assert.equal(badRes.status, 401);

    // Valid currentPin updates PIN immediately
    const okRes = await fetch(`${baseUrl}/api/pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPin: 'initPin123', newPin: 'newStrongPin456' }),
    });
    assert.equal(okRes.status, 200);

    // Old env PIN no longer works
    const oldPinSync = await fetch(`${baseUrl}/api/status`, {
      headers: { 'x-sync-pin': 'initPin123' },
    });
    assert.equal(oldPinSync.status, 401);

    // Restart server still passing old env syncPin -> SQLite scrypt PIN still wins
    await srv.close();
    srv = createHabitsServer({ port: 0, host: '127.0.0.1', dbPath, syncPin: 'initPin123' });
    ({ port } = await srv.start());
    baseUrl = `http://127.0.0.1:${port}`;

    const newPinStatus = await fetch(`${baseUrl}/api/status`, {
      headers: { 'x-sync-pin': 'newStrongPin456' },
    });
    assert.equal(newPinStatus.status, 200);
    const statusJson = await newPinStatus.json();
    assert.equal(statusJson.ok, true);
  } finally {
    await srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('POST /api/sync/overwrite backs up prior DB, rotates serverId, and blocks stale zombie pushes with 409', async () => {
  const { dir, dbPath } = makeTempDbPath('overwrite-guard');
  const srv = createHabitsServer({ port: 0, host: '127.0.0.1', dbPath, syncPin: 'secret1234' });
  const { port } = await srv.start();
  const baseUrl = `http://127.0.0.1:${port}`;
  const headers = { 'Content-Type': 'application/json', 'x-sync-pin': 'secret1234' };

  try {
    // Device B populates initial server state
    const initial = await (
      await fetch(`${baseUrl}/api/sync`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sinceSeq: 0,
          habits: [{ id: 'h-old', name: 'Old', updatedAt: '2026-12-01T00:00:00.000Z', deletedAt: null }],
          entries: [],
        }),
      })
    ).json();
    const oldServerId = initial.serverId;

    // First-connect conflict guard triggers 409 when server already has active records
    const firstConnectRes = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        sinceSeq: 0,
        firstConnectCheck: true,
        habits: [{ id: 'h-phone', name: 'Phone', updatedAt: '2026-12-10T00:00:00.000Z', deletedAt: null }],
        entries: [],
      }),
    });
    assert.equal(firstConnectRes.status, 409);

    // Device A chooses to overwrite OMV with its clean local snapshot
    const overwriteRes = await fetch(`${baseUrl}/api/sync/overwrite`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        habits: [{ id: 'h-clean', name: 'Clean', updatedAt: '2026-12-14T00:00:00.000Z', deletedAt: null }],
        entries: [],
      }),
    });
    assert.equal(overwriteRes.status, 200);
    const overwriteJson = await overwriteRes.json();
    assert.notEqual(overwriteJson.serverId, oldServerId);
    assert.ok(overwriteJson.backupFile && overwriteJson.backupFile.endsWith('.json'));
    assert.equal(
      fs.existsSync(path.join(dir, 'backups', overwriteJson.backupFile)),
      true,
    );

    // Stale Device B background auto-sync sends old expectedServerId -> rejected with 409 before writing!
    const zombiePushRes = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        sinceSeq: 1,
        expectedServerId: oldServerId,
        habits: [{ id: 'h-zombie', name: 'Zombie', updatedAt: '2026-12-14T01:00:00.000Z', deletedAt: null }],
        entries: [],
      }),
    });
    assert.equal(zombiePushRes.status, 409);

    // Verify server still strictly contains only 'h-clean'
    const exported = await (await fetch(`${baseUrl}/api/export`, { headers })).json();
    assert.equal(exported.habits.length, 1);
    assert.equal(exported.habits[0].id, 'h-clean');
  } finally {
    await srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
