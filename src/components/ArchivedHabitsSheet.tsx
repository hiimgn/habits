import { RotateCcw } from 'lucide-react';
import { AppSheet, EmptyState } from '@/components/app';
import { Button } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import type { Habit } from '@/types/habit';

interface ArchivedHabitsSheetProps {
  open: boolean;
  habits: Habit[];
  onClose: () => void;
  onRestoreHabit: (habit: Habit) => void;
}

/**
 * Sheet listing archived habits with a Restore action per item, or an empty state.
 */
export function ArchivedHabitsSheet({
  open,
  habits,
  onClose,
  onRestoreHabit,
}: ArchivedHabitsSheetProps) {
  const { t } = useI18n();
  const archivedHabits = habits.filter((h) => !h.deletedAt && h.archived);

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
              className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-3"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                  {habit.name}
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onRestoreHabit(habit)}
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{t('archivedRestoreBtn')}</span>
              </Button>
            </div>
          ))}
        </div>
      )}
    </AppSheet>
  );
}
