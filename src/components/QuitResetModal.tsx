import { useState } from 'react';
import { AppSheet } from '@/components/app';
import { Input } from '@/components/ui';
import { getQuitElapsedMs } from '@/lib/date';
import { formatElapsedAriaLabel, formatElapsedCompact } from '@/lib/elapsed';
import { displayHabitName, useI18n } from '@/lib/i18n';
import type { Habit } from '@/types/habit';

interface QuitResetModalProps {
  habit: Habit | null;
  nowMs: number;
  onClose: () => void;
  onConfirmReset: (habit: Habit, elapsedSeconds: number, note: string) => void;
}

export function QuitResetModal({
  habit,
  nowMs,
  onClose,
  onConfirmReset,
}: QuitResetModalProps) {
  const { lang, t } = useI18n();
  const [note, setNote] = useState('');

  const elapsedMs = habit?.quitStartedAt ? getQuitElapsedMs(habit, nowMs) : 0;
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));

  return (
    <AppSheet
      open={Boolean(habit)}
      onClose={onClose}
      size="compact"
      title={habit ? t('quitResetTitle', { name: displayHabitName(habit.name, lang) }) : ''}
      titleHelpText={t('quitResetSub')}
      maxWidthClass="max-w-md"
      dirty={note.trim().length > 0}
      primaryAction={
        habit
          ? {
              label: t('quitConfirmReset'),
              onClick: () => {
                onConfirmReset(habit, totalSeconds, note.trim());
                setNote('');
                onClose();
              },
            }
          : null
      }
    >
      {habit ? (
        <>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 text-center">
            <div className="text-xs text-[var(--text-muted)]">{t('quitResetDurationTitle')}</div>
            <div
              className="text-xl font-semibold mt-1 tabular-nums"
              aria-label={formatElapsedAriaLabel(elapsedMs, lang)}
            >
              {formatElapsedCompact(elapsedMs)}
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
              {t('quitResetNoteLabel')}
            </label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('quitResetNotePlaceholder')}
            />
          </div>
        </>
      ) : null}
    </AppSheet>
  );
}
