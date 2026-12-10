import { HeartPulse, Watch } from 'lucide-react';
import type {
  IntegrationMetricGroup,
  IntegrationProvider,
  IntegrationStatus,
  NormalizedData,
  ProviderSyncState,
} from '@/integrations/types';
import type { AppSettings } from '@/types/habit';

function createEmptyNormalizedData(): NormalizedData {
  return {
    sleep: [],
    daily: [],
    workouts: [],
    stress: [],
  };
}

export const corosProvider: IntegrationProvider = {
  id: 'coros',
  name: 'COROS',
  icon: Watch,
  description: 'Đồng bộ giấc ngủ, nhịp tim và buổi chạy bộ từ đồng hồ COROS.',
  isAvailable: () => false,
  getStatus: () => 'comingSoon',
  connect: async () => {
    throw new Error('COROS integration is coming soon.');
  },
  disconnect: async () => {},
  supportedMetrics: ['sleep', 'daily', 'workouts', 'stress'],
  sync: async () => createEmptyNormalizedData(),
};

export const healthConnectProvider: IntegrationProvider = {
  id: 'healthConnect',
  name: 'Health Connect',
  icon: HeartPulse,
  description: 'Đọc dữ liệu bước chân, giấc ngủ và tập luyện trên Android Health Connect.',
  isAvailable: () => false,
  getStatus: () => 'comingSoon',
  connect: async () => {
    throw new Error('Health Connect integration is coming soon.');
  },
  disconnect: async () => {},
  supportedMetrics: ['sleep', 'daily', 'workouts', 'stress'],
  sync: async () => createEmptyNormalizedData(),
};

export const INTEGRATION_PROVIDERS: IntegrationProvider[] = [
  corosProvider,
  healthConnectProvider,
];

export const METRIC_GROUPS: IntegrationMetricGroup[] = ['sleep', 'daily', 'workouts', 'stress'];

export function getIntegrationProviders(): IntegrationProvider[] {
  return INTEGRATION_PROVIDERS;
}

export function getIntegrationProviderById(id: string | null | undefined): IntegrationProvider | null {
  if (!id) return null;
  return INTEGRATION_PROVIDERS.find((p) => p.id === id) ?? null;
}

export function getEffectiveProviderStatus(
  provider: IntegrationProvider,
  integrationStates?: Record<string, ProviderSyncState>,
): IntegrationStatus {
  const nativeStatus = provider.getStatus();
  if (nativeStatus === 'comingSoon') {
    return 'comingSoon';
  }
  return integrationStates?.[provider.id]?.status ?? nativeStatus;
}

export function getConnectedProvidersForMetric(
  metricGroup: IntegrationMetricGroup,
  settings: Pick<AppSettings, 'integrationStates'>,
): IntegrationProvider[] {
  return INTEGRATION_PROVIDERS.filter((provider) => {
    if (!provider.supportedMetrics.includes(metricGroup)) return false;
    return getEffectiveProviderStatus(provider, settings.integrationStates) === 'connected';
  });
}

/**
 * Resolve the single authoritative source for a metric group so metrics are never double-counted.
 * Auto-selects the first connected provider supporting that group when none is chosen yet.
 */
export function resolvePreferredMetricSource(
  metricGroup: IntegrationMetricGroup,
  settings: Pick<AppSettings, 'preferredMetricSources' | 'integrationStates'>,
): string | null {
  const connected = getConnectedProvidersForMetric(metricGroup, settings);
  if (connected.length === 0) return null;

  const preferredId = settings.preferredMetricSources?.[metricGroup];
  if (preferredId && connected.some((p) => p.id === preferredId)) {
    return preferredId;
  }
  return connected[0].id;
}
