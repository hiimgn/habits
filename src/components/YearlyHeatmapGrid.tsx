import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  recordLayoutEffectSetState,
  recordResizeObserverCallback,
} from '@/lib/layoutDebug';
import { hasHeatmapMetricsChanged } from '@/lib/layoutStability';

export interface YearHeatmapCell {
  dateKey: string;
  inYear: boolean;
}

interface YearlyHeatmapGridProps {
  columns: YearHeatmapCell[][];
  renderCell: (cell: YearHeatmapCell, radiusClass: string) => ReactNode;
}

interface FullWidthGridMetrics {
  containerWidthCss: number;
  cellCss: number;
  gapCss: number;
}

function computeFullWidthMetrics(
  containerWidthCss: number,
  colCount: number,
): FullWidthGridMetrics {
  if (containerWidthCss <= 0 || colCount <= 0) {
    return { containerWidthCss: 0, cellCss: 0, gapCss: 1 };
  }

  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const widthPhys = containerWidthCss * dpr;
  const pitchPhys = widthPhys / colCount;

  let gapPhys = 1;
  if (pitchPhys >= 22) {
    gapPhys = Math.max(3, Math.round(pitchPhys * 0.18));
  } else if (pitchPhys >= 14) {
    gapPhys = 3;
  } else if (pitchPhys >= 9) {
    gapPhys = 2;
  }

  const gapCss = gapPhys / dpr;
  const cellCss = Math.max(2, (containerWidthCss - (colCount - 1) * gapCss) / colCount);

  return {
    containerWidthCss,
    cellCss,
    gapCss,
  };
}

export function YearlyHeatmapGrid({ columns, renderCell }: YearlyHeatmapGridProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const colCount = columns.length;
  const rowCount = columns[0]?.length || 7;

  const [metrics, setMetrics] = useState<FullWidthGridMetrics>({
    containerWidthCss: 0,
    cellCss: 0,
    gapCss: 1,
  });

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = (fromObserver = false) => {
      if (fromObserver) {
        recordResizeObserverCallback('YearlyHeatmapGrid');
      }
      const width = el.getBoundingClientRect().width || el.clientWidth;
      const next = computeFullWidthMetrics(width, colCount);
      setMetrics((prev) => {
        if (!hasHeatmapMetricsChanged(prev, next)) {
          return prev;
        }
        recordLayoutEffectSetState('YearlyHeatmapGrid:metrics');
        return next;
      });
    };

    update(false);

    if (typeof ResizeObserver === 'undefined') {
      const onResize = () => update(false);
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }

    const observer = new ResizeObserver(() => update(true));
    observer.observe(el);
    return () => observer.disconnect();
  }, [colCount]);

  const flatCells = useMemo(() => columns.flat(), [columns]);
  const radiusClass = metrics.cellCss > 7 ? 'rounded-[2px]' : 'rounded-[1px]';

  return (
    <div ref={containerRef} className="w-full">
      <div
        className="grid grid-flow-col w-full"
        style={{
          gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
          gridTemplateRows:
            metrics.cellCss > 0
              ? `repeat(${rowCount}, ${metrics.cellCss}px)`
              : `repeat(${rowCount}, minmax(0, 1fr))`,
          gap: `${metrics.gapCss}px`,
        }}
      >
        {flatCells.map((cell) => renderCell(cell, radiusClass))}
      </div>
    </div>
  );
}
