import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Minus,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { JournalTrackTab } from '@/components/JournalTrackTab';
import { MeasureHistoryTab, MoodTrackTab, WeightTrackTab } from '@/components/measure';
import { HabitStatsPanel } from '@/components/stats';
import {
  AppSheet,
  ChipBadge,
  IconButton,
  SegmentedControl,
} from '@/components/app';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui';
import {
  buildHabitSkipsByDate,
  buildMeasureByDate,
  buildQuitResetDates,
  calculateHabitStreakAsOf,
  formatDateKey,
  formatGoalPillNumber,
  getHabitPeriodTotal,
  getHabitStartDateKey,
  getHabitStepAmount,
  getHabitStreakRuns,
  getLatestMeasureOnOrBefore,
  getQuitDaysOnDate,
  getQuitElapsedMs,
  getQuitNextMilestone,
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
import { displayHabitName, displayHabitUnit, useI18n } from '@/lib/i18n';
import { buildHabitTotalsByDateForHabit, isFreeNoteEntry } from '@/lib/journalNotes';
import {
  getActiveMoodEntries,
  getActiveWeightEntries,
  getLatestWeightEntry,
  sortMeasureEntriesNewestFirst,
} from '@/lib/measureRecords';
import {
  formatElapsedAriaLabel,
  formatElapsedTwoLines,
} from '@/lib/elapsed';
import { getProgressRingState } from '@/lib/progressRing';
import type { StatsPeriod } from '@/lib/stats';
import type { MeasurePeriod } from '@/lib/weightStats';
import type { Habit, HabitEntry } from '@/types/habit';
import { DetailEntrySubSheets } from './habit-detail/DetailEntrySubSheets';
import { DetailHistoryListTab } from './habit-detail/DetailHistoryListTab';
import { DetailMonthCalendarCard } from './habit-detail/DetailMonthCalendarCard';
import { DetailQuitSubSheets } from './habit-detail/DetailQuitSubSheets';
import { DetailTrackRightPanel } from './habit-detail/DetailTrackRightPanel';
import type { DetailTab } from './habit-detail/habitDetailShared';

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const rawSelectedDayEntries = habitEntries.filter((e) => e.dateKey === selectedDateKey);
  const selectedDayEntries =
    habit.type === 'weight'
      ? sortMeasureEntriesNewestFirst(rawSelectedDayEntries)
      : rawSelectedDayEntries;
  const resetHistory = habitEntries.filter((e) => e.kind === 'reset');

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
      title={displayHabitName(habit.name, lang)}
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
          <DetailMonthCalendarCard
            habit={habit}
            initialDateKey={initialDateKey}
            selectedDateKey={selectedDateKey}
            todayKey={todayKey}
            viewYear={viewYear}
            viewMonth0={viewMonth0}
            selectedStreak={selectedStreak}
            isMeasure={isMeasure}
            targetBased={targetBased}
            goalType={goalType}
            goalPeriod={goalPeriod}
            step={step}
            habitStartKey={habitStartKey}
            totalsByDate={totalsByDate}
            skipByDate={skipByDate}
            resetDates={resetDates}
            measureByDate={measureByDate}
            habitEntries={habitEntries}
            onChangeSelectedDateKey={setSelectedDateKey}
            onChangeViewMonth={(nextYear, nextMonth0) => {
              setViewYear(nextYear);
              setViewMonth0(nextMonth0);
            }}
          />

          <DetailTrackRightPanel
            habit={habit}
            selectedDateKey={selectedDateKey}
            todayKey={todayKey}
            isReadOnly={isReadOnly}
            targetBased={targetBased}
            goalType={goalType}
            goalPeriod={goalPeriod}
            unit={unit}
            target={target}
            isHoursHabit={isHoursHabit}
            currentValue={currentValue}
            periodValue={periodValue}
            periodSuffix={periodSuffix}
            progressPercent={progressPercent}
            heroRingState={heroRingState}
            selectedDaySkip={selectedDaySkip}
            selectedMeasureVal={selectedMeasureVal}
            latestWeightOnDay={latestWeightOnDay}
            selectedDayEntries={selectedDayEntries}
            quitDetailDisplay={quitDetailDisplay}
            quitMilestone={quitMilestone}
            quitHasStartedOnSelected={quitHasStartedOnSelected}
            isQuitPaused={isQuitPaused}
            hasScheduledResume={hasScheduledResume}
            quitOrbitShowDot={quitOrbitShowDot}
            quitOrbitRunning={quitOrbitRunning}
            quitOrbitKey={quitOrbitKey}
            noteOpen={noteOpen}
            setNoteOpen={setNoteOpen}
            noteInput={noteInput}
            setNoteInput={setNoteInput}
            onOpenInputModal={openInputModal}
            onOpenSkipModal={openSkipModal}
            onOpenTimer={onOpenTimer}
            onOpenQuitActionModal={openQuitActionModal}
            onOpenQuitEditModal={openQuitEditModal}
            onOpenWeightEntry={onOpenWeightEntry}
            onOpenMeasureModal={onOpenMeasureModal}
            onAddNote={onAddNote}
            onEditEntry={openEditEntry}
          />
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
      {activeTab === 'history' &&
      habit.type !== 'weight' &&
      habit.type !== 'mood' &&
      habit.type !== 'journal' ? (
        <DetailHistoryListTab
          habit={habit}
          habitEntries={habitEntries}
          selectedDateKey={selectedDateKey}
          isReadOnly={isReadOnly}
          isHoursHabit={isHoursHabit}
          unit={unit}
          noteInput={noteInput}
          setNoteInput={setNoteInput}
          onAddNote={onAddNote}
          onEditEntry={openEditEntry}
          onDeleteEntry={onDeleteEntry}
        />
      ) : null}

      <DetailEntrySubSheets
        habit={habit}
        selectedDateKey={selectedDateKey}
        isReadOnly={isReadOnly}
        isHoursHabit={isHoursHabit}
        unit={unit}
        step={step}
        currentValue={currentValue}
        streakRuns={streakRuns}
        onCloseDetail={onClose}
        onArchiveHabit={onArchiveHabit}
        onDeleteHabit={onDeleteHabit}
        onSkipDay={onSkipDay}
        onDeleteEntry={onDeleteEntry}
        skipModalOpen={skipModalOpen}
        setSkipModalOpen={setSkipModalOpen}
        skipMode={skipMode}
        setSkipMode={setSkipMode}
        skipNoteOpen={skipNoteOpen}
        setSkipNoteOpen={setSkipNoteOpen}
        skipNote={skipNote}
        setSkipNote={setSkipNote}
        allStreaksOpen={allStreaksOpen}
        setAllStreaksOpen={setAllStreaksOpen}
        inputModalOpen={inputModalOpen}
        setInputModalOpen={setInputModalOpen}
        inputMode={inputMode}
        setInputMode={setInputMode}
        inputAmount={inputAmount}
        setInputAmount={setInputAmount}
        inputMins={inputMins}
        setInputMins={setInputMins}
        inputNote={inputNote}
        setInputNote={setInputNote}
        inputModalDirty={inputModalDirty}
        onSubmitInputModal={submitInputModal}
        editingEntry={editingEntry}
        setEditingEntry={setEditingEntry}
        editEntryVal={editEntryVal}
        setEditEntryVal={setEditEntryVal}
        editEntryMins={editEntryMins}
        setEditEntryMins={setEditEntryMins}
        editEntryNote={editEntryNote}
        setEditEntryNote={setEditEntryNote}
        editEntryDirty={editEntryDirty}
        onSubmitEditEntry={submitEditEntry}
        confirmDeleteOpen={confirmDeleteOpen}
        setConfirmDeleteOpen={setConfirmDeleteOpen}
      />

      <DetailQuitSubSheets
        habit={habit}
        todayKey={todayKey}
        nowMs={nowMs}
        isQuitPaused={isQuitPaused}
        hasScheduledResume={hasScheduledResume}
        onQuitResumeAt={onQuitResumeAt}
        onCancelScheduledQuitResume={onCancelScheduledQuitResume}
        onUpdateQuitStart={onUpdateQuitStart}
        onDeleteQuitStart={onDeleteQuitStart}
        quitActionModalOpen={quitActionModalOpen}
        setQuitActionModalOpen={setQuitActionModalOpen}
        quitActionMode={quitActionMode}
        setQuitActionMode={setQuitActionMode}
        quitActionDateKey={quitActionDateKey}
        setQuitActionDateKey={setQuitActionDateKey}
        quitActionHour={quitActionHour}
        setQuitActionHour={setQuitActionHour}
        quitActionMinute={quitActionMinute}
        setQuitActionMinute={setQuitActionMinute}
        quitActionNoteOpen={quitActionNoteOpen}
        setQuitActionNoteOpen={setQuitActionNoteOpen}
        quitActionNote={quitActionNote}
        setQuitActionNote={setQuitActionNote}
        quitActionError={quitActionError}
        setQuitActionError={setQuitActionError}
        onSubmitQuitAction={submitQuitAction}
        quitEditModalOpen={quitEditModalOpen}
        setQuitEditModalOpen={setQuitEditModalOpen}
        quitEditDateKey={quitEditDateKey}
        setQuitEditDateKey={setQuitEditDateKey}
        quitEditHour={quitEditHour}
        setQuitEditHour={setQuitEditHour}
        quitEditMinute={quitEditMinute}
        setQuitEditMinute={setQuitEditMinute}
        quitEditError={quitEditError}
        setQuitEditError={setQuitEditError}
        onSubmitQuitEdit={submitQuitEdit}
        quitStartConflictOpen={quitStartConflictOpen}
        setQuitStartConflictOpen={setQuitStartConflictOpen}
        quitEditPendingIso={quitEditPendingIso}
        setQuitEditPendingIso={setQuitEditPendingIso}
        quitEditConflictEntries={quitEditConflictEntries}
        setQuitEditConflictEntries={setQuitEditConflictEntries}
        quitEditAfterPolicy={quitEditAfterPolicy}
        setQuitEditAfterPolicy={setQuitEditAfterPolicy}
      />
    </AppSheet>
  );
}
