import { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { IconButton, SegmentedControl, type SegmentedOption } from '@/components/app';
import { useI18n } from '@/lib/i18n';
import type { MeasurePeriod, MeasurePeriodWindow } from '@/lib/weightStats';

interface MeasurePeriodSelectorProps {
  period: MeasurePeriod;
  onChange: (next: MeasurePeriod) => void;
  className?: string;
}

/**
 * Reusable 5-period selector ("Tất cả | Năm | Tháng | Tuần | Ngày")
 * shared across measurement habits (Weight now, Mood next).
 */
export function MeasurePeriodSelector({
  period,
  onChange,
  className,
}: MeasurePeriodSelectorProps) {
  const { t } = useI18n();

  const options = useMemo<Array<SegmentedOption<MeasurePeriod>>>(
    () => [
      { value: 'all', label: t('statsPeriodAll') },
      { value: 'year', label: t('statsPeriodYear') },
      { value: 'month', label: t('statsPeriodMonth') },
      { value: 'week', label: t('statsPeriodWeek') },
      { value: 'day', label: t('statsPeriodDay') },
    ],
    [t],
  );

  return (
    <SegmentedControl
      size="sm"
      value={period}
      onValueChange={onChange}
      options={options}
      className={className}
      itemClassName="px-1.5 sm:px-3 text-[11px] sm:text-[13px]"
    />
  );
}

interface MeasurePeriodNavigatorProps {
  window: MeasurePeriodWindow;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
}

/**
 * Reusable period range label + Previous / Today / Next controls
 * for measurement habits. Prevents advancing into future periods.
 */
export function MeasurePeriodNavigator({
  window: periodWindow,
  onPrev,
  onNext,
  onToday,
}: MeasurePeriodNavigatorProps) {
  const { t } = useI18n();
  const isAll = periodWindow.period === 'all';
  const todayDisabled = isAll || periodWindow.isCurrentPeriod;

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="text-sm font-semibold text-[var(--text-primary)] truncate min-w-0">
        {periodWindow.label}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <IconButton
          variant="surface-elevated"
          size="sm"
          disabled={!periodWindow.canGoPrev}
          onClick={onPrev}
          aria-label={t('measurePrevPeriodAria')}
          title={t('measurePrevPeriodAria')}
        >
          <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
        </IconButton>

        <button
          type="button"
          disabled={todayDisabled}
          onClick={onToday}
          className="relative h-8 px-3 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] active:scale-95 disabled:opacity-35 disabled:pointer-events-none transition-all cursor-pointer after:content-[''] after:absolute after:inset-x-0 after:top-1/2 after:-translate-y-1/2 after:min-h-[44px]"
        >
          {t('today')}
        </button>

        <IconButton
          variant="surface-elevated"
          size="sm"
          disabled={!periodWindow.canGoNext}
          onClick={onNext}
          aria-label={t('measureNextPeriodAria')}
          title={t('measureNextPeriodAria')}
        >
          <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
        </IconButton>
      </div>
    </div>
  );
}
