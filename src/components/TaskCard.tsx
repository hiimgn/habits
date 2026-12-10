import { Check } from 'lucide-react';
import { ChipBadge, IconButton } from '@/components/app';
import { Card } from '@/components/ui';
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
  overdueSectionStyle?: boolean;
}

export function TaskCard({
  task,
  done,
  todayKey,
  onEdit,
  onToggle,
  overdueSectionStyle = false,
}: TaskCardProps) {
  const { t } = useI18n();
  let dueLabel = '';
  let isOverdue = false;

  if (task.dueDateKey) {
    if (overdueSectionStyle) {
      dueLabel = t('dueShort', { date: formatDayMonth(task.dueDateKey) });
      isOverdue = true;
    } else if (task.dueDateKey === todayKey) {
      dueLabel = t('today');
    } else if (task.dueDateKey < todayKey && !done) {
      dueLabel = t('dueOverdue', { date: formatDayMonth(task.dueDateKey) });
      isOverdue = true;
    } else {
      dueLabel = formatDayMonth(task.dueDateKey);
    }
  }

  return (
    <Card className="hover:border-[var(--border-strong)]/80 transition-colors px-3.5 py-2.5 flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={() => onEdit(task)}
        className={cn(
          'flex items-center gap-2 min-w-0 text-left cursor-pointer group',
          overdueSectionStyle && 'flex-1 justify-between',
        )}
      >
        <ChipBadge
          variant={done ? 'muted' : 'selected'}
          size="md"
          className={cn(
            'text-[13px] tracking-[-0.01em] max-w-[190px] sm:max-w-[260px] truncate transition-opacity group-hover:opacity-90',
            done && 'line-through',
          )}
        >
          {task.name}
        </ChipBadge>

        {overdueSectionStyle && dueLabel ? (
          <span className="text-xs tabular-nums font-medium text-[var(--destructive)] shrink-0">
            {dueLabel}
          </span>
        ) : null}
      </button>

      <div className="flex items-center gap-2.5 shrink-0">
        {!overdueSectionStyle && dueLabel ? (
          <span
            className={cn(
              'text-xs tabular-nums',
              isOverdue ? 'text-[var(--text-primary)] font-semibold' : 'text-[var(--text-secondary)]',
            )}
          >
            {dueLabel}
          </span>
        ) : null}

        <IconButton
          variant={done ? 'primary' : 'surface-elevated'}
          size="lg"
          className="w-11 h-11"
          onClick={() => onToggle(task)}
          aria-label={t('markTaskDoneAria', { name: task.name })}
        >
          <Check className="w-5 h-5" strokeWidth={done ? 2.25 : 1.75} />
        </IconButton>
      </div>
    </Card>
  );
}
