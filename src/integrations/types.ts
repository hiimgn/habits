import type { LucideIcon } from 'lucide-react';

export type IntegrationStatus = 'disconnected' | 'connected' | 'error' | 'comingSoon';

export type IntegrationMetricGroup = 'sleep' | 'daily' | 'workouts' | 'stress';

export const INTEGRATION_TIMEZONE = 'Asia/Ho_Chi_Minh' as const;

export interface IntegrationDateRange {
  /** Inclusive start date (YYYY-MM-DD in Asia/Ho_Chi_Minh). */
  startDateKey: string;
  /** Inclusive end date (YYYY-MM-DD in Asia/Ho_Chi_Minh). */
  endDateKey: string;
}

export interface SleepDay {
  /** Wake-up date (YYYY-MM-DD in Asia/Ho_Chi_Minh); overnight sleep is attributed to wake-up date. */
  dateKey: string;
  /** ISO-8601 timestamp with +07:00 offset or UTC instant interpreted in Asia/Ho_Chi_Minh. */
  bedtimeAt: string;
  /** ISO-8601 wake-up timestamp. */
  wakeAt: string;
  durationMinutes: number;
  deepMinutes?: number;
  lightMinutes?: number;
  remMinutes?: number;
  awakeMinutes?: number;
  score?: number;
  sourceProviderId: string;
}

export interface DailyActivity {
  /** Local date (YYYY-MM-DD in Asia/Ho_Chi_Minh). */
  dateKey: string;
  steps: number;
  activeCaloriesKcal: number;
  totalCaloriesKcal?: number;
  distanceMeters?: number;
  activeMinutes?: number;
  sourceProviderId: string;
}

export interface Workout {
  id: string;
  /** Local start date (YYYY-MM-DD in Asia/Ho_Chi_Minh). */
  dateKey: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  sportType: string;
  caloriesKcal?: number;
  distanceMeters?: number;
  avgHeartRateBpm?: number;
  sourceProviderId: string;
}

export interface StressDay {
  /** Local date (YYYY-MM-DD in Asia/Ho_Chi_Minh). */
  dateKey: string;
  averageLevel: number;
  minLevel?: number;
  maxLevel?: number;
  restingHeartRateBpm?: number;
  sourceProviderId: string;
}

export interface NormalizedData {
  sleep: SleepDay[];
  daily: DailyActivity[];
  workouts: Workout[];
  stress: StressDay[];
}

export interface ProviderSyncState {
  status: IntegrationStatus;
  lastSyncedAt: string | null;
  lastError?: string | null;
}

export type PreferredMetricSources = Record<IntegrationMetricGroup, string | null>;

export interface IntegrationProvider {
  id: string;
  name: string;
  icon: LucideIcon;
  description: string;
  isAvailable(): boolean | Promise<boolean>;
  getStatus(): IntegrationStatus;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  supportedMetrics: IntegrationMetricGroup[];
  sync(range: IntegrationDateRange): Promise<NormalizedData>;
}
