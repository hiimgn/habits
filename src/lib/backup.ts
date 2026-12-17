import { mergeHealthConnectCache } from '@/integrations/healthConnectEngine';
import type { HealthConnectCache } from '@/integrations/types';
import { IS_STANDALONE } from '@/lib/buildMode';
import { normalizeHabitRecord } from '@/lib/date';
import { db, loadHealthConnectCache, loadSettings, saveHealthConnectCache } from '@/lib/db';
import { collectJournalV4Upgrades } from '@/lib/journalNotes';
import { normalizeLegacyMeasureRecord } from '@/lib/measureRecords';
import { normalizeTasksWithEntries } from '@/lib/tasks';
import type { Habit, HabitEntry, HabitType } from '@/types/habit';

export const META_LAST_PUSH_AT = 'last_push_at';

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  serverId?: string;
  serverSeq?: number;
  habits: Habit[];
  entries: HabitEntry[];
  healthConnectCache?: HealthConnectCache;
}

/** Merge incoming backup/server records into IndexedDB using last-write-wins by updatedAt. */
export async function mergeRecordsIntoLocal(
  incomingHabits: Habit[],
  incomingEntries: HabitEntry[],
): Promise<{ mergedHabits: number; mergedEntries: number }> {
  if (incomingHabits.length === 0 && incomingEntries.length === 0) {
    return { mergedHabits: 0, mergedEntries: 0 };
  }

  let mergedHabits = 0;
  let mergedEntries = 0;

  const settings = await loadSettings();
  const rolloverHour = settings.dayRolloverHour ?? 0;

  await db.transaction('rw', db.habits, db.entries, async () => {
    if (incomingHabits.length > 0) {
      const normalizedHabits = incomingHabits.map(normalizeHabitRecord);
      const existingHabits = await db.habits.bulkGet(normalizedHabits.map((h) => h.id));
      const habitsToPut: Habit[] = [];
      for (let i = 0; i < normalizedHabits.length; i += 1) {
        const h = normalizedHabits[i];
        const existing = existingHabits[i];
        if (!existing || h.updatedAt > existing.updatedAt) {
          habitsToPut.push(h);
          mergedHabits += 1;
        }
      }
      if (habitsToPut.length > 0) {
        await db.habits.bulkPut(habitsToPut);
      }
    }

    const allHabits = await db.habits.toArray();
    const habitTypeById = new Map<string, HabitType>();
    for (const h of allHabits) {
      habitTypeById.set(h.id, h.type);
    }

    if (incomingEntries.length > 0) {
      const normalizedEntries = incomingEntries.map((rawEntry) =>
        normalizeLegacyMeasureRecord(rawEntry, habitTypeById.get(rawEntry.habitId)),
      );
      const existingEntries = await db.entries.bulkGet(normalizedEntries.map((e) => e.id));
      const entriesToPut: HabitEntry[] = [];
      for (let i = 0; i < normalizedEntries.length; i += 1) {
        const e = normalizedEntries[i];
        const existing = existingEntries[i];
        if (!existing || e.updatedAt > existing.updatedAt) {
          entriesToPut.push(e);
          mergedEntries += 1;
        }
      }
      if (entriesToPut.length > 0) {
        await db.entries.bulkPut(entriesToPut);
      }
    }

    const allEntries = await db.entries.toArray();
    const journalUpgrades = collectJournalV4Upgrades(allHabits, allEntries);
    if (journalUpgrades.length > 0) {
      await db.entries.bulkPut(journalUpgrades);
    }

    const normalizedTasks = normalizeTasksWithEntries(allHabits, allEntries, rolloverHour);
    const changedTasks = normalizedTasks.filter((h, idx) => h !== allHabits[idx]);
    if (changedTasks.length > 0) {
      await db.habits.bulkPut(changedTasks);
    }
  });

  return { mergedHabits, mergedEntries };
}

export async function exportBackupPayload(): Promise<BackupPayload> {
  const [habits, entries, healthConnectCache] = await Promise.all([
    db.habits.toArray(),
    db.entries.toArray(),
    loadHealthConnectCache(),
  ]);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    habits,
    entries,
    healthConnectCache,
  };
}

export async function importBackupJsonText(
  rawJson: string,
): Promise<{ mergedHabits: number; mergedEntries: number }> {
  const parsed = JSON.parse(rawJson) as Partial<BackupPayload>;
  if (!parsed || !Array.isArray(parsed.habits) || !Array.isArray(parsed.entries)) {
    throw new Error('File JSON không đúng định dạng sao lưu của Habits.');
  }
  const result = await mergeRecordsIntoLocal(parsed.habits, parsed.entries);
  if (parsed.healthConnectCache) {
    const existingCache = await loadHealthConnectCache();
    const mergedCache = mergeHealthConnectCache(
      existingCache,
      {
        workouts: parsed.healthConnectCache.workouts ?? [],
        daily: parsed.healthConnectCache.daily ?? [],
        sleep: parsed.healthConnectCache.sleep ?? [],
        stress: [],
      },
      parsed.healthConnectCache.updatedAt ?? new Date().toISOString(),
    );
    await saveHealthConnectCache(mergedCache);
  }
  if (!IS_STANDALONE) {
    // Reset push watermark so next LAN sync pushes newly imported USB records to NAS.
    await db.meta.delete(META_LAST_PUSH_AT);
  }
  return result;
}
