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
          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 text-center opacity-65"
        >
          <div className="inline-flex items-center justify-center gap-2 text-[15px] font-semibold text-[var(--text-primary)]">
            <span className="inline-flex items-center justify-center text-[var(--text-secondary)]">
              {opt.icon}
            </span>
            <span>{opt.title}</span>
          </div>
          <div className="mt-1.5 text-[12px] leading-relaxed text-[var(--text-secondary)] whitespace-pre-line">
            {opt.desc}
          </div>
          <div className="mt-2.5 flex items-center justify-center gap-2 flex-wrap text-xs font-medium text-[var(--destructive)]">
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
      <button
        key={opt.id}
        type="button"
        onClick={() => onSelectType(opt.id)}
        className={cn(
          'w-full min-h-[44px] rounded-2xl border px-4 py-3.5 text-center transition-all cursor-pointer active:scale-[0.99]',
          active
            ? 'border-2 border-[var(--pill-bg)] bg-[var(--bg-surface-2)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]/80 hover:bg-[var(--bg-surface-2)]/50',
        )}
      >
        <div className="inline-flex items-center justify-center gap-2 text-[15px] font-semibold text-[var(--text-primary)]">
          <span
            className={cn(
              'inline-flex items-center justify-center',
              active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]',
            )}
          >
            {opt.icon}
          </span>
          <span>{opt.title}</span>
        </div>
        <div className="mt-1.5 text-[12px] leading-relaxed text-[var(--text-secondary)] whitespace-pre-line">
          {opt.desc}
        </div>
      </button>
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
              variant="pill"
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
              variant="pill"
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
