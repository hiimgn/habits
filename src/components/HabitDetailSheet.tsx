import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Ban,
  FastForward,
  Flame,
  Hash,
  Minus,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Scale,
  Send,
  Smile,
  SquarePen,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { DateTimeWheelPicker } from '@/components/DateTimeWheelPicker';
import { JournalTrackTab } from '@/components/JournalTrackTab';
import { MeasureHistoryTab, MoodTrackTab, WeightTrackTab } from '@/components/measure';
import { HabitStatsPanel } from '@/components/stats';
import {
  AppSheet,
  ChipBadge,
  EmptyState,
  IconButton,
  QuitOrbitBorder,
  RadioCard,
  SegmentedControl,
  SegmentedProgressBorder,
  SlidingPillTrack,
  WheelPickerFrame,
} from '@/components/app';
import { Button, Card, Input, Popover, PopoverContent, PopoverTrigger } from '@/components/ui';
import {
  buildHabitSkipsByDate,
  buildMeasureByDate,
  buildQuitResetDates,
  calculateHabitStreakAsOf,
  formatDateDMY,
  formatDateKey,
  formatDateTimeDMY,
  formatFullDate,
  formatFullMonthYear,
  formatGoalPillNumber,
  formatHoursVerbose,
  formatQuitSinceTimestamp,
  getHabitPeriodTotal,
  getHabitStartDateKey,
  getHabitStepAmount,
  getHabitStreakRuns,
  getLatestMeasureOnOrBefore,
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
  resolveEntryEffectiveDateKey,
  resolveEntryTimestampIso,
  splitHoursAndMinutes,
  type SkipMode,
} from '@/lib/date';
import { useBackStack } from '@/lib/backStack';
import { isHabitCompletedInPeriod } from '@/lib/grouping';
import { displayHabitUnit, useI18n, type Lang } from '@/lib/i18n';
import { buildHabitTotalsByDateForHabit, isFreeNoteEntry } from '@/lib/journalNotes';
import {
  formatWeightKgValue,
  formatWeightRecordDateParts,
  getActiveMoodEntries,
  getActiveWeightEntries,
  getLatestWeightEntry,
  sortMeasureEntriesNewestFirst,
} from '@/lib/measureRecords';
import {
  formatElapsedAriaLabel,
  formatElapsedFromSeconds,
  formatElapsedTwoLines,
} from '@/lib/elapsed';
import { formatMoodScoreDisplay } from '@/lib/mood';
import { getProgressRingState } from '@/lib/progressRing';
import type { StatsPeriod } from '@/lib/stats';
import type { MeasurePeriod } from '@/lib/weightStats';
import { cn } from '@/lib/utils';
import type { Habit, HabitEntry } from '@/types/habit';

type DetailTab = 'track' | 'stats' | 'history';

interface HabitDetailSheetProps {
  habit: Habit | null;
  entries: HabitEntry[];
  initialDateKey: string;
  todayKey: string;
  nowMs: number;
  dayRolloverHour: number;
  readOnly?: boolean;
  onClose: () => void;
  onEditHabit?: (habit: Habit) => void;
  onArchiveHabit?: (habit: Habit) => void;
  onRestoreHabit?: (habit: Habit) => Promise<boolean> | boolean | void;
  onDeleteHabit: (habit: Habit) => void;
  onAdjustDayProgress?: (habit: Habit, dateKey: string, delta: number) => void;
  onSetDayTotal?: (habit: Habit, dateKey: string, newTotal: number, note?: string) => void;
  onUpdateEntry?: (entryId: string, value: number, note: string) => void;
  onDeleteEntry?: (entryId: string) => void;
  onAddNote?: (habit: Habit, dateKey: string, note: string) => void;
  onSkipDay?: (habit: Habit, dateKey: string, mode: SkipMode, note: string) => void;
  onOpenTimer?: (habit: Habit) => void;
  onQuitResetAt?: (habit: Habit, atIso: string, note: string) => void;
  onQuitPauseAt?: (habit: Habit, atIso: string, note: string) => void;
  onQuitResumeAt?: (habit: Habit, atIso: string, note: string) => void;
  onCancelScheduledQuitResume?: (habit: Habit) => void;
  onUpdateQuitStart?: (habit: Habit, newIso: string, afterPolicy: 'delete' | 'keep') => void;
  onDeleteQuitStart?: (habit: Habit) => void;
  onOpenMeasureModal?: (habit: Habit, dateKey: string) => void;
  onOpenWeightEntry?: (habit: Habit, editingEntry: HabitEntry | null) => void;
  onDeleteAllWeightEntries?: (habit: Habit) => Promise<void> | void;
  onExportWeightCsv?: (habit: Habit, weightEntries: HabitEntry[]) => void;
  onOpenMoodEntry?: (habit: Habit, editingEntry: HabitEntry | null) => void;
  onDeleteAllMoodEntries?: (habit: Habit) => Promise<void> | void;
  onExportMoodCsv?: (habit: Habit, moodEntries: HabitEntry[]) => void;
  onOpenJournalNote?: () => void;
  onOpenJournalTab?: () => void;
}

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

function formatEntryDateTime(entry: HabitEntry): string {
  const [y, m, d] = entry.dateKey.split('-');
  const datePart = y && m && d ? `${d}/${m}/${y}` : entry.dateKey;
  if (entry.hasTime === false && !entry.timestamp) return datePart;
  const iso =
    entry.kind === 'measure' || entry.timestamp
      ? resolveEntryTimestampIso(entry)
      : entry.occurredAt;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return datePart;
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${datePart} ${hh}:${mm}`;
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
  habit: propHabit,
  entries,
  initialDateKey,
  todayKey,
  nowMs,
  dayRolloverHour,
  readOnly = false,
  onClose,
  onEditHabit,
  onArchiveHabit,
  onRestoreHabit,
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
  onOpenWeightEntry,
  onDeleteAllWeightEntries,
  onExportWeightCsv,
  onOpenMoodEntry,
  onDeleteAllMoodEntries,
  onExportMoodCsv,
  onOpenJournalNote,
  onOpenJournalTab,
}: HabitDetailSheetProps) {
  const { lang, t } = useI18n();
  const lastHabitRef = useRef<Habit | null>(null);
  if (propHabit) {
    lastHabitRef.current = propHabit;
  }
  const habit = propHabit ?? lastHabitRef.current;
  const isReadOnly = Boolean(readOnly || habit?.archived);

  const safeInitialDate = initialDateKey <= todayKey ? initialDateKey : todayKey;
  const [activeTab, setActiveTab] = useState<DetailTab>('track');
  const [selectedDateKey, setSelectedDateKey] = useState(safeInitialDate);
  const [viewYear, setViewYear] = useState(() => parseDateKey(safeInitialDate).getFullYear());
  const [viewMonth0, setViewMonth0] = useState(() => parseDateKey(safeInitialDate).getMonth());

  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useBackStack({
    enabled: Boolean(propHabit) && menuOpen,
    kind: 'popover',
    onBack: () => {
      setMenuOpen(false);
    },
  });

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

  // Quit action modal ("Ghi nhận mới": Reset / Pause / Resume)
  const [quitActionModalOpen, setQuitActionModalOpen] = useState(false);
  const [quitActionMode, setQuitActionMode] = useState<'reset' | 'pause' | 'resume'>('reset');
  const [quitActionDateKey, setQuitActionDateKey] = useState(todayKey);
  const [quitActionHour, setQuitActionHour] = useState(() => new Date().getHours());
  const [quitActionMinute, setQuitActionMinute] = useState(() => new Date().getMinutes());
  const [quitActionNoteOpen, setQuitActionNoteOpen] = useState(false);
  const [quitActionNote, setQuitActionNote] = useState('');
  const [quitActionError, setQuitActionError] = useState<string | null>(null);

  // Quit edit start modal ("Sửa ghi nhận": Mục đặt lại)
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
  const [allStreaksOpen, setAllStreaksOpen] = useState(false);

  // Weight track tab state
  const [weightPeriod, setWeightPeriod] = useState<MeasurePeriod>('month');
  const [weightAnchorKey, setWeightAnchorKey] = useState(safeInitialDate);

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
    if (
      !propHabit ||
      propHabit.type === 'weight' ||
      propHabit.type === 'mood' ||
      propHabit.type === 'journal' ||
      activeTab !== 'track'
    ) {
      return;
    }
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
  }, [propHabit, activeTab, viewYear, viewMonth0, calSnapTarget, calDragOffsetPx, lang]);

  useEffect(() => {
    if (!propHabit) return;
    const clamped = initialDateKey <= todayKey ? initialDateKey : todayKey;
    const dt = parseDateKey(clamped);
    setActiveTab('track');
    setSelectedDateKey(clamped);
    setViewYear(dt.getFullYear());
    setViewMonth0(dt.getMonth());
    setStatsPeriod('month');
    setStatsAnchorKey(clamped);
    setWeightPeriod('month');
    setWeightAnchorKey(clamped);
    setAllStreaksOpen(false);
    setMenuOpen(false);
    setConfirmDeleteOpen(false);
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
    () =>
      habit
        ? buildHabitTotalsByDateForHabit(habit, entries, dayRolloverHour)
        : new Map<string, number>(),
    [entries, habit, dayRolloverHour],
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
  const habitEntries = useMemo(() => {
    if (!habit) return [];
    const list =
      habit.type === 'journal'
        ? entries
            .filter(
              (e) =>
                !e.deletedAt &&
                (isFreeNoteEntry(e) || (e.habitId === habit.id && e.kind === 'skip')),
            )
            .map((e) => {
              const dk = resolveEntryEffectiveDateKey(e, dayRolloverHour);
              return dk === e.dateKey ? e : { ...e, dateKey: dk };
            })
        : entries.filter((e) => !e.deletedAt && e.habitId === habit.id);

    return [...list].sort((a, b) => {
      const isoA = a.kind === 'measure' || a.timestamp ? resolveEntryTimestampIso(a) : a.occurredAt;
      const isoB = b.kind === 'measure' || b.timestamp ? resolveEntryTimestampIso(b) : b.occurredAt;
      const msA = new Date(isoA).getTime();
      const msB = new Date(isoB).getTime();
      if (Number.isFinite(msA) && Number.isFinite(msB) && msA !== msB) {
        return msB - msA;
      }
      return isoB.localeCompare(isoA);
    });
  }, [entries, habit, dayRolloverHour]);
  const weightMeasureEntries = useMemo(
    () => (habit && habit.type === 'weight' ? getActiveWeightEntries(entries, habit.id) : []),
    [entries, habit],
  );
  const moodMeasureEntries = useMemo(
    () => (habit && habit.type === 'mood' ? getActiveMoodEntries(entries, habit.id) : []),
    [entries, habit],
  );

  const streakRuns = useMemo(
    () =>
      habit
        ? getHabitStreakRuns(habit, totalsByDate, todayKey, skipByDate, habitEntries, nowMs)
        : [],
    [habit, totalsByDate, todayKey, skipByDate, habitEntries, nowMs],
  );

  const quitOrbitPhaseSec = useMemo(() => {
    if (!habit || habit.type !== 'quit' || !habit.quitStartedAt) return 0;
    const elapsedMs = isHabitQuitPaused(habit)
      ? Math.max(0, Date.now() - new Date(habit.quitStartedAt).getTime())
      : getQuitElapsedMs(habit, Date.now());
    return (((elapsedMs % 60000) + 60000) % 60000) / 1000;
  }, [habit?.id, habit?.type, habit?.quitStartedAt, selectedDateKey]);

  const [heroTransitionMs, setHeroTransitionMs] = useState(300);
  const prevHeroTrackRef = useRef<{ contextKey: string; periodValue: number } | null>(null);
  const heroPeriodValueForTransition = habit
    ? getHabitPeriodTotal(habit, totalsByDate, selectedDateKey)
    : 0;
  const heroTargetForTransition = habit
    ? (habit.goalType || 'positive') === 'negative'
      ? Math.max(0, habit.target)
      : habit.target > 0
        ? habit.target
        : 1
    : 1;

  useLayoutEffect(() => {
    const contextKey = `${habit?.id ?? ''}:${selectedDateKey}`;
    const prev = prevHeroTrackRef.current;
    prevHeroTrackRef.current = { contextKey, periodValue: heroPeriodValueForTransition };

    if (!habit || !prev || prev.contextKey !== contextKey) {
      setHeroTransitionMs(300);
      return;
    }

    const deltaVal = Math.abs(heroPeriodValueForTransition - prev.periodValue);
    if (deltaVal <= 1e-6) return;

    const denom = heroTargetForTransition > 0 ? heroTargetForTransition : 1;
    const deltaRatio = Math.min(1, deltaVal / denom);
    const nextMs = Math.min(850, Math.max(300, Math.round(280 + deltaRatio * 570)));
    setHeroTransitionMs(nextMs);
  }, [habit, selectedDateKey, heroPeriodValueForTransition, heroTargetForTransition]);

  if (!habit) {
    return (
      <AppSheet open={false} onClose={onClose} size="form" maxWidthClass="max-w-4xl" title="">
        {null}
      </AppSheet>
    );
  }

  const isMeasure = habit.type === 'mood' || habit.type === 'weight';
  const targetBased = isTargetHabit(habit);
  const goalType = habit.goalType || 'positive';
  const goalPeriod = habit.goalPeriod || 'day';
  const unit = displayHabitUnit(habit.unit, habit.unitPlural, habit.target, lang);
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
  const latestWeightEntryOnDay =
    habit.type === 'weight'
      ? getLatestWeightEntry(entries, habit.id, selectedDateKey)
      : null;
  const latestWeightOnDay = latestWeightEntryOnDay
    ? { dateKey: latestWeightEntryOnDay.dateKey, value: latestWeightEntryOnDay.value }
    : habit.type === 'weight'
      ? getLatestMeasureOnOrBefore(measureByDate, selectedDateKey)
      : null;

  const isCompletedOnSelected = isMeasure
    ? isHabitCompletedInPeriod(habit, habitEntries, selectedDateKey, {
        totalsByDate,
        measureByDate,
        dayRolloverHour,
      })
    : habit.type !== 'quit' && isHabitGoalSatisfied(habit, periodValue);

  const habitStartKey = getHabitStartDateKey(habit, dayRolloverHour);
  const heroValidDate =
    goalType === 'negative'
      ? selectedDateKey <= todayKey && selectedDateKey >= habitStartKey
      : selectedDateKey <= todayKey;
  const heroRingState = targetBased
    ? getProgressRingState(habit, periodValue, { isValidDate: heroValidDate, lang })
    : null;

  const progressRatio = isMeasure
    ? isCompletedOnSelected
      ? 1
      : 0
    : habit.type === 'quit'
      ? 0
      : Math.min(1, Math.max(0, periodValue / Math.max(1e-6, target)));
  const progressPercent = heroRingState
    ? Math.round(heroRingState.fillRatio * 1000) / 10
    : Math.round(progressRatio * 1000) / 10;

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

  const rawSelectedDayEntries = habitEntries.filter((e) => e.dateKey === selectedDateKey);
  const selectedDayEntries =
    habit.type === 'weight'
      ? sortMeasureEntriesNewestFirst(rawSelectedDayEntries)
      : rawSelectedDayEntries;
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
    if (habit.type === 'journal') {
      setNoteOpen(true);
      return;
    }
    if (habit.type === 'weight') {
      onOpenWeightEntry?.(habit, null);
      return;
    }
    if (isMeasure) {
      onOpenMeasureModal?.(habit, selectedDateKey);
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

  let quitDetailDisplay: { line1: string; line2: string; ariaLabel?: string } = {
    ...formatElapsedTwoLines(0),
    ariaLabel: formatElapsedAriaLabel(0, lang),
  };
  let quitHasStartedOnSelected = false;
  let quitElapsedSecondsForMilestone = 0;

  if (habit.type === 'quit') {
    if (selectedDateKey === todayKey) {
      quitHasStartedOnSelected = Boolean(habit.quitStartedAt);
      const elapsedMs = habit.quitStartedAt ? getQuitElapsedMs(habit, nowMs) : 0;
      quitElapsedSecondsForMilestone = Math.floor(elapsedMs / 1000);
      const twoLines = formatElapsedTwoLines(elapsedMs);
      quitDetailDisplay = {
        ...twoLines,
        ariaLabel: formatElapsedAriaLabel(elapsedMs, lang),
      };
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
      const daysText = t('quitDaysCount', { n: daysOnDate ?? 0 });
      quitDetailDisplay = {
        line1: daysText,
        line2: '',
        ariaLabel: daysText,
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

  const submitInputModal = () => {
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
      onSetDayTotal?.(habit, selectedDateKey, parsed, inputNote.trim());
    } else if (parsed > 0) {
      onAdjustDayProgress?.(habit, selectedDateKey, parsed);
    }
    setInputModalOpen(false);
  };

  const submitEditEntry = () => {
    if (!editingEntry) return;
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

    if (
      (editingEntry.kind === 'progress' && nextVal <= 0) ||
      (editingEntry.kind === 'note' && !editEntryNote.trim())
    ) {
      onDeleteEntry?.(editingEntry.id);
    } else {
      onUpdateEntry?.(editingEntry.id, nextVal, editEntryNote.trim());
    }
    setEditingEntry(null);
  };

  const submitQuitAction = () => {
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
      onQuitResetAt?.(habit, iso, quitActionNote);
    } else if (quitActionMode === 'pause') {
      onQuitPauseAt?.(habit, iso, quitActionNote);
    } else {
      onQuitResumeAt?.(habit, iso, quitActionNote);
    }
    setQuitActionModalOpen(false);
  };

  const submitQuitEdit = () => {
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

    onUpdateQuitStart?.(habit, newIso, 'keep');
    setQuitEditModalOpen(false);
  };

  const inputModalDirty =
    inputNote.trim().length > 0 ||
    (inputMode === 'set' &&
      (isHoursHabit
        ? Number(inputAmount) * 60 + Number(inputMins) !== Math.round(currentValue * 60)
        : inputAmount !== String(currentValue)));

  const editEntryDirty = Boolean(
    editingEntry &&
      (editEntryNote.trim() !== (editingEntry.note || '').trim() ||
        (editingEntry.kind === 'progress' && isHoursHabit
          ? Number(editEntryVal) * 60 + Number(editEntryMins) !== Math.round(editingEntry.value * 60)
          : (editingEntry.kind === 'progress' || editingEntry.kind === 'measure') &&
            editEntryVal !== String(editingEntry.value))),
  );

  const handleRestoreFromDetail = async () => {
    if (!onRestoreHabit) return;
    const ok = await onRestoreHabit(habit);
    if (ok !== false) {
      onClose();
    }
  };

  return (
    <AppSheet
      open={Boolean(propHabit)}
      onClose={onClose}
      size="form"
      maxWidthClass="max-w-4xl"
      title={habit.name}
      subtitle={
        isReadOnly ? (
          <div className="flex items-center gap-2 flex-wrap">
            <ChipBadge variant="muted" size="xs" className="text-[var(--text-secondary)]">
              {t('archivedTitle')}
            </ChipBadge>
            {habit.description?.trim() ? (
              <span className="text-[13px] text-[var(--text-secondary)] truncate">
                {habit.description.trim()}
              </span>
            ) : null}
          </div>
        ) : (
          habit.description?.trim() || undefined
        )
      }
      headerActions={
        <Popover open={menuOpen} onOpenChange={setMenuOpen}>
          <PopoverTrigger asChild>
            <IconButton
              variant="ghost"
              size="sm"
              title={t('detailMoreActions')}
              aria-label={t('detailMoreActions')}
              aria-expanded={menuOpen}
            >
              <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} />
            </IconButton>
          </PopoverTrigger>

          <PopoverContent
            side="bottom"
            align="end"
            sideOffset={4}
            collisionPadding={12}
            role="menu"
            onOpenAutoFocus={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => e.preventDefault()}
            className="w-fit min-w-[112px] max-w-[calc(100vw-24px)] p-1 space-y-0.5"
          >
            {isReadOnly ? (
              onRestoreHabit ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    void handleRestoreFromDetail();
                  }}
                  className="w-full min-h-[40px] h-10 flex items-center gap-2 px-3 rounded-xl text-sm font-medium whitespace-nowrap text-foreground hover:bg-foreground/10 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-4 h-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                  <span>{t('archivedRestoreBtn')}</span>
                </button>
              ) : null
            ) : (
              <>
                {onEditHabit ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onEditHabit(habit);
                    }}
                    className="w-full min-h-[40px] h-10 flex items-center gap-2 px-3 rounded-xl text-sm font-medium whitespace-nowrap text-foreground hover:bg-foreground/10 cursor-pointer transition-colors"
                  >
                    <Pencil className="w-4 h-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                    <span>{t('editShort')}</span>
                  </button>
                ) : null}
                {onArchiveHabit ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onArchiveHabit(habit);
                      onClose();
                    }}
                    className="w-full min-h-[40px] h-10 flex items-center gap-2 px-3 rounded-xl text-sm font-medium whitespace-nowrap text-foreground hover:bg-foreground/10 cursor-pointer transition-colors"
                  >
                    <Archive className="w-4 h-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                    <span>{t('archiveAction')}</span>
                  </button>
                ) : null}
              </>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                setConfirmDeleteOpen(true);
              }}
              className="w-full min-h-[40px] h-10 flex items-center gap-2 px-3 rounded-xl text-sm font-medium whitespace-nowrap text-[var(--destructive)] hover:bg-[var(--destructive)]/10 cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{t('delete')}</span>
            </button>
          </PopoverContent>
        </Popover>
      }
      primaryAction={
        isReadOnly && onRestoreHabit
          ? {
              label: t('restoreHabitBtn'),
              onClick: () => {
                void handleRestoreFromDetail();
              },
            }
          : undefined
      }
      footer={
        !isReadOnly && activeTab === 'track' && targetBased && habit.type !== 'journal' ? (
          <div className="flex items-center justify-between gap-3 w-full max-w-sm mx-auto">
            <IconButton
              variant="surface-elevated"
              size="lg"
              disabled={currentValue <= 0}
              onClick={() => {
                const subtractAmt = Math.min(currentValue, step);
                if (subtractAmt > 0) {
                  onAdjustDayProgress?.(habit, selectedDateKey, -subtractAmt);
                }
              }}
              aria-label={t('detailDecreaseAria', { step, unit })}
            >
              <Minus className="w-5 h-5" strokeWidth={1.75} />
            </IconButton>

            <button
              type="button"
              onClick={openInputModal}
              className="flex-1 min-w-0 h-11 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] px-4 flex items-center justify-center text-sm font-semibold tabular-nums text-[var(--text-primary)] active:scale-[0.98] transition-all cursor-pointer truncate"
            >
              {(() => {
                const displayVal = goalPeriod !== 'day' ? periodValue : currentValue;
                const valLabel = formatGoalPillNumber(displayVal, lang);
                const targetLabel = formatGoalPillNumber(habit.target, lang);
                return `${valLabel} / ${targetLabel}`;
              })()}
            </button>

            <IconButton
              variant="primary"
              size="lg"
              onClick={() => onAdjustDayProgress?.(habit, selectedDateKey, step)}
              aria-label={t('detailIncreaseAria', { step, unit })}
            >
              <Plus className="w-5 h-5" strokeWidth={2.25} />
            </IconButton>
          </div>
        ) : undefined
      }
    >

      {/* 2-Tab (Weight / Mood) or 3-Tab Segmented Control (hidden for single-panel Journal) */}
      {habit.type !== 'journal' ? (
        <SegmentedControl
          value={
            habit.type === 'weight' || habit.type === 'mood'
              ? activeTab === 'history'
                ? 'history'
                : 'track'
              : activeTab
          }
          onValueChange={setActiveTab}
          className="lg:w-auto lg:inline-grid mb-4 lg:mb-6"
          itemClassName="px-2.5 sm:px-4"
          options={
            habit.type === 'weight' || habit.type === 'mood'
              ? [
                  { value: 'track', label: t('detailTabTrack') },
                  { value: 'history', label: t('detailTabHistory') },
                ]
              : [
                  { value: 'track', label: t('detailTabTrack') },
                  { value: 'stats', label: t('detailTabStats') },
                  { value: 'history', label: t('detailTabHistory') },
                ]
          }
        />
      ) : null}

      {/* TAB 1: TRACK (Theo dõi) */}
      {habit.type === 'journal' ? (
        <JournalTrackTab
          habit={habit}
          entries={entries}
          period={weightPeriod}
          anchorDateKey={weightAnchorKey}
          todayKey={todayKey}
          dayRolloverHour={dayRolloverHour}
          nowMs={nowMs}
          isReadOnly={isReadOnly}
          onPeriodChange={setWeightPeriod}
          onAnchorDateChange={setWeightAnchorKey}
          onWriteNote={onOpenJournalNote}
          onOpenJournalTab={onOpenJournalTab}
        />
      ) : activeTab === 'track' && habit.type === 'weight' ? (
        <WeightTrackTab
          habit={habit}
          entries={entries}
          period={weightPeriod}
          anchorDateKey={weightAnchorKey}
          todayKey={todayKey}
          dayRolloverHour={dayRolloverHour}
          isReadOnly={isReadOnly}
          onPeriodChange={setWeightPeriod}
          onAnchorDateChange={setWeightAnchorKey}
          onSetTarget={onEditHabit ? () => onEditHabit(habit) : undefined}
          onOpenWeightEntry={
            onOpenWeightEntry ? () => onOpenWeightEntry(habit, null) : undefined
          }
        />
      ) : activeTab === 'track' && habit.type === 'mood' ? (
        <MoodTrackTab
          habit={habit}
          entries={entries}
          period={weightPeriod}
          anchorDateKey={weightAnchorKey}
          todayKey={todayKey}
          dayRolloverHour={dayRolloverHour}
          isReadOnly={isReadOnly}
          onPeriodChange={setWeightPeriod}
          onAnchorDateChange={setWeightAnchorKey}
          onOpenMoodEntry={
            onOpenMoodEntry ? () => onOpenMoodEntry(habit, null) : undefined
          }
        />
      ) : activeTab === 'track' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
          <Card className="lg:col-span-5 p-4 select-none">
            {/* Calendar Header: [ Streak ] [ Month Year ] [ Locate Today ] */}
            <div className="flex items-center justify-between gap-2 mb-4">
              <div
                title={
                  habit.type === 'mood' || (habit.goalPeriod && habit.goalPeriod !== 'day' && !isMeasure)
                    ? t(
                        habit.goalPeriod === 'week'
                          ? 'measureStreakWeekTooltip'
                          : habit.goalPeriod === 'month'
                            ? 'measureStreakMonthTooltip'
                            : habit.goalPeriod === 'year'
                              ? 'measureStreakYearTooltip'
                              : habit.goalPeriod === 'custom'
                                ? 'measureStreakCustomTooltip'
                                : 'measureStreakDayTooltip',
                        { n: selectedStreak },
                      )
                    : !isMeasure
                      ? t('streakTooltip', { n: selectedStreak })
                      : undefined
                }
                className="h-9 min-w-[36px] px-3 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold tabular-nums shrink-0"
              >
                {habit.type === 'quit' ? (
                  <>
                    <Ban
                      strokeWidth={1.75}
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
                  <>
                    <Smile
                      className={cn(
                        'w-4 h-4',
                        selectedStreak > 0
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]',
                      )}
                      strokeWidth={1.75}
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
                ) : habit.type === 'weight' ? (
                  <Scale className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
                ) : (
                  <>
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
                      strokeWidth={1.75}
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
                        let cellRing = null as ReturnType<typeof getProgressRingState> | null;
                        if (targetBased) {
                          const dv = totalsByDate.get(cell.dateKey) || 0;
                          const isValidCell =
                            goalType === 'negative'
                              ? !isFuture && cell.dateKey >= habitStartKey
                              : !isFuture && dv > 0;
                          const cellHabit =
                            goalPeriod !== 'day' && goalType === 'positive'
                              ? {
                                  ...habit,
                                  type: 'timer' as const,
                                  target: Math.max(1, step),
                                }
                              : habit;
                          cellRing = getProgressRingState(cellHabit, dv, {
                            isValidDate: isValidCell,
                            lang,
                          });
                        } else if (!isFuture) {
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
                          }
                        }
                        const hasAnyProgress = cellRing
                          ? cellRing.visible &&
                            (cellRing.layers.length > 0 || goalType === 'negative')
                          : cellRatio > 0;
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
                                'relative w-9 h-9 rounded-full flex items-center justify-center text-[13px] tabular-nums transition-colors select-none after:content-[""] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:min-w-[44px] after:min-h-[44px]',
                                !cell.inMonth && !isSelected && 'opacity-40',
                                isFuture && !isSelected && 'opacity-40',
                                isFuture && habit.type !== 'quit' && 'cursor-not-allowed',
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
                                  segments={cellRing ? cellRing.segments : 1}
                                  ratio={cellRing ? undefined : cellRatio}
                                  layers={cellRing ? cellRing.layers : undefined}
                                  trackColor="var(--border-strong)"
                                  progressColor="var(--text-primary)"
                                  trackOpacity={
                                    (cellRing?.segments ?? 1) > 1 ? 0.45 : 0.16
                                  }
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

          {/* Center Hero Progress Box (counter -/+ pinned at bottom footer) */}
          {targetBased ? (
            <div className="flex items-center justify-center py-2">
              <button
                type="button"
                disabled={isReadOnly}
                onClick={() => {
                  if (!isReadOnly) openInputModal();
                }}
                className={cn(
                  'relative w-40 h-40 rounded-[26px] bg-[var(--bg-surface)] flex flex-col items-center justify-center px-3 text-center',
                  !isReadOnly && 'cursor-pointer active:scale-[0.98] transition-transform',
                )}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-[2px] rounded-[24px] overflow-hidden"
                >
                  <span
                    style={{
                      height: `${progressPercent}%`,
                      transitionDuration: `${heroTransitionMs}ms`,
                      transitionTimingFunction: 'cubic-bezier(0.4, 0, 0.2, 1)',
                    }}
                    className="absolute inset-x-0 bottom-0 bg-[var(--pill-bg)]/[0.06] transition-[height] motion-reduce:transition-none"
                  />
                </span>

                <SegmentedProgressBorder
                  size={160}
                  radius={23}
                  strokeWidth={3.8}
                  segments={heroRingState?.segments ?? 1}
                  layers={heroRingState?.layers ?? []}
                  cycle={heroRingState?.cycle}
                  trackColor="var(--border-strong)"
                  progressColor="var(--text-primary)"
                  trackOpacity={(heroRingState?.segments ?? 1) > 1 ? 0.45 : 0.35}
                  showHeadDot
                  haloColor="var(--bg-surface)"
                  dotContextKey={`${habit.id}:${selectedDateKey}`}
                  transitionDurationMs={heroTransitionMs}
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
                          'relative z-10 font-bold tabular-nums leading-tight flex items-baseline justify-center gap-1 flex-wrap',
                          useHoursFormat ? 'text-lg' : 'text-xl',
                        )}
                      >
                        <span>
                          {useHoursFormat
                            ? formatHoursVerbose(displayVal, lang)
                            : `${displayVal} ${unit}`}
                        </span>
                        {heroRingState?.badgeLabel ? (
                          <span
                            className={cn(
                              'text-xs font-semibold tabular-nums',
                              heroRingState.badgeTone === 'destructive'
                                ? 'text-[var(--destructive)]'
                                : heroRingState.badgeTone === 'warning'
                                  ? 'text-[var(--warning-text)]'
                                  : 'text-[var(--progress-over)]',
                            )}
                          >
                            {heroRingState.badgeLabel}
                          </span>
                        ) : null}
                      </div>
                      <div className="relative z-10 text-xs text-[var(--text-secondary)] mt-1.5 tabular-nums">
                        {goalType === 'negative'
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
                      dotColor="var(--text-primary)"
                      haloColor="var(--bg-surface)"
                      showDot={quitOrbitShowDot}
                      running={quitOrbitRunning}
                      cycleKey={quitOrbitKey}
                      phaseSeconds={quitOrbitPhaseSec}
                    />
                    <div
                      className="relative z-10 flex flex-col items-center tabular-nums"
                      aria-label={quitDetailDisplay.ariaLabel}
                    >
                      <div className="text-base sm:text-[17px] font-bold leading-snug">
                        {quitDetailDisplay.line1}
                      </div>
                      <div
                        aria-hidden={!quitDetailDisplay.line2 ? 'true' : undefined}
                        className="text-sm font-medium text-[var(--text-secondary)] mt-1 leading-snug min-h-[1.375em]"
                      >
                        {quitDetailDisplay.line2 || '\u00A0'}
                      </div>
                    </div>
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
                {!isReadOnly ? (
                  <div className="flex-1 min-w-0 max-w-[176px] flex flex-col gap-2.5 justify-start">
                    <button
                      type="button"
                      onClick={() => openQuitActionModal('reset')}
                      className="h-12 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] active:scale-[0.98] px-3.5 text-[13px] font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      <RotateCw className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} />
                      <span className="truncate">{t('quitResetBtn')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openQuitActionModal(isQuitPaused ? 'resume' : 'pause')}
                      className="h-12 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] active:scale-[0.98] px-3.5 text-[13px] font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      {isQuitPaused ? (
                        <Play className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} />
                      ) : (
                        <Pause className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} />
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
                      <SquarePen className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      <span className="truncate">{t('detailActionNote')}</span>
                    </button>
                  </div>
                ) : null}
              </div>

              {/* Bottom Status Bar ("Kể từ..." / Paused Details / "Đặt lại để bắt đầu theo dõi!") */}
              {quitHasStartedOnSelected && habit.quitStartedAt ? (
                isQuitPaused && habit.quitPausedAt && selectedDateKey >= todayKey ? (
                  <div className="w-full rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] px-4 py-3">
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => {
                          if (!isReadOnly) openQuitEditModal();
                        }}
                        className={cn(
                          'w-full flex items-center justify-between gap-3 text-left group',
                          !isReadOnly && 'cursor-pointer',
                        )}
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
                          <Pause className="w-3 h-3" strokeWidth={1.75} />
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
                          disabled={isReadOnly}
                          onClick={() => {
                            if (!isReadOnly) openQuitActionModal('resume');
                          }}
                          className={cn(
                            'w-full flex items-center justify-between gap-3 text-left group',
                            !isReadOnly && 'cursor-pointer',
                          )}
                        >
                          <span className="text-xs font-medium text-[var(--text-muted)] group-hover:text-[var(--text-secondary)] flex items-center gap-1.5 transition-colors shrink-0">
                            <Play className="w-3 h-3" strokeWidth={1.75} />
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
                    disabled={isReadOnly}
                    onClick={() => {
                      if (!isReadOnly) openQuitEditModal();
                    }}
                    className={cn(
                      'w-full rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] px-4 py-3 text-center transition-colors',
                      !isReadOnly && 'hover:border-[var(--border-strong)] cursor-pointer',
                    )}
                  >
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">
                      {t('quitSinceLabel')}
                    </div>
                    <div className="text-sm font-semibold text-[var(--text-primary)] mt-0.5 tabular-nums">
                      {formatQuitSinceTimestamp(habit.quitStartedAt, lang)}
                    </div>
                  </button>
                )
              ) : !isReadOnly ? (
                <button
                  type="button"
                  onClick={() => openQuitActionModal('reset')}
                  className="w-full rounded-2xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-subtle)] hover:border-[var(--border-strong)] px-4 py-3.5 text-center text-xs font-medium text-[var(--text-secondary)] transition-colors cursor-pointer"
                >
                  {t('quitResetToStartPrompt')}
                </button>
              ) : null}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 py-2">
              <button
                type="button"
                disabled={isReadOnly}
                onClick={() => {
                  if (isReadOnly) return;
                  if (habit.type === 'weight') {
                    onOpenWeightEntry?.(habit, null);
                  } else {
                    onOpenMeasureModal?.(habit, selectedDateKey);
                  }
                }}
                className={cn(
                  'w-44 h-40 rounded-[26px] border-2 border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col items-center justify-center px-4 text-center transition-colors',
                  !isReadOnly && 'hover:border-[var(--border-strong)] cursor-pointer',
                )}
              >
                <div className="text-xl font-bold tabular-nums">
                  {habit.type === 'mood'
                    ? selectedMeasureVal !== undefined
                      ? formatMoodScoreDisplay(selectedMeasureVal, lang)
                      : t('notLogged')
                    : latestWeightOnDay
                      ? `${formatWeightKgValue(latestWeightOnDay.value)} ${habit.unit || 'kg'}`
                      : `— ${habit.unit || 'kg'}`}
                </div>
                {!isReadOnly ? (
                  <div className="text-xs text-[var(--text-muted)] mt-2">{t('detailTapToLog')}</div>
                ) : null}
              </button>
            </div>
          )}

          {/* 4-Button Quick Action Row (# Nhập | Bộ hẹn giờ | >> Bỏ qua | Ghi chú) */}
          {!isReadOnly ? (
            targetBased ? (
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
                  onClick={() => onOpenTimer?.(habit)}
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
            ) : habit.type === 'quit' ? null : habit.type === 'weight' ? (
              <div className="flex justify-center">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => onOpenWeightEntry?.(habit, null)}
                  className="min-h-[44px] h-11 px-5 text-xs sm:text-[13px] font-semibold"
                >
                  <Plus className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
                  <span>{t('weightEntryBtn')}</span>
                </Button>
              </div>
            ) : (
              <div className="flex justify-center">
                <Button variant="secondary" onClick={() => setNoteOpen((v) => !v)}>
                  <SquarePen className="w-4 h-4" strokeWidth={1.75} />
                  {t('detailActionNote')}
                </Button>
              </div>
            )
          ) : null}

          {/* Inline Note Composer */}
          {!isReadOnly && noteOpen ? (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = noteInput.trim();
                if (!trimmed) return;
                onAddNote?.(habit, selectedDateKey, trimmed);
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
                  disabled={isReadOnly}
                  onClick={() => {
                    if (isReadOnly) return;
                    if (habit.type === 'weight' && entry.kind === 'measure') {
                      onOpenWeightEntry?.(habit, entry);
                    } else {
                      openEditEntry(entry);
                    }
                  }}
                  className={cn(
                    'rounded-2xl bg-[var(--bg-surface-2)] lg:bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-3.5 text-center transition-colors',
                    !isReadOnly && 'hover:border-[var(--border-strong)] cursor-pointer',
                  )}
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
                          ? formatMoodScoreDisplay(entry.value, lang)
                          : `${formatWeightKgValue(entry.value)} ${habit.unit || 'kg'}`
                        : entry.kind === 'reset'
                          ? (
                              <span
                                aria-label={t('resetWithDuration', {
                                  duration: formatElapsedAriaLabel(Math.max(0, entry.value) * 1000, lang),
                                })}
                              >
                                {t('resetWithDuration', {
                                  duration: formatElapsedFromSeconds(entry.value),
                                })}
                              </span>
                            )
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
                    {habit.type === 'weight' && entry.kind === 'measure'
                      ? formatWeightRecordDateParts(entry).dateTimeDMY
                      : formatEntryDateTime(entry)}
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

      {/* TAB HISTORY FOR WEIGHT */}
      {activeTab === 'history' && habit.type === 'weight' ? (
        <MeasureHistoryTab
          mode="weight"
          entries={weightMeasureEntries}
          unit={habit.unit || 'kg'}
          isReadOnly={isReadOnly}
          onSelectEntry={(entry) => onOpenWeightEntry?.(habit, entry)}
          onExportCsv={() => onExportWeightCsv?.(habit, weightMeasureEntries)}
          onDeleteAll={() => onDeleteAllWeightEntries?.(habit)}
        />
      ) : null}

      {/* TAB HISTORY FOR MOOD */}
      {activeTab === 'history' && habit.type === 'mood' ? (
        <MeasureHistoryTab
          mode="mood"
          habit={habit}
          entries={moodMeasureEntries}
          isReadOnly={isReadOnly}
          onSelectEntry={(entry) => onOpenMoodEntry?.(habit, entry)}
          onExportCsv={() => onExportMoodCsv?.(habit, moodMeasureEntries)}
          onDeleteAll={() => onDeleteAllMoodEntries?.(habit)}
        />
      ) : null}

      {/* TAB 2: STATS (Thống kê) */}
      {activeTab === 'stats' && habit.type !== 'journal' ? (
        <HabitStatsPanel
          habit={habit}
          entries={entries}
          todayKey={todayKey}
          dayRolloverHour={dayRolloverHour}
          nowMs={nowMs}
          period={statsPeriod}
          anchorKey={statsAnchorKey}
          onPeriodChange={setStatsPeriod}
          onAnchorKeyChange={setStatsAnchorKey}
          onOpenAllStreaks={() => setAllStreaksOpen(true)}
          resetHistory={resetHistory}
          isReadOnly={isReadOnly}
          onDeleteEntry={onDeleteEntry}
        />
      ) : null}

      {/* TAB 3: HISTORY (Lịch sử) */}
      {activeTab === 'history' && habit.type !== 'weight' && habit.type !== 'mood' && habit.type !== 'journal' ? (
        <div className="space-y-3">
          {!isReadOnly ? (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = noteInput.trim();
                if (!trimmed) return;
                onAddNote?.(habit, selectedDateKey, trimmed);
                setNoteInput('');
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

          {habitEntries.length === 0 ? (
            <EmptyState compact description={t('noHistoryYet')} />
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
                            ? formatMoodScoreDisplay(entry.value, lang)
                            : `${entry.value} kg`}
                        </span>
                      ) : entry.kind === 'reset' ? (
                        <span
                          className="tabular-nums"
                          aria-label={t('resetWithDuration', {
                            duration: formatElapsedAriaLabel(Math.max(0, entry.value) * 1000, lang),
                          })}
                        >
                          {t('resetWithDuration', {
                            duration: formatElapsedFromSeconds(entry.value),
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

                  {!isReadOnly ? (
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
                        onClick={() => onDeleteEntry?.(entry.id)}
                        title={t('delete')}
                        aria-label={t('delete')}
                        className="text-[var(--text-muted)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </IconButton>
                    </div>
                  ) : null}
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Modal: >> Bỏ qua mục thói quen (Skip Habit Entry) */}
      <AppSheet
        open={skipModalOpen}
        onClose={() => setSkipModalOpen(false)}
        size="compact"
        title={t('skipModalTitle')}
        subtitle={formatModalDate(selectedDateKey, lang)}
        maxWidthClass="max-w-md"
        dirty={skipNote.trim().length > 0}
        primaryAction={{
          label: t('skipConfirmBtn'),
          onClick: () => {
            onSkipDay?.(habit, selectedDateKey, skipMode, skipNote);
            setSkipModalOpen(false);
          },
        }}
      >
        <div className="space-y-3">
          <div className="space-y-2.5" role="radiogroup">
            <RadioCard
              selected={skipMode === 'fail'}
              onSelect={() => setSkipMode('fail')}
              title={t('skipFailTitle')}
              helpText={t('skipFailDesc')}
            />
            <RadioCard
              selected={skipMode === 'preserve'}
              onSelect={() => setSkipMode('preserve')}
              title={t('skipPreserveTitle')}
              helpText={t('skipPreserveDesc')}
            />
          </div>

          <div className="h-px bg-[var(--border-subtle)]" />

          {/* Attach journal note row */}
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSkipNoteOpen((v) => !v)}
              className="flex-1 min-h-[44px] h-11 text-xs font-medium"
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
      </AppSheet>

      {/* Modal: View All Streaks */}
      <AppSheet
        open={allStreaksOpen}
        onClose={() => setAllStreaksOpen(false)}
        size="compact"
        title={t('statsAllStreaksTitle', { count: streakRuns.length })}
        maxWidthClass="max-w-md"
      >
        {streakRuns.length === 0 ? (
          <EmptyState compact description={t('statsNoStreakYet')} />
        ) : (
          <div className="space-y-2">
            {[...streakRuns].reverse().map((run, idx) => (
              <div
                key={`${run.startKey}-${idx}`}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold tabular-nums flex items-center gap-2">
                    {habit.type === 'quit' ? (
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

      {/* Modal: # Nhập (Set Day Total or Add Amount) */}
      <AppSheet
        open={inputModalOpen}
        onClose={() => setInputModalOpen(false)}
        size="compact"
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
        dirty={inputModalDirty}
        primaryAction={{
          label: t('detailApplyBtn'),
          onClick: submitInputModal,
        }}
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
            submitInputModal();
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
                  inputMode="numeric"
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
                  inputMode="numeric"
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
                inputMode="numeric"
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
              {t('noteLabel')}
            </label>
            <Input
              value={inputNote}
              onChange={(e) => setInputNote(e.target.value)}
              placeholder={t('quickNotePlaceholder')}
            />
          </div>
        </form>
      </AppSheet>

      {/* Modal: Edit / Delete a Single Entry Card */}
      <AppSheet
        open={Boolean(editingEntry)}
        onClose={() => setEditingEntry(null)}
        size="compact"
        title={t('detailEditEntryTitle')}
        subtitle={editingEntry ? formatEntryDateTime(editingEntry) : ''}
        maxWidthClass="max-w-md"
        dirty={editEntryDirty}
        headerActions={
          editingEntry ? (
            <IconButton
              variant="ghost"
              size="sm"
              onClick={() => {
                onDeleteEntry?.(editingEntry.id);
                setEditingEntry(null);
              }}
              title={t('delete')}
              aria-label={t('delete')}
              className="text-[var(--destructive)] hover:bg-[var(--destructive)]/10"
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.75} />
            </IconButton>
          ) : undefined
        }
        primaryAction={
          editingEntry
            ? {
                label: t('save'),
                onClick: submitEditEntry,
              }
            : undefined
        }
      >
        {editingEntry ? (
          <form
            id="edit-entry-form"
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              submitEditEntry();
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
                    inputMode="numeric"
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
                    inputMode="numeric"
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
                  inputMode={habit.type === 'weight' ? 'decimal' : 'numeric'}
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
      </AppSheet>

      {/* Modal: Ghi nhận mới (Quit Reset / Pause / Resume) */}
      {(() => {
        const selectedActionDt = parseDateKey(quitActionDateKey);
        selectedActionDt.setHours(quitActionHour, quitActionMinute, 0, 0);
        const isFutureResumeSelection =
          quitActionMode === 'resume' && selectedActionDt.getTime() > nowMs;
        const showResumeNow =
          quitActionMode === 'resume' && (hasScheduledResume || isFutureResumeSelection);
        const primaryLabel =
          quitActionMode === 'reset'
            ? t('quitResetBtn')
            : quitActionMode === 'pause'
              ? t('quitPauseBtn')
              : isFutureResumeSelection
                ? t('quitScheduleResumeBtn')
                : t('quitResumeBtn');

        return (
          <AppSheet
            open={quitActionModalOpen}
            onClose={() => setQuitActionModalOpen(false)}
            size="compact"
            title={t('quitNewEntryTitle')}
            maxWidthClass="max-w-md"
            dirty={quitActionNote.trim().length > 0}
            primaryAction={{
              label: primaryLabel,
              onClick: submitQuitAction,
            }}
          >
            <div className="space-y-3">
              {quitActionError ? (
                <div className="rounded-2xl border border-[var(--destructive)]/45 bg-[var(--destructive)]/12 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-[var(--destructive)]">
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
                  helpText={t('quitResetStartDesc')}
                />
                <RadioCard
                  selected={quitActionMode === 'pause' || quitActionMode === 'resume'}
                  onSelect={() => {
                    setQuitActionMode(isQuitPaused ? 'resume' : 'pause');
                    setQuitActionError(null);
                  }}
                  title={isQuitPaused ? t('quitResumeTrackingTitle') : t('quitPauseTrackingTitle')}
                  helpText={isQuitPaused ? t('quitResumeTrackingDesc') : t('quitPauseTrackingDesc')}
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
                  className="flex-1 min-h-[44px] h-11 text-xs font-medium"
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

              {showResumeNow ? (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      if (hasScheduledResume) {
                        onCancelScheduledQuitResume?.(habit);
                        setQuitActionModalOpen(false);
                      } else {
                        const nowDt = new Date();
                        setQuitActionDateKey(formatDateKey(nowDt));
                        setQuitActionHour(nowDt.getHours());
                        setQuitActionMinute(nowDt.getMinutes());
                        setQuitActionError(null);
                      }
                    }}
                    className="min-h-[44px] h-11 text-xs font-semibold text-[var(--text-primary)] px-3"
                  >
                    <X className="w-3.5 h-3.5 shrink-0 text-[var(--text-primary)]" strokeWidth={1.75} />
                    <span className="truncate">{t('quitCancelScheduleBtn')}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      onQuitResumeAt?.(habit, new Date().toISOString(), quitActionNote);
                      setQuitActionModalOpen(false);
                    }}
                    className="min-h-[44px] h-11 text-xs font-semibold text-[var(--text-primary)] px-3"
                  >
                    <Play className="w-3.5 h-3.5 shrink-0 text-[var(--text-primary)]" strokeWidth={1.75} />
                    <span className="truncate">{t('quitResumeNowBtn')}</span>
                  </Button>
                </div>
              ) : null}
            </div>
          </AppSheet>
        );
      })()}

      {/* Modal: Sửa ghi nhận (Edit / Delete Quit Start) */}
      <AppSheet
        open={quitEditModalOpen}
        onClose={() => setQuitEditModalOpen(false)}
        size="compact"
        title={t('quitEditEntryTitle')}
        maxWidthClass="max-w-md"
        headerActions={
          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => {
              onDeleteQuitStart?.(habit);
              setQuitEditModalOpen(false);
            }}
            title={t('delete')}
            aria-label={t('delete')}
            className="text-[var(--destructive)] hover:bg-[var(--destructive)]/10"
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.75} />
          </IconButton>
        }
        primaryAction={{
          label: t('save'),
          onClick: submitQuitEdit,
        }}
      >
        <div className="space-y-3">
          {quitEditError ? (
            <div className="rounded-2xl border border-[var(--destructive)]/45 bg-[var(--destructive)]/12 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-[var(--destructive)]">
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
      </AppSheet>

      {/* Modal: Xác nhận xử lý các mục từ bỏ sau ngày bắt đầu mới */}
      <AppSheet
        open={quitStartConflictOpen}
        onClose={() => setQuitStartConflictOpen(false)}
        size="compact"
        title={t('quitEditEntryTitle')}
        maxWidthClass="max-w-md"
        primaryAction={{
          label:
            quitEditAfterPolicy === 'delete'
              ? t('quitDeleteAndSaveBtn')
              : t('quitKeepAndSaveBtn'),
          onClick: () => {
            if (quitEditPendingIso) {
              onUpdateQuitStart?.(habit, quitEditPendingIso, quitEditAfterPolicy);
            }
            setQuitStartConflictOpen(false);
            setQuitEditPendingIso(null);
            setQuitEditConflictEntries([]);
          },
        }}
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
              helpText={t('quitDeleteAfterDesc')}
            />
            <RadioCard
              compact
              selected={quitEditAfterPolicy === 'keep'}
              onSelect={() => setQuitEditAfterPolicy('keep')}
              title={t('quitKeepAfterTitle')}
              helpText={t('quitKeepAfterDesc')}
            />
          </div>
        </div>
      </AppSheet>

      {/* Layer-2 Sub-Sheet: Delete Habit Confirmation */}
      <AppSheet
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        size="compact"
        title={t('detailDeleteHabit')}
        maxWidthClass="max-w-sm"
        primaryAction={
          isReadOnly || !onArchiveHabit
            ? {
                label: t('delete'),
                variant: 'danger',
                onClick: () => {
                  setConfirmDeleteOpen(false);
                  onDeleteHabit(habit);
                  onClose();
                },
              }
            : undefined
        }
        footer={
          !isReadOnly && onArchiveHabit ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  onArchiveHabit(habit);
                  onClose();
                }}
                className="min-h-[44px] h-11 px-4 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] active:scale-[0.98] transition-all cursor-pointer"
              >
                {t('archiveAction')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  onDeleteHabit(habit);
                  onClose();
                }}
                className="min-h-[44px] h-11 px-4 rounded-full border border-[var(--destructive)]/45 bg-[var(--destructive)]/12 text-sm font-semibold text-[var(--destructive)] hover:bg-[var(--destructive)]/18 active:scale-[0.98] transition-all cursor-pointer"
              >
                {t('delete')}
              </button>
            </div>
          ) : undefined
        }
      >
        <div className="space-y-2">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            {t('detailDeleteConfirm', { name: habit.name })}
          </p>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {t('detailDeleteWarning')}
          </p>
        </div>
      </AppSheet>
    </AppSheet>
  );
}
