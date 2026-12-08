import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Columns3,
  Grid3x3,
  Image as ImageIcon,
  LayoutGrid,
  Share,
  Sprout,
} from 'lucide-react';
import { MonthlyHabitGrids } from '@/components/MonthlyHabitGrids';
import { getIntensityBarStyle } from '@/components/ui';
import {
  addDays,
  buildHabitTotalsByDate,
  buildMeasureByDate,
  buildQuitResetDates,
  formatFullMonthYear,
  formatHoursVerbose,
  formatWeekRange,
  getIntensityLevel,
  getMeasureIntensity,
  getMondayWeekDays,
  getMonthDays,
  getQuitDayIntensity,
  getWeekdayHeaders,
  getYearWeekColumns,
  hasFractionalMinutes,
  isHabitGoalSatisfied,
  isHoursUnit,
  isTargetHabit,
  parseDateKey,
} from '@/lib/date';
import { displayHabitUnit, useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Habit, HabitEntry } from '@/types/habit';

type ReportPeriod = 'week' | 'month' | 'year';

interface StatsViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  todayKey: string;
  onBack: () => void;
  onSelectHabit: (habit: Habit) => void;
  onCellQuickToggle: (habit: Habit, dateKey: string) => void;
  onShowToast: (msg: string) => void;
}

/**
 * Monochrome HelloHabit "Báo cáo thói quen" (Tuần / Tháng / Năm)
 * triggered by the BarChart2 icon beside the menu button.
 */
export function StatsView({
  habits,
  entries,
  todayKey,
  onBack,
  onSelectHabit,
  onCellQuickToggle,
  onShowToast,
}: StatsViewProps) {
  const { lang, t } = useI18n();
  const [period, setPeriod] = useState<ReportPeriod>('month');
  const [anchorDateKey, setAnchorDateKey] = useState(todayKey);

  const nonTaskHabits = useMemo(
    () => habits.filter((h) => !h.deletedAt && !h.archived && h.type !== 'task'),
    [habits],
  );

  const anchorParsed = parseDateKey(anchorDateKey);
  const anchorYear = anchorParsed.getFullYear();
  const anchorMonth0 = anchorParsed.getMonth();
  const weekDays = useMemo(
    () => getMondayWeekDays(anchorDateKey, lang),
    [anchorDateKey, lang],
  );
  const weekdayHeaders = getWeekdayHeaders(lang);
  const yearCols = useMemo(() => getYearWeekColumns(anchorYear), [anchorYear]);

  const periodRangeLabel = useMemo(() => {
    if (period === 'week') {
      return formatWeekRange(weekDays[0].dateKey, weekDays[6].dateKey, lang);
    }
    if (period === 'month') {
      return formatFullMonthYear(anchorYear, anchorMonth0, lang);
    }
    return String(anchorYear);
  }, [period, weekDays, anchorYear, anchorMonth0, lang]);

  const shiftPeriod = (delta: number) => {
    if (period === 'week') {
      setAnchorDateKey(addDays(anchorDateKey, delta * 7));
    } else if (period === 'month') {
      const dt = new Date(anchorYear, anchorMonth0 + delta, 1, 12, 0, 0, 0);
      setAnchorDateKey(
        `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-01`,
      );
    } else {
      setAnchorDateKey(`${anchorYear + delta}-01-01`);
    }
  };

  // Precompute per-habit lookup maps
  const habitData = useMemo(
    () =>
      nonTaskHabits.map((habit) => ({
        habit,
        totals: buildHabitTotalsByDate(entries, habit.id),
        resets: buildQuitResetDates(entries, habit.id),
        measures: buildMeasureByDate(entries, habit.id),
      })),
    [nonTaskHabits, entries],
  );

  const getCellState = (
    item: (typeof habitData)[number],
    dateKey: string,
  ): { level: 0 | 1 | 2 | 3 | 4; hit: boolean } => {
    const { habit, totals, resets, measures } = item;
    if (dateKey > todayKey) return { level: 0, hit: false };
    if (habit.type === 'quit') {
      const lvl = getQuitDayIntensity(habit, dateKey, todayKey, resets, entries);
      return { level: lvl, hit: lvl === 4 };
    }
    if (habit.type === 'mood' || habit.type === 'weight') {
      const val = measures.get(dateKey);
      return { level: getMeasureIntensity(habit.type, val), hit: val !== undefined };
    }
    const target = habit.target > 0 ? habit.target : 1;
    const val = totals.get(dateKey) || 0;
    const hit = isHabitGoalSatisfied(habit, val);
    const level =
      habit.goalType === 'none'
        ? val > 0
          ? 4
          : 0
        : habit.goalType === 'negative'
          ? hit
            ? 4
            : 1
          : getIntensityLevel(val / Math.max(1e-6, target));
    return { level, hit };
  };

  // Weekly groups
  const weekGroups = useMemo(() => {
    const definitions = [
      {
        id: 'daily',
        labelKey: 'dailyGoalGroup' as const,
        items: habitData.filter((d) => isTargetHabit(d.habit)),
      },
      {
        id: 'quit',
        labelKey: 'quitGoalGroup' as const,
        items: habitData.filter((d) => d.habit.type === 'quit'),
      },
      {
        id: 'other',
        labelKey: 'otherGoalGroup' as const,
        items: habitData.filter((d) => d.habit.type === 'mood' || d.habit.type === 'weight'),
      },
    ];

    const elapsedDays = weekDays.filter((wd) => wd.dateKey <= todayKey);
    return definitions
      .filter((g) => g.items.length > 0)
      .map((g) => {
        let hits = 0;
        const totalSlots = g.items.length * elapsedDays.length;
        for (const item of g.items) {
          for (const wd of elapsedDays) {
            if (getCellState(item, wd.dateKey).hit) hits += 1;
          }
        }
        const pct = totalSlots > 0 ? Math.round((hits / totalSlots) * 100) : 0;
        return { ...g, pct };
      });
  }, [habitData, weekDays, todayKey]);

  // Yearly % summary per habit
  const yearSummaries = useMemo(() => {
    const startKey = `${anchorYear}-01-01`;
    const endKey = anchorYear < Number(todayKey.slice(0, 4))
      ? `${anchorYear}-12-31`
      : anchorYear > Number(todayKey.slice(0, 4))
        ? ''
        : todayKey;

    let elapsedDays = 0;
    if (endKey && endKey >= startKey) {
      const sDt = parseDateKey(startKey);
      const eDt = parseDateKey(endKey);
      elapsedDays = Math.floor((eDt.getTime() - sDt.getTime()) / 86400000) + 1;
    }

    return habitData.map((item) => {
      let hits = 0;
      if (elapsedDays > 0) {
        for (const col of yearCols) {
          for (const cell of col) {
            if (!cell.inYear || cell.dateKey > todayKey) continue;
            if (getCellState(item, cell.dateKey).hit) hits += 1;
          }
        }
      }
      const pct = elapsedDays > 0 ? Math.round((hits / elapsedDays) * 100) : 0;
      return { item, pct };
    });
  }, [habitData, yearCols, anchorYear, todayKey]);

  // Download monochrome PNG snapshot via offscreen canvas
  const handleSaveImage = () => {
    const monthDays = getMonthDays(anchorYear, anchorMonth0);
    const width = 760;
    const rowH = 44;
    const height = 130 + Math.max(1, habitData.length) * rowH;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#fafafa';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(`${t('reportTitle')} · ${periodRangeLabel}`, 32, 48);

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '14px sans-serif';
    ctx.fillText(todayKey, 32, 74);

    const shades = ['#27272a', '#52525b', '#71717a', '#a1a1aa', '#fafafa'];
    const targetDates =
      period === 'week' ? weekDays.map((w) => w.dateKey) : monthDays;

    habitData.forEach((item, idx) => {
      const y = 112 + idx * rowH;
      ctx.fillStyle = '#fafafa';
      ctx.font = '600 15px sans-serif';
      ctx.fillText(item.habit.name.slice(0, 22), 32, y + 18);

      const boxSize = period === 'week' ? 22 : 12;
      const gap = period === 'week' ? 8 : 3;
      const startX = 250;
      targetDates.forEach((dk, cIdx) => {
        const { level } = getCellState(item, dk);
        ctx.fillStyle = shades[level];
        ctx.fillRect(startX + cIdx * (boxSize + gap), y + 4, boxSize, boxSize);
      });
    });

    const link = document.createElement('a');
    link.download = `bao-cao-thoi-quen-${todayKey}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    onShowToast(t('toastSavedImage'));
  };

  // Share or copy text summary
  const handleShareReport = async () => {
    const lines = yearSummaries.map(({ item, pct }) => {
      const monthDays = getMonthDays(anchorYear, anchorMonth0).filter((d) => d <= todayKey);
      const monthHits = monthDays.filter((d) => getCellState(item, d).hit).length;
      const monthPct = monthDays.length > 0 ? Math.round((monthHits / monthDays.length) * 100) : 0;
      return `- ${item.habit.name}: ${period === 'year' ? pct : monthPct}%`;
    });
    const text = `${t('reportTitle')} (${periodRangeLabel})\n${lines.join('\n')}`;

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

  return (
    <div className="space-y-4 pb-24 lg:pb-8">
      {/* Top Header */}
      <header className="flex items-center justify-between gap-2 pt-2">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            aria-label={t('back')}
            className="h-10 w-10 lg:h-9 lg:w-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer shrink-0 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <h1 className="text-[17px] lg:text-xl font-semibold tracking-tight">{t('reportTitle')}</h1>
        </div>

        <div className="h-10 w-10 lg:h-9 lg:w-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
          <div className="w-6 h-6 rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] flex items-center justify-center">
            <Sprout className="w-3.5 h-3.5" />
          </div>
        </div>
      </header>

      {/* Period Switcher + Navigation Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
        <div className="grid grid-cols-3 lg:inline-grid lg:grid-cols-3 gap-0.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] p-[3px]">
          {(
            [
              { id: 'week', label: t('periodWeek'), icon: Columns3 },
              { id: 'month', label: t('periodMonth'), icon: LayoutGrid },
              { id: 'year', label: t('periodYear'), icon: Grid3x3 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = period === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriod(tab.id)}
                className={cn(
                  'h-[30px] px-2.5 lg:px-4 rounded-full text-[13px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap',
                  active
                    ? 'bg-[var(--seg-active-bg)] text-[var(--text-primary)] font-semibold shadow-2xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)] font-medium',
                )}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-2.5">
          <div className="h-10 lg:h-9 px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center text-sm font-medium truncate">
            {periodRangeLabel}
          </div>

          <div className="inline-flex items-center rounded-full overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => shiftPeriod(-1)}
              aria-label={t('prevWeek')}
              className="h-9 lg:h-8 w-9 lg:w-8 rounded-full flex items-center justify-center hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAnchorDateKey(todayKey)}
              className="h-9 lg:h-8 px-3.5 rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] text-xs font-semibold cursor-pointer hover:opacity-90 transition-opacity"
            >
              {t('today')}
            </button>
            <button
              type="button"
              onClick={() => shiftPeriod(1)}
              aria-label={t('nextWeek')}
              className="h-9 lg:h-8 w-9 lg:w-8 rounded-full flex items-center justify-center hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Period Content */}
      {period === 'week' ? (
        <div className="space-y-3">
          {weekGroups.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
              {t('statsNoHabits')}
            </div>
          ) : (
            weekGroups.map((group) => (
              <div key={group.id} className="space-y-1.5">
                {/* Group Header Row */}
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] px-3.5 py-1.5 text-[12px] font-medium truncate">
                    {t(group.labelKey, { pct: group.pct })}
                  </div>
                  <div className="grid grid-cols-7 gap-1 w-[182px] sm:w-[266px] shrink-0">
                    {weekdayHeaders.map((hdr) => (
                      <div
                        key={hdr}
                        className="rounded-full bg-[var(--bg-surface-2)] py-1.5 text-center text-[11px] font-semibold text-[var(--text-secondary)]"
                      >
                        {hdr}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Habit Rows */}
                {group.items.map((item) => {
                  const targetBased = isTargetHabit(item.habit);
                  return (
                    <div key={item.habit.id} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectHabit(item.habit)}
                        className="flex-1 min-w-0 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-2 flex items-center gap-1.5 cursor-pointer hover:border-[var(--border-strong)] transition-colors"
                      >
                        <CircleCheck className="w-3.5 h-3.5 shrink-0 text-[var(--text-secondary)]" />
                        <span className="text-[12px] font-semibold truncate flex-1 text-center">
                          {item.habit.name}
                        </span>
                      </button>

                      <div className="grid grid-cols-7 gap-1 w-[182px] sm:w-[266px] shrink-0">
                        {weekDays.map((wd) => {
                          const isFuture = wd.dateKey > todayKey;
                          const { level } = getCellState(item, wd.dateKey);
                          const clickable = targetBased && !isFuture;

                          if (!clickable) {
                            return (
                              <div
                                key={wd.dateKey}
                                title={`${item.habit.name} · ${wd.dateKey}`}
                                style={{ backgroundColor: getIntensityBarStyle(level) }}
                                className={cn(
                                  'aspect-square rounded-[6px] w-full',
                                  isFuture && 'opacity-35',
                                )}
                              />
                            );
                          }

                          return (
                            <button
                              key={wd.dateKey}
                              type="button"
                              onClick={() => onCellQuickToggle(item.habit, wd.dateKey)}
                              title={`${item.habit.name} · ${wd.dateKey}`}
                              style={{ backgroundColor: getIntensityBarStyle(level) }}
                              className="aspect-square rounded-[6px] w-full cursor-pointer hover:opacity-85 transition-opacity"
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      ) : period === 'month' ? (
        <MonthlyHabitGrids
          habits={nonTaskHabits}
          entries={entries}
          year={anchorYear}
          monthIndex0={anchorMonth0}
          todayKey={todayKey}
          onSelectHabit={onSelectHabit}
          onCellQuickToggle={onCellQuickToggle}
        />
      ) : (
        <div className="space-y-3">
          {yearSummaries.length === 0 ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
              {t('statsNoHabits')}
            </div>
          ) : (
            yearSummaries.map(({ item, pct }) => (
              <div key={item.habit.id}>
                <button
                  type="button"
                  onClick={() => onSelectHabit(item.habit)}
                  className="w-full rounded-t-xl bg-[var(--bg-surface-2)] border border-b-0 border-[var(--border-subtle)] px-3 py-2 flex items-center justify-between gap-2 cursor-pointer hover:border-[var(--border-strong)] transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CircleCheck className="w-3.5 h-3.5 shrink-0 text-[var(--text-secondary)]" />
                    <span className="text-[12px] font-semibold truncate">
                      {item.habit.name}
                      {isTargetHabit(item.habit) && item.habit.goalType !== 'none'
                        ? isHoursUnit(item.habit.unit) &&
                          (hasFractionalMinutes(item.habit.target) ||
                            (item.habit.target > 0 && item.habit.target < 1))
                          ? ` - ${formatHoursVerbose(item.habit.target, lang)} ${t('goalPerConnector')} ${t('goalPeriodDay').toLowerCase()}`
                          : ` - ${t('perDaySuffix', {
                              target: item.habit.target,
                              unit: displayHabitUnit(
                                item.habit.unit,
                                item.habit.unitPlural,
                                item.habit.target,
                                lang,
                              ),
                            })}`
                        : ''}
                    </span>
                  </div>
                  <span className="text-[12px] font-semibold text-[var(--text-secondary)] tabular-nums shrink-0">
                    {pct}%
                  </span>
                </button>

                <div className="rounded-b-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1.5 sm:p-2">
                  <div
                    style={{
                      gridTemplateColumns: `repeat(${yearCols.length}, minmax(0, 1fr))`,
                    }}
                    className="grid gap-[1px] sm:gap-[2.5px]"
                  >
                    {yearCols.map((col, cIdx) => (
                      <div key={cIdx} className="flex flex-col gap-[1px] sm:gap-[2.5px]">
                        {col.map((cell) => {
                          const inactive = !cell.inYear || cell.dateKey > todayKey;
                          const { level } = inactive
                            ? { level: 0 as const }
                            : getCellState(item, cell.dateKey);
                          return (
                            <div
                              key={cell.dateKey}
                              title={`${item.habit.name} · ${cell.dateKey}`}
                              style={{ backgroundColor: getIntensityBarStyle(level) }}
                              className={cn(
                                'aspect-square w-full rounded-[1px] sm:rounded-[2px]',
                                inactive && 'opacity-25',
                              )}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Bottom Action Row: Lưu ảnh & Chia sẻ báo cáo */}
      <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-2">
        <button
          type="button"
          onClick={handleSaveImage}
          className="h-12 sm:h-10 sm:px-5 rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer hover:opacity-90 active:scale-[0.99] transition-all"
        >
          <ImageIcon className="w-4 h-4 shrink-0" />
          <span>{t('saveImageBtn')}</span>
        </button>

        <button
          type="button"
          onClick={handleShareReport}
          className="h-12 sm:h-10 sm:px-5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer hover:border-[var(--border-strong)] active:scale-[0.99] transition-all"
        >
          <Share className="w-4 h-4 shrink-0" />
          <span className="truncate">{t('shareReportBtn')}</span>
        </button>
      </div>
    </div>
  );
}
