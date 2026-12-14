import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  INTEGRATION_TIMEZONE,
  type HealthConnectAvailability,
  type IntegrationDateRange,
  type NormalizedData,
} from '@/integrations/types';

export interface HealthConnectPermissionResult {
  granted: string[];
  allGranted: boolean;
  hasCoreRead: boolean;
  hasHistoryRead?: boolean;
}

export interface HealthConnectAvailabilityResult {
  status: HealthConnectAvailability;
  sdkStatus?: number;
}

interface HealthConnectNativePlugin {
  getAvailability(): Promise<{ status: 'available' | 'update_required' | 'unavailable'; sdkStatus: number }>;
  checkPermissions(): Promise<HealthConnectPermissionResult>;
  requestPermissions(): Promise<HealthConnectPermissionResult>;
  openHealthConnectSettings(): Promise<void>;
  readRange(options: {
    startDateKey: string;
    endDateKey: string;
    timeZone?: string;
  }): Promise<NormalizedData>;
}

const NativeHealthConnect = registerPlugin<HealthConnectNativePlugin>('HealthConnect');

interface MockHealthConnectBridge {
  availability?: HealthConnectAvailability;
  hasCoreRead?: boolean;
  data?: NormalizedData;
}

function getMockBridge(): MockHealthConnectBridge | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { __HABITS_MOCK_HEALTH_CONNECT__?: MockHealthConnectBridge })
    .__HABITS_MOCK_HEALTH_CONNECT__;
  return candidate ?? null;
}

export function isAndroidNativeHealthConnectPlatform(): boolean {
  if (getMockBridge()) return true;
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function getHealthConnectAvailability(): Promise<HealthConnectAvailabilityResult> {
  const mock = getMockBridge();
  if (mock) {
    return { status: mock.availability ?? 'available' };
  }
  if (!isAndroidNativeHealthConnectPlatform()) {
    return { status: 'web_unsupported' };
  }
  try {
    return await NativeHealthConnect.getAvailability();
  } catch {
    return { status: 'unavailable' };
  }
}

export async function checkHealthConnectPermissions(): Promise<HealthConnectPermissionResult> {
  const mock = getMockBridge();
  if (mock) {
    const ok = mock.hasCoreRead !== false;
    return {
      granted: ok ? ['READ_EXERCISE', 'READ_STEPS', 'READ_SLEEP'] : [],
      allGranted: ok,
      hasCoreRead: ok,
    };
  }
  if (!isAndroidNativeHealthConnectPlatform()) {
    return { granted: [], allGranted: false, hasCoreRead: false };
  }
  try {
    return await NativeHealthConnect.checkPermissions();
  } catch {
    return { granted: [], allGranted: false, hasCoreRead: false };
  }
}

export async function requestHealthConnectPermissions(): Promise<HealthConnectPermissionResult> {
  const mock = getMockBridge();
  if (mock) {
    mock.hasCoreRead = true;
    return {
      granted: ['READ_EXERCISE', 'READ_STEPS', 'READ_SLEEP'],
      allGranted: true,
      hasCoreRead: true,
    };
  }
  if (!isAndroidNativeHealthConnectPlatform()) {
    throw new Error('Health Connect chỉ khả dụng trên ứng dụng Android.');
  }
  return await NativeHealthConnect.requestPermissions();
}

export async function openHealthConnectSettings(): Promise<void> {
  const mock = getMockBridge();
  if (mock) return;
  if (!isAndroidNativeHealthConnectPlatform()) return;
  await NativeHealthConnect.openHealthConnectSettings();
}

export async function readHealthConnectRange(
  range: IntegrationDateRange,
): Promise<NormalizedData> {
  const mock = getMockBridge();
  if (mock) {
    const data = mock.data ?? { workouts: [], daily: [], sleep: [], stress: [] };
    return {
      workouts: (data.workouts ?? []).filter(
        (w) => w.dateKey >= range.startDateKey && w.dateKey <= range.endDateKey,
      ),
      daily: (data.daily ?? []).filter(
        (d) => d.dateKey >= range.startDateKey && d.dateKey <= range.endDateKey,
      ),
      sleep: (data.sleep ?? []).filter(
        (s) => s.dateKey >= range.startDateKey && s.dateKey <= range.endDateKey,
      ),
      stress: [],
    };
  }
  if (!isAndroidNativeHealthConnectPlatform()) {
    return { workouts: [], daily: [], sleep: [], stress: [] };
  }
  const tz =
    Intl.DateTimeFormat().resolvedOptions().timeZone || INTEGRATION_TIMEZONE;
  const result = await NativeHealthConnect.readRange({
    startDateKey: range.startDateKey,
    endDateKey: range.endDateKey,
    timeZone: tz,
  });
  return {
    workouts: Array.isArray(result?.workouts) ? result.workouts : [],
    daily: Array.isArray(result?.daily) ? result.daily : [],
    sleep: Array.isArray(result?.sleep) ? result.sleep : [],
    stress: Array.isArray(result?.stress) ? result.stress : [],
  };
}
