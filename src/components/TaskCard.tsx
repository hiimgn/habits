import { Check } from 'lucide-react';
import { Card } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import { formatTaskDueLine, normalizeTaskPriority } from '@/lib/tasks';
import { cn } from '@/lib/utils';
import type { Habit, TaskPriority } from '@/types/habit';

interface TaskCardProps {
  task: Habit;
  done: boolean;
  todayKey: string;
  onEdit: (task: Habit) => void;
  onToggle: (task: Habit) => void;
  showDueDate?: boolean;
  overdueSectionStyle?: boolean;
}

const PRIORITY_DOT_CLASS: Record<Exclude<TaskPriority, 'none'>, string> = {
  high: 'bg-[var(--dot-red)]',
  medium: 'bg-[var(--dot-yellow)]',
  low: 'bg-[var(--dot-blue)]',
};

export function TaskCard({
  task,
  done,
  todayKey,
  onEdit,
  onToggle,
  showDueDate = false,
  overdueSectionStyle = false,
}: TaskCardProps) {
  const { lang, t } = useI18n();
  const priority = normalizeTaskPriority(task.priority);
  const dotClass = priority !== 'none' ? PRIORITY_DOT_CLASS[priority] : null;

  const shouldShowDue = (showDueDate || overdueSectionStyle) && Boolean(task.dueDateKey);
  const dueText = shouldShowDue && task.dueDateKey
    ? formatTaskDueLine(task.dueDateKey, todayKey, lang)
    : null;
  const isOverdue = Boolean(!done && task.dueDateKey && task.dueDateKey < todayKey);

  return (
    <Card className="hover:border-[var(--border-strong)]/80 transition-colors pl-1.5 pr-3.5 py-1.5 flex items-center gap-1 min-h-[54px]">
      <button
        type="button"
        onClick={() => onToggle(task)}
        aria-label={t('markTaskDoneAria', { name: task.name })}
        aria-pressed={done}
        className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center cursor-pointer group/check focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      >
        <span
          className={cn(
            'w-[22px] h-[22px] rounded-full border-[1.75px] flex items-center justify-center transition-[background-color,border-color,color,transform] duration-150 group-active/check:scale-90',
            done
              ? 'bg-[var(--pill-bg)] border-[var(--pill-bg)] text-[var(--pill-fg)]'
              : 'bg-transparent border-[var(--border-strong)] text-transparent group-hover/check:border-[var(--text-primary)]',
          )}
        >
          {done ? <Check className="w-3.5 h-3.5" strokeWidth={2.25} /> : null}
        </span>
      </button>

      <button
        type="button"
        onClick={() => onEdit(task)}
        className="flex-1 min-w-0 min-h-[44px] py-1.5 text-left cursor-pointer flex flex-col justify-center"
      >
        <div className="flex items-start gap-2 min-w-0">
          {dotClass ? (
            <span
              className={cn('w-2 h-2 rounded-full shrink-0 mt-[6px]', dotClass)}
              aria-hidden="true"
            />
          ) : null}
          <span
            className={cn(
              'text-[14px] font-medium leading-snug line-clamp-2 break-words transition-colors',
              done
                ? 'line-through text-[var(--text-muted)]'
                : 'text-[var(--text-primary)]',
            )}
          >
            {task.name}
          </span>
        </div>

        {dueText ? (
          <span
            className={cn(
              'text-xs tabular-nums leading-tight mt-0.5 truncate',
              dotClass && 'pl-4',
              isOverdue
                ? 'text-[var(--destructive)] font-medium'
                : 'text-[var(--text-muted)]',
            )}
          >
            {dueText}
          </span>
        ) : null}
      </button>
    </Card>
  );
}
