import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  Flame,
  HeartPulse,
  Share,
} from 'lucide-react';
import {
  AppSheet,
  Chip,
  ChipBadge,
  ChipScroller,
  EmptyState,
  IconButton,
  SegmentedControl,
} from '@/components/app';
import { HabitStatsPanel, KpiCardStrip, PeriodStatsChart } from '@/components/stats';
import { Button, Card } from '@/components/ui';
import {
  computeHealthPeriodSummary,
  formatSingleWorkoutSummary,
} from '@/integrations/healthConnectEngine';
import type { HealthConnectCache } from '@/integrations/types';
import {
  addDays,
  formatDateDMY,
  formatHoursCompact,
  hasFractionalMinutes,
  isHoursUnit,
  parseDateKey,
} from '@/lib/date';
import { displayHabitName, useI18n } from '@/lib/i18n';
import {
  computeHabitPeriodStats,
  computeOverviewPeriodStats,
  formatStatNumber,
  type StatsChartPoint,
  type StatsKpiItem,
  type StatsPeriod,
} from '@/lib/stats';
import { getActiveHabits } from '@/lib/utils';
import type { Habit, HabitEntry } from '@/types/habit';

interface StatsViewProps {
  open: boolean;
  habits: Habit[];
  entries: HabitEntry[];
  todayKey: string;
  dayRolloverHour?: number;
  nowMs?: number;
  healthCache?: HealthConnectCache | null;
  healthConnected?: boolean;
  onClose: () => void;
  onSelectHabit: (habit: Habit) => void;
  onCellQuickToggle?: (habit: Habit, dateKey: string) => void;
  onShowToast: (msg: string) => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Global "Báo cáo thói quen" sheet using the unified stats calculation engine
 * and shared Recharts components across Overview and per-habit inspection.
 */
export function StatsView({
  open,
  habits,
  entries,
  todayKey,
  dayRolloverHour = 0,
  nowMs,
  healthCache,
  healthConnected = false,
  onClose,
  onSelectHabit,
  onShowToast,
}: StatsViewProps) {
  const { lang, t } = useI18n();
  const [period, setPeriod] = useState<StatsPeriod>('month');
  const [anchorDateKey, setAnchorDateKey] = useState(todayKey);
  const [selectedHabitId, setSelectedHabitId] = useState<string>('all');
  const [allStreaksOpen, setAllStreaksOpen] = useState(false);

  const activeHabits = useMemo(() => getActiveHabits(habits, 'habits'), [habits]);

  const selectedHabit = useMemo(
    () =>
      selectedHabitId === 'all'
        ? null
        : activeHabits.find((h) => h.id === selectedHabitId) ?? null,
    [activeHabits, selectedHabitId],
  );

  useEffect(() => {
    if (selectedHabitId !== 'all' && !selectedHabit) {
      setSelectedHabitId('all');
    }
  }, [selectedHabitId, selectedHabit]);

  useEffect(() => {
    if (open) {
      setAnchorDateKey(todayKey);
      setAllStreaksOpen(false);
    }
  }, [open, todayKey]);

  const overviewStats = useMemo(
    () =>
      computeOverviewPeriodStats(activeHabits, entries, {
        period,
        anchorKey: anchorDateKey,
        todayKey,
        dayRolloverHour,
        nowMs,
        lang,
      }),
    [activeHabits, entries, period, anchorDateKey, todayKey, dayRolloverHour, nowMs, lang],
  );

  const healthSummary = useMemo(
    () =>
      computeHealthPeriodSummary(
        healthCache,
        overviewStats.bounds.startKey,
        overviewStats.bounds.fullEndKey,
      ),
    [healthCache, overviewStats.bounds.startKey, overviewStats.bounds.fullEndKey],
  );

  const formatMinutesCompact = (totalMinutes: number | null): string => {
    if (totalMinutes === null || totalMinutes <= 0) return '—';
    const h = Math.floor(totalMinutes / 60);
    const m = Math.round(totalMinutes % 60);
    if (lang === 'vi') {
      if (h > 0 && m > 0) return `${h}g ${m}p`;
      if (h > 0) return `${h}g`;
      return `${m}p`;
    }
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
  };

  const singleHabitStats = useMemo(
    () =>
      selectedHabit
        ? computeHabitPeriodStats(selectedHabit, entries, {
            period,
            anchorKey: anchorDateKey,
            todayKey,
            dayRolloverHour,
            nowMs,
            lang,
          })
        : null,
    [selectedHabit, entries, period, anchorDateKey, todayKey, dayRolloverHour, nowMs, lang],
  );

  const selectedResetHistory = useMemo(
    () =>
      selectedHabit && selectedHabit.type === 'quit'
        ? entries
            .filter(
              (e) =>
                !e.deletedAt &&
                e.habitId === selectedHabit.id &&
                e.kind === 'reset',
            )
            .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
        : [],
    [entries, selectedHabit],
  );

  const shiftPeriod = (delta: number) => {
    if (period === 'day') {
      setAnchorDateKey(addDays(anchorDateKey, delta));
    } else if (period === 'week') {
      setAnchorDateKey(addDays(anchorDateKey, delta * 7));
    } else if (period === 'month') {
      const dt = parseDateKey(anchorDateKey);
      const shifted = new Date(dt.getFullYear(), dt.getMonth() + delta, 1, 12, 0, 0, 0);
      setAnchorDateKey(
        `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}-01`,
      );
    } else if (period === 'year') {
      const dt = parseDateKey(anchorDateKey);
      setAnchorDateKey(`${dt.getFullYear() + delta}-01-01`);
    }
  };

  // Export Canvas PNG reflecting the current theme tokens and active chart view
  const handleSaveImage = () => {
    const activeStats = singleHabitStats ?? overviewStats;
    const isSingle = Boolean(singleHabitStats && selectedHabit);
    const points: StatsChartPoint[] = activeStats.chartPoints;
    const kpis: StatsKpiItem[] = activeStats.kpis;
    const chartKind = activeStats.chartKind;
    const hasChart = chartKind !== 'none' && activeStats.hasChartData;
    const overviewRows = !isSingle ? overviewStats.habitRows.slice(0, 6) : [];

    const width = 780;
    const padX = 36;
    const chartBoxH = chartKind === 'none' ? 0 : hasChart ? 230 : 96;
    const kpiBoxH = kpis.length > 0 ? 104 : 0;
    const rowsBoxH = overviewRows.length > 0 ? 40 + overviewRows.length * 36 : 0;
    const height =
      170 +
      (chartKind === 'none' ? 0 : chartBoxH + 20) +
      (kpiBoxH > 0 ? kpiBoxH + 20 : 0) +
      rowsBoxH +
      28;

    const dpr = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const bodyStyles = getComputedStyle(document.body);
    const colorProbe = document.createElement('span');
    colorProbe.style.display = 'none';
    document.body.appendChild(colorProbe);

    let bgApp = '#0a0a0a';
    let cardBg = '#171717';
    let borderSubtle = 'rgba(255, 255, 255, 0.1)';
    let textPrimary = '#fafafa';
    let textSecondary = '#d4d4d4';
    let textMuted = '#a1a1a1';
    let chartLine = '#60a5fa';
    let chartPrevious = '#8a8a8a';
    let successColor = '#4ade80';
    let destructiveColor = '#e56458';

    try {
      const resolveCssColor = (cssVar: string, fallback: string) => {
        colorProbe.style.color = '';
        colorProbe.style.color = `var(${cssVar})`;
        const computed = getComputedStyle(colorProbe).color.trim();
        return computed || fallback;
      };

      bgApp = resolveCssColor('--bg-app', bodyStyles.backgroundColor || '#0a0a0a');
      cardBg = resolveCssColor('--card', '#171717');
      borderSubtle = resolveCssColor('--border-subtle', 'rgba(255, 255, 255, 0.1)');
      textPrimary = resolveCssColor('--text-primary', bodyStyles.color || '#fafafa');
      textSecondary = resolveCssColor('--text-secondary', '#d4d4d4');
      textMuted = resolveCssColor('--text-muted', '#a1a1a1');
      chartLine = resolveCssColor('--chart-line', textPrimary);
      chartPrevious = resolveCssColor('--chart-previous', '#8a8a8a');
      successColor = resolveCssColor('--success', '#4ade80');
      destructiveColor = resolveCssColor('--destructive', '#e56458');
    } finally {
      colorProbe.remove();
    }

    // Background
    ctx.fillStyle = bgApp;
    ctx.fillRect(0, 0, width, height);

    // Header
    const titleStr = isSingle && selectedHabit
      ? `${displayHabitName(selectedHabit.name, lang)} · ${activeStats.bounds.label}`
      : `${t('reportTitle')} · ${activeStats.bounds.label}`;
    ctx.fillStyle = textPrimary;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(titleStr, padX, 46);

    ctx.fillStyle = textMuted;
    ctx.font = '13px sans-serif';
    ctx.fillText(todayKey, padX, 68);

    // Headline + Delta
    const headlineUnit =
      isSingle && singleHabitStats?.headlineUnit ? ` ${singleHabitStats.headlineUnit}` : '';
    ctx.fillStyle = textPrimary;
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(`${activeStats.headlineValue}${headlineUnit}`, padX, 114);

    const deltaText =
      activeStats.period === 'day'
        ? activeStats.dayReferenceText || ''
        : activeStats.comparison.formattedText || '';
    if (deltaText) {
      const sent =
        activeStats.period === 'day' ? 'neutral' : activeStats.comparison.sentiment;
      ctx.fillStyle =
        sent === 'positive'
          ? successColor
          : sent === 'negative'
            ? destructiveColor
            : textMuted;
      ctx.font = '600 13px sans-serif';
      ctx.fillText(deltaText, padX, 138);
    }

    let cursorY = 160;

    // Chart Box
    if (chartKind !== 'none') {
      const cardW = width - padX * 2;
      drawRoundedRect(ctx, padX, cursorY, cardW, chartBoxH, 16);
      ctx.fillStyle = cardBg;
      ctx.fill();
      ctx.strokeStyle = borderSubtle;
      ctx.lineWidth = 1;
      ctx.stroke();

      if (!hasChart) {
        ctx.fillStyle = textMuted;
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(t('statsNoDataYet'), width / 2, cursorY + chartBoxH / 2 + 5);
        ctx.textAlign = 'left';
      } else {
        // Legend
        let legendX = padX + 18;
        const legendY = cursorY + 24;
        ctx.fillStyle = chartLine;
        if (chartKind === 'bar') {
          ctx.fillRect(legendX, legendY - 8, 10, 10);
        } else {
          ctx.fillRect(legendX, legendY - 4, 16, 2);
        }
        legendX += 22;
        ctx.fillStyle = textPrimary;
        ctx.font = '600 12px sans-serif';
        ctx.fillText(t('statsCurrentPeriodLegend'), legendX, legendY);
        legendX += ctx.measureText(t('statsCurrentPeriodLegend')).width + 20;

        if (activeStats.comparison.hasComparisonPeriod) {
          if (activeStats.comparison.hasPreviousData) {
            ctx.save();
            ctx.strokeStyle = chartPrevious;
            ctx.fillStyle = chartPrevious;
            if (chartKind === 'bar') {
              ctx.fillRect(legendX, legendY - 8, 10, 10);
            } else {
              ctx.globalAlpha = 0.75;
              ctx.fillRect(legendX, legendY - 4, 16, 2);
            }
            ctx.restore();
            legendX += 22;
            ctx.fillStyle = textSecondary;
            ctx.font = '12px sans-serif';
            ctx.fillText(t('statsPrevPeriodLegend'), legendX, legendY);
          } else {
            ctx.fillStyle = textMuted;
            ctx.font = '12px sans-serif';
            ctx.fillText(t('statsNoPrevData'), legendX, legendY);
          }
        }

        // Plot bounds
        const plotX = padX + 48;
        const plotY = cursorY + 42;
        const plotW = cardW - 70;
        const plotH = chartBoxH - 76;

        const allVals: number[] = [];
        for (const p of points) {
          if (p.current !== null && Number.isFinite(p.current)) allVals.push(p.current);
          if (p.previous !== null && Number.isFinite(p.previous)) allVals.push(p.previous);
        }
        const goalVal = isSingle ? singleHabitStats?.goalLineValue ?? null : null;
        if (goalVal !== null) allVals.push(goalVal);

        const yDomain = isSingle ? singleHabitStats?.yAxisDomain : undefined;
        const minY = yDomain
          ? yDomain[0]
          : chartKind === 'bar'
            ? 0
            : Math.min(0, ...(allVals.length > 0 ? allVals : [0]));
        let maxY = yDomain
          ? yDomain[1]
          : Math.max(...(allVals.length > 0 ? allVals : [1]), 1);
        if (maxY <= minY) maxY = minY + 1;

        const valToY = (v: number) => plotY + plotH - ((v - minY) / (maxY - minY)) * plotH;

        // Horizontal grid & Y labels
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = borderSubtle;
        ctx.lineWidth = 1;
        ctx.fillStyle = textMuted;
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'right';
        for (let step = 0; step <= 3; step += 1) {
          const frac = step / 3;
          const yVal = minY + (maxY - minY) * frac;
          const py = valToY(yVal);
          ctx.beginPath();
          ctx.moveTo(plotX, py);
          ctx.lineTo(plotX + plotW, py);
          ctx.stroke();
          ctx.fillText(formatStatNumber(yVal, 1), plotX - 8, py + 4);
        }
        ctx.restore();
        ctx.textAlign = 'left';

        // Goal reference line
        if (goalVal !== null) {
          const gy = valToY(goalVal);
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = textMuted;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(plotX, gy);
          ctx.lineTo(plotX + plotW, gy);
          ctx.stroke();
          ctx.fillStyle = textMuted;
          ctx.font = '11px sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(t('statsGoalLineLabel'), plotX + plotW, gy - 5);
          ctx.restore();
          ctx.textAlign = 'left';
        }

        if (chartKind === 'bar' && points.length > 0) {
          const groupW = plotW / points.length;
          const hasPrev = activeStats.comparison.hasPreviousData;
          const barW = Math.min(22, hasPrev ? groupW * 0.34 : groupW * 0.55);
          points.forEach((p, idx) => {
            const centerX = plotX + (idx + 0.5) * groupW;
            if (p.current !== null && p.current > 0) {
              const barH = Math.max(2, plotY + plotH - valToY(p.current));
              const bx = hasPrev ? centerX - barW - 2 : centerX - barW / 2;
              drawRoundedRect(ctx, bx, plotY + plotH - barH, barW, barH, 4);
              ctx.fillStyle = chartLine;
              ctx.fill();
            }
            if (hasPrev && p.previous !== null && p.previous > 0) {
              const barH = Math.max(2, plotY + plotH - valToY(p.previous));
              const bx = centerX + 2;
              drawRoundedRect(ctx, bx, plotY + plotH - barH, barW, barH, 4);
              ctx.fillStyle = chartPrevious;
              ctx.fill();
            }
          });
        } else if (chartKind === 'line' && points.length > 0) {
          const xForIdx = (idx: number) =>
            points.length === 1
              ? plotX + plotW / 2
              : plotX + (idx / (points.length - 1)) * plotW;

          const drawSeries = (
            key: 'previous' | 'current',
            strokeColor: string,
            mutedSeries: boolean,
            fillArea: boolean,
          ) => {
            const coords = points
              .map((p, idx) => {
                const v = p[key];
                return v !== null && Number.isFinite(v)
                  ? { x: xForIdx(idx), y: valToY(v) }
                  : null;
              })
              .filter((c): c is { x: number; y: number } => c !== null);

            if (coords.length === 0) return;

            if (fillArea && coords.length > 1) {
              ctx.save();
              ctx.globalAlpha = mutedSeries ? 0.08 : 0.14;
              ctx.fillStyle = strokeColor;
              ctx.beginPath();
              ctx.moveTo(coords[0].x, plotY + plotH);
              for (const c of coords) ctx.lineTo(c.x, c.y);
              ctx.lineTo(coords[coords.length - 1].x, plotY + plotH);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }

            if (coords.length === 1) {
              ctx.save();
              if (mutedSeries) ctx.globalAlpha = 0.7;
              ctx.fillStyle = strokeColor;
              ctx.beginPath();
              ctx.arc(coords[0].x, coords[0].y, mutedSeries ? 3.5 : 4, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
              return;
            }

            ctx.save();
            if (mutedSeries) ctx.globalAlpha = 0.7;
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = mutedSeries ? 1.5 : 2.25;
            ctx.beginPath();
            ctx.moveTo(coords[0].x, coords[0].y);
            for (let i = 1; i < coords.length; i += 1) {
              ctx.lineTo(coords[i].x, coords[i].y);
            }
            ctx.stroke();
            ctx.restore();
          };

          if (activeStats.comparison.hasPreviousData) {
            drawSeries('previous', chartPrevious, true, true);
          }
          drawSeries('current', chartLine, false, true);
        }

        // X-axis tick labels
        const xSet = new Set(activeStats.xAxisTicks);
        ctx.fillStyle = textMuted;
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'center';
        points.forEach((p, idx) => {
          if (xSet.size > 0 && !xSet.has(p.label)) return;
          const x =
            chartKind === 'bar'
              ? plotX + ((idx + 0.5) / Math.max(1, points.length)) * plotW
              : points.length === 1
                ? plotX + plotW / 2
                : plotX + (idx / Math.max(1, points.length - 1)) * plotW;
          ctx.fillText(p.label, x, plotY + plotH + 18);
        });
        ctx.textAlign = 'left';
      }

      cursorY += chartBoxH + 20;
    }

    // KPI Cards Row
    if (kpis.length > 0) {
      const gap = 12;
      const cardW = (width - padX * 2 - gap * (kpis.length - 1)) / kpis.length;
      kpis.forEach((kpi, idx) => {
        const kx = padX + idx * (cardW + gap);
        drawRoundedRect(ctx, kx, cursorY, cardW, kpiBoxH, 14);
        ctx.fillStyle = cardBg;
        ctx.fill();
        ctx.strokeStyle = borderSubtle;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = textSecondary;
        ctx.font = '12px sans-serif';
        ctx.fillText(kpi.label.slice(0, 24), kx + 14, cursorY + 26);

        ctx.fillStyle =
          kpi.sentiment === 'positive'
            ? successColor
            : kpi.sentiment === 'negative'
              ? destructiveColor
              : textPrimary;
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(kpi.value.slice(0, 18), kx + 14, cursorY + 58);

        if (kpi.subtext) {
          ctx.fillStyle = textMuted;
          ctx.font = '12px sans-serif';
          ctx.fillText(kpi.subtext.slice(0, 26), kx + 14, cursorY + 82);
        }
      });
      cursorY += kpiBoxH + 20;
    }

    // Overview per-habit rows
    if (overviewRows.length > 0) {
      ctx.fillStyle = textSecondary;
      ctx.font = '600 13px sans-serif';
      ctx.fillText(t('statsPerHabitTitle', { count: activeHabits.length }), padX, cursorY + 14);
      cursorY += 28;
      overviewRows.forEach((row) => {
        drawRoundedRect(ctx, padX, cursorY, width - padX * 2, 30, 8);
        ctx.fillStyle = cardBg;
        ctx.fill();
        ctx.strokeStyle = borderSubtle;
        ctx.stroke();

        ctx.fillStyle = textPrimary;
        ctx.font = '600 13px sans-serif';
        ctx.fillText(displayHabitName(row.habit.name, lang).slice(0, 36), padX + 12, cursorY + 20);

        ctx.fillStyle = textSecondary;
        ctx.font = '600 13px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`${row.ratePct}%`, width - padX - 12, cursorY + 20);
        ctx.textAlign = 'left';
        cursorY += 36;
      });
    }

    const link = document.createElement('a');
    link.download = `bao-cao-thoi-quen-${todayKey}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    onShowToast(t('toastSavedImage'));
  };

  // Share or copy text summary
  const handleShareReport = async () => {
    const lines = overviewStats.habitRows.map(
      (r) => `- ${displayHabitName(r.habit.name, lang)}: ${r.ratePct}% (${r.summaryText})`,
    );
    const activeBounds = singleHabitStats?.bounds ?? overviewStats.bounds;
    const header = selectedHabit
      ? `${displayHabitName(selectedHabit.name, lang)} (${activeBounds.label})`
      : `${t('reportTitle')} (${activeBounds.label})`;
    const body = selectedHabit && singleHabitStats
      ? `${singleHabitStats.headlineValue}${singleHabitStats.headlineUnit ? ` ${singleHabitStats.headlineUnit}` : ''}${
          singleHabitStats.comparison.formattedText
            ? `\n${singleHabitStats.comparison.formattedText}`
            : ''
        }`
      : lines.join('\n');
    const text = `${header}\n${body}`;

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: t('reportTitle'), text });
        return;
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
    }
    onShowToast(t('toastCopiedReport'));
  };

  const overviewDeltaColor =
    overviewStats.period === 'day'
      ? 'text-[var(--text-muted)]'
      : overviewStats.comparison.sentiment === 'positive'
        ? 'text-[var(--success)]'
        : overviewStats.comparison.sentiment === 'negative'
          ? 'text-[var(--destructive)]'
          : 'text-[var(--text-muted)]';

  const overviewDeltaLine =
    overviewStats.period === 'day'
      ? overviewStats.dayReferenceText
      : overviewStats.comparison.formattedText;

  return (
    <AppSheet
      open={open}
      onClose={onClose}
      size="form"
      title={t('reportTitle')}
      maxWidthClass="max-w-4xl"
      headerActions={
        activeHabits.length > 0 ? (
          <IconButton
            variant="surface-elevated"
            size="sm"
            onClick={handleShareReport}
            aria-label={t('shareReportBtn')}
            title={t('shareReportBtn')}
          >
            <Share className="w-4 h-4" strokeWidth={1.75} />
          </IconButton>
        ) : undefined
      }
      primaryAction={
        activeHabits.length > 0
          ? {
              label: t('saveImageBtn'),
              onClick: handleSaveImage,
            }
          : undefined
      }
    >
      {/* Habit filter bar (All habits overview OR individual habit) */}
      {activeHabits.length > 0 ? (
        <ChipScroller>
          <Chip
            variant={selectedHabitId === 'all' ? 'selected' : 'default'}
            size="md"
            onClick={() => setSelectedHabitId('all')}
          >
            {t('statsAllHabitsChip')}
          </Chip>
          {activeHabits.map((h) => (
            <Chip
              key={h.id}
              variant={selectedHabitId === h.id ? 'selected' : 'default'}
              size="md"
              onClick={() => setSelectedHabitId(h.id)}
            >
              {displayHabitName(h.name, lang)}
            </Chip>
          ))}
        </ChipScroller>
      ) : null}

      {activeHabits.length === 0 ? (
        <EmptyState description={t('statsNoHabits')} />
      ) : selectedHabit ? (
        <div className="space-y-4">
          <HabitStatsPanel
            habit={selectedHabit}
            entries={entries}
            todayKey={todayKey}
            dayRolloverHour={dayRolloverHour}
            nowMs={nowMs}
            period={period}
            anchorKey={anchorDateKey}
            onPeriodChange={setPeriod}
            onAnchorKeyChange={setAnchorDateKey}
            onOpenAllStreaks={() => setAllStreaksOpen(true)}
            resetHistory={selectedResetHistory}
            isReadOnly
            hideRecords={false}
          />
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => onSelectHabit(selectedHabit)}
            className="w-full"
          >
            <span>{displayHabitName(selectedHabit.name, lang)}</span>
            <ChevronRight className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* 1. Segmented Period Selector (All | Year | Month | Week | Day) */}
          <SegmentedControl
            value={period}
            onValueChange={setPeriod}
            size="sm"
            className="w-full"
            itemClassName="px-1.5 sm:px-3 sm:text-[13px]"
            options={[
              { value: 'all', label: t('statsPeriodAll') },
              { value: 'year', label: t('statsPeriodYear') },
              { value: 'month', label: t('statsPeriodMonth') },
              { value: 'week', label: t('statsPeriodWeek') },
              { value: 'day', label: t('statsPeriodDay') },
            ]}
          />

          {/* 2. Period Label + Navigator */}
          <div className="flex items-center justify-between gap-3">
            <div className="text-[15px] font-semibold tracking-[-0.01em] truncate">
              {overviewStats.bounds.label}
            </div>
            {period !== 'all' ? (
              <div className="h-9 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] inline-flex items-center p-1 gap-0.5 shrink-0">
                <IconButton
                  variant="ghost"
                  size="xs"
                  onClick={() => shiftPeriod(-1)}
                  aria-label={t('prevWeek')}
                  className="hover:bg-[var(--bg-surface)]"
                >
                  <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
                </IconButton>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => setAnchorDateKey(todayKey)}
                  className="px-3 h-7 text-xs"
                >
                  {t('today')}
                </Button>
                <IconButton
                  variant="ghost"
                  size="xs"
                  onClick={() => shiftPeriod(1)}
                  aria-label={t('nextWeek')}
                  className="hover:bg-[var(--bg-surface)]"
                >
                  <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                </IconButton>
              </div>
            ) : null}
          </div>

          {/* 3. Headline Completion % + Fair Comparison Delta */}
          <div className="space-y-0.5">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                {overviewStats.headlineValue}
              </span>
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {t('statsOverviewHeadlineLabel')}
              </span>
            </div>
            {overviewDeltaLine ? (
              <div className={`text-xs font-medium tabular-nums ${overviewDeltaColor}`}>
                {overviewDeltaLine}
              </div>
            ) : null}
          </div>

          {/* 4. Overview Trend Chart */}
          <PeriodStatsChart
            chartKind={overviewStats.chartKind}
            hasChartData={overviewStats.hasChartData}
            chartPoints={overviewStats.chartPoints}
            xAxisTicks={overviewStats.xAxisTicks}
            yAxisDomain={[0, 100]}
            yAxisTicks={[0, 25, 50, 75, 100]}
            goalLineValue={null}
            hasPreviousData={overviewStats.comparison.hasPreviousData}
            hasComparisonPeriod={overviewStats.comparison.hasComparisonPeriod}
            unitSuffix="%"
          />

          {/* 5. Horizontal KPI Card Strip */}
          <KpiCardStrip kpis={overviewStats.kpis} />

          {/* 5b. Health Connect Period Summary (workouts, active time, avg steps, avg sleep) */}
          {healthConnected || healthSummary.hasAnyData ? (
            <div className="pt-1 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <HeartPulse className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
                  <span>{t('hcStatsTitle')}</span>
                </h2>
                <span className="text-xs text-[var(--text-muted)] truncate">
                  {overviewStats.bounds.label}
                </span>
              </div>

              {healthSummary.hasAnyData ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    {/* Buổi tập */}
                    <Card className="px-3.5 py-3 space-y-1">
                      <div className="text-xs text-[var(--text-muted)]">
                        {t('hcStatsWorkouts')}
                      </div>
                      <div className="text-xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                        {healthSummary.workoutCount}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate tabular-nums">
                        {(() => {
                          const parts: string[] = [];
                          if (healthSummary.strengthCount > 0) {
                            parts.push(t('hcStatsGymShort', { count: healthSummary.strengthCount }));
                          }
                          if (healthSummary.runningCount > 0) {
                            parts.push(t('hcStatsRunShort', { count: healthSummary.runningCount }));
                          }
                          if (healthSummary.otherWorkoutCount > 0) {
                            parts.push(t('hcStatsOtherShort', { count: healthSummary.otherWorkoutCount }));
                          }
                          return parts.length > 0 ? parts.join(' · ') : '—';
                        })()}
                      </div>
                    </Card>

                    {/* Thời gian tập */}
                    <Card className="px-3.5 py-3 space-y-1">
                      <div className="text-xs text-[var(--text-muted)]">
                        {t('hcStatsDuration')}
                      </div>
                      <div className="text-xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                        {formatMinutesCompact(healthSummary.totalWorkoutMinutes)}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate tabular-nums">
                        {healthSummary.totalRunningKm > 0
                          ? t('hcStatsRunKm', { km: healthSummary.totalRunningKm })
                          : '—'}
                      </div>
                    </Card>

                    {/* Bước chân TB */}
                    <Card className="px-3.5 py-3 space-y-1">
                      <div className="text-xs text-[var(--text-muted)]">
                        {t('hcStatsAvgSteps')}
                      </div>
                      <div className="text-xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                        {healthSummary.avgDailySteps !== null
                          ? healthSummary.avgDailySteps.toLocaleString(
                              lang === 'vi' ? 'vi-VN' : 'en-US',
                            )
                          : '—'}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate tabular-nums">
                        {healthSummary.stepsDays > 0
                          ? t('hcStatsDaysAvg', { days: healthSummary.stepsDays })
                          : '—'}
                      </div>
                    </Card>

                    {/* Giấc ngủ TB */}
                    <Card className="px-3.5 py-3 space-y-1">
                      <div className="text-xs text-[var(--text-muted)]">
                        {t('hcStatsAvgSleep')}
                      </div>
                      <div className="text-xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                        {formatMinutesCompact(healthSummary.avgSleepMinutes)}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate tabular-nums">
                        {healthSummary.sleepDays > 0
                          ? t('hcStatsNightsAvg', { days: healthSummary.sleepDays })
                          : '—'}
                      </div>
                    </Card>
                  </div>

                  {healthSummary.recentWorkouts.length > 0 ? (
                    <Card className="px-3.5 py-3 space-y-2">
                      <div className="text-xs font-medium text-[var(--text-muted)]">
                        {t('hcStatsRecentTitle')}
                      </div>
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {healthSummary.recentWorkouts.slice(0, 4).map((w) => (
                          <div
                            key={w.id}
                            className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                          >
                            <span className="text-[var(--text-primary)] truncate">
                              {formatSingleWorkoutSummary(w, lang)}
                            </span>
                            <span className="text-[var(--text-muted)] tabular-nums shrink-0">
                              {formatDateDMY(w.dateKey)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </Card>
                  ) : null}
                </div>
              ) : (
                <Card className="px-4 py-3 text-xs text-[var(--text-muted)]">
                  {t('hcStatsEmptyPeriod')}
                </Card>
              )}
            </div>
          ) : null}

          {/* 6. Per-Habit Breakdown Cards */}
          <div className="pt-1 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                {t('statsPerHabitTitle', { count: overviewStats.habitRows.length })}
              </h2>
            </div>

            <div className="space-y-2">
              {overviewStats.habitRows.map((row) => {
                const subValue =
                  isHoursUnit(row.habit.unit) &&
                  (hasFractionalMinutes(row.habit.target) ||
                    (row.habit.target > 0 && row.habit.target < 1))
                    ? formatHoursCompact(row.habit.target, lang, row.habit.target)
                    : null;
                return (
                  <button
                    key={row.habit.id}
                    type="button"
                    onClick={() => onSelectHabit(row.habit)}
                    className="w-full text-left cursor-pointer group"
                  >
                    <Card className="px-4 py-3 flex items-center justify-between gap-3 group-hover:border-[var(--border-strong)] transition-colors">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate text-[var(--text-primary)]">
                          {displayHabitName(row.habit.name, lang)}
                        </div>
                        <div className="text-xs text-[var(--text-muted)] truncate mt-0.5 tabular-nums">
                          {row.summaryText}
                          {subValue ? ` · ${subValue}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
                          {row.ratePct}%
                        </span>
                        <ChevronRight
                          className="w-4 h-4 text-[var(--text-muted)]"
                          strokeWidth={1.75}
                        />
                      </div>
                    </Card>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {activeHabits.length > 0 ? (
        <Button
          variant="outline"
          size="lg"
          onClick={handleShareReport}
          className="w-full"
        >
          <Share className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>{t('shareReportBtn')}</span>
        </Button>
      ) : null}

      {/* Nested Streak List when inspecting a habit inside StatsView */}
      {selectedHabit && singleHabitStats ? (
        <AppSheet
          open={allStreaksOpen}
          onClose={() => setAllStreaksOpen(false)}
          size="compact"
          title={t('statsAllStreaksTitle', { count: singleHabitStats.records.streakRuns.length })}
          maxWidthClass="max-w-md"
        >
          {singleHabitStats.records.streakRuns.length === 0 ? (
            <EmptyState compact description={t('statsNoStreakYet')} />
          ) : (
            <div className="space-y-2">
              {[...singleHabitStats.records.streakRuns].reverse().map((run, idx) => (
                <div
                  key={`${run.startKey}-${idx}`}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold tabular-nums flex items-center gap-2">
                      {selectedHabit.type === 'quit' ? (
                        <Ban className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      ) : (
                        <Flame className="w-4 h-4 fill-current shrink-0" strokeWidth={1.75} />
                      )}
                      <span>
                        {run.length} {t('daysUnit')}
                      </span>
                      {run.isCurrent ? (
                        <ChipBadge variant="selected" size="xs">
                          {t('statsActiveStreakBadge')}
                        </ChipBadge>
                      ) : null}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] tabular-nums mt-0.5">
                      {formatDateDMY(run.startKey)} → {formatDateDMY(run.endKey)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </AppSheet>
      ) : null}
    </AppSheet>
  );
}
