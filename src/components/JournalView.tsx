import { useEffect, useMemo, useRef, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';
import {
  ChipBadge,
  ChipScroller,
  EmptyState,
  IconButton,
  PageHeader,
  Section,
  SlidingPillTrack,
} from '@/components/app';
import {
  Button,
  Card,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { formatElapsedAriaLabel, formatElapsedFromSeconds } from '@/lib/elapsed';
import { displayUnit, useI18n } from '@/lib/i18n';
import { getMoodLabel } from '@/lib/mood';
import { cn, getActiveHabits, isArchivedHabit } from '@/lib/utils';
import type { Habit, HabitEntry } from '@/types/habit';

interface JournalViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  todayKey: string;
  focusInputSignal?: number;
  onOpenSidebar: () => void;
  onAddNote: (habitId: string, dateKey: string, note: string) => void;
  onDeleteEntry: (entryId: string) => void;
}

export function JournalView({
  habits,
  entries,
  todayKey,
  focusInputSignal = 0,
  onOpenSidebar,
  onAddNote,
  onDeleteEntry,
}: JournalViewProps) {
  const { lang, t } = useI18n();
  const activeHabits = getActiveHabits(habits);
  const [filterHabitId, setFilterHabitId] = useState<string>('all');
  const [composeHabitId, setComposeHabitId] = useState<string>(activeHabits[0]?.id || '');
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

  const habitMap = useMemo(() => new Map(habits.map((h) => [h.id, h])), [habits]);

  const filteredHabit = filterHabitId !== 'all' ? habitMap.get(filterHabitId) || null : null;
  const hasActiveFilter = Boolean(filteredHabit);

  const noteEntries = useMemo(
    () =>
      entries
        .filter((e) => !e.deletedAt && (e.note.trim().length > 0 || e.kind === 'note' || e.kind === 'reset'))
        .filter((e) => {
          const h = habitMap.get(e.habitId);
          return !h || !isArchivedHabit(h);
        })
        .filter((e) => filterHabitId === 'all' || e.habitId === filterHabitId)
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)),
    [entries, filterHabitId, habitMap],
  );

  const selectedComposeHabit =
    activeHabits.find((h) => h.id === composeHabitId)?.id || activeHabits[0]?.id || '';

  return (
    <div className="space-y-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))]">
      <PageHeader
        onOpenSidebar={onOpenSidebar}
        hasActiveFilter={hasActiveFilter}
        title={filteredHabit ? filteredHabit.name : t('journalAllNotesTitle')}
        subtitle={
          <span className="tabular-nums">
            {hasActiveFilter
              ? t('journalNotesCountFiltered', { n: noteEntries.length })
              : t('journalNotesCount', { n: noteEntries.length })}
          </span>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        <div className="lg:col-span-4 lg:sticky lg:top-6 space-y-3">
          {activeHabits.length > 0 ? (
            <Section contentClassName="space-y-3">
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
                  <Select value={selectedComposeHabit} onValueChange={setComposeHabitId}>
                    <SelectTrigger className="flex-1 min-w-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {activeHabits.map((h) => (
                        <SelectItem key={h.id} value={h.id}>
                          {h.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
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
          ) : null}

          <ChipScroller wrapOnDesktop>
            <SlidingPillTrack
              activeKey={filterHabitId}
              className="flex items-center gap-1.5 lg:flex-wrap py-0.5"
              pillClassName="rounded-full bg-foreground/10 ring-1 ring-inset ring-foreground/15"
            >
              <button
                type="button"
                data-pill-active={filterHabitId === 'all' ? 'true' : undefined}
                onClick={() => setFilterHabitId('all')}
                className={cn(
                  'relative h-9 px-3.5 rounded-full text-xs border shrink-0 cursor-pointer transition-colors after:content-[""] after:absolute after:inset-x-0 after:top-1/2 after:-translate-y-1/2 after:min-h-[44px]',
                  filterHabitId === 'all'
                    ? 'bg-transparent text-foreground font-semibold border-transparent'
                    : 'bg-[var(--bg-surface)] text-muted-foreground font-medium border-[var(--border-subtle)] hover:text-foreground',
                )}
              >
                <span className="relative z-10">{t('all')}</span>
              </button>
              {activeHabits.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  data-pill-active={filterHabitId === h.id ? 'true' : undefined}
                  onClick={() => setFilterHabitId(h.id)}
                  className={cn(
                    'relative h-9 px-3.5 rounded-full text-xs border shrink-0 cursor-pointer transition-colors after:content-[""] after:absolute after:inset-x-0 after:top-1/2 after:-translate-y-1/2 after:min-h-[44px]',
                    filterHabitId === h.id
                      ? 'bg-transparent text-foreground font-semibold border-transparent'
                      : 'bg-[var(--bg-surface)] text-muted-foreground font-medium border-[var(--border-subtle)] hover:text-foreground',
                  )}
                >
                  <span className="relative z-10">{h.name}</span>
                </button>
              ))}
            </SlidingPillTrack>
          </ChipScroller>
        </div>

        <div className="lg:col-span-8">
          {noteEntries.length === 0 ? (
            <EmptyState description={t('journalEmpty')} />
          ) : (
            <div className="space-y-2.5">
              {noteEntries.map((entry) => {
                const habit = habitMap.get(entry.habitId);
                return (
                  <Card key={entry.id} className="p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <ChipBadge variant="selected" size="xs">
                          {habit?.name || t('journalDeletedHabit')}
                        </ChipBadge>
                        <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                          {entry.dateKey}
                        </span>
                        {entry.kind === 'reset' ? (
                          <ChipBadge
                            variant="default"
                            size="xs"
                            className="font-normal tabular-nums"
                            aria-label={t('journalResetBadge', {
                              duration: formatElapsedAriaLabel(Math.max(0, entry.value) * 1000, lang),
                            })}
                          >
                            {t('journalResetBadge', {
                              duration: formatElapsedFromSeconds(entry.value),
                            })}
                          </ChipBadge>
                        ) : entry.kind === 'pause' ? (
                          <ChipBadge variant="default" size="xs" className="font-normal">
                            {t('quitPausedEntryBadge')}
                          </ChipBadge>
                        ) : entry.kind === 'resume' ? (
                          <ChipBadge variant="default" size="xs" className="font-normal">
                            {t('quitResumedEntryBadge')}
                          </ChipBadge>
                        ) : entry.kind === 'measure' && habit ? (
                          <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                            {habit.type === 'mood'
                              ? getMoodLabel(entry.value, lang)
                              : `${entry.value} kg`}
                          </span>
                        ) : entry.kind === 'skip' ? (
                          <ChipBadge variant="default" size="xs" className="font-normal">
                            {entry.value >= 1 ? t('skipStatusPreserveBadge') : t('skipStatusFailBadge')}
                          </ChipBadge>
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
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
