import type {
  HealthConnectAutoSource,
  IntegrationMetricGroup,
  ProviderSyncState,
} from '@/integrations/types';
import type { Lang } from '@/lib/i18n';

export type HabitType = 'count' | 'timer' | 'quit' | 'mood' | 'weight' | 'journal' | 'task';
export type TaskPriority = 'none' | 'low' | 'medium' | 'high';
export type TaskRecurrence = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
export type HabitSection = 'daily' | 'other';
export type ResolvedTheme = 'dark' | 'light';
export type ThemeMode = ResolvedTheme | 'system';
export type ViewMode = 'compact' | 'weekly' | 'monthly' | 'yearly';
export type CompletedBehavior = 'keep' | 'bottom' | 'hide';
export type NavTab = 'habits' | 'journal' | 'calendar';

export type HabitGoalType = 'positive' | 'negative';
export type HabitGoalPeriod = 'day' | 'week' | 'month' | 'year' | 'custom';
export type HabitDayScheduleMode = 'everyDay' | 'specificDays' | 'daysPerWeek';

export interface HabitReminder {
  id: string;
  hour: number;
  minute: number;
  /** JS Date.getDay() convention: 0 = Sun, 1 = Mon .. 6 = Sat. */
  days: number[];
  enabled: boolean;
  label?: string;
}

export interface HabitList {
  id: string;
  name: string;
}

export interface MoodFactor {
  id: string;
  label: string;
}

export interface HabitDraft {
  name: string;
  type: HabitType;
  section: HabitSection;
  target: number;
  unit: string;
  unitPlural?: string;
  weeklyDays: number[];
  dayScheduleMode?: HabitDayScheduleMode;
  daysPerWeek?: number;
  goalType?: HabitGoalType;
  goalPeriod?: HabitGoalPeriod;
  customPeriodDays?: number;
  description?: string;
  listId?: string;
  stepAmount?: number;
  timerDefaultMode?: 'stopwatch' | 'countdown';
  timerDefaultCountdownSeconds?: number;
  reminders?: HabitReminder[];
  quitStartedAt?: string | null;
  quitMilestonesEnabled?: boolean;
  quitMilestones?: string[];
  weightGoalEnabled?: boolean;
  weightGoalKg?: number | null;
  moodFactors?: MoodFactor[];
  /** Optional automatic completion source from Android Health Connect. */
  healthAutoSource?: HealthConnectAutoSource;
}

export interface Habit {
  id: string;
  name: string;
  type: HabitType;
  section: HabitSection;
  /** Target count or minutes per active period (0 for quit/weight habits). */
  target: number;
  /** Unit label shown beside progress (e.g., "time", "min", "trang", "ly"). */
  unit: string;
  /** Optional plural unit label for custom units (e.g., "ounces"). */
  unitPlural?: string;
  /** Days of week using JS Date.getDay() convention: 0 = Sun, 1 = Mon .. 6 = Sat. */
  weeklyDays: number[];
  /** Schedule mode when goalPeriod === 'day'. */
  dayScheduleMode?: HabitDayScheduleMode;
  /** Target active days per week (1..7) when dayScheduleMode === 'daysPerWeek'. */
  daysPerWeek?: number;
  /** Goal direction: positive ("at least") or negative ("at most"). */
  goalType?: HabitGoalType;
  /** Goal evaluation window. */
  goalPeriod?: HabitGoalPeriod;
  /** Interval in days when goalPeriod === 'custom'. */
  customPeriodDays?: number;
  /** Optional description / motivation note. */
  description?: string;
  /** Optional custom list ID ('default' or custom list ID). */
  listId?: string;
  /** Increment added when tapping quick-action (+). Defaults to 1. */
  stepAmount?: number;
  /** Default timer tab when launching timer from this habit. */
  timerDefaultMode?: 'stopwatch' | 'countdown';
  /** Default countdown duration in seconds (defaults to 15 * 60). */
  timerDefaultCountdownSeconds?: number;
  /** Scheduled reminder alerts for this habit. */
  reminders?: HabitReminder[];
  /** ISO timestamp when current abstinence streak started (quit habits only). */
  quitStartedAt: string | null;
  /** ISO timestamp when tracking was paused (quit habits only). */
  quitPausedAt?: string | null;
  /** Cumulative milliseconds paused during the current streak (quit habits only). */
  quitPausedMs?: number;
  /** Optional ISO timestamp in the future to automatically resume tracking (quit habits only). */
  quitScheduledResumeAt?: string | null;
  /** Optional note saved for the scheduled resume entry (quit habits only). */
  quitScheduledResumeNote?: string;
  /** Whether quit milestone notifications are enabled (quit habits only). */
  quitMilestonesEnabled?: boolean;
  /** Enabled quit milestone IDs (e.g. '1d', '1w', '1m', '1y'). */
  quitMilestones?: string[];
  /** Whether target weight goal is enabled (weight habits only). */
  weightGoalEnabled?: boolean;
  /** Target body weight in kg (weight habits only, 20..300). */
  weightGoalKg?: number | null;
  /** Custom user-created factors affecting mood (mood habits only, max 30). */
  moodFactors?: MoodFactor[];
  /** Optional automatic completion source from Android Health Connect. */
  healthAutoSource?: HealthConnectAutoSource;
  /** Optional due date (YYYY-MM-DD) for task items only; null means no deadline. */
  dueDateKey?: string | null;
  /** Optional priority level for task items only ('none' | 'low' | 'medium' | 'high'). */
  priority?: TaskPriority;
  /** Optional recurrence schedule for task items with a dueDateKey. */
  taskRecurrence?: TaskRecurrence;
  /** Optional free-text note for task items only (max 500 chars). */
  note?: string;
  /** ISO timestamp when a task item was marked completed; null when incomplete. */
  completedAt?: string | null;
  /** Effective local YYYY-MM-DD date key when a task item was marked completed; null when incomplete. */
  completedDateKey?: string | null;
  sortOrder: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export type EntryKind = 'progress' | 'reset' | 'note' | 'measure' | 'skip' | 'pause' | 'resume';

export interface HabitEntry {
  id: string;
  habitId: string;
  /** Local effective date key (YYYY-MM-DD) respecting dayRolloverHour. */
  dateKey: string;
  kind: EntryKind;
  /** Delta progress amount (e.g., +1, -1, +30) or elapsed seconds for a quit reset. */
  value: number;
  /** Scale identifier for mood entries (100 for 0..100 scale; absent on legacy 1..5 entries). */
  valueScale?: 100;
  /** Selected influencing factor IDs for mood entries. */
  factorIds?: string[];
  note: string;
  /** Previous quit start timestamp stored when a quit habit is reset. */
  previousQuitStart?: string | null;
  /** False when logged without a specific clock time (date-only entry). */
  hasTime?: boolean;
  /** Explicit user-selected timestamp (ISO) for measure records; mirrors occurredAt when set. */
  timestamp?: string;
  occurredAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface AppSettings {
  language: Lang;
  theme: ThemeMode;
  viewMode: ViewMode;
  completedBehavior: CompletedBehavior;
  /** Hour (0..5) when a new tracking day begins (useful for late-night studying). */
  dayRolloverHour: number;
  /** OMV LAN URL (e.g. http://192.168.1.50:1606). Empty = auto-detect origin on web. */
  serverUrl: string;
  syncPin: string;
  autoSync: boolean;
  /** Master toggle for local habit reminders, quit milestones, and countdown alerts. */
  notificationsEnabled?: boolean;
  /** User-created custom habit lists for grouping/filtering. */
  customLists?: HabitList[];
  /** Single authoritative provider ID per metric group to avoid double counting. */
  preferredMetricSources?: Partial<Record<IntegrationMetricGroup, string | null>>;
  /** Persisted connection status and last sync timestamp per provider ID. */
  integrationStates?: Record<string, ProviderSyncState>;
  /** Automatically sync Health Connect data when opening or resuming the app. */
  healthConnectAutoSync?: boolean;
}

export interface TimerLap {
  id: string;
  lapNumber: number;
  cumulativeMs: number;
  splitMs: number;
}

export interface TimerEvent {
  id: string;
  kind: 'start' | 'lap' | 'pause' | 'resume';
  atMs: number;
}

export interface ActiveTimerState {
  habitId: string;
  mode: 'stopwatch' | 'countdown';
  targetSeconds: number;
  startedAtMs: number | null;
  accumulatedSeconds: number;
  accumulatedMs?: number;
  laps?: TimerLap[];
  events?: TimerEvent[];
}

export interface SyncStatusInfo {
  state: 'idle' | 'syncing' | 'success' | 'error';
  message: string;
  lastSyncedAt: string | null;
}
