import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ChevronDown, Clock } from 'lucide-react';
import { DateTimeWheelPicker } from '@/components/DateTimeWheelPicker';
import { AppSheet, WheelPickerFrame } from '@/components/app';
import { ConfirmActionDialog } from '@/components/measure/ConfirmActionDialog';
import { Textarea } from '@/components/ui';
import { formatDateDMY, formatDateKey, formatDateTimeDMY, getEffectiveDateKey, resolveEntryTimestampIso } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import { countWords, MAX_FREE_NOTE_LENGTH } from '@/lib/journalNotes';
import {
  composeLocalTimestamp,
  extractLocalDateAndTime,
  isTimestampInFuture,
} from '@/lib/measureRecords';
import { cn } from '@/lib/utils';
import type { HabitEntry } from '@/types/habit';

export interface JournalNoteSavePayload {
  entryId?: string;
  note: string;
  occurredAt: string;
  dateKey: string;
  hasTime: boolean;
}

interface JournalNoteSheetProps {
  open: boolean;
  /** Layer 1 (from JournalView / Home HabitCard) uses ✕; Layer 2 (from HabitDetailSheet) uses ←. */
  layer: 1 | 2;
  todayKey: string;
  dayRolloverHour: number;
  editingEntry: HabitEntry | null;
  defaultDateKey?: string;
  onClose: () => void;
  onSave: (payload: JournalNoteSavePayload) => Promise<void> | void;
  onDelete?: (entry: HabitEntry) => Promise<void> | void;
}

/**
 * Shared compose & edit sheet for free-form journal notes.
 * Closes immediately on save/delete with zero toast.
 */
export function JournalNoteSheet({
  open,
  layer,
  todayKey,
  dayRolloverHour,
  editingEntry,
  defaultDateKey,
  onClose,
  onSave,
  onDelete,
}: JournalNoteSheetProps) {
  const { lang, t } = useI18n();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [note, setNote] = useState('');
  const [dateKey, setDateKey] = useState(todayKey);
  const [hour, setHour] = useState(() => new Date().getHours());
  const [minute, setMinute] = useState(() => new Date().getMinutes());
  const [useNowTime, setUseNowTime] = useState(true);
  const [timeEdited, setTimeEdited] = useState(false);
  const [timePickerOpen, setTimePickerOpen] = useState(false);
  const [nowCheckMs, setNowCheckMs] = useState(() => Date.now());
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [baseline, setBaseline] = useState({
    noteTrimmed: '',
    dateKey: todayKey,
    hour: 0,
    minute: 0,
  });

  useEffect(() => {
    if (!open) return;
    const now = new Date();
    setNowCheckMs(now.getTime());
    setConfirmDeleteOpen(false);
    setSaving(false);
    setTimePickerOpen(false);
    setTimeEdited(false);

    if (editingEntry) {
      const tsIso = resolveEntryTimestampIso(editingEntry);
      const { dateKey: dk, hour: h, minute: m } = extractLocalDateAndTime(
        tsIso,
        editingEntry.dateKey,
      );
      const initialNote = editingEntry.note ?? '';
      setNote(initialNote);
      setDateKey(dk);
      setHour(h);
      setMinute(m);
      setUseNowTime(false);
      setBaseline({
        noteTrimmed: initialNote.trim(),
        dateKey: dk,
        hour: h,
        minute: m,
      });
    } else {
      const targetKey =
        defaultDateKey && defaultDateKey <= todayKey ? defaultDateKey : todayKey;
      const isTargetToday = targetKey === todayKey;
      const h = now.getHours();
      const m = now.getMinutes();
      setNote('');
      setDateKey(isTargetToday ? formatDateKey(now) : targetKey);
      setHour(h);
      setMinute(m);
      setUseNowTime(isTargetToday);
      setBaseline({
        noteTrimmed: '',
        dateKey: isTargetToday ? formatDateKey(now) : targetKey,
        hour: h,
        minute: m,
      });
    }
  }, [open, editingEntry?.id, defaultDateKey, todayKey]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowCheckMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(320, Math.max(120, el.scrollHeight))}px`;
  }, [open, note]);

  const trimmedNote = note.trim();
  const wordCount = useMemo(() => countWords(note), [note]);
  const isOverLimit = trimmedNote.length > MAX_FREE_NOTE_LENGTH;

  const chosenTimestamp = useMemo(
    () => composeLocalTimestamp(dateKey, hour, minute),
    [dateKey, hour, minute],
  );

  const isFutureTime = useMemo(
    () => !useNowTime && isTimestampInFuture(chosenTimestamp, nowCheckMs),
    [useNowTime, chosenTimestamp, nowCheckMs],
  );

  const timeRowDisplay = useMemo(() => {
    if (useNowTime) {
      return t('journalNoteTimeNow');
    }
    if (editingEntry && !timeEdited && editingEntry.hasTime === false) {
      return formatDateDMY(editingEntry.dateKey);
    }
    return formatDateTimeDMY(chosenTimestamp);
  }, [useNowTime, editingEntry, timeEdited, chosenTimestamp, t]);

  const timestampChanged =
    editingEntry !== null &&
    timeEdited &&
    (dateKey !== baseline.dateKey || hour !== baseline.hour || minute !== baseline.minute);

  const isDirty = Boolean(
    open &&
      (editingEntry
        ? trimmedNote !== baseline.noteTrimmed || timestampChanged
        : trimmedNote.length > 0),
  );

  const canSave = Boolean(
    trimmedNote.length > 0 && !isOverLimit && !isFutureTime && !saving,
  );

  const handleSave = async () => {
    if (!canSave) return;
    const liveNow = new Date();
    const liveNowMs = liveNow.getTime();
    setNowCheckMs(liveNowMs);

    if (!useNowTime && isTimestampInFuture(chosenTimestamp, liveNowMs)) {
      return;
    }

    let nextOccurredAt: string;
    let nextDateKey: string;
    let nextHasTime: boolean;

    if (editingEntry && !timeEdited) {
      nextOccurredAt = editingEntry.occurredAt;
      nextDateKey = editingEntry.dateKey;
      nextHasTime = editingEntry.hasTime !== false;
    } else if (useNowTime) {
      nextOccurredAt = liveNow.toISOString();
      nextDateKey = getEffectiveDateKey(liveNow, dayRolloverHour);
      nextHasTime = true;
    } else {
      nextOccurredAt = chosenTimestamp;
      nextDateKey = getEffectiveDateKey(new Date(chosenTimestamp), dayRolloverHour);
      nextHasTime = true;
    }

    setSaving(true);
    try {
      await onSave({
        entryId: editingEntry?.id,
        note: trimmedNote,
        occurredAt: nextOccurredAt,
        dateKey: nextDateKey,
        hasTime: nextHasTime,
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

  const wordLabel =
    wordCount === 1
      ? t('journalWordCountOne')
      : t('journalWordCount', { n: wordCount.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US') });

  const limitNumberLabel = MAX_FREE_NOTE_LENGTH.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US');
  const countNumberLabel = trimmedNote.length.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US');

  return (
    <AppSheet
      open={open}
      onClose={onClose}
      size="compact"
      closeIcon={layer === 2 ? 'back' : 'close'}
      title={editingEntry ? t('journalEditNoteTitle') : t('journalNewNoteTitle')}
      maxWidthClass="max-w-md"
      dirty={isDirty}
      primaryAction={{
        label: t('save'),
        disabled: !canSave,
        onClick: () => {
          void handleSave();
        },
      }}
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <Textarea
            ref={textareaRef}
            autoFocus={!editingEntry}
            rows={4}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('journalNoteBodyPlaceholder')}
            className="min-h-[120px] max-h-[320px] resize-none overflow-y-auto text-[14px] leading-relaxed"
          />

          <div className="flex items-center justify-between gap-2 px-1 text-[11px] tabular-nums">
            <span className="text-[var(--text-muted)] font-medium">{wordLabel}</span>
            {isOverLimit || trimmedNote.length >= MAX_FREE_NOTE_LENGTH * 0.85 ? (
              <span
                className={cn(
                  'font-medium',
                  isOverLimit ? 'text-[var(--destructive)]' : 'text-[var(--text-muted)]',
                )}
              >
                {countNumberLabel} / {limitNumberLabel}
              </span>
            ) : null}
          </div>

          {isOverLimit ? (
            <div className="rounded-2xl border border-[var(--destructive)]/45 bg-[var(--destructive)]/12 px-3.5 py-2.5 text-xs font-medium text-[var(--destructive)] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>
                {t('journalNoteTooLongError', {
                  max: limitNumberLabel,
                  count: countNumberLabel,
                })}
              </span>
            </div>
          ) : null}
        </div>

        {/* Timestamp row & collapsible wheel picker */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setTimePickerOpen((v) => !v)}
            aria-expanded={timePickerOpen}
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
              <Clock className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.75} />
              <span>{t('journalNoteTimeLabel')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] tabular-nums">
              <span>{timeRowDisplay}</span>
              <ChevronDown
                className={cn(
                  'w-4 h-4 text-[var(--text-muted)] transition-transform duration-200',
                  timePickerOpen && 'rotate-180',
                )}
                strokeWidth={1.75}
              />
            </span>
          </button>

          {timePickerOpen ? (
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
                  setUseNowTime(false);
                  setTimeEdited(true);
                  setDateKey(dk);
                }}
                onChangeHour={(h) => {
                  setNowCheckMs(Date.now());
                  setUseNowTime(false);
                  setTimeEdited(true);
                  setHour(h);
                }}
                onChangeMinute={(m) => {
                  setNowCheckMs(Date.now());
                  setUseNowTime(false);
                  setTimeEdited(true);
                  setMinute(m);
                }}
              />
            </WheelPickerFrame>
          ) : null}

          {isFutureTime ? (
            <div className="rounded-2xl border border-[var(--destructive)]/45 bg-[var(--destructive)]/12 px-3.5 py-2.5 text-xs font-medium text-[var(--destructive)] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{t('weightFutureTimeError')}</span>
            </div>
          ) : null}
        </div>

        {editingEntry && onDelete ? (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="min-h-[44px] px-4 rounded-full text-sm font-medium text-[var(--destructive)] hover:bg-[var(--destructive)]/10 active:scale-[0.98] transition-all cursor-pointer"
            >
              {t('journalNoteDeleteBtn')}
            </button>
          </div>
        ) : null}

        <ConfirmActionDialog
          open={confirmDeleteOpen}
          title={t('journalNoteDeleteTitle')}
          description={t('journalNoteDeleteDesc')}
          confirmLabel={t('delete')}
          cancelLabel={t('cancel')}
          onCancel={() => setConfirmDeleteOpen(false)}
          onConfirm={() => {
            void handleConfirmDelete();
          }}
        />
      </div>
    </AppSheet>
  );
}
