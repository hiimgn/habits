import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Calendar,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Flag,
  Flame,
  Hash,
  Minus,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Plus,
  RotateCw,
  Scale,
  Send,
  Smile,
  SquarePen,
  Timer,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  Button,
  HelpBubble,
  Input,
  ModalSheet,
  SegmentedProgressBorder,
} from '@/components/ui';
import {
  addDays,
  buildHabitSkipsByDate,
  buildHabitTotalsByDate,
  buildMeasureByDate,
  buildQuitResetDates,
  calculateHabitStreaks,
  formatDateDMY,
  formatDateKey,
  formatDurationVerbose,
  formatFullDate,
  formatFullMonthYear,
  formatMonthYear,
  formatQuitDuration,
  formatWeekRange,
  getHabitPeriodTotal,
  getHabitSegmentCount,
  getHabitStepAmount,
  getHabitStreakRuns,
  getLatestMeasureOnOrBefore,
  getMondayKey,
  getMondayWeekDays,
  getMonthCalendarGrid,
  getQuitDayIntensity,
  getQuitDaysOnDate,
  getWeekdayHeaders,
  isHabitGoalSatisfied,
  isTargetHabit,
  parseDateKey,
  type SkipMode,
} from '@/lib/date';
import { displayHabitUnit, useI18n, type Lang } from '@/lib/i18n';
import { getMoodLabel } from '@/lib/mood';
import { cn } from '@/lib/utils';
import type { Habit, HabitEntry } from '@/types/habit';

type DetailTab = 'track' | 'stats' | 'activity';
type StatsPeriod = 'all' | 'year' | 'month' | 'week' | 'day';
type AvgGranularity = 'month' | 'week' | 'day' | 'hour';

const AVG_CYCLE_BY_PERIOD: Record<StatsPeriod, AvgGranularity[]> = {
  month: ['week', 'day', 'hour'],
  week: ['day', 'hour'],
  year: ['month', 'week', 'day', 'hour'],
  all: ['day', 'week', 'month', 'hour'],
  day: ['hour'],
};

interface HabitDetailSheetProps {
  habit: Habit | null;
  entries: HabitEntry[];
  initialDateKey: string;
  todayKey: string;
  nowMs: number;
  dayRolloverHour: number;
  onClose: () => void;
  onEditHabit: (habit: Habit) => void;
  onDeleteHabit: (habit: Habit) => void;
  onAdjustDayProgress: (habit: Habit, dateKey: string, delta: number) => void;
  onSetDayTotal: (habit: Habit, dateKey: string, newTotal: number, note?: string) => void;
  onUpdateEntry: (entryId: string, value: number, note: string) => void;
  onDeleteEntry: (entryId: string) => void;
  onAddNote: (habit: Habit, dateKey: string, note: string) => void;
  onSkipDay: (habit: Habit, dateKey: string, mode: SkipMode, note: string) => void;
  onOpenTimer: (habit: Habit) => void;
  onOpenQuitReset: (habit: Habit) => void;
  onOpenMeasureModal: (habit: Habit, dateKey: string) => void;
}

const EN_SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const EN_FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const VI_FULL_WEEKDAYS = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
] as const;

const EN_FULL_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

function formatEntryDateTime(entry: HabitEntry): string {
  const [y, m, d] = entry.dateKey.split('-');
  const datePart = y && m && d ? `${d}/${m}/${y}` : entry.dateKey;
  if (entry.hasTime === false) return datePart;
  const dt = new Date(entry.occurredAt);
  if (Number.isNaN(dt.getTime())) return datePart;
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${datePart} ${hh}:${mm}`;
}

function formatStatNum(val: number): string {
  if (!Number.isFinite(val) || val === 0) return '0';
  if (Math.abs(val - Math.round(val)) < 0.0005) {
    return String(Math.round(val));
  }
  if (Math.abs(val) < 0.01) {
    return val.toFixed(3).replace(/\.?0+$/, '');
  }
  return val.toFixed(2).replace(/\.?0+$/, '');
}

function formatModalDate(dateKey: string, lang: Lang): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  if (lang === 'vi') {
    return `${d} Tháng ${m} ${y}`;
  }
  return `${EN_FULL_MONTHS[m - 1] || 'January'} ${d}, ${y}`;
}

export function HabitDetailSheet({
  habit,
  entries,
  initialDateKey,
  todayKey,
  nowMs,
  dayRolloverHour,
  onClose,
  onEditHabit,
  onDeleteHabit,
  onAdjustDayProgress,
  onSetDayTotal,
  onUpdateEntry,
  onDeleteEntry,
  onAddNote,
  onSkipDay,
  onOpenTimer,
  onOpenQuitReset,
  onOpenMeasureModal,
}: HabitDetailSheetProps) {
  const { lang, t } = useI18n();
  const safeInitialDate = initialDateKey <= todayKey ? initialDateKey : todayKey;
  const [activeTab, setActiveTab] = useState<DetailTab>('track');
  const [selectedDateKey, setSelectedDateKey] = useState(safeInitialDate);
  const [viewYear, setViewYear] = useState(() => parseDateKey(safeInitialDate).getFullYear());
  const [viewMonth0, setViewMonth0] = useState(() => parseDateKey(safeInitialDate).getMonth());

  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDeleteHabit, setConfirmDeleteHabit] = useState(false);

  const [noteOpen, setNoteOpen] = useState(false);
  const [noteInput, setNoteInput] = useState('');

  // # Input modal state
  const [inputModalOpen, setInputModalOpen] = useState(false);
  const [inputMode, setInputMode] = useState<'set' | 'add'>('set');
  const [inputAmount, setInputAmount] = useState('');
  const [inputNote, setInputNote] = useState('');

  // >> Skip modal state
  const [skipModalOpen, setSkipModalOpen] = useState(false);
  const [skipMode, setSkipMode] = useState<SkipMode>('fail');
  const [skipNoteOpen, setSkipNoteOpen] = useState(false);
  const [skipNote, setSkipNote] = useState('');

  // Edit single entry modal state
  const [editingEntry, setEditingEntry] = useState<HabitEntry | null>(null);
  const [editEntryVal, setEditEntryVal] = useState('');
  const [editEntryNote, setEditEntryNote] = useState('');

  // Stats tab state
  const [statsPeriod, setStatsPeriod] = useState<StatsPeriod>('month');
  const [statsAnchorKey, setStatsAnchorKey] = useState(safeInitialDate);
  const [statsAvgUnit, setStatsAvgUnit] = useState<AvgGranularity>('week');
  const [selectedBarIdx, setSelectedBarIdx] = useState<number | null>(null);
  const [allStreaksOpen, setAllStreaksOpen] = useState(false);

  useEffect(() => {
    if (!habit) return;
    const clamped = initialDateKey <= todayKey ? initialDateKey : todayKey;
    const dt = parseDateKey(clamped);
    setActiveTab('track');
    setSelectedDateKey(clamped);
    setViewYear(dt.getFullYear());
    setViewMonth0(dt.getMonth());
    setStatsPeriod('month');
    setStatsAnchorKey(clamped);
    setStatsAvgUnit('week');
    setSelectedBarIdx(null);
    setAllStreaksOpen(false);
    setMenuOpen(false);
    setConfirmDeleteHabit(false);
    setNoteOpen(false);
    setNoteInput('');
    setInputModalOpen(false);
    setSkipModalOpen(false);
    setSkipNoteOpen(false);
    setSkipNote('');
    setEditingEntry(null);
  }, [habit?.id, initialDateKey, todayKey]);

  const totalsByDate = useMemo(
    () => (habit ? buildHabitTotalsByDate(entries, habit.id) : new Map<string, number>()),
    [entries, habit],
  );
  const skipByDate = useMemo(
    () => (habit ? buildHabitSkipsByDate(entries, habit.id) : new Map<string, SkipMode>()),
    [entries, habit],
  );
  const resetDates = useMemo(
    () => (habit ? buildQuitResetDates(entries, habit.id) : new Set<string>()),
    [entries, habit],
  );
  const measureByDate = useMemo(
    () => (habit ? buildMeasureByDate(entries, habit.id) : new Map<string, number>()),
    [entries, habit],
  );
  const habitEntries = useMemo(
    () =>
      habit
        ? entries
            .filter((e) => !e.deletedAt && e.habitId === habit.id)
            .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
        : [],
    [entries, habit],
  );

  // Comprehensive analytics for Tab 2 (Stats)
  const analytics = useMemo(() => {
    if (!habit) return null;
    const isMeasureType = habit.type === 'mood' || habit.type === 'weight';
    const isQuitType = habit.type === 'quit';
    const targetVal = Math.max(1, habit.target);
    const createdKey = formatDateKey(new Date(habit.createdAt));

    let earliestKey = createdKey <= todayKey ? createdKey : todayKey;
    for (const k of totalsByDate.keys()) {
      if (k < earliestKey) earliestKey = k;
    }
    for (const k of measureByDate.keys()) {
      if (k < earliestKey) earliestKey = k;
    }
    if (isQuitType && habit.quitStartedAt) {
      const qk = formatDateKey(new Date(habit.quitStartedAt));
      if (qk < earliestKey) earliestKey = qk;
    }
    for (const e of habitEntries) {
      if (e.dateKey < earliestKey) earliestKey = e.dateKey;
    }

    const getDayVal = (dk: string): number => {
      if (dk > todayKey) return 0;
      if (isQuitType) {
        return getQuitDayIntensity(habit, dk, todayKey, resetDates, habitEntries) === 4 ? 1 : 0;
      }
      if (isMeasureType) {
        return measureByDate.get(dk) ?? 0;
      }
      return totalsByDate.get(dk) || 0;
    };

    const anchorDt = parseDateKey(statsAnchorKey);
    const anchorYear = anchorDt.getFullYear();
    const anchorMonth0 = anchorDt.getMonth();

    // 1. Period bar chart & period KPIs
    type BarPoint = {
      label: string;
      tooltipLabel: string;
      value: number;
      tickText?: string;
    };
    const bars: BarPoint[] = [];
    let periodLabel = '';
    let periodTotal = 0;
    let periodAvg = 0;
    let periodTotalLabel = t('statsTotalMonth');
    let periodAvgLabel = t('statsAvgMonth');
    let periodAvgSub = '';
    let periodTotalSub = displayHabitUnit(habit.unit, habit.unitPlural, 2, lang);

    if (isQuitType) {
      periodTotalSub = t('daysUnit');
    } else if (habit.type === 'weight') {
      periodTotalSub = t('statsPeriodDay').toLowerCase();
    } else if (habit.type === 'mood') {
      periodTotalSub = lang === 'vi' ? 'lần ghi' : 'logs';
    }

    const todayDt = parseDateKey(todayKey);
    const todayYr = todayDt.getFullYear();
    const todayMo0 = todayDt.getMonth();
    const currentHourCount = new Date(nowMs).getHours() + 1;

    const avgCycle = AVG_CYCLE_BY_PERIOD[statsPeriod];
    const activeAvgUnit: AvgGranularity = avgCycle.includes(statsAvgUnit)
      ? statsAvgUnit
      : avgCycle[0];

    let elapsedSpanMonths = 1;
    let elapsedSpanDays = 1;
    let elapsedSpanHours = 1;

    if (statsPeriod === 'month') {
      periodLabel = formatFullMonthYear(anchorYear, anchorMonth0, lang);
      periodTotalLabel = t('statsTotalMonth');
      periodAvgLabel = t('statsAvgMonth');
      const daysInMo = new Date(anchorYear, anchorMonth0 + 1, 0).getDate();
      const moPrefix = `${anchorYear}-${String(anchorMonth0 + 1).padStart(2, '0')}`;
      let elapsedDays = 0;
      let mCount = 0;
      let mSum = 0;

      for (let d = 1; d <= daysInMo; d += 1) {
        const dk = `${moPrefix}-${String(d).padStart(2, '0')}`;
        const val = getDayVal(dk);
        if (dk <= todayKey) elapsedDays += 1;
        if (isMeasureType) {
          const mv = measureByDate.get(dk);
          if (mv !== undefined) {
            mCount += 1;
            mSum += mv;
          }
        } else {
          periodTotal += val;
        }
        bars.push({
          label: String(d),
          tooltipLabel: formatDateDMY(dk),
          value: val,
          tickText: d === 5 || d === 10 || d === 15 || d === 20 || d === 25 ? String(d) : undefined,
        });
      }
      elapsedSpanDays = Math.max(1, elapsedDays);
      elapsedSpanHours =
        anchorYear === todayYr && anchorMonth0 === todayMo0
          ? Math.max(1, Math.max(0, elapsedDays - 1) * 24 + currentHourCount)
          : elapsedDays > 0
            ? elapsedDays * 24
            : 1;

      if (isMeasureType) {
        periodTotal = mCount;
        periodAvg = mCount > 0 ? mSum / mCount : 0;
        periodAvgSub = habit.type === 'weight' ? 'kg' : '/ 5';
      }
    } else if (statsPeriod === 'week') {
      const weekDays = getMondayWeekDays(statsAnchorKey, lang);
      periodLabel = formatWeekRange(weekDays[0].dateKey, weekDays[6].dateKey, lang);
      periodTotalLabel = t('statsTotalWeek');
      periodAvgLabel = t('statsAvgWeek');
      let elapsedDays = 0;
      let mCount = 0;
      let mSum = 0;

      for (const wd of weekDays) {
        const val = getDayVal(wd.dateKey);
        if (wd.dateKey <= todayKey) elapsedDays += 1;
        if (isMeasureType) {
          const mv = measureByDate.get(wd.dateKey);
          if (mv !== undefined) {
            mCount += 1;
            mSum += mv;
          }
        } else {
          periodTotal += val;
        }
        bars.push({
          label: wd.shortTop,
          tooltipLabel: `${wd.shortTop} ${formatDateDMY(wd.dateKey)}`,
          value: val,
          tickText: wd.shortTop,
        });
      }
      elapsedSpanDays = Math.max(1, elapsedDays);
      const includesToday = weekDays.some((w) => w.dateKey === todayKey);
      elapsedSpanHours = includesToday
        ? Math.max(1, Math.max(0, elapsedDays - 1) * 24 + currentHourCount)
        : elapsedDays > 0
          ? elapsedDays * 24
          : 1;

      if (isMeasureType) {
        periodTotal = mCount;
        periodAvg = mCount > 0 ? mSum / mCount : 0;
        periodAvgSub = habit.type === 'weight' ? 'kg' : '/ 5';
      }
    } else if (statsPeriod === 'year') {
      periodLabel = String(anchorYear);
      periodTotalLabel = t('statsTotalYear');
      periodAvgLabel = t('statsAvgYear');
      elapsedSpanMonths = anchorYear < todayYr ? 12 : anchorYear === todayYr ? todayMo0 + 1 : 1;

      let elapsedDays = 0;
      let mCount = 0;
      let mSum = 0;
      for (let m0 = 0; m0 < 12; m0 += 1) {
        const daysInMo = new Date(anchorYear, m0 + 1, 0).getDate();
        const moPrefix = `${anchorYear}-${String(m0 + 1).padStart(2, '0')}`;
        let moSum = 0;
        let moMeasureCount = 0;
        for (let d = 1; d <= daysInMo; d += 1) {
          const dk = `${moPrefix}-${String(d).padStart(2, '0')}`;
          if (dk > todayKey) break;
          elapsedDays += 1;
          if (isMeasureType) {
            const mv = measureByDate.get(dk);
            if (mv !== undefined) {
              moSum += mv;
              moMeasureCount += 1;
              mSum += mv;
              mCount += 1;
            }
          } else {
            moSum += getDayVal(dk);
          }
        }
        if (!isMeasureType) periodTotal += moSum;
        const barVal = isMeasureType
          ? moMeasureCount > 0
            ? moSum / moMeasureCount
            : 0
          : moSum;
        const shortMo = lang === 'vi' ? `T${m0 + 1}` : EN_SHORT_MONTHS[m0];
        bars.push({
          label: shortMo,
          tooltipLabel: formatMonthYear(anchorYear, m0, lang),
          value: barVal,
          tickText: lang === 'vi' ? `T${m0 + 1}` : String(m0 + 1),
        });
      }
      elapsedSpanDays = Math.max(1, elapsedDays);
      elapsedSpanHours =
        anchorYear === todayYr
          ? Math.max(1, Math.max(0, elapsedDays - 1) * 24 + currentHourCount)
          : elapsedDays > 0
            ? elapsedDays * 24
            : 1;

      if (isMeasureType) {
        periodTotal = mCount;
        periodAvg = mCount > 0 ? mSum / mCount : 0;
        periodAvgSub = habit.type === 'weight' ? 'kg' : '/ 5';
      }
    } else if (statsPeriod === 'day') {
      periodLabel = formatFullDate(statsAnchorKey, lang);
      periodTotalLabel = t('statsTotalDay');
      periodAvgLabel = t('statsAvgDay');
      const hourSums = new Array<number>(24).fill(0);
      const hourCounts = new Array<number>(24).fill(0);

      for (const e of habitEntries) {
        if (e.dateKey !== statsAnchorKey) continue;
        if (!isMeasureType && e.kind !== 'progress') continue;
        if (isMeasureType && e.kind !== 'measure') continue;
        const dt = new Date(e.occurredAt);
        const hr = Number.isNaN(dt.getTime()) ? 0 : dt.getHours();
        hourSums[hr] += e.value;
        hourCounts[hr] += 1;
      }

      elapsedSpanHours =
        statsAnchorKey === todayKey
          ? Math.max(1, currentHourCount)
          : statsAnchorKey < todayKey
            ? 24
            : 1;

      if (isQuitType) {
        const clean = getDayVal(statsAnchorKey);
        periodTotal = clean;
        for (let h = 0; h < 24; h += 1) {
          bars.push({
            label: `${String(h).padStart(2, '0')}:00`,
            tooltipLabel: `${String(h).padStart(2, '0')}:00 - ${String((h + 1) % 24).padStart(2, '0')}:00`,
            value: clean,
            tickText: h === 0 || h === 6 || h === 12 || h === 18 ? String(h) : undefined,
          });
        }
      } else if (isMeasureType) {
        let sum = 0;
        let cnt = 0;
        for (let h = 0; h < 24; h += 1) {
          const val = hourCounts[h] > 0 ? hourSums[h] / hourCounts[h] : 0;
          sum += hourSums[h];
          cnt += hourCounts[h];
          bars.push({
            label: `${String(h).padStart(2, '0')}:00`,
            tooltipLabel: `${String(h).padStart(2, '0')}:00`,
            value: val,
            tickText: h === 0 || h === 6 || h === 12 || h === 18 ? String(h) : undefined,
          });
        }
        periodTotal = cnt;
        periodAvg = cnt > 0 ? sum / cnt : 0;
        periodAvgSub = habit.type === 'weight' ? 'kg' : '/ 5';
      } else {
        for (let h = 0; h < 24; h += 1) {
          periodTotal += hourSums[h];
          bars.push({
            label: `${String(h).padStart(2, '0')}:00`,
            tooltipLabel: `${String(h).padStart(2, '0')}:00 - ${String((h + 1) % 24).padStart(2, '0')}:00`,
            value: hourSums[h],
            tickText: h === 0 || h === 6 || h === 12 || h === 18 ? String(h) : undefined,
          });
        }
      }
    } else {
      // 'all'
      periodLabel = t('statsAllTimeLabel');
      periodTotalLabel = t('statsTotalAll');
      periodAvgLabel = t('statsAvgAll');

      const eDt = parseDateKey(earliestKey);
      const monthBuckets: Array<{ year: number; month0: number }> = [];
      let curY = eDt.getFullYear();
      let curM0 = eDt.getMonth();
      while (curY < todayYr || (curY === todayYr && curM0 <= todayMo0)) {
        monthBuckets.push({ year: curY, month0: curM0 });
        curM0 += 1;
        if (curM0 >= 12) {
          curM0 = 0;
          curY += 1;
        }
        if (monthBuckets.length > 60) break;
      }

      let mCount = 0;
      let mSum = 0;
      monthBuckets.forEach((b, idx) => {
        const daysInMo = new Date(b.year, b.month0 + 1, 0).getDate();
        const moPrefix = `${b.year}-${String(b.month0 + 1).padStart(2, '0')}`;
        let moSum = 0;
        let moMeasureCount = 0;
        for (let d = 1; d <= daysInMo; d += 1) {
          const dk = `${moPrefix}-${String(d).padStart(2, '0')}`;
          if (dk > todayKey) break;
          if (isMeasureType) {
            const mv = measureByDate.get(dk);
            if (mv !== undefined) {
              moSum += mv;
              moMeasureCount += 1;
              mSum += mv;
              mCount += 1;
            }
          } else {
            moSum += getDayVal(dk);
          }
        }
        if (!isMeasureType) periodTotal += moSum;
        const barVal = isMeasureType
          ? moMeasureCount > 0
            ? moSum / moMeasureCount
            : 0
          : moSum;
        const showTick =
          monthBuckets.length <= 8 ||
          idx === 0 ||
          idx === monthBuckets.length - 1 ||
          idx === Math.floor(monthBuckets.length / 2);
        bars.push({
          label: formatMonthYear(b.year, b.month0, lang),
          tooltipLabel: formatMonthYear(b.year, b.month0, lang),
          value: barVal,
          tickText: showTick
            ? `${b.month0 + 1}/${String(b.year).slice(-2)}`
            : undefined,
        });
      });

      const spanDays = Math.max(
        1,
        Math.round((todayDt.getTime() - eDt.getTime()) / 86400000) + 1,
      );
      elapsedSpanMonths = Math.max(1, monthBuckets.length);
      elapsedSpanDays = spanDays;
      elapsedSpanHours = Math.max(1, Math.max(0, spanDays - 1) * 24 + currentHourCount);

      if (isMeasureType) {
        periodTotal = mCount;
        periodAvg = mCount > 0 ? mSum / mCount : 0;
        periodAvgSub = habit.type === 'weight' ? 'kg' : '/ 5';
      }
    }

    if (!isMeasureType) {
      const avgUnitName = isQuitType
        ? t('daysUnit')
        : displayHabitUnit(habit.unit, habit.unitPlural, 2, lang);
      if (activeAvgUnit === 'month') {
        periodAvg = periodTotal / Math.max(1, elapsedSpanMonths);
        periodAvgSub = t('statsUnitPerMonth', { unit: avgUnitName });
      } else if (activeAvgUnit === 'week') {
        const weeks = Math.max(1, Math.ceil(elapsedSpanDays / 7));
        periodAvg = periodTotal / weeks;
        periodAvgSub = t('statsUnitPerWeek', { unit: avgUnitName });
      } else if (activeAvgUnit === 'day') {
        periodAvg = periodTotal / Math.max(1, elapsedSpanDays);
        periodAvgSub = t('statsUnitPerDay', { unit: avgUnitName });
      } else {
        periodAvg = periodTotal / Math.max(1, elapsedSpanHours);
        periodAvgSub = t('statsUnitPerHour', { unit: avgUnitName });
      }
    }

    const maxBarVal = Math.max(
      statsPeriod === 'month' || statsPeriod === 'week'
        ? isMeasureType
          ? habit.type === 'mood'
            ? 5
            : 1
          : isQuitType
            ? 1
            : targetVal
        : 1,
      ...bars.map((b) => b.value),
    );

    // 2. Streaks & Habit Records (Daily / Weekly / Monthly / Yearly)
    const streakRuns = getHabitStreakRuns(habit, totalsByDate, todayKey, skipByDate);
    let longestRun = streakRuns[0] || null;
    for (const r of streakRuns) {
      if (!longestRun || r.length > longestRun.length || (r.length === longestRun.length && r.endKey > longestRun.endKey)) {
        longestRun = r;
      }
    }

    const weekSums = new Map<string, number>();
    const monthSums = new Map<string, number>();
    const yearSums = new Map<string, number>();
    const weekdaySums = new Array<number>(7).fill(0);
    const weekdayCounts = new Array<number>(7).fill(0);
    const monthWeekSums = new Array<number>(5).fill(0);
    const monthWeekSlots = new Array<Set<string>>(5)
      .fill(null as unknown as Set<string>)
      .map(() => new Set<string>());
    const calMonthSums = new Array<number>(12).fill(0);
    const calMonthYears = new Array<Set<string>>(12)
      .fill(null as unknown as Set<string>)
      .map(() => new Set<string>());

    let bestDayKey = '';
    let bestDayVal = 0;
    let totalDaysSpanned = 0;

    let scan = earliestKey;
    for (let guard = 0; guard < 1850 && scan <= todayKey; guard += 1) {
      totalDaysSpanned += 1;
      const dt = parseDateKey(scan);
      const val = isMeasureType
        ? measureByDate.has(scan)
          ? habit.type === 'weight'
            ? measureByDate.get(scan)!
            : measureByDate.get(scan)!
          : 0
        : getDayVal(scan);
      const metricForRank = isMeasureType ? (measureByDate.has(scan) ? 1 : 0) : val;

      if (val > 0 && (val > bestDayVal || (val === bestDayVal && scan > bestDayKey))) {
        bestDayVal = val;
        bestDayKey = scan;
      }

      const monKey = getMondayKey(scan);
      weekSums.set(monKey, (weekSums.get(monKey) || 0) + metricForRank);

      const ymKey = scan.slice(0, 7);
      monthSums.set(ymKey, (monthSums.get(ymKey) || 0) + metricForRank);

      const yrKey = scan.slice(0, 4);
      yearSums.set(yrKey, (yearSums.get(yrKey) || 0) + metricForRank);

      const jsDay = dt.getDay();
      weekdaySums[jsDay] += metricForRank;
      weekdayCounts[jsDay] += 1;

      const dayOfMo = dt.getDate();
      const wIdx = Math.min(4, Math.floor((dayOfMo - 1) / 7));
      monthWeekSums[wIdx] += metricForRank;
      monthWeekSlots[wIdx].add(ymKey);

      const m0 = dt.getMonth();
      calMonthSums[m0] += metricForRank;
      calMonthYears[m0].add(yrKey);

      scan = addDays(scan, 1);
    }

    let bestWeekMon = '';
    let bestWeekVal = 0;
    for (const [wk, v] of weekSums.entries()) {
      if (v > 0 && (v > bestWeekVal || (v === bestWeekVal && wk > bestWeekMon))) {
        bestWeekVal = v;
        bestWeekMon = wk;
      }
    }

    let bestMonthYm = '';
    let bestMonthVal = 0;
    for (const [ym, v] of monthSums.entries()) {
      if (v > 0 && (v > bestMonthVal || (v === bestMonthVal && ym > bestMonthYm))) {
        bestMonthVal = v;
        bestMonthYm = ym;
      }
    }

    let bestYearKey = '';
    let bestYearVal = 0;
    for (const [yr, v] of yearSums.entries()) {
      if (v > 0 && (v > bestYearVal || (v === bestYearVal && yr > bestYearKey))) {
        bestYearVal = v;
        bestYearKey = yr;
      }
    }

    // 3. Peak Activity Patterns
    const hourSums = new Array<number>(24).fill(0);
    let hasHourActivity = false;
    for (const e of habitEntries) {
      if (e.dateKey > todayKey) continue;
      if (isMeasureType) {
        if (e.kind !== 'measure') continue;
        const dt = new Date(e.occurredAt);
        const hr = Number.isNaN(dt.getTime()) ? 0 : dt.getHours();
        hourSums[hr] += 1;
        hasHourActivity = true;
      } else if (!isQuitType) {
        if (e.kind !== 'progress' || e.value <= 0) continue;
        const dt = new Date(e.occurredAt);
        const hr = Number.isNaN(dt.getTime()) ? 0 : dt.getHours();
        hourSums[hr] += e.value;
        hasHourActivity = true;
      }
    }

    let bestHour = -1;
    let bestHourSum = 0;
    if (hasHourActivity) {
      for (let h = 0; h < 24; h += 1) {
        if (hourSums[h] > bestHourSum) {
          bestHourSum = hourSums[h];
          bestHour = h;
        }
      }
    }
    const bestHourAvg = bestHour >= 0 ? bestHourSum / Math.max(1, totalDaysSpanned) : 0;

    let bestWeekday = -1;
    let bestWeekdayAvg = 0;
    for (const d of [1, 2, 3, 4, 5, 6, 0]) {
      const cnt = weekdayCounts[d];
      if (cnt > 0 && weekdaySums[d] > 0) {
        const avg = weekdaySums[d] / cnt;
        if (avg > bestWeekdayAvg) {
          bestWeekdayAvg = avg;
          bestWeekday = d;
        }
      }
    }

    let bestMonthWeekIdx = -1;
    let bestMonthWeekAvg = 0;
    for (let i = 0; i < 5; i += 1) {
      const occ = monthWeekSlots[i].size;
      if (occ > 0 && monthWeekSums[i] > 0) {
        const avg = monthWeekSums[i] / occ;
        if (avg > bestMonthWeekAvg) {
          bestMonthWeekAvg = avg;
          bestMonthWeekIdx = i;
        }
      }
    }

    let bestCalMonth0 = -1;
    let bestCalMonthAvg = 0;
    for (let m0 = 0; m0 < 12; m0 += 1) {
      const occ = calMonthYears[m0].size;
      if (occ > 0 && calMonthSums[m0] > 0) {
        const avg = calMonthSums[m0] / occ;
        if (avg > bestCalMonthAvg) {
          bestCalMonthAvg = avg;
          bestCalMonth0 = m0;
        }
      }
    }

    return {
      bars,
      maxBarVal,
      periodLabel,
      periodTotal,
      periodAvg,
      periodTotalLabel,
      periodAvgLabel,
      periodTotalSub,
      periodAvgSub,
      avgCycle,
      activeAvgUnit,
      streakRuns,
      longestRun,
      bestDayKey,
      bestDayVal,
      bestWeekMon,
      bestWeekVal,
      bestMonthYm,
      bestMonthVal,
      bestYearKey,
      bestYearVal,
      bestHour,
      bestHourAvg,
      bestWeekday,
      bestWeekdayAvg,
      bestMonthWeekIdx,
      bestMonthWeekAvg,
      bestCalMonth0,
      bestCalMonthAvg,
    };
  }, [
    habit,
    habitEntries,
    lang,
    measureByDate,
    nowMs,
    resetDates,
    skipByDate,
    statsAnchorKey,
    statsAvgUnit,
    statsPeriod,
    t,
    todayKey,
    totalsByDate,
  ]);

  if (!habit) return null;

  const isMeasure = habit.type === 'mood' || habit.type === 'weight';
  const targetBased = isTargetHabit(habit);
  const goalType = habit.goalType || 'positive';
  const goalPeriod = habit.goalPeriod || 'day';
  const unit = displayHabitUnit(habit.unit, habit.unitPlural, habit.target, lang);
  const recordUnit =
    habit.type === 'quit'
      ? t('daysUnit')
      : habit.type === 'mood' || habit.type === 'weight'
        ? lang === 'vi'
          ? 'lần'
          : 'logs'
        : unit;
  const target = goalType === 'negative' ? Math.max(0, habit.target) : Math.max(1, habit.target);
  const isTimer = habit.type === 'timer';
  const customStep = getHabitStepAmount(habit);
  const step = isTimer && customStep <= 1 ? (target >= 30 ? 15 : target >= 10 ? 5 : 1) : customStep;

  const currentValue = totalsByDate.get(selectedDateKey) || 0;
  const periodValue = getHabitPeriodTotal(habit, totalsByDate, selectedDateKey);
  const selectedDaySkip = skipByDate.get(selectedDateKey);
  const selectedMeasureVal = measureByDate.get(selectedDateKey);
  const latestWeightOnDay =
    habit.type === 'weight'
      ? getLatestMeasureOnOrBefore(measureByDate, selectedDateKey)
      : null;

  const isCompletedOnSelected = isMeasure
    ? selectedMeasureVal !== undefined
    : habit.type !== 'quit' && isHabitGoalSatisfied(habit, periodValue);

  const progressRatio = isMeasure
    ? isCompletedOnSelected
      ? 1
      : 0
    : habit.type === 'quit'
      ? 0
      : goalType === 'none'
        ? periodValue > 0
          ? 1
          : 0
        : Math.min(1, Math.max(0, periodValue / Math.max(1, target)));
  const progressPercent = Math.round(progressRatio * 1000) / 10;

  const periodSuffix =
    goalPeriod === 'week'
      ? ` ${t('periodWeekSuffix')}`
      : goalPeriod === 'month'
        ? ` ${t('periodMonthSuffix')}`
        : goalPeriod === 'year'
          ? ` ${t('periodYearSuffix')}`
          : goalPeriod === 'custom'
            ? ` ${t('periodCustomSuffix', { n: habit.customPeriodDays || 2 })}`
            : '';

  const { currentStreak, bestStreak } = calculateHabitStreaks(
    habit,
    totalsByDate,
    todayKey,
    nowMs,
    skipByDate,
  );
  const grid = getMonthCalendarGrid(viewYear, viewMonth0);
  const weekdayHeaders = getWeekdayHeaders(lang);
  const segmentCount = getHabitSegmentCount(habit);

  const selectedDayEntries = habitEntries.filter((e) => e.dateKey === selectedDateKey);
  const resetHistory = habitEntries.filter((e) => e.kind === 'reset');

  const [, selMonthNum, selDayNum] = selectedDateKey.split('-').map(Number);
  const selectedBadgeLabel =
    lang === 'vi'
      ? `Tháng ${selMonthNum} ${selDayNum}`
      : `${EN_SHORT_MONTHS[(selMonthNum || 1) - 1]} ${selDayNum}`;

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth0 + delta, 1, 12, 0, 0, 0);
    setViewYear(dt.getFullYear());
    setViewMonth0(dt.getMonth());
  };

  const jumpToToday = () => {
    const dt = parseDateKey(todayKey);
    setSelectedDateKey(todayKey);
    setViewYear(dt.getFullYear());
    setViewMonth0(dt.getMonth());
  };

  const shiftStatsAnchor = (delta: number) => {
    setSelectedBarIdx(null);
    const dt = parseDateKey(statsAnchorKey);
    if (statsPeriod === 'year') {
      dt.setFullYear(dt.getFullYear() + delta);
      setStatsAnchorKey(formatDateKey(dt));
    } else if (statsPeriod === 'month') {
      dt.setDate(1);
      dt.setMonth(dt.getMonth() + delta);
      setStatsAnchorKey(formatDateKey(dt));
    } else if (statsPeriod === 'week') {
      setStatsAnchorKey(addDays(statsAnchorKey, delta * 7));
    } else if (statsPeriod === 'day') {
      setStatsAnchorKey(addDays(statsAnchorKey, delta));
    }
  };

  const handleSelectCalendarDate = (dateKey: string, inMonth: boolean) => {
    if (dateKey > todayKey) return;
    setSelectedDateKey(dateKey);
    if (!inMonth) {
      const dt = parseDateKey(dateKey);
      setViewYear(dt.getFullYear());
      setViewMonth0(dt.getMonth());
    }
  };

  const openInputModal = () => {
    if (isMeasure) {
      onOpenMeasureModal(habit, selectedDateKey);
      return;
    }
    setInputMode('set');
    setInputAmount(String(currentValue));
    setInputNote('');
    setInputModalOpen(true);
  };

  const openSkipModal = () => {
    setSkipMode(selectedDaySkip === 'preserve' ? 'preserve' : 'fail');
    setSkipNote('');
    setSkipNoteOpen(false);
    setSkipModalOpen(true);
  };

  const openEditEntry = (entry: HabitEntry) => {
    setEditingEntry(entry);
    setEditEntryVal(String(entry.value));
    setEditEntryNote(entry.note || '');
  };

  const quitDisplay =
    habit.type === 'quit'
      ? selectedDateKey === todayKey
        ? formatQuitDuration(habit.quitStartedAt, nowMs, lang)
        : (() => {
            const d = getQuitDaysOnDate(
              habit,
              habitEntries,
              selectedDateKey,
              dayRolloverHour,
              resetDates,
            );
            return d === null
              ? { line1: '—', line2: '' }
              : { line1: t('quitDaysCount', { n: d }), line2: '' };
          })()
      : null;

  return (
    <div className="pb-24 lg:pb-10">
      {/* Top Header Bar */}
      <header className="flex items-center justify-between gap-2 pt-2 pb-3 lg:pb-4 lg:mb-4 lg:border-b lg:border-[var(--border-subtle)] relative">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('back')}
          className="h-10 w-10 lg:h-9 lg:w-9 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer shrink-0 transition-colors"
        >
          <ChevronLeft className="w-5 h-5 lg:w-4 lg:h-4" />
        </button>

        <div className="min-w-0 text-center px-2">
          <h1 className="text-[17px] lg:text-xl font-semibold tracking-[-0.01em] truncate">
            {habit.name}
          </h1>
          {habit.description?.trim() ? (
            <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
              {habit.description.trim()}
            </p>
          ) : null}
        </div>

        <div className="relative flex items-center rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onEditHabit(habit)}
            title={t('editHabitTitle')}
            aria-label={t('editHabitTitle')}
            className="h-9 w-9 lg:h-8 lg:w-8 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors"
          >
            <Flag className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen((v) => !v);
              setConfirmDeleteHabit(false);
            }}
            title={t('detailMoreActions')}
            aria-label={t('detailMoreActions')}
            className="h-9 w-9 lg:h-8 lg:w-8 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {menuOpen ? (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => {
                  setMenuOpen(false);
                  setConfirmDeleteHabit(false);
                }}
              />
              <div className="absolute right-0 top-11 z-50 w-52 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shadow-2xl p-1.5 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onEditHabit(habit);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{t('editHabitTitle')}</span>
                </button>
                {!confirmDeleteHabit ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteHabit(true)}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('detailDeleteHabit')}</span>
                  </button>
                ) : (
                  <div className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2">
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {t('detailDeleteConfirm', { name: habit.name })}
                    </div>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1 h-7 text-[11px]"
                        onClick={() => setConfirmDeleteHabit(false)}
                      >
                        {t('cancel')}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        className="flex-1 h-7 text-[11px]"
                        onClick={() => {
                          setMenuOpen(false);
                          onDeleteHabit(habit);
                          onClose();
                        }}
                      >
                        {t('delete')}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </header>

      {/* 3-Tab Subheader (Mobile underline tabs / Desktop shadcn pill segmented control) */}
      <div className="grid grid-cols-3 border-b border-[var(--border-subtle)] mb-4 lg:inline-grid lg:grid-cols-3 lg:border lg:rounded-full lg:bg-[var(--bg-surface-2)] lg:p-1 lg:gap-1 lg:mb-6">
        {(
          [
            { id: 'track', label: t('detailTabTrack') },
            { id: 'stats', label: t('detailTabStats') },
            { id: 'activity', label: t('detailTabActivity') },
          ] as Array<{ id: DetailTab; label: string }>
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'relative py-2.5 lg:py-1.5 lg:px-4 lg:rounded-full text-xs sm:text-[13px] font-medium transition-colors cursor-pointer truncate px-1',
                active
                  ? 'text-[var(--text-primary)] font-semibold lg:bg-[var(--bg-surface-elevated)] lg:shadow-2xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]',
              )}
            >
              {tab.label}
              {active ? (
                <span className="lg:hidden absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-[var(--text-primary)]" />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* TAB 1: TRACK (Theo dõi) */}
      {activeTab === 'track' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
          <div className="lg:col-span-5 lg:rounded-2xl lg:border lg:border-[var(--border-subtle)] lg:bg-[var(--bg-surface)] lg:p-4 space-y-4">
          {/* Compact Month Calendar with proportional segment progress bars inside tiles */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] text-[var(--text-muted)] pb-0.5">
              {weekdayHeaders.map((w) => (
                <div key={w}>{w}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {grid.map((cell) => {
                const isSelected = cell.dateKey === selectedDateKey;
                const isToday = cell.dateKey === todayKey;
                const isFuture = cell.dateKey > todayKey;
                const daySkip = !isFuture ? skipByDate.get(cell.dateKey) : undefined;

                let cellRatio = 0;
                if (!isFuture) {
                  if (habit.type === 'quit') {
                    const qLevel = getQuitDayIntensity(
                      habit,
                      cell.dateKey,
                      todayKey,
                      resetDates,
                      habitEntries,
                    );
                    cellRatio = qLevel === 4 ? 1 : qLevel === 1 ? 0.2 : 0;
                  } else if (isMeasure) {
                    const mVal = measureByDate.get(cell.dateKey);
                    cellRatio = mVal !== undefined ? (habit.type === 'mood' ? mVal / 5 : 1) : 0;
                  } else {
                    const dv = totalsByDate.get(cell.dateKey) || 0;
                    cellRatio =
                      goalType === 'none'
                        ? dv > 0
                          ? 1
                          : 0
                        : Math.min(1, dv / Math.max(1, target));
                  }
                }
                const hasAnyProgress = cellRatio > 0;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    disabled={isFuture}
                    onClick={() => handleSelectCalendarDate(cell.dateKey, cell.inMonth)}
                    className={cn(
                      'h-10 rounded-xl flex flex-col items-center justify-between py-1.5 px-1.5 transition-all select-none',
                      !cell.inMonth && 'opacity-35',
                      isFuture && 'opacity-30 cursor-not-allowed',
                      !isFuture && 'cursor-pointer',
                      isSelected
                        ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] font-semibold'
                        : 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]',
                    )}
                  >
                    <span
                      className={cn(
                        'text-[13px] leading-none tabular-nums',
                        isToday && !isSelected && 'underline underline-offset-2 font-bold',
                      )}
                    >
                      {cell.dayNumber}
                    </span>

                    {!hasAnyProgress && daySkip ? (
                      <span
                        className={cn(
                          'text-[9px] leading-none font-bold',
                          isSelected ? 'text-[var(--pill-fg)]/80' : 'text-[var(--text-muted)]',
                        )}
                      >
                        {daySkip === 'preserve' ? '»' : '×'}
                      </span>
                    ) : (
                      <span
                        style={{
                          gridTemplateColumns: `repeat(${segmentCount}, minmax(0, 1fr))`,
                          gap: segmentCount > 8 ? '1px' : '2px',
                        }}
                        className="w-full grid pt-1"
                      >
                        {Array.from({ length: segmentCount }, (_, segIdx) => {
                          const segStart = segIdx / segmentCount;
                          const segEnd = (segIdx + 1) / segmentCount;
                          const segFill = Math.min(
                            1,
                            Math.max(0, (cellRatio - segStart) / (segEnd - segStart)),
                          );

                          return (
                            <span
                              key={segIdx}
                              className={cn(
                                'h-[3px] rounded-full overflow-hidden block',
                                !hasAnyProgress
                                  ? 'bg-transparent'
                                  : isSelected
                                    ? 'bg-[var(--pill-fg)]/25'
                                    : 'bg-[var(--border-strong)]/40',
                              )}
                            >
                              {segFill > 0 ? (
                                <span
                                  style={{ width: `${Math.round(segFill * 100)}%` }}
                                  className={cn(
                                    'block h-full rounded-full transition-[width] duration-200',
                                    isSelected ? 'bg-[var(--pill-fg)]' : 'bg-[var(--text-primary)]',
                                  )}
                                />
                              ) : null}
                            </span>
                          );
                        })}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Streak + Date Label + Month Shift Row */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="h-10 px-3.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums">
              {habit.type === 'quit' ? (
                <>
                  <Ban className="w-4 h-4 text-[var(--text-secondary)]" />
                  <span>{currentStreak}</span>
                </>
              ) : habit.type === 'mood' ? (
                <Smile className="w-4 h-4 text-[var(--text-secondary)]" />
              ) : habit.type === 'weight' ? (
                <Scale className="w-4 h-4 text-[var(--text-secondary)]" />
              ) : (
                <>
                  {habit.type === 'journal' ? (
                    <NotebookPen className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                  ) : null}
                  <span
                    className={
                      currentStreak > 0 ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                    }
                  >
                    {currentStreak}
                  </span>
                  <Flame
                    className={cn(
                      'w-4 h-4',
                      currentStreak > 0
                        ? 'fill-current text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)]',
                    )}
                  />
                </>
              )}
            </div>

            <button
              type="button"
              onClick={jumpToToday}
              title={formatMonthYear(viewYear, viewMonth0, lang)}
              className="flex-1 h-10 px-4 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] truncate cursor-pointer"
            >
              {selectedBadgeLabel}
            </button>

            <div className="h-10 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] inline-flex items-center p-1 gap-0.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label={t('prevWeek')}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={jumpToToday}
                aria-label={t('today')}
                className="w-8 h-8 rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] flex items-center justify-center cursor-pointer"
              >
                <Calendar className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label={t('nextWeek')}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="lg:rounded-2xl lg:border lg:border-[var(--border-subtle)] lg:bg-[var(--bg-surface)] lg:p-5 space-y-4">

          {/* Center Hero Control: [ - ]   [ Square Progress Box ]   [ + ] */}
          {targetBased ? (
            <div className="flex items-center justify-center gap-4 sm:gap-6 py-2">
              <button
                type="button"
                disabled={currentValue <= 0}
                onClick={() => {
                  const subtractAmt = Math.min(currentValue, step);
                  if (subtractAmt > 0) {
                    onAdjustDayProgress(habit, selectedDateKey, -subtractAmt);
                  }
                }}
                aria-label={t('detailDecreaseAria', { step, unit })}
                className="w-12 h-12 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--border-strong)] active:scale-95 transition-all disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <Minus className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={openInputModal}
                className="relative w-40 h-40 rounded-[26px] bg-[var(--bg-surface)] flex flex-col items-center justify-center px-3 text-center cursor-pointer active:scale-[0.98] transition-transform overflow-hidden"
              >
                <span
                  aria-hidden="true"
                  style={{ height: `${progressPercent}%` }}
                  className="pointer-events-none absolute inset-x-0 bottom-0 bg-[var(--pill-bg)]/[0.06] transition-[height] duration-300"
                />

                <SegmentedProgressBorder
                  size={160}
                  radius={23}
                  strokeWidth={3.8}
                  segments={segmentCount}
                  ratio={progressRatio}
                  trackColor="var(--border-strong)"
                  progressColor={habit.color || 'var(--text-primary)'}
                  trackOpacity={segmentCount > 1 ? 0.45 : 0.35}
                />

                <div className="relative z-10 text-xl font-bold tabular-nums leading-tight">
                  {goalPeriod !== 'day' ? periodValue : currentValue} {unit}
                </div>
                <div className="relative z-10 text-xs text-[var(--text-secondary)] mt-1.5 tabular-nums">
                  {goalType === 'none'
                    ? t('goalNoTargetLabel')
                    : goalType === 'negative'
                      ? `${t('goalAtMost')}: ${habit.target} ${unit}${periodSuffix}`
                      : `${t('detailTargetLine', { target: habit.target, unit })}${periodSuffix}`}
                </div>
                {selectedDaySkip && currentValue < target ? (
                  <div className="relative z-10 text-[10px] font-medium text-[var(--text-muted)] mt-1.5 px-2 py-0.5 rounded-md bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                    {selectedDaySkip === 'preserve'
                      ? t('skipStatusPreserveBadge')
                      : t('skipStatusFailBadge')}
                  </div>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => onAdjustDayProgress(habit, selectedDateKey, step)}
                aria-label={t('detailIncreaseAria', { step, unit })}
                className="w-12 h-12 rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] flex items-center justify-center hover:opacity-90 active:scale-95 transition-all cursor-pointer"
              >
                <Plus className="w-5 h-5 stroke-[2.5]" />
              </button>
            </div>
          ) : habit.type === 'quit' ? (
            <div className="flex flex-col items-center gap-3 py-2">
              <div className="w-44 h-40 rounded-[26px] border-2 border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col items-center justify-center px-4 text-center">
                <div className="text-xl font-bold tabular-nums">{quitDisplay?.line1}</div>
                {quitDisplay?.line2 ? (
                  <div className="text-sm text-[var(--text-secondary)] mt-1 tabular-nums">
                    {quitDisplay.line2}
                  </div>
                ) : null}
                <div className="text-[11px] text-[var(--text-muted)] mt-2">
                  {t('detailQuitSub')}
                </div>
              </div>
              {selectedDateKey === todayKey ? (
                <Button variant="secondary" onClick={() => onOpenQuitReset(habit)}>
                  <RotateCw className="w-4 h-4" />
                  {t('detailQuitResetBtn')}
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 py-2">
              <button
                type="button"
                onClick={() => onOpenMeasureModal(habit, selectedDateKey)}
                className="w-44 h-40 rounded-[26px] border-2 border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-surface)] flex flex-col items-center justify-center px-4 text-center cursor-pointer transition-colors"
              >
                <div className="text-xl font-bold tabular-nums">
                  {habit.type === 'mood'
                    ? selectedMeasureVal !== undefined
                      ? getMoodLabel(selectedMeasureVal, lang)
                      : t('notLogged')
                    : latestWeightOnDay
                      ? `${latestWeightOnDay.value} kg`
                      : '— kg'}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-2">{t('detailTapToLog')}</div>
              </button>
            </div>
          )}

          {/* 4-Button Quick Action Row (# Nhập | Bộ hẹn giờ | >> Bỏ qua | Ghi chú) */}
          {targetBased ? (
            <div className="grid grid-cols-12 gap-2">
              <button
                type="button"
                onClick={openInputModal}
                className="col-span-4 h-11 lg:h-10 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs sm:text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Hash className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>{t('detailActionInput')}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenTimer(habit)}
                className="col-span-4 h-11 lg:h-10 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs sm:text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Timer className="w-4 h-4 text-[var(--text-secondary)]" />
                <span className="truncate">{t('detailActionTimer')}</span>
              </button>

              <button
                type="button"
                onClick={openSkipModal}
                title={t('detailActionSkip')}
                aria-label={t('detailActionSkip')}
                className={cn(
                  'col-span-2 h-11 lg:h-10 rounded-full border flex items-center justify-center cursor-pointer transition-colors',
                  selectedDaySkip
                    ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                    : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                )}
              >
                <FastForward className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setNoteOpen((v) => !v)}
                title={t('detailActionNote')}
                aria-label={t('detailActionNote')}
                className={cn(
                  'col-span-2 h-11 lg:h-10 rounded-full border flex items-center justify-center cursor-pointer transition-colors',
                  noteOpen
                    ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                    : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                )}
              >
                <SquarePen className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex justify-center">
              <Button variant="secondary" onClick={() => setNoteOpen((v) => !v)}>
                <SquarePen className="w-4 h-4" />
                {t('detailActionNote')}
              </Button>
            </div>
          )}

          {/* Inline Note Composer */}
          {noteOpen ? (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = noteInput.trim();
                if (!trimmed) return;
                onAddNote(habit, selectedDateKey, trimmed);
                setNoteInput('');
                setNoteOpen(false);
              }}
            >
              <Input
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder={t('addQuickNotePlaceholder')}
              />
              <Button type="submit" variant="primary" size="icon" title={t('saveNote')}>
                <Send className="w-4 h-4" />
              </Button>
            </form>
          ) : null}
            </div>

          {/* Selected Day Entry Cards */}
          {selectedDayEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 p-4 text-center text-xs text-[var(--text-muted)]">
              {t('detailNoLogsDay')}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {selectedDayEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => openEditEntry(entry)}
                  className="rounded-2xl bg-[var(--bg-surface-2)] lg:bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] px-3 py-3.5 text-center transition-colors cursor-pointer"
                >
                  <div className="text-[14px] font-bold tabular-nums text-[var(--text-primary)] truncate">
                    {entry.kind === 'progress'
                      ? `${entry.value} ${unit}`
                      : entry.kind === 'measure'
                        ? habit.type === 'mood'
                          ? getMoodLabel(entry.value, lang)
                          : `${entry.value} kg`
                        : entry.kind === 'reset'
                          ? t('resetWithDuration', {
                              duration: formatDurationVerbose(entry.value, lang),
                            })
                          : entry.kind === 'skip'
                            ? entry.value >= 1
                              ? t('skipStatusPreserveBadge')
                              : t('skipStatusFailBadge')
                            : t('noteLabel')}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] tabular-nums mt-1">
                    {formatEntryDateTime(entry)}
                  </div>
                  {entry.note ? (
                    <div className="text-[11px] text-[var(--text-secondary)] truncate mt-1">
                      {entry.note}
                    </div>
                  ) : null}
                </button>
              ))}
            </div>
          )}
          </div>
        </div>
      ) : null}

      {/* TAB 2: STATS (Thống kê) */}
      {activeTab === 'stats' && analytics ? (
        <div className="space-y-4 lg:space-y-5">
          {/* Desktop combined Period Controls + Navigator */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            {/* 5 Period Filter Pills (Tất cả | Năm | Tháng | Tuần | Ngày) */}
            <div className="grid grid-cols-5 gap-1.5 lg:inline-grid lg:grid-cols-5 lg:gap-1 lg:rounded-full lg:bg-[var(--bg-surface-2)] lg:border lg:border-[var(--border-subtle)] lg:p-1">
              {(
                [
                  { id: 'all', label: t('statsPeriodAll') },
                  { id: 'year', label: t('statsPeriodYear') },
                  { id: 'month', label: t('statsPeriodMonth') },
                  { id: 'week', label: t('statsPeriodWeek') },
                  { id: 'day', label: t('statsPeriodDay') },
                ] as Array<{ id: StatsPeriod; label: string }>
              ).map((p) => {
                const active = statsPeriod === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setStatsPeriod(p.id);
                      setStatsAvgUnit(AVG_CYCLE_BY_PERIOD[p.id][0]);
                      setSelectedBarIdx(null);
                    }}
                    className={cn(
                      'h-9 lg:h-7 rounded-full lg:px-3 text-xs font-medium transition-colors cursor-pointer truncate px-1',
                      active
                        ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] lg:bg-[var(--bg-surface-elevated)] lg:text-[var(--text-primary)] font-semibold'
                        : 'bg-[var(--bg-surface-2)] lg:bg-transparent border lg:border-0 border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* Period Label + < | Hôm nay | > Navigator */}
            <div className="flex items-center justify-between lg:justify-end gap-3">
              <div className="text-[15px] font-semibold tracking-[-0.01em] truncate">
                {analytics.periodLabel}
              </div>
              {statsPeriod !== 'all' ? (
                <div className="h-9 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] inline-flex items-center p-1 gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => shiftStatsAnchor(-1)}
                    aria-label={t('prevWeek')}
                    className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatsAnchorKey(todayKey);
                      setSelectedBarIdx(null);
                    }}
                    className="px-3 h-7 rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] text-xs font-semibold cursor-pointer"
                  >
                    {t('today')}
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftStatsAnchor(1)}
                    aria-label={t('nextWeek')}
                    className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          {/* Chart + 2 KPI Cards Split on Desktop */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-stretch">
            {/* shadcn Contribution History Bar Chart Card */}
            <div className="lg:col-span-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-2 min-h-[20px]">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  {analytics.periodLabel}
                </span>
                {selectedBarIdx !== null && analytics.bars[selectedBarIdx] ? (
                  <div className="flex items-center gap-2 text-xs tabular-nums">
                    <span className="text-[var(--text-secondary)]">
                      {analytics.bars[selectedBarIdx].tooltipLabel}
                    </span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {formatStatNum(analytics.bars[selectedBarIdx].value)} {recordUnit}
                    </span>
                  </div>
                ) : null}
              </div>

              <div>
                <div className="h-32 sm:h-36 lg:h-48 flex items-end gap-[3px] sm:gap-1 border-b border-[var(--border-subtle)] pt-2">
                  {analytics.bars.map((bar, idx) => {
                    const pct =
                      analytics.maxBarVal > 0
                        ? Math.min(100, Math.round((bar.value / analytics.maxBarVal) * 1000) / 10)
                        : 0;
                    const isSelectedBar = selectedBarIdx === idx;
                    const isPeakBar = analytics.maxBarVal > 0 && bar.value === analytics.maxBarVal;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedBarIdx(isSelectedBar ? null : idx)}
                        title={`${bar.tooltipLabel}: ${formatStatNum(bar.value)} ${recordUnit}`}
                        className="flex-1 h-full flex items-end justify-center cursor-pointer group focus:outline-none"
                      >
                        {bar.value > 0 ? (
                          <span
                            style={{ height: `${Math.max(8, pct)}%` }}
                            className={cn(
                              'w-full max-w-[26px] rounded-t-md transition-all',
                              isSelectedBar
                                ? 'bg-[var(--pill-bg)] ring-1 ring-[var(--text-primary)]'
                                : selectedBarIdx === null && isPeakBar
                                  ? 'bg-[var(--pill-bg)] group-hover:opacity-90'
                                  : 'bg-gradient-to-b from-[var(--text-secondary)]/70 to-[var(--border-subtle)]/90 group-hover:from-[var(--text-primary)]/85 group-hover:to-[var(--text-secondary)]/60',
                            )}
                          />
                        ) : (
                          <span className="w-full h-0.5 bg-transparent" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* X-axis Labels */}
                <div className="flex items-start gap-[3px] sm:gap-1 pt-2">
                  {analytics.bars.map((bar, idx) => (
                    <div
                      key={idx}
                      className="flex-1 text-center text-[10px] leading-none text-[var(--text-muted)] tabular-nums overflow-visible whitespace-nowrap"
                    >
                      {bar.tickText || ''}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 2 Summary KPI Cards (Tổng {Period} | Trung bình {Period}) */}
            <div className="lg:col-span-4 grid grid-cols-2 lg:grid-cols-1 gap-2.5 lg:gap-3">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 text-center flex flex-col items-center justify-center">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {analytics.periodTotalLabel}
                </div>
                <div className="text-2xl lg:text-3xl font-bold tabular-nums mt-1.5">
                  {formatStatNum(analytics.periodTotal)}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  {analytics.periodTotalSub}
                </div>
              </div>

              {!isMeasure && analytics.avgCycle.length > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    const idx = analytics.avgCycle.indexOf(analytics.activeAvgUnit);
                    const next = analytics.avgCycle[(idx + 1) % analytics.avgCycle.length];
                    setStatsAvgUnit(next);
                  }}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] active:scale-[0.98] transition-all px-4 py-4 text-center cursor-pointer flex flex-col items-center justify-center"
                >
                  <div className="text-xs font-medium text-[var(--text-secondary)]">
                    {analytics.periodAvgLabel}
                  </div>
                  <div className="text-2xl lg:text-3xl font-bold tabular-nums mt-1.5">
                    {formatStatNum(analytics.periodAvg)}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] mt-0.5">
                    {analytics.periodAvgSub}
                  </div>
                  <div className="flex items-center justify-center gap-1 mt-2" aria-hidden="true">
                    {analytics.avgCycle.map((mode) => (
                      <span
                        key={mode}
                        className={cn(
                          'w-1.5 h-1.5 rounded-full transition-colors',
                          mode === analytics.activeAvgUnit
                            ? 'bg-[var(--text-primary)]'
                            : 'bg-[var(--border-strong)]/45',
                        )}
                      />
                    ))}
                  </div>
                </button>
              ) : (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 text-center flex flex-col items-center justify-center">
                  <div className="text-xs font-medium text-[var(--text-secondary)]">
                    {analytics.periodAvgLabel}
                  </div>
                  <div className="text-2xl lg:text-3xl font-bold tabular-nums mt-1.5">
                    {formatStatNum(analytics.periodAvg)}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] mt-0.5">
                    {analytics.periodAvgSub}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Section: Kỷ lục thói quen ? */}
          <div className="pt-1 space-y-3">
            <div className="flex items-center justify-center lg:justify-start gap-2">
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                {t('statsRecordsTitle')}
              </h2>
              <HelpBubble
                variant="pill"
                helpText={t('statsRecordsHelp')}
                ariaLabel={t('statsRecordsTitle')}
              />
            </div>

            {/* Longest Streak + View All Streaks */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
              <div className="lg:col-span-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 text-center lg:text-left lg:flex lg:items-center lg:justify-between">
                <div>
                  <div className="text-xs font-medium text-[var(--text-secondary)]">
                    {t('statsLongestStreak')}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums hidden lg:block">
                    {analytics.longestRun && bestStreak > 0
                      ? `(${formatDateDMY(analytics.longestRun.startKey)} - ${formatDateDMY(analytics.longestRun.endKey)})`
                      : t('statsNoStreakYet')}
                  </div>
                </div>
                <div className="text-2xl font-bold tabular-nums mt-1.5 lg:mt-0">
                  {bestStreak}{' '}
                  <span className="text-sm font-medium text-[var(--text-secondary)]">
                    {t('daysUnit')}
                  </span>
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums lg:hidden">
                  {analytics.longestRun && bestStreak > 0
                    ? `(${formatDateDMY(analytics.longestRun.startKey)} - ${formatDateDMY(analytics.longestRun.endKey)})`
                    : t('statsNoStreakYet')}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setAllStreaksOpen(true)}
                className="lg:col-span-4 w-full h-11 lg:h-auto rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer px-5"
              >
                <Flame className="w-4 h-4 fill-current" />
                <span>{t('statsViewAllStreaks')}</span>
              </button>
            </div>

            <div className="h-px bg-[var(--border-subtle)]" />

            {/* 4 Record Cards (4 columns on desktop, stacked on mobile) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 lg:gap-3">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 text-center">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('statsDailyRecord')}
                </div>
                <div className="text-2xl font-bold tabular-nums mt-1.5">
                  {analytics.bestDayVal > 0 ? (
                    <>
                      {formatStatNum(analytics.bestDayVal)}{' '}
                      <span className="text-sm font-medium text-[var(--text-secondary)]">
                        {isMeasure
                          ? habit.type === 'weight'
                            ? 'kg'
                            : '/ 5'
                          : recordUnit}
                      </span>
                    </>
                  ) : (
                    '—'
                  )}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                  {analytics.bestDayKey
                    ? t('statsRecordDateLabel', { val: formatDateDMY(analytics.bestDayKey) })
                    : t('statsNoRecordYet')}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 text-center">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('statsWeeklyRecord')}
                </div>
                <div className="text-2xl font-bold tabular-nums mt-1.5">
                  {analytics.bestWeekVal > 0 ? (
                    <>
                      {formatStatNum(analytics.bestWeekVal)}{' '}
                      <span className="text-sm font-medium text-[var(--text-secondary)]">
                        {recordUnit}
                      </span>
                    </>
                  ) : (
                    '—'
                  )}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                  {analytics.bestWeekMon
                    ? t('statsRecordWeekLabel', {
                        val: `${formatDateDMY(analytics.bestWeekMon)} - ${formatDateDMY(addDays(analytics.bestWeekMon, 6))}`,
                      })
                    : t('statsNoRecordYet')}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 text-center">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('statsMonthlyRecord')}
                </div>
                <div className="text-2xl font-bold tabular-nums mt-1.5">
                  {analytics.bestMonthVal > 0 ? (
                    <>
                      {formatStatNum(analytics.bestMonthVal)}{' '}
                      <span className="text-sm font-medium text-[var(--text-secondary)]">
                        {recordUnit}
                      </span>
                    </>
                  ) : (
                    '—'
                  )}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                  {analytics.bestMonthYm
                    ? (() => {
                        const [y, m] = analytics.bestMonthYm.split('-').map(Number);
                        return t('statsRecordMonthLabel', {
                          val: formatMonthYear(y, (m || 1) - 1, lang),
                        });
                      })()
                    : t('statsNoRecordYet')}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 text-center">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('statsYearlyRecord')}
                </div>
                <div className="text-2xl font-bold tabular-nums mt-1.5">
                  {analytics.bestYearVal > 0 ? (
                    <>
                      {formatStatNum(analytics.bestYearVal)}{' '}
                      <span className="text-sm font-medium text-[var(--text-secondary)]">
                        {recordUnit}
                      </span>
                    </>
                  ) : (
                    '—'
                  )}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                  {analytics.bestYearKey
                    ? t('statsRecordYearLabel', { val: analytics.bestYearKey })
                    : t('statsNoRecordYet')}
                </div>
              </div>
            </div>

            {/* 4 Peak Activity Insight Cards (4 columns on desktop, stacked on mobile) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 lg:gap-3 pt-1">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 text-center">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('statsPeakHourTitle')}
                </div>
                <div className="text-xl font-bold tabular-nums mt-1.5">
                  {analytics.bestHour >= 0
                    ? `${String(analytics.bestHour).padStart(2, '0')}:00 - ${String((analytics.bestHour + 1) % 24).padStart(2, '0')}:00`
                    : '—'}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                  {analytics.bestHour >= 0
                    ? t('statsAvgHourly', {
                        val: formatStatNum(analytics.bestHourAvg),
                        unit: recordUnit,
                      })
                    : t('statsNoRecordYet')}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 text-center">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('statsPeakWeekdayTitle')}
                </div>
                <div className="text-xl font-bold mt-1.5">
                  {analytics.bestWeekday >= 0
                    ? lang === 'vi'
                      ? VI_FULL_WEEKDAYS[analytics.bestWeekday]
                      : EN_FULL_WEEKDAYS[analytics.bestWeekday]
                    : '—'}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                  {analytics.bestWeekday >= 0
                    ? t('statsAvgDaily', {
                        val: formatStatNum(analytics.bestWeekdayAvg),
                        unit: recordUnit,
                      })
                    : t('statsNoRecordYet')}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 text-center">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('statsPeakMonthWeekTitle')}
                </div>
                <div className="text-xl font-bold mt-1.5">
                  {analytics.bestMonthWeekIdx >= 0
                    ? t('statsWeekNum', { n: analytics.bestMonthWeekIdx + 1 })
                    : '—'}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                  {analytics.bestMonthWeekIdx >= 0
                    ? t('statsAvgWeekly', {
                        val: formatStatNum(analytics.bestMonthWeekAvg),
                        unit: recordUnit,
                      })
                    : t('statsNoRecordYet')}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 text-center">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('statsPeakYearMonthTitle')}
                </div>
                <div className="text-xl font-bold mt-1.5">
                  {analytics.bestCalMonth0 >= 0
                    ? lang === 'vi'
                      ? t('statsMonthNum', { n: analytics.bestCalMonth0 + 1 })
                      : EN_FULL_MONTHS[analytics.bestCalMonth0]
                    : '—'}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                  {analytics.bestCalMonth0 >= 0
                    ? t('statsAvgMonthly', {
                        val: formatStatNum(analytics.bestCalMonthAvg),
                        unit: recordUnit,
                      })
                    : t('statsNoRecordYet')}
                </div>
              </div>
            </div>
          </div>

          {/* Quit Reset History if applicable */}
          {habit.type === 'quit' ? (
            <div className="space-y-2 pt-2">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                {t('quitHistoryTitle', { count: resetHistory.length })}
              </div>
              {resetHistory.length === 0 ? (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--text-muted)]">
                  {t('quitHistoryEmpty')}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {resetHistory.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold tabular-nums">
                          {t('keptForDuration', {
                            duration: formatDurationVerbose(item.value, lang),
                          })}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {item.dateKey} {item.note ? `· ${item.note}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(item.id)}
                        className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        title={t('deleteRecord')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* TAB 3: ACTIVITY HISTORY (Lịch sử hoạt động) */}
      {activeTab === 'activity' ? (
        <div className="space-y-3">
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = noteInput.trim();
              if (!trimmed) return;
              onAddNote(habit, selectedDateKey, trimmed);
              setNoteInput('');
            }}
          >
            <Input
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={t('addQuickNotePlaceholder')}
            />
            <Button type="submit" variant="primary" size="icon" title={t('saveNote')}>
              <Send className="w-4 h-4" />
            </Button>
          </form>

          {habitEntries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
              {t('noActivityYet')}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
              {habitEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold flex items-center gap-2 flex-wrap">
                      <span className="text-[var(--text-muted)] tabular-nums">
                        {formatEntryDateTime(entry)}
                      </span>
                      {entry.kind === 'progress' ? (
                        <span className="tabular-nums">
                          +{entry.value} {unit}
                        </span>
                      ) : entry.kind === 'measure' ? (
                        <span className="tabular-nums">
                          {habit.type === 'mood'
                            ? getMoodLabel(entry.value, lang)
                            : `${entry.value} kg`}
                        </span>
                      ) : entry.kind === 'reset' ? (
                        <span>
                          {t('resetWithDuration', {
                            duration: formatDurationVerbose(entry.value, lang),
                          })}
                        </span>
                      ) : entry.kind === 'skip' ? (
                        <span>
                          {entry.value >= 1
                            ? t('skipStatusPreserveBadge')
                            : t('skipStatusFailBadge')}
                        </span>
                      ) : (
                        <span>{t('noteLabel')}</span>
                      )}
                    </div>
                    {entry.note ? (
                      <div className="text-[11px] text-[var(--text-secondary)] mt-1 break-words">
                        {entry.note}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditEntry(entry)}
                      className="p-2 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors"
                      title={t('detailEditEntryTitle')}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      className="p-2 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors"
                      title={t('delete')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Modal: >> Bỏ qua mục thói quen (Skip Habit Entry) */}
      <ModalSheet
        open={skipModalOpen}
        onClose={() => setSkipModalOpen(false)}
        title={t('skipModalTitle')}
        subtitle={formatModalDate(selectedDateKey, lang)}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3">
          {/* Option 1: Đánh dấu thất bại */}
          <button
            type="button"
            onClick={() => setSkipMode('fail')}
            className={cn(
              'w-full flex items-start gap-3.5 rounded-2xl p-3 text-left border transition-colors cursor-pointer',
              skipMode === 'fail'
                ? 'bg-[var(--bg-surface-2)] border-[var(--border-strong)]'
                : 'bg-transparent border-[var(--border-subtle)] hover:bg-[var(--bg-surface-2)]/50',
            )}
          >
            <span
              className={cn(
                'mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0',
                skipMode === 'fail'
                  ? 'border-[var(--pill-bg)]'
                  : 'border-[var(--text-muted)]',
              )}
            >
              {skipMode === 'fail' ? (
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--pill-bg)]" />
              ) : null}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                {t('skipFailTitle')}
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                {t('skipFailDesc')}
              </p>
            </div>
          </button>

          {/* Option 2: Giữ chuỗi liên tiếp của tôi */}
          <button
            type="button"
            onClick={() => setSkipMode('preserve')}
            className={cn(
              'w-full flex items-start gap-3.5 rounded-2xl p-3 text-left border transition-colors cursor-pointer',
              skipMode === 'preserve'
                ? 'bg-[var(--bg-surface-2)] border-[var(--border-strong)]'
                : 'bg-transparent border-[var(--border-subtle)] hover:bg-[var(--bg-surface-2)]/50',
            )}
          >
            <span
              className={cn(
                'mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0',
                skipMode === 'preserve'
                  ? 'border-[var(--pill-bg)]'
                  : 'border-[var(--text-muted)]',
              )}
            >
              {skipMode === 'preserve' ? (
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--pill-bg)]" />
              ) : null}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                {t('skipPreserveTitle')}
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                {t('skipPreserveDesc')}
              </p>
            </div>
          </button>

          <div className="h-px bg-[var(--border-subtle)]" />

          {/* Attach journal note row */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSkipNoteOpen((v) => !v)}
              className="flex-1 h-11 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] px-4 text-xs font-medium text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
            >
              {t('skipAttachJournalNote')}
            </button>
            <button
              type="button"
              onClick={() => setSkipNoteOpen((v) => !v)}
              aria-label={t('skipAttachJournalNote')}
              className={cn(
                'w-11 h-11 rounded-full border flex items-center justify-center cursor-pointer transition-colors shrink-0',
                skipNoteOpen
                  ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                  : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]',
              )}
            >
              <SquarePen className="w-4 h-4" />
            </button>
          </div>

          {skipNoteOpen ? (
            <Input
              autoFocus
              value={skipNote}
              onChange={(e) => setSkipNote(e.target.value)}
              placeholder={t('addQuickNotePlaceholder')}
            />
          ) : null}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <Button
              type="button"
              variant="secondary"
              className="h-11"
              onClick={() => setSkipModalOpen(false)}
            >
              <X className="w-4 h-4" />
              <span>{t('cancel')}</span>
            </Button>
            <Button
              type="button"
              variant="primary"
              className="h-11"
              onClick={() => {
                onSkipDay(habit, selectedDateKey, skipMode, skipNote);
                setSkipModalOpen(false);
              }}
            >
              <XCircle className="w-4 h-4" />
              <span>{t('skipConfirmBtn')}</span>
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Modal: View All Streaks */}
      <ModalSheet
        open={allStreaksOpen}
        onClose={() => setAllStreaksOpen(false)}
        title={t('statsAllStreaksTitle', { count: analytics?.streakRuns.length || 0 })}
        maxWidthClass="max-w-md"
      >
        {!analytics || analytics.streakRuns.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
            {t('statsNoStreakYet')}
          </div>
        ) : (
          <div className="space-y-2">
            {[...analytics.streakRuns].reverse().map((run, idx) => (
              <div
                key={`${run.startKey}-${idx}`}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold tabular-nums flex items-center gap-2">
                    <Flame className="w-4 h-4 fill-current shrink-0" />
                    <span>
                      {run.length} {t('daysUnit')}
                    </span>
                    {run.isCurrent ? (
                      <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)]">
                        {t('statsActiveStreakBadge')}
                      </span>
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
      </ModalSheet>

      {/* Modal: # Nhập (Set Day Total or Add Amount) */}
      <ModalSheet
        open={inputModalOpen}
        onClose={() => setInputModalOpen(false)}
        title={t('detailSetTotalTitle', { date: formatFullDate(selectedDateKey, lang) })}
        subtitle={t('quickModalSub', {
          date: formatFullDate(selectedDateKey, lang),
          current: currentValue,
          target: habit.target,
          unit,
        })}
        maxWidthClass="max-w-md"
      >
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setInputMode('set');
              setInputAmount(String(currentValue));
            }}
            className={cn(
              'h-9 rounded-full text-xs font-semibold border cursor-pointer transition-colors',
              inputMode === 'set'
                ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
            )}
          >
            {t('detailSetTotalMode')}
          </button>
          <button
            type="button"
            onClick={() => {
              setInputMode('add');
              setInputAmount(String(step));
            }}
            className={cn(
              'h-9 rounded-full text-xs font-semibold border cursor-pointer transition-colors',
              inputMode === 'add'
                ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
            )}
          >
            {t('detailAddAmountMode')}
          </button>
        </div>

        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = Math.max(0, Math.round(Number(inputAmount) || 0));
            if (inputMode === 'set') {
              onSetDayTotal(habit, selectedDateKey, parsed, inputNote.trim());
            } else if (parsed > 0) {
              onAdjustDayProgress(habit, selectedDateKey, parsed);
            }
            setInputModalOpen(false);
          }}
        >
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              {t('detailValueLabel', { unit })}
            </label>
            <Input
              type="number"
              min={0}
              max={10000}
              autoFocus
              value={inputAmount}
              onChange={(e) => setInputAmount(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              {t('optionalNoteLabel')}
            </label>
            <Input
              value={inputNote}
              onChange={(e) => setInputNote(e.target.value)}
              placeholder={t('quickNotePlaceholder')}
            />
          </div>

          <div className="flex gap-2 pt-1">
            <Button
              type="button"
              variant="secondary"
              className="flex-1"
              onClick={() => setInputModalOpen(false)}
            >
              {t('cancel')}
            </Button>
            <Button type="submit" variant="primary" className="flex-1">
              {t('detailApplyBtn')}
            </Button>
          </div>
        </form>
      </ModalSheet>

      {/* Modal: Edit / Delete a Single Entry Card */}
      <ModalSheet
        open={Boolean(editingEntry)}
        onClose={() => setEditingEntry(null)}
        title={t('detailEditEntryTitle')}
        subtitle={editingEntry ? formatEntryDateTime(editingEntry) : ''}
        maxWidthClass="max-w-md"
      >
        {editingEntry ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const nextVal =
                editingEntry.kind === 'note'
                  ? 0
                  : editingEntry.kind === 'skip' || editingEntry.kind === 'reset'
                    ? editingEntry.value
                    : editingEntry.kind === 'measure' && habit.type === 'weight'
                      ? Math.max(1, Number(editEntryVal) || editingEntry.value)
                      : Math.max(0, Math.round(Number(editEntryVal) || 0));

              if (editingEntry.kind === 'progress' && nextVal <= 0) {
                onDeleteEntry(editingEntry.id);
              } else {
                onUpdateEntry(editingEntry.id, nextVal, editEntryNote.trim());
              }
              setEditingEntry(null);
            }}
          >
            {editingEntry.kind === 'progress' || editingEntry.kind === 'measure' ? (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('detailEntryValueLabel', {
                    unit: habit.type === 'weight' ? 'kg' : unit,
                  })}
                </label>
                <Input
                  type="number"
                  step={habit.type === 'weight' ? '0.1' : '1'}
                  min={0}
                  max={habit.type === 'mood' ? 5 : 10000}
                  value={editEntryVal}
                  onChange={(e) => setEditEntryVal(e.target.value)}
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t('noteLabel')}
              </label>
              <Input
                value={editEntryNote}
                onChange={(e) => setEditEntryNote(e.target.value)}
                placeholder={t('quickNotePlaceholder')}
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Button
                type="button"
                variant="destructive"
                size="icon"
                title={t('delete')}
                onClick={() => {
                  onDeleteEntry(editingEntry.id);
                  setEditingEntry(null);
                }}
              >
                <Trash2 className="w-4 h-4" />
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="flex-1"
                onClick={() => setEditingEntry(null)}
              >
                {t('cancel')}
              </Button>
              <Button type="submit" variant="primary" className="flex-1">
                {t('save')}
              </Button>
            </div>
          </form>
        ) : null}
      </ModalSheet>
    </div>
  );
}
