import { useEffect, useMemo, useRef, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';
import {
  EmptyState,
  IconButton,
  PageHeader,
  Section,
} from '@/components/app';
import { Button, Card, Input } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import { JOURNAL_FREE_NOTE_HABIT_ID, getFreeNotes } from '@/lib/journalNotes';
import type { Habit, HabitEntry } from '@/types/habit';

interface JournalViewProps {
  habits?: Habit[];
  entries: HabitEntry[];
  todayKey: string;
  focusInputSignal?: number;
  onOpenSidebar: () => void;
  onAddNote: (habitId: string, dateKey: string, note: string) => void;
  onDeleteEntry: (entryId: string) => void;
}

export function JournalView({
  entries,
  todayKey,
  focusInputSignal = 0,
  onOpenSidebar,
  onAddNote,
  onDeleteEntry,
}: JournalViewProps) {
  const { t } = useI18n();
  const [noteText, setNoteText] = useState('');
  const noteInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!focusInputSignal) return;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const id = window.setTimeout(() => {
      noteInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(id);
  }, [focusInputSignal]);

  const noteEntries = useMemo(() => getFreeNotes(entries), [entries]);

  return (
    <div className="space-y-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))]">
      <PageHeader
        onOpenSidebar={onOpenSidebar}
        title={t('journalAllNotesTitle')}
        subtitle={
          <span className="tabular-nums">
            {t('journalNotesCount', { n: noteEntries.length })}
          </span>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        <div className="lg:col-span-4 lg:sticky lg:top-6 space-y-3">
          <Section contentClassName="space-y-3">
            <form
              className="space-y-2.5"
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = noteText.trim();
                if (!trimmed) return;
                onAddNote(JOURNAL_FREE_NOTE_HABIT_ID, todayKey, trimmed);
                setNoteText('');
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('journalSubtitle')}
                </span>
                <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                  {todayKey}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  ref={noteInputRef}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder={t('journalNotePlaceholder')}
                />
                <Button type="submit" variant="primary" size="icon" title={t('saveNote')}>
                  <Send className="w-4 h-4" strokeWidth={1.75} />
                </Button>
              </div>
            </form>
          </Section>
        </div>

        <div className="lg:col-span-8">
          {noteEntries.length === 0 ? (
            <EmptyState description={t('journalEmpty')} />
          ) : (
            <div className="space-y-2.5">
              {noteEntries.map((entry) => (
                <Card key={entry.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        {entry.dateKey}
                      </span>
                    </div>
                    {entry.note ? (
                      <p className="text-sm text-[var(--text-primary)] leading-relaxed break-words">
                        {entry.note}
                      </p>
                    ) : null}
                  </div>
                  <IconButton
                    variant="ghost"
                    size="sm"
                    onClick={() => onDeleteEntry(entry.id)}
                    title={t('delete')}
                    aria-label={t('delete')}
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                  </IconButton>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
