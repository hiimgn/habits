import { Repeat } from 'lucide-react';
import { Checkbox } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import {
  formatTaskDueLine,
  normalizeTaskPriority,
  normalizeTaskRecurrence,
} from '@/lib/tasks';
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

const PRIORITY_LABEL_KEY: Record<
  Exclude<TaskPriority, 'none'>,
  'taskPriorityHigh' | 'taskPriorityMedium' | 'taskPriorityLow'
> = {
  high: 'taskPriorityHigh',
  medium: 'taskPriorityMedium',
  low: 'taskPriorityLow',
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
  const recurrence = normalizeTaskRecurrence(task.taskRecurrence);
  const dotClass = priority !== 'none' ? PRIORITY_DOT_CLASS[priority] : null;
  const priorityLabel = priority !== 'none' ? t(PRIORITY_LABEL_KEY[priority]) : null;

  const shouldShowDue = (showDueDate || overdueSectionStyle) && Boolean(task.dueDateKey);
  const dueText =
    shouldShowDue && task.dueDateKey ? formatTaskDueLine(task.dueDateKey, todayKey, lang) : null;
  const isOverdue = Boolean(!done && task.dueDateKey && task.dueDateKey < todayKey);

  return (
    <div className="flex items-center gap-3 px-3.5 py-1 min-h-[44px] transition-colors hover:bg-[var(--bg-surface-2)]/60">
      <Checkbox
        checked={done}
        onCheckedChange={() => onToggle(task)}
        aria-label={t('markTaskDoneAria', { name: task.name })}
      />

      <button
        type="button"
        onClick={() => onEdit(task)}
        className="flex-1 min-w-0 min-h-[44px] py-1.5 text-left cursor-pointer flex items-center justify-between gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      >
        <div className="min-w-0 flex-1 flex flex-col justify-center">
          <span
            className={cn(
              'text-[14px] font-medium leading-snug line-clamp-2 break-words transition-colors',
              done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]',
            )}
          >
            {task.name}
          </span>

          {dueText || recurrence !== 'none' ? (
            <span
              className={cn(
                'inline-flex items-center gap-1 text-xs tabular-nums leading-tight mt-0.5 truncate',
                isOverdue ? 'text-[var(--destructive)] font-medium' : 'text-[var(--text-muted)]',
              )}
            >
              {recurrence !== 'none' ? (
                <Repeat className="w-3 h-3 shrink-0" strokeWidth={1.75} />
              ) : null}
              {dueText ? <span className="truncate">{dueText}</span> : null}
            </span>
          ) : null}
        </div>

        {dotClass && priorityLabel ? (
          <span
            role="img"
            aria-label={priorityLabel}
            title={priorityLabel}
            className={cn('w-2 h-2 rounded-full shrink-0', dotClass)}
          />
        ) : null}
      </button>
    </div>
  );
}
