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
const META_SERVER_ID = 'last_server_id';
const HEALTH_TIMEOUT_MS = 5000;
const SYNC_TIMEOUT_MS = 15000;

let activeSyncPromise: Promise<{
  serverSeq: number;
  pushed: number;
  pulled: number;
  syncedAt: string;
}> | null = null;

export interface SyncResponse {
  ok: boolean;
  serverSeq: number;
  serverId?: string;
  /** Server sequence before this request's records were written. */
  baseSeq?: number;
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
  if (trimmed) {
    return /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  }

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
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    if (!res.ok) {
      return { ok: false, pinRequired: false, error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as { ok: boolean; pinRequired?: boolean };
    if (data.pinRequired && !settings.syncPin.trim()) {
      return { ok: false, pinRequired: true, error: 'Chưa nhập mã PIN đồng bộ' };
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

async function runSyncWithServer(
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

  // Capture watermark before querying Dexie so concurrent edits aren't skipped.
  const requestTimestamp = new Date().toISOString();

  const [dirtyHabits, dirtyEntries] = await Promise.all([
    lastPushAt
      ? db.habits.where('updatedAt').aboveOrEqual(lastPushAt).toArray()
      : db.habits.toArray(),
    lastPushAt
      ? db.entries.where('updatedAt').aboveOrEqual(lastPushAt).toArray()
      : db.entries.toArray(),
  ]);

  const res = await fetch(`${baseUrl}/api/sync`, {
    method: 'POST',
    headers: buildHeaders(settings.syncPin),
    body: JSON.stringify({
      sinceSeq,
      habits: dirtyHabits,
      entries: dirtyEntries,
    }),
    signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
  });

  if (res.status === 401) {
    throw new Error('Sai hoặc thiếu mã PIN đồng bộ (xem biến SYNC_PIN trên OMV).');
  }
  if (res.status === 429) {
    throw new Error('Thử sai mã PIN quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.');
  }
  if (!res.ok) {
    throw new Error(`Lỗi đồng bộ từ server (${res.status})`);
  }

  const data = (await res.json()) as SyncResponse;
  if (!data?.ok || typeof data.serverSeq !== 'number' || !Number.isFinite(data.serverSeq)) {
    throw new Error('Phản hồi đồng bộ từ server không hợp lệ.');
  }

  // A recreated or rolled-back server database makes our watermarks meaningless: start over.
  if (!forceFull) {
    const knownId = (await db.meta.get(META_SERVER_ID))?.value;
    const replaced = Boolean(knownId && data.serverId && knownId !== data.serverId);
    const rolledBack = (data.baseSeq ?? data.serverSeq) < sinceSeq;
    if (replaced || rolledBack) {
      return runSyncWithServer(settings, true);
    }
  }

  const { mergedHabits, mergedEntries } = await mergeRecordsIntoLocal(
    data.habits || [],
    data.entries || [],
  );

  await db.meta.bulkPut([
    { key: META_LAST_SEQ, value: String(data.serverSeq) },
    { key: META_LAST_PUSH_AT, value: requestTimestamp },
    { key: META_LAST_SYNCED_AT, value: requestTimestamp },
    ...(data.serverId ? [{ key: META_SERVER_ID, value: data.serverId }] : []),
  ]);

  return {
    serverSeq: data.serverSeq,
    pushed: dirtyHabits.length + dirtyEntries.length,
    pulled: mergedHabits + mergedEntries,
    syncedAt: requestTimestamp,
  };
}

/** Run two-way incremental sync with NAS server on port 1606 (single-flight mutex). */
export async function syncWithServer(
  settings: AppSettings,
  forceFull = false,
): Promise<{ serverSeq: number; pushed: number; pulled: number; syncedAt: string }> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }
  activeSyncPromise = runSyncWithServer(settings, forceFull).finally(() => {
    activeSyncPromise = null;
  });
  return activeSyncPromise;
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
