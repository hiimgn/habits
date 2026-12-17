import { QUIT_MILESTONES } from '@/lib/date';
import { displayHabitName } from './habitNames';
import type { Lang } from '@/lib/i18n';
import type { ActiveTimerState, Habit } from '@/types/habit';

export const HABITS_REMINDER_CHANNEL_ID = 'habits_reminders';
export const HABITS_TIMER_CHANNEL_ID = 'habits_timers';
export const TEST_NOTIFICATION_ID = 2_147_000_001;

const MAX_STABLE_ID = 2_146_000_000;
const MAX_PLANNED_NOTIFICATIONS = 180;
const MILESTONE_HORIZON_MS = 60 * 24 * 60 * 60 * 1000;
const MIN_FUTURE_LEAD_MS = 1_500;

export type NotificationCategory = 'reminder' | 'milestone' | 'countdown';

export type PlannedSchedule =
  | {
      kind: 'repeating';
      hour: number;
      minute: number;
      /** JS Date.getDay() 0..6, or null when repeating every day. */
      jsDay: number | null;
      /** Capacitor weekday 1=Sun..7=Sat, or null when repeating every day. */
      capacitorWeekday: number | null;
    }
  | {
      kind: 'once';
      atMs: number;
    };

export interface PlannedNotification {
  id: number;
  key: string;
  category: NotificationCategory;
  channelId: string;
  habitId: string;
  title: string;
  body: string;
  schedule: PlannedSchedule;
}

/**
 * Convert JS Date.getDay() (0 = Sunday .. 6 = Saturday)
 * to Capacitor LocalNotifications weekday (1 = Sunday .. 7 = Saturday).
 */
export function jsDayToCapacitorWeekday(jsDay: number): number {
  const normalized = ((Math.floor(jsDay) % 7) + 7) % 7;
  return normalized + 1;
}

/**
 * Deterministic positive 31-bit signed int in [1, MAX_STABLE_ID]
 * suitable for Android NotificationManager / AlarmManager integer IDs.
 */
export function computeStableNotificationId(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unsigned = hash >>> 0;
  return (unsigned % MAX_STABLE_ID) + 1;
}

/**
 * Normalize and deduplicate a reminder's weekday array into sorted JS days (0..6).
 */
export function normalizeReminderDays(days: number[] | undefined): number[] {
  if (!Array.isArray(days) || days.length === 0) return [];
  const seen = new Set<number>();
  for (const d of days) {
    if (typeof d === 'number' && Number.isFinite(d)) {
      const n = Math.floor(d);
      if (n >= 0 && n <= 6) seen.add(n);
    }
  }
  return Array.from(seen).sort((a, b) => a - b);
}

/**
 * Compute the next local-time timestamp (ms) strictly after `nowMs`
 * when a repeating reminder at `(hour, minute)` on `days` should fire.
 */
export function computeNextReminderOccurrenceMs(
  hour: number,
  minute: number,
  days: number[],
  nowMs: number,
): number | null {
  const validDays = normalizeReminderDays(days);
  if (validDays.length === 0) return null;

  const safeHour = Math.max(0, Math.min(23, Math.floor(hour)));
  const safeMinute = Math.max(0, Math.min(59, Math.floor(minute)));
  const allowed = new Set(validDays);
  const base = new Date(nowMs);

  for (let dayOffset = 0; dayOffset <= 7; dayOffset += 1) {
    const candidate = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate() + dayOffset,
      safeHour,
      safeMinute,
      0,
      0,
    );
    if (!allowed.has(candidate.getDay())) continue;
    if (candidate.getTime() > nowMs) {
      return candidate.getTime();
    }
  }
  return null;
}

/**
 * Count active enabled reminder rules across non-archived, non-deleted habits.
 */
export function countActiveNotificationRules(habits: Habit[]): number {
  let count = 0;
  for (const h of habits) {
    if (h.deletedAt || h.archived) continue;
    for (const rem of h.reminders ?? []) {
      if (rem.enabled && normalizeReminderDays(rem.days).length > 0) {
        count += 1;
      }
    }
  }
  return count;
}

function getDefaultReminderBody(lang: Lang): string {
  return lang === 'vi'
    ? 'Đã đến giờ thực hiện thói quen của bạn.'
    : 'Time to check in on your habit.';
}

function getMilestoneBody(milestoneLabel: string, lang: Lang): string {
  return lang === 'vi'
    ? `Chúc mừng! Bạn đã đạt cột mốc ${milestoneLabel}.`
    : `Congrats! You reached the ${milestoneLabel} milestone.`;
}

function getCountdownBody(lang: Lang): string {
  return lang === 'vi'
    ? 'Đã hết giờ đếm ngược!'
    : 'Countdown timer finished!';
}

export interface BuildNotificationPlanInput {
  habits: Habit[];
  activeTimer: ActiveTimerState | null;
  notificationsEnabled: boolean;
  lang: Lang;
  nowMs: number;
}

/**
 * Build the complete, deterministic notification schedule from current app state.
 * Includes:
 * 1. Repeating habit reminders (daily or per-weekday)
 * 2. Upcoming quit-habit milestone celebrations (within 60 days)
 * 3. Running countdown timer completion alert
 */
export function buildNotificationPlan({
  habits,
  activeTimer,
  notificationsEnabled,
  lang,
  nowMs,
}: BuildNotificationPlanInput): PlannedNotification[] {
  if (!notificationsEnabled) return [];

  const planned: PlannedNotification[] = [];
  const usedIds = new Set<number>();

  const pushUnique = (item: Omit<PlannedNotification, 'id'>) => {
    if (planned.length >= MAX_PLANNED_NOTIFICATIONS) return;
    let id = computeStableNotificationId(item.key);
    while (usedIds.has(id) || id === TEST_NOTIFICATION_ID) {
      id = (id % MAX_STABLE_ID) + 1;
    }
    usedIds.add(id);
    planned.push({ ...item, id });
  };

  // 1. Running countdown timer has highest priority (always scheduled first).
  if (
    activeTimer &&
    activeTimer.mode === 'countdown' &&
    typeof activeTimer.startedAtMs === 'number' &&
    Number.isFinite(activeTimer.startedAtMs)
  ) {
    const accumulatedMs =
      typeof activeTimer.accumulatedMs === 'number' && Number.isFinite(activeTimer.accumulatedMs)
        ? Math.max(0, activeTimer.accumulatedMs)
        : Math.max(0, activeTimer.accumulatedSeconds || 0) * 1000;
    const elapsedSinceStartMs = Math.max(0, nowMs - activeTimer.startedAtMs);
    const totalTargetMs = Math.max(1, activeTimer.targetSeconds) * 1000;
    const remainingMs = totalTargetMs - accumulatedMs - elapsedSinceStartMs;

    if (remainingMs > MIN_FUTURE_LEAD_MS) {
      const timerHabit = habits.find((h) => h.id === activeTimer.habitId && !h.deletedAt);
      const fireAtMs = Math.round(nowMs + remainingMs);
      pushUnique({
        key: `timer:${activeTimer.habitId}:${Math.round(activeTimer.startedAtMs)}`,
        category: 'countdown',
        channelId: HABITS_TIMER_CHANNEL_ID,
        habitId: activeTimer.habitId,
        title: timerHabit ? displayHabitName(timerHabit.name, lang) : 'Habits',
        body: getCountdownBody(lang),
        schedule: {
          kind: 'once',
          atMs: fireAtMs,
        },
      });
    }
  }

  // 2. Active habit reminders.
  const activeHabits = habits.filter((h) => !h.deletedAt && !h.archived);

  for (const habit of activeHabits) {
    for (const rem of habit.reminders ?? []) {
      if (!rem.enabled) continue;
      const days = normalizeReminderDays(rem.days);
      if (days.length === 0) continue;

      const hour = Math.max(0, Math.min(23, Math.floor(rem.hour)));
      const minute = Math.max(0, Math.min(59, Math.floor(rem.minute)));
      const customLabel = rem.label?.trim();
      const body = customLabel || getDefaultReminderBody(lang);

      if (days.length === 7) {
        pushUnique({
          key: `rem:${habit.id}:${rem.id}:all`,
          category: 'reminder',
          channelId: HABITS_REMINDER_CHANNEL_ID,
          habitId: habit.id,
          title: displayHabitName(habit.name, lang),
          body,
          schedule: {
            kind: 'repeating',
            hour,
            minute,
            jsDay: null,
            capacitorWeekday: null,
          },
        });
      } else {
        for (const jsDay of days) {
          pushUnique({
            key: `rem:${habit.id}:${rem.id}:d${jsDay}`,
            category: 'reminder',
            channelId: HABITS_REMINDER_CHANNEL_ID,
            habitId: habit.id,
            title: displayHabitName(habit.name, lang),
            body,
            schedule: {
              kind: 'repeating',
              hour,
              minute,
              jsDay,
              capacitorWeekday: jsDayToCapacitorWeekday(jsDay),
            },
          });
        }
      }
    }
  }

  // 3. Upcoming quit-habit milestone alerts (within next 60 days).
  for (const habit of activeHabits) {
    if (habit.type !== 'quit') continue;
    if (!habit.quitStartedAt || habit.quitPausedAt) continue;
    if (habit.quitMilestonesEnabled === false) continue;

    const startMs = new Date(habit.quitStartedAt).getTime();
    if (!Number.isFinite(startMs)) continue;
    const pausedMs = Math.max(0, habit.quitPausedMs || 0);

    const enabledMilestones = Array.isArray(habit.quitMilestones)
      ? QUIT_MILESTONES.filter((m) => habit.quitMilestones!.includes(m.id))
      : QUIT_MILESTONES;

    for (const m of enabledMilestones) {
      const fireAtMs = startMs + pausedMs + m.seconds * 1000;
      if (fireAtMs <= nowMs + MIN_FUTURE_LEAD_MS) continue;
      if (fireAtMs > nowMs + MILESTONE_HORIZON_MS) continue;

      const label = lang === 'vi' ? m.vi : m.en;
      pushUnique({
        key: `mile:${habit.id}:${m.id}:${startMs + pausedMs}`,
        category: 'milestone',
        channelId: HABITS_REMINDER_CHANNEL_ID,
        habitId: habit.id,
        title: displayHabitName(habit.name, lang),
        body: getMilestoneBody(label, lang),
        schedule: {
          kind: 'once',
          atMs: fireAtMs,
        },
      });
    }
  }

  return planned;
}
