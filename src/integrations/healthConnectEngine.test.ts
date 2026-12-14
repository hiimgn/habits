import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyWorkoutCategory,
  computeHealthPeriodSummary,
  deduplicateWorkouts,
  formatSingleWorkoutSummary,
  mergeHealthConnectCache,
  reconcileHealthConnectEntries,
} from './healthConnectEngine';
import type { NormalizedData, Workout } from './types';
import type { Habit, HabitEntry } from '../types/habit';

function makeHabit(overrides: Partial<Habit>): Habit {
  return {
    id: 'habit-exercise',
    name: 'Tập thể dục',
    type: 'count',
    section: 'daily',
    target: 1,
    unit: 'lần',
    weeklyDays: [0, 1, 2, 3, 4, 5, 6],
    quitStartedAt: null,
    sortOrder: 0,
    archived: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    deletedAt: null,
    ...overrides,
  };
}

test('deduplicateWorkouts merges overlapping Hevy + COROS gym session and keeps Hevy title + COROS calories', () => {
  const hevyPull: Workout = {
    id: 'hevy-1',
    dateKey: '2026-12-10',
    startedAt: '2026-12-10T17:30:00+07:00',
    endedAt: '2026-12-10T18:25:00+07:00',
    durationSeconds: 55 * 60,
    sportType: 'strength',
    title: 'Kéo',
    sourcePackage: 'com.hevy',
    sourceProviderId: 'healthConnect',
  };
  const corosWatch: Workout = {
    id: 'coros-1',
    dateKey: '2026-12-10',
    startedAt: '2026-12-10T17:32:00+07:00',
    endedAt: '2026-12-10T18:27:00+07:00',
    durationSeconds: 55 * 60,
    sportType: 'strength',
    caloriesKcal: 340,
    sourcePackage: 'com.yf.smart.coros',
    sourceProviderId: 'healthConnect',
  };
  const corosRun: Workout = {
    id: 'coros-2',
    dateKey: '2026-12-11',
    startedAt: '2026-12-11T06:00:00+07:00',
    endedAt: '2026-12-11T06:32:00+07:00',
    durationSeconds: 32 * 60,
    sportType: 'running',
    distanceMeters: 5200,
    caloriesKcal: 390,
    sourcePackage: 'com.yf.smart.coros',
    sourceProviderId: 'healthConnect',
  };

  const deduped = deduplicateWorkouts([corosWatch, hevyPull, corosRun]);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].title, 'Kéo');
  assert.equal(deduped[0].sourcePackage, 'com.hevy');
  assert.equal(deduped[0].caloriesKcal, 340);
  assert.equal(classifyWorkoutCategory(deduped[0]), 'strength');
  assert.equal(classifyWorkoutCategory(deduped[1]), 'running');
  assert.equal(formatSingleWorkoutSummary(deduped[0], 'vi'), 'Hevy · Kéo · 55 phút');
  assert.equal(formatSingleWorkoutSummary(deduped[1], 'vi'), 'COROS · Chạy bộ · 5.2 km · 32 phút');
});

test('reconcileHealthConnectEntries is idempotent and respects existing manual stretching logs', () => {
  const exerciseHabit = makeHabit({
    id: 'h-ex',
    healthAutoSource: 'workout_any',
  });
  const stepsHabit = makeHabit({
    id: 'h-steps',
    name: 'Đi bộ',
    target: 8000,
    unit: 'bước',
    healthAutoSource: 'steps',
  });
  const sleepHabit = makeHabit({
    id: 'h-sleep',
    name: 'Ngủ đủ giấc',
    target: 7,
    unit: 'giờ',
    healthAutoSource: 'sleep',
  });

  const data: NormalizedData = {
    workouts: [
      {
        id: 'hevy-pull',
        dateKey: '2026-12-10',
        startedAt: '2026-12-10T18:00:00+07:00',
        endedAt: '2026-12-10T18:55:00+07:00',
        durationSeconds: 55 * 60,
        sportType: 'strength',
        title: 'Kéo',
        sourcePackage: 'com.hevy',
        sourceProviderId: 'healthConnect',
      },
      {
        id: 'coros-run',
        dateKey: '2026-12-11',
        startedAt: '2026-12-11T06:00:00+07:00',
        endedAt: '2026-12-11T06:30:00+07:00',
        durationSeconds: 30 * 60,
        sportType: 'running',
        distanceMeters: 5000,
        sourcePackage: 'com.yf.smart.coros',
        sourceProviderId: 'healthConnect',
      },
    ],
    daily: [
      {
        dateKey: '2026-12-10',
        steps: 9420,
        activeCaloriesKcal: 450,
        sourceProviderId: 'healthConnect',
      },
    ],
    sleep: [
      {
        dateKey: '2026-12-10',
        bedtimeAt: '2026-12-09T23:30:00+07:00',
        wakeAt: '2026-12-10T07:00:00+07:00',
        durationMinutes: 450,
        sourceProviderId: 'healthConnect',
      },
    ],
    stress: [],
  };

  const manualEntry: HabitEntry = {
    id: 'manual-1',
    habitId: 'h-ex',
    dateKey: '2026-12-11',
    kind: 'progress',
    value: 1,
    note: 'Giãn cơ ở nhà',
    occurredAt: '2026-12-11T08:00:00+07:00',
    updatedAt: '2026-12-11T08:00:00+07:00',
    deletedAt: null,
  };

  const firstPass = reconcileHealthConnectEntries({
    habits: [exerciseHabit, stepsHabit, sleepHabit],
    existingEntries: [manualEntry],
    data,
    nowIso: '2026-12-11T10:00:00.000Z',
    lang: 'vi',
  });

  assert.equal(firstPass.entriesToUpsert.length, 3);
  const exEntry = firstPass.entriesToUpsert.find((e) => e.habitId === 'h-ex');
  assert.equal(exEntry?.id, 'hc:h-ex:2026-12-10:workout');
  assert.equal(exEntry?.value, 1);
  assert.equal(exEntry?.note, 'Hevy · Kéo · 55 phút');

  const stepsEntry = firstPass.entriesToUpsert.find((e) => e.habitId === 'h-steps');
  assert.equal(stepsEntry?.value, 9420);

  const sleepEntry = firstPass.entriesToUpsert.find((e) => e.habitId === 'h-sleep');
  assert.equal(sleepEntry?.value, 7.5);

  const secondPass = reconcileHealthConnectEntries({
    habits: [exerciseHabit, stepsHabit, sleepHabit],
    existingEntries: [manualEntry, ...firstPass.entriesToUpsert],
    data,
    nowIso: '2026-12-11T10:05:00.000Z',
    lang: 'vi',
  });
  assert.equal(secondPass.entriesToUpsert.length, 0);
});

test('mergeHealthConnectCache preserves prior months and computeHealthPeriodSummary aggregates cleanly', () => {
  const novData: NormalizedData = {
    workouts: [
      {
        id: 'nov-1',
        dateKey: '2026-11-20',
        startedAt: '2026-11-20T18:00:00+07:00',
        endedAt: '2026-11-20T19:00:00+07:00',
        durationSeconds: 3600,
        sportType: 'strength',
        title: 'Đẩy',
        sourcePackage: 'com.hevy',
        sourceProviderId: 'healthConnect',
      },
    ],
    daily: [{ dateKey: '2026-11-20', steps: 7000, activeCaloriesKcal: 300, sourceProviderId: 'healthConnect' }],
    sleep: [],
    stress: [],
  };

  const decData: NormalizedData = {
    workouts: [
      {
        id: 'dec-hevy',
        dateKey: '2026-12-05',
        startedAt: '2026-12-05T17:00:00+07:00',
        endedAt: '2026-12-05T18:00:00+07:00',
        durationSeconds: 3600,
        sportType: 'strength',
        title: 'Chân',
        sourcePackage: 'com.hevy',
        sourceProviderId: 'healthConnect',
      },
      {
        id: 'dec-coros-dup',
        dateKey: '2026-12-05',
        startedAt: '2026-12-05T17:02:00+07:00',
        endedAt: '2026-12-05T18:01:00+07:00',
        durationSeconds: 3540,
        sportType: 'strength',
        sourcePackage: 'com.yf.smart.coros',
        sourceProviderId: 'healthConnect',
      },
      {
        id: 'dec-run',
        dateKey: '2026-12-07',
        startedAt: '2026-12-07T06:00:00+07:00',
        endedAt: '2026-12-07T06:30:00+07:00',
        durationSeconds: 1800,
        sportType: 'running',
        distanceMeters: 5400,
        sourcePackage: 'com.yf.smart.coros',
        sourceProviderId: 'healthConnect',
      },
    ],
    daily: [
      { dateKey: '2026-12-05', steps: 8000, activeCaloriesKcal: 400, sourceProviderId: 'healthConnect' },
      { dateKey: '2026-12-07', steps: 10000, activeCaloriesKcal: 500, sourceProviderId: 'healthConnect' },
    ],
    sleep: [
      {
        dateKey: '2026-12-05',
        bedtimeAt: '2026-12-04T23:00:00+07:00',
        wakeAt: '2026-12-05T06:30:00+07:00',
        durationMinutes: 450,
        sourceProviderId: 'healthConnect',
      },
      {
        dateKey: '2026-12-07',
        bedtimeAt: '2026-12-06T23:30:00+07:00',
        wakeAt: '2026-12-07T06:30:00+07:00',
        durationMinutes: 420,
        sourceProviderId: 'healthConnect',
      },
    ],
    stress: [],
  };

  const cache1 = mergeHealthConnectCache(null, novData, '2026-11-21T00:00:00.000Z');
  const cache2 = mergeHealthConnectCache(cache1, decData, '2026-12-08T00:00:00.000Z');

  assert.equal(cache2.workouts.length, 4);

  const decSummary = computeHealthPeriodSummary(cache2, '2026-12-01', '2026-12-31');
  assert.equal(decSummary.hasAnyData, true);
  assert.equal(decSummary.workoutCount, 2);
  assert.equal(decSummary.strengthCount, 1);
  assert.equal(decSummary.runningCount, 1);
  assert.equal(decSummary.totalWorkoutMinutes, 90);
  assert.equal(decSummary.totalRunningKm, 5.4);
  assert.equal(decSummary.avgDailySteps, 9000);
  assert.equal(decSummary.stepsDays, 2);
  assert.equal(decSummary.avgSleepMinutes, 435);
  assert.equal(decSummary.sleepDays, 2);

  const novSummary = computeHealthPeriodSummary(cache2, '2026-11-01', '2026-11-30');
  assert.equal(novSummary.workoutCount, 1);
  assert.equal(novSummary.strengthCount, 1);
  assert.equal(novSummary.avgDailySteps, 7000);
});

test('reconcileHealthConnectEntries supports calories & distance and soft-deletes stale source entries on switch', () => {
  const kcalHabit = makeHabit({
    id: 'h-kcal',
    name: 'Calo tiêu thụ',
    type: 'count',
    target: 500,
    unit: 'kcal',
    healthAutoSource: 'calories',
  });
  const distHabit = makeHabit({
    id: 'h-dist',
    name: 'Quãng đường',
    type: 'count',
    target: 5,
    unit: 'km',
    healthAutoSource: 'distance',
  });
  const staleWorkoutEntry = {
    id: 'hc:h-kcal:2026-12-12:workout',
    habitId: 'h-kcal',
    dateKey: '2026-12-12',
    kind: 'progress' as const,
    value: 1,
    note: 'COROS · Chạy trong nhà · 36 phút',
    occurredAt: '2026-12-12T18:00:00.000Z',
    updatedAt: '2026-12-12T18:00:00.000Z',
    deletedAt: null,
  };
  const res = reconcileHealthConnectEntries({
    habits: [kcalHabit, distHabit],
    existingEntries: [staleWorkoutEntry],
    data: {
      workouts: [],
      daily: [
        {
          dateKey: '2026-12-12',
          steps: 8200,
          activeCaloriesKcal: 485,
          distanceMeters: 6240,
          sourceProviderId: 'healthConnect',
        },
      ],
      sleep: [],
      stress: [],
    },
    nowIso: '2026-12-13T10:00:00.000Z',
    lang: 'vi',
  });

  const deletedStale = res.entriesToUpsert.find((e) => e.id === 'hc:h-kcal:2026-12-12:workout');
  assert.equal(deletedStale?.deletedAt, '2026-12-13T10:00:00.000Z');
  const kcalEntry = res.entriesToUpsert.find((e) => e.id === 'hc:h-kcal:2026-12-12:calories');
  assert.equal(kcalEntry?.value, 485);
  const distEntry = res.entriesToUpsert.find((e) => e.id === 'hc:h-dist:2026-12-12:distance');
  assert.equal(distEntry?.value, 6.2);
});

test('mergeHealthConnectCache prunes deleted workouts within range and reconcile soft-deletes overridden binary hc entry', () => {
  const initialCache = mergeHealthConnectCache(
    null,
    {
      workouts: [
        {
          id: 'nov-keep',
          dateKey: '2026-11-20',
          startedAt: '2026-11-20T18:00:00+07:00',
          endedAt: '2026-11-20T19:00:00+07:00',
          durationSeconds: 3600,
          sportType: 'strength',
          sourcePackage: 'com.hevy',
          sourceProviderId: 'healthConnect',
        },
        {
          id: 'dec-deleted',
          dateKey: '2026-12-10',
          startedAt: '2026-12-10T18:00:00+07:00',
          endedAt: '2026-12-10T19:00:00+07:00',
          durationSeconds: 3600,
          sportType: 'running',
          sourcePackage: 'com.yf.smart.coros',
          sourceProviderId: 'healthConnect',
        },
      ],
      daily: [],
      sleep: [],
      stress: [],
    },
    '2026-12-10T20:00:00.000Z',
  );

  const prunedCache = mergeHealthConnectCache(
    initialCache,
    { workouts: [], daily: [], sleep: [], stress: [] },
    '2026-12-11T08:00:00.000Z',
    { startDateKey: '2026-12-01', endDateKey: '2026-12-14' },
  );
  assert.equal(prunedCache.workouts.length, 1);
  assert.equal(prunedCache.workouts[0].id, 'nov-keep');

  const binaryHabit = makeHabit({ id: 'h-bin', target: 1, healthAutoSource: 'workout_any' });
  const manualOverride: HabitEntry = {
    id: 'm-1',
    habitId: 'h-bin',
    dateKey: '2026-12-10',
    kind: 'progress',
    value: 1,
    note: 'Tập tại nhà',
    occurredAt: '2026-12-10T07:00:00.000Z',
    updatedAt: '2026-12-10T07:00:00.000Z',
    deletedAt: null,
  };
  const existingHc: HabitEntry = {
    id: 'hc:h-bin:2026-12-10:workout',
    habitId: 'h-bin',
    dateKey: '2026-12-10',
    kind: 'progress',
    value: 1,
    note: 'Hevy · Kéo · 55 phút',
    occurredAt: '2026-12-10T18:55:00.000Z',
    updatedAt: '2026-12-10T19:00:00.000Z',
    deletedAt: null,
  };
  const reconciled = reconcileHealthConnectEntries({
    habits: [binaryHabit],
    existingEntries: [manualOverride, existingHc],
    data: {
      workouts: [
        {
          id: 'hevy-1',
          dateKey: '2026-12-10',
          startedAt: '2026-12-10T18:00:00+07:00',
          endedAt: '2026-12-10T18:55:00+07:00',
          durationSeconds: 3300,
          sportType: 'strength',
          sourcePackage: 'com.hevy',
          sourceProviderId: 'healthConnect',
        },
      ],
      daily: [],
      sleep: [],
      stress: [],
    },
    nowIso: '2026-12-11T09:00:00.000Z',
    lang: 'vi',
  });
  assert.equal(reconciled.entriesToUpsert.length, 1);
  assert.equal(reconciled.entriesToUpsert[0].id, 'hc:h-bin:2026-12-10:workout');
  assert.equal(reconciled.entriesToUpsert[0].deletedAt, '2026-12-11T09:00:00.000Z');
});
