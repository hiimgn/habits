import type { ReactNode } from 'react';
import {
  Ban,
  Bell,
  CircleCheck,
  NotebookPen,
  Plus,
  Scale,
  Smile,
  Timer,
} from 'lucide-react';
import {
  HelpBubble,
  IconButton,
  type WheelOption,
} from '@/components/app';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { getWeekdayPickerOrder } from '@/lib/date';
import { useI18n, type Lang } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { HealthConnectAutoSource } from '@/integrations/types';
import type { HabitList, HabitReminder, HabitType } from '@/types/habit';
import { ReminderCardList } from './HabitReminderComponents';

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
  sortedReminders,
  onToggleReminderEnabled,
  onEditReminder,
  onOpenAddReminder,
}: {
  withTopDivider: boolean;
  sortedReminders: HabitReminder[];
  onToggleReminderEnabled: (id: string, enabled: boolean) => void;
  onEditReminder: (reminder: HabitReminder) => void;
  onOpenAddReminder: () => void;
}) {
  const { t } = useI18n();

  return (
    <section
      className={cn(
        'space-y-2.5',
        withTopDivider && 'pt-2 border-t border-[var(--border-subtle)]',
      )}
    >
      <div className="min-h-[44px] flex items-center justify-between gap-2 py-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <Bell className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
          <span className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
            {t('remindersSectionTitle')}
          </span>
        </div>

        <IconButton
          variant="surface-elevated"
          size="sm"
          onClick={onOpenAddReminder}
          aria-label={t('addReminderBtn')}
          title={t('addReminderBtn')}
        >
          <Plus className="w-4 h-4" strokeWidth={2} />
        </IconButton>
      </div>

      <ReminderCardList
        sortedReminders={sortedReminders}
        onEditReminder={onEditReminder}
        onToggleReminderEnabled={onToggleReminderEnabled}
      />
    </section>
  );
}
