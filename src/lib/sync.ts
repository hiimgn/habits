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

let activeSyncPromise: Promise<unknown> | null = null;

function withSyncLock<T>(task: () => Promise<T>): Promise<T> {
  if (activeSyncPromise) {
    return activeSyncPromise.then(() => task(), () => task());
  }
  const promise = task().finally(() => {
    if (activeSyncPromise === promise) {
      activeSyncPromise = null;
    }
  });
  activeSyncPromise = promise;
  return promise;
}

export type SyncConflictReason = 'server_replaced' | 'first_connect_both_non_empty';

export class SyncConflictError extends Error {
  readonly reason: SyncConflictReason;
  readonly serverId: string;
  readonly serverHabitCount: number;
  readonly serverEntryCount: number;
  readonly localHabitCount: number;
  readonly localEntryCount: number;

  constructor(params: {
    reason: SyncConflictReason;
    serverId: string;
    serverHabitCount: number;
    serverEntryCount: number;
    localHabitCount: number;
    localEntryCount: number;
  }) {
    super(
      params.reason === 'server_replaced'
        ? 'Dữ liệu trên OMV đã được thay thế từ một thiết bị khác.'
        : 'Cả máy này và OMV đều đang có dữ liệu riêng.',
    );
    this.name = 'SyncConflictError';
    this.reason = params.reason;
    this.serverId = params.serverId;
    this.serverHabitCount = params.serverHabitCount;
    this.serverEntryCount = params.serverEntryCount;
    this.localHabitCount = params.localHabitCount;
    this.localEntryCount = params.localEntryCount;
  }
}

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
  serverId?: string;
  serverSeq?: number;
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
    if (data.pinRequired) {
      if (!settings.syncPin.trim()) {
        return { ok: false, pinRequired: true, error: 'Chưa nhập mã PIN đồng bộ' };
      }
      const statusRes = await fetch(`${baseUrl}/api/status`, {
        method: 'GET',
        headers: buildHeaders(settings.syncPin),
        signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      });
      if (statusRes.status === 401) {
        return { ok: false, pinRequired: true, error: 'Sai mã PIN đồng bộ' };
      }
      if (statusRes.status === 429) {
        return { ok: false, pinRequired: true, error: 'Thử sai mã PIN quá nhiều lần, vui lòng đợi vài phút' };
      }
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
  options?: { ignoreConflict?: boolean },
): Promise<{ serverSeq: number; pushed: number; pulled: number; syncedAt: string }> {
  const baseUrl = getEffectiveServerBaseUrl(settings.serverUrl);
  if (baseUrl === null) {
    throw new Error('Vui lòng nhập địa chỉ IP NAS OMV (cổng 1606) trong Cài đặt.');
  }

  const ignoreConflict = Boolean(options?.ignoreConflict);
  const knownId = (await db.meta.get(META_SERVER_ID))?.value || '';
  const seqMeta = forceFull || ignoreConflict ? undefined : await db.meta.get(META_LAST_SEQ);
  const pushMeta = forceFull || ignoreConflict ? undefined : await db.meta.get(META_LAST_PUSH_AT);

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

  let firstConnectCheck = false;
  let localActiveHabitsCount = 0;
  let localActiveEntriesCount = 0;
  if (!ignoreConflict && !knownId) {
    localActiveHabitsCount = dirtyHabits.filter((h) => !h.deletedAt).length;
    localActiveEntriesCount = dirtyEntries.filter((e) => !e.deletedAt).length;
    firstConnectCheck = localActiveHabitsCount > 0 || localActiveEntriesCount > 0;
  }

  const res = await fetch(`${baseUrl}/api/sync`, {
    method: 'POST',
    headers: buildHeaders(settings.syncPin),
    body: JSON.stringify({
      sinceSeq,
      habits: dirtyHabits,
      entries: dirtyEntries,
      ...(knownId && !ignoreConflict ? { expectedServerId: knownId } : {}),
      ...(firstConnectCheck ? { firstConnectCheck: true } : {}),
    }),
    signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
  });

  if (res.status === 401) {
    throw new Error('Sai hoặc thiếu mã PIN đồng bộ.');
  }
  if (res.status === 429) {
    throw new Error('Thử sai mã PIN quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.');
  }
  if (res.status === 409) {
    const conflictData = (await res.json()) as {
      error?: string;
      serverId?: string;
      activeHabitCount?: number;
      activeEntryCount?: number;
    };
    const [allLocalHabits, allLocalEntries] = await Promise.all([
      db.habits.toArray(),
      db.entries.toArray(),
    ]);
    throw new SyncConflictError({
      reason:
        conflictData.error === 'FIRST_SYNC_CONFLICT'
          ? 'first_connect_both_non_empty'
          : 'server_replaced',
      serverId: conflictData.serverId || '',
      serverHabitCount: conflictData.activeHabitCount ?? 0,
      serverEntryCount: conflictData.activeEntryCount ?? 0,
      localHabitCount: allLocalHabits.filter((h) => !h.deletedAt).length,
      localEntryCount: allLocalEntries.filter((e) => !e.deletedAt).length,
    });
  }
  if (!res.ok) {
    throw new Error(`Lỗi đồng bộ từ server (${res.status})`);
  }

  const data = (await res.json()) as SyncResponse;
  if (!data?.ok || typeof data.serverSeq !== 'number' || !Number.isFinite(data.serverSeq)) {
    throw new Error('Phản hồi đồng bộ từ server không hợp lệ.');
  }

  // A rolled-back server sequence makes incremental watermarks stale: resync full.
  if (!forceFull && !ignoreConflict) {
    const rolledBack = (data.baseSeq ?? data.serverSeq) < sinceSeq;
    if (rolledBack) {
      return runSyncWithServer(settings, true, options);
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
  options?: { ignoreConflict?: boolean },
): Promise<{ serverSeq: number; pushed: number; pulled: number; syncedAt: string }> {
  return withSyncLock(() => runSyncWithServer(settings, forceFull, options));
}

/** Push local records to OMV, completely replacing OMV data (server creates automatic backup + new serverId). */
export async function pushLocalOverwriteServer(
  settings: AppSettings,
): Promise<{
  serverSeq: number;
  pushedHabits: number;
  pushedEntries: number;
  backupFile: string | null;
  syncedAt: string;
}> {
  return withSyncLock(async () => {
    const baseUrl = getEffectiveServerBaseUrl(settings.serverUrl);
    if (baseUrl === null) {
      throw new Error('Vui lòng nhập địa chỉ IP NAS OMV (cổng 1606) trong Cài đặt.');
    }

    const syncedAt = new Date().toISOString();
    const [habits, entries] = await Promise.all([db.habits.toArray(), db.entries.toArray()]);

    const res = await fetch(`${baseUrl}/api/sync/overwrite`, {
      method: 'POST',
      headers: buildHeaders(settings.syncPin),
      body: JSON.stringify({ habits, entries }),
      signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
    });

    if (res.status === 401) {
      throw new Error('Sai hoặc thiếu mã PIN đồng bộ.');
    }
    if (res.status === 429) {
      throw new Error('Thử sai mã PIN quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.');
    }
    if (!res.ok) {
      throw new Error(`Không thể ghi đè dữ liệu lên OMV (${res.status})`);
    }

    const data = (await res.json()) as {
      ok: boolean;
      serverId: string;
      serverSeq: number;
      pushedHabits: number;
      pushedEntries: number;
      backupFile?: string | null;
    };
    if (!data?.ok) {
      throw new Error('Phản hồi từ server OMV không hợp lệ.');
    }

    await db.meta.bulkPut([
      { key: META_LAST_SEQ, value: String(data.serverSeq) },
      { key: META_LAST_PUSH_AT, value: syncedAt },
      { key: META_LAST_SYNCED_AT, value: syncedAt },
      { key: META_SERVER_ID, value: data.serverId },
    ]);

    return {
      serverSeq: data.serverSeq,
      pushedHabits: data.pushedHabits,
      pushedEntries: data.pushedEntries,
      backupFile: data.backupFile ?? null,
      syncedAt,
    };
  });
}

/** Pull OMV snapshot and completely replace local IndexedDB habits & entries. */
export async function pullServerReplaceLocal(
  settings: AppSettings,
): Promise<{ pulledHabits: number; pulledEntries: number; syncedAt: string }> {
  return withSyncLock(async () => {
    const baseUrl = getEffectiveServerBaseUrl(settings.serverUrl);
    if (baseUrl === null) {
      throw new Error('Vui lòng nhập địa chỉ IP NAS OMV (cổng 1606) trong Cài đặt.');
    }

    const res = await fetch(`${baseUrl}/api/export`, {
      method: 'GET',
      headers: buildHeaders(settings.syncPin),
      signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
    });

    if (res.status === 401) {
      throw new Error('Sai hoặc thiếu mã PIN đồng bộ.');
    }
    if (res.status === 429) {
      throw new Error('Thử sai mã PIN quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.');
    }
    if (!res.ok) {
      throw new Error(`Không thể tải dữ liệu từ OMV (${res.status})`);
    }

    const payload = (await res.json()) as BackupPayload;
    if (!payload || !Array.isArray(payload.habits) || !Array.isArray(payload.entries)) {
      throw new Error('Dữ liệu tải về từ OMV không hợp lệ.');
    }

    const syncedAt = new Date().toISOString();
    const rolloverHour = settings.dayRolloverHour ?? 0;
    const rawHabits = payload.habits.map(normalizeHabitRecord);
    const habitTypeById = new Map<string, HabitType>();
    for (const h of rawHabits) {
      habitTypeById.set(h.id, h.type);
    }
    const rawEntries = payload.entries.map((e) =>
      normalizeLegacyMeasureRecord(e, habitTypeById.get(e.habitId)),
    );
    const journalUpgrades = collectJournalV4Upgrades(rawHabits, rawEntries);
    const entriesById = new Map<string, HabitEntry>();
    for (const e of rawEntries) entriesById.set(e.id, e);
    for (const u of journalUpgrades) entriesById.set(u.id, u);
    const finalEntries = Array.from(entriesById.values());
    const finalHabits = normalizeTasksWithEntries(rawHabits, finalEntries, rolloverHour);

    await db.transaction('rw', db.habits, db.entries, db.meta, async () => {
      await db.habits.clear();
      await db.entries.clear();
      if (finalHabits.length > 0) {
        await db.habits.bulkPut(finalHabits);
      }
      if (finalEntries.length > 0) {
        await db.entries.bulkPut(finalEntries);
      }
      await db.meta.bulkPut([
        { key: META_LAST_SEQ, value: String(payload.serverSeq ?? 0) },
        { key: META_LAST_PUSH_AT, value: syncedAt },
        { key: META_LAST_SYNCED_AT, value: syncedAt },
        ...(payload.serverId ? [{ key: META_SERVER_ID, value: payload.serverId }] : []),
      ]);
    });

    return {
      pulledHabits: finalHabits.filter((h) => !h.deletedAt).length,
      pulledEntries: finalEntries.filter((e) => !e.deletedAt).length,
      syncedAt,
    };
  });
}

/** Change the active OMV SYNC_PIN stored in the server SQLite database. */
export async function changeServerSyncPin(
  settings: AppSettings,
  currentPin: string,
  newPin: string,
): Promise<void> {
  const baseUrl = getEffectiveServerBaseUrl(settings.serverUrl);
  if (baseUrl === null) {
    throw new Error('Vui lòng nhập địa chỉ IP NAS OMV (cổng 1606) trước khi đổi mã PIN.');
  }

  const trimmedNew = newPin.trim();
  if (trimmedNew.length < 4) {
    throw new Error('Mã PIN mới phải có ít nhất 4 ký tự.');
  }

  const res = await fetch(`${baseUrl}/api/pin`, {
    method: 'POST',
    headers: buildHeaders(currentPin),
    body: JSON.stringify({
      currentPin: currentPin.trim(),
      newPin: trimmedNew,
    }),
    signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
  });

  if (res.status === 401) {
    throw new Error('Mã PIN hiện tại không đúng.');
  }
  if (res.status === 400) {
    throw new Error('Mã PIN mới không hợp lệ (tối thiểu 4 ký tự).');
  }
  if (res.status === 429) {
    throw new Error('Thử sai mã PIN quá nhiều lần. Vui lòng đợi vài phút.');
  }
  if (!res.ok) {
    throw new Error(`Không thể đổi mã PIN trên OMV (${res.status})`);
  }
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
