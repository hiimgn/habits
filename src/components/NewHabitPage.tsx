import { useMemo, useState } from 'react';
import {
  Ban,
  BookOpen,
  Check,
  ChevronRight,
  Plus,
  Scale,
  Search,
  Smile,
  SquareActivity,
  SquareCheck,
  X,
} from 'lucide-react';
import {
  BottomSheet,
  Chip,
  ChipScroller,
  EmptyState,
  IconButton,
  SubPageHeader,
} from '@/components/app';
import { Button, Card, Input } from '@/components/ui';
import { TrackingTypePicker } from '@/components/TrackingTypePicker';
import { useI18n } from '@/lib/i18n';
import {
  SUGGESTION_SECTIONS,
  toHabitDraft,
  type Suggestion,
  type SuggestionSection,
} from '@/lib/suggestions';
import { matchesSearch, normalizeHabitNameKey } from '@/lib/utils';
import type { Habit, HabitDraft, HabitType } from '@/types/habit';

interface NewHabitPageProps {
  existingHabits?: Habit[];
  onBack: () => void;
  onPickSuggestion: (draft: HabitDraft) => void;
  onCustomHabit: (prefillName?: string, trackingType?: HabitType) => void;
  onOpenExistingHabit?: (habit: Habit) => void;
}

function renderSectionIcon(name: SuggestionSection['iconName']) {
  const cls = 'w-4 h-4 shrink-0 text-[var(--text-primary)]';
  const strokeWidth = 1.75;
  switch (name) {
    case 'square-check':
      return <SquareCheck className={cls} strokeWidth={strokeWidth} />;
    case 'ban':
      return <Ban className={cls} strokeWidth={strokeWidth} />;
    case 'heart':
      return <SquareActivity className={cls} strokeWidth={strokeWidth} />;
    case 'notebook-pen':
      return <BookOpen className={cls} strokeWidth={strokeWidth} />;
    case 'smile':
      return <Smile className={cls} strokeWidth={strokeWidth} />;
    case 'scale':
      return <Scale className={cls} strokeWidth={strokeWidth} />;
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
    <div className="min-h-[calc(100vh-4rem)] flex flex-col pb-36 lg:pb-24">
      {/* Sticky Top Header (no bottom divider) */}
      <div className="sticky top-0 z-20 bg-[var(--bg-app)]/95 backdrop-blur-md -mx-3.5 sm:-mx-6 lg:-mx-8 px-3.5 sm:px-6 lg:px-8">
        <SubPageHeader
          surface="transparent"
          onBack={onBack}
          backLabel={t('back')}
          title={t('newHabitTitle')}
          subtitle={!searchMode ? t('trySuggestion') : undefined}
          actions={
            <IconButton
              variant="surface-elevated"
              active={searchMode}
              onClick={() => {
                setSearchMode((prev) => {
                  if (prev) setQuery('');
                  return !prev;
                });
              }}
              aria-label={t('searchHabitsBtn')}
              title={t('searchHabitsBtn')}
            >
              <Search className="w-4 h-4" strokeWidth={1.75} />
            </IconButton>
          }
        />

        {searchMode ? (
          <div className="pb-3 relative max-w-md mx-auto">
            <Search
              className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.75}
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('searchHabitsPlaceholder')}
              autoFocus
              className="h-9 pl-9 pr-9 rounded-full text-xs"
            />
            {query ? (
              <IconButton
                variant="ghost"
                size="xs"
                aria-label={t('clearSearch')}
                onClick={() => setQuery('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.75} />
              </IconButton>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Main Content */}
      <div className="flex-1 lg:pt-3">
        {isSearchingWithQuery ? (
          <div className="py-5 space-y-4">
            {filteredSuggestions.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {filteredSuggestions.map((item, idx) => {
                  const existing = existingByKey.get(normalizeHabitNameKey(item.label[lang]));
                  return (
                    <Chip
                      key={`${item.label[lang]}-${idx}`}
                      variant={existing ? 'locked' : 'accent'}
                      tone={((idx % 3) + 1) as 1 | 2 | 3}
                      size="lg"
                      onClick={() => handleSuggestionClick(item)}
                      title={existing ? t('suggestionAlreadyAdded') : undefined}
                    >
                      {existing ? <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} /> : null}
                      <span>{item.label[lang]}</span>
                    </Chip>
                  );
                })}
              </div>
            ) : queryExistingHabit ? (
              <EmptyState
                description={
                  queryExistingHabit.archived
                    ? t('duplicateHabitArchivedWarning', { name: queryExistingHabit.name })
                    : t('duplicateHabitWarning', { name: queryExistingHabit.name })
                }
                action={
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={() => {
                      if (onOpenExistingHabit) {
                        onOpenExistingHabit(queryExistingHabit);
                      } else {
                        setDuplicatePromptHabit(queryExistingHabit);
                      }
                    }}
                  >
                    {t('duplicateHabitOpenExisting')}
                    <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                  </Button>
                }
                className="max-w-sm mx-auto"
              />
            ) : (
              <EmptyState
                description={t('noSuggestionMatch', { query: query.trim() })}
                action={
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={() => {
                      setCustomPrefillName(query.trim());
                      setCustomType('count');
                      setCustomStepOpen(true);
                    }}
                  >
                    {t('createCustomQueryBtn', { query: query.trim() })}
                    <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                  </Button>
                }
                className="max-w-sm mx-auto"
              />
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 lg:gap-4">
            {SUGGESTION_SECTIONS.map((section) => (
              <Card
                key={section.id}
                className="p-3.5 lg:p-4 space-y-3 min-w-0"
              >
                {/* Section Header Row */}
                <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1">
                  <div className="shrink-0 self-stretch rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]/70 flex items-center gap-1.5 px-2.5 py-1 text-[13px] font-semibold text-[var(--text-primary)] whitespace-nowrap">
                    {renderSectionIcon(section.iconName)}
                    <span>{t(section.titleKey)}</span>
                  </div>
                  <div className="flex-1 min-w-0 pr-2 py-0.5 text-[12px] leading-[1.35] text-[var(--text-secondary)]">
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

                      <ChipScroller
                        wrapOnDesktop
                        fadeSizePx={18}
                        className="flex-1 min-w-0"
                        innerClassName="gap-2"
                      >
                        {row.items.map((item, idx) => {
                          const existing = existingByKey.get(normalizeHabitNameKey(item.label[lang]));
                          return (
                            <Chip
                              key={item.label.en}
                              variant={existing ? 'locked' : 'accent'}
                              tone={(((idx + rIdx) % 3) + 1) as 1 | 2 | 3}
                              size="lg"
                              onClick={() => handleSuggestionClick(item)}
                              title={existing ? t('suggestionAlreadyAdded') : undefined}
                            >
                              {existing ? (
                                <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                              ) : null}
                              <span>{item.label[lang]}</span>
                            </Chip>
                          );
                        })}
                      </ChipScroller>
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Floating + Action Button (Custom Habit) */}
      <IconButton
        variant="primary"
        size="fab"
        onClick={() => {
          setCustomPrefillName(query.trim() || undefined);
          setCustomType('count');
          setCustomStepOpen(true);
        }}
        aria-label={t('customHabitBtn')}
        title={t('customHabitBtn')}
        className="fixed right-4 bottom-[78px] lg:right-8 lg:bottom-8 z-30"
      >
        <Plus className="w-6 h-6" strokeWidth={2.25} />
      </IconButton>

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

      <BottomSheet
        open={Boolean(duplicatePromptHabit)}
        onClose={() => setDuplicatePromptHabit(null)}
        title={t('duplicateHabitDialogTitle')}
        maxWidthClass="max-w-xs"
        centered
        hideCloseButton
        hideHeaderDivider
        footer={
          duplicatePromptHabit ? (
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
          ) : undefined
        }
      >
        {duplicatePromptHabit ? (
          <p className="text-sm text-[var(--text-secondary)]">
            {duplicatePromptHabit.archived
              ? t('duplicateHabitArchivedWarning', { name: duplicatePromptHabit.name })
              : t('duplicateHabitWarning', { name: duplicatePromptHabit.name })}
          </p>
        ) : null}
      </BottomSheet>
    </div>
  );
}
