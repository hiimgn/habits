import type { ReactNode } from 'react';
import {
  Ban,
  Bell,
  CalendarClock,
  ChevronDown,
  CircleCheck,
  NotebookPen,
  Plus,
  Scale,
  Smile,
  Timer,
  Trash2,
} from 'lucide-react';
import {
  HelpBubble,
  IconButton,
  type WheelOption,
} from '@/components/app';
import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@/components/ui';
import { getWeekdayPickerOrder } from '@/lib/date';
import { useI18n, type Lang } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { HealthConnectAutoSource } from '@/integrations/types';
import type { HabitList, HabitReminder, HabitType } from '@/types/habit';

export const HOUR_OPTIONS: WheelOption<number>[] = Array.from({ length: 24 }, (_, h) => ({
  value: h,
  label: String(h).padStart(2, '0'),
}));

export const MINUTE_OPTIONS: WheelOption<number>[] = Array.from({ length: 60 }, (_, m) => ({
  value: m,
  label: String(m).padStart(2, '0'),
}));

export const TIMER_HOURS_OPTIONS: WheelOption<number>[] = Array.from({ length: 24 }, (_, h) => ({
  value: h,
  label: String(h),
}));

export const TIMER_MINUTES_OPTIONS: WheelOption<number>[] = Array.from({ length: 60 }, (_, m) => ({
  value: m,
  label: String(m),
}));

export const TOUCH_PAD =
  'relative after:content-[""] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:min-w-[44px] after:min-h-[44px]';

/**
 * Shared width class for all right-column / value pills in HabitFormBody
 * so Loại theo dõi, Chu kỳ, Lượng tăng, Danh sách, and Bộ hẹn giờ align in one column.
 */
export const FORM_VALUE_PILL_WIDTH_CLASS = 'w-[136px] shrink-0 whitespace-nowrap';
export const FORM_SELECT_NO_TRUNCATE_CLASS =
  '[&>span]:!overflow-visible [&>span]:!whitespace-nowrap [&>span]:!text-clip';
export const TRACKING_TYPE_PILL_WIDTH_CLASS = 'w-[136px] shrink-0 whitespace-nowrap';
export const GOAL_STEPPER_WIDTH_CLASS = 'w-[140px] shrink-0';
export const GOAL_PILL_CLASS = 'min-w-[132px] min-h-[44px] h-11 shrink-0 whitespace-nowrap';

export function HelpLabel({
  label,
  helpText,
  optionalHint,
}: {
  label: string;
  helpText: string;
  optionalHint?: string;
}) {
  return (
    <div className="flex items-center gap-1.5 flex-nowrap min-w-0">
      <span className="text-[13px] font-medium text-[var(--text-primary)] whitespace-nowrap">
        {label}
      </span>
      {optionalHint ? (
        <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
          {optionalHint}
        </span>
      ) : null}
      <HelpBubble helpText={helpText} ariaLabel={label} />
    </div>
  );
}

export function getTrackingMeta(
  type: HabitType,
  t: (k: Parameters<ReturnType<typeof useI18n>['t']>[0]) => string,
): { label: string; icon: ReactNode } {
  const cls = 'w-4 h-4 shrink-0';
  switch (type) {
    case 'quit':
      return { label: t('typeQuitTitle'), icon: <Ban className={cls} strokeWidth={1.75} /> };
    case 'mood':
      return { label: t('typeMoodTitle'), icon: <Smile className={cls} strokeWidth={1.75} /> };
    case 'weight':
      return { label: t('typeWeightTitle'), icon: <Scale className={cls} strokeWidth={1.75} /> };
    case 'timer':
      return { label: t('typeTimerTitle'), icon: <Timer className={cls} strokeWidth={1.75} /> };
    case 'journal':
      return {
        label: t('trackingJournalTitle'),
        icon: <NotebookPen className={cls} strokeWidth={1.75} />,
      };
    default:
      return { label: t('typeCountTitle'), icon: <CircleCheck className={cls} strokeWidth={1.75} /> };
  }
}

export function formatReminderDays(days: number[], lang: Lang): string {
  const order = getWeekdayPickerOrder(lang);
  if (days.length === 7) return lang === 'vi' ? 'Hằng ngày' : 'Daily';
  const sorted = order.filter((o) => days.includes(o.jsDay)).map((o) => o.label);
  return sorted.join(', ');
}

export function HabitListRow({
  listId,
  selectedListLabel,
  customLists,
  onSelectListId,
  onOpenCreateList,
}: {
  listId: string;
  selectedListLabel: string;
  customLists: HabitList[];
  onSelectListId: (listId: string) => void;
  onOpenCreateList: () => void;
}) {
  const { t } = useI18n();

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_136px] items-center gap-3">
      <div className="min-w-0 py-1">
        <HelpLabel label={t('listLabel')} helpText={t('helpList')} />
      </div>

      <Select
        value={listId}
        onValueChange={(val) => {
          if (val === '__create_list__') {
            onOpenCreateList();
            return;
          }
          onSelectListId(val);
        }}
      >
        <SelectTrigger
          aria-label={t('listLabel')}
          className={cn(
            FORM_VALUE_PILL_WIDTH_CLASS,
            'min-h-[40px] h-10 px-3 bg-[var(--bg-surface-2)]',
          )}
        >
          <SelectValue>{selectedListLabel}</SelectValue>
        </SelectTrigger>
        <SelectContent align="end">
          <SelectItem value="default">{t('listDefault')}</SelectItem>
          {customLists.map((lst) => (
            <SelectItem key={lst.id} value={lst.id}>
              {lst.name}
            </SelectItem>
          ))}
          <SelectItem value="__create_list__">{t('createListOption')}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

export function HabitHealthAutoRow({
  healthAutoSource,
  onChangeHealthAutoSource,
}: {
  healthAutoSource: HealthConnectAutoSource;
  onChangeHealthAutoSource: (source: HealthConnectAutoSource) => void;
}) {
  const { t } = useI18n();

  const healthAutoOptions: Array<{ value: HealthConnectAutoSource; label: string }> = [
    { value: 'none', label: t('hcSourceNone') },
    { value: 'workout_any', label: t('hcSourceWorkoutAny') },
    { value: 'workout_strength', label: t('hcSourceWorkoutStrength') },
    { value: 'workout_running', label: t('hcSourceWorkoutRunning') },
    { value: 'steps', label: t('hcSourceSteps') },
    { value: 'calories', label: t('hcSourceCalories') },
    { value: 'distance', label: t('hcSourceDistance') },
    { value: 'sleep', label: t('hcSourceSleep') },
  ];

  const selectedHealthAutoLabel =
    healthAutoOptions.find((opt) => opt.value === healthAutoSource)?.label ?? t('hcSourceNone');

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_136px] items-center gap-3">
      <div className="min-w-0 py-1">
        <HelpLabel label={t('hcHabitAutoTitle')} helpText={t('hcHabitAutoHelp')} />
      </div>

      <Select
        value={healthAutoSource}
        onValueChange={(val) => onChangeHealthAutoSource(val as HealthConnectAutoSource)}
      >
        <SelectTrigger
          aria-label={t('hcHabitAutoTitle')}
          className={cn(
            FORM_VALUE_PILL_WIDTH_CLASS,
            'min-h-[40px] h-10 px-3 bg-[var(--bg-surface-2)]',
          )}
        >
          <SelectValue>{selectedHealthAutoLabel}</SelectValue>
        </SelectTrigger>
        <SelectContent align="end">
          {healthAutoOptions.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function HabitRemindersSection({
  withTopDivider,
  remindersOpen,
  onToggleRemindersOpen,
  remindersCount,
  sortedReminders,
  onToggleReminderEnabled,
  onDeleteReminder,
  onOpenSchedule,
  onOpenAddReminder,
}: {
  withTopDivider: boolean;
  remindersOpen: boolean;
  onToggleRemindersOpen: () => void;
  remindersCount: number;
  sortedReminders: HabitReminder[];
  onToggleReminderEnabled: (id: string, enabled: boolean) => void;
  onDeleteReminder: (id: string) => void;
  onOpenSchedule: () => void;
  onOpenAddReminder: () => void;
}) {
  const { lang, t } = useI18n();

  return (
    <section
      className={cn(
        'space-y-3',
        withTopDivider && 'pt-2 border-t border-[var(--border-subtle)]',
      )}
    >
      <button
        type="button"
        onClick={onToggleRemindersOpen}
        className="w-full min-h-[44px] flex items-center justify-between py-1 cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
          <span className="text-[14px] font-semibold text-[var(--text-primary)]">
            {t('remindersSectionTitle')}
          </span>
        </div>
        <ChevronDown
          className={cn(
            'w-4 h-4 text-[var(--text-secondary)] transition-transform',
            !remindersOpen && '-rotate-90',
          )}
          strokeWidth={1.75}
        />
      </button>

      {remindersOpen ? (
        <div className="space-y-3">
          <p className="text-xs text-[var(--text-secondary)] text-center">
            {t('remindersCountSummary', { count: remindersCount })}
          </p>

          {remindersCount > 0 ? (
            <div className="space-y-2">
              {sortedReminders.map((rem) => (
                <div
                  key={rem.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
                      {String(rem.hour).padStart(2, '0')}:{String(rem.minute).padStart(2, '0')}
                      {rem.label ? (
                        <span className="ml-2 text-xs font-medium text-[var(--text-secondary)]">
                          · {rem.label}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {formatReminderDays(rem.days, lang)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Switch
                      checked={rem.enabled}
                      onCheckedChange={(checked) => onToggleReminderEnabled(rem.id, checked)}
                      label={t('remindersSectionTitle')}
                    />
                    <IconButton
                      variant="ghost"
                      size="sm"
                      onClick={() => onDeleteReminder(rem.id)}
                      aria-label={t('delete')}
                      className="text-[var(--text-muted)] hover:bg-[var(--bg-surface)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </IconButton>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              variant="secondary"
              onClick={onOpenSchedule}
              className="h-10 text-xs sm:text-[13px]"
            >
              <CalendarClock className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
              <span>{t('viewScheduleBtn')}</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              onClick={onOpenAddReminder}
              className="h-10 text-xs sm:text-[13px]"
            >
              <Plus className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
              <span>{t('addReminderBtn')}</span>
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
