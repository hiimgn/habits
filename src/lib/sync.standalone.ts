import type { AppSettings, Habit, HabitEntry } from '@/types/habit';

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
    super('SYNC_DISABLED');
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
  baseSeq?: number;
  habits: Habit[];
  entries: HabitEntry[];
}

export function getEffectiveServerBaseUrl(_configuredUrl: string): string | null {
  return null;
}

export async function checkServerConnection(
  _settings: AppSettings,
): Promise<{ ok: boolean; pinRequired: boolean; error?: string }> {
  return { ok: false, pinRequired: false };
}

export async function syncWithServer(
  _settings: AppSettings,
  _forceFull = false,
  _options?: { ignoreConflict?: boolean },
): Promise<{ serverSeq: number; pushed: number; pulled: number; syncedAt: string }> {
  return { serverSeq: 0, pushed: 0, pulled: 0, syncedAt: '' };
}

export async function pushLocalOverwriteServer(
  _settings: AppSettings,
): Promise<{
  serverSeq: number;
  pushedHabits: number;
  pushedEntries: number;
  backupFile: string | null;
  syncedAt: string;
}> {
  return { serverSeq: 0, pushedHabits: 0, pushedEntries: 0, backupFile: null, syncedAt: '' };
}

export async function pullServerReplaceLocal(
  _settings: AppSettings,
): Promise<{ pulledHabits: number; pulledEntries: number; syncedAt: string }> {
  return { pulledHabits: 0, pulledEntries: 0, syncedAt: '' };
}

export async function changeServerSyncPin(
  _settings: AppSettings,
  _currentPin: string,
  _newPin: string,
): Promise<void> {}

export async function getLastSyncedAt(): Promise<string | null> {
  return null;
}
