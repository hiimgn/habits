import {
  getEffectiveProviderStatus,
  getIntegrationProviderById,
} from '@/integrations/registry';
import type {
  IntegrationDateRange,
  NormalizedData,
  ProviderSyncState,
} from '@/integrations/types';
import { IS_STANDALONE } from '@/lib/buildMode';
import { getLastSyncedAt as getOmvLastSyncedAt } from '@/lib/sync';
import type { AppSettings } from '@/types/habit';

function toValidTimestampMs(iso: string | null | undefined): number {
  if (!iso) return NaN;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : NaN;
}

/**
 * Pick the most recent sync ISO timestamp across OMV LAN sync and all registered providers.
 * Returns null if neither OMV nor any provider has ever completed a sync.
 */
export function computeLatestSyncedAt(
  omvLastSyncedAt: string | null | undefined,
  integrationStates?: Record<string, ProviderSyncState>,
): string | null {
  let latestIso: string | null = null;
  let latestMs = -Infinity;

  const consider = (candidate: string | null | undefined) => {
    const ms = toValidTimestampMs(candidate);
    if (!Number.isNaN(ms) && ms > latestMs) {
      latestMs = ms;
      latestIso = candidate ?? null;
    }
  };

  consider(omvLastSyncedAt);
  if (integrationStates) {
    for (const state of Object.values(integrationStates)) {
      consider(state?.lastSyncedAt);
    }
  }

  return latestIso;
}

/**
 * Async helper for reading the unified latest sync timestamp directly from storage + Preferences.
 */
export async function getLatestGlobalSyncedAt(
  settings?: Pick<AppSettings, 'integrationStates'>,
): Promise<string | null> {
  const omvLastSyncedAt = IS_STANDALONE ? null : await getOmvLastSyncedAt();
  return computeLatestSyncedAt(omvLastSyncedAt, settings?.integrationStates);
}

/**
 * Coordinate a sync pass for an integration provider once connected.
 * Scaffolded providers in 'comingSoon' state fail safely without mutating local habit data.
 */
export async function syncIntegrationProvider(
  providerId: string,
  range: IntegrationDateRange,
  settings: Pick<AppSettings, 'integrationStates'>,
): Promise<{ data: NormalizedData; syncedAt: string }> {
  const provider = getIntegrationProviderById(providerId);
  if (!provider) {
    throw new Error(`Unknown integration provider: ${providerId}`);
  }

  const status = getEffectiveProviderStatus(provider, settings.integrationStates);
  if (status === 'comingSoon') {
    throw new Error(`${provider.name} integration is coming soon.`);
  }
  if (status !== 'connected') {
    throw new Error(`${provider.name} is not connected.`);
  }

  const data = await provider.sync(range);
  return {
    data,
    syncedAt: new Date().toISOString(),
  };
}
