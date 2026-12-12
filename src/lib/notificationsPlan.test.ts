import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HABITS_REMINDER_CHANNEL_ID,
  HABITS_TIMER_CHANNEL_ID,
  buildNotificationPlan,
  computeNextReminderOccurrenceMs,
  computeStableNotificationId,
  countActiveNotificationRules,
  jsDayToCapacitorWeekday,
} from './notificationsPlan.ts';
import type { ActiveTimerState, Habit } from '../types/habit.ts';

function makeHabit(overrides: Partial<Habit>): Habit {
  return {
    id: 'h-1',
    name: 'Tập thể dục',
    type: 'count',
    section: 'daily',
    target: 1,
    unit: 'lần',
    weeklyDays: [0, 1, 2, 3, 4, 5, 6],
    quitStartedAt: null,
    sortOrder: 0,
    archived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deletedAt: null,
    ...overrides,
  };
}

test('jsDayToCapacitorWeekday maps JS 0=Sun..6=Sat to Capacitor 1=Sun..7=Sat', () => {
  assert.equal(jsDayToCapacitorWeekday(0), 1);
  assert.equal(jsDayToCapacitorWeekday(1), 2);
  assert.equal(jsDayToCapacitorWeekday(5), 6);
  assert.equal(jsDayToCapacitorWeekday(6), 7);
});

test('computeStableNotificationId returns deterministic positive 31-bit ints', () => {
  const a = computeStableNotificationId('rem:h1:r1:all');
  const b = computeStableNotificationId('rem:h1:r1:all');
  const c = computeStableNotificationId('rem:h1:r1:d1');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.ok(Number.isInteger(a) && a >= 1 && a <= 2_146_000_000);
});

test('computeNextReminderOccurrenceMs finds same-day future time and wraps to next matching weekday', () => {
  // Wednesday 2026-06-10 08:30 local
  const wedMorning = new Date(2026, 5, 10, 8, 30, 0, 0).getTime();

  // Reminder at 09:00 on Wednesday (jsDay 3) -> fires same day at 09:00
  const sameDay = computeNextReminderOccurrenceMs(9, 0, [3], wedMorning);
  assert.equal(sameDay, new Date(2026, 5, 10, 9, 0, 0, 0).getTime());

  // Reminder at 08:00 on Wednesday (already passed) -> wraps 7 days to next Wednesday 08:00
  const nextWeek = computeNextReminderOccurrenceMs(8, 0, [3], wedMorning);
  assert.equal(nextWeek, new Date(2026, 5, 17, 8, 0, 0, 0).getTime());

  // Empty days -> null
  assert.equal(computeNextReminderOccurrenceMs(9, 0, [], wedMorning), null);
});

test('buildNotificationPlan schedules daily, weekly, quit milestones, and active countdown cleanly', () => {
  const nowMs = new Date(2026, 5, 10, 10, 0, 0, 0).getTime();
  const habits: Habit[] = [
    makeHabit({
      id: 'h-daily',
      name: 'Đọc sách',
      reminders: [
        { id: 'r-all', hour: 21, minute: 30, days: [0, 1, 2, 3, 4, 5, 6], enabled: true, label: 'Đọc 20 trang' },
        { id: 'r-off', hour: 7, minute: 0, days: [1, 3, 5], enabled: false },
      ],
    }),
    makeHabit({
      id: 'h-weekly',
      name: 'Chạy bộ',
      reminders: [
        { id: 'r-mwf', hour: 6, minute: 15, days: [1, 3, 5], enabled: true },
      ],
    }),
    makeHabit({
      id: 'h-archived',
      name: 'Đã lưu trữ',
      archived: true,
      reminders: [{ id: 'r-arch', hour: 9, minute: 0, days: [1], enabled: true }],
    }),
    makeHabit({
      id: 'h-quit',
      name: 'Ngủ trước 12h',
      type: 'quit',
      quitStartedAt: new Date(nowMs - 12 * 3600 * 1000).toISOString(),
      quitMilestonesEnabled: true,
      quitMilestones: ['1d', '1w', '1y'], // 1d & 1w within 60 days; 1y beyond horizon
    }),
    makeHabit({
      id: 'h-timer',
      name: 'Học bài',
      type: 'timer',
    }),
  ];

  const activeTimer: ActiveTimerState = {
    habitId: 'h-timer',
    mode: 'countdown',
    targetSeconds: 25 * 60,
    startedAtMs: nowMs - 5 * 60 * 1000,
    accumulatedSeconds: 0,
  };

  assert.equal(countActiveNotificationRules(habits), 2);

  // Disabled globally -> empty plan
  assert.deepEqual(
    buildNotificationPlan({ habits, activeTimer, notificationsEnabled: false, lang: 'vi', nowMs }),
    [],
  );

  const plan = buildNotificationPlan({
    habits,
    activeTimer,
    notificationsEnabled: true,
    lang: 'vi',
    nowMs,
  });

  // 1 countdown + 1 daily reminder + 3 weekly weekday slots + 2 quit milestones (1d, 1w) = 7
  assert.equal(plan.length, 7);

  // Countdown notification
  const countdown = plan.find((p) => p.category === 'countdown');
  assert.ok(countdown);
  assert.equal(countdown.channelId, HABITS_TIMER_CHANNEL_ID);
  assert.equal(countdown.title, 'Học bài');
  assert.equal(countdown.schedule.kind, 'once');
  if (countdown.schedule.kind === 'once') {
    assert.equal(countdown.schedule.atMs, nowMs + 20 * 60 * 1000);
  }

  // Daily repeating reminder
  const daily = plan.find((p) => p.habitId === 'h-daily');
  assert.ok(daily);
  assert.equal(daily.channelId, HABITS_REMINDER_CHANNEL_ID);
  assert.equal(daily.body, 'Đọc 20 trang');
  assert.deepEqual(daily.schedule, {
    kind: 'repeating',
    hour: 21,
    minute: 30,
    jsDay: null,
    capacitorWeekday: null,
  });

  // Weekly repeating reminder (Mon=1->2, Wed=3->4, Fri=5->6)
  const weekly = plan.filter((p) => p.habitId === 'h-weekly');
  assert.equal(weekly.length, 3);
  assert.deepEqual(
    weekly.map((w) => (w.schedule.kind === 'repeating' ? w.schedule.capacitorWeekday : null)),
    [2, 4, 6],
  );

  // Quit milestones (1d and 1w scheduled; 1y outside 60d horizon)
  const milestones = plan.filter((p) => p.category === 'milestone');
  assert.equal(milestones.length, 2);
  assert.match(milestones[0].body, /1 ngày/);
  assert.match(milestones[1].body, /1 tuần/);
});
