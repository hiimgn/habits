import { AlertCircle, ArrowRight, Award } from 'lucide-react';
import { DateTimeWheelPicker } from '@/components/DateTimeWheelPicker';
import { Chip, ChipScroller, WheelPickerFrame } from '@/components/app';
import { Switch } from '@/components/ui';
import { QUIT_MILESTONES } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { HabitList, HabitReminder } from '@/types/habit';
import {
  HabitListRow,
  HabitRemindersSection,
  HelpLabel,
} from './habitFormShared';

export interface QuitHabitSectionProps {
  quitStartDateKey: string;
  realTodayKey: string;
  quitStartHour: number;
  quitStartMinute: number;
  isQuitStartFuture: boolean;
  onChangeQuitStartDateKey: (nextKey: string) => void;
  onChangeQuitStartHour: (nextHour: number) => void;
  onChangeQuitStartMinute: (nextMinute: number) => void;
  quitMilestonesEnabled: boolean;
  setQuitMilestonesEnabled: (next: boolean) => void;
  quitMilestones: string[];
  toggleMilestone: (id: string) => void;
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

export function QuitHabitSection({
  quitStartDateKey,
  realTodayKey,
  quitStartHour,
  quitStartMinute,
  isQuitStartFuture,
  onChangeQuitStartDateKey,
  onChangeQuitStartHour,
  onChangeQuitStartMinute,
  quitMilestonesEnabled,
  setQuitMilestonesEnabled,
  quitMilestones,
  toggleMilestone,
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
}: QuitHabitSectionProps) {
  const { lang, t } = useI18n();

  return (
    <>
      <div className="space-y-4">
        <div className="space-y-2.5">
          <HelpLabel label={t('quitStartDateLabel')} helpText={t('helpQuitStartDate')} />

          <WheelPickerFrame className="bg-[var(--bg-surface-2)] p-3 space-y-2.5">
            <DateTimeWheelPicker
              dateKey={quitStartDateKey}
              todayKey={realTodayKey}
              includeTime
              hour={quitStartHour}
              minute={quitStartMinute}
              visibleRows={5}
              showWeekday
              onChangeDateKey={onChangeQuitStartDateKey}
              onChangeHour={onChangeQuitStartHour}
              onChangeMinute={onChangeQuitStartMinute}
            />

            {isQuitStartFuture ? (
              <div className="rounded-full border border-[var(--destructive)]/45 bg-[var(--destructive)]/12 px-3.5 py-2 flex items-center justify-center gap-2 text-xs font-medium text-[var(--destructive)]">
                <AlertCircle
                  className="w-4 h-4 shrink-0 text-[var(--destructive)]"
                  strokeWidth={1.75}
                />
                <span>{t('quitStartFutureError')}</span>
              </div>
            ) : null}
          </WheelPickerFrame>
        </div>

        {/* Thông báo cột mốc */}
        <div className="rounded-2xl bg-[var(--bg-surface-2)] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Award
                className="w-4 h-4 text-[var(--text-secondary)] shrink-0"
                strokeWidth={1.75}
              />
              <HelpLabel
                label={t('quitMilestoneTitle')}
                helpText={t('quitMilestoneSubtitle')}
              />
            </div>
            <Switch
              checked={quitMilestonesEnabled}
              onCheckedChange={setQuitMilestonesEnabled}
              label={t('quitMilestoneTitle')}
            />
          </div>

          {quitMilestonesEnabled ? (
            <ChipScroller fadeSizePx={32} className="pt-0.5" innerClassName="gap-1.5 pr-3">
              {QUIT_MILESTONES.map((ms, idx) => {
                const active = quitMilestones.includes(ms.id);
                return (
                  <div key={ms.id} className="flex items-center gap-1.5 shrink-0">
                    <Chip
                      size="md"
                      variant={active ? 'default' : 'muted'}
                      onClick={() => toggleMilestone(ms.id)}
                      aria-pressed={active}
                      className={cn(
                        active
                          ? 'bg-[var(--bg-surface)] border-[var(--border-strong)]/80 text-[var(--text-primary)]'
                          : 'bg-transparent opacity-50 hover:opacity-80',
                      )}
                    >
                      {lang === 'vi' ? ms.vi : ms.en}
                    </Chip>
                    {idx < QUIT_MILESTONES.length - 1 ? (
                      <ArrowRight
                        aria-hidden="true"
                        className="w-3 h-3 text-[var(--text-muted)] shrink-0"
                        strokeWidth={1.75}
                      />
                    ) : null}
                  </div>
                );
              })}
            </ChipScroller>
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
