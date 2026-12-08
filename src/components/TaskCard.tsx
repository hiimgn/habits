import { Check } from 'lucide-react';
import { formatDayMonth } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Habit } from '@/types/habit';

interface TaskCardProps {
  task: Habit;
  done: boolean;
  todayKey: string;
  onEdit: (task: Habit) => void;
  onToggle: (task: Habit) => void;
}

export function TaskCard({ task, done, todayKey, onEdit, onToggle }: TaskCardProps) {
  const { t } = useI18n();
  let dueLabel = '';
  let isOverdue = false;

  if (task.dueDateKey) {
    if (task.dueDateKey === todayKey) {
      dueLabel = t('today');
    } else if (task.dueDateKey < todayKey && !done) {
      dueLabel = t('dueOverdue', { date: formatDayMonth(task.dueDateKey) });
      isOverdue = true;
    } else {
      dueLabel = formatDayMonth(task.dueDateKey);
    }
  }

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]/80 transition-colors px-3.5 py-2.5 flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={() => onEdit(task)}
        className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
      >
        <span
          className={cn(
            'inline-flex items-center rounded-full px-3.5 py-1.5 text-[13px] font-semibold leading-none tracking-[-0.01em] truncate max-w-[190px] sm:max-w-[260px] transition-opacity group-hover:opacity-90',
            done
              ? 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] line-through'
              : 'bg-[var(--pill-bg)] text-[var(--pill-fg)]',
          )}
        >
          {task.name}
        </span>
      </button>

      <div className="flex items-center gap-2.5 shrink-0">
        {dueLabel ? (
          <span
            className={cn(
              'text-[12px] tabular-nums',
              isOverdue ? 'text-[var(--text-primary)] font-semibold' : 'text-[var(--text-secondary)]',
            )}
          >
            {dueLabel}
          </span>
        ) : null}

        <button
          type="button"
          onClick={() => onToggle(task)}
          aria-label={t('markTaskDoneAria', { name: task.name })}
          className={cn(
            'w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer',
            done
              ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border border-[var(--pill-bg)]'
              : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
          )}
        >
          <Check className={cn('w-5 h-5', done && 'stroke-[2.5]')} />
        </button>
      </div>
    </div>
  );
}
