import { useMemo, useState } from 'react';
import { FileText, Send, Trash2 } from 'lucide-react';
import { Button, Card, Input } from '@/components/ui';
import { formatDurationVerbose } from '@/lib/date';
import { displayUnit, useI18n } from '@/lib/i18n';
import { getMoodLabel } from '@/lib/mood';
import { cn } from '@/lib/utils';
import type { Habit, HabitEntry } from '@/types/habit';

interface JournalViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  todayKey: string;
  onAddNote: (habitId: string, dateKey: string, note: string) => void;
  onDeleteEntry: (entryId: string) => void;
}

export function JournalView({
  habits,
  entries,
  todayKey,
  onAddNote,
  onDeleteEntry,
}: JournalViewProps) {
  const { lang, t } = useI18n();
  const activeHabits = habits.filter((h) => !h.deletedAt);
  const [filterHabitId, setFilterHabitId] = useState<string>('all');
  const [composeHabitId, setComposeHabitId] = useState<string>(activeHabits[0]?.id || '');
  const [noteText, setNoteText] = useState('');

  const habitMap = useMemo(() => new Map(habits.map((h) => [h.id, h])), [habits]);

  const noteEntries = useMemo(
    () =>
      entries
        .filter((e) => !e.deletedAt && (e.note.trim().length > 0 || e.kind === 'note' || e.kind === 'reset'))
        .filter((e) => filterHabitId === 'all' || e.habitId === filterHabitId)
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)),
    [entries, filterHabitId],
  );

  const selectedComposeHabit =
    activeHabits.find((h) => h.id === composeHabitId)?.id || activeHabits[0]?.id || '';

  return (
    <div className="space-y-4 pb-24 lg:pb-8">
      <div className="flex items-center justify-between pt-2">
        <div>
          <h1 className="text-lg lg:text-xl font-semibold tracking-tight">{t('journalTitle')}</h1>
          <p className="text-xs text-[var(--text-muted)]">{t('journalSubtitle')}</p>
        </div>
        <FileText className="w-5 h-5 text-[var(--text-secondary)]" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        <div className="lg:col-span-4 lg:sticky lg:top-6 space-y-3">
          {/* Quick Note Composer */}
          {activeHabits.length > 0 ? (
            <Card className="p-4 space-y-3">
              <form
                className="space-y-2.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = noteText.trim();
                  if (!trimmed || !selectedComposeHabit) return;
                  onAddNote(selectedComposeHabit, todayKey, trimmed);
                  setNoteText('');
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={selectedComposeHabit}
                    onChange={(e) => setComposeHabitId(e.target.value)}
                    className="h-9 flex-1 min-w-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
                  >
                    {activeHabits.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">{todayKey}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder={t('journalNotePlaceholder')}
                  />
                  <Button type="submit" variant="primary" size="icon" title={t('saveNote')}>
                    <Send className="w-4 h-4" />
                  </Button>
                </div>
              </form>
            </Card>
          ) : null}

          {/* Habit Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto lg:overflow-visible lg:flex-wrap pb-1">
            <button
              type="button"
              onClick={() => setFilterHabitId('all')}
              className={cn(
                'px-3.5 py-1.5 rounded-full text-xs font-medium border shrink-0 cursor-pointer transition-colors',
                filterHabitId === 'all'
                  ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]',
              )}
            >
              {t('all')}
            </button>
            {activeHabits.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setFilterHabitId(h.id)}
                className={cn(
                  'px-3.5 py-1.5 rounded-full text-xs font-medium border shrink-0 cursor-pointer transition-colors',
                  filterHabitId === h.id
                    ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]',
                )}
              >
                {h.name}
              </button>
            ))}
          </div>
        </div>

        {/* Notes Timeline */}
        <div className="lg:col-span-8">
          {noteEntries.length === 0 ? (
            <Card className="p-8 text-center text-xs text-[var(--text-muted)]">
              {t('journalEmpty')}
            </Card>
          ) : (
            <div className="space-y-2.5">
              {noteEntries.map((entry) => {
                const habit = habitMap.get(entry.habitId);
                return (
                  <Card key={entry.id} className="p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] px-2.5 py-0.5 text-[11px] font-semibold">
                          {habit?.name || t('journalDeletedHabit')}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                          {entry.dateKey}
                        </span>
                        {entry.kind === 'reset' ? (
                          <span className="text-[11px] text-[var(--text-secondary)] border border-[var(--border-subtle)] rounded-full px-2 py-0.5">
                            {t('journalResetBadge', {
                              duration: formatDurationVerbose(entry.value, lang),
                            })}
                          </span>
                        ) : entry.kind === 'pause' ? (
                          <span className="text-[11px] text-[var(--text-secondary)] border border-[var(--border-subtle)] rounded-full px-2 py-0.5">
                            {t('quitPausedEntryBadge')}
                          </span>
                        ) : entry.kind === 'resume' ? (
                          <span className="text-[11px] text-[var(--text-secondary)] border border-[var(--border-subtle)] rounded-full px-2 py-0.5">
                            {t('quitResumedEntryBadge')}
                          </span>
                        ) : entry.kind === 'measure' && habit ? (
                          <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                            {habit.type === 'mood'
                              ? getMoodLabel(entry.value, lang)
                              : `${entry.value} kg`}
                          </span>
                        ) : entry.kind === 'skip' ? (
                          <span className="text-[11px] text-[var(--text-secondary)] border border-[var(--border-subtle)] rounded-full px-2 py-0.5">
                            {entry.value >= 1 ? t('skipStatusPreserveBadge') : t('skipStatusFailBadge')}
                          </span>
                        ) : entry.kind === 'progress' && entry.value > 0 && habit ? (
                          <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                            +{entry.value} {displayUnit(habit.unit, lang)}
                          </span>
                        ) : null}
                      </div>
                      {entry.note ? (
                        <p className="text-sm text-[var(--text-primary)] leading-relaxed break-words">
                          {entry.note}
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      className="p-2 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer shrink-0 transition-colors"
                      title={t('delete')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
