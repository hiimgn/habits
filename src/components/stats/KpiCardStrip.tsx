import { useEffect, useRef, useState } from 'react';
import { Card } from '@/components/ui';
import { recordResizeObserverCallback } from '@/lib/layoutDebug';
import type { StatsKpiItem } from '@/lib/stats';
import { cn } from '@/lib/utils';

interface KpiCardStripProps {
  kpis: StatsKpiItem[];
  className?: string;
}

/**
 * Horizontal scrollable strip of 2-up KPI cards on mobile with pagination dots
 * that appear only when horizontal overflow exists.
 */
export function KpiCardStrip({ kpis, className }: KpiCardStripProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    const updateMetrics = (fromObserver = false) => {
      if (fromObserver) {
        recordResizeObserverCallback('KpiCardStrip');
      }
      const overflow = el.scrollWidth - el.clientWidth > 6;
      setHasOverflow(overflow);
      if (!overflow) {
        setActiveIndex(0);
        return;
      }
      const maxScroll = Math.max(1, el.scrollWidth - el.clientWidth);
      const ratio = Math.min(1, Math.max(0, el.scrollLeft / maxScroll));
      const nextIdx = Math.round(ratio * Math.max(0, kpis.length - 1));
      setActiveIndex(nextIdx);
    };

    updateMetrics(false);
    const ro = new ResizeObserver(() => updateMetrics(true));
    ro.observe(el);
    return () => ro.disconnect();
  }, [kpis.length]);

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 6) return;
    const ratio = Math.min(1, Math.max(0, el.scrollLeft / maxScroll));
    setActiveIndex(Math.round(ratio * Math.max(0, kpis.length - 1)));
  };

  if (kpis.length === 0) return null;

  return (
    <div className={className}>
      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory no-scrollbar"
      >
        {kpis.map((kpi) => {
          const valColorClass =
            kpi.sentiment === 'positive'
              ? 'text-[var(--success)]'
              : kpi.sentiment === 'negative'
                ? 'text-[var(--destructive)]'
                : 'text-[var(--text-primary)]';

          return (
            <Card
              key={kpi.id}
              className="min-w-[46%] sm:min-w-[31%] flex-1 shrink-0 snap-start px-3.5 py-3 flex flex-col justify-between gap-1"
            >
              <div className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
                {kpi.label}
              </div>
              <div
                className={cn('text-lg sm:text-xl font-bold tabular-nums leading-tight', valColorClass)}
                aria-label={kpi.ariaLabel}
              >
                {kpi.value}
              </div>
              {kpi.subtext ? (
                <div className="text-[11px] text-[var(--text-muted)] truncate tabular-nums">
                  {kpi.subtext}
                </div>
              ) : null}
            </Card>
          );
        })}
      </div>

      {hasOverflow && kpis.length > 1 ? (
        <div className="flex items-center justify-center gap-1.5 mt-2" aria-hidden="true">
          {kpis.map((kpi, idx) => (
            <span
              key={kpi.id}
              className={cn(
                'h-1.5 rounded-full transition-all duration-200',
                idx === activeIndex
                  ? 'w-3.5 bg-[var(--text-primary)]'
                  : 'w-1.5 bg-[var(--border-strong)]/45',
              )}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
