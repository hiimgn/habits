import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { HabitDetailSheet } from '@/components/HabitDetailSheet';
import { AppSheet, EmptyState } from '@/components/app';
import { Button } from '@/components/ui';
import { displayHabitName, useI18n } from '@/lib/i18n';
import { getArchivedHabits } from '@/lib/utils';
import type { Habit, HabitEntry } from '@/types/habit';

interface ArchivedHabitsSheetProps {
  open: boolean;
  habits: Habit[];
  entries: HabitEntry[];
  todayKey: string;
  nowMs: number;
  dayRolloverHour: number;
  onClose: () => void;
  onRestoreHabit: (habit: Habit) => Promise<boolean> | boolean | void;
  onDeleteHabit: (habit: Habit) => void;
}

/**
 * Sheet listing archived habits with a Restore button and tap-to-inspect read-only detail sheet.
 */
export function ArchivedHabitsSheet({
  open,
  habits,
  entries,
  todayKey,
  nowMs,
  dayRolloverHour,
  onClose,
  onRestoreHabit,
  onDeleteHabit,
}: ArchivedHabitsSheetProps) {
  const { lang, t } = useI18n();
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);
  const archivedHabits = getArchivedHabits(habits);

  useEffect(() => {
    if (!open) {
      setSelectedHabitId(null);
    }
  }, [open]);

  const selectedHabit =
    open && selectedHabitId
      ? archivedHabits.find((h) => h.id === selectedHabitId) ?? null
      : null;

  return (
    <AppSheet
      open={open}
      onClose={onClose}
      size="compact"
      title={t('archivedTitle')}
      maxWidthClass="max-w-md"
    >
      {archivedHabits.length === 0 ? (
        <EmptyState compact description={t('archivedEmpty')} />
      ) : (
        <div className="space-y-2">
          {archivedHabits.map((habit) => (
            <div
              key={habit.id}
              className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)] transition-colors"
            >
              <button
                type="button"
                onClick={() => setSelectedHabitId(habit.id)}
                className="flex-1 min-w-0 min-h-[48px] px-4 py-3 text-left cursor-pointer"
              >
                <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                  {displayHabitName(habit.name, lang)}
                </div>
              </button>
              <div className="pr-3 shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void onRestoreHabit(habit)}
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{t('archivedRestoreBtn')}</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Layer-2 Sheet: Read-only Habit Detail for archived item */}
      <HabitDetailSheet
        habit={selectedHabit}
        entries={entries}
        initialDateKey={todayKey}
        todayKey={todayKey}
        nowMs={nowMs}
        dayRolloverHour={dayRolloverHour}
        readOnly
        onClose={() => setSelectedHabitId(null)}
        onRestoreHabit={onRestoreHabit}
        onDeleteHabit={onDeleteHabit}
      />
    </AppSheet>
  );
}
