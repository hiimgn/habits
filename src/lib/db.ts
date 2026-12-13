import Dexie, { type Table } from 'dexie';
import { createEmptyHealthConnectCache } from '@/integrations/healthConnectEngine';
import type { HealthConnectCache } from '@/integrations/types';
import { addDays, getEffectiveDateKey, getMondayWeekDays } from '@/lib/date';
import { collectJournalV4Upgrades } from '@/lib/journalNotes';
import {
  collectUpgradedMeasureEntriesV1ToV2,
  collectUpgradedMeasureEntriesV2ToV3,
} from '@/lib/measureRecords';
import { SEED_UPDATED_AT, restampUntouchedSeeds } from '@/lib/seedSync';
import { normalizeThemeMode, saveCachedThemeMode } from '@/lib/theme';
import type { ActiveTimerState, AppSettings, Habit, HabitEntry } from '@/types/habit';

export interface MetaRecord {
  key: string;
  value: string;
}

class HabitsDatabase extends Dexie {
  habits!: Table<Habit, string>;
  entries!: Table<HabitEntry, string>;
  meta!: Table<MetaRecord, string>;

  constructor() {
    super('habits-db');
    this.version(1).stores({
      habits: 'id, section, sortOrder, updatedAt, deletedAt',
      entries: 'id, habitId, dateKey, kind, updatedAt, deletedAt',
      meta: 'key',
    });
    this.version(2)
      .stores({
        habits: 'id, section, sortOrder, updatedAt, deletedAt',
        entries: 'id, habitId, dateKey, kind, updatedAt, deletedAt',
        meta: 'key',
      })
      .upgrade(async (tx) => {
        const entriesTable = tx.table<HabitEntry, string>('entries');
        const allEntries = await entriesTable.toArray();
        const upgrades = collectUpgradedMeasureEntriesV1ToV2(allEntries);
        if (upgrades.length > 0) {
          await entriesTable.bulkPut(upgrades);
        }
      });
    this.version(3)
      .stores({
        habits: 'id, section, sortOrder, updatedAt, deletedAt',
        entries: 'id, habitId, dateKey, kind, updatedAt, deletedAt',
        meta: 'key',
      })
      .upgrade(async (tx) => {
        const habitsTable = tx.table<Habit, string>('habits');
        const entriesTable = tx.table<HabitEntry, string>('entries');
        const [allHabits, allEntries] = await Promise.all([
          habitsTable.toArray(),
          entriesTable.toArray(),
        ]);
        const upgrades = collectUpgradedMeasureEntriesV2ToV3(allEntries, allHabits);
        if (upgrades.length > 0) {
          await entriesTable.bulkPut(upgrades);
        }
      });
    this.version(4)
      .stores({
        habits: 'id, section, sortOrder, updatedAt, deletedAt',
        entries: 'id, habitId, dateKey, kind, updatedAt, deletedAt',
        meta: 'key',
      })
      .upgrade(async (tx) => {
        const habitsTable = tx.table<Habit, string>('habits');
        const entriesTable = tx.table<HabitEntry, string>('entries');
        const [allHabits, allEntries] = await Promise.all([
          habitsTable.toArray(),
          entriesTable.toArray(),
        ]);
        const upgrades = collectJournalV4Upgrades(allHabits, allEntries);
        if (upgrades.length > 0) {
          await entriesTable.bulkPut(upgrades);
        }
      });
    this.version(5)
      .stores({
        habits: 'id, section, sortOrder, updatedAt, deletedAt',
        entries: 'id, habitId, dateKey, kind, updatedAt, deletedAt',
        meta: 'key',
      })
      .upgrade(async (tx) => {
        const habitsTable = tx.table<Habit, string>('habits');
        const entriesTable = tx.table<HabitEntry, string>('entries');
        const restamped = restampUntouchedSeeds(
          await habitsTable.toArray(),
          await entriesTable.toArray(),
        );
        await habitsTable.bulkPut(restamped.habits);
        await entriesTable.bulkPut(restamped.entries);
      });
  }
}

export const db = new HabitsDatabase();

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'vi',
  theme: 'dark',
  viewMode: 'weekly',
  completedBehavior: 'keep',
  dayRolloverHour: 0,
  serverUrl: '',
  syncPin: '',
  autoSync: true,
  notificationsEnabled: true,
  customLists: [],
  preferredMetricSources: {
    sleep: null,
    daily: null,
    workouts: null,
    stress: null,
  },
  integrationStates: {
    healthConnect: { status: 'disconnected', lastSyncedAt: null },
  },
  healthConnectAutoSync: true,
};

const SETTINGS_META_KEY = 'app_settings_v1';
const HEALTH_CONNECT_CACHE_META_KEY = 'health_connect_cache_v1';
const SEEDED_META_KEY = 'seeded_demo_v1';
const TIMER_STORAGE_KEY = 'habits_active_timer_v1';
const SIDEBAR_COLLAPSIBLE_KEY = 'habits_sidebar_collapsible_v1';
const DESKTOP_SIDEBAR_OPEN_KEY = 'habits_desktop_sidebar_open_v1';
const LAST_COUNTDOWN_SECONDS_KEY = 'habits_last_countdown_sec_v1';

export async function loadSettings(): Promise<AppSettings> {
  const row = await db.meta.get(SETTINGS_META_KEY);
  if (!row) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(row.value) as Partial<AppSettings>;
    const mergedStates = {
      ...DEFAULT_SETTINGS.integrationStates,
      ...(parsed.integrationStates ?? {}),
    };
    if (mergedStates.healthConnect?.status === 'comingSoon') {
      mergedStates.healthConnect = {
        ...mergedStates.healthConnect,
        status: 'disconnected',
      };
    }
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      theme: normalizeThemeMode(parsed.theme),
      preferredMetricSources: {
        ...DEFAULT_SETTINGS.preferredMetricSources,
        ...(parsed.preferredMetricSources ?? {}),
      },
      integrationStates: mergedStates,
      healthConnectAutoSync: parsed.healthConnectAutoSync !== false,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(next: AppSettings): Promise<void> {
  saveCachedThemeMode(normalizeThemeMode(next.theme));
  await db.meta.put({ key: SETTINGS_META_KEY, value: JSON.stringify(next) });
}

export async function loadHealthConnectCache(): Promise<HealthConnectCache> {
  const row = await db.meta.get(HEALTH_CONNECT_CACHE_META_KEY);
  if (!row) return createEmptyHealthConnectCache();
  try {
    const parsed = JSON.parse(row.value) as Partial<HealthConnectCache>;
    return {
      workouts: Array.isArray(parsed.workouts) ? parsed.workouts : [],
      daily: Array.isArray(parsed.daily) ? parsed.daily : [],
      sleep: Array.isArray(parsed.sleep) ? parsed.sleep : [],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return createEmptyHealthConnectCache();
  }
}

export async function saveHealthConnectCache(cache: HealthConnectCache): Promise<void> {
  await db.meta.put({
    key: HEALTH_CONNECT_CACHE_META_KEY,
    value: JSON.stringify(cache),
  });
}

export function loadActiveTimer(): ActiveTimerState | null {
  try {
    const raw = localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ActiveTimerState;
  } catch {
    return null;
  }
}

export function saveActiveTimer(state: ActiveTimerState | null): void {
  if (!state) {
    localStorage.removeItem(TIMER_STORAGE_KEY);
    return;
  }
  localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state));
}

export function loadSidebarCollapsibleState(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(SIDEBAR_COLLAPSIBLE_KEY);
    if (!raw) return { connections: true };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const result: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'boolean') result[k] = v;
    }
    return result;
  } catch {
    return { connections: true };
  }
}

export function saveSidebarCollapsibleState(state: Record<string, boolean>): void {
  try {
    localStorage.setItem(SIDEBAR_COLLAPSIBLE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private mode errors.
  }
}

export function loadDesktopSidebarOpen(fallback = true): boolean {
  try {
    const raw = localStorage.getItem(DESKTOP_SIDEBAR_OPEN_KEY);
    if (raw === null) return fallback;
    return raw === 'true';
  } catch {
    return fallback;
  }
}

export function saveDesktopSidebarOpen(open: boolean): void {
  try {
    localStorage.setItem(DESKTOP_SIDEBAR_OPEN_KEY, open ? 'true' : 'false');
  } catch {
    // Ignore storage quota / private mode errors.
  }
}

export function loadLastCountdownSeconds(fallback = 15 * 60): number {
  try {
    const raw = localStorage.getItem(LAST_COUNTDOWN_SECONDS_KEY);
    if (!raw) return fallback;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : fallback;
  } catch {
    return fallback;
  }
}

export function saveLastCountdownSeconds(seconds: number): void {
  if (!Number.isFinite(seconds) || seconds < 1) return;
  try {
    localStorage.setItem(LAST_COUNTDOWN_SECONDS_KEY, String(Math.floor(seconds)));
  } catch {
    // Ignore storage errors.
  }
}

function buildSeedRecords(now: Date): { habits: Habit[]; entries: HabitEntry[] } {
  const todayKey = getEffectiveDateKey(now, 0);
  const weekDays = getMondayWeekDays(todayKey);
  // Demo records carry SEED_UPDATED_AT so real server data or edits always win in sync.
  const seedTs = new Date(now.getTime() - 7 * 86400 * 1000).toISOString();
  const quitStartIso = new Date(now.getTime() - (10 * 3600 + 8 * 60 + 11) * 1000).toISOString();

  const habits: Habit[] = [
    {
      id: 'demo-habit-exercise',
      name: 'Tập thể dục',
      type: 'count',
      section: 'daily',
      goalType: 'positive',
      target: 1,
      unit: 'lần',
      weeklyDays: [0, 1, 2, 3, 4, 5, 6],
      quitStartedAt: null,
      sortOrder: 0,
      archived: false,
      createdAt: seedTs,
      updatedAt: SEED_UPDATED_AT,
      deletedAt: null,
    },
    {
      id: 'demo-habit-study',
      name: 'Học bài',
      type: 'timer',
      section: 'daily',
      goalType: 'positive',
      target: 90,
      unit: 'phút',
      weeklyDays: [0, 1, 2, 3, 4, 5, 6],
      quitStartedAt: null,
      sortOrder: 1,
      archived: false,
      createdAt: seedTs,
      updatedAt: SEED_UPDATED_AT,
      deletedAt: null,
    },
    {
      id: 'demo-habit-quit',
      name: 'Ngủ trước 12h',
      type: 'quit',
      section: 'other',
      target: 0,
      unit: 'time',
      weeklyDays: [0, 1, 2, 3, 4, 5, 6],
      quitStartedAt: quitStartIso,
      sortOrder: 2,
      archived: false,
      createdAt: seedTs,
      updatedAt: SEED_UPDATED_AT,
      deletedAt: null,
    },
  ];

  const entries: HabitEntry[] = [];

  // 6 consecutive prior days completed for "Tập thể dục" -> shows 6 🔥 today!
  for (let offset = 1; offset <= 6; offset += 1) {
    const dk = addDays(todayKey, -offset);
    entries.push({
      id: `demo-entry-ex-${offset}`,
      habitId: 'demo-habit-exercise',
      dateKey: dk,
      kind: 'progress',
      value: 1,
      note: offset === 1 ? 'Chạy bộ quanh sân KTX 30 phút' : '',
      occurredAt: `${dk}T18:00:00.000Z`,
      updatedAt: SEED_UPDATED_AT,
      deletedAt: null,
    });
  }

  // Multi-intensity study minutes across days before today to showcase grayscale bars.
  const studySamples = [25, 85, 60, 75, 20, 90];
  weekDays.forEach((wd, idx) => {
    if (wd.dateKey >= todayKey) return;
    const mins = studySamples[idx % studySamples.length];
    entries.push({
      id: `demo-entry-study-${wd.dateKey}`,
      habitId: 'demo-habit-study',
      dateKey: wd.dateKey,
      kind: 'progress',
      value: mins,
      note: idx === 1 ? 'Ôn tập Cấu trúc dữ liệu & Giải thuật' : '',
      occurredAt: `${wd.dateKey}T21:00:00.000Z`,
      updatedAt: SEED_UPDATED_AT,
      deletedAt: null,
    });
  });

  // One historical quit reset so "View All Durations" shows sample streak history.
  const resetDateKey = addDays(todayKey, -1);
  entries.push({
    id: 'demo-entry-quit-reset-1',
    habitId: 'demo-habit-quit',
    dateKey: resetDateKey,
    kind: 'reset',
    value: 3 * 86400 + 4 * 3600 + 20 * 60,
    note: 'Làm đồ án môn học hơi trễ, hôm nay ngủ sớm lại',
    previousQuitStart: new Date(now.getTime() - 4 * 86400 * 1000).toISOString(),
    occurredAt: quitStartIso,
    updatedAt: SEED_UPDATED_AT,
    deletedAt: null,
  });

  return { habits, entries };
}

/** Seed realistic HelloHabit demo records once on a clean first run. */
export async function ensureSeedData(): Promise<void> {
  const alreadySeeded = await db.meta.get(SEEDED_META_KEY);
  if (alreadySeeded) return;

  const existingCount = await db.habits.count();
  if (existingCount > 0) {
    await db.meta.put({ key: SEEDED_META_KEY, value: '1' });
    return;
  }

  const { habits, entries } = buildSeedRecords(new Date());
  await db.transaction('rw', db.habits, db.entries, db.meta, async () => {
    await db.habits.bulkPut(habits);
    await db.entries.bulkPut(entries);
    await db.meta.put({ key: SEEDED_META_KEY, value: '1' });
  });
}

/** Soft-delete all demo habits/entries or wipe local data cleanly for fresh personal tracking. */
export async function clearAllLocalData(softDeleteForSync = true): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.transaction('rw', db.habits, db.entries, db.meta, async () => {
    if (softDeleteForSync) {
      const habits = await db.habits.toArray();
      const entries = await db.entries.toArray();
      await db.habits.bulkPut(
        habits.map((h) => ({ ...h, deletedAt: h.deletedAt ?? nowIso, updatedAt: nowIso })),
      );
      await db.entries.bulkPut(
        entries.map((e) => ({ ...e, deletedAt: e.deletedAt ?? nowIso, updatedAt: nowIso })),
      );
    } else {
      await db.habits.clear();
      await db.entries.clear();
      await db.meta.delete('last_server_seq');
      await db.meta.delete('last_push_at');
    }
    await db.meta.delete(HEALTH_CONNECT_CACHE_META_KEY);
    await db.meta.put({ key: SEEDED_META_KEY, value: '1' });
  });
}

/** Restore sample HelloHabit layout items cleanly. */
export async function restoreDemoData(): Promise<void> {
  const { habits, entries } = buildSeedRecords(new Date());
  const nowIso = new Date().toISOString();
  await db.transaction('rw', db.habits, db.entries, db.meta, async () => {
    await db.habits.bulkPut(habits.map((h) => ({ ...h, updatedAt: nowIso, deletedAt: null })));
    await db.entries.bulkPut(entries.map((e) => ({ ...e, updatedAt: nowIso, deletedAt: null })));
    await db.meta.put({ key: SEEDED_META_KEY, value: '1' });
  });
}
