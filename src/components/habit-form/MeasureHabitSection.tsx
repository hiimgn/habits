import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@/components/ui';
import { clampCustomPeriodDays } from '@/lib/habitForm';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type {
  HabitGoalPeriod,
  HabitList,
  HabitReminder,
  HabitType,
} from '@/types/habit';
import {
  FORM_VALUE_PILL_WIDTH_CLASS,
  HabitListRow,
  HabitRemindersSection,
  HelpLabel,
  TOUCH_PAD,
} from './habitFormShared';

export interface MeasureHabitSectionProps {
  type: HabitType;
  weightGoalEnabled: boolean;
  setWeightGoalEnabled: (next: boolean) => void;
  weightGoalInput: string;
  setWeightGoalInput: (next: string) => void;
  weightGoalErrorText: string | null;
  goalPeriod: HabitGoalPeriod;
  setGoalPeriod: (next: HabitGoalPeriod) => void;
  customPeriodDays: number;
  setCustomPeriodDays: (next: number) => void;
  inlinePeriodDaysInput: string;
  setInlinePeriodDaysInput: (next: string) => void;
  listId: string;
  selectedListLabel: string;
  customLists: HabitList[];
  setListId: (next: string) => void;
  onOpenCreateList: () => void;
  remindersOpen: boolean;
  onToggleRemindersOpen: () => void;
  remindersCount: number;
  sortedReminders: HabitReminder[];
  onToggleReminderEnabled: (id: string, enabled: boolean) => void;
  onDeleteReminder: (id: string) => void;
  onOpenSchedule: () => void;
  onOpenAddReminder: () => void;
}

export function MeasureHabitSection({
  type,
  weightGoalEnabled,
  setWeightGoalEnabled,
  weightGoalInput,
  setWeightGoalInput,
  weightGoalErrorText,
  goalPeriod,
  setGoalPeriod,
  customPeriodDays,
  setCustomPeriodDays,
  inlinePeriodDaysInput,
  setInlinePeriodDaysInput,
  listId,
  selectedListLabel,
  customLists,
  setListId,
  onOpenCreateList,
  remindersOpen,
  onToggleRemindersOpen,
  remindersCount,
  sortedReminders,
  onToggleReminderEnabled,
  onDeleteReminder,
  onOpenSchedule,
  onOpenAddReminder,
}: MeasureHabitSectionProps) {
  const { t } = useI18n();

  return (
    <>
      <div className="space-y-4">
        {type === 'weight' ? (
          <div className="rounded-2xl bg-[var(--bg-surface-2)] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <HelpLabel label={t('weightGoalToggleLabel')} helpText={t('helpWeightGoal')} />
              </div>
              <Switch
                checked={weightGoalEnabled}
                onCheckedChange={setWeightGoalEnabled}
                label={t('weightGoalToggleLabel')}
              />
            </div>

            {weightGoalEnabled ? (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)] block">
                  {t('weightGoalInputLabel')}
                </label>
                <div
                  className={cn(
                    'flex items-center gap-2 rounded-full border bg-[var(--bg-surface)] h-11 px-4 transition-colors',
                    weightGoalErrorText
                      ? 'border-[var(--destructive)] focus-within:border-[var(--destructive)]'
                      : 'border-[var(--border-subtle)] focus-within:border-[var(--border-strong)]',
                  )}
                >
                  <input
                    type="text"
                    inputMode="decimal"
                    value={weightGoalInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (/^[0-9.,]*$/.test(raw)) {
                        setWeightGoalInput(raw);
                      }
                    }}
                    placeholder="60.0"
                    aria-label={t('weightGoalInputLabel')}
                    aria-invalid={Boolean(weightGoalErrorText)}
                    className="flex-1 min-w-0 h-full bg-transparent text-sm font-semibold tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                  <span className="text-xs font-medium text-[var(--text-muted)] shrink-0 select-none">
                    kg
                  </span>
                </div>
                {weightGoalErrorText ? (
                  <p className="text-xs font-medium text-[var(--destructive)] px-1">
                    {weightGoalErrorText}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="space-y-3">
          <div className="grid grid-cols-[minmax(0,1fr)_136px] items-center gap-3">
            <div className="min-w-0 py-1">
              <HelpLabel label={t('weightGoalPeriodLabel')} helpText={t('helpWeightGoalPeriod')} />
            </div>

            <Select
              value={goalPeriod}
              onValueChange={(val) => {
                const nextPeriod = val as HabitGoalPeriod;
                setGoalPeriod(nextPeriod);
                if (nextPeriod === 'custom') {
                  const safe = clampCustomPeriodDays(customPeriodDays);
                  setCustomPeriodDays(safe);
                  setInlinePeriodDaysInput(String(safe));
                }
              }}
            >
              <SelectTrigger
                aria-label={t('weightGoalPeriodLabel')}
                className={cn(
                  FORM_VALUE_PILL_WIDTH_CLASS,
                  'min-h-[40px] h-10 px-3 bg-[var(--bg-surface-2)]',
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="day">{t('goalPeriodDay')}</SelectItem>
                <SelectItem value="week">{t('goalPeriodWeek')}</SelectItem>
                {goalPeriod === 'month' ? (
                  <SelectItem value="month">{t('goalPeriodMonth')}</SelectItem>
                ) : null}
                {goalPeriod === 'year' ? (
                  <SelectItem value="year">{t('goalPeriodYear')}</SelectItem>
                ) : null}
                <SelectItem value="custom">{t('goalPeriodCustom')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {goalPeriod === 'custom' ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                {t('customPeriodEveryLabel')}
              </span>

              <div className="flex items-center gap-2.5 shrink-0">
                <div className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] h-11 px-1 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      const next = clampCustomPeriodDays(customPeriodDays - 1);
                      setCustomPeriodDays(next);
                      setInlinePeriodDaysInput(String(next));
                    }}
                    aria-label="-1"
                    className={cn(
                      TOUCH_PAD,
                      'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors',
                    )}
                  >
                    <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={2}
                    max={365}
                    value={inlinePeriodDaysInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setInlinePeriodDaysInput(raw);
                      const num = Number(raw);
                      if (raw.trim() !== '' && Number.isFinite(num) && num >= 2) {
                        setCustomPeriodDays(clampCustomPeriodDays(num));
                      }
                    }}
                    onBlur={() => {
                      const safe = clampCustomPeriodDays(inlinePeriodDaysInput);
                      setCustomPeriodDays(safe);
                      setInlinePeriodDaysInput(String(safe));
                    }}
                    aria-label={t('customPeriodInterval')}
                    className="w-12 h-full bg-transparent text-center text-base font-bold tabular-nums text-[var(--text-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = clampCustomPeriodDays(customPeriodDays + 1);
                      setCustomPeriodDays(next);
                      setInlinePeriodDaysInput(String(next));
                    }}
                    aria-label="+1"
                    className={cn(
                      TOUCH_PAD,
                      'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors',
                    )}
                  >
                    <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>
                <span className="text-[13px] font-medium text-[var(--text-secondary)] whitespace-nowrap">
                  {t('customPeriodDaysUnit')}
                </span>
              </div>
            </div>
          ) : null}
        </div>

        <HabitListRow
          listId={listId}
          selectedListLabel={selectedListLabel}
          customLists={customLists}
          onSelectListId={setListId}
          onOpenCreateList={onOpenCreateList}
        />
      </div>

      <HabitRemindersSection
        withTopDivider={false}
        remindersOpen={remindersOpen}
        onToggleRemindersOpen={onToggleRemindersOpen}
        remindersCount={remindersCount}
        sortedReminders={sortedReminders}
        onToggleReminderEnabled={onToggleReminderEnabled}
        onDeleteReminder={onDeleteReminder}
        onOpenSchedule={onOpenSchedule}
        onOpenAddReminder={onOpenAddReminder}
      />
    </>
  );
}
