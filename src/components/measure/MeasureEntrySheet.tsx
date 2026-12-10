import { useEffect, useMemo, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { DateTimeWheelPicker } from '@/components/DateTimeWheelPicker';
import { AppSheet, WheelPickerFrame } from '@/components/app';
import { ConfirmActionDialog } from '@/components/measure/ConfirmActionDialog';
import { WeightNumberInput } from '@/components/measure/WeightNumberInput';
import { Textarea } from '@/components/ui';
import { formatDateKey } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import {
  MEASURE_NOTE_MAX_LENGTH,
  composeLocalTimestamp,
  extractLocalDateAndTime,
  formatWeightKgValue,
  getEntryTimestampIso,
  isTimestampInFuture,
  parseWeightInput,
} from '@/lib/measureRecords';
import type { Habit, HabitEntry } from '@/types/habit';

export interface MeasureEntrySavePayload {
  value: number;
  timestamp: string;
  note: string;
  existingEntry?: HabitEntry;
}

interface MeasureEntrySheetProps {
  open: boolean;
  habit: Habit | null;
  /** Layer 1 (from HabitCard) shows ✕; Layer 2 (from Detail Sheet) shows ←. */
  layer: 1 | 2;
  todayKey: string;
  /** Latest weight value used as default when creating a new record; empty when undefined. */
  latestValue?: number;
  editingEntry: HabitEntry | null;
  onClose: () => void;
  onSave: (payload: MeasureEntrySavePayload) => Promise<void> | void;
  onDelete?: (entry: HabitEntry) => Promise<void> | void;
}

/**
 * Shared measurement entry sheet (currently instantiated for Weight, structured for Mood reuse).
 * - Create mode defaults to latest weight (or empty if none) and current local date/time.
 * - Edit mode pre-fills existing record and exposes "Xóa bản ghi" with confirmation overlay.
 * - Closes immediately on save with zero post-save snackbar or undo bar.
 */
export function MeasureEntrySheet({
  open,
  habit,
  layer,
  todayKey,
  latestValue,
  editingEntry,
  onClose,
  onSave,
  onDelete,
}: MeasureEntrySheetProps) {
  const { t } = useI18n();

  const [valueInput, setValueInput] = useState('');
  const [dateKey, setDateKey] = useState(() => formatDateKey(new Date()));
  const [hour, setHour] = useState(() => new Date().getHours());
  const [minute, setMinute] = useState(() => new Date().getMinutes());
  const [note, setNote] = useState('');
  const [nowCheckMs, setNowCheckMs] = useState(() => Date.now());
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [baseline, setBaseline] = useState({
    valueInput: '',
    dateKey: '',
    hour: 0,
    minute: 0,
    note: '',
  });

  useEffect(() => {
    if (!open || !habit) return;
    const now = new Date();
    setNowCheckMs(now.getTime());
    setConfirmDeleteOpen(false);
    setSaving(false);

    if (editingEntry) {
      const tsIso = getEntryTimestampIso(editingEntry);
      const { dateKey: dk, hour: h, minute: m } = extractLocalDateAndTime(
        tsIso,
        editingEntry.dateKey,
      );
      const initVal = formatWeightKgValue(editingEntry.value);
      const initNote = editingEntry.note ?? '';
      setValueInput(initVal);
      setDateKey(dk);
      setHour(h);
      setMinute(m);
      setNote(initNote);
      setBaseline({ valueInput: initVal, dateKey: dk, hour: h, minute: m, note: initNote });
    } else {
      const dk = formatDateKey(now);
      const h = now.getHours();
      const m = now.getMinutes();
      const initVal =
        latestValue !== undefined && Number.isFinite(latestValue)
          ? formatWeightKgValue(latestValue)
          : '';
      setValueInput(initVal);
      setDateKey(dk);
      setHour(h);
      setMinute(m);
      setNote('');
      setBaseline({ valueInput: initVal, dateKey: dk, hour: h, minute: m, note: '' });
    }
  }, [open, habit?.id, editingEntry?.id, latestValue]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowCheckMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [open]);

  const parsedWeight = useMemo(() => parseWeightInput(valueInput), [valueInput]);

  const weightErrorText = useMemo(() => {
    if (parsedWeight.ok) return null;
    if (parsedWeight.reason === 'empty') return null;
    return t('weightRangeError');
  }, [parsedWeight, t]);

  const chosenTimestamp = useMemo(
    () => composeLocalTimestamp(dateKey, hour, minute),
    [dateKey, hour, minute],
  );

  const isFutureTime = useMemo(
    () => isTimestampInFuture(chosenTimestamp, nowCheckMs),
    [chosenTimestamp, nowCheckMs],
  );

  const isDirty = Boolean(
    open &&
      habit &&
      (valueInput !== baseline.valueInput ||
        dateKey !== baseline.dateKey ||
        hour !== baseline.hour ||
        minute !== baseline.minute ||
        note !== baseline.note),
  );

  const canSave = Boolean(habit && parsedWeight.ok && !isFutureTime && !saving);

  const handleSave = async () => {
    if (!habit || !parsedWeight.ok || saving) return;
    const liveNowMs = Date.now();
    setNowCheckMs(liveNowMs);
    if (isTimestampInFuture(chosenTimestamp, liveNowMs)) {
      return;
    }
    setSaving(true);
    try {
      await onSave({
        value: parsedWeight.value,
        timestamp: chosenTimestamp,
        note: note.trim().slice(0, MEASURE_NOTE_MAX_LENGTH),
        existingEntry: editingEntry ?? undefined,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!editingEntry || !onDelete || saving) return;
    setSaving(true);
    try {
      await onDelete(editingEntry);
      setConfirmDeleteOpen(false);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppSheet
      open={Boolean(open && habit)}
      onClose={onClose}
      size="compact"
      closeIcon={layer === 2 ? 'back' : 'close'}
      title={t('weightEntryTitle')}
      subtitle={habit?.name}
      maxWidthClass="max-w-md"
      dirty={isDirty}
      primaryAction={
        habit
          ? {
              label: t('save'),
              disabled: !canSave,
              onClick: () => {
                void handleSave();
              },
            }
          : null
      }
    >
      {habit ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)] block">
              {t('weightKgLabel')}
            </label>
            <WeightNumberInput
              value={valueInput}
              onChange={setValueInput}
              unit={habit.unit || 'kg'}
              errorText={weightErrorText}
              inputAriaLabel={t('weightKgLabel')}
              decreaseAriaLabel={t('weightDecreaseAria')}
              increaseAriaLabel={t('weightIncreaseAria')}
              autoFocus={!editingEntry}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)] block">
              {t('weightEntryTimeLabel')}
            </label>
            <WheelPickerFrame className="bg-[var(--bg-surface-2)] p-2.5 space-y-2.5">
              <DateTimeWheelPicker
                dateKey={dateKey}
                todayKey={todayKey}
                includeTime={true}
                hour={hour}
                minute={minute}
                visibleRows={5}
                showWeekday={true}
                onChangeDateKey={(dk) => {
                  setNowCheckMs(Date.now());
                  setDateKey(dk);
                }}
                onChangeHour={(h) => {
                  setNowCheckMs(Date.now());
                  setHour(h);
                }}
                onChangeMinute={(m) => {
                  setNowCheckMs(Date.now());
                  setMinute(m);
                }}
              />

              {isFutureTime ? (
                <div className="rounded-2xl border border-[var(--destructive)]/45 bg-[var(--destructive)]/12 px-3.5 py-2.5 text-xs font-medium text-[var(--destructive)] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span>{t('weightFutureTimeError')}</span>
                </div>
              ) : null}
            </WheelPickerFrame>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t('optionalNoteLabel')}
              </label>
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {note.length}/{MEASURE_NOTE_MAX_LENGTH}
              </span>
            </div>
            <Textarea
              rows={2}
              maxLength={MEASURE_NOTE_MAX_LENGTH}
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, MEASURE_NOTE_MAX_LENGTH))}
              placeholder={t('weightNotePlaceholder')}
              className="rounded-2xl bg-[var(--bg-inset)] text-sm resize-none"
            />
          </div>

          {editingEntry && onDelete ? (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="min-h-[44px] px-4 rounded-full text-sm font-medium text-[var(--destructive)] hover:bg-[var(--destructive)]/10 active:scale-[0.98] transition-all cursor-pointer"
              >
                {t('weightDeleteEntryBtn')}
              </button>
            </div>
          ) : null}

          <ConfirmActionDialog
            open={confirmDeleteOpen}
            title={t('weightDeleteEntryTitle')}
            description={t('weightDeleteEntryDesc')}
            confirmLabel={t('delete')}
            cancelLabel={t('cancel')}
            onCancel={() => setConfirmDeleteOpen(false)}
            onConfirm={() => {
              void handleConfirmDelete();
            }}
          />
        </form>
      ) : null}
    </AppSheet>
  );
}
