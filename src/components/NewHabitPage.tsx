import { useMemo, useState } from 'react';
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  Heart,
  NotebookPen,
  Scale,
  Search,
  Smile,
  SquareCheck,
  X,
} from 'lucide-react';
import { Input } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import {
  SUGGESTION_SECTIONS,
  toHabitDraft,
  type Suggestion,
  type SuggestionSection,
} from '@/lib/suggestions';
import { cn, matchesSearch } from '@/lib/utils';
import type { HabitDraft } from '@/types/habit';

interface NewHabitPageProps {
  onBack: () => void;
  onPickSuggestion: (draft: HabitDraft) => void;
  onCustomHabit: (prefillName?: string) => void;
}

function renderSectionIcon(name: SuggestionSection['iconName']) {
  const cls = 'w-4 h-4 shrink-0';
  switch (name) {
    case 'square-check':
      return <SquareCheck className={cls} />;
    case 'ban':
      return <Ban className={cls} />;
    case 'heart':
      return <Heart className={cls} />;
    case 'notebook-pen':
      return <NotebookPen className={cls} />;
    case 'smile':
      return <Smile className={cls} />;
    case 'scale':
      return <Scale className={cls} />;
  }
}

export function NewHabitPage({
  onBack,
  onPickSuggestion,
  onCustomHabit,
}: NewHabitPageProps) {
  const { lang, t } = useI18n();
  const [searchMode, setSearchMode] = useState(false);
  const [query, setQuery] = useState('');

  const allSuggestions = useMemo<Suggestion[]>(() => {
    const items: Suggestion[] = [];
    for (const section of SUGGESTION_SECTIONS) {
      for (const row of section.rows) {
        items.push(...row.items);
      }
    }
    return items;
  }, []);

  const filteredSuggestions = useMemo(() => {
    if (!query.trim()) return [];
    return allSuggestions.filter((item) => matchesSearch(item.label[lang], query));
  }, [allSuggestions, query, lang]);

  const isSearchingWithQuery = searchMode && query.trim().length > 0;

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col pb-20 lg:pb-6">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-20 bg-[var(--bg-app)] border-b border-[var(--border-subtle)] py-3 -mx-3.5 sm:-mx-6 px-3.5 sm:px-6 flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('back')}
          className="h-12 w-12 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--border-strong)] shrink-0 cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="flex-1 min-w-0 text-center">
          <h1 className="text-[17px] font-semibold leading-tight">{t('newHabitTitle')}</h1>
          {searchMode ? (
            <div className="mt-1.5 relative max-w-sm mx-auto">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('searchHabitsPlaceholder')}
                autoFocus
                className="h-8 pr-8 text-xs text-center"
              />
              {query ? (
                <button
                  type="button"
                  aria-label={t('clearSearch')}
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>
          ) : (
            <p className="text-[14px] text-[var(--text-secondary)] mt-0.5">
              {t('trySuggestion')}
            </p>
          )}
        </div>

        <div className="w-12 shrink-0" />
      </header>

      {/* Main Content */}
      <div className="flex-1">
        {isSearchingWithQuery ? (
          <div className="py-5 space-y-4">
            {filteredSuggestions.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {filteredSuggestions.map((item, idx) => (
                  <button
                    key={`${item.label[lang]}-${idx}`}
                    type="button"
                    onClick={() => onPickSuggestion(toHabitDraft(item, lang))}
                    style={{
                      backgroundColor: `var(--chip-${(idx % 3) + 1})`,
                      color: 'var(--chip-fg)',
                    }}
                    className="shrink-0 h-12 px-5 rounded-xl text-[15px] font-medium active:scale-95 transition-transform cursor-pointer"
                  >
                    {item.label[lang]}
                  </button>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center space-y-3">
                <p className="text-sm text-[var(--text-muted)]">
                  {t('noSuggestionMatch', { query: query.trim() })}
                </p>
                <button
                  type="button"
                  onClick={() => onCustomHabit(query.trim())}
                  className="inline-flex items-center gap-2 h-12 px-5 rounded-xl bg-[var(--pill-bg)] text-[var(--pill-fg)] text-sm font-semibold cursor-pointer active:scale-95 transition-transform"
                >
                  {t('createCustomQueryBtn', { query: query.trim() })}
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div>
            {SUGGESTION_SECTIONS.map((section) => (
              <section
                key={section.id}
                className="border-b border-[var(--border-subtle)] py-4 space-y-3"
              >
                {/* Section Header Row */}
                <div className="flex gap-1.5">
                  <div className="w-[116px] shrink-0 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center gap-2 px-3 py-3 text-sm font-semibold text-center leading-tight">
                    {renderSectionIcon(section.iconName)}
                    <span>{t(section.titleKey)}</span>
                  </div>
                  <div className="flex-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-[13px] text-[var(--text-secondary)] flex items-center">
                    {t(section.descKey)}
                  </div>
                </div>

                {/* Suggestion Rows */}
                <div className="space-y-2.5">
                  {section.rows.map((row, rIdx) => (
                    <div
                      key={row.rowLabelKey || `${section.id}-row-${rIdx}`}
                      className="flex items-center gap-2"
                    >
                      {row.rowLabelKey ? (
                        <span className="w-[68px] shrink-0 text-[13px] text-[var(--text-secondary)]">
                          {t(row.rowLabelKey)}
                        </span>
                      ) : null}

                      <div className="flex gap-2 overflow-x-auto no-scrollbar -mr-3.5 sm:-mr-6 pr-3.5 sm:pr-6 flex-1">
                        {row.items.map((item, idx) => (
                          <button
                            key={item.label.en}
                            type="button"
                            onClick={() => onPickSuggestion(toHabitDraft(item, lang))}
                            style={{
                              backgroundColor: `var(--chip-${((idx + rIdx) % 3) + 1})`,
                              color: 'var(--chip-fg)',
                            }}
                            className="shrink-0 h-12 px-5 rounded-xl text-[15px] font-medium active:scale-95 transition-transform cursor-pointer"
                          >
                            {item.label[lang]}
                          </button>
                        ))}
                        {row.placeholders
                          ? Array.from({ length: row.placeholders }).map((_, pIdx) => (
                              <div
                                key={pIdx}
                                aria-hidden="true"
                                className="w-[120px] h-12 shrink-0 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                              />
                            ))
                          : null}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Sticky Bottom Bar */}
      <div
        className={cn(
          'sticky bottom-16 lg:bottom-0 z-20 bg-[var(--bg-app)]/95 backdrop-blur border-t border-[var(--border-subtle)] grid grid-cols-2 gap-3 py-3 -mx-3.5 sm:-mx-6 px-3.5 sm:px-6 mt-4',
        )}
      >
        <button
          type="button"
          onClick={() => {
            setSearchMode((prev) => {
              if (prev) setQuery('');
              return !prev;
            });
          }}
          className={cn(
            'h-14 rounded-2xl border text-[15px] font-medium flex items-center justify-between px-4 cursor-pointer transition-colors',
            searchMode
              ? 'bg-[var(--bg-surface-elevated)] border-[var(--border-strong)] text-[var(--text-primary)]'
              : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] text-[var(--text-primary)]',
          )}
        >
          <span>{t('searchHabitsBtn')}</span>
          <Search className="w-4 h-4 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onCustomHabit()}
          className="h-14 rounded-2xl bg-[var(--pill-bg)] text-[var(--pill-fg)] text-[15px] font-semibold flex items-center justify-between px-4 cursor-pointer active:scale-[0.99] transition-transform"
        >
          <span>{t('customHabitBtn')}</span>
          <ChevronRight className="w-4 h-4 shrink-0" />
        </button>
      </div>
    </div>
  );
}
