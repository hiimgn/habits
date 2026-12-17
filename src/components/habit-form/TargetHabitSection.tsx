import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react';
import { Chip, RadioCard, SegmentedControl } from '@/components/app';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { displayHabitUnit, useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { HealthConnectAutoSource } from '@/integrations/types';
import type {
  HabitDayScheduleMode,
  HabitGoalPeriod,
  HabitGoalType,
  HabitList,
  HabitReminder,
  HabitType,
} from '@/types/habit';
import {
  FORM_SELECT_NO_TRUNCATE_CLASS,
  FORM_VALUE_PILL_WIDTH_CLASS,
  GOAL_PILL_CLASS,
  GOAL_STEPPER_WIDTH_CLASS,
  HabitHealthAutoRow,
  HabitListRow,
  HabitRemindersSection,
  HelpLabel,
  TOUCH_PAD,
} from './habitFormShared';

export interface TargetHabitSectionProps {
  open: boolean;
  type: HabitType;
  goalType: HabitGoalType;
  setGoalType: (next: HabitGoalType) => void;
  target: string;
  setTarget: (next: string) => void;
  targetMinutes: string;
  setTargetMinutes: (next: string) => void;
  unit: string;
  unitPlural: string;
  unitDisplay: string;
  unitPresets: string[];
  matchedUnitPreset: string;
  isHoursSelected: boolean;
  parsedTarget: number;
  parsedMinutes: number;
  minMinutesForHours: number;
  goalPeriod: HabitGoalPeriod;
  setGoalPeriod: (next: HabitGoalPeriod) => void;
  periodLabel: string;
  dayScheduleMode: HabitDayScheduleMode;
  setDayScheduleMode: (next: HabitDayScheduleMode) => void;
  weeklyDays: number[];
  setWeeklyDays: (next: number[]) => void;
  weekdays: Array<{ jsDay: number; label: string }>;
  toggleDay: (jsDay: number) => void;
  daysPerWeek: number;
  setDaysPerWeek: (updater: (prev: number) => number) => void;
  stepAmount: number;
  listId: string;
  selectedListLabel: string;
  customLists: HabitList[];
  setListId: (next: string) => void;
  healthAutoSource: HealthConnectAutoSource;
  setHealthAutoSource: (next: HealthConnectAutoSource) => void;
  timerSettingsSummary: string;
  remindersOpen: boolean;
  onToggleRemindersOpen: () => void;
  remindersCount: number;
  sortedReminders: HabitReminder[];
  onToggleReminderEnabled: (id: string, enabled: boolean) => void;
  onDeleteReminder: (id: string) => void;
  handleSelectUnit: (nextUnit: string, nextPlural?: string) => void;
  onOpenCustomUnit: () => void;
  onOpenCustomPeriod: () => void;
  onOpenIncrement: () => void;
  onOpenCreateList: () => void;
  onOpenTimerSettings: () => void;
  onOpenSchedule: () => void;
  onOpenAddReminder: () => void;
}

export function TargetHabitSection({
  open,
  type,
  goalType,
  setGoalType,
  target,
  setTarget,
  targetMinutes,
  setTargetMinutes,
  unit,
  unitPlural,
  unitDisplay,
  unitPresets,
  matchedUnitPreset,
  isHoursSelected,
  parsedTarget,
  parsedMinutes,
  minMinutesForHours,
  goalPeriod,
  setGoalPeriod,
  periodLabel,
  dayScheduleMode,
  setDayScheduleMode,
  weeklyDays,
  setWeeklyDays,
  weekdays,
  toggleDay,
  daysPerWeek,
  setDaysPerWeek,
  stepAmount,
  listId,
  selectedListLabel,
  customLists,
  setListId,
  healthAutoSource,
  setHealthAutoSource,
  timerSettingsSummary,
  remindersOpen,
  onToggleRemindersOpen,
  remindersCount,
  sortedReminders,
  onToggleReminderEnabled,
  onDeleteReminder,
  handleSelectUnit,
  onOpenCustomUnit,
  onOpenCustomPeriod,
  onOpenIncrement,
  onOpenCreateList,
  onOpenTimerSettings,
  onOpenSchedule,
  onOpenAddReminder,
}: TargetHabitSectionProps) {
  const { lang, t } = useI18n();
  const goalTypeRowRef = useRef<HTMLDivElement | null>(null);
  const goalTypeLabelRef = useRef<HTMLDivElement | null>(null);
  const goalTypeSegRef = useRef<HTMLDivElement | null>(null);
  const goalTypeSegNaturalWRef = useRef<number>(0);
  const [goalTypeWrapped, setGoalTypeWrapped] = useState(false);

  useLayoutEffect(() => {
    goalTypeSegNaturalWRef.current = 0;
    setGoalTypeWrapped(false);
  }, [lang, open]);

  useLayoutEffect(() => {
    if (!open) return;
    const rowEl = goalTypeRowRef.current;
    const labelEl = goalTypeLabelRef.current;
    const segEl = goalTypeSegRef.current;
    if (!rowEl || !labelEl || !segEl) return;

    const evaluateWrap = () => {
      const rowW = rowEl.clientWidth;
      const labelW = labelEl.offsetWidth;
      if (!goalTypeWrapped || goalTypeSegNaturalWRef.current === 0) {
        goalTypeSegNaturalWRef.current = segEl.offsetWidth;
      }
      const naturalSegW = goalTypeSegNaturalWRef.current || segEl.offsetWidth;
      if (rowW <= 0 || naturalSegW <= 0) return;
      const needed = labelW + 12 + naturalSegW;
      const shouldWrap = rowW < needed;
      setGoalTypeWrapped((prev) => (prev === shouldWrap ? prev : shouldWrap));
    };

    evaluateWrap();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(evaluateWrap);
    observer.observe(rowEl);
    observer.observe(labelEl);
    return () => observer.disconnect();
  }, [open, lang, goalTypeWrapped]);

  return (
    <>
      <div className="space-y-4">
        {/* Loại mục tiêu */}
        <div
          ref={goalTypeRowRef}
          className={cn(
            'flex gap-x-3 gap-y-2',
            goalTypeWrapped
              ? 'flex-col items-stretch'
              : 'flex-row items-center justify-between',
          )}
        >
          <div ref={goalTypeLabelRef} className="shrink-0 self-start sm:self-auto">
            <HelpLabel label={t('goalTypeLabel')} helpText={t('helpGoalType')} />
          </div>

          <div
            ref={goalTypeSegRef}
            className={cn(goalTypeWrapped ? 'w-full' : 'shrink-0 ml-auto')}
          >
            <SegmentedControl
              value={goalType}
              onValueChange={(nextGoalType) => {
                setGoalType(nextGoalType);
                if (nextGoalType === 'positive') {
                  if (isHoursSelected) {
                    const h = Math.round(Number(target) || 0);
                    const m = Math.round(Number(targetMinutes) || 0);
                    if (h <= 0 && m <= 0) {
                      setTargetMinutes('1');
                    }
                  } else if (!target.trim() || (Number(target) || 0) < 1) {
                    setTarget('1');
                  }
                }
              }}
              fullWidth={goalTypeWrapped}
              className={cn('h-10 p-[3px] max-w-full', goalTypeWrapped && 'w-full')}
              itemClassName="h-[32px] px-3.5 text-[13px]"
              options={[
                { value: 'positive', label: t('goalPositive') },
                { value: 'negative', label: t('goalNegative') },
              ]}
            />
          </div>
        </div>

        {/* Target Value + Unit + Period (1 level solid shadcn container) */}
        <div className="space-y-3">
          <div className="rounded-2xl bg-[var(--bg-surface-2)] p-3.5 flex flex-col">
            <div className="text-xs font-medium text-[var(--text-secondary)] text-center mb-3">
              {goalType === 'negative' ? t('goalAtMost') : t('goalAtLeast')}
            </div>

            <div className="grid grid-cols-[140px_minmax(132px,auto)] items-center justify-center gap-2.5">
              {/* Value Stepper */}
              <div
                className={cn(
                  GOAL_STEPPER_WIDTH_CLASS,
                  'inline-flex items-center justify-between rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] h-11 px-1 overflow-hidden',
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (isHoursSelected) {
                      const nextHours = Math.max(0, parsedTarget - 1);
                      setTarget(String(nextHours));
                      if (
                        nextHours === 0 &&
                        parsedMinutes === 0 &&
                        goalType === 'positive'
                      ) {
                        setTargetMinutes('1');
                      }
                    } else {
                      const minVal = goalType === 'negative' ? 0 : 1;
                      setTarget(String(Math.max(minVal, parsedTarget - 1)));
                    }
                  }}
                  aria-label="-1"
                  className={cn(
                    TOUCH_PAD,
                    'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors shrink-0',
                  )}
                >
                  <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={isHoursSelected || goalType === 'negative' ? 0 : 1}
                  max={99999}
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  onBlur={() => {
                    if (isHoursSelected) {
                      const clean = Math.max(
                        0,
                        Math.min(9999, Math.round(Number(target) || 0)),
                      );
                      setTarget(String(clean));
                      if (clean === 0 && parsedMinutes === 0 && goalType === 'positive') {
                        setTargetMinutes('1');
                      }
                    } else {
                      const minVal = goalType === 'negative' ? 0 : 1;
                      const clean = Math.max(
                        minVal,
                        Math.min(99999, Math.round(Number(target) || 0)),
                      );
                      setTarget(String(clean));
                    }
                  }}
                  className="flex-1 min-w-0 h-full bg-transparent text-center text-base font-bold tabular-nums text-[var(--text-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    setTarget(
                      String(Math.min(isHoursSelected ? 9999 : 99999, parsedTarget + 1)),
                    )
                  }
                  aria-label="+1"
                  className={cn(
                    TOUCH_PAD,
                    'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors shrink-0',
                  )}
                >
                  <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>

              {/* Shadcn Select pill for Unit */}
              <Select
                value={matchedUnitPreset}
                onValueChange={(val) => {
                  if (val === '__custom_unit__') {
                    onOpenCustomUnit();
                    return;
                  }
                  handleSelectUnit(val, '');
                }}
              >
                <SelectTrigger
                  centered
                  aria-label={t('unitLabel')}
                  className={cn(
                    GOAL_PILL_CLASS,
                    FORM_SELECT_NO_TRUNCATE_CLASS,
                    'w-full bg-[var(--bg-surface)]',
                  )}
                >
                  <SelectValue>{unitDisplay}</SelectValue>
                </SelectTrigger>
                <SelectContent align="end">
                  {unitPresets.map((u) => (
                    <SelectItem key={u} value={u}>
                      {u}
                    </SelectItem>
                  ))}
                  <SelectItem value="__custom_unit__">{t('unitOptionCustom')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Additional Minutes row when unit is hours (smooth 150ms collapsible reveal) */}
            <div
              aria-hidden={!isHoursSelected}
              className={cn(
                'grid transition-[grid-template-rows,opacity] duration-150 ease-out motion-reduce:transition-none',
                isHoursSelected
                  ? 'grid-rows-[1fr] opacity-100'
                  : 'grid-rows-[0fr] opacity-0 pointer-events-none',
              )}
            >
              <div className="overflow-hidden">
                <div className="pt-3 flex flex-col gap-3">
                  <div className="text-xs font-medium text-[var(--text-muted)] text-center">
                    {t('goalAndConnector')}
                  </div>

                  <div className="grid grid-cols-[140px_minmax(132px,auto)] items-center justify-center gap-2.5">
                    <div
                      className={cn(
                        GOAL_STEPPER_WIDTH_CLASS,
                        'inline-flex items-center justify-between rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] h-11 px-1 overflow-hidden',
                      )}
                    >
                      <button
                        type="button"
                        tabIndex={isHoursSelected ? undefined : -1}
                        onClick={() =>
                          setTargetMinutes(
                            String(Math.max(minMinutesForHours, parsedMinutes - 1)),
                          )
                        }
                        aria-label="-1m"
                        className={cn(
                          TOUCH_PAD,
                          'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors shrink-0',
                        )}
                      >
                        <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        tabIndex={isHoursSelected ? undefined : -1}
                        min={minMinutesForHours}
                        max={59}
                        value={targetMinutes}
                        onChange={(e) => setTargetMinutes(e.target.value)}
                        onBlur={() => {
                          const clean = Math.max(
                            minMinutesForHours,
                            Math.min(59, Math.round(Number(targetMinutes) || 0)),
                          );
                          setTargetMinutes(String(clean));
                        }}
                        className="flex-1 min-w-0 h-full bg-transparent text-center text-base font-bold tabular-nums text-[var(--text-primary)] focus:outline-none"
                      />
                      <button
                        type="button"
                        tabIndex={isHoursSelected ? undefined : -1}
                        onClick={() =>
                          setTargetMinutes(String(Math.min(59, parsedMinutes + 1)))
                        }
                        aria-label="+1m"
                        className={cn(
                          TOUCH_PAD,
                          'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors shrink-0',
                        )}
                      >
                        <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                    </div>

                    <div
                      className={cn(
                        GOAL_PILL_CLASS,
                        'w-full rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 flex items-center justify-center text-[13px] font-medium text-[var(--text-primary)] select-none',
                      )}
                    >
                      <span className="whitespace-nowrap text-center">
                        {t('unitOptionMinutes')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* mỗi + Shadcn Select pill for Period */}
            <div className="text-xs font-medium text-[var(--text-muted)] text-center mt-3">
              {t('goalPerConnector')}
            </div>

            <div className="flex justify-center mt-3">
              <Select
                value={goalPeriod}
                onValueChange={(val) => {
                  if (val === '__custom_period__') {
                    onOpenCustomPeriod();
                    return;
                  }
                  setGoalPeriod(val as HabitGoalPeriod);
                }}
              >
                <SelectTrigger
                  centered
                  aria-label={t('goalPerConnector')}
                  className={cn(
                    GOAL_PILL_CLASS,
                    FORM_SELECT_NO_TRUNCATE_CLASS,
                    'w-fit bg-[var(--bg-surface)]',
                  )}
                >
                  <SelectValue>{periodLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent align="center">
                  <SelectItem value="day">{t('goalPeriodDay')}</SelectItem>
                  <SelectItem value="week">{t('goalPeriodWeek')}</SelectItem>
                  {goalPeriod === 'month' ? (
                    <SelectItem value="month">{t('goalPeriodMonth')}</SelectItem>
                  ) : null}
                  {goalPeriod === 'year' ? (
                    <SelectItem value="year">{t('goalPeriodYear')}</SelectItem>
                  ) : null}
                  {goalPeriod === 'custom' ? (
                    <SelectItem value="custom">{periodLabel}</SelectItem>
                  ) : null}
                  <SelectItem value="__custom_period__">{t('goalPeriodCustom')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Day schedule RadioCards kept at form level (1 card level, zero nesting) */}
          {goalPeriod === 'day' ? (
            <div className="w-full space-y-2" role="radiogroup">
              <RadioCard
                compact
                selected={dayScheduleMode === 'everyDay'}
                onSelect={() => {
                  setDayScheduleMode('everyDay');
                  setWeeklyDays([0, 1, 2, 3, 4, 5, 6]);
                }}
                title={<span className="text-[13px]">{t('dayScheduleEveryDay')}</span>}
              />

              <div className="space-y-2">
                <RadioCard
                  compact
                  selected={dayScheduleMode === 'specificDays'}
                  onSelect={() => {
                    setDayScheduleMode('specificDays');
                    if (weeklyDays.length === 7) {
                      setWeeklyDays([1, 2, 3, 4, 5]);
                    }
                  }}
                  title={<span className="text-[13px]">{t('dayScheduleSpecificDays')}</span>}
                />

                {dayScheduleMode === 'specificDays' ? (
                  <div className="flex items-center justify-center gap-1.5 flex-wrap pt-0.5">
                    {weekdays.map((d) => {
                      const active = weeklyDays.includes(d.jsDay);
                      return (
                        <Chip
                          key={d.jsDay}
                          size="sm"
                          variant={active ? 'selected' : 'default'}
                          onClick={() => toggleDay(d.jsDay)}
                          aria-pressed={active}
                          className="w-9 h-9 px-0 font-semibold"
                        >
                          {d.label}
                        </Chip>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              <div className="space-y-2">
                <RadioCard
                  compact
                  selected={dayScheduleMode === 'daysPerWeek'}
                  onSelect={() => setDayScheduleMode('daysPerWeek')}
                  title={<span className="text-[13px]">{t('dayScheduleDaysPerWeek')}</span>}
                />

                {dayScheduleMode === 'daysPerWeek' ? (
                  <div className="flex items-center justify-center gap-3 pt-0.5">
                    <div className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] h-11 px-1 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setDaysPerWeek((d) => Math.max(1, d - 1))}
                        aria-label="-1"
                        className={cn(
                          TOUCH_PAD,
                          'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors',
                        )}
                      >
                        <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                      <span className="w-10 text-center text-base font-bold tabular-nums text-[var(--text-primary)]">
                        {daysPerWeek}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDaysPerWeek((d) => Math.min(7, d + 1))}
                        aria-label="+1"
                        className={cn(
                          TOUCH_PAD,
                          'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors',
                        )}
                      >
                        <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                    </div>
                    <span className="text-xs sm:text-[13px] font-medium text-[var(--text-secondary)]">
                      {t('daysPerWeekUnit')}
                    </span>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* 4a-tail: Lượng tăng → Danh sách → Bộ hẹn giờ → Lời nhắc */}
      <div className="space-y-4">
        {/* Lượng tăng */}
        <div className="grid grid-cols-[minmax(0,1fr)_136px] items-center gap-3">
          <div
            onClick={onOpenIncrement}
            className="min-w-0 py-1 text-left cursor-pointer group"
          >
            <HelpLabel label={t('incrementLabel')} helpText={t('helpIncrement')} />
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenIncrement();
            }}
            className={cn(
              TOUCH_PAD,
              FORM_VALUE_PILL_WIDTH_CLASS,
              'h-10 px-3 inline-flex items-center justify-between gap-1.5 text-xs sm:text-[13px] font-medium text-[var(--text-primary)] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)] cursor-pointer transition-colors group',
            )}
          >
            <span className="tabular-nums truncate flex-1 text-left">
              {stepAmount} {displayHabitUnit(unit, unitPlural, stepAmount, lang)}
            </span>
            <ChevronRight
              className="w-4 h-4 text-[var(--text-muted)] shrink-0 group-hover:text-[var(--text-primary)] transition-colors"
              strokeWidth={1.75}
            />
          </button>
        </div>

        {/* Danh sách */}
        <HabitListRow
          listId={listId}
          selectedListLabel={selectedListLabel}
          customLists={customLists}
          onSelectListId={setListId}
          onOpenCreateList={onOpenCreateList}
        />

        {/* Tự động từ Health Connect (chỉ cho thói quen Số lượng & Hẹn giờ) */}
        {type === 'count' || type === 'timer' ? (
          <HabitHealthAutoRow
            healthAutoSource={healthAutoSource}
            onChangeHealthAutoSource={setHealthAutoSource}
          />
        ) : null}

        {/* Bộ hẹn giờ */}
        <div className="grid grid-cols-[minmax(0,1fr)_136px] items-center gap-3">
          <div
            onClick={onOpenTimerSettings}
            className="min-w-0 py-1 text-left cursor-pointer group"
          >
            <HelpLabel label={t('timerRowLabel')} helpText={t('helpTimerSettings')} />
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenTimerSettings();
            }}
            className={cn(
              TOUCH_PAD,
              FORM_VALUE_PILL_WIDTH_CLASS,
              'h-10 px-3 inline-flex items-center justify-between gap-1.5 text-xs sm:text-[13px] font-medium text-[var(--text-primary)] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)] cursor-pointer transition-colors group',
            )}
          >
            <span className="truncate flex-1 text-left">{timerSettingsSummary}</span>
            <ChevronRight
              className="w-4 h-4 text-[var(--text-muted)] shrink-0 group-hover:text-[var(--text-primary)] transition-colors"
              strokeWidth={1.75}
            />
          </button>
        </div>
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
