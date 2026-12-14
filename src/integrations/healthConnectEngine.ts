import type {
  DailyActivity,
  HealthConnectAutoSource,
  HealthConnectCache,
  HealthPeriodSummary,
  NormalizedData,
  SleepDay,
  Workout,
} from '@/integrations/types';
import { isHoursUnit, isMinutesUnit } from '@/lib/date';
import type { Habit, HabitEntry } from '@/types/habit';

export type WorkoutCategory = 'strength' | 'running' | 'other';

export const HEALTH_CONNECT_ENTRY_PREFIX = 'hc:';

export function isHealthConnectEntryId(id: string): boolean {
  return id.startsWith(HEALTH_CONNECT_ENTRY_PREFIX);
}

export function createEmptyHealthConnectCache(): HealthConnectCache {
  return {
    workouts: [],
    daily: [],
    sleep: [],
    updatedAt: null,
  };
}

export function getWorkoutSourceLabel(sourcePackage?: string): string {
  const pkg = (sourcePackage ?? '').trim().toLowerCase();
  if (!pkg) return 'Health Connect';
  if (pkg.includes('hevy')) return 'Hevy';
  if (pkg.includes('coros')) return 'COROS';
  if (pkg.includes('strava')) return 'Strava';
  if (pkg.includes('garmin')) return 'Garmin';
  if (pkg.includes('shealth') || pkg.includes('samsung')) return 'Samsung Health';
  if (pkg.includes('fitbit')) return 'Fitbit';
  if (pkg.includes('google.android.apps.fitness')) return 'Google Fit';
  if (pkg.includes('strong')) return 'Strong';
  return 'Health Connect';
}

export function isHevyPackage(sourcePackage?: string): boolean {
  return (sourcePackage ?? '').trim().toLowerCase().includes('hevy');
}

export function isCorosPackage(sourcePackage?: string): boolean {
  return (sourcePackage ?? '').trim().toLowerCase().includes('coros');
}

export function classifyWorkoutCategory(workout: Workout): WorkoutCategory {
  const sport = (workout.sportType ?? '').trim().toLowerCase();
  if (sport === 'running' || sport === 'run' || sport === 'trail_running') {
    return 'running';
  }
  if (
    sport === 'strength' ||
    sport === 'weightlifting' ||
    sport === 'strength_training' ||
    sport === 'gym' ||
    sport === 'calisthenics'
  ) {
    return 'strength';
  }
  if (isHevyPackage(workout.sourcePackage)) {
    return 'strength';
  }
  const title = (workout.title ?? '').toLowerCase();
  if (title.includes('chạy') || title.includes('run')) {
    return 'running';
  }
  return 'other';
}

function parseMs(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : NaN;
}

function areWorkoutsCompatibleForMerge(a: Workout, b: Workout): boolean {
  const aCat = classifyWorkoutCategory(a);
  const bCat = classifyWorkoutCategory(b);
  if (aCat === bCat) {
    const aSport = (a.sportType ?? '').trim().toLowerCase();
    const bSport = (b.sportType ?? '').trim().toLowerCase();
    if (aCat === 'other' && aSport && bSport && aSport !== 'other' && bSport !== 'other' && aSport !== bSport) {
      return false;
    }
    return true;
  }
  if (aCat === 'other' || bCat === 'other') {
    const aSport = (a.sportType ?? '').trim().toLowerCase();
    const bSport = (b.sportType ?? '').trim().toLowerCase();
    if (aSport && bSport && aSport !== 'other' && bSport !== 'other' && aSport !== bSport) {
      return false;
    }
    return true;
  }
  return false;
}

function workoutsOverlapSignificantly(a: Workout, b: Workout): boolean {
  if (a.dateKey !== b.dateKey) return false;
  if (!areWorkoutsCompatibleForMerge(a, b)) return false;
  const aStart = parseMs(a.startedAt);
  const aEnd = parseMs(a.endedAt);
  const bStart = parseMs(b.startedAt);
  const bEnd = parseMs(b.endedAt);
  if ([aStart, aEnd, bStart, bEnd].some((v) => Number.isNaN(v))) {
    return a.id === b.id;
  }

  const aDur = Math.max(60_000, aEnd - aStart);
  const bDur = Math.max(60_000, bEnd - bStart);
  const overlapMs = Math.min(aEnd, bEnd) - Math.max(aStart, bStart);
  const minDur = Math.min(aDur, bDur);
  if (overlapMs > 0 && overlapMs / minDur >= 0.45) {
    return true;
  }

  const aPkg = a.sourcePackage?.trim().toLowerCase() ?? '';
  const bPkg = b.sourcePackage?.trim().toLowerCase() ?? '';
  const distinctApps = Boolean(aPkg) && Boolean(bPkg) && aPkg !== bPkg;
  if (distinctApps && Math.abs(aStart - bStart) <= 12 * 60_000) {
    return true;
  }

  return false;
}

function pickPrimaryAndMergeWorkouts(existing: Workout, candidate: Workout): Workout {
  const existingIsHevy = isHevyPackage(existing.sourcePackage);
  const candidateIsHevy = isHevyPackage(candidate.sourcePackage);
  const existingCat = classifyWorkoutCategory(existing);
  const candidateCat = classifyWorkoutCategory(candidate);

  let primary = existing;
  let secondary = candidate;

  if (existingIsHevy !== candidateIsHevy) {
    if (existingCat === 'running' && !existingIsHevy) {
      primary = existing;
      secondary = candidate;
    } else if (candidateCat === 'running' && !candidateIsHevy) {
      primary = candidate;
      secondary = existing;
    } else if (candidateIsHevy) {
      primary = candidate;
      secondary = existing;
    } else {
      primary = existing;
      secondary = candidate;
    }
  } else {
    const existingHasTitle = Boolean(existing.title?.trim());
    const candidateHasTitle = Boolean(candidate.title?.trim());
    if (!existingHasTitle && candidateHasTitle) {
      primary = candidate;
      secondary = existing;
    } else if (existingHasTitle === candidateHasTitle && candidate.durationSeconds > existing.durationSeconds) {
      primary = candidate;
      secondary = existing;
    }
  }

  return {
    ...primary,
    title: primary.title?.trim() ? primary.title : secondary.title,
    caloriesKcal: primary.caloriesKcal ?? secondary.caloriesKcal,
    distanceMeters: primary.distanceMeters ?? secondary.distanceMeters,
    avgHeartRateBpm: primary.avgHeartRateBpm ?? secondary.avgHeartRateBpm,
    durationSeconds: Math.max(primary.durationSeconds, secondary.durationSeconds),
  };
}

export function deduplicateWorkouts(workouts: Workout[]): Workout[] {
  if (workouts.length <= 1) return [...workouts];

  const sorted = [...workouts].sort((a, b) => {
    const dateCmp = (a.dateKey ?? '').localeCompare(b.dateKey ?? '');
    if (dateCmp !== 0) return dateCmp;
    return (a.startedAt ?? '').localeCompare(b.startedAt ?? '');
  });

  const merged: Workout[] = [];
  for (const workout of sorted) {
    const matchIdx = merged.findIndex(
      (item) => item.id === workout.id || workoutsOverlapSignificantly(item, workout),
    );
    if (matchIdx === -1) {
      merged.push(workout);
    } else {
      merged[matchIdx] = pickPrimaryAndMergeWorkouts(merged[matchIdx], workout);
    }
  }

  return merged;
}

function getSportFallbackLabel(workout: Workout, lang: 'vi' | 'en'): string {
  const category = classifyWorkoutCategory(workout);
  if (category === 'strength') return lang === 'vi' ? 'Tập gym' : 'Strength';
  if (category === 'running') return lang === 'vi' ? 'Chạy bộ' : 'Running';
  switch (workout.sportType) {
    case 'walking':
      return lang === 'vi' ? 'Đi bộ' : 'Walking';
    case 'cycling':
      return lang === 'vi' ? 'Đạp xe' : 'Cycling';
    case 'swimming':
      return lang === 'vi' ? 'Bơi lội' : 'Swimming';
    case 'mobility':
      return lang === 'vi' ? 'Giãn cơ' : 'Mobility';
    case 'hiit':
      return 'HIIT';
    default:
      return lang === 'vi' ? 'Tập luyện' : 'Workout';
  }
}

export function formatSingleWorkoutSummary(workout: Workout, lang: 'vi' | 'en'): string {
  const parts: string[] = [];
  const source = getWorkoutSourceLabel(workout.sourcePackage);
  if (source !== 'Health Connect') {
    parts.push(source);
  }

  const label = workout.title?.trim() || getSportFallbackLabel(workout, lang);
  parts.push(label);

  if (workout.distanceMeters && workout.distanceMeters >= 100) {
    const km = Math.round((workout.distanceMeters / 1000) * 10) / 10;
    parts.push(`${km} km`);
  }

  const minutes = Math.round(workout.durationSeconds / 60);
  if (minutes > 0) {
    parts.push(lang === 'vi' ? `${minutes} phút` : `${minutes} min`);
  }

  return parts.join(' · ');
}

export function formatWorkoutsNote(workouts: Workout[], lang: 'vi' | 'en'): string {
  return workouts.map((w) => formatSingleWorkoutSummary(w, lang)).join(' / ');
}

function matchesWorkoutSource(workout: Workout, source: HealthConnectAutoSource): boolean {
  const category = classifyWorkoutCategory(workout);
  switch (source) {
    case 'workout_any':
      return true;
    case 'workout_strength':
      return category === 'strength';
    case 'workout_running':
      return category === 'running';
    default:
      return false;
  }
}

function getExpectedEntrySuffix(source: HealthConnectAutoSource): string | null {
  switch (source) {
    case 'workout_any':
    case 'workout_strength':
    case 'workout_running':
      return ':workout';
    case 'steps':
      return ':steps';
    case 'calories':
      return ':calories';
    case 'distance':
      return ':distance';
    case 'sleep':
      return ':sleep';
    default:
      return null;
  }
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export interface ReconcileHealthConnectInput {
  habits: Habit[];
  existingEntries: HabitEntry[];
  data: NormalizedData;
  nowIso: string;
  lang: 'vi' | 'en';
}

export interface ReconcileHealthConnectResult {
  entriesToUpsert: HabitEntry[];
  affectedHabitsCount: number;
  dedupedWorkoutsCount: number;
}

export function reconcileHealthConnectEntries({
  habits,
  existingEntries,
  data,
  nowIso,
  lang,
}: ReconcileHealthConnectInput): ReconcileHealthConnectResult {
  const activeLinkedHabits = habits.filter(
    (h) =>
      !h.deletedAt &&
      !h.archived &&
      (h.type === 'count' || h.type === 'timer') &&
      Boolean(h.healthAutoSource) &&
      h.healthAutoSource !== 'none',
  );

  const dedupedWorkouts = deduplicateWorkouts(data.workouts ?? []);

  if (activeLinkedHabits.length === 0) {
    return {
      entriesToUpsert: [],
      affectedHabitsCount: 0,
      dedupedWorkoutsCount: dedupedWorkouts.length,
    };
  }

  const existingById = new Map<string, HabitEntry>();
  const manualProgressByHabitDay = new Map<string, number>();

  for (const entry of existingEntries) {
    existingById.set(entry.id, entry);
    if (!entry.deletedAt && entry.kind === 'progress' && !isHealthConnectEntryId(entry.id)) {
      const key = `${entry.habitId}|${entry.dateKey}`;
      manualProgressByHabitDay.set(key, (manualProgressByHabitDay.get(key) ?? 0) + entry.value);
    }
  }

  const workoutsByDate = new Map<string, Workout[]>();
  for (const w of dedupedWorkouts) {
    const list = workoutsByDate.get(w.dateKey) ?? [];
    list.push(w);
    workoutsByDate.set(w.dateKey, list);
  }

  const entriesToUpsert: HabitEntry[] = [];
  const affectedHabitIds = new Set<string>();

  const queueIfChanged = (candidate: HabitEntry) => {
    const prev = existingById.get(candidate.id);
    if (prev) {
      if (prev.deletedAt && prev.value === candidate.value && prev.dateKey === candidate.dateKey) {
        return;
      }
      if (
        !prev.deletedAt &&
        prev.value === candidate.value &&
        prev.note === candidate.note &&
        prev.dateKey === candidate.dateKey &&
        prev.kind === candidate.kind
      ) {
        return;
      }
    }
    entriesToUpsert.push(candidate);
    affectedHabitIds.add(candidate.habitId);
  };

  for (const habit of activeLinkedHabits) {
    const source = habit.healthAutoSource!;
    const expectedSuffix = getExpectedEntrySuffix(source);
    if (expectedSuffix) {
      const habitHcPrefix = `${HEALTH_CONNECT_ENTRY_PREFIX}${habit.id}:`;
      for (const existing of existingEntries) {
        if (
          !existing.deletedAt &&
          existing.habitId === habit.id &&
          existing.id.startsWith(habitHcPrefix) &&
          !existing.id.endsWith(expectedSuffix)
        ) {
          entriesToUpsert.push({
            ...existing,
            deletedAt: nowIso,
            updatedAt: nowIso,
          });
          affectedHabitIds.add(habit.id);
        }
      }
    }

    if (
      source === 'workout_any' ||
      source === 'workout_strength' ||
      source === 'workout_running'
    ) {
      for (const [dateKey, dayWorkouts] of workoutsByDate.entries()) {
        const matching = dayWorkouts.filter((w) => matchesWorkoutSource(w, source));
        if (matching.length === 0) continue;

        const manualTotal = manualProgressByHabitDay.get(`${habit.id}|${dateKey}`) ?? 0;
        const isBinaryYesNoHabit = habit.type === 'count' && habit.target <= 1;
        const entryId = `${HEALTH_CONNECT_ENTRY_PREFIX}${habit.id}:${dateKey}:workout`;

        if (isBinaryYesNoHabit && manualTotal >= habit.target) {
          const prev = existingById.get(entryId);
          if (prev && !prev.deletedAt) {
            entriesToUpsert.push({
              ...prev,
              deletedAt: nowIso,
              updatedAt: nowIso,
            });
            affectedHabitIds.add(habit.id);
          }
          continue;
        }

        let value: number;
        if (habit.type === 'timer' || isMinutesUnit(habit.unit) || isHoursUnit(habit.unit)) {
          const totalMin = Math.max(
            1,
            Math.round(matching.reduce((sum, w) => sum + w.durationSeconds, 0) / 60),
          );
          value = isHoursUnit(habit.unit)
            ? Math.max(0.1, roundToOneDecimal(totalMin / 60))
            : totalMin;
        } else if (isBinaryYesNoHabit) {
          value = 1;
        } else {
          value = matching.length;
        }

        const latestWorkout = matching[matching.length - 1];

        queueIfChanged({
          id: entryId,
          habitId: habit.id,
          dateKey,
          kind: 'progress',
          value,
          note: formatWorkoutsNote(matching, lang),
          hasTime: true,
          occurredAt: latestWorkout.endedAt || latestWorkout.startedAt || nowIso,
          updatedAt: nowIso,
          deletedAt: null,
        });
      }
      continue;
    }

    if (source === 'steps') {
      for (const day of data.daily ?? []) {
        if (!day.steps || day.steps <= 0) continue;
        const entryId = `${HEALTH_CONNECT_ENTRY_PREFIX}${habit.id}:${day.dateKey}:steps`;
        queueIfChanged({
          id: entryId,
          habitId: habit.id,
          dateKey: day.dateKey,
          kind: 'progress',
          value: Math.round(day.steps),
          note:
            lang === 'vi'
              ? `Health Connect · ${Math.round(day.steps).toLocaleString('vi-VN')} bước`
              : `Health Connect · ${Math.round(day.steps).toLocaleString('en-US')} steps`,
          hasTime: false,
          occurredAt: `${day.dateKey}T23:59:00.000Z`,
          updatedAt: nowIso,
          deletedAt: null,
        });
      }
      continue;
    }

    if (source === 'calories') {
      for (const day of data.daily ?? []) {
        const rawKcal =
          day.activeCaloriesKcal && day.activeCaloriesKcal > 0
            ? day.activeCaloriesKcal
            : day.totalCaloriesKcal ?? 0;
        const kcal = Math.round(rawKcal);
        if (kcal <= 0) continue;
        const entryId = `${HEALTH_CONNECT_ENTRY_PREFIX}${habit.id}:${day.dateKey}:calories`;
        queueIfChanged({
          id: entryId,
          habitId: habit.id,
          dateKey: day.dateKey,
          kind: 'progress',
          value: kcal,
          note:
            lang === 'vi'
              ? `Health Connect · ${kcal.toLocaleString('vi-VN')} kcal`
              : `Health Connect · ${kcal.toLocaleString('en-US')} kcal`,
          hasTime: false,
          occurredAt: `${day.dateKey}T23:59:00.000Z`,
          updatedAt: nowIso,
          deletedAt: null,
        });
      }
      continue;
    }

    if (source === 'distance') {
      const unitNorm = (habit.unit ?? '').trim().toLowerCase();
      const useMeters = unitNorm === 'm' || unitNorm === 'mét' || unitNorm === 'meter' || unitNorm === 'meters';
      for (const day of data.daily ?? []) {
        const meters = day.distanceMeters ?? 0;
        if (meters <= 0) continue;
        const value = useMeters ? Math.round(meters) : roundToOneDecimal(meters / 1000);
        if (value <= 0) continue;
        const kmLabel = roundToOneDecimal(meters / 1000);
        const entryId = `${HEALTH_CONNECT_ENTRY_PREFIX}${habit.id}:${day.dateKey}:distance`;
        queueIfChanged({
          id: entryId,
          habitId: habit.id,
          dateKey: day.dateKey,
          kind: 'progress',
          value,
          note: useMeters
            ? `Health Connect · ${Math.round(meters)} m`
            : `Health Connect · ${kmLabel} km`,
          hasTime: false,
          occurredAt: `${day.dateKey}T23:59:00.000Z`,
          updatedAt: nowIso,
          deletedAt: null,
        });
      }
      continue;
    }

    if (source === 'sleep') {
      for (const night of data.sleep ?? []) {
        if (!night.durationMinutes || night.durationMinutes <= 0) continue;
        const useHours = isHoursUnit(habit.unit);
        const totalMinutes = Math.round(night.durationMinutes);
        const value = useHours
          ? roundToOneDecimal(night.durationMinutes / 60)
          : totalMinutes;
        const h = Math.floor(totalMinutes / 60);
        const m = totalMinutes % 60;
        const durLabel =
          lang === 'vi'
            ? m > 0
              ? `${h}g ${m}p`
              : `${h} giờ`
            : m > 0
              ? `${h}h ${m}m`
              : `${h}h`;
        const entryId = `${HEALTH_CONNECT_ENTRY_PREFIX}${habit.id}:${night.dateKey}:sleep`;
        queueIfChanged({
          id: entryId,
          habitId: habit.id,
          dateKey: night.dateKey,
          kind: 'progress',
          value,
          note: `Health Connect · ${durLabel}`,
          hasTime: true,
          occurredAt: night.wakeAt || `${night.dateKey}T07:00:00.000Z`,
          updatedAt: nowIso,
          deletedAt: null,
        });
      }
    }
  }

  return {
    entriesToUpsert,
    affectedHabitsCount: affectedHabitIds.size,
    dedupedWorkoutsCount: dedupedWorkouts.length,
  };
}

export function mergeHealthConnectCache(
  prev: HealthConnectCache | null | undefined,
  incoming: NormalizedData,
  syncedAt: string,
  range?: { startDateKey: string; endDateKey: string },
): HealthConnectCache {
  const base = prev ?? createEmptyHealthConnectCache();
  const inSyncedRange = (dateKey: string): boolean =>
    Boolean(range && dateKey >= range.startDateKey && dateKey <= range.endDateKey);

  const workoutsById = new Map<string, Workout>();
  for (const w of base.workouts) {
    if (!inSyncedRange(w.dateKey)) {
      workoutsById.set(w.id, w);
    }
  }
  for (const w of incoming.workouts ?? []) {
    workoutsById.set(w.id, w);
  }

  const dailyByDate = new Map<string, DailyActivity>();
  for (const d of base.daily) {
    if (!inSyncedRange(d.dateKey)) {
      dailyByDate.set(d.dateKey, d);
    }
  }
  for (const d of incoming.daily ?? []) {
    dailyByDate.set(d.dateKey, d);
  }

  const sleepByDate = new Map<string, SleepDay>();
  for (const s of base.sleep) {
    if (!inSyncedRange(s.dateKey)) {
      sleepByDate.set(s.dateKey, s);
    }
  }
  for (const s of incoming.sleep ?? []) {
    sleepByDate.set(s.dateKey, s);
  }

  return {
    workouts: Array.from(workoutsById.values()).sort((a, b) =>
      (b.startedAt ?? '').localeCompare(a.startedAt ?? ''),
    ),
    daily: Array.from(dailyByDate.values()).sort((a, b) =>
      (a.dateKey ?? '').localeCompare(b.dateKey ?? ''),
    ),
    sleep: Array.from(sleepByDate.values()).sort((a, b) =>
      (a.dateKey ?? '').localeCompare(b.dateKey ?? ''),
    ),
    updatedAt: syncedAt,
  };
}

export function computeHealthPeriodSummary(
  cache: HealthConnectCache | null | undefined,
  startDateKey: string,
  endDateKey: string,
): HealthPeriodSummary {
  if (!cache) {
    return {
      hasAnyData: false,
      workoutCount: 0,
      strengthCount: 0,
      runningCount: 0,
      otherWorkoutCount: 0,
      totalWorkoutMinutes: 0,
      totalRunningKm: 0,
      avgDailySteps: null,
      stepsDays: 0,
      avgSleepMinutes: null,
      sleepDays: 0,
      recentWorkouts: [],
    };
  }

  const rawPeriodWorkouts = cache.workouts.filter(
    (w) => w.dateKey >= startDateKey && w.dateKey <= endDateKey,
  );
  const periodWorkouts = deduplicateWorkouts(rawPeriodWorkouts).sort((a, b) =>
    (b.startedAt ?? '').localeCompare(a.startedAt ?? ''),
  );

  let strengthCount = 0;
  let runningCount = 0;
  let otherWorkoutCount = 0;
  let totalWorkoutSeconds = 0;
  let totalRunningMeters = 0;

  for (const w of periodWorkouts) {
    const category = classifyWorkoutCategory(w);
    if (category === 'strength') {
      strengthCount += 1;
    } else if (category === 'running') {
      runningCount += 1;
      totalRunningMeters += w.distanceMeters ?? 0;
    } else {
      otherWorkoutCount += 1;
    }
    totalWorkoutSeconds += Math.max(0, w.durationSeconds || 0);
  }

  const stepDaysList = cache.daily.filter(
    (d) => d.dateKey >= startDateKey && d.dateKey <= endDateKey && d.steps > 0,
  );
  const avgDailySteps =
    stepDaysList.length > 0
      ? Math.round(
          stepDaysList.reduce((sum, d) => sum + d.steps, 0) / stepDaysList.length,
        )
      : null;

  const sleepDaysList = cache.sleep.filter(
    (s) => s.dateKey >= startDateKey && s.dateKey <= endDateKey && s.durationMinutes > 0,
  );
  const avgSleepMinutes =
    sleepDaysList.length > 0
      ? Math.round(
          sleepDaysList.reduce((sum, s) => sum + s.durationMinutes, 0) / sleepDaysList.length,
        )
      : null;

  const hasAnyData =
    periodWorkouts.length > 0 || stepDaysList.length > 0 || sleepDaysList.length > 0;

  return {
    hasAnyData,
    workoutCount: periodWorkouts.length,
    strengthCount,
    runningCount,
    otherWorkoutCount,
    totalWorkoutMinutes: Math.round(totalWorkoutSeconds / 60),
    totalRunningKm: roundToOneDecimal(totalRunningMeters / 1000),
    avgDailySteps,
    stepsDays: stepDaysList.length,
    avgSleepMinutes,
    sleepDays: sleepDaysList.length,
    recentWorkouts: periodWorkouts.slice(0, 5),
  };
}
