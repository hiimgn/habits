import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Flag,
  Flame,
  Hash,
  Minus,
  MoreHorizontal,
  NotebookPen,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCw,
  Save,
  Scale,
  Send,
  Smile,
  SquarePen,
  Timer,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { DateTimeWheelPicker } from '@/components/DateTimeWheelPicker';
import {
  BottomSheet,
  ChipBadge,
  EmptyState,
  HelpBubble,
  IconButton,
  QuitOrbitBorder,
  RadioCard,
  SegmentedControl,
  SegmentedProgressBorder,
  SlidingPillTrack,
  SubPageHeader,
  WheelPickerFrame,
} from '@/components/app';
import { Button, Card, Input } from '@/components/ui';
import {
  addDays,
  buildHabitSkipsByDate,
  buildHabitTotalsByDate,
  buildMeasureByDate,
  buildQuitResetDates,
  calculateHabitStreakAsOf,
  calculateHabitStreaks,
  formatDateDMY,
  formatDateKey,
  formatDateTimeDMY,
  formatDurationVerbose,
  formatFullDate,
  formatFullMonthYear,
  formatHoursVerbose,
  formatMonthYear,
  formatQuitDetailDuration,
  formatQuitSinceTimestamp,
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
  getQuitElapsedMs,
  getQuitNextMilestone,
  getWeekdayHeaders,
  hasFractionalMinutes,
  isHabitGoalSatisfied,
  isHabitQuitPaused,
  isHoursUnit,
  isTargetHabit,
  parseDateKey,
  splitHoursAndMinutes,
  type SkipMode,
} from '@/lib/date';
import { displayHabitUnit, useI18n, type Lang } from '@/lib/i18n';
import { getMoodLabel } from '@/lib/mood';
import { cn } from '@/lib/utils';
import type { Habit, HabitEntry, HabitPriority } from '@/types/habit';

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
  onUpdatePriority: (habit: Habit, priority: HabitPriority) => void;
  onDeleteHabit: (habit: Habit) => void;
  onAdjustDayProgress: (habit: Habit, dateKey: string, delta: number) => void;
  onSetDayTotal: (habit: Habit, dateKey: string, newTotal: number, note?: string) => void;
  onUpdateEntry: (entryId: string, value: number, note: string) => void;
  onDeleteEntry: (entryId: string) => void;
  onAddNote: (habit: Habit, dateKey: string, note: string) => void;
  onSkipDay: (habit: Habit, dateKey: string, mode: SkipMode, note: string) => void;
  onOpenTimer: (habit: Habit) => void;
  onQuitResetAt: (habit: Habit, atIso: string, note: string) => void;
  onQuitPauseAt: (habit: Habit, atIso: string, note: string) => void;
  onQuitResumeAt: (habit: Habit, atIso: string, note: string) => void;
  onCancelScheduledQuitResume: (habit: Habit) => void;
  onUpdateQuitStart: (habit: Habit, newIso: string, afterPolicy: 'delete' | 'keep') => void;
  onDeleteQuitStart: (habit: Habit) => void;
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
  onUpdatePriority,
  onDeleteHabit,
  onAdjustDayProgress,
  onSetDayTotal,
  onUpdateEntry,
  onDeleteEntry,
  onAddNote,
  onSkipDay,
  onOpenTimer,
  onQuitResetAt,
  onQuitPauseAt,
  onQuitResumeAt,
  onCancelScheduledQuitResume,
  onUpdateQuitStart,
  onDeleteQuitStart,
  onOpenMeasureModal,
}: HabitDetailSheetProps) {
  const { lang, t } = useI18n();
  const safeInitialDate = initialDateKey <= todayKey ? initialDateKey : todayKey;
  const [activeTab, setActiveTab] = useState<DetailTab>('track');
  const [selectedDateKey, setSelectedDateKey] = useState(safeInitialDate);
  const [viewYear, setViewYear] = useState(() => parseDateKey(safeInitialDate).getFullYear());
  const [viewMonth0, setViewMonth0] = useState(() => parseDateKey(safeInitialDate).getMonth());

  const [menuOpen, setMenuOpen] = useState(false);
  const [priorityMenuOpen, setPriorityMenuOpen] = useState(false);
  const [confirmDeleteHabit, setConfirmDeleteHabit] = useState(false);

  const [noteOpen, setNoteOpen] = useState(false);
  const [noteInput, setNoteInput] = useState('');

  // # Input modal state
  const [inputModalOpen, setInputModalOpen] = useState(false);
  const [inputMode, setInputMode] = useState<'set' | 'add'>('set');
  const [inputAmount, setInputAmount] = useState('');
  const [inputMins, setInputMins] = useState('0');
  const [inputNote, setInputNote] = useState('');

  // >> Skip modal state
  const [skipModalOpen, setSkipModalOpen] = useState(false);
  const [skipMode, setSkipMode] = useState<SkipMode>('fail');
  const [skipNoteOpen, setSkipNoteOpen] = useState(false);
  const [skipNote, setSkipNote] = useState('');

  // Quit action modal ("Mục hoạt động mới": Reset / Pause / Resume)
  const [quitActionModalOpen, setQuitActionModalOpen] = useState(false);
  const [quitActionMode, setQuitActionMode] = useState<'reset' | 'pause' | 'resume'>('reset');
  const [quitActionDateKey, setQuitActionDateKey] = useState(todayKey);
  const [quitActionHour, setQuitActionHour] = useState(() => new Date().getHours());
  const [quitActionMinute, setQuitActionMinute] = useState(() => new Date().getMinutes());
  const [quitActionNoteOpen, setQuitActionNoteOpen] = useState(false);
  const [quitActionNote, setQuitActionNote] = useState('');
  const [quitActionError, setQuitActionError] = useState<string | null>(null);

  // Quit edit start modal ("Sửa Mục hoạt động": Mục đặt lại)
  const [quitEditModalOpen, setQuitEditModalOpen] = useState(false);
  const [quitEditDateKey, setQuitEditDateKey] = useState(todayKey);
  const [quitEditHour, setQuitEditHour] = useState(() => new Date().getHours());
  const [quitEditMinute, setQuitEditMinute] = useState(() => new Date().getMinutes());
  const [quitEditError, setQuitEditError] = useState<string | null>(null);
  const [quitStartConflictOpen, setQuitStartConflictOpen] = useState(false);
  const [quitEditPendingIso, setQuitEditPendingIso] = useState<string | null>(null);
  const [quitEditConflictEntries, setQuitEditConflictEntries] = useState<HabitEntry[]>([]);
  const [quitEditAfterPolicy, setQuitEditAfterPolicy] = useState<'delete' | 'keep'>('delete');

  // Edit single entry modal state
  const [editingEntry, setEditingEntry] = useState<HabitEntry | null>(null);
  const [editEntryVal, setEditEntryVal] = useState('');
  const [editEntryMins, setEditEntryMins] = useState('0');
  const [editEntryNote, setEditEntryNote] = useState('');

  // Stats tab state
  const [statsPeriod, setStatsPeriod] = useState<StatsPeriod>('month');
  const [statsAnchorKey, setStatsAnchorKey] = useState(safeInitialDate);
  const [statsAvgUnit, setStatsAvgUnit] = useState<AvgGranularity>('week');
  const [selectedBarIdx, setSelectedBarIdx] = useState<number | null>(null);
  const [allStreaksOpen, setAllStreaksOpen] = useState(false);

  // Calendar horizontal swipe carousel state
  const calSwipeRef = useRef<HTMLDivElement | null>(null);
  const calSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const calDragAxisRef = useRef<'x' | 'y' | null>(null);
  const calSwipedRef = useRef(false);
  const calSnapTimerRef = useRef<number | null>(null);
  const [calDragOffsetPx, setCalDragOffsetPx] = useState(0);
  const [calSnapTarget, setCalSnapTarget] = useState<'prev' | 'next' | 'reset' | null>(null);

  const calPanelRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const [calContainerHeight, setCalContainerHeight] = useState<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (calSnapTimerRef.current !== null) {
        window.clearTimeout(calSnapTimerRef.current);
      }
    };
  }, []);

  useLayoutEffect(() => {
    if (!habit || activeTab !== 'track') return;
    const measure = () => {
      const prevEl = calPanelRefs.current[0];
      const currEl = calPanelRefs.current[1];
      const nextEl = calPanelRefs.current[2];
      let targetH: number | undefined;
      if (calSnapTarget === 'prev') {
        targetH = prevEl?.offsetHeight;
      } else if (calSnapTarget === 'next') {
        targetH = nextEl?.offsetHeight;
      } else if (calDragOffsetPx > 0) {
        targetH = Math.max(currEl?.offsetHeight || 0, prevEl?.offsetHeight || 0) || undefined;
      } else if (calDragOffsetPx < 0) {
        targetH = Math.max(currEl?.offsetHeight || 0, nextEl?.offsetHeight || 0) || undefined;
      } else {
        targetH = currEl?.offsetHeight;
      }
      if (targetH && targetH > 0) {
        setCalContainerHeight(targetH);
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [habit, activeTab, viewYear, viewMonth0, calSnapTarget, calDragOffsetPx, lang]);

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
    setPriorityMenuOpen(false);
    setConfirmDeleteHabit(false);
    setNoteOpen(false);
    setNoteInput('');
    setInputModalOpen(false);
    setSkipModalOpen(false);
    setSkipNoteOpen(false);
    setSkipNote('');
    setQuitActionModalOpen(false);
    setQuitActionError(null);
    setQuitEditModalOpen(false);
    setQuitEditError(null);
    setQuitStartConflictOpen(false);
    setQuitEditPendingIso(null);
    setQuitEditConflictEntries([]);
    setEditingEntry(null);
    setCalDragOffsetPx(0);
    setCalSnapTarget(null);
    calSwipedRef.current = false;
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
    const targetVal = habit.target > 0 ? habit.target : 1;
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
    const streakRuns = getHabitStreakRuns(habit, totalsByDate, todayKey, skipByDate, habitEntries, nowMs);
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

  const quitOrbitPhaseSec = useMemo(() => {
    if (!habit || habit.type !== 'quit' || !habit.quitStartedAt) return 0;
    const elapsedMs = isHabitQuitPaused(habit)
      ? Math.max(0, Date.now() - new Date(habit.quitStartedAt).getTime())
      : getQuitElapsedMs(habit, Date.now());
    return (((elapsedMs % 60000) + 60000) % 60000) / 1000;
  }, [habit?.id, habit?.type, habit?.quitStartedAt, selectedDateKey]);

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
  const target =
    goalType === 'negative'
      ? Math.max(0, habit.target)
      : habit.target > 0
        ? habit.target
        : 1;
  const isHoursHabit = isHoursUnit(habit.unit);
  const isTimer = habit.type === 'timer';
  const customStep = getHabitStepAmount(habit);
  const step =
    isTimer && customStep <= 1 && !isHoursHabit
      ? target >= 30
        ? 15
        : target >= 10
          ? 5
          : 1
      : customStep;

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
        : Math.min(1, Math.max(0, periodValue / Math.max(1e-6, target)));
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

  const { bestStreak } = calculateHabitStreaks(
    habit,
    totalsByDate,
    todayKey,
    nowMs,
    skipByDate,
    habitEntries,
  );
  const selectedStreak = calculateHabitStreakAsOf(
    habit,
    totalsByDate,
    selectedDateKey,
    todayKey,
    nowMs,
    skipByDate,
    habitEntries,
    dayRolloverHour,
    resetDates,
  );

  const prevMonthDt = new Date(viewYear, viewMonth0 - 1, 1, 12, 0, 0, 0);
  const nextMonthDt = new Date(viewYear, viewMonth0 + 1, 1, 12, 0, 0, 0);
  const prevGrid = getMonthCalendarGrid(prevMonthDt.getFullYear(), prevMonthDt.getMonth());
  const grid = getMonthCalendarGrid(viewYear, viewMonth0);
  const nextGrid = getMonthCalendarGrid(nextMonthDt.getFullYear(), nextMonthDt.getMonth());
  const weekdayHeaders = getWeekdayHeaders(lang);
  const segmentCount = getHabitSegmentCount(habit);

  const selectedDayEntries = habitEntries.filter((e) => e.dateKey === selectedDateKey);
  const resetHistory = habitEntries.filter((e) => e.kind === 'reset');

  const todayParsed = parseDateKey(todayKey);
  const isViewingTodayCalendar =
    selectedDateKey === todayKey &&
    viewYear === todayParsed.getFullYear() &&
    viewMonth0 === todayParsed.getMonth();

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth0 + delta, 1, 12, 0, 0, 0);
    setViewYear(dt.getFullYear());
    setViewMonth0(dt.getMonth());
  };

  const finishCalendarSwipe = (dx: number) => {
    if (calSnapTimerRef.current !== null) {
      window.clearTimeout(calSnapTimerRef.current);
      calSnapTimerRef.current = null;
    }
    const width = calSwipeRef.current?.clientWidth || 320;
    const threshold = Math.min(54, width * 0.16);

    if (Math.abs(dx) >= threshold) {
      const dir: 'prev' | 'next' = dx > 0 ? 'prev' : 'next';
      setCalSnapTarget(dir);
      setCalDragOffsetPx(0);
      calSnapTimerRef.current = window.setTimeout(() => {
        calSnapTimerRef.current = null;
        setCalSnapTarget(null);
        calSwipedRef.current = false;
        shiftMonth(dir === 'next' ? 1 : -1);
      }, 220);
    } else if (Math.abs(dx) > 0) {
      setCalSnapTarget('reset');
      setCalDragOffsetPx(0);
      calSnapTimerRef.current = window.setTimeout(() => {
        calSnapTimerRef.current = null;
        setCalSnapTarget(null);
        calSwipedRef.current = false;
      }, 200);
    } else {
      setCalDragOffsetPx(0);
      calSwipedRef.current = false;
    }
  };

  const jumpToToday = () => {
    if (calSnapTimerRef.current !== null) {
      window.clearTimeout(calSnapTimerRef.current);
      calSnapTimerRef.current = null;
    }
    setCalSnapTarget(null);
    setCalDragOffsetPx(0);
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
    if (dateKey > todayKey && habit.type !== 'quit') return;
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
    if (isHoursHabit) {
      const split = splitHoursAndMinutes(currentValue);
      setInputAmount(String(split.hours));
      setInputMins(String(split.minutes));
    } else {
      setInputAmount(String(currentValue));
      setInputMins('0');
    }
    setInputNote('');
    setInputModalOpen(true);
  };

  const openSkipModal = () => {
    setSkipMode(selectedDaySkip === 'preserve' ? 'preserve' : 'fail');
    setSkipNote('');
    setSkipNoteOpen(false);
    setSkipModalOpen(true);
  };

  const openQuitActionModal = (mode: 'reset' | 'pause' | 'resume') => {
    const now = new Date();
    const scheduledDt =
      mode === 'resume' && habit.quitScheduledResumeAt
        ? new Date(habit.quitScheduledResumeAt)
        : null;
    const useScheduled =
      Boolean(scheduledDt) &&
      !Number.isNaN(scheduledDt!.getTime()) &&
      scheduledDt!.getTime() > now.getTime();
    const pickerDt = useScheduled ? scheduledDt! : now;
    const baseKey = useScheduled
      ? formatDateKey(pickerDt)
      : selectedDateKey <= todayKey
        ? selectedDateKey
        : todayKey;
    const initialNote =
      useScheduled && habit.quitScheduledResumeNote ? habit.quitScheduledResumeNote : '';

    setQuitActionMode(mode);
    setQuitActionDateKey(baseKey);
    setQuitActionHour(pickerDt.getHours());
    setQuitActionMinute(pickerDt.getMinutes());
    setQuitActionNote(initialNote);
    setQuitActionNoteOpen(Boolean(initialNote));
    setQuitActionError(null);
    setQuitActionModalOpen(true);
  };

  const openQuitEditModal = () => {
    const startDt = habit.quitStartedAt ? new Date(habit.quitStartedAt) : new Date();
    const validDt = Number.isNaN(startDt.getTime()) ? new Date() : startDt;
    setQuitEditDateKey(formatDateKey(validDt));
    setQuitEditHour(validDt.getHours());
    setQuitEditMinute(validDt.getMinutes());
    setQuitEditError(null);
    setQuitEditModalOpen(true);
  };

  const openEditEntry = (entry: HabitEntry) => {
    setEditingEntry(entry);
    if (entry.kind === 'progress' && isHoursHabit) {
      const split = splitHoursAndMinutes(entry.value);
      setEditEntryVal(String(split.hours));
      setEditEntryMins(String(split.minutes));
    } else {
      setEditEntryVal(String(entry.value));
      setEditEntryMins('0');
    }
    setEditEntryNote(entry.note || '');
  };

  let quitDetailDisplay: { line1: string; line2: string } = {
    line1: t('quitDaysCount', { n: 0 }),
    line2: '',
  };
  let quitHasStartedOnSelected = false;
  let quitElapsedSecondsForMilestone = 0;

  if (habit.type === 'quit') {
    if (selectedDateKey === todayKey) {
      quitHasStartedOnSelected = Boolean(habit.quitStartedAt);
      const elapsedMs = habit.quitStartedAt ? getQuitElapsedMs(habit, nowMs) : 0;
      quitElapsedSecondsForMilestone = Math.floor(elapsedMs / 1000);
      quitDetailDisplay = habit.quitStartedAt
        ? formatQuitDetailDuration(quitElapsedSecondsForMilestone, lang)
        : { line1: t('quitDaysCount', { n: 0 }), line2: '' };
    } else {
      const daysOnDate =
        selectedDateKey > todayKey && !habit.quitStartedAt
          ? null
          : getQuitDaysOnDate(
              habit,
              habitEntries,
              selectedDateKey,
              dayRolloverHour,
              resetDates,
            );
      quitHasStartedOnSelected = daysOnDate !== null;
      quitElapsedSecondsForMilestone = daysOnDate !== null ? daysOnDate * 86400 : 0;
      quitDetailDisplay = {
        line1: t('quitDaysCount', { n: daysOnDate ?? 0 }),
        line2: '',
      };
    }
  }
  const quitMilestone =
    habit.type === 'quit'
      ? getQuitNextMilestone(habit, quitElapsedSecondsForMilestone, quitHasStartedOnSelected, lang)
      : { label: null, percent: 0 };

  const isQuitPaused = habit.type === 'quit' && isHabitQuitPaused(habit, nowMs);
  const scheduledResumeMs =
    isQuitPaused && habit.quitScheduledResumeAt
      ? new Date(habit.quitScheduledResumeAt).getTime()
      : NaN;
  const hasScheduledResume =
    isQuitPaused && Number.isFinite(scheduledResumeMs) && scheduledResumeMs > nowMs;

  const quitOrbitShowDot =
    habit.type === 'quit' && quitHasStartedOnSelected && selectedDateKey === todayKey;
  const quitOrbitRunning = quitOrbitShowDot;
  const quitOrbitKey = `${habit.id}-${habit.quitStartedAt ?? 'none'}-${selectedDateKey}`;

  return (
    <div className="pb-24 lg:pb-10">
      {/* Top Header Bar */}
      <SubPageHeader
        title={habit.name}
        subtitle={habit.description?.trim() || undefined}
        onBack={onClose}
        backLabel={t('back')}
        className="px-0 lg:mb-2 relative"
        actions={
          <div className="relative flex items-center rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] p-0.5 shrink-0">
            {(() => {
              const currPriority: HabitPriority = habit.priority ?? 'none';
              const getFlagColorClass = (p: HabitPriority) => {
                if (p === 'low') return 'text-[var(--priority-low)] fill-[var(--priority-low)]';
                if (p === 'medium') return 'text-[var(--priority-medium)] fill-[var(--priority-medium)]';
                if (p === 'high') return 'text-[var(--priority-high)] fill-[var(--priority-high)]';
                return 'text-[var(--text-primary)]';
              };
              const priorityTitle =
                currPriority === 'low'
                  ? t('priorityLow')
                  : currPriority === 'medium'
                    ? t('priorityMedium')
                    : currPriority === 'high'
                      ? t('priorityHigh')
                      : t('priorityNone');

              return (
                <>
                  <IconButton
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setPriorityMenuOpen((v) => !v);
                      setMenuOpen(false);
                      setConfirmDeleteHabit(false);
                    }}
                    title={priorityTitle}
                    aria-label={priorityTitle}
                    className="h-9 w-9 lg:h-8 lg:w-8 hover:bg-[var(--bg-surface)]"
                  >
                    <Flag className={cn('w-4 h-4', getFlagColorClass(currPriority))} strokeWidth={1.75} />
                  </IconButton>
                  <IconButton
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setMenuOpen((v) => !v);
                      setPriorityMenuOpen(false);
                      setConfirmDeleteHabit(false);
                    }}
                    title={t('detailMoreActions')}
                    aria-label={t('detailMoreActions')}
                    className="h-9 w-9 lg:h-8 lg:w-8 text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                  >
                    <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} />
                  </IconButton>

                  {priorityMenuOpen ? (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setPriorityMenuOpen(false)}
                      />
                      <div className="absolute right-0 top-11 z-50 w-36 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shadow-2xl p-1.5 space-y-1">
                        {(
                          [
                            { id: 'none', label: t('priorityShortNone') },
                            { id: 'low', label: t('priorityShortLow') },
                            { id: 'medium', label: t('priorityShortMedium') },
                            { id: 'high', label: t('priorityShortHigh') },
                          ] as Array<{ id: HabitPriority; label: string }>
                        ).map((opt) => {
                          const selected = currPriority === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                onUpdatePriority(habit, opt.id);
                                setPriorityMenuOpen(false);
                              }}
                              className={cn(
                                'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-full text-xs font-medium cursor-pointer transition-colors',
                                selected
                                  ? 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold'
                                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]',
                              )}
                            >
                              <span className="flex items-center gap-2.5">
                                <Flag className={cn('w-3.5 h-3.5 shrink-0', getFlagColorClass(opt.id))} strokeWidth={1.75} />
                                <span>{opt.label}</span>
                              </span>
                              {selected ? <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} /> : null}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : null}

                  {menuOpen ? (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => {
                          setMenuOpen(false);
                          setConfirmDeleteHabit(false);
                        }}
                      />
                      <div
                        className={cn(
                          'absolute right-0 top-11 z-50 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shadow-2xl p-1.5 space-y-1',
                          confirmDeleteHabit ? 'w-52' : 'w-32',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            onEditHabit(habit);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                          <span>{t('editShort')}</span>
                        </button>
                        {!confirmDeleteHabit ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteHabit(true)}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                            <span>{t('delete')}</span>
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
                </>
              );
            })()}
          </div>
        }
      />

      {/* 3-Tab Segmented Control */}
      <SegmentedControl
        value={activeTab}
        onValueChange={setActiveTab}
        className="lg:w-auto lg:inline-grid mb-4 lg:mb-6"
        itemClassName="px-2.5 sm:px-4"
        options={[
          { value: 'track', label: t('detailTabTrack') },
          { value: 'stats', label: t('detailTabStats') },
          { value: 'activity', label: t('detailTabActivity') },
        ]}
      />

      {/* TAB 1: TRACK (Theo dõi) */}
      {activeTab === 'track' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
          <Card className="lg:col-span-5 p-4 select-none">
            {/* Calendar Header: [ Streak ] [ Month Year ] [ Locate Today ] */}
            <div className="flex items-center justify-between gap-2 mb-4">
              <div
                title={
                  !isMeasure
                    ? t('streakTooltip', { n: selectedStreak })
                    : undefined
                }
                className="h-9 min-w-[36px] px-3 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold tabular-nums shrink-0"
              >
                {habit.type === 'quit' ? (
                  <>
                    <Ban
                      className={cn(
                        'w-3.5 h-3.5',
                        selectedStreak > 0
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]',
                      )}
                    />
                    <span
                      className={
                        selectedStreak > 0
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]'
                      }
                    >
                      {selectedStreak}
                    </span>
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
                        selectedStreak > 0
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]'
                      }
                    >
                      {selectedStreak}
                    </span>
                    <Flame
                      className={cn(
                        'w-3.5 h-3.5',
                        selectedStreak > 0
                          ? 'fill-current text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]',
                      )}
                    />
                  </>
                )}
              </div>

              <div className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] truncate text-center">
                {formatFullMonthYear(viewYear, viewMonth0, lang)}
              </div>

              <IconButton
                variant="surface-elevated"
                size="sm"
                disabled={isViewingTodayCalendar}
                onClick={jumpToToday}
                aria-label={t('today')}
                title={t('today')}
                className="h-9 w-9 disabled:opacity-40"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-[17px] h-[17px]"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="6.5" />
                  <line x1="12" y1="2.5" x2="12" y2="5.5" />
                  <line x1="12" y1="18.5" x2="12" y2="21.5" />
                  <line x1="2.5" y1="12" x2="5.5" y2="12" />
                  <line x1="18.5" y1="12" x2="21.5" y2="12" />
                  <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
                </svg>
              </IconButton>
            </div>

            {/* Swipeable 3-Panel Month Calendar */}
            <div
              ref={calSwipeRef}
              style={calContainerHeight !== undefined ? { height: `${calContainerHeight}px` } : undefined}
              className="overflow-hidden touch-pan-y select-none cursor-grab active:cursor-grabbing transition-[height] duration-200 ease-out"
              onTouchStart={(e) => {
                if (calSnapTarget) return;
                const touch = e.touches[0];
                if (!touch) return;
                calSwipeStartRef.current = { x: touch.clientX, y: touch.clientY };
                calDragAxisRef.current = null;
                calSwipedRef.current = false;
              }}
              onTouchMove={(e) => {
                if (calSnapTarget) return;
                const start = calSwipeStartRef.current;
                const touch = e.touches[0];
                if (!start || !touch) return;
                const dx = touch.clientX - start.x;
                const dy = touch.clientY - start.y;

                if (calDragAxisRef.current === null) {
                  if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
                  if (Math.abs(dx) > Math.abs(dy)) {
                    calDragAxisRef.current = 'x';
                    calSwipedRef.current = true;
                  } else {
                    calDragAxisRef.current = 'y';
                    return;
                  }
                }
                if (calDragAxisRef.current === 'x') {
                  setCalDragOffsetPx(dx);
                }
              }}
              onTouchEnd={(e) => {
                const start = calSwipeStartRef.current;
                const axis = calDragAxisRef.current;
                calSwipeStartRef.current = null;
                calDragAxisRef.current = null;
                if (axis !== 'x' || !start) {
                  setCalDragOffsetPx(0);
                  return;
                }
                const touch = e.changedTouches[0];
                const dx = touch ? touch.clientX - start.x : calDragOffsetPx;
                finishCalendarSwipe(dx);
              }}
              onTouchCancel={() => {
                const hadDrag = calDragAxisRef.current === 'x';
                calSwipeStartRef.current = null;
                calDragAxisRef.current = null;
                if (hadDrag) {
                  finishCalendarSwipe(calDragOffsetPx);
                } else {
                  setCalDragOffsetPx(0);
                }
              }}
              onPointerDown={(e) => {
                if (calSnapTarget || e.pointerType === 'touch') return;
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                const startX = e.clientX;
                const startY = e.clientY;
                let lockedX = false;
                calSwipedRef.current = false;

                const handleMove = (ev: PointerEvent) => {
                  const dx = ev.clientX - startX;
                  const dy = ev.clientY - startY;
                  if (!lockedX) {
                    if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
                    if (Math.abs(dx) > Math.abs(dy)) {
                      lockedX = true;
                      calSwipedRef.current = true;
                    } else {
                      cleanup();
                      return;
                    }
                  }
                  setCalDragOffsetPx(dx);
                };

                const handleUp = (ev: PointerEvent) => {
                  cleanup();
                  if (lockedX) {
                    finishCalendarSwipe(ev.clientX - startX);
                  }
                };

                const handleCancel = () => {
                  cleanup();
                  if (lockedX) {
                    finishCalendarSwipe(0);
                  }
                };

                const cleanup = () => {
                  window.removeEventListener('pointermove', handleMove);
                  window.removeEventListener('pointerup', handleUp);
                  window.removeEventListener('pointercancel', handleCancel);
                };

                window.addEventListener('pointermove', handleMove);
                window.addEventListener('pointerup', handleUp);
                window.addEventListener('pointercancel', handleCancel);
              }}
            >
              <div
                style={{
                  transform:
                    calSnapTarget === 'prev'
                      ? 'translate3d(0%, 0, 0)'
                      : calSnapTarget === 'next'
                        ? 'translate3d(-66.666667%, 0, 0)'
                        : `translate3d(calc(-33.333333% + ${calDragOffsetPx}px), 0, 0)`,
                  transition: calSnapTarget ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
                }}
                className="flex items-start w-[300%] will-change-transform"
              >
                {[prevGrid, grid, nextGrid].map((panelGrid, panelIdx) => (
                  <div
                    key={panelIdx}
                    ref={(el) => {
                      calPanelRefs.current[panelIdx] = el;
                    }}
                    className="w-1/3 shrink-0 px-0.5"
                  >
                    <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-[var(--text-muted)] pb-2">
                      {weekdayHeaders.map((w) => (
                        <div key={w}>{w}</div>
                      ))}
                    </div>

                    <SlidingPillTrack
                      activeKey={
                        panelGrid.some((c) => c.dateKey === selectedDateKey)
                          ? selectedDateKey
                          : null
                      }
                      resetKey={panelGrid[15]?.dateKey}
                      className="grid grid-cols-7 gap-y-1.5 gap-x-1"
                      pillClassName="rounded-full bg-[var(--pill-bg)] ring-2 ring-[var(--border-strong)]/50 ring-offset-2 ring-offset-[var(--bg-surface)]"
                    >
                      {panelGrid.map((cell) => {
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
                            cellRatio =
                              mVal !== undefined ? (habit.type === 'mood' ? mVal / 5 : 1) : 0;
                          } else {
                            const dv = totalsByDate.get(cell.dateKey) || 0;
                            cellRatio =
                              goalType === 'none'
                                ? dv > 0
                                  ? 1
                                  : 0
                                : Math.min(1, dv / Math.max(1e-6, target));
                          }
                        }
                        const hasAnyProgress = cellRatio > 0;
                        const tileDisabled = isFuture && habit.type !== 'quit';

                        return (
                          <div key={cell.dateKey} className="flex items-center justify-center py-0.5">
                            <button
                              type="button"
                              disabled={tileDisabled}
                              data-pill-active={isSelected ? 'true' : undefined}
                              onClick={() => {
                                if (calSwipedRef.current) return;
                                handleSelectCalendarDate(cell.dateKey, cell.inMonth);
                              }}
                              className={cn(
                                'relative w-9 h-9 rounded-full flex items-center justify-center text-[13px] tabular-nums transition-colors select-none',
                                !cell.inMonth && !isSelected && 'opacity-40',
                                isFuture && habit.type !== 'quit' && 'opacity-40 cursor-not-allowed',
                                !tileDisabled && 'cursor-pointer',
                                isSelected
                                  ? 'text-[var(--pill-fg)] font-semibold'
                                  : isToday
                                    ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold hover:opacity-90'
                                    : cell.inMonth
                                      ? 'text-[var(--text-primary)] font-medium hover:bg-[var(--bg-surface-2)]'
                                      : 'text-[var(--text-muted)] font-normal hover:bg-[var(--bg-surface-2)]/60',
                              )}
                            >
                              {hasAnyProgress && !isSelected ? (
                                <SegmentedProgressBorder
                                  size={36}
                                  radius={18}
                                  strokeWidth={2}
                                  segments={segmentCount}
                                  ratio={cellRatio}
                                  trackColor="var(--border-strong)"
                                  progressColor={habit.color || 'var(--text-primary)'}
                                  trackOpacity={segmentCount > 1 ? 0.45 : 0.16}
                                  hideTrackWhenComplete
                                />
                              ) : !hasAnyProgress && daySkip && !isSelected ? (
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-0.5 rounded-full border border-dashed border-[var(--border-strong)]/60"
                                />
                              ) : null}

                              <span
                                className={cn(
                                  'relative leading-none',
                                  isSelected && 'z-10',
                                )}
                              >
                                {cell.dayNumber}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </SlidingPillTrack>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          <div className="lg:col-span-7 space-y-4">
            <div className="lg:rounded-2xl lg:border lg:border-[var(--border-subtle)] lg:bg-[var(--bg-surface)] lg:p-5 space-y-4">

          {/* Center Hero Control: [ - ]   [ Square Progress Box ]   [ + ] */}
          {targetBased ? (
            <div className="flex items-center justify-center gap-4 sm:gap-6 py-2">
              <IconButton
                variant="surface-elevated"
                size="lg"
                disabled={currentValue <= 0}
                onClick={() => {
                  const subtractAmt = Math.min(currentValue, step);
                  if (subtractAmt > 0) {
                    onAdjustDayProgress(habit, selectedDateKey, -subtractAmt);
                  }
                }}
                aria-label={t('detailDecreaseAria', { step, unit })}
              >
                <Minus className="w-5 h-5" strokeWidth={1.75} />
              </IconButton>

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

                {(() => {
                  const displayVal = goalPeriod !== 'day' ? periodValue : currentValue;
                  const useHoursFormat =
                    isHoursHabit &&
                    (hasFractionalMinutes(habit.target) ||
                      hasFractionalMinutes(displayVal) ||
                      (habit.target > 0 && habit.target < 1));
                  const targetLabelText = useHoursFormat
                    ? formatHoursVerbose(habit.target, lang)
                    : `${habit.target} ${unit}`;
                  return (
                    <>
                      <div
                        className={cn(
                          'relative z-10 font-bold tabular-nums leading-tight',
                          useHoursFormat ? 'text-lg' : 'text-xl',
                        )}
                      >
                        {useHoursFormat
                          ? formatHoursVerbose(displayVal, lang)
                          : `${displayVal} ${unit}`}
                      </div>
                      <div className="relative z-10 text-xs text-[var(--text-secondary)] mt-1.5 tabular-nums">
                        {goalType === 'none'
                          ? t('goalNoTargetLabel')
                          : goalType === 'negative'
                            ? `${t('goalAtMost')}: ${targetLabelText}${periodSuffix}`
                            : useHoursFormat
                              ? `${t('detailTargetLine', { target: targetLabelText, unit: '' }).trim()}${periodSuffix}`
                              : `${t('detailTargetLine', { target: habit.target, unit })}${periodSuffix}`}
                      </div>
                    </>
                  );
                })()}
                {selectedDaySkip && currentValue < target ? (
                  <div className="relative z-10 text-[10px] font-medium text-[var(--text-muted)] mt-1.5 px-2 py-0.5 rounded-md bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                    {selectedDaySkip === 'preserve'
                      ? t('skipStatusPreserveBadge')
                      : t('skipStatusFailBadge')}
                  </div>
                ) : null}
              </button>

              <IconButton
                variant="primary"
                size="lg"
                onClick={() => onAdjustDayProgress(habit, selectedDateKey, step)}
                aria-label={t('detailIncreaseAria', { step, unit })}
              >
                <Plus className="w-5 h-5" strokeWidth={2.25} />
              </IconButton>
            </div>
          ) : habit.type === 'quit' ? (
            <div className="space-y-3 py-1">
              <div className="flex items-stretch justify-center gap-3 sm:gap-4">
                {/* Left: Square Progress Box + Milestone Bar */}
                <div className="w-40 shrink-0 flex flex-col">
                  <div className="relative w-40 h-40 rounded-[26px] bg-[var(--bg-surface)] flex flex-col items-center justify-center px-3 text-center">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-[4px] rounded-[22px] overflow-hidden"
                    >
                      <span
                        style={{ height: `${quitMilestone.percent}%` }}
                        className="absolute inset-x-0 bottom-0 bg-[var(--pill-bg)]/[0.06] transition-[height] duration-300"
                      />
                    </span>
                    <QuitOrbitBorder
                      size={160}
                      radius={22}
                      inset={4}
                      strokeWidth={2.2}
                      trackColor="var(--border-strong)"
                      trackOpacity={0.42}
                      dotColor={habit.color || 'var(--text-primary)'}
                      haloColor="var(--bg-surface)"
                      showDot={quitOrbitShowDot}
                      running={quitOrbitRunning}
                      cycleKey={quitOrbitKey}
                      phaseSeconds={quitOrbitPhaseSec}
                    />
                    <div className="relative z-10 text-base sm:text-[17px] font-bold tabular-nums leading-snug">
                      {quitDetailDisplay.line1}
                    </div>
                    {quitDetailDisplay.line2 ? (
                      <div className="relative z-10 text-sm font-medium text-[var(--text-secondary)] mt-1 tabular-nums">
                        {quitDetailDisplay.line2}
                      </div>
                    ) : null}
                    {isQuitPaused && quitHasStartedOnSelected && selectedDateKey >= todayKey ? (
                      <div className="relative z-10 text-[10px] font-medium text-[var(--text-muted)] mt-1.5 px-2 leading-tight">
                        {t('quitPausedLabel')}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between gap-1.5 pt-2 px-0.5 text-[11px] font-medium tabular-nums">
                    <span className="text-[var(--text-secondary)] truncate">
                      {t('quitMilestonePrefix')}{' '}
                      <span className="text-[var(--text-primary)] font-semibold">
                        {quitMilestone.label ?? t('quitMilestoneNone')}
                      </span>
                    </span>
                    <span className="text-[var(--text-primary)] font-semibold shrink-0">
                      {quitMilestone.percent}%
                    </span>
                  </div>
                </div>

                {/* Right: 3 Stacked Action Buttons */}
                <div className="flex-1 min-w-0 max-w-[176px] flex flex-col gap-2.5 justify-start">
                  <button
                    type="button"
                    onClick={() => openQuitActionModal('reset')}
                    className="h-12 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] active:scale-[0.98] px-3.5 text-[13px] font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" />
                    <span className="truncate">{t('quitResetBtn')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openQuitActionModal(isQuitPaused ? 'resume' : 'pause')}
                    className="h-12 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] active:scale-[0.98] px-3.5 text-[13px] font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    {isQuitPaused ? (
                      <Play className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" />
                    ) : (
                      <Pause className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" />
                    )}
                    <span className="truncate">
                      {isQuitPaused ? t('quitResumeBtn') : t('quitPauseBtn')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNoteOpen((v) => !v)}
                    className={cn(
                      'h-12 rounded-2xl border active:scale-[0.98] px-3.5 text-[13px] font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer',
                      noteOpen
                        ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                        : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-primary)]',
                    )}
                  >
                    <SquarePen className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t('detailActionNote')}</span>
                  </button>
                </div>
              </div>

              {/* Bottom Status Bar ("Kể từ..." / Paused Details / "Đặt lại để bắt đầu theo dõi!") */}
              {quitHasStartedOnSelected && habit.quitStartedAt ? (
                isQuitPaused && habit.quitPausedAt && selectedDateKey >= todayKey ? (
                  <div className="w-full rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] px-4 py-3">
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={openQuitEditModal}
                        className="w-full flex items-center justify-between gap-3 text-left group cursor-pointer"
                      >
                        <span className="text-xs font-medium text-[var(--text-muted)] group-hover:text-[var(--text-secondary)] transition-colors shrink-0">
                          {t('quitStartShortLabel')}
                        </span>
                        <span className="text-[13px] font-semibold text-[var(--text-primary)] tabular-nums truncate group-hover:opacity-85 transition-opacity">
                          {formatQuitSinceTimestamp(habit.quitStartedAt, lang)}
                        </span>
                      </button>

                      <div className="w-full flex items-center justify-between gap-3">
                        <span className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5 shrink-0">
                          <Pause className="w-3 h-3" />
                          <span>{t('quitPausedShortLabel')}</span>
                        </span>
                        <span className="text-[13px] font-medium text-[var(--text-secondary)] tabular-nums truncate">
                          {formatQuitSinceTimestamp(habit.quitPausedAt, lang)}
                        </span>
                      </div>
                    </div>

                    {hasScheduledResume && habit.quitScheduledResumeAt ? (
                      <>
                        <div className="h-px bg-[var(--border-subtle)] my-2.5" />
                        <button
                          type="button"
                          onClick={() => openQuitActionModal('resume')}
                          className="w-full flex items-center justify-between gap-3 text-left group cursor-pointer"
                        >
                          <span className="text-xs font-medium text-[var(--text-muted)] group-hover:text-[var(--text-secondary)] flex items-center gap-1.5 transition-colors shrink-0">
                            <Play className="w-3 h-3" />
                            <span>{t('quitAutoResumeShortLabel')}</span>
                          </span>
                          <span className="text-[13px] font-semibold text-[var(--text-primary)] tabular-nums truncate group-hover:opacity-85 transition-opacity">
                            {formatQuitSinceTimestamp(habit.quitScheduledResumeAt, lang)}
                          </span>
                        </button>
                      </>
                    ) : null}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={openQuitEditModal}
                    className="w-full rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] px-4 py-3 text-center transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">
                      {t('quitSinceLabel')}
                    </div>
                    <div className="text-sm font-semibold text-[var(--text-primary)] mt-0.5 tabular-nums">
                      {formatQuitSinceTimestamp(habit.quitStartedAt, lang)}
                    </div>
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => openQuitActionModal('reset')}
                  className="w-full rounded-2xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-subtle)] hover:border-[var(--border-strong)] px-4 py-3.5 text-center text-xs font-medium text-[var(--text-secondary)] transition-colors cursor-pointer"
                >
                  {t('quitResetToStartPrompt')}
                </button>
              )}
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
              <Button
                type="button"
                variant="secondary"
                onClick={openInputModal}
                className="col-span-4 h-11 lg:h-10 text-xs sm:text-[13px] font-semibold"
              >
                <Hash className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
                <span>{t('detailActionInput')}</span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                onClick={() => onOpenTimer(habit)}
                className="col-span-4 h-11 lg:h-10 text-xs sm:text-[13px] font-semibold"
              >
                <Timer className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
                <span className="truncate">{t('detailActionTimer')}</span>
              </Button>

              <Button
                type="button"
                variant={selectedDaySkip ? 'primary' : 'secondary'}
                onClick={openSkipModal}
                title={t('detailActionSkip')}
                aria-label={t('detailActionSkip')}
                className="col-span-2 h-11 lg:h-10 px-0"
              >
                <FastForward className="w-4 h-4" strokeWidth={1.75} />
              </Button>

              <Button
                type="button"
                variant={noteOpen ? 'primary' : 'secondary'}
                onClick={() => setNoteOpen((v) => !v)}
                title={t('detailActionNote')}
                aria-label={t('detailActionNote')}
                className="col-span-2 h-11 lg:h-10 px-0"
              >
                <SquarePen className="w-4 h-4" strokeWidth={1.75} />
              </Button>
            </div>
          ) : habit.type === 'quit' ? null : (
            <div className="flex justify-center">
              <Button variant="secondary" onClick={() => setNoteOpen((v) => !v)}>
                <SquarePen className="w-4 h-4" strokeWidth={1.75} />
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
                <Send className="w-4 h-4" strokeWidth={1.75} />
              </Button>
            </form>
          ) : null}
            </div>

          {/* Selected Day Entry Cards */}
          {selectedDayEntries.length === 0 ? (
            <EmptyState compact description={t('detailNoLogsDay')} />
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
                      ? isHoursHabit &&
                        (hasFractionalMinutes(entry.value) ||
                          hasFractionalMinutes(habit.target) ||
                          (entry.value > 0 && entry.value < 1) ||
                          (habit.target > 0 && habit.target < 1))
                        ? formatHoursVerbose(entry.value, lang)
                        : `${entry.value} ${unit}`
                      : entry.kind === 'measure'
                        ? habit.type === 'mood'
                          ? getMoodLabel(entry.value, lang)
                          : `${entry.value} kg`
                        : entry.kind === 'reset'
                          ? t('resetWithDuration', {
                              duration: formatDurationVerbose(entry.value, lang),
                            })
                          : entry.kind === 'pause'
                            ? t('quitPausedEntryBadge')
                            : entry.kind === 'resume'
                              ? t('quitResumedEntryBadge')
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
            <SegmentedControl
              value={statsPeriod}
              onValueChange={(p) => {
                setStatsPeriod(p);
                setStatsAvgUnit(AVG_CYCLE_BY_PERIOD[p][0]);
                setSelectedBarIdx(null);
              }}
              size="sm"
              className="lg:w-auto lg:inline-grid"
              itemClassName="px-1.5 sm:px-3 sm:text-[13px]"
              options={[
                { value: 'all', label: t('statsPeriodAll') },
                { value: 'year', label: t('statsPeriodYear') },
                { value: 'month', label: t('statsPeriodMonth') },
                { value: 'week', label: t('statsPeriodWeek') },
                { value: 'day', label: t('statsPeriodDay') },
              ]}
            />

            {/* Period Label + < | Hôm nay | > Navigator */}
            <div className="flex items-center justify-between lg:justify-end gap-3">
              <div className="text-[15px] font-semibold tracking-[-0.01em] truncate">
                {analytics.periodLabel}
              </div>
              {statsPeriod !== 'all' ? (
                <div className="h-9 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] inline-flex items-center p-1 gap-0.5 shrink-0">
                  <IconButton
                    variant="ghost"
                    size="xs"
                    onClick={() => shiftStatsAnchor(-1)}
                    aria-label={t('prevWeek')}
                    className="hover:bg-[var(--bg-surface)]"
                  >
                    <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
                  </IconButton>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setStatsAnchorKey(todayKey);
                      setSelectedBarIdx(null);
                    }}
                    className="px-3 h-7 text-xs"
                  >
                    {t('today')}
                  </Button>
                  <IconButton
                    variant="ghost"
                    size="xs"
                    onClick={() => shiftStatsAnchor(1)}
                    aria-label={t('nextWeek')}
                    className="hover:bg-[var(--bg-surface)]"
                  >
                    <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                  </IconButton>
                </div>
              ) : null}
            </div>
          </div>

          {/* Chart + 2 KPI Cards Split on Desktop */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-stretch">
            {/* shadcn Contribution History Bar Chart Card */}
            <Card className="lg:col-span-8 p-4 flex flex-col justify-between">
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
            </Card>

            {/* 2 Summary KPI Cards (Tổng {Period} | Trung bình {Period}) */}
            <div className="lg:col-span-4 grid grid-cols-2 lg:grid-cols-1 gap-2.5 lg:gap-3">
              <Card className="px-4 py-4 text-center flex flex-col items-center justify-center">
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {analytics.periodTotalLabel}
                </div>
                <div className="text-2xl lg:text-3xl font-bold tabular-nums mt-1.5">
                  {formatStatNum(analytics.periodTotal)}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  {analytics.periodTotalSub}
                </div>
              </Card>

              {!isMeasure && analytics.avgCycle.length > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    const idx = analytics.avgCycle.indexOf(analytics.activeAvgUnit);
                    const next = analytics.avgCycle[(idx + 1) % analytics.avgCycle.length];
                    setStatsAvgUnit(next);
                  }}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] active:scale-[0.98] transition-all px-4 py-4 text-center cursor-pointer flex flex-col items-center justify-center shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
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
                <Card className="px-4 py-4 text-center flex flex-col items-center justify-center">
                  <div className="text-xs font-medium text-[var(--text-secondary)]">
                    {analytics.periodAvgLabel}
                  </div>
                  <div className="text-2xl lg:text-3xl font-bold tabular-nums mt-1.5">
                    {formatStatNum(analytics.periodAvg)}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] mt-0.5">
                    {analytics.periodAvgSub}
                  </div>
                </Card>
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
              <Card className="lg:col-span-8 px-4 py-4 text-center lg:text-left lg:flex lg:items-center lg:justify-between">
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
              </Card>

              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={() => setAllStreaksOpen(true)}
                className="lg:col-span-4 w-full h-11 lg:h-auto px-5"
              >
                {habit.type === 'quit' ? (
                  <Ban className="w-4 h-4" strokeWidth={1.75} />
                ) : (
                  <Flame className="w-4 h-4 fill-current" />
                )}
                <span>{t('statsViewAllStreaks')}</span>
              </Button>
            </div>

            <div className="h-px bg-[var(--border-subtle)]" />

            {/* 4 Record Cards (4 columns on desktop, stacked on mobile) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 lg:gap-3">
              <Card className="px-4 py-4 text-center">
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
              </Card>

              <Card className="px-4 py-4 text-center">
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
              </Card>

              <Card className="px-4 py-4 text-center">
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
              </Card>

              <Card className="px-4 py-4 text-center">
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
              </Card>
            </div>

            {/* 4 Peak Activity Insight Cards (4 columns on desktop, stacked on mobile) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 lg:gap-3 pt-1">
              <Card className="px-4 py-4 text-center">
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
              </Card>

              <Card className="px-4 py-4 text-center">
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
              </Card>

              <Card className="px-4 py-4 text-center">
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
              </Card>

              <Card className="px-4 py-4 text-center">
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
              </Card>
            </div>
          </div>

          {/* Quit Reset History if applicable */}
          {habit.type === 'quit' ? (
            <div className="space-y-2 pt-2">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                {t('quitHistoryTitle', { count: resetHistory.length })}
              </div>
              {resetHistory.length === 0 ? (
                <EmptyState compact description={t('quitHistoryEmpty')} />
              ) : (
                <div className="space-y-1.5">
                  {resetHistory.map((item) => (
                    <Card
                      key={item.id}
                      className="rounded-xl px-3 py-2 flex items-center justify-between gap-2 shadow-none"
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
                      <IconButton
                        variant="ghost"
                        size="xs"
                        onClick={() => onDeleteEntry(item.id)}
                        title={t('deleteRecord')}
                        aria-label={t('deleteRecord')}
                        className="text-[var(--text-muted)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </IconButton>
                    </Card>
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
            <EmptyState compact description={t('noActivityYet')} />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
              {habitEntries.map((entry) => (
                <Card
                  key={entry.id}
                  className="rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs shadow-none"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold flex items-center gap-2 flex-wrap">
                      <span className="text-[var(--text-muted)] tabular-nums">
                        {formatEntryDateTime(entry)}
                      </span>
                      {entry.kind === 'progress' ? (
                        <span className="tabular-nums">
                          +
                          {isHoursHabit &&
                          (hasFractionalMinutes(entry.value) ||
                            hasFractionalMinutes(habit.target) ||
                            (entry.value > 0 && entry.value < 1) ||
                            (habit.target > 0 && habit.target < 1))
                            ? formatHoursVerbose(entry.value, lang)
                            : `${entry.value} ${unit}`}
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
                      ) : entry.kind === 'pause' ? (
                        <span>{t('quitPausedEntryBadge')}</span>
                      ) : entry.kind === 'resume' ? (
                        <span>{t('quitResumedEntryBadge')}</span>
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
                    <IconButton
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditEntry(entry)}
                      title={t('detailEditEntryTitle')}
                      aria-label={t('detailEditEntryTitle')}
                      className="text-[var(--text-muted)]"
                    >
                      <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </IconButton>
                    <IconButton
                      variant="ghost"
                      size="sm"
                      onClick={() => onDeleteEntry(entry.id)}
                      title={t('delete')}
                      aria-label={t('delete')}
                      className="text-[var(--text-muted)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </IconButton>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Modal: >> Bỏ qua mục thói quen (Skip Habit Entry) */}
      <BottomSheet
        open={skipModalOpen}
        onClose={() => setSkipModalOpen(false)}
        title={t('skipModalTitle')}
        subtitle={formatModalDate(selectedDateKey, lang)}
        maxWidthClass="max-w-md"
        hideCloseButton
        footer={
          <div className="grid grid-cols-2 gap-2.5 w-full">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setSkipModalOpen(false)}
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
              <span>{t('cancel')}</span>
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => {
                onSkipDay(habit, selectedDateKey, skipMode, skipNote);
                setSkipModalOpen(false);
              }}
            >
              <XCircle className="w-4 h-4" strokeWidth={1.75} />
              <span>{t('skipConfirmBtn')}</span>
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="space-y-2.5" role="radiogroup">
            <RadioCard
              selected={skipMode === 'fail'}
              onSelect={() => setSkipMode('fail')}
              title={t('skipFailTitle')}
              description={t('skipFailDesc')}
            />
            <RadioCard
              selected={skipMode === 'preserve'}
              onSelect={() => setSkipMode('preserve')}
              title={t('skipPreserveTitle')}
              description={t('skipPreserveDesc')}
            />
          </div>

          <div className="h-px bg-[var(--border-subtle)]" />

          {/* Attach journal note row */}
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSkipNoteOpen((v) => !v)}
              className="flex-1 h-11 text-xs font-medium"
            >
              {t('skipAttachJournalNote')}
            </Button>
            <Button
              type="button"
              variant={skipNoteOpen ? 'primary' : 'secondary'}
              size="icon"
              onClick={() => setSkipNoteOpen((v) => !v)}
              aria-label={t('skipAttachJournalNote')}
              className="w-11 h-11 shrink-0"
            >
              <SquarePen className="w-4 h-4" strokeWidth={1.75} />
            </Button>
          </div>

          {skipNoteOpen ? (
            <Input
              autoFocus
              value={skipNote}
              onChange={(e) => setSkipNote(e.target.value)}
              placeholder={t('addQuickNotePlaceholder')}
            />
          ) : null}
        </div>
      </BottomSheet>

      {/* Modal: View All Streaks */}
      <BottomSheet
        open={allStreaksOpen}
        onClose={() => setAllStreaksOpen(false)}
        title={t('statsAllStreaksTitle', { count: analytics?.streakRuns.length || 0 })}
        maxWidthClass="max-w-md"
      >
        {!analytics || analytics.streakRuns.length === 0 ? (
          <EmptyState compact description={t('statsNoStreakYet')} />
        ) : (
          <div className="space-y-2">
            {[...analytics.streakRuns].reverse().map((run, idx) => (
              <div
                key={`${run.startKey}-${idx}`}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold tabular-nums flex items-center gap-2">
                    {habit.type === 'quit' ? (
                      <Ban className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                    ) : (
                      <Flame className="w-4 h-4 fill-current shrink-0" />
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
      </BottomSheet>

      {/* Modal: # Nhập (Set Day Total or Add Amount) */}
      <BottomSheet
        open={inputModalOpen}
        onClose={() => setInputModalOpen(false)}
        title={t('detailSetTotalTitle', { date: formatFullDate(selectedDateKey, lang) })}
        subtitle={
          isHoursHabit &&
          (hasFractionalMinutes(habit.target) ||
            hasFractionalMinutes(currentValue) ||
            (habit.target > 0 && habit.target < 1))
            ? `${formatFullDate(selectedDateKey, lang)} · ${formatHoursVerbose(currentValue, lang)} / ${formatHoursVerbose(habit.target, lang)}`
            : t('quickModalSub', {
                date: formatFullDate(selectedDateKey, lang),
                current: currentValue,
                target: habit.target,
                unit,
              })
        }
        maxWidthClass="max-w-md"
        hideCloseButton
        footer={
          <div className="flex gap-2 w-full">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="flex-1"
              onClick={() => setInputModalOpen(false)}
            >
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              form="habit-input-form"
              variant="primary"
              size="lg"
              className="flex-1"
            >
              {t('detailApplyBtn')}
            </Button>
          </div>
        }
      >
        <SegmentedControl
          value={inputMode}
          onValueChange={(next) => {
            setInputMode(next);
            if (next === 'set') {
              if (isHoursHabit) {
                const split = splitHoursAndMinutes(currentValue);
                setInputAmount(String(split.hours));
                setInputMins(String(split.minutes));
              } else {
                setInputAmount(String(currentValue));
              }
            } else if (isHoursHabit) {
              const split = splitHoursAndMinutes(step);
              setInputAmount(String(split.hours));
              setInputMins(String(split.minutes));
            } else {
              setInputAmount(String(step));
            }
          }}
          options={[
            { value: 'set', label: t('detailSetTotalMode') },
            { value: 'add', label: t('detailAddAmountMode') },
          ]}
        />

        <form
          id="habit-input-form"
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            let parsed = 0;
            if (isHoursHabit) {
              const h = Math.max(0, Math.round(Number(inputAmount) || 0));
              const m = Math.max(0, Math.min(59, Math.round(Number(inputMins) || 0)));
              const totalMins = h * 60 + m;
              parsed = totalMins % 60 === 0 ? h : totalMins / 60;
            } else {
              parsed = Math.max(0, Math.round(Number(inputAmount) || 0));
            }
            if (inputMode === 'set') {
              onSetDayTotal(habit, selectedDateKey, parsed, inputNote.trim());
            } else if (parsed > 0) {
              onAdjustDayProgress(habit, selectedDateKey, parsed);
            }
            setInputModalOpen(false);
          }}
        >
          {isHoursHabit ? (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('unitOptionHours')}
                </label>
                <Input
                  type="number"
                  min={0}
                  max={9999}
                  autoFocus
                  value={inputAmount}
                  onChange={(e) => setInputAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('unitOptionMinutes')}
                </label>
                <Input
                  type="number"
                  min={0}
                  max={59}
                  value={inputMins}
                  onChange={(e) => setInputMins(e.target.value)}
                />
              </div>
            </div>
          ) : (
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
          )}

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
        </form>
      </BottomSheet>

      {/* Modal: Edit / Delete a Single Entry Card */}
      <BottomSheet
        open={Boolean(editingEntry)}
        onClose={() => setEditingEntry(null)}
        title={t('detailEditEntryTitle')}
        subtitle={editingEntry ? formatEntryDateTime(editingEntry) : ''}
        maxWidthClass="max-w-md"
        hideCloseButton
        footer={
          editingEntry ? (
            <div className="flex items-center gap-2 w-full">
              <Button
                type="button"
                variant="destructive"
                size="icon"
                className="h-11 w-11"
                title={t('delete')}
                aria-label={t('delete')}
                onClick={() => {
                  onDeleteEntry(editingEntry.id);
                  setEditingEntry(null);
                }}
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.75} />
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="flex-1"
                onClick={() => setEditingEntry(null)}
              >
                {t('cancel')}
              </Button>
              <Button
                type="submit"
                form="edit-entry-form"
                variant="primary"
                size="lg"
                className="flex-1"
              >
                {t('save')}
              </Button>
            </div>
          ) : undefined
        }
      >
        {editingEntry ? (
          <form
            id="edit-entry-form"
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              let nextVal: number;
              if (editingEntry.kind === 'note') {
                nextVal = 0;
              } else if (
                editingEntry.kind === 'skip' ||
                editingEntry.kind === 'reset' ||
                editingEntry.kind === 'pause' ||
                editingEntry.kind === 'resume'
              ) {
                nextVal = editingEntry.value;
              } else if (editingEntry.kind === 'measure' && habit.type === 'weight') {
                nextVal = Math.max(1, Number(editEntryVal) || editingEntry.value);
              } else if (editingEntry.kind === 'progress' && isHoursHabit) {
                const h = Math.max(0, Math.round(Number(editEntryVal) || 0));
                const m = Math.max(0, Math.min(59, Math.round(Number(editEntryMins) || 0)));
                const totalMins = h * 60 + m;
                nextVal = totalMins % 60 === 0 ? h : totalMins / 60;
              } else {
                nextVal = Math.max(0, Math.round(Number(editEntryVal) || 0));
              }

              if (editingEntry.kind === 'progress' && nextVal <= 0) {
                onDeleteEntry(editingEntry.id);
              } else {
                onUpdateEntry(editingEntry.id, nextVal, editEntryNote.trim());
              }
              setEditingEntry(null);
            }}
          >
            {editingEntry.kind === 'progress' && isHoursHabit ? (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    {t('unitOptionHours')}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={9999}
                    value={editEntryVal}
                    onChange={(e) => setEditEntryVal(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    {t('unitOptionMinutes')}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={59}
                    value={editEntryMins}
                    onChange={(e) => setEditEntryMins(e.target.value)}
                  />
                </div>
              </div>
            ) : editingEntry.kind === 'progress' || editingEntry.kind === 'measure' ? (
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
          </form>
        ) : null}
      </BottomSheet>

      {/* Modal: Mục hoạt động mới (Quit Reset / Pause / Resume) */}
      {(() => {
        const selectedActionDt = parseDateKey(quitActionDateKey);
        selectedActionDt.setHours(quitActionHour, quitActionMinute, 0, 0);
        const isFutureResumeSelection =
          quitActionMode === 'resume' && selectedActionDt.getTime() > nowMs;
        const showResumeNow =
          quitActionMode === 'resume' && (hasScheduledResume || isFutureResumeSelection);

        return (
          <BottomSheet
            open={quitActionModalOpen}
            onClose={() => setQuitActionModalOpen(false)}
            title={t('quitNewActivityTitle')}
            maxWidthClass="max-w-md"
            hideCloseButton
            footer={
              <div className="space-y-2.5 w-full">
                {showResumeNow ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        if (hasScheduledResume) {
                          onCancelScheduledQuitResume(habit);
                          setQuitActionModalOpen(false);
                        } else {
                          const nowDt = new Date();
                          setQuitActionDateKey(formatDateKey(nowDt));
                          setQuitActionHour(nowDt.getHours());
                          setQuitActionMinute(nowDt.getMinutes());
                          setQuitActionError(null);
                        }
                      }}
                      className="h-10 text-xs font-semibold text-[var(--text-primary)] px-3"
                    >
                      <X className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                      <span className="truncate">{t('quitCancelScheduleBtn')}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        onQuitResumeAt(habit, new Date().toISOString(), quitActionNote);
                        setQuitActionModalOpen(false);
                      }}
                      className="h-10 text-xs font-semibold text-[var(--text-primary)] px-3"
                    >
                      <Play className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                      <span className="truncate">{t('quitResumeNowBtn')}</span>
                    </Button>
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-2.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={() => setQuitActionModalOpen(false)}
                  >
                    <X className="w-4 h-4" strokeWidth={1.75} />
                    <span>{t('cancel')}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    onClick={() => {
                      const dt = parseDateKey(quitActionDateKey);
                      dt.setHours(quitActionHour, quitActionMinute, 0, 0);
                      if (quitActionMode === 'resume') {
                        const pauseMs = habit.quitPausedAt
                          ? new Date(habit.quitPausedAt).getTime()
                          : NaN;
                        if (Number.isFinite(pauseMs) && dt.getTime() < pauseMs) {
                          setQuitActionError(t('quitResumeBeforePauseError'));
                          return;
                        }
                      } else if (quitActionDateKey > todayKey || dt.getTime() > Date.now()) {
                        setQuitActionError(t('quitStartFutureError'));
                        return;
                      }
                      const iso = dt.toISOString();
                      if (quitActionMode === 'reset') {
                        onQuitResetAt(habit, iso, quitActionNote);
                      } else if (quitActionMode === 'pause') {
                        onQuitPauseAt(habit, iso, quitActionNote);
                      } else {
                        onQuitResumeAt(habit, iso, quitActionNote);
                      }
                      setQuitActionModalOpen(false);
                    }}
                  >
                    {quitActionMode === 'reset' ? (
                      <RotateCw className="w-4 h-4" strokeWidth={1.75} />
                    ) : quitActionMode === 'pause' ? (
                      <Pause className="w-4 h-4" strokeWidth={1.75} />
                    ) : (
                      <Play className="w-4 h-4" strokeWidth={1.75} />
                    )}
                    <span>
                      {quitActionMode === 'reset'
                        ? t('quitResetBtn')
                        : quitActionMode === 'pause'
                          ? t('quitPauseBtn')
                          : isFutureResumeSelection
                            ? t('quitScheduleResumeBtn')
                            : t('quitResumeBtn')}
                    </span>
                  </Button>
                </div>
              </div>
            }
          >
            <div className="space-y-3">
              {quitActionError ? (
                <div className="rounded-2xl border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-[var(--status-danger-text)]">
                  <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span>{quitActionError}</span>
                </div>
              ) : null}

              <div className="space-y-2.5" role="radiogroup">
                <RadioCard
                  selected={quitActionMode === 'reset'}
                  onSelect={() => {
                    setQuitActionMode('reset');
                    setQuitActionError(null);
                  }}
                  title={t('quitResetStartTitle')}
                  description={t('quitResetStartDesc')}
                />
                <RadioCard
                  selected={quitActionMode === 'pause' || quitActionMode === 'resume'}
                  onSelect={() => {
                    setQuitActionMode(isQuitPaused ? 'resume' : 'pause');
                    setQuitActionError(null);
                  }}
                  title={isQuitPaused ? t('quitResumeTrackingTitle') : t('quitPauseTrackingTitle')}
                  description={isQuitPaused ? t('quitResumeTrackingDesc') : t('quitPauseTrackingDesc')}
                />
              </div>

              <WheelPickerFrame className="px-2 py-2">
                <DateTimeWheelPicker
                  dateKey={quitActionDateKey}
                  todayKey={todayKey}
                  includeTime={true}
                  hour={quitActionHour}
                  minute={quitActionMinute}
                  visibleRows={5}
                  showWeekday={true}
                  futureDays={quitActionMode === 'resume' ? 90 : 7}
                  onChangeDateKey={(dk) => {
                    setQuitActionDateKey(dk);
                    setQuitActionError(null);
                  }}
                  onChangeHour={(h) => {
                    setQuitActionHour(h);
                    setQuitActionError(null);
                  }}
                  onChangeMinute={(m) => {
                    setQuitActionMinute(m);
                    setQuitActionError(null);
                  }}
                />
              </WheelPickerFrame>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setQuitActionNoteOpen((v) => !v)}
                  className="flex-1 h-11 text-xs font-medium"
                >
                  {t('skipAttachJournalNote')}
                </Button>
                <Button
                  type="button"
                  variant={quitActionNoteOpen ? 'primary' : 'secondary'}
                  size="icon"
                  onClick={() => setQuitActionNoteOpen((v) => !v)}
                  aria-label={t('skipAttachJournalNote')}
                  className="w-11 h-11 shrink-0"
                >
                  <SquarePen className="w-4 h-4" strokeWidth={1.75} />
                </Button>
              </div>

              {quitActionNoteOpen ? (
                <Input
                  autoFocus
                  value={quitActionNote}
                  onChange={(e) => setQuitActionNote(e.target.value)}
                  placeholder={t('addQuickNotePlaceholder')}
                />
              ) : null}
            </div>
          </BottomSheet>
        );
      })()}

      {/* Modal: Sửa Mục hoạt động (Edit / Delete Quit Start) */}
      <BottomSheet
        open={quitEditModalOpen}
        onClose={() => setQuitEditModalOpen(false)}
        title={t('quitEditActivityTitle')}
        maxWidthClass="max-w-md"
        footer={
          <div className="grid grid-cols-2 gap-2.5 w-full">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => {
                onDeleteQuitStart(habit);
                setQuitEditModalOpen(false);
              }}
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.75} />
              <span>{t('delete')}</span>
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => {
                const dt = parseDateKey(quitEditDateKey);
                dt.setHours(quitEditHour, quitEditMinute, 0, 0);
                if (quitEditDateKey > todayKey || dt.getTime() > Date.now()) {
                  setQuitEditError(t('quitStartFutureError'));
                  return;
                }
                const newIso = dt.toISOString();
                const newMs = dt.getTime();
                const matchingResetId = habit.quitStartedAt
                  ? habitEntries.find(
                      (e) => e.kind === 'reset' && e.occurredAt === habit.quitStartedAt,
                    )?.id
                  : undefined;
                const conflicts = habitEntries
                  .filter((e) => {
                    if (e.kind !== 'reset' && e.kind !== 'pause' && e.kind !== 'resume') {
                      return false;
                    }
                    if (matchingResetId && e.id === matchingResetId) return false;
                    const tMs = new Date(e.occurredAt).getTime();
                    return Number.isFinite(tMs) && tMs > newMs;
                  })
                  .sort(
                    (a, b) =>
                      new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime(),
                  );

                if (conflicts.length > 0) {
                  setQuitEditPendingIso(newIso);
                  setQuitEditConflictEntries(conflicts);
                  setQuitEditAfterPolicy('delete');
                  setQuitEditModalOpen(false);
                  setQuitStartConflictOpen(true);
                  return;
                }

                onUpdateQuitStart(habit, newIso, 'keep');
                setQuitEditModalOpen(false);
              }}
            >
              <Save className="w-4 h-4" strokeWidth={1.75} />
              <span>{t('save')}</span>
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          {quitEditError ? (
            <div className="rounded-2xl border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-[var(--status-danger-text)]">
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{quitEditError}</span>
            </div>
          ) : null}

          <div className="text-xs font-medium text-[var(--text-secondary)] text-center">
            {t('quitResetEntryLabel')}
          </div>

          <WheelPickerFrame className="px-2 py-2">
            <DateTimeWheelPicker
              dateKey={quitEditDateKey}
              todayKey={todayKey}
              includeTime={true}
              hour={quitEditHour}
              minute={quitEditMinute}
              visibleRows={5}
              showWeekday={true}
              onChangeDateKey={(dk) => {
                setQuitEditDateKey(dk);
                setQuitEditError(null);
              }}
              onChangeHour={(h) => {
                setQuitEditHour(h);
                setQuitEditError(null);
              }}
              onChangeMinute={(m) => {
                setQuitEditMinute(m);
                setQuitEditError(null);
              }}
            />
          </WheelPickerFrame>
        </div>
      </BottomSheet>

      {/* Modal: Xác nhận xử lý các mục từ bỏ sau ngày bắt đầu mới */}
      <BottomSheet
        open={quitStartConflictOpen}
        onClose={() => setQuitStartConflictOpen(false)}
        title={t('quitEditActivityTitle')}
        maxWidthClass="max-w-md"
        hideCloseButton
        footer={
          <div className="grid grid-cols-2 gap-2.5 w-full">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setQuitStartConflictOpen(false)}
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
              <span>{t('cancel')}</span>
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => {
                if (quitEditPendingIso) {
                  onUpdateQuitStart(habit, quitEditPendingIso, quitEditAfterPolicy);
                }
                setQuitStartConflictOpen(false);
                setQuitEditPendingIso(null);
                setQuitEditConflictEntries([]);
              }}
            >
              <Save className="w-4 h-4" strokeWidth={1.75} />
              <span>
                {quitEditAfterPolicy === 'delete'
                  ? t('quitDeleteAndSaveBtn')
                  : t('quitKeepAndSaveBtn')}
              </span>
            </Button>
          </div>
        }
      >
        <div className="space-y-3.5">
          <div className="text-center space-y-1">
            <div className="text-sm text-[var(--text-primary)]">
              <span className="font-medium">{t('quitNewStartPrefix')} </span>
              <span className="font-bold tabular-nums">
                {quitEditPendingIso ? formatDateTimeDMY(quitEditPendingIso) : ''}
              </span>
            </div>
            <div className="text-xs text-[var(--text-secondary)]">
              {t('quitEditConflictSubtitle')}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 max-h-40 overflow-y-auto space-y-2">
            {quitEditConflictEntries.map((entry) => {
              const badgeLabel =
                entry.kind === 'reset'
                  ? t('quitResetBtn')
                  : entry.kind === 'pause'
                    ? t('quitPauseBtn')
                    : t('quitResumeBtn');
              return (
                <div
                  key={entry.id}
                  className="flex items-center gap-2.5 text-xs"
                >
                  <ChipBadge variant="muted" size="xs" className="rounded-md bg-[var(--bg-surface-elevated)] text-[var(--text-primary)]">
                    {badgeLabel}
                  </ChipBadge>
                  <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatDateTimeDMY(entry.occurredAt)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="space-y-2" role="radiogroup">
            <RadioCard
              compact
              selected={quitEditAfterPolicy === 'delete'}
              onSelect={() => setQuitEditAfterPolicy('delete')}
              title={t('quitDeleteAfterTitle')}
              description={t('quitDeleteAfterDesc')}
            />
            <RadioCard
              compact
              selected={quitEditAfterPolicy === 'keep'}
              onSelect={() => setQuitEditAfterPolicy('keep')}
              title={t('quitKeepAfterTitle')}
              description={t('quitKeepAfterDesc')}
            />
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
