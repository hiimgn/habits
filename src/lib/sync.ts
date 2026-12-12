import { mergeHealthConnectCache } from '@/integrations/healthConnectEngine';
import type { HealthConnectCache } from '@/integrations/types';
import { normalizeHabitRecord } from '@/lib/date';
import { db, loadHealthConnectCache, loadSettings, saveHealthConnectCache } from '@/lib/db';
import { collectJournalV4Upgrades } from '@/lib/journalNotes';
import { normalizeLegacyMeasureRecord } from '@/lib/measureRecords';
import { normalizeTasksWithEntries } from '@/lib/tasks';
import type { AppSettings, Habit, HabitEntry, HabitType } from '@/types/habit';

const META_LAST_SEQ = 'last_server_seq';
const META_LAST_PUSH_AT = 'last_push_at';
const META_LAST_SYNCED_AT = 'last_synced_at';

export interface SyncResponse {
  ok: boolean;
  serverSeq: number;
  habits: Habit[];
  entries: HabitEntry[];
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  habits: Habit[];
  entries: HabitEntry[];
  healthConnectCache?: HealthConnectCache;
}

/**
 * Determine which base URL to talk to for LAN sync:
 * - Explicit settings.serverUrl wins (required on Capacitor APK).
 * - When running in a normal web browser on NAS (:1606) or Vite dev proxy (:5173), use same-origin "".
 */
export function getEffectiveServerBaseUrl(configuredUrl: string): string | null {
  const trimmed = configuredUrl.trim().replace(/\/+$/, '');
  if (trimmed) return trimmed;

  if (typeof window === 'undefined') return null;
  const { protocol, hostname, port } = window.location;
  const isCapacitorHost =
    protocol === 'capacitor:' ||
    (hostname === 'localhost' && port !== '1606' && port !== '5173' && port !== '3000');

  if (isCapacitorHost) {
    return null;
  }
  return '';
}

function buildHeaders(syncPin: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (syncPin.trim()) {
    headers['x-sync-pin'] = syncPin.trim();
  }
  return headers;
}

export async function checkServerConnection(
  settings: AppSettings,
): Promise<{ ok: boolean; pinRequired: boolean; error?: string }> {
  const baseUrl = getEffectiveServerBaseUrl(settings.serverUrl);
  if (baseUrl === null) {
    return {
      ok: false,
      pinRequired: false,
      error: 'Chưa cấu hình địa chỉ NAS OMV (ví dụ http://192.168.1.50:1606)',
    };
  }

  try {
    const res = await fetch(`${baseUrl}/api/health`, {
      method: 'GET',
      headers: buildHeaders(settings.syncPin),
    });
    if (!res.ok) {
      return { ok: false, pinRequired: false, error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as { ok: boolean; pinRequired?: boolean; pinValid?: boolean };
    if (data.pinRequired && settings.syncPin.trim() && data.pinValid === false) {
      return { ok: false, pinRequired: true, error: 'Sai mã PIN đồng bộ' };
    }
    return { ok: Boolean(data.ok), pinRequired: Boolean(data.pinRequired) };
  } catch (err) {
    return {
      ok: false,
      pinRequired: false,
      error: err instanceof Error ? err.message : 'Không thể kết nối tới NAS',
    };
  }
}

/** Merge incoming server/backup records into IndexedDB using last-write-wins by updatedAt. */
export async function mergeRecordsIntoLocal(
  incomingHabits: Habit[],
  incomingEntries: HabitEntry[],
): Promise<{ mergedHabits: number; mergedEntries: number }> {
  let mergedHabits = 0;
  let mergedEntries = 0;

  const settings = await loadSettings();
  const rolloverHour = settings.dayRolloverHour ?? 0;

  await db.transaction('rw', db.habits, db.entries, async () => {
    for (const rawHabit of incomingHabits) {
      const h = normalizeHabitRecord(rawHabit);
      const existing = await db.habits.get(h.id);
      if (!existing || h.updatedAt >= existing.updatedAt) {
        await db.habits.put(h);
        mergedHabits += 1;
      }
    }

    const allHabits = await db.habits.toArray();
    const habitTypeById = new Map<string, HabitType>();
    for (const h of allHabits) {
      habitTypeById.set(h.id, h.type);
    }

    for (const rawEntry of incomingEntries) {
      const e = normalizeLegacyMeasureRecord(rawEntry, habitTypeById.get(rawEntry.habitId));
      const existing = await db.entries.get(e.id);
      if (!existing || e.updatedAt >= existing.updatedAt) {
        await db.entries.put(e);
        mergedEntries += 1;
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

/** Run two-way incremental sync with NAS server on port 1606. */
export async function syncWithServer(
  settings: AppSettings,
  forceFull = false,
): Promise<{ serverSeq: number; pushed: number; pulled: number; syncedAt: string }> {
  const baseUrl = getEffectiveServerBaseUrl(settings.serverUrl);
  if (baseUrl === null) {
    throw new Error('Vui lòng nhập địa chỉ IP NAS OMV (cổng 1606) trong Cài đặt.');
  }

  const seqMeta = forceFull ? undefined : await db.meta.get(META_LAST_SEQ);
  const pushMeta = forceFull ? undefined : await db.meta.get(META_LAST_PUSH_AT);

  const sinceSeq = seqMeta ? Number(seqMeta.value) || 0 : 0;
  const lastPushAt = pushMeta?.value || '';

  const allHabits = await db.habits.toArray();
  const allEntries = await db.entries.toArray();

  const dirtyHabits = lastPushAt
    ? allHabits.filter((h) => h.updatedAt >= lastPushAt)
    : allHabits;
  const dirtyEntries = lastPushAt
    ? allEntries.filter((e) => e.updatedAt >= lastPushAt)
    : allEntries;

  const requestTimestamp = new Date().toISOString();

  const res = await fetch(`${baseUrl}/api/sync`, {
    method: 'POST',
    headers: buildHeaders(settings.syncPin),
    body: JSON.stringify({
      sinceSeq,
      habits: dirtyHabits,
      entries: dirtyEntries,
    }),
  });

  if (res.status === 401) {
    throw new Error('Sai hoặc thiếu mã PIN đồng bộ (xem biến SYNC_PIN trên OMV).');
  }
  if (!res.ok) {
    throw new Error(`Lỗi đồng bộ từ server (${res.status})`);
  }

  const data = (await res.json()) as SyncResponse;
  const { mergedHabits, mergedEntries } = await mergeRecordsIntoLocal(
    data.habits || [],
    data.entries || [],
  );

  await db.meta.bulkPut([
    { key: META_LAST_SEQ, value: String(data.serverSeq) },
    { key: META_LAST_PUSH_AT, value: requestTimestamp },
    { key: META_LAST_SYNCED_AT, value: requestTimestamp },
  ]);

  return {
    serverSeq: data.serverSeq,
    pushed: dirtyHabits.length + dirtyEntries.length,
    pulled: mergedHabits + mergedEntries,
    syncedAt: requestTimestamp,
  };
}

export async function getLastSyncedAt(): Promise<string | null> {
  const rec = await db.meta.get(META_LAST_SYNCED_AT);
  return rec?.value || null;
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
  // Reset push watermark so next LAN sync pushes newly imported USB records to NAS.
  await db.meta.delete(META_LAST_PUSH_AT);
  return result;
}
