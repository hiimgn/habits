import { useId, useMemo } from 'react';
import { Area, CartesianGrid, ComposedChart, ReferenceLine, XAxis, YAxis } from 'recharts';
import {
  Card,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import { formatMeasureNumber, type MeasureChartPoint } from '@/lib/weightStats';

interface MeasureLineChartProps {
  points: readonly MeasureChartPoint[];
  xAxisTicks?: readonly string[];
  hasData: boolean;
  seriesLabel: string;
  unit?: string;
  emptyText?: string;
  valueFormatter?: (value: number) => string;
  yAxisTickFormatter?: (value: number) => string;
  yDomainOverride?: [number, number];
  yTicksOverride?: number[];
  referenceLines?: readonly number[];
  height?: number;
}

/**
 * Reusable measurement line chart built on shadcn ChartContainer & Recharts.
 * Uses `--chart-line` with subtle area fill, connects across empty gaps,
 * renders visible points (including single-point dots), and displays interactive tooltips.
 */
export function MeasureLineChart({
  points,
  xAxisTicks,
  hasData,
  seriesLabel,
  unit = '',
  emptyText,
  valueFormatter,
  yAxisTickFormatter,
  yDomainOverride,
  yTicksOverride,
  referenceLines,
  height = 200,
}: MeasureLineChartProps) {
  const { lang, t } = useI18n();
  const gradientId = useId().replace(/:/g, '');

  const chartConfig = useMemo<ChartConfig>(
    () => ({
      value: {
        label: seriesLabel,
        color: 'var(--chart-line)',
      },
    }),
    [seriesLabel],
  );

  const pointByKey = useMemo(() => {
    const map = new Map<string, MeasureChartPoint>();
    for (const p of points) {
      map.set(p.key, p);
    }
    return map;
  }, [points]);

  const { nonNullCount, autoYDomain } = useMemo(() => {
    let minVal = Infinity;
    let maxVal = -Infinity;
    let count = 0;
    for (const p of points) {
      if (p.value !== null && Number.isFinite(p.value)) {
        count += 1;
        if (p.value < minVal) minVal = p.value;
        if (p.value > maxVal) maxVal = p.value;
      }
    }
    if (count === 0) {
      return { nonNullCount: 0, autoYDomain: [0, 100] as [number, number] };
    }
    const span = maxVal - minVal;
    const pad = span < 1e-6 ? 1 : Math.max(0.5, span * 0.2);
    const low = Math.max(0, Math.floor((minVal - pad) * 10) / 10);
    const high = Math.ceil((maxVal + pad) * 10) / 10;
    return {
      nonNullCount: count,
      autoYDomain: [low, high > low ? high : low + 1] as [number, number],
    };
  }, [points]);

  if (!hasData || nonNullCount === 0) {
    return (
      <Card className="p-4 flex items-center justify-center min-h-[200px]">
        <p className="text-xs font-medium text-[var(--text-muted)]">
          {emptyText || t('weightChartEmpty')}
        </p>
      </Card>
    );
  }

  const singleDot = nonNullCount === 1;
  const formatVal = (val: number) => {
    if (valueFormatter) return valueFormatter(val);
    const num = formatMeasureNumber(val, lang, 1);
    return unit ? `${num} ${unit}` : num;
  };
  const formatYAxis = (val: number) => {
    if (yAxisTickFormatter) return yAxisTickFormatter(val);
    return formatMeasureNumber(val, lang, 1);
  };

  return (
    <Card className="p-3 sm:p-4">
      <ChartContainer config={chartConfig} height={height}>
        <ComposedChart
          data={[...points]}
          margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
          accessibilityLayer
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-line)" stopOpacity={0.18} />
              <stop offset="100%" stopColor="var(--chart-line)" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="var(--border-subtle)"
            strokeOpacity={0.65}
            strokeDasharray="3 3"
          />
          {referenceLines?.map((val) => (
            <ReferenceLine
              key={`ref-${val}`}
              y={val}
              stroke="var(--border-subtle)"
              strokeOpacity={0.6}
              strokeDasharray="3 3"
            />
          ))}
          <XAxis
            dataKey="key"
            ticks={xAxisTicks && xAxisTicks.length > 0 ? [...xAxisTicks] : undefined}
            tickFormatter={(key) => pointByKey.get(String(key))?.label ?? String(key)}
            axisLine={false}
            tickLine={false}
            tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
            dy={4}
          />
          <YAxis
            width={40}
            axisLine={false}
            tickLine={false}
            tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
            domain={yDomainOverride ?? autoYDomain}
            ticks={yTicksOverride}
            tickFormatter={(v) => formatYAxis(Number(v))}
          />
          <ChartTooltip
            cursor={{ stroke: 'var(--border-strong)', strokeWidth: 1, strokeDasharray: '3 3' }}
            content={({ active, payload, label }) => (
              <ChartTooltipContent
                active={active}
                payload={payload}
                label={label}
                config={chartConfig}
                labelFormatter={(_, items) => {
                  const row = items[0]?.payload as MeasureChartPoint | undefined;
                  return row?.tooltipLabel || String(label ?? '');
                }}
                valueFormatter={(v) => formatVal(v)}
              />
            )}
          />
          <Area
            type="monotone"
            dataKey="value"
            name={seriesLabel}
            stroke="var(--chart-line)"
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            dot={
              singleDot
                ? { r: 4.5, fill: 'var(--chart-line)', stroke: 'var(--card)', strokeWidth: 1.5 }
                : { r: 2.5, fill: 'var(--chart-line)', strokeWidth: 0 }
            }
            activeDot={{ r: 5, fill: 'var(--chart-line)', stroke: 'var(--card)', strokeWidth: 2 }}
            connectNulls
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartContainer>
    </Card>
  );
}
