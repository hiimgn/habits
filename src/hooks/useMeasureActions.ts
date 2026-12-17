import type { MeasureEntrySavePayload } from '@/components/measure';
import { formatDateKey } from '@/lib/date';
import { db } from '@/lib/db';
import {
  buildMoodCsv,
  buildWeightCsv,
  createMoodEntry,
  createWeightEntry,
  deleteAllMeasureEntriesForHabit,
  deleteWeightEntry,
  updateMoodEntry,
  updateWeightEntry,
} from '@/lib/measureRecords';
import { addCustomMoodFactor, type AddMoodFactorResult } from '@/lib/mood';
import { createId } from '@/lib/utils';
import type { AppSettings, Habit, HabitEntry } from '@/types/habit';

export interface UseMeasureActionsParams {
  habits: Habit[];
  entries: HabitEntry[];
  settings: AppSettings;
  reloadFromDb: () => Promise<void>;
}

/** Weight / mood entry save + delete, CSV export, and custom mood factors. */
export function useMeasureActions({ habits, entries, settings, reloadFromDb }: UseMeasureActionsParams) {
  const handleSaveWeightEntry = async (habit: Habit, payload: MeasureEntrySavePayload) => {
    if (payload.existingEntry) {
      const updated = updateWeightEntry(payload.existingEntry, {
        value: payload.value,
        timestamp: payload.timestamp,
        dayRolloverHour: settings.dayRolloverHour,
        note: payload.note,
      });
      await db.entries.put(updated);
    } else {
      const created = createWeightEntry({
        id: createId(),
        habitId: habit.id,
        value: payload.value,
        timestamp: payload.timestamp,
        dayRolloverHour: settings.dayRolloverHour,
        note: payload.note,
      });
      await db.entries.put(created);
    }
    await reloadFromDb();
  };

  const handleSaveMoodEntry = async (habit: Habit, payload: MeasureEntrySavePayload) => {
    if (payload.existingEntry) {
      const updated = updateMoodEntry(payload.existingEntry, {
        value: payload.value,
        factorIds: payload.factorIds ?? [],
        timestamp: payload.timestamp,
        dayRolloverHour: settings.dayRolloverHour,
        note: payload.note,
      });
      await db.entries.put(updated);
    } else {
      const created = createMoodEntry({
        id: createId(),
        habitId: habit.id,
        value: payload.value,
        factorIds: payload.factorIds ?? [],
        timestamp: payload.timestamp,
        dayRolloverHour: settings.dayRolloverHour,
        note: payload.note,
      });
      await db.entries.put(created);
    }
    await reloadFromDb();
  };

  const handleDeleteMeasureEntry = async (entry: HabitEntry) => {
    await db.entries.put(deleteWeightEntry(entry));
    await reloadFromDb();
  };

  const handleDeleteAllMeasureEntries = async (habit: Habit) => {
    const updates = deleteAllMeasureEntriesForHabit(entries, habit.id);
    if (updates.length > 0) {
      await db.entries.bulkPut(updates);
      await reloadFromDb();
    }
  };

  const handleExportWeightCsv = (habit: Habit, weightEntries: HabitEntry[]) => {
    const csv = buildWeightCsv(weightEntries, {
      unit: habit.unit || 'kg',
      lang: settings.language,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `weight-${formatDateKey(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportMoodCsv = (habit: Habit, moodEntries: HabitEntry[]) => {
    const csv = buildMoodCsv(moodEntries, habit, {
      lang: settings.language,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mood-${formatDateKey(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddMoodFactor = async (
    habit: Habit,
    rawLabel: string,
  ): Promise<AddMoodFactorResult> => {
    const latestHabit = habits.find((h) => h.id === habit.id) || habit;
    const res = addCustomMoodFactor(latestHabit.moodFactors, rawLabel);
    if (!res.ok) return res;
    const nowIso = new Date().toISOString();
    await db.habits.put({
      ...latestHabit,
      moodFactors: res.nextMoodFactors,
      updatedAt: nowIso,
    });
    await reloadFromDb();
    return res;
  };

  return {
    handleSaveWeightEntry,
    handleSaveMoodEntry,
    handleDeleteMeasureEntry,
    handleDeleteAllMeasureEntries,
    handleExportWeightCsv,
    handleExportMoodCsv,
    handleAddMoodFactor,
  };
}
