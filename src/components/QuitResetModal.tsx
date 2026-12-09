import { useState } from 'react';
import { RotateCw } from 'lucide-react';
import { BottomSheet } from '@/components/app';
import { Button, Input } from '@/components/ui';
import { formatDurationVerbose, formatQuitDuration } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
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
  if (!habit) return null;

  const { totalSeconds } = formatQuitDuration(
    habit.quitStartedAt,
    nowMs,
    lang,
    habit.quitPausedAt,
    habit.quitPausedMs,
    habit.quitScheduledResumeAt,
  );

  return (
    <BottomSheet
      open={Boolean(habit)}
      onClose={onClose}
      title={t('quitResetTitle', { name: habit.name })}
      subtitle={t('quitResetSub')}
      maxWidthClass="max-w-md"
      hideCloseButton
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t('quitKeepGoing')}
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              onConfirmReset(habit, totalSeconds, note.trim());
              setNote('');
              onClose();
            }}
          >
            <RotateCw className="w-4 h-4" strokeWidth={1.75} />
            {t('quitConfirmReset')}
          </Button>
        </div>
      }
    >
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 text-center">
        <div className="text-xs text-[var(--text-muted)]">{t('quitResetDurationTitle')}</div>
        <div className="text-xl font-semibold mt-1 tabular-nums">
          {formatDurationVerbose(totalSeconds, lang)}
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
    </BottomSheet>
  );
}
