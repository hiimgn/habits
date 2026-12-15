import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, SquarePen, X } from 'lucide-react';
import { EmptyState, IconButton, PageHeader } from '@/components/app';
import { Button, Input } from '@/components/ui';
import { resolveEntryTimestampIso } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import {
  countWords,
  formatJournalHeaderSubtitle,
  getFreeNotes,
  groupFreeNotesByDate,
  matchesJournalSearch,
} from '@/lib/journalNotes';
import { cn } from '@/lib/utils';
import type { Habit, HabitEntry } from '@/types/habit';

const JOURNAL_PAGE_SIZE = 50;

interface JournalViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  todayKey: string;
  dayRolloverHour: number;
  nowMs: number;
  sidebarOpen?: boolean;
  onOpenSidebar: () => void;
  onOpenCompose: () => void;
  onOpenEditNote: (entry: HabitEntry) => void;
  onOpenJournalHabit: (habit: Habit) => void;
}

function formatEntryTimeHHmm(entry: HabitEntry): string | null {
  if (entry.hasTime === false) return null;
  const iso = resolveEntryTimestampIso(entry);
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function JournalView({
  habits,
  entries,
  todayKey,
  dayRolloverHour,
  nowMs,
  sidebarOpen = false,
  onOpenSidebar,
  onOpenCompose,
  onOpenEditNote,
  onOpenJournalHabit,
}: JournalViewProps) {
  const { lang, t } = useI18n();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(JOURNAL_PAGE_SIZE);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const deferredQuery = useDeferredValue(searchQuery);

  useEffect(() => {
    if (!searchOpen) return;
    const id = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(id);
  }, [searchOpen]);

  useEffect(() => {
    setVisibleLimit(JOURNAL_PAGE_SIZE);
  }, [deferredQuery, searchOpen]);

  const activeJournalHabit = useMemo(
    () => habits.find((h) => !h.deletedAt && !h.archived && h.type === 'journal') ?? null,
    [habits],
  );

  const headerSubtitle = useMemo(
    () =>
      formatJournalHeaderSubtitle({
        habit: activeJournalHabit,
        entries,
        todayKey,
        dayRolloverHour,
        lang,
        nowMs,
      }),
    [activeJournalHabit, entries, todayKey, dayRolloverHour, lang, nowMs],
  );

  const allFreeNotes = useMemo(() => getFreeNotes(entries), [entries]);

  const filteredNotes = useMemo(() => {
    if (!searchOpen || deferredQuery.trim().length === 0) {
      return allFreeNotes;
    }
    return allFreeNotes.filter((entry) => matchesJournalSearch(entry.note, deferredQuery));
  }, [allFreeNotes, searchOpen, deferredQuery]);

  const visibleNotes = useMemo(
    () => filteredNotes.slice(0, visibleLimit),
    [filteredNotes, visibleLimit],
  );

  const groupedNotes = useMemo(
    () =>
      groupFreeNotesByDate(visibleNotes, {
        todayKey,
        dayRolloverHour,
        lang,
      }),
    [visibleNotes, todayKey, dayRolloverHour, lang],
  );

  const remainingCount = Math.max(0, filteredNotes.length - visibleNotes.length);
  const numberLocale = lang === 'vi' ? 'vi-VN' : 'en-US';

  const closeSearch = () => {
    setSearchOpen(false);
    setSearchQuery('');
  };

  return (
    <div className="animate-tab-enter space-y-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))]">
      <PageHeader
        onOpenSidebar={onOpenSidebar}
        sidebarOpen={sidebarOpen}
        title={t('navTabJournal')}
        subtitle={
          headerSubtitle && activeJournalHabit ? (
            <button
              type="button"
              onClick={() => onOpenJournalHabit(activeJournalHabit)}
              className="relative inline-flex items-center justify-start max-w-full text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer after:content-[''] after:absolute after:inset-x-0 after:top-1/2 after:-translate-y-1/2 after:min-h-[44px]"
            >
              <span className="truncate tabular-nums">{headerSubtitle}</span>
            </button>
          ) : undefined
        }
        actions={
          <IconButton
            variant="ghost"
            shape="circle"
            size="sm"
            active={searchOpen}
            aria-label={t('journalSearchAria')}
            title={t('journalSearchAria')}
            aria-expanded={searchOpen}
            className="text-[var(--text-primary)]"
            onClick={() => {
              if (searchOpen) {
                closeSearch();
              } else {
                setSearchOpen(true);
              }
            }}
          >
            <Search className="w-[18px] h-[18px]" strokeWidth={1.75} />
          </IconButton>
        }
        below={
          searchOpen ? (
            <div className="flex items-center gap-2 max-w-2xl mx-auto w-full">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-4 h-4 text-[var(--text-muted)] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                  strokeWidth={1.75}
                />
                <Input
                  ref={searchInputRef}
                  type="text"
                  inputMode="search"
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('journalSearchPlaceholder')}
                  aria-label={t('journalSearchPlaceholder')}
                  className={cn('pl-9', searchQuery.length > 0 && 'pr-10')}
                />
                {searchQuery.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    aria-label={t('clearSearch')}
                    title={t('clearSearch')}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-foreground/10 cursor-pointer transition-colors after:content-[''] after:absolute after:-inset-1"
                  >
                    <X className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                ) : null}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={closeSearch}
                className="min-h-[44px] h-11 px-3 shrink-0"
              >
                {t('cancel')}
              </Button>
            </div>
          ) : undefined
        }
      />

      <div className="max-w-2xl mx-auto w-full space-y-5">
        {allFreeNotes.length === 0 ? (
          <div className="pt-4 space-y-4">
            <EmptyState description={t('journalEmpty')} />
            <div className="flex justify-center">
              <Button
                type="button"
                variant="primary"
                onClick={onOpenCompose}
                className="min-h-[44px] h-11 px-6 rounded-full text-sm font-semibold"
              >
                <Plus className="w-4 h-4 shrink-0" strokeWidth={2} />
                <span>{t('journalWriteNoteBtn')}</span>
              </Button>
            </div>
          </div>
        ) : (
          <>
            {!searchOpen ? (
              <button
                type="button"
                onClick={onOpenCompose}
                className="w-full min-h-[44px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] active:scale-[0.995] px-4 py-3 flex items-center gap-2.5 text-left text-sm text-[var(--text-muted)] transition-[border-color,transform] cursor-pointer"
              >
                <SquarePen
                  className="w-4 h-4 shrink-0 text-[var(--text-secondary)]"
                  strokeWidth={1.75}
                />
                <span>{t('journalComposePrompt')}</span>
              </button>
            ) : null}

            {groupedNotes.length === 0 ? (
              <EmptyState description={t('journalNoSearchResults')} />
            ) : (
              <div className="space-y-6">
                {groupedNotes.map((group) => (
                  <section key={group.dateKey} className="space-y-2.5">
                    <h2 className="px-1 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                      {group.label}
                    </h2>
                    <div className="space-y-2.5">
                      {group.entries.map((entry) => {
                        const timeLabel = formatEntryTimeHHmm(entry);
                        const words = countWords(entry.note);
                        const wordLabel =
                          words === 1
                            ? t('journalWordCountOne')
                            : t('journalWordCount', { n: words.toLocaleString(numberLocale) });

                        return (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={() => onOpenEditNote(entry)}
                            className="w-full text-left rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] active:scale-[0.995] px-4 py-3.5 transition-[border-color,transform] cursor-pointer space-y-2"
                          >
                            <p className="text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap break-words line-clamp-4">
                              {entry.note}
                            </p>
                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                              {timeLabel ? (
                                <>
                                  <span>{timeLabel}</span>
                                  <span aria-hidden="true">·</span>
                                </>
                              ) : null}
                              <span>{wordLabel}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))}

                {remainingCount > 0 ? (
                  <div className="flex justify-center pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setVisibleLimit((n) => n + JOURNAL_PAGE_SIZE)}
                      className="min-h-[44px] h-11 px-5 rounded-full text-sm font-medium tabular-nums"
                    >
                      {t('journalShowMoreNotes', {
                        remaining: remainingCount.toLocaleString(numberLocale),
                      })}
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
