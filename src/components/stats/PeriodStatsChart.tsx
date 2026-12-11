import { useId, useMemo } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '@/components/app';
import {
  Card,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import { formatStatNumber, type ChartVisualKind, type StatsChartPoint } from '@/lib/stats';

interface PeriodStatsChartProps {
  chartKind: ChartVisualKind;
  hasChartData: boolean;
  chartPoints: StatsChartPoint[];
  xAxisTicks: string[];
  yAxisDomain?: [number, number];
  yAxisTicks?: number[];
  goalLineValue: number | null;
  hasPreviousData: boolean;
  hasComparisonPeriod: boolean;
  unitSuffix: string;
  valueFormatter?: (v: number) => string;
  connectNulls?: boolean;
  height?: number;
}

/**
 * Shared Recharts chart card used inside both HabitDetailSheet "Thống kê" tab
 * and the top-level StatsView. Strict monochrome + semantic tokens (`--chart-line`, `--chart-previous`).
 */
export function PeriodStatsChart({
  chartKind,
  hasChartData,
  chartPoints,
  xAxisTicks,
  yAxisDomain,
  yAxisTicks,
  goalLineValue,
  hasPreviousData,
  hasComparisonPeriod,
  unitSuffix,
  valueFormatter,
  connectNulls = false,
  height = 190,
}: PeriodStatsChartProps) {
  const { t } = useI18n();
  const baseGradientId = useId().replace(/:/g, '');
  const gradientId = `${baseGradientId}-curr`;
  const prevGradientId = `${baseGradientId}-prev`;

  const chartConfig = useMemo<ChartConfig>(
    () => ({
      current: {
        label: t('statsCurrentPeriodLegend'),
        color: 'var(--chart-line)',
      },
      previous: {
        label: t('statsPrevPeriodLegend'),
        color: 'var(--chart-previous)',
      },
    }),
    [t],
  );

  if (chartKind === 'none') {
    return null;
  }

  if (!hasChartData) {
    return (
      <div className="py-5">
        <EmptyState compact description={t('statsNoDataYet')} />
      </div>
    );
  }

  const currentNonNullCount = chartPoints.reduce(
    (cnt, p) => (p.current !== null && Number.isFinite(p.current) ? cnt + 1 : cnt),
    0,
  );
  const showSingleCurrentDot = currentNonNullCount === 1;

  const formatTooltipVal = (val: number) => {
    if (valueFormatter) return valueFormatter(val);
    const num = formatStatNumber(val);
    return unitSuffix ? `${num} ${unitSuffix}` : num;
  };

  return (
    <Card className="p-3.5 sm:p-4">
      {/* Legend & prior period status */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 text-[11px] text-[var(--text-secondary)]">
        <div className="flex items-center gap-3.5">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
            {chartKind === 'bar' ? (
              <span
                className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                style={{ backgroundColor: 'var(--chart-line)' }}
              />
            ) : (
              <span
                className="w-3.5 h-[2px] rounded-full shrink-0"
                style={{ backgroundColor: 'var(--chart-line)' }}
              />
            )}
            <span>{t('statsCurrentPeriodLegend')}</span>
          </span>

          {hasComparisonPeriod && hasPreviousData ? (
            <span className="inline-flex items-center gap-1.5">
              {chartKind === 'bar' ? (
                <span
                  className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                  style={{ backgroundColor: 'var(--chart-previous)' }}
                />
              ) : (
                <span
                  className="w-3.5 h-[2px] rounded-full shrink-0 opacity-75"
                  style={{ backgroundColor: 'var(--chart-previous)' }}
                />
              )}
              <span>{t('statsPrevPeriodLegend')}</span>
            </span>
          ) : null}
        </div>

        {hasComparisonPeriod && !hasPreviousData ? (
          <span className="text-[11px] text-[var(--text-muted)]">
            {t('statsNoPrevData')}
          </span>
        ) : null}
      </div>

      <ChartContainer config={chartConfig} height={height}>
        {chartKind === 'bar' ? (
          <BarChart
            data={chartPoints}
            margin={{ top: 8, right: 6, left: -8, bottom: 0 }}
            barGap={3}
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--border-subtle)"
              strokeOpacity={0.65}
              strokeDasharray="3 3"
            />
            <XAxis
              dataKey="label"
              ticks={xAxisTicks.length > 0 ? xAxisTicks : undefined}
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              dy={4}
            />
            <YAxis
              width={36}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
              tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              domain={yAxisDomain ?? [0, 'auto']}
              ticks={yAxisTicks}
            />
            {goalLineValue !== null && goalLineValue > 0 ? (
              <ReferenceLine
                y={goalLineValue}
                stroke="var(--chart-previous)"
                strokeDasharray="4 4"
                strokeWidth={1.25}
                label={{
                  value: t('statsGoalLineLabel'),
                  position: 'insideTopRight',
                  fill: 'var(--text-muted)',
                  fontSize: 10,
                }}
              />
            ) : null}
            <ChartTooltip
              cursor={{ fill: 'var(--foreground)', fillOpacity: 0.05 }}
              content={({ active, payload, label }) => (
                <ChartTooltipContent
                  active={active}
                  payload={payload}
                  label={label}
                  config={chartConfig}
                  labelFormatter={(_, items) => {
                    const row = items[0]?.payload as StatsChartPoint | undefined;
                    return row?.tooltipLabel || String(label ?? '');
                  }}
                  valueFormatter={(v) => formatTooltipVal(v)}
                />
              )}
            />
            <Bar
              dataKey="current"
              name={t('statsCurrentPeriodLegend')}
              fill="var(--chart-line)"
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              isAnimationActive={false}
            />
            {hasPreviousData ? (
              <Bar
                dataKey="previous"
                name={t('statsPrevPeriodLegend')}
                fill="var(--chart-previous)"
                radius={[4, 4, 0, 0]}
                maxBarSize={24}
                isAnimationActive={false}
              />
            ) : null}
          </BarChart>
        ) : (
          <ComposedChart
            data={chartPoints}
            margin={{ top: 10, right: 8, left: -8, bottom: 0 }}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-line)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--chart-line)" stopOpacity={0.01} />
              </linearGradient>
              <linearGradient id={prevGradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-previous)" stopOpacity={0.14} />
                <stop offset="100%" stopColor="var(--chart-previous)" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="var(--border-subtle)"
              strokeOpacity={0.65}
              strokeDasharray="3 3"
            />
            <XAxis
              dataKey="label"
              ticks={xAxisTicks.length > 0 ? xAxisTicks : undefined}
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              dy={4}
            />
            <YAxis
              width={36}
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              domain={yAxisDomain ?? ['auto', 'auto']}
              ticks={yAxisTicks}
              tickFormatter={(v) => formatStatNumber(Number(v), 1)}
            />
            {goalLineValue !== null ? (
              <ReferenceLine
                y={goalLineValue}
                stroke="var(--text-muted)"
                strokeDasharray="4 4"
                strokeWidth={1.25}
                label={{
                  value: t('statsGoalLineLabel'),
                  position: 'insideTopRight',
                  fill: 'var(--text-muted)',
                  fontSize: 10,
                }}
              />
            ) : null}
            <ChartTooltip
              cursor={{ stroke: 'var(--border-strong)', strokeWidth: 1, strokeDasharray: '3 3' }}
              content={({ active, payload, label }) => (
                <ChartTooltipContent
                  active={active}
                  payload={payload}
                  label={label}
                  config={chartConfig}
                  labelFormatter={(_, items) => {
                    const row = items[0]?.payload as StatsChartPoint | undefined;
                    return row?.tooltipLabel || String(label ?? '');
                  }}
                  valueFormatter={(v) => formatTooltipVal(v)}
                />
              )}
            />
            {hasPreviousData ? (
              <Area
                type="monotone"
                dataKey="previous"
                name={t('statsPrevPeriodLegend')}
                stroke="var(--chart-previous)"
                strokeOpacity={0.7}
                strokeWidth={1.5}
                fill={`url(#${prevGradientId})`}
                dot={false}
                activeDot={{ r: 3.5, fill: 'var(--chart-previous)', strokeWidth: 0 }}
                connectNulls={connectNulls}
                isAnimationActive={false}
              />
            ) : null}
            <Area
              type="monotone"
              dataKey="current"
              name={t('statsCurrentPeriodLegend')}
              stroke="var(--chart-line)"
              strokeWidth={2}
              fill={`url(#${gradientId})`}
              dot={
                showSingleCurrentDot
                  ? { r: 3.5, fill: 'var(--chart-line)', strokeWidth: 0 }
                  : false
              }
              activeDot={{ r: 4, fill: 'var(--chart-line)', stroke: 'var(--card)', strokeWidth: 1.5 }}
              connectNulls={connectNulls}
              isAnimationActive={false}
            />
          </ComposedChart>
        )}
      </ChartContainer>
    </Card>
  );
}
