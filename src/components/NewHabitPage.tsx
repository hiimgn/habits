import { useMemo, useState } from 'react';
import {
  Ban,
  Check,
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
import { Button, Input, ModalSheet } from '@/components/ui';
import { TrackingTypePicker } from '@/components/TrackingTypePicker';
import { useI18n } from '@/lib/i18n';
import {
  SUGGESTION_SECTIONS,
  toHabitDraft,
  type Suggestion,
  type SuggestionSection,
} from '@/lib/suggestions';
import { cn, matchesSearch, normalizeHabitNameKey } from '@/lib/utils';
import type { Habit, HabitDraft, HabitType } from '@/types/habit';

interface NewHabitPageProps {
  existingHabits?: Habit[];
  onBack: () => void;
  onPickSuggestion: (draft: HabitDraft) => void;
  onCustomHabit: (prefillName?: string, trackingType?: HabitType) => void;
  onOpenExistingHabit?: (habit: Habit) => void;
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
  existingHabits = [],
  onBack,
  onPickSuggestion,
  onCustomHabit,
  onOpenExistingHabit,
}: NewHabitPageProps) {
  const { lang, t } = useI18n();
  const [searchMode, setSearchMode] = useState(false);
  const [query, setQuery] = useState('');
  const [customStepOpen, setCustomStepOpen] = useState(false);
  const [customPrefillName, setCustomPrefillName] = useState<string | undefined>(undefined);
  const [customType, setCustomType] = useState<HabitType>('count');
  const [duplicatePromptHabit, setDuplicatePromptHabit] = useState<Habit | null>(null);

  const existingByKey = useMemo(() => {
    const map = new Map<string, Habit>();
    for (const h of existingHabits) {
      if (h.deletedAt || h.type === 'task') continue;
      const key = normalizeHabitNameKey(h.name);
      if (key && !map.has(key)) {
        map.set(key, h);
      }
    }
    return map;
  }, [existingHabits]);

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
  const queryExistingHabit = isSearchingWithQuery
    ? existingByKey.get(normalizeHabitNameKey(query))
    : undefined;

  const handleSuggestionClick = (item: Suggestion) => {
    const existing = existingByKey.get(normalizeHabitNameKey(item.label[lang]));
    if (existing) {
      setDuplicatePromptHabit(existing);
      return;
    }
    onPickSuggestion(toHabitDraft(item, lang));
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col pb-20 lg:pb-6">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-20 bg-[var(--bg-app)] border-b border-[var(--border-subtle)] py-3 -mx-3.5 sm:-mx-6 lg:-mx-8 px-3.5 sm:px-6 lg:px-8 flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('back')}
          className="h-10 w-10 lg:h-9 lg:w-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--border-strong)] shrink-0 cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex-1 min-w-0 text-center">
          <h1 className="text-[17px] lg:text-lg font-semibold leading-tight tracking-tight">
            {t('newHabitTitle')}
          </h1>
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
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>
          ) : (
            <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
              {t('trySuggestion')}
            </p>
          )}
        </div>

        <div className="w-11 lg:w-9 shrink-0" />
      </header>

      {/* Main Content */}
      <div className="flex-1 lg:pt-5">
        {isSearchingWithQuery ? (
          <div className="py-5 space-y-4">
            {filteredSuggestions.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {filteredSuggestions.map((item, idx) => {
                  const existing = existingByKey.get(normalizeHabitNameKey(item.label[lang]));
                  return (
                    <button
                      key={`${item.label[lang]}-${idx}`}
                      type="button"
                      onClick={() => handleSuggestionClick(item)}
                      title={existing ? t('suggestionAlreadyAdded') : undefined}
                      style={
                        existing
                          ? undefined
                          : {
                              backgroundColor: `var(--chip-${(idx % 3) + 1})`,
                              color: 'var(--chip-fg)',
                            }
                      }
                      className={cn(
                        'shrink-0 h-10 px-4 rounded-full text-[14px] font-medium active:scale-95 transition-transform cursor-pointer inline-flex items-center gap-1.5',
                        existing &&
                          'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border border-[var(--border-subtle)] opacity-75',
                      )}
                    >
                      {existing ? <Check className="w-3.5 h-3.5 shrink-0" /> : null}
                      <span>{item.label[lang]}</span>
                    </button>
                  );
                })}
              </div>
            ) : queryExistingHabit ? (
              <div className="py-8 text-center space-y-3 max-w-sm mx-auto">
                <p className="text-sm text-[var(--text-secondary)]">
                  {queryExistingHabit.archived
                    ? t('duplicateHabitArchivedWarning', { name: queryExistingHabit.name })
                    : t('duplicateHabitWarning', { name: queryExistingHabit.name })}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenExistingHabit) {
                      onOpenExistingHabit(queryExistingHabit);
                    } else {
                      setDuplicatePromptHabit(queryExistingHabit);
                    }
                  }}
                  className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] text-sm font-semibold cursor-pointer active:scale-95 transition-transform"
                >
                  {t('duplicateHabitOpenExisting')}
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="py-8 text-center space-y-3">
                <p className="text-sm text-[var(--text-muted)]">
                  {t('noSuggestionMatch', { query: query.trim() })}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCustomPrefillName(query.trim());
                    setCustomType('count');
                    setCustomStepOpen(true);
                  }}
                  className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] text-sm font-semibold cursor-pointer active:scale-95 transition-transform"
                >
                  {t('createCustomQueryBtn', { query: query.trim() })}
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 lg:gap-4">
            {SUGGESTION_SECTIONS.map((section) => (
              <section
                key={section.id}
                className="border-b lg:border lg:rounded-2xl lg:bg-[var(--bg-surface)] border-[var(--border-subtle)] py-4 lg:p-4 space-y-3 min-w-0"
              >
                {/* Section Header Row */}
                <div className="flex gap-1.5">
                  <div className="w-[116px] shrink-0 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-semibold text-center leading-tight">
                    {renderSectionIcon(section.iconName)}
                    <span>{t(section.titleKey)}</span>
                  </div>
                  <div className="flex-1 rounded-2xl bg-[var(--bg-surface)] lg:bg-[var(--bg-inset)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-[13px] text-[var(--text-secondary)] flex items-center">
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

                      <div className="flex gap-2 overflow-x-auto lg:overflow-visible lg:flex-wrap no-scrollbar -mr-3.5 sm:-mr-6 lg:mr-0 pr-3.5 sm:pr-6 lg:pr-0 flex-1">
                        {row.items.map((item, idx) => {
                          const existing = existingByKey.get(normalizeHabitNameKey(item.label[lang]));
                          return (
                            <button
                              key={item.label.en}
                              type="button"
                              onClick={() => handleSuggestionClick(item)}
                              title={existing ? t('suggestionAlreadyAdded') : undefined}
                              style={
                                existing
                                  ? undefined
                                  : {
                                      backgroundColor: `var(--chip-${((idx + rIdx) % 3) + 1})`,
                                      color: 'var(--chip-fg)',
                                    }
                              }
                              className={cn(
                                'shrink-0 h-10 px-4 rounded-full text-[14px] font-medium active:scale-95 transition-transform cursor-pointer hover:opacity-90 inline-flex items-center gap-1.5',
                                existing &&
                                  'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border border-[var(--border-subtle)] opacity-75',
                              )}
                            >
                              {existing ? <Check className="w-3.5 h-3.5 shrink-0" /> : null}
                              <span>{item.label[lang]}</span>
                            </button>
                          );
                        })}
                        {row.placeholders
                          ? Array.from({ length: row.placeholders }).map((_, pIdx) => (
                              <div
                                key={pIdx}
                                aria-hidden="true"
                                className="lg:hidden w-[120px] h-10 shrink-0 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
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
          'sticky bottom-16 lg:bottom-0 z-20 bg-[var(--bg-app)]/95 backdrop-blur border-t border-[var(--border-subtle)] grid grid-cols-2 lg:flex lg:justify-end gap-3 py-3 -mx-3.5 sm:-mx-6 lg:-mx-8 px-3.5 sm:px-6 lg:px-8 mt-4',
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
            'h-11 lg:h-10 lg:px-5 rounded-full border text-sm font-medium flex items-center justify-between lg:justify-center lg:gap-2 px-4 cursor-pointer transition-colors',
            searchMode
              ? 'bg-[var(--bg-surface-elevated)] border-[var(--border-strong)] text-[var(--text-primary)]'
              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]',
          )}
        >
          <span>{t('searchHabitsBtn')}</span>
          <Search className="w-4 h-4 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => {
            setCustomPrefillName(undefined);
            setCustomType('count');
            setCustomStepOpen(true);
          }}
          className="h-11 lg:h-10 lg:px-5 rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] text-sm font-semibold flex items-center justify-between lg:justify-center lg:gap-2 px-4 cursor-pointer active:scale-[0.99] transition-all hover:opacity-90"
        >
          <span>{t('customHabitBtn')}</span>
          <ChevronRight className="w-4 h-4 shrink-0" />
        </button>
      </div>

      <TrackingTypePicker
        open={customStepOpen}
        habitName={customPrefillName || ''}
        selectedType={customType}
        onSelectType={setCustomType}
        onBack={() => setCustomStepOpen(false)}
        onNext={() => {
          setCustomStepOpen(false);
          onCustomHabit(customPrefillName, customType);
        }}
      />

      <ModalSheet
        open={Boolean(duplicatePromptHabit)}
        onClose={() => setDuplicatePromptHabit(null)}
        title={t('duplicateHabitDialogTitle')}
        maxWidthClass="max-w-xs"
        centered
        hideCloseButton
        hideHeaderDivider
      >
        {duplicatePromptHabit ? (
          <div className="space-y-5">
            <p className="text-sm text-[var(--text-secondary)]">
              {duplicatePromptHabit.archived
                ? t('duplicateHabitArchivedWarning', { name: duplicatePromptHabit.name })
                : t('duplicateHabitWarning', { name: duplicatePromptHabit.name })}
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <Button variant="secondary" onClick={() => setDuplicatePromptHabit(null)}>
                {t('close')}
              </Button>
              {onOpenExistingHabit ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    const target = duplicatePromptHabit;
                    setDuplicatePromptHabit(null);
                    onOpenExistingHabit(target);
                  }}
                >
                  {t('duplicateHabitOpenExisting')}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </ModalSheet>
    </div>
  );
}
