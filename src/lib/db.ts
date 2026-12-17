import Dexie, { type Table } from 'dexie';
import { createEmptyHealthConnectCache } from '@/integrations/healthConnectEngine';
import type { HealthConnectCache } from '@/integrations/types';
import { IS_STANDALONE } from '@/lib/buildMode';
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
    this.version(6)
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
        const nowIso = new Date().toISOString();
        const untouchedHabitUpdates = allHabits
          .filter((h) => h.id.startsWith('demo-') && !h.deletedAt && h.updatedAt === SEED_UPDATED_AT)
          .map((h) => ({ ...h, deletedAt: nowIso, updatedAt: nowIso }));
        if (untouchedHabitUpdates.length === 0) return;
        const removedIds = new Set(untouchedHabitUpdates.map((h) => h.id));
        const untouchedEntryUpdates = allEntries
          .filter(
            (e) =>
              removedIds.has(e.habitId) &&
              e.id.startsWith('demo-') &&
              !e.deletedAt &&
              e.updatedAt === SEED_UPDATED_AT,
          )
          .map((e) => ({ ...e, deletedAt: nowIso, updatedAt: nowIso }));
        await habitsTable.bulkPut(untouchedHabitUpdates);
        if (untouchedEntryUpdates.length > 0) {
          await entriesTable.bulkPut(untouchedEntryUpdates);
        }
      });
  }
}

export const db = new HabitsDatabase();

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'vi',
  theme: 'system',
  viewMode: 'weekly',
  completedBehavior: 'keep',
  dayRolloverHour: 0,
  serverUrl: '',
  syncPin: '',
  autoSync: !IS_STANDALONE,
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

/** Mark initial database setup complete (no demo/seed habits are inserted). */
export async function ensureSeedData(): Promise<void> {
  const alreadySeeded = await db.meta.get(SEEDED_META_KEY);
  if (alreadySeeded) return;
  await db.meta.put({ key: SEEDED_META_KEY, value: '1' });
}

/** Soft-delete all habits/entries or wipe local data cleanly for fresh personal tracking. */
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
