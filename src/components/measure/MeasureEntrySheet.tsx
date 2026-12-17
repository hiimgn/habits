import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, X } from 'lucide-react';
import { DateTimeWheelPicker } from '@/components/DateTimeWheelPicker';
import { AppSheet, WheelPickerFrame } from '@/components/app';
import { ConfirmActionDialog } from '@/components/measure/ConfirmActionDialog';
import { WeightNumberInput } from '@/components/measure/WeightNumberInput';
import { Input, Textarea } from '@/components/ui';
import { formatDateKey } from '@/lib/date';
import { displayHabitName, useI18n } from '@/lib/i18n';
import {
  MEASURE_NOTE_MAX_LENGTH,
  composeLocalTimestamp,
  extractLocalDateAndTime,
  formatWeightKgValue,
  getEntryTimestampIso,
  isTimestampInFuture,
  parseWeightInput,
} from '@/lib/measureRecords';
import {
  MOOD_BANDS,
  MOOD_FACTOR_MAX_LENGTH,
  MOOD_SCORE_DEFAULT,
  MOOD_SCORE_MAX,
  MOOD_SCORE_MIN,
  addCustomMoodFactor,
  clampMoodScore,
  formatMoodScoreDisplay,
  getAllMoodFactors,
  getMoodBand,
  type AddMoodFactorResult,
} from '@/lib/mood';
import { cn } from '@/lib/utils';
import type { Habit, HabitEntry, MoodFactor } from '@/types/habit';

export interface MeasureEntrySavePayload {
  value: number;
  timestamp: string;
  note: string;
  factorIds?: string[];
  existingEntry?: HabitEntry;
}

interface MeasureEntrySheetProps {
  open: boolean;
  habit: Habit | null;
  /** Layer 1 (from HabitCard) shows ✕; Layer 2 (from Detail Sheet) shows ←. */
  layer: 1 | 2;
  todayKey: string;
  /** Latest measurement value used as default when creating a weight record; empty when undefined. */
  latestValue?: number;
  editingEntry: HabitEntry | null;
  onClose: () => void;
  onSave: (payload: MeasureEntrySavePayload) => Promise<void> | void;
  onDelete?: (entry: HabitEntry) => Promise<void> | void;
  onAddMoodFactor?: (
    habit: Habit,
    label: string,
  ) => Promise<AddMoodFactorResult> | AddMoodFactorResult;
}

function sameStringArray(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Shared measurement entry sheet supporting both Weight (`weight`) and Mood (`mood`).
 * - Weight mode preserves decimal kg input (+/- 0.1) with 20–300 kg bounds.
 * - Mood mode presents a 0–100 integer monochrome slider, 5 clickable bands, and multi-select factors.
 * - Closes immediately on save with zero post-save toast or undo bar.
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
  onAddMoodFactor,
}: MeasureEntrySheetProps) {
  const { lang, t } = useI18n();
  const isMood = habit?.type === 'mood';

  // Weight state
  const [valueInput, setValueInput] = useState('');

  // Mood state
  const [moodScore, setMoodScore] = useState<number>(MOOD_SCORE_DEFAULT);
  const [selectedFactorIds, setSelectedFactorIds] = useState<string[]>([]);
  const [localExtraFactors, setLocalExtraFactors] = useState<MoodFactor[]>([]);
  const [addingFactor, setAddingFactor] = useState(false);
  const [newFactorInput, setNewFactorInput] = useState('');
  const [newFactorError, setNewFactorError] = useState<string | null>(null);

  // Shared timestamp / note / confirmation state
  const [dateKey, setDateKey] = useState(() => formatDateKey(new Date()));
  const [hour, setHour] = useState(() => new Date().getHours());
  const [minute, setMinute] = useState(() => new Date().getMinutes());
  const [note, setNote] = useState('');
  const [nowCheckMs, setNowCheckMs] = useState(() => Date.now());
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [baseline, setBaseline] = useState({
    valueInput: '',
    moodScore: MOOD_SCORE_DEFAULT,
    factorIds: [] as string[],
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
    setAddingFactor(false);
    setNewFactorInput('');
    setNewFactorError(null);
    setLocalExtraFactors([]);

    if (editingEntry) {
      const tsIso = getEntryTimestampIso(editingEntry);
      const { dateKey: dk, hour: h, minute: m } = extractLocalDateAndTime(
        tsIso,
        editingEntry.dateKey,
      );
      const initNote = editingEntry.note ?? '';
      const initFactors = Array.isArray(editingEntry.factorIds) ? [...editingEntry.factorIds] : [];
      const initMood = clampMoodScore(editingEntry.value);
      const initVal = formatWeightKgValue(editingEntry.value);

      setValueInput(initVal);
      setMoodScore(initMood);
      setSelectedFactorIds(initFactors);
      setDateKey(dk);
      setHour(h);
      setMinute(m);
      setNote(initNote);
      setBaseline({
        valueInput: initVal,
        moodScore: initMood,
        factorIds: initFactors,
        dateKey: dk,
        hour: h,
        minute: m,
        note: initNote,
      });
    } else {
      const dk = formatDateKey(now);
      const h = now.getHours();
      const m = now.getMinutes();
      const initVal =
        !isMood && latestValue !== undefined && Number.isFinite(latestValue)
          ? formatWeightKgValue(latestValue)
          : '';
      setValueInput(initVal);
      setMoodScore(MOOD_SCORE_DEFAULT);
      setSelectedFactorIds([]);
      setDateKey(dk);
      setHour(h);
      setMinute(m);
      setNote('');
      setBaseline({
        valueInput: initVal,
        moodScore: MOOD_SCORE_DEFAULT,
        factorIds: [],
        dateKey: dk,
        hour: h,
        minute: m,
        note: '',
      });
    }
  }, [open, habit?.id, isMood, editingEntry?.id, latestValue]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowCheckMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [open]);

  const parsedWeight = useMemo(() => parseWeightInput(valueInput), [valueInput]);

  const weightErrorText = useMemo(() => {
    if (isMood || parsedWeight.ok) return null;
    if (parsedWeight.reason === 'empty') return null;
    return t('weightRangeError');
  }, [isMood, parsedWeight, t]);

  const chosenTimestamp = useMemo(
    () => composeLocalTimestamp(dateKey, hour, minute),
    [dateKey, hour, minute],
  );

  const isFutureTime = useMemo(
    () => isTimestampInFuture(chosenTimestamp, nowCheckMs),
    [chosenTimestamp, nowCheckMs],
  );

  const combinedHabitForFactors = useMemo(() => {
    if (!habit) return null;
    const base = Array.isArray(habit.moodFactors) ? habit.moodFactors : [];
    const seen = new Set(base.map((f) => f.id));
    const merged = [...base];
    for (const extra of localExtraFactors) {
      if (!seen.has(extra.id)) {
        seen.add(extra.id);
        merged.push(extra);
      }
    }
    return { moodFactors: merged };
  }, [habit, localExtraFactors]);

  const allFactors = useMemo(
    () => getAllMoodFactors(combinedHabitForFactors, lang),
    [combinedHabitForFactors, lang],
  );

  const activeMoodBand = useMemo(() => getMoodBand(moodScore), [moodScore]);

  const isDirty = Boolean(
    open &&
      habit &&
      ((isMood
        ? moodScore !== baseline.moodScore ||
          !sameStringArray(selectedFactorIds, baseline.factorIds)
        : valueInput !== baseline.valueInput) ||
        dateKey !== baseline.dateKey ||
        hour !== baseline.hour ||
        minute !== baseline.minute ||
        note !== baseline.note),
  );

  const canSave = Boolean(
    habit && (isMood ? Number.isInteger(moodScore) : parsedWeight.ok) && !isFutureTime && !saving,
  );

  const toggleFactor = (factorId: string) => {
    setSelectedFactorIds((prev) =>
      prev.includes(factorId) ? prev.filter((id) => id !== factorId) : [...prev, factorId],
    );
  };

  const handleConfirmNewFactor = async () => {
    if (!habit) return;
    setNewFactorError(null);
    const result = onAddMoodFactor
      ? await onAddMoodFactor(habit, newFactorInput)
      : addCustomMoodFactor(combinedHabitForFactors?.moodFactors, newFactorInput);

    if (!result.ok) {
      if (result.reason === 'empty') {
        setNewFactorError(t('moodFactorEmptyErr'));
      } else if (result.reason === 'duplicate') {
        setNewFactorError(t('moodFactorDuplicateErr'));
      } else if (result.reason === 'limit_reached') {
        setNewFactorError(t('moodFactorLimitErr'));
      } else {
        setNewFactorError(t('moodFactorTooLongErr'));
      }
      return;
    }

    if (!onAddMoodFactor) {
      setLocalExtraFactors((prev) => [...prev, result.factor]);
    }
    setSelectedFactorIds((prev) =>
      prev.includes(result.factor.id) ? prev : [...prev, result.factor.id],
    );
    setNewFactorInput('');
    setNewFactorError(null);
    setAddingFactor(false);
  };

  const handleSave = async () => {
    if (!habit || saving) return;
    if (!isMood && !parsedWeight.ok) return;
    const liveNowMs = Date.now();
    setNowCheckMs(liveNowMs);
    if (isTimestampInFuture(chosenTimestamp, liveNowMs)) {
      return;
    }
    setSaving(true);
    try {
      await onSave({
        value: isMood ? clampMoodScore(moodScore) : parsedWeight.ok ? parsedWeight.value : 0,
        timestamp: chosenTimestamp,
        note: note.trim().slice(0, MEASURE_NOTE_MAX_LENGTH),
        factorIds: isMood ? [...selectedFactorIds] : undefined,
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
      title={isMood ? t('moodEntryTitle') : t('weightEntryTitle')}
      subtitle={habit ? displayHabitName(habit.name, lang) : undefined}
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
          {isMood ? (
            <>
              {/* Score pill + 0-100 monochrome slider + 5 clickable band labels */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-4 space-y-3">
                <div className="flex justify-center">
                  <span className="inline-flex items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-1)] px-4 py-1.5 text-sm font-bold tabular-nums text-[var(--text-primary)]">
                    {formatMoodScoreDisplay(moodScore, lang)}
                  </span>
                </div>

                <div className="min-h-[44px] flex items-center">
                  <input
                    type="range"
                    min={MOOD_SCORE_MIN}
                    max={MOOD_SCORE_MAX}
                    step={1}
                    value={moodScore}
                    aria-label={t('moodEntryTitle')}
                    onChange={(e) => setMoodScore(clampMoodScore(Number(e.target.value)))}
                    style={{
                      background: `linear-gradient(to right, var(--text-primary) 0%, var(--text-primary) ${moodScore}%, var(--bg-inset) ${moodScore}%, var(--bg-inset) 100%)`,
                    }}
                    className={cn(
                      'w-full h-2.5 rounded-full appearance-none cursor-pointer touch-pan-y',
                      'border border-[var(--border-subtle)]',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface-2)]',
                      '[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-6 [&::-webkit-slider-thumb]:h-6 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[var(--pill-bg)] [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[var(--bg-surface-1)] [&::-webkit-slider-thumb]:shadow-sm [&::-webkit-slider-thumb]:cursor-pointer',
                      '[&::-moz-range-thumb]:w-6 [&::-moz-range-thumb]:h-6 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[var(--pill-bg)] [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-[var(--bg-surface-1)] [&::-moz-range-thumb]:shadow-sm [&::-moz-range-thumb]:cursor-pointer',
                    )}
                  />
                </div>

                <div className="grid grid-cols-5 gap-1">
                  {MOOD_BANDS.map((band) => {
                    const isActive = activeMoodBand.id === band.id;
                    return (
                      <button
                        key={band.id}
                        type="button"
                        onClick={() => setMoodScore(band.midpoint)}
                        className={cn(
                          'min-h-[44px] px-1 rounded-xl text-[11px] leading-tight text-center transition-colors cursor-pointer flex items-center justify-center',
                          isActive
                            ? 'font-bold text-[var(--text-primary)] underline underline-offset-4 bg-[var(--bg-surface-1)]/70'
                            : 'font-medium text-[var(--text-muted)] hover:text-[var(--text-secondary)]',
                        )}
                      >
                        {band.label[lang]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Influencing factors multi-select + inline "+ Add" */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-[var(--text-secondary)] block">
                  {t('moodFactorsPrompt')}
                </label>

                <div className="flex flex-wrap gap-2">
                  {allFactors.map((factor) => {
                    const isSelected = selectedFactorIds.includes(factor.id);
                    return (
                      <button
                        key={factor.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => toggleFactor(factor.id)}
                        className={cn(
                          'min-h-[40px] px-3.5 py-2 rounded-full border text-xs transition-all cursor-pointer active:scale-[0.97]',
                          isSelected
                            ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)] font-semibold'
                            : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] font-medium hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        {factor.label}
                      </button>
                    );
                  })}

                  {!addingFactor ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAddingFactor(true);
                        setNewFactorError(null);
                      }}
                      className="min-h-[40px] px-3.5 py-2 rounded-full border border-dashed border-[var(--border-strong)] bg-transparent text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] active:scale-[0.97] transition-all cursor-pointer"
                    >
                      {t('moodAddFactorChip')}
                    </button>
                  ) : null}
                </div>

                {addingFactor ? (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center gap-2">
                      <Input
                        type="text"
                        value={newFactorInput}
                        maxLength={MOOD_FACTOR_MAX_LENGTH}
                        autoFocus
                        placeholder={t('moodAddFactorPlaceholder')}
                        onChange={(e) => {
                          setNewFactorInput(e.target.value.slice(0, MOOD_FACTOR_MAX_LENGTH));
                          if (newFactorError) setNewFactorError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleConfirmNewFactor();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setAddingFactor(false);
                            setNewFactorInput('');
                            setNewFactorError(null);
                          }
                        }}
                        className="h-11 rounded-full bg-[var(--bg-inset)] text-sm flex-1"
                      />
                      <button
                        type="button"
                        aria-label={t('save')}
                        onClick={() => {
                          void handleConfirmNewFactor();
                        }}
                        className="w-11 h-11 rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
                      >
                        <Check className="w-4 h-4" strokeWidth={2} />
                      </button>
                      <button
                        type="button"
                        aria-label={t('cancel')}
                        onClick={() => {
                          setAddingFactor(false);
                          setNewFactorInput('');
                          setNewFactorError(null);
                        }}
                        className="w-11 h-11 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
                      >
                        <X className="w-4 h-4" strokeWidth={2} />
                      </button>
                    </div>
                    {newFactorError ? (
                      <p className="text-xs font-medium text-[var(--destructive)] px-1">
                        {newFactorError}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </>
          ) : (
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
          )}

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
              placeholder={isMood ? t('moodNotePlaceholder') : t('weightNotePlaceholder')}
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
            description={isMood ? t('moodDeleteEntryDesc') : t('weightDeleteEntryDesc')}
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
