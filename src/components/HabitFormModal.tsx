import { useRef, useState, type MutableRefObject } from 'react';
import { AlertCircle, ChevronRight, Trash2, X } from 'lucide-react';
import { AppSheet, HelpBubble, IconButton } from '@/components/app';
import { Button, Input } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Habit, HabitDraft, HabitList, HabitType } from '@/types/habit';
import { HabitFormSubSheets } from './habit-form/HabitFormSubSheets';
import { MeasureHabitSection } from './habit-form/MeasureHabitSection';
import { QuitHabitSection } from './habit-form/QuitHabitSection';
import { TargetHabitSection } from './habit-form/TargetHabitSection';
import {
  HelpLabel,
  TOUCH_PAD,
  TRACKING_TYPE_PILL_WIDTH_CLASS,
} from './habit-form/habitFormShared';
import { useHabitFormState } from './habit-form/useHabitFormState';

export interface HabitFormBodyProps {
  open: boolean;
  editingHabit: Habit | null;
  initialValues?: HabitDraft | null;
  existingHabits?: Habit[];
  customLists: HabitList[];
  onCreateCustomList: (name: string) => Promise<HabitList> | HabitList;
  onClose: () => void;
  onSave: (values: HabitDraft, existingId?: string) => Promise<boolean> | boolean | void;
  onOpenExistingHabit?: (habit: Habit) => void;
  onRestoreHabit?: (habit: Habit) => Promise<boolean> | boolean | void;
  onArchiveHabit?: (habit: Habit) => Promise<void> | void;
  onDelete?: (habit: Habit) => void;
  onRequestTrackingPicker?: (currentPartial: Partial<HabitDraft>) => void;
  externalType?: HabitType;
  submitRef?: MutableRefObject<(() => void) | null>;
  onFormStateChange?: (state: { dirty: boolean; canSubmit: boolean }) => void;
  confirmDeleteOpen?: boolean;
  onConfirmDeleteOpenChange?: (open: boolean) => void;
}

interface HabitFormModalProps {
  open: boolean;
  closeIcon?: 'close' | 'back';
  editingHabit: Habit | null;
  initialValues?: HabitDraft | null;
  existingHabits?: Habit[];
  customLists: HabitList[];
  onCreateCustomList: (name: string) => Promise<HabitList> | HabitList;
  onClose: () => void;
  onSave: (values: HabitDraft, existingId?: string) => Promise<boolean> | boolean | void;
  onOpenExistingHabit?: (habit: Habit) => void;
  onRestoreHabit?: (habit: Habit) => Promise<boolean> | boolean | void;
  onArchiveHabit?: (habit: Habit) => Promise<void> | void;
  onDelete?: (habit: Habit) => void;
}

export function HabitFormBody({
  open,
  editingHabit,
  initialValues,
  existingHabits = [],
  customLists,
  onCreateCustomList,
  onClose,
  onSave,
  onRestoreHabit,
  onArchiveHabit,
  onDelete,
  onRequestTrackingPicker,
  externalType,
  submitRef,
  onFormStateChange,
  confirmDeleteOpen: controlledConfirmDeleteOpen,
  onConfirmDeleteOpenChange,
}: HabitFormBodyProps) {
  const s = useHabitFormState({
    open,
    editingHabit,
    initialValues,
    existingHabits,
    customLists,
    onClose,
    onSave,
    externalType,
    submitRef,
    onFormStateChange,
    confirmDeleteOpen: controlledConfirmDeleteOpen,
    onConfirmDeleteOpenChange,
  });

  const { t } = s;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void s.executeSave();
      }}
      className="space-y-5 pb-8"
    >
      {/* 1. Tên (tối đa 30 ký tự) */}
      <div className="space-y-2">
        <HelpLabel label={t('habitNameLabel')} helpText={t('helpName')} />
        <div className="relative">
          <Input
            value={s.name}
            maxLength={30}
            onChange={(e) => {
              const next = e.target.value.slice(0, 30);
              if (next.length >= 30 && s.name.length < 30) {
                s.triggerNameLimitHint();
              }
              s.setName(next);
            }}
            onBeforeInput={(e) => {
              const input = e.currentTarget;
              const selCollapsed = input.selectionStart === input.selectionEnd;
              const data = (e as unknown as InputEvent).data;
              if (data && s.name.length >= 30 && selCollapsed) {
                s.triggerNameLimitHint();
              }
            }}
            onPaste={(e) => {
              const input = e.currentTarget;
              const pasted = e.clipboardData?.getData('text') || '';
              const selectedLen = (input.selectionEnd ?? 0) - (input.selectionStart ?? 0);
              if (s.name.length - selectedLen + pasted.length >= 30) {
                s.triggerNameLimitHint();
              }
            }}
            placeholder={t('habitNamePlaceholder')}
            required
            autoFocus={!editingHabit}
            className={cn(
              'h-11 rounded-full bg-[var(--bg-inset)] pr-10 text-sm',
              s.duplicateHabit &&
                'border-[var(--destructive)] focus-visible:border-[var(--destructive)]',
            )}
          />
          {s.name ? (
            <IconButton
              variant="ghost"
              size="xs"
              onClick={() => s.setName('')}
              aria-label={t('clearSearch')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </IconButton>
          ) : null}
        </div>

        {s.nameLimitHintOpen ? (
          <div
            role="status"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--card)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] shadow-sm"
          >
            <span>{t('habitNameMax30Toast')}</span>
          </div>
        ) : null}

        {s.duplicateHabit ? (
          s.duplicateHabit.archived ? (
            <div className="rounded-2xl bg-[var(--bg-surface-2)] pl-3.5 pr-1.5 py-1.5 flex items-center justify-between gap-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--destructive)] min-w-0">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span className="truncate">{t('formDuplicateArchivedError')}</span>
              </span>
              {onRestoreHabit ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const ok = await onRestoreHabit(s.duplicateHabit!);
                    if (ok !== false) {
                      onClose();
                    }
                  }}
                  className="shrink-0 h-8 px-3 text-[11px]"
                >
                  {t('archivedRestoreBtn')}
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-1 text-xs font-medium text-[var(--destructive)]">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>{t('formDuplicateActiveError')}</span>
            </div>
          )
        ) : null}
      </div>

      {/* 2. Mô tả (ngay dưới Tên) */}
      <div className="space-y-2">
        <HelpLabel label={t('descriptionLabel')} helpText={t('helpDescription')} />
        <Input
          value={s.description}
          onChange={(e) => s.setDescription(e.target.value)}
          placeholder={t('optionalPlain')}
          className="h-11 rounded-full bg-[var(--bg-inset)] text-sm"
        />
      </div>

      {/* 3. Loại theo dõi */}
      <div className="space-y-2">
        <div className="grid grid-cols-[minmax(0,1fr)_136px] items-center gap-3">
          <div className="min-w-0">
            <HelpLabel label={t('trackingTypeLabel')} helpText={t('helpTrackingType')} />
          </div>

          {editingHabit || !onRequestTrackingPicker ? (
            <HelpBubble
              helpText={t('cannotChangeTrackingType')}
              ariaLabel={t('trackingTypeLabel')}
              renderTrigger={({ ref, onClick, ariaDescribedBy }) => (
                <button
                  ref={ref}
                  type="button"
                  aria-disabled="true"
                  aria-describedby={ariaDescribedBy}
                  onClick={onClick}
                  className={cn(
                    TOUCH_PAD,
                    TRACKING_TYPE_PILL_WIDTH_CLASS,
                    'h-10 px-3 inline-flex items-center justify-between gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs sm:text-[13px] font-medium text-[var(--text-muted)] opacity-70 cursor-not-allowed transition-colors',
                  )}
                >
                  <span className="flex items-center gap-1.5 min-w-0 text-left">
                    {s.trackingMeta.icon}
                    <span className="truncate">{s.trackingMeta.label}</span>
                  </span>
                  <ChevronRight
                    className="w-4 h-4 text-[var(--text-muted)] shrink-0"
                    strokeWidth={1.75}
                  />
                </button>
              )}
            />
          ) : (
            <button
              type="button"
              onClick={() =>
                onRequestTrackingPicker({
                  name: s.name,
                  type: s.type,
                  description: s.description,
                  listId: s.listId,
                  reminders: s.reminders,
                })
              }
              className={cn(
                TOUCH_PAD,
                TRACKING_TYPE_PILL_WIDTH_CLASS,
                'h-10 px-3 inline-flex items-center justify-between gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs sm:text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors',
              )}
            >
              <span className="flex items-center gap-1.5 min-w-0 text-left">
                {s.trackingMeta.icon}
                <span className="truncate">{s.trackingMeta.label}</span>
              </span>
              <ChevronRight
                className="w-4 h-4 text-[var(--text-muted)] shrink-0"
                strokeWidth={1.75}
              />
            </button>
          )}
        </div>

        {s.duplicateJournalHabit ? (
          s.duplicateJournalHabit.archived ? (
            <div className="rounded-2xl bg-[var(--bg-surface-2)] pl-3.5 pr-1.5 py-1.5 flex items-center justify-between gap-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--destructive)] min-w-0">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span className="truncate">{t('singleJournalArchivedError')}</span>
              </span>
              {onRestoreHabit ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const ok = await onRestoreHabit(s.duplicateJournalHabit!);
                    if (ok !== false) {
                      onClose();
                    }
                  }}
                  className="shrink-0 h-8 px-3 text-[11px]"
                >
                  {t('archivedRestoreBtn')}
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-1 text-xs font-medium text-[var(--destructive)]">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>{t('singleJournalActiveError')}</span>
            </div>
          )
        ) : null}
      </div>

      {/* 4a. Goal Configuration (for target-based habits: count, timer, journal) */}
      {s.isTargetBased ? (
        <TargetHabitSection
          open={open}
          type={s.type}
          goalType={s.goalType}
          setGoalType={s.setGoalType}
          target={s.target}
          setTarget={s.setTarget}
          targetMinutes={s.targetMinutes}
          setTargetMinutes={s.setTargetMinutes}
          unit={s.unit}
          unitPlural={s.unitPlural}
          unitDisplay={s.unitDisplay}
          unitPresets={s.unitPresets}
          matchedUnitPreset={s.matchedUnitPreset}
          isHoursSelected={s.isHoursSelected}
          parsedTarget={s.parsedTarget}
          parsedMinutes={s.parsedMinutes}
          minMinutesForHours={s.minMinutesForHours}
          goalPeriod={s.goalPeriod}
          setGoalPeriod={s.setGoalPeriod}
          periodLabel={s.periodLabel}
          dayScheduleMode={s.dayScheduleMode}
          setDayScheduleMode={s.setDayScheduleMode}
          weeklyDays={s.weeklyDays}
          setWeeklyDays={s.setWeeklyDays}
          weekdays={s.weekdays}
          toggleDay={s.toggleDay}
          daysPerWeek={s.daysPerWeek}
          setDaysPerWeek={s.setDaysPerWeek}
          stepAmount={s.stepAmount}
          listId={s.listId}
          selectedListLabel={s.selectedListLabel}
          customLists={customLists}
          setListId={s.setListId}
          healthAutoSource={s.healthAutoSource}
          setHealthAutoSource={s.setHealthAutoSource}
          timerSettingsSummary={s.timerSettingsSummary}
          remindersOpen={s.remindersOpen}
          onToggleRemindersOpen={() => s.setRemindersOpen((v) => !v)}
          remindersCount={s.reminders.length}
          sortedReminders={s.sortedReminders}
          onToggleReminderEnabled={s.toggleReminderEnabled}
          onDeleteReminder={s.deleteReminder}
          handleSelectUnit={s.handleSelectUnit}
          onOpenCustomUnit={s.openCustomUnitModal}
          onOpenCustomPeriod={s.openCustomPeriodModal}
          onOpenIncrement={s.openIncrementModal}
          onOpenCreateList={s.openCreateListModal}
          onOpenTimerSettings={s.openTimerSettingsModal}
          onOpenSchedule={() => s.setScheduleOpen(true)}
          onOpenAddReminder={s.openAddReminderModal}
        />
      ) : null}

      {/* 4b. Quit Configuration */}
      {s.type === 'quit' ? (
        <QuitHabitSection
          quitStartDateKey={s.quitStartDateKey}
          realTodayKey={s.realTodayKey}
          quitStartHour={s.quitStartHour}
          quitStartMinute={s.quitStartMinute}
          isQuitStartFuture={s.isQuitStartFuture}
          onChangeQuitStartDateKey={(nextKey) => {
            s.setNowCheckMs(Date.now());
            s.setQuitStartDateKey(nextKey);
          }}
          onChangeQuitStartHour={(nextH) => {
            s.setNowCheckMs(Date.now());
            s.setQuitStartHour(nextH);
          }}
          onChangeQuitStartMinute={(nextM) => {
            s.setNowCheckMs(Date.now());
            s.setQuitStartMinute(nextM);
          }}
          quitMilestonesEnabled={s.quitMilestonesEnabled}
          setQuitMilestonesEnabled={s.setQuitMilestonesEnabled}
          quitMilestones={s.quitMilestones}
          toggleMilestone={s.toggleMilestone}
          listId={s.listId}
          selectedListLabel={s.selectedListLabel}
          customLists={customLists}
          setListId={s.setListId}
          onOpenCreateList={s.openCreateListModal}
          remindersOpen={s.remindersOpen}
          onToggleRemindersOpen={() => s.setRemindersOpen((v) => !v)}
          remindersCount={s.reminders.length}
          sortedReminders={s.sortedReminders}
          onToggleReminderEnabled={s.toggleReminderEnabled}
          onDeleteReminder={s.deleteReminder}
          onOpenSchedule={() => s.setScheduleOpen(true)}
          onOpenAddReminder={s.openAddReminderModal}
        />
      ) : null}

      {/* 4c. Weight & Mood */}
      {s.type === 'weight' || s.type === 'mood' ? (
        <MeasureHabitSection
          type={s.type}
          weightGoalEnabled={s.weightGoalEnabled}
          setWeightGoalEnabled={s.setWeightGoalEnabled}
          weightGoalInput={s.weightGoalInput}
          setWeightGoalInput={s.setWeightGoalInput}
          weightGoalErrorText={s.weightGoalErrorText}
          goalPeriod={s.goalPeriod}
          setGoalPeriod={s.setGoalPeriod}
          customPeriodDays={s.customPeriodDays}
          setCustomPeriodDays={s.setCustomPeriodDays}
          inlinePeriodDaysInput={s.inlinePeriodDaysInput}
          setInlinePeriodDaysInput={s.setInlinePeriodDaysInput}
          listId={s.listId}
          selectedListLabel={s.selectedListLabel}
          customLists={customLists}
          setListId={s.setListId}
          onOpenCreateList={s.openCreateListModal}
          remindersOpen={s.remindersOpen}
          onToggleRemindersOpen={() => s.setRemindersOpen((v) => !v)}
          remindersCount={s.reminders.length}
          sortedReminders={s.sortedReminders}
          onToggleReminderEnabled={s.toggleReminderEnabled}
          onDeleteReminder={s.deleteReminder}
          onOpenSchedule={() => s.setScheduleOpen(true)}
          onOpenAddReminder={s.openAddReminderModal}
        />
      ) : null}

      <HabitFormSubSheets
        editingHabit={editingHabit}
        onClose={onClose}
        onCreateCustomList={onCreateCustomList}
        onArchiveHabit={onArchiveHabit}
        onDelete={onDelete}
        unit={s.unit}
        unitPlural={s.unitPlural}
        weekdays={s.weekdays}
        sortedReminders={s.sortedReminders}
        setReminders={s.setReminders}
        onToggleReminderEnabled={s.toggleReminderEnabled}
        handleSelectUnit={s.handleSelectUnit}
        toggleReminderDay={s.toggleReminderDay}
        setCustomPeriodDays={s.setCustomPeriodDays}
        setGoalPeriod={s.setGoalPeriod}
        setListId={s.setListId}
        setStepAmount={s.setStepAmount}
        setTimerDefaultMode={s.setTimerDefaultMode}
        setTimerDefaultCountdownSeconds={s.setTimerDefaultCountdownSeconds}
        setTimerSettingsCustomized={s.setTimerSettingsCustomized}
        customUnitOpen={s.customUnitOpen}
        setCustomUnitOpen={s.setCustomUnitOpen}
        draftSingular={s.draftSingular}
        setDraftSingular={s.setDraftSingular}
        draftPlural={s.draftPlural}
        setDraftPlural={s.setDraftPlural}
        customPeriodOpen={s.customPeriodOpen}
        setCustomPeriodOpen={s.setCustomPeriodOpen}
        draftPeriodDays={s.draftPeriodDays}
        setDraftPeriodDays={s.setDraftPeriodDays}
        scheduleOpen={s.scheduleOpen}
        setScheduleOpen={s.setScheduleOpen}
        addReminderOpen={s.addReminderOpen}
        setAddReminderOpen={s.setAddReminderOpen}
        draftRemHour={s.draftRemHour}
        setDraftRemHour={s.setDraftRemHour}
        draftRemMinute={s.draftRemMinute}
        setDraftRemMinute={s.setDraftRemMinute}
        draftRemDays={s.draftRemDays}
        draftRemLabel={s.draftRemLabel}
        setDraftRemLabel={s.setDraftRemLabel}
        remEditingCol={s.remEditingCol}
        setRemEditingCol={s.setRemEditingCol}
        createListOpen={s.createListOpen}
        setCreateListOpen={s.setCreateListOpen}
        draftListName={s.draftListName}
        setDraftListName={s.setDraftListName}
        incrementOpen={s.incrementOpen}
        setIncrementOpen={s.setIncrementOpen}
        draftStep={s.draftStep}
        setDraftStep={s.setDraftStep}
        timerSettingsOpen={s.timerSettingsOpen}
        setTimerSettingsOpen={s.setTimerSettingsOpen}
        draftTimerMode={s.draftTimerMode}
        setDraftTimerMode={s.setDraftTimerMode}
        draftCdHour={s.draftCdHour}
        setDraftCdHour={s.setDraftCdHour}
        draftCdMinute={s.draftCdMinute}
        setDraftCdMinute={s.setDraftCdMinute}
        cdEditingCol={s.cdEditingCol}
        setCdEditingCol={s.setCdEditingCol}
        confirmDeleteOpen={s.confirmDeleteOpen}
        setConfirmDeleteOpen={s.setConfirmDeleteOpen}
      />
    </form>
  );
}

/**
 * Standalone AppSheet for editing (or directly opening) a single HabitForm step.
 */
export function HabitFormModal({
  open,
  closeIcon = 'close',
  editingHabit,
  initialValues,
  existingHabits = [],
  customLists,
  onCreateCustomList,
  onClose,
  onSave,
  onOpenExistingHabit,
  onRestoreHabit,
  onArchiveHabit,
  onDelete,
}: HabitFormModalProps) {
  const { t } = useI18n();
  const submitRef = useRef<(() => void) | null>(null);
  const [formState, setFormState] = useState({ dirty: false, canSubmit: false });
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  return (
    <AppSheet
      open={open}
      onClose={onClose}
      closeIcon={closeIcon}
      size="form"
      title={editingHabit ? t('habitEditTitle') : t('habitCreateTitle')}
      maxWidthClass="max-w-2xl"
      dirty={formState.dirty}
      headerActions={
        editingHabit && onDelete ? (
          <IconButton
            variant="surface-elevated"
            size="sm"
            onClick={() => setConfirmDeleteOpen(true)}
            aria-label={t('detailDeleteHabit')}
            title={t('detailDeleteHabit')}
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.75} />
          </IconButton>
        ) : undefined
      }
      primaryAction={{
        label: editingHabit ? t('save') : t('createHabitBtn'),
        disabled: !formState.canSubmit,
        onClick: () => submitRef.current?.(),
      }}
    >
      <HabitFormBody
        open={open}
        editingHabit={editingHabit}
        initialValues={initialValues}
        existingHabits={existingHabits}
        customLists={customLists}
        onCreateCustomList={onCreateCustomList}
        onClose={onClose}
        onSave={onSave}
        onOpenExistingHabit={onOpenExistingHabit}
        onRestoreHabit={onRestoreHabit}
        onArchiveHabit={onArchiveHabit}
        onDelete={onDelete}
        submitRef={submitRef}
        onFormStateChange={setFormState}
        confirmDeleteOpen={confirmDeleteOpen}
        onConfirmDeleteOpenChange={setConfirmDeleteOpen}
      />
    </AppSheet>
  );
}
