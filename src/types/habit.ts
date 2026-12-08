import type { Lang } from '@/lib/i18n';

export type HabitType = 'count' | 'timer' | 'quit' | 'mood' | 'weight' | 'task';
export type HabitSection = 'daily' | 'other';
export type ThemeMode = 'oled' | 'dark' | 'light';
export type ViewMode = 'compact' | 'weekly' | 'monthly' | 'yearly';
export type CompletedBehavior = 'keep' | 'bottom' | 'hide';
export type NavTab = 'habits' | 'journal' | 'calendar' | 'stats' | 'settings';

export interface HabitDraft {
  name: string;
  type: HabitType;
  section: HabitSection;
  target: number;
  unit: string;
  weeklyDays: number[];
}

export interface Habit {
  id: string;
  name: string;
  type: HabitType;
  section: HabitSection;
  /** Target count or minutes per active day (0 for quit/weight habits). */
  target: number;
  /** Unit label shown beside progress (e.g., "time", "min", "trang", "ly"). */
  unit: string;
  /** Days of week using JS Date.getDay() convention: 0 = Sun, 1 = Mon .. 6 = Sat. */
  weeklyDays: number[];
  /** ISO timestamp when current abstinence streak started (quit habits only). */
  quitStartedAt: string | null;
  /** Optional due date (YYYY-MM-DD) for task items only; null means no deadline. */
  dueDateKey?: string | null;
  sortOrder: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export type EntryKind = 'progress' | 'reset' | 'note' | 'measure' | 'skip';

export interface HabitEntry {
  id: string;
  habitId: string;
  /** Local effective date key (YYYY-MM-DD) respecting dayRolloverHour. */
  dateKey: string;
  kind: EntryKind;
  /** Delta progress amount (e.g., +1, -1, +30) or elapsed seconds for a quit reset. */
  value: number;
  note: string;
  /** Previous quit start timestamp stored when a quit habit is reset. */
  previousQuitStart?: string | null;
  /** False when logged without a specific clock time (date-only entry). */
  hasTime?: boolean;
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
