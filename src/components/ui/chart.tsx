import type { CSSProperties, ReactElement, ReactNode } from 'react';
import { ResponsiveContainer, Tooltip } from 'recharts';
import { cn } from '@/lib/utils';

export type ChartConfig = Record<
  string,
  {
    label?: string;
    color?: string;
  }
>;

interface ChartContainerProps {
  config: ChartConfig;
  height?: number;
  className?: string;
  children: ReactElement;
}

/**
 * shadcn-style Recharts wrapper injecting series CSS variables and constraining
 * ResponsiveContainer dimensions cleanly inside mobile sheets and desktop views.
 */
export function ChartContainer({
  config,
  height = 190,
  className,
  children,
}: ChartContainerProps) {
  const styleVars: Record<string, string> = {};
  for (const [key, item] of Object.entries(config)) {
    if (item.color) {
      styleVars[`--color-${key}`] = item.color;
    }
  }

  return (
    <div
      style={styleVars as CSSProperties}
      className={cn('w-full select-none', className)}
    >
      <ResponsiveContainer width="100%" height={height} minWidth={0}>
        {children}
      </ResponsiveContainer>
    </div>
  );
}

export const ChartTooltip = Tooltip;

export interface ChartTooltipPayloadItem {
  dataKey?: string | number | ((obj: never) => unknown);
  name?: string | number;
  value?: number | string | readonly (string | number)[] | null;
  color?: string;
  payload?: Record<string, unknown>;
}

interface ChartTooltipContentProps {
  active?: boolean;
  payload?: readonly ChartTooltipPayloadItem[];
  label?: string | number;
  config: ChartConfig;
  labelFormatter?: (label: string | number | undefined, payload: readonly ChartTooltipPayloadItem[]) => ReactNode;
  valueFormatter?: (value: number, dataKey: string) => ReactNode;
}

export function ChartTooltipContent({
  active,
  payload,
  label,
  config,
  labelFormatter,
  valueFormatter,
}: ChartTooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;

  const visibleItems = payload.filter((item) => {
    const scalar = Array.isArray(item.value) ? item.value[0] : item.value;
    return scalar !== null && scalar !== undefined && Number.isFinite(Number(scalar));
  });
  if (visibleItems.length === 0) return null;

  const header = labelFormatter ? labelFormatter(label, visibleItems) : label;

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--popover)] text-[var(--popover-foreground)] px-3 py-2 shadow-lg text-xs tabular-nums min-w-[132px]">
      {header ? (
        <div className="font-semibold text-[var(--text-primary)] mb-1.5 border-b border-[var(--border-subtle)] pb-1">
          {header}
        </div>
      ) : null}
      <div className="space-y-1">
        {visibleItems.map((item) => {
          const rawDataKey = typeof item.dataKey === 'function' ? undefined : item.dataKey;
          const key = String(rawDataKey ?? item.name ?? 'value');
          const cfg = config[key];
          const numVal = Number(Array.isArray(item.value) ? item.value[0] : item.value);
          const indicatorColor = cfg?.color || item.color || 'var(--chart-line)';
          return (
            <div key={key} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                <span
                  className="inline-block w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: indicatorColor }}
                />
                <span>{cfg?.label ?? item.name ?? key}</span>
              </span>
              <span className="font-semibold text-[var(--text-primary)]">
                {valueFormatter ? valueFormatter(numVal, key) : String(item.value)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
