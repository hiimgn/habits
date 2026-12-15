import { useState, type ReactNode } from 'react';
import {
  Ban,
  ChevronDown,
  CircleCheck,
  NotebookPen,
  Scale,
  Smile,
  Timer,
} from 'lucide-react';
import { HelpBubble, IconButton } from '@/components/app';
import { Button } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Habit, HabitType } from '@/types/habit';

interface TrackingOption {
  id: HabitType;
  title: string;
  desc: string;
  icon: ReactNode;
}

interface TrackingTypeContentProps {
  selectedType: HabitType;
  onSelectType: (nextType: HabitType) => void;
  existingJournalHabit?: Habit;
  onRestoreHabit?: (habit: Habit) => Promise<boolean | void> | boolean | void;
}

export function TrackingTypeContent({
  selectedType,
  onSelectType,
  existingJournalHabit,
  onRestoreHabit,
}: TrackingTypeContentProps) {
  const { t } = useI18n();
  const [manualOpen, setManualOpen] = useState(true);
  const [autoOpen, setAutoOpen] = useState(true);

  const manualOptions: TrackingOption[] = [
    {
      id: 'count',
      title: t('typeCountTitle'),
      desc: t('trackingCountDesc'),
      icon: <CircleCheck className="w-4 h-4 shrink-0" strokeWidth={1.75} />,
    },
    {
      id: 'quit',
      title: t('typeQuitTitle'),
      desc: t('trackingQuitDesc'),
      icon: <Ban className="w-4 h-4 shrink-0" strokeWidth={1.75} />,
    },
    {
      id: 'mood',
      title: t('typeMoodTitle'),
      desc: t('trackingMoodDesc'),
      icon: <Smile className="w-4 h-4 shrink-0" strokeWidth={1.75} />,
    },
    {
      id: 'weight',
      title: t('typeWeightTitle'),
      desc: t('trackingWeightDesc'),
      icon: <Scale className="w-4 h-4 shrink-0" strokeWidth={1.75} />,
    },
    {
      id: 'timer',
      title: t('typeTimerTitle'),
      desc: t('trackingTimerDesc'),
      icon: <Timer className="w-4 h-4 shrink-0" strokeWidth={1.75} />,
    },
  ];

  const autoOptions: TrackingOption[] = [
    {
      id: 'journal',
      title: t('trackingJournalTitle'),
      desc: t('trackingJournalDesc'),
      icon: <NotebookPen className="w-4 h-4 shrink-0" strokeWidth={1.75} />,
    },
  ];

  const renderCard = (opt: TrackingOption) => {
    const active = selectedType === opt.id;
    const journalBlocked = opt.id === 'journal' && Boolean(existingJournalHabit);

    if (journalBlocked && existingJournalHabit) {
      return (
        <div
          key={opt.id}
          aria-disabled="true"
          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 space-y-2 opacity-75"
        >
          <div className="flex items-center justify-between gap-2.5">
            <div className="inline-flex items-center gap-2.5 text-[14.5px] font-semibold text-[var(--text-primary)] min-w-0">
              <span className="inline-flex items-center justify-center text-[var(--text-secondary)] shrink-0">
                {opt.icon}
              </span>
              <span className="truncate">{opt.title}</span>
            </div>
            <HelpBubble helpText={opt.desc} ariaLabel={opt.title} />
          </div>
          <div className="flex items-center justify-between gap-2 flex-wrap text-xs font-medium text-[var(--destructive)]">
            <span>
              {existingJournalHabit.archived
                ? t('singleJournalArchivedError')
                : t('singleJournalActiveError')}
            </span>
            {existingJournalHabit.archived && onRestoreHabit ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  void onRestoreHabit(existingJournalHabit);
                }}
                className="h-7 px-2.5 text-[11px]"
              >
                {t('archivedRestoreBtn')}
              </Button>
            ) : null}
          </div>
        </div>
      );
    }

    return (
      <div
        key={opt.id}
        className={cn(
          'relative w-full min-h-[48px] rounded-2xl border px-4 py-3 flex items-center justify-between gap-2.5 transition-all',
          active
            ? 'border-2 border-[var(--pill-bg)] bg-[var(--bg-surface-2)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]/80 hover:bg-[var(--bg-surface-2)]/50',
        )}
      >
        <button
          type="button"
          onClick={() => onSelectType(opt.id)}
          className="flex-1 min-w-0 inline-flex items-center gap-2.5 text-left text-[14.5px] font-semibold text-[var(--text-primary)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded-xl after:content-[''] after:absolute after:inset-0 after:rounded-2xl"
        >
          <span
            className={cn(
              'inline-flex items-center justify-center shrink-0',
              active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]',
            )}
          >
            {opt.icon}
          </span>
          <span className="truncate">{opt.title}</span>
        </button>
        <HelpBubble helpText={opt.desc} ariaLabel={opt.title} className="z-10" />
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Group 1: Theo dõi thủ công */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 min-h-[44px]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setManualOpen((v) => !v)}
              className="relative min-h-[44px] inline-flex items-center text-[14px] font-semibold text-[var(--text-primary)] cursor-pointer"
            >
              {t('trackingManualGroup')}
            </button>
            <HelpBubble
              helpText={t('trackingManualHelp')}
              ariaLabel={t('trackingManualGroup')}
            />
          </div>

          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => setManualOpen((v) => !v)}
            aria-label={t('trackingManualGroup')}
          >
            <ChevronDown
              className={cn('w-4 h-4 transition-transform', !manualOpen && '-rotate-90')}
              strokeWidth={1.75}
            />
          </IconButton>
        </div>

        {manualOpen ? <div className="space-y-2.5">{manualOptions.map(renderCard)}</div> : null}
      </section>

      <div className="h-px bg-[var(--border-subtle)]" />

      {/* Group 2: Theo dõi tự động */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 min-h-[44px]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoOpen((v) => !v)}
              className="relative min-h-[44px] inline-flex items-center text-[14px] font-semibold text-[var(--text-primary)] cursor-pointer"
            >
              {t('trackingAutoGroup')}
            </button>
            <HelpBubble
              helpText={t('trackingAutoHelp')}
              ariaLabel={t('trackingAutoGroup')}
            />
          </div>

          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => setAutoOpen((v) => !v)}
            aria-label={t('trackingAutoGroup')}
          >
            <ChevronDown
              className={cn('w-4 h-4 transition-transform', !autoOpen && '-rotate-90')}
              strokeWidth={1.75}
            />
          </IconButton>
        </div>

        {autoOpen ? <div className="space-y-2.5">{autoOptions.map(renderCard)}</div> : null}
      </section>
    </div>
  );
}
