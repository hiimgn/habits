import { HeartPulse } from 'lucide-react';
import {
  getHealthConnectAvailability,
  readHealthConnectRange,
  requestHealthConnectPermissions,
} from '@/integrations/healthConnectBridge';
import type {
  IntegrationMetricGroup,
  IntegrationProvider,
  IntegrationStatus,
  ProviderSyncState,
} from '@/integrations/types';
import type { AppSettings } from '@/types/habit';

export const healthConnectProvider: IntegrationProvider = {
  id: 'healthConnect',
  name: 'Health Connect',
  icon: HeartPulse,
  description: 'Đọc dữ liệu bước chân, giấc ngủ và tập luyện từ Hevy, COROS và các ứng dụng qua Android Health Connect.',
  isAvailable: async () => {
    const res = await getHealthConnectAvailability();
    return res.status === 'available';
  },
  getStatus: () => 'disconnected',
  connect: async () => {
    const availability = await getHealthConnectAvailability();
    if (availability.status === 'web_unsupported') {
      throw new Error('Health Connect chỉ hoạt động trên ứng dụng Android.');
    }
    if (availability.status === 'update_required') {
      throw new Error('Vui lòng cài hoặc cập nhật ứng dụng Health Connect từ Google Play.');
    }
    if (availability.status !== 'available') {
      throw new Error('Thiết bị chưa hỗ trợ Health Connect.');
    }
    const perm = await requestHealthConnectPermissions();
    if (!perm.hasCoreRead) {
      throw new Error('Bạn chưa cấp quyền đọc dữ liệu cho Health Connect.');
    }
  },
  disconnect: async () => {},
  supportedMetrics: ['workouts', 'daily', 'sleep'],
  sync: async (range) => readHealthConnectRange(range),
};

export const INTEGRATION_PROVIDERS: IntegrationProvider[] = [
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
