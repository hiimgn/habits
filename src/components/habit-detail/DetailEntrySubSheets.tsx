import type { Dispatch, SetStateAction } from 'react';
import { Ban, Flame, SquarePen, Trash2 } from 'lucide-react';
import {
  AppSheet,
  ChipBadge,
  EmptyState,
  IconButton,
  RadioCard,
  SegmentedControl,
} from '@/components/app';
import { Button, Input } from '@/components/ui';
import {
  formatDateDMY,
  formatFullDate,
  formatHoursVerbose,
  hasFractionalMinutes,
  splitHoursAndMinutes,
  type SkipMode,
  type getHabitStreakRuns,
} from '@/lib/date';
import { displayHabitName, useI18n } from '@/lib/i18n';
import type { Habit, HabitEntry } from '@/types/habit';
import { formatEntryDateTime, formatModalDate } from './habitDetailShared';

export interface DetailEntrySubSheetsProps {
  habit: Habit;
  selectedDateKey: string;
  isReadOnly: boolean;
  isHoursHabit: boolean;
  unit: string;
  step: number;
  currentValue: number;
  streakRuns: ReturnType<typeof getHabitStreakRuns>;
  onCloseDetail: () => void;
  onArchiveHabit?: (habit: Habit) => void;
  onDeleteHabit: (habit: Habit) => void;
  onSkipDay?: (habit: Habit, dateKey: string, mode: SkipMode, note: string) => void;
  onDeleteEntry?: (entryId: string) => void;
  skipModalOpen: boolean;
  setSkipModalOpen: (next: boolean) => void;
  skipMode: SkipMode;
  setSkipMode: (next: SkipMode) => void;
  skipNoteOpen: boolean;
  setSkipNoteOpen: Dispatch<SetStateAction<boolean>>;
  skipNote: string;
  setSkipNote: (next: string) => void;
  allStreaksOpen: boolean;
  setAllStreaksOpen: (next: boolean) => void;
  inputModalOpen: boolean;
  setInputModalOpen: (next: boolean) => void;
  inputMode: 'set' | 'add';
  setInputMode: (next: 'set' | 'add') => void;
  inputAmount: string;
  setInputAmount: (next: string) => void;
  inputMins: string;
  setInputMins: (next: string) => void;
  inputNote: string;
  setInputNote: (next: string) => void;
  inputModalDirty: boolean;
  onSubmitInputModal: () => void;
  editingEntry: HabitEntry | null;
  setEditingEntry: (next: HabitEntry | null) => void;
  editEntryVal: string;
  setEditEntryVal: (next: string) => void;
  editEntryMins: string;
  setEditEntryMins: (next: string) => void;
  editEntryNote: string;
  setEditEntryNote: (next: string) => void;
  editEntryDirty: boolean;
  onSubmitEditEntry: () => void;
  confirmDeleteOpen: boolean;
  setConfirmDeleteOpen: (next: boolean) => void;
}

export function DetailEntrySubSheets({
  habit,
  selectedDateKey,
  isReadOnly,
  isHoursHabit,
  unit,
  step,
  currentValue,
  streakRuns,
  onCloseDetail,
  onArchiveHabit,
  onDeleteHabit,
  onSkipDay,
  onDeleteEntry,
  skipModalOpen,
  setSkipModalOpen,
  skipMode,
  setSkipMode,
  skipNoteOpen,
  setSkipNoteOpen,
  skipNote,
  setSkipNote,
  allStreaksOpen,
  setAllStreaksOpen,
  inputModalOpen,
  setInputModalOpen,
  inputMode,
  setInputMode,
  inputAmount,
  setInputAmount,
  inputMins,
  setInputMins,
  inputNote,
  setInputNote,
  inputModalDirty,
  onSubmitInputModal,
  editingEntry,
  setEditingEntry,
  editEntryVal,
  setEditEntryVal,
  editEntryMins,
  setEditEntryMins,
  editEntryNote,
  setEditEntryNote,
  editEntryDirty,
  onSubmitEditEntry,
  confirmDeleteOpen,
  setConfirmDeleteOpen,
}: DetailEntrySubSheetsProps) {
  const { lang, t } = useI18n();

  return (
    <>
      {/* Modal: >> Bỏ qua mục thói quen (Skip Habit Entry) */}
      <AppSheet
        open={skipModalOpen}
        onClose={() => setSkipModalOpen(false)}
        size="compact"
        title={t('skipModalTitle')}
        subtitle={formatModalDate(selectedDateKey, lang)}
        maxWidthClass="max-w-md"
        dirty={skipNote.trim().length > 0}
        primaryAction={{
          label: t('skipConfirmBtn'),
          onClick: () => {
            onSkipDay?.(habit, selectedDateKey, skipMode, skipNote);
            setSkipModalOpen(false);
          },
        }}
      >
        <div className="space-y-3">
          <div className="space-y-2.5" role="radiogroup">
            <RadioCard
              selected={skipMode === 'fail'}
              onSelect={() => setSkipMode('fail')}
              title={t('skipFailTitle')}
              helpText={t('skipFailDesc')}
            />
            <RadioCard
              selected={skipMode === 'preserve'}
              onSelect={() => setSkipMode('preserve')}
              title={t('skipPreserveTitle')}
              helpText={t('skipPreserveDesc')}
            />
          </div>

          <div className="h-px bg-[var(--border-subtle)]" />

          {/* Attach journal note row */}
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSkipNoteOpen((v) => !v)}
              className="flex-1 min-h-[44px] h-11 text-xs font-medium"
            >
              {t('skipAttachJournalNote')}
            </Button>
            <Button
              type="button"
              variant={skipNoteOpen ? 'primary' : 'secondary'}
              size="icon"
              onClick={() => setSkipNoteOpen((v) => !v)}
              aria-label={t('skipAttachJournalNote')}
              className="w-11 h-11 shrink-0"
            >
              <SquarePen className="w-4 h-4" strokeWidth={1.75} />
            </Button>
          </div>

          {skipNoteOpen ? (
            <Input
              autoFocus
              value={skipNote}
              onChange={(e) => setSkipNote(e.target.value)}
              placeholder={t('addQuickNotePlaceholder')}
            />
          ) : null}
        </div>
      </AppSheet>

      {/* Modal: View All Streaks */}
      <AppSheet
        open={allStreaksOpen}
        onClose={() => setAllStreaksOpen(false)}
        size="compact"
        title={t('statsAllStreaksTitle', { count: streakRuns.length })}
        maxWidthClass="max-w-md"
      >
        {streakRuns.length === 0 ? (
          <EmptyState compact description={t('statsNoStreakYet')} />
        ) : (
          <div className="space-y-2">
            {[...streakRuns].reverse().map((run, idx) => (
              <div
                key={`${run.startKey}-${idx}`}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold tabular-nums flex items-center gap-2">
                    {habit.type === 'quit' ? (
                      <Ban className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                    ) : (
                      <Flame className="w-4 h-4 fill-current shrink-0" strokeWidth={1.75} />
                    )}
                    <span>
                      {run.length} {t('daysUnit')}
                    </span>
                    {run.isCurrent ? (
                      <ChipBadge variant="selected" size="xs">
                        {t('statsActiveStreakBadge')}
                      </ChipBadge>
                    ) : null}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] tabular-nums mt-0.5">
                    {formatDateDMY(run.startKey)} → {formatDateDMY(run.endKey)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </AppSheet>

      {/* Modal: # Nhập (Set Day Total or Add Amount) */}
      <AppSheet
        open={inputModalOpen}
        onClose={() => setInputModalOpen(false)}
        size="compact"
        title={t('detailSetTotalTitle', { date: formatFullDate(selectedDateKey, lang) })}
        subtitle={
          isHoursHabit &&
          (hasFractionalMinutes(habit.target) ||
            hasFractionalMinutes(currentValue) ||
            (habit.target > 0 && habit.target < 1))
            ? `${formatFullDate(selectedDateKey, lang)} · ${formatHoursVerbose(currentValue, lang)} / ${formatHoursVerbose(habit.target, lang)}`
            : t('quickModalSub', {
                date: formatFullDate(selectedDateKey, lang),
                current: currentValue,
                target: habit.target,
                unit,
              })
        }
        maxWidthClass="max-w-md"
        dirty={inputModalDirty}
        primaryAction={{
          label: t('detailApplyBtn'),
          onClick: onSubmitInputModal,
        }}
      >
        <SegmentedControl
          value={inputMode}
          onValueChange={(next) => {
            setInputMode(next);
            if (next === 'set') {
              if (isHoursHabit) {
                const split = splitHoursAndMinutes(currentValue);
                setInputAmount(String(split.hours));
                setInputMins(String(split.minutes));
              } else {
                setInputAmount(String(currentValue));
              }
            } else if (isHoursHabit) {
              const split = splitHoursAndMinutes(step);
              setInputAmount(String(split.hours));
              setInputMins(String(split.minutes));
            } else {
              setInputAmount(String(step));
            }
          }}
          options={[
            { value: 'set', label: t('detailSetTotalMode') },
            { value: 'add', label: t('detailAddAmountMode') },
          ]}
        />

        <form
          id="habit-input-form"
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmitInputModal();
          }}
        >
          {isHoursHabit ? (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('unitOptionHours')}
                </label>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={9999}
                  autoFocus
                  value={inputAmount}
                  onChange={(e) => setInputAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('unitOptionMinutes')}
                </label>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={59}
                  value={inputMins}
                  onChange={(e) => setInputMins(e.target.value)}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t('detailValueLabel', { unit })}
              </label>
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={10000}
                autoFocus
                value={inputAmount}
                onChange={(e) => setInputAmount(e.target.value)}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              {t('noteLabel')}
            </label>
            <Input
              value={inputNote}
              onChange={(e) => setInputNote(e.target.value)}
              placeholder={t('quickNotePlaceholder')}
            />
          </div>
        </form>
      </AppSheet>

      {/* Modal: Edit / Delete a Single Entry Card */}
      <AppSheet
        open={Boolean(editingEntry)}
        onClose={() => setEditingEntry(null)}
        size="compact"
        title={t('detailEditEntryTitle')}
        subtitle={editingEntry ? formatEntryDateTime(editingEntry) : ''}
        maxWidthClass="max-w-md"
        dirty={editEntryDirty}
        headerActions={
          editingEntry ? (
            <IconButton
              variant="ghost"
              size="sm"
              onClick={() => {
                onDeleteEntry?.(editingEntry.id);
                setEditingEntry(null);
              }}
              title={t('delete')}
              aria-label={t('delete')}
              className="text-[var(--destructive)] hover:bg-[var(--destructive)]/10"
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.75} />
            </IconButton>
          ) : undefined
        }
        primaryAction={
          editingEntry
            ? {
                label: t('save'),
                onClick: onSubmitEditEntry,
              }
            : undefined
        }
      >
        {editingEntry ? (
          <form
            id="edit-entry-form"
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              onSubmitEditEntry();
            }}
          >
            {editingEntry.kind === 'progress' && isHoursHabit ? (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    {t('unitOptionHours')}
                  </label>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={9999}
                    value={editEntryVal}
                    onChange={(e) => setEditEntryVal(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    {t('unitOptionMinutes')}
                  </label>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={59}
                    value={editEntryMins}
                    onChange={(e) => setEditEntryMins(e.target.value)}
                  />
                </div>
              </div>
            ) : editingEntry.kind === 'progress' || editingEntry.kind === 'measure' ? (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('detailEntryValueLabel', {
                    unit: habit.type === 'weight' ? 'kg' : unit,
                  })}
                </label>
                <Input
                  type="number"
                  inputMode={habit.type === 'weight' ? 'decimal' : 'numeric'}
                  step={habit.type === 'weight' ? '0.1' : '1'}
                  min={0}
                  max={habit.type === 'mood' ? 5 : 10000}
                  value={editEntryVal}
                  onChange={(e) => setEditEntryVal(e.target.value)}
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t('noteLabel')}
              </label>
              <Input
                value={editEntryNote}
                onChange={(e) => setEditEntryNote(e.target.value)}
                placeholder={t('quickNotePlaceholder')}
              />
            </div>
          </form>
        ) : null}
      </AppSheet>

      {/* Layer-2 Sub-Sheet: Delete Habit Confirmation */}
      <AppSheet
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        size="compact"
        title={t('detailDeleteHabit')}
        maxWidthClass="max-w-sm"
        primaryAction={
          isReadOnly || !onArchiveHabit
            ? {
                label: t('delete'),
                variant: 'danger',
                onClick: () => {
                  setConfirmDeleteOpen(false);
                  onDeleteHabit(habit);
                  onCloseDetail();
                },
              }
            : undefined
        }
        footer={
          !isReadOnly && onArchiveHabit ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  onArchiveHabit(habit);
                  onCloseDetail();
                }}
                className="min-h-[44px] h-11 px-4 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] active:scale-[0.98] transition-all cursor-pointer"
              >
                {t('archiveAction')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  onDeleteHabit(habit);
                  onCloseDetail();
                }}
                className="min-h-[44px] h-11 px-4 rounded-full border border-[var(--destructive)]/45 bg-[var(--destructive)]/12 text-sm font-semibold text-[var(--destructive)] hover:bg-[var(--destructive)]/18 active:scale-[0.98] transition-all cursor-pointer"
              >
                {t('delete')}
              </button>
            </div>
          ) : undefined
        }
      >
        <div className="space-y-2">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            {t('detailDeleteConfirm', { name: displayHabitName(habit.name, lang) })}
          </p>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {t('detailDeleteWarning')}
          </p>
        </div>
      </AppSheet>
    </>
  );
}
