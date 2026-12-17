import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { recordLayoutEffectSetState, recordResizeObserverCallback } from '@/lib/layoutDebug';
import {
  Ban,
  BookOpen,
  Scale,
  Smile,
  SquareActivity,
  SquareCheck,
} from 'lucide-react';
import { Chip, HelpBubble } from '@/components/app';
import { Button, Popover, PopoverArrow, PopoverContent, PopoverTrigger } from '@/components/ui';
import { useBackStack } from '@/lib/backStack';
import { findExistingJournalHabit } from '@/lib/habitForm';
import { canonicalHabitNameKey, useI18n } from '@/lib/i18n';
import {
  SUGGESTION_SECTIONS,
  toHabitDraft,
  type Suggestion,
  type SuggestionSection,
} from '@/lib/suggestions';
import { cn } from '@/lib/utils';
import type { Habit, HabitDraft } from '@/types/habit';

interface NewHabitPageProps {
  existingHabits?: Habit[];
  onPickSuggestion: (draft: HabitDraft) => void;
  onRestoreHabit?: (habit: Habit) => Promise<boolean> | boolean | void;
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

function DuplicateSuggestionChip({
  label,
  bubbleText,
  restoreLabel,
  onRestore,
  stretched,
}: {
  label: string;
  bubbleText: string;
  restoreLabel?: string;
  onRestore?: () => void;
  stretched: boolean;
}) {
  const [open, setOpen] = useState(false);

  useBackStack({
    enabled: open,
    kind: 'popover',
    onBack: () => setOpen(false),
  });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Chip
          variant="muted"
          size="lg"
          className={cn('opacity-60', stretched && 'grow justify-center text-center')}
        >
          <span>{label}</span>
        </Chip>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="center"
        sideOffset={8}
        collisionPadding={12}
        avoidCollisions
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onClick={(e) => {
          e.stopPropagation();
          if (!onRestore) {
            setOpen(false);
          }
        }}
        className="w-max max-w-[min(280px,calc(100vw-24px))] rounded-xl border border-[var(--border-subtle)] bg-[var(--card)] text-[var(--card-foreground)] px-3 py-2 text-xs font-medium leading-snug shadow-md"
      >
        <div className="flex items-center gap-2.5">
          <span>{bubbleText}</span>
          {restoreLabel && onRestore ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                onRestore();
              }}
              className="h-7 px-2.5 text-[11px] shrink-0"
            >
              {restoreLabel}
            </Button>
          ) : null}
        </div>
        <PopoverArrow width={12} height={7} />
      </PopoverContent>
    </Popover>
  );
}

/**
 * Hàng chip tự xuống dòng.
 * Mọi hàng TRỪ hàng cuối giãn đều bằng flex-grow để căn lề hai bên;
 * hàng cuối giữ kích thước tự nhiên và căn trái.
 * Ghi chú: hiện đo offsetTop bằng DOM để xác định chip nào thuộc hàng cuối — có thể nâng cấp đo JS chi tiết hơn nếu muốn hàng cuối cũng căn đều.
 */
function SuggestionChipRow({
  items,
  rowIdx,
  existingByKey,
  existingJournalHabit,
  onPick,
  onRestoreHabit,
}: {
  items: Suggestion[];
  rowIdx: number;
  existingByKey: Map<string, Habit>;
  existingJournalHabit?: Habit;
  onPick: (item: Suggestion) => void;
  onRestoreHabit?: (habit: Habit) => Promise<boolean> | boolean | void;
}) {
  const { lang, t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [stretchedIndices, setStretchedIndices] = useState<boolean[]>([]);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const measure = (fromObserver = false) => {
      if (fromObserver) {
        recordResizeObserverCallback('NewHabitPage');
      }
      const children = Array.from(el.children) as HTMLElement[];
      if (children.length === 0) return;
      let maxTop = -Infinity;
      const tops = children.map((child) => {
        const top = child.offsetTop;
        if (top > maxTop) maxTop = top;
        return top;
      });
      const next = tops.map((top) => top < maxTop - 2);
      setStretchedIndices((prev) => {
        if (prev.length === next.length && prev.every((v, i) => v === next[i])) {
          return prev;
        }
        recordLayoutEffectSetState('NewHabitPage:stretchedIndices');
        return next;
      });
    };

    measure(false);
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => measure(true));
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [items, lang]);

  return (
    <div ref={containerRef} className="flex flex-wrap gap-2">
      {items.map((item, idx) => {
        const key = canonicalHabitNameKey(item.label[lang]);
        const nameMatch = key.length > 0 ? existingByKey.get(key) : undefined;
        const journalMatch = item.type === 'journal' ? existingJournalHabit : undefined;
        const existingHabit = journalMatch || nameMatch;
        const stretched = Boolean(stretchedIndices[idx]);

        if (existingHabit) {
          const isArchived = Boolean(existingHabit.archived);
          const bubbleText = journalMatch
            ? isArchived
              ? t('singleJournalArchivedError')
              : t('singleJournalActiveError')
            : isArchived
              ? t('suggestionArchivedBubble')
              : t('suggestionDuplicateBubble');
          return (
            <DuplicateSuggestionChip
              key={item.label.en}
              label={item.label[lang]}
              bubbleText={bubbleText}
              restoreLabel={isArchived && onRestoreHabit ? t('archivedRestoreBtn') : undefined}
              onRestore={
                isArchived && onRestoreHabit
                  ? () => {
                      void onRestoreHabit(existingHabit);
                    }
                  : undefined
              }
              stretched={stretched}
            />
          );
        }

        return (
          <Chip
            key={item.label.en}
            variant="accent"
            tone={(((idx + rowIdx) % 3) + 1) as 1 | 2 | 3}
            size="lg"
            onClick={() => onPick(item)}
            className={cn(stretched && 'grow justify-center text-center')}
          >
            <span>{item.label[lang]}</span>
          </Chip>
        );
      })}
    </div>
  );
}

export function NewHabitPage({
  existingHabits = [],
  onPickSuggestion,
  onRestoreHabit,
}: NewHabitPageProps) {
  const { lang, t } = useI18n();

  const existingByKey = useMemo(() => {
    const map = new Map<string, Habit>();
    for (const h of existingHabits) {
      if (h.deletedAt || h.type === 'task') continue;
      const key = canonicalHabitNameKey(h.name);
      if (!key) continue;
      const prev = map.get(key);
      if (!prev || (prev.archived && !h.archived)) {
        map.set(key, h);
      }
    }
    return map;
  }, [existingHabits]);

  const existingJournalHabit = useMemo(
    () => findExistingJournalHabit(existingHabits),
    [existingHabits],
  );

  return (
    <div className="divide-y divide-[var(--border-subtle)]">
      {SUGGESTION_SECTIONS.map((section, sIdx) => (
        <section
          key={section.id}
          className={cn('space-y-3', sIdx === 0 ? 'pt-0.5 pb-4' : 'py-4')}
        >
          {/* Flat Section Header: Icon + Title + HelpBubble (i) */}
          <div className="flex items-center gap-2">
            {renderSectionIcon(section.iconName)}
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              {t(section.titleKey)}
            </h3>
            <HelpBubble
              helpText={t(section.descKey)}
              ariaLabel={t(section.titleKey)}
            />
          </div>

          {/* Group Rows: Label above wrapped chip row */}
          <div className="space-y-5">
            {section.rows.map((row, rIdx) => (
              <div
                key={row.rowLabelKey || `${section.id}-row-${rIdx}`}
                className="space-y-2"
              >
                {row.rowLabelKey ? (
                  <div className="text-xs font-medium text-[var(--text-secondary)]">
                    {t(row.rowLabelKey)}
                  </div>
                ) : null}

                <SuggestionChipRow
                  items={row.items}
                  rowIdx={rIdx}
                  existingByKey={existingByKey}
                  existingJournalHabit={existingJournalHabit}
                  onPick={(item) => onPickSuggestion(toHabitDraft(item, lang))}
                  onRestoreHabit={onRestoreHabit}
                />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
