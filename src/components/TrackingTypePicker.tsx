import { useState, type ReactNode } from 'react';
import {
  Ban,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  NotebookPen,
  Scale,
  Smile,
  Timer,
} from 'lucide-react';
import { HelpBubble, IconButton, SubPageHeader } from '@/components/app';
import { Button } from '@/components/ui';
import { getAccentContrastText } from '@/lib/colors';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { HabitType } from '@/types/habit';

interface TrackingTypePickerProps {
  open: boolean;
  habitName: string;
  selectedType: HabitType;
  accentColor?: string | null;
  onSelectType: (nextType: HabitType) => void;
  onBack: () => void;
  onNext: () => void;
}

interface TrackingOption {
  id: HabitType;
  title: string;
  desc: string;
  icon: ReactNode;
}

export function TrackingTypePicker({
  open,
  habitName,
  selectedType,
  accentColor,
  onSelectType,
  onBack,
  onNext,
}: TrackingTypePickerProps) {
  const { t } = useI18n();
  const [manualOpen, setManualOpen] = useState(true);
  const [autoOpen, setAutoOpen] = useState(true);

  if (!open) return null;

  const hasColor = Boolean(accentColor);
  const accentFg = accentColor ? getAccentContrastText(accentColor) : 'var(--pill-fg)';
  const displayName = habitName.trim() || t('customHabitBtn');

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
    return (
      <button
        key={opt.id}
        type="button"
        onClick={() => onSelectType(opt.id)}
        style={
          active && accentColor
            ? { borderColor: accentColor }
            : undefined
        }
        className={cn(
          'w-full rounded-2xl border px-4 py-3.5 text-center transition-all cursor-pointer active:scale-[0.99]',
          active
            ? accentColor
              ? 'border-2 bg-[var(--bg-surface)]'
              : 'border-2 border-[var(--pill-bg)] bg-[var(--bg-surface-2)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]/80 hover:bg-[var(--bg-surface-2)]/50',
        )}
      >
        <div className="inline-flex items-center justify-center gap-2 text-[15px] font-semibold text-[var(--text-primary)]">
          <span
            style={
              active && accentColor
                ? { color: accentColor }
                : undefined
            }
            className={cn(
              'inline-flex items-center justify-center',
              active && !accentColor ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]',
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
    <div className="fixed inset-0 z-50 bg-[var(--bg-app)] lg:bg-[var(--backdrop-scrim)] lg:backdrop-blur-xs flex items-stretch lg:items-center lg:justify-center lg:p-6">
      <div
        className="fixed inset-0 hidden lg:block"
        onClick={onBack}
      />

      <div className="relative z-10 w-full h-full lg:h-auto lg:max-h-[90vh] lg:max-w-xl lg:rounded-2xl lg:border lg:border-[var(--border-subtle)] bg-[var(--bg-app)] lg:bg-[var(--bg-surface)] lg:shadow-2xl flex flex-col overflow-hidden">
        {/* Top Colored or Monochrome Header (no bottom divider) */}
        <div
          style={
            hasColor && accentColor
              ? { backgroundColor: accentColor, color: accentFg }
              : undefined
          }
          className="shrink-0"
        >
          <SubPageHeader
            surface={hasColor ? 'transparent' : 'surface'}
            contrastBackButton={hasColor}
            onBack={onBack}
            backLabel={t('back')}
            title={displayName}
            subtitle={t('trackingPickerTitle')}
            titleClassName={cn('text-[16px] font-bold', hasColor && 'text-current')}
            subtitleClassName={cn('font-medium', hasColor && 'text-current opacity-85')}
            className="px-4 py-3"
          />
        </div>

        {/* Scrollable Groups */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {/* Group 1: Theo dõi thủ công ? */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setManualOpen((v) => !v)}
                  className="text-[14px] font-semibold text-[var(--text-primary)] cursor-pointer"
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

            {manualOpen ? (
              <div className="space-y-2.5">{manualOptions.map(renderCard)}</div>
            ) : null}
          </section>

          <div className="h-px bg-[var(--border-subtle)]" />

          {/* Group 2: Theo dõi tự động ? (Journal only — Health Connect omitted as requested) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoOpen((v) => !v)}
                  className="text-[14px] font-semibold text-[var(--text-primary)] cursor-pointer"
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

            {autoOpen ? (
              <div className="space-y-2.5">{autoOptions.map(renderCard)}</div>
            ) : null}
          </section>
        </div>

        {/* Bottom Sticky Action Bar */}
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 grid grid-cols-2 gap-3 shrink-0">
          <Button
            variant="secondary"
            size="lg"
            onClick={onBack}
            className="justify-between px-4"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>{t('back')}</span>
            <span className="w-4 shrink-0" />
          </Button>

          <Button
            variant="primary"
            size="lg"
            onClick={onNext}
            style={
              accentColor
                ? { backgroundColor: accentColor, color: accentFg, borderColor: accentColor }
                : undefined
            }
            className="justify-between px-4"
          >
            <span className="w-4 shrink-0" />
            <span>{t('nextBtn')}</span>
            <ChevronRight className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          </Button>
        </div>
      </div>
    </div>
  );
}
