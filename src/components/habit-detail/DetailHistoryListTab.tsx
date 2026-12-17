import { Pencil, Send, Trash2 } from 'lucide-react';
import { EmptyState, IconButton } from '@/components/app';
import { Button, Card, Input } from '@/components/ui';
import { formatHoursVerbose, hasFractionalMinutes } from '@/lib/date';
import { formatElapsedAriaLabel, formatElapsedFromSeconds } from '@/lib/elapsed';
import { useI18n } from '@/lib/i18n';
import { formatMoodScoreDisplay } from '@/lib/mood';
import type { Habit, HabitEntry } from '@/types/habit';
import { formatEntryDateTime } from './habitDetailShared';

export interface DetailHistoryListTabProps {
  habit: Habit;
  habitEntries: HabitEntry[];
  selectedDateKey: string;
  isReadOnly: boolean;
  isHoursHabit: boolean;
  unit: string;
  noteInput: string;
  setNoteInput: (next: string) => void;
  onAddNote?: (habit: Habit, dateKey: string, note: string) => void;
  onEditEntry: (entry: HabitEntry) => void;
  onDeleteEntry?: (entryId: string) => void;
}

export function DetailHistoryListTab({
  habit,
  habitEntries,
  selectedDateKey,
  isReadOnly,
  isHoursHabit,
  unit,
  noteInput,
  setNoteInput,
  onAddNote,
  onEditEntry,
  onDeleteEntry,
}: DetailHistoryListTabProps) {
  const { lang, t } = useI18n();

  return (
    <div className="space-y-3">
      {!isReadOnly ? (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = noteInput.trim();
            if (!trimmed) return;
            onAddNote?.(habit, selectedDateKey, trimmed);
            setNoteInput('');
          }}
        >
          <Input
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder={t('addQuickNotePlaceholder')}
          />
          <Button type="submit" variant="primary" size="icon" title={t('saveNote')}>
            <Send className="w-4 h-4" strokeWidth={1.75} />
          </Button>
        </form>
      ) : null}

      {habitEntries.length === 0 ? (
        <EmptyState compact description={t('noHistoryYet')} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {habitEntries.map((entry) => (
            <Card
              key={entry.id}
              className="rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs shadow-none"
            >
              <div className="min-w-0 flex-1">
                <div className="font-semibold flex items-center gap-2 flex-wrap">
                  <span className="text-[var(--text-muted)] tabular-nums">
                    {formatEntryDateTime(entry)}
                  </span>
                  {entry.kind === 'progress' ? (
                    <span className="tabular-nums">
                      +
                      {isHoursHabit &&
                      (hasFractionalMinutes(entry.value) ||
                        hasFractionalMinutes(habit.target) ||
                        (entry.value > 0 && entry.value < 1) ||
                        (habit.target > 0 && habit.target < 1))
                        ? formatHoursVerbose(entry.value, lang)
                        : `${entry.value} ${unit}`}
                    </span>
                  ) : entry.kind === 'measure' ? (
                    <span className="tabular-nums">
                      {habit.type === 'mood'
                        ? formatMoodScoreDisplay(entry.value, lang)
                        : `${entry.value} kg`}
                    </span>
                  ) : entry.kind === 'reset' ? (
                    <span
                      className="tabular-nums"
                      aria-label={t('resetWithDuration', {
                        duration: formatElapsedAriaLabel(Math.max(0, entry.value) * 1000, lang),
                      })}
                    >
                      {t('resetWithDuration', {
                        duration: formatElapsedFromSeconds(entry.value),
                      })}
                    </span>
                  ) : entry.kind === 'pause' ? (
                    <span>{t('quitPausedEntryBadge')}</span>
                  ) : entry.kind === 'resume' ? (
                    <span>{t('quitResumedEntryBadge')}</span>
                  ) : entry.kind === 'skip' ? (
                    <span>
                      {entry.value >= 1
                        ? t('skipStatusPreserveBadge')
                        : t('skipStatusFailBadge')}
                    </span>
                  ) : (
                    <span>{t('noteLabel')}</span>
                  )}
                </div>
                {entry.note ? (
                  <div className="text-[11px] text-[var(--text-secondary)] mt-1 break-words">
                    {entry.note}
                  </div>
                ) : null}
              </div>

              {!isReadOnly ? (
                <div className="flex items-center gap-1 shrink-0">
                  <IconButton
                    variant="ghost"
                    size="sm"
                    onClick={() => onEditEntry(entry)}
                    title={t('detailEditEntryTitle')}
                    aria-label={t('detailEditEntryTitle')}
                    className="text-[var(--text-muted)]"
                  >
                    <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </IconButton>
                  <IconButton
                    variant="ghost"
                    size="sm"
                    onClick={() => onDeleteEntry?.(entry.id)}
                    title={t('delete')}
                    aria-label={t('delete')}
                    className="text-[var(--text-muted)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </IconButton>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
