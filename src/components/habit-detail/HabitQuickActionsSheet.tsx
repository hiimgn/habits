import { Archive, ArrowDown, ArrowUp, Bell, Pencil, Trash2 } from 'lucide-react';
import { AppSheet } from '@/components/app';
import { displayHabitName, useI18n } from '@/lib/i18n';
import type { Habit } from '@/types/habit';

export interface HabitQuickActionsSheetProps {
  habit: Habit | null;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onClose: () => void;
  onMove: (habit: Habit, direction: 'up' | 'down') => void;
  onOpenReminders: (habit: Habit) => void;
  onEdit: (habit: Habit) => void;
  onArchive: (habit: Habit) => void;
  onDelete: (habit: Habit) => void;
}

export function HabitQuickActionsSheet({
  habit,
  canMoveUp,
  canMoveDown,
  onClose,
  onMove,
  onOpenReminders,
  onEdit,
  onArchive,
  onDelete,
}: HabitQuickActionsSheetProps) {
  const { lang, t } = useI18n();

  return (
    <AppSheet
      open={Boolean(habit)}
      onClose={onClose}
      size="compact"
      maxWidthClass="max-w-sm"
      title={habit ? displayHabitName(habit.name, lang) : ''}
    >
      {habit ? (
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!canMoveUp}
              onClick={() => {
                onMove(habit, 'up');
                onClose();
              }}
              className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[13px] font-medium text-[var(--text-primary)] flex items-center justify-center gap-2 hover:border-[var(--border-strong)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
            >
              <ArrowUp className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} />
              <span>{t('moveUpAction')}</span>
            </button>

            <button
              type="button"
              disabled={!canMoveDown}
              onClick={() => {
                onMove(habit, 'down');
                onClose();
              }}
              className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[13px] font-medium text-[var(--text-primary)] flex items-center justify-center gap-2 hover:border-[var(--border-strong)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
            >
              <ArrowDown className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} />
              <span>{t('moveDownAction')}</span>
            </button>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] divide-y divide-[var(--border-subtle)] overflow-hidden">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenReminders(habit);
              }}
              className="w-full min-h-[44px] px-3.5 flex items-center gap-3 text-left text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer transition-colors"
            >
              <Bell className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} />
              <span>{t('remindersSectionTitle')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(habit);
              }}
              className="w-full min-h-[44px] px-3.5 flex items-center gap-3 text-left text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer transition-colors"
            >
              <Pencil className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} />
              <span>{t('editShort')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onArchive(habit);
              }}
              className="w-full min-h-[44px] px-3.5 flex items-center gap-3 text-left text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer transition-colors"
            >
              <Archive className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} />
              <span>{t('archiveAction')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onDelete(habit);
              }}
              className="w-full min-h-[44px] px-3.5 flex items-center gap-3 text-left text-[13px] font-medium text-[var(--destructive)] hover:bg-[var(--destructive)]/10 cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{t('delete')}</span>
            </button>
          </div>
        </div>
      ) : null}
    </AppSheet>
  );
}
