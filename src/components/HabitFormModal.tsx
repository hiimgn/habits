import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Ban,
  Bell,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  FolderPlus,
  NotebookPen,
  Plus,
  RefreshCw,
  Save,
  Scale,
  Smile,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import {
  DateTimeWheelPicker,
  NumericUnitEditor,
  WheelColumn,
  type WheelOption,
} from '@/components/DateTimeWheelPicker';
import { TrackingTypePicker } from '@/components/TrackingTypePicker';
import { Button, HelpBubble, Input, ModalSheet, Switch } from '@/components/ui';
import {
  DEFAULT_QUIT_MILESTONE_IDS,
  QUIT_MILESTONES,
  formatDateKey,
  getWeekdayPickerOrder,
  isHoursUnit,
  isMinutesUnit,
  parseDateKey,
  splitHoursAndMinutes,
} from '@/lib/date';
import { displayHabitUnit, displayUnit, useI18n, type Lang } from '@/lib/i18n';
import { cn, createId, findDuplicateHabit } from '@/lib/utils';
import type {
  Habit,
  HabitDayScheduleMode,
  HabitDraft,
  HabitGoalPeriod,
  HabitGoalType,
  HabitList,
  HabitPriority,
  HabitReminder,
  HabitSection,
  HabitType,
} from '@/types/habit';

interface HabitFormModalProps {
  open: boolean;
  editingHabit: Habit | null;
  initialValues?: HabitDraft | null;
  existingHabits?: Habit[];
  customLists: HabitList[];
  onCreateCustomList: (name: string) => Promise<HabitList> | HabitList;
  onClose: () => void;
  onSave: (values: HabitDraft, existingId?: string) => Promise<boolean> | boolean | void;
  onOpenExistingHabit?: (habit: Habit) => void;
  onDelete?: (habit: Habit) => void;
}

const HOUR_OPTIONS: WheelOption<number>[] = Array.from({ length: 24 }, (_, h) => ({
  value: h,
  label: String(h).padStart(2, '0'),
}));

const MINUTE_OPTIONS: WheelOption<number>[] = Array.from({ length: 60 }, (_, m) => ({
  value: m,
  label: String(m).padStart(2, '0'),
}));

const TIMER_HOURS_OPTIONS: WheelOption<number>[] = Array.from({ length: 24 }, (_, h) => ({
  value: h,
  label: String(h),
}));

const TIMER_MINUTES_OPTIONS: WheelOption<number>[] = Array.from({ length: 60 }, (_, m) => ({
  value: m,
  label: String(m),
}));

function HelpLabel({
  label,
  helpText,
  optionalHint,
}: {
  label: string;
  helpText: string;
  optionalHint?: string;
}) {
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <span className="text-[13px] font-medium text-[var(--text-primary)]">{label}</span>
      {optionalHint ? (
        <span className="text-[11px] text-[var(--text-muted)]">{optionalHint}</span>
      ) : null}
      <HelpBubble helpText={helpText} ariaLabel={label} />
    </div>
  );
}

function getTrackingMeta(
  type: HabitType,
  t: (k: Parameters<ReturnType<typeof useI18n>['t']>[0]) => string,
): { label: string; icon: ReactNode } {
  const cls = 'w-4 h-4 shrink-0';
  switch (type) {
    case 'quit':
      return { label: t('typeQuitTitle'), icon: <Ban className={cls} /> };
    case 'mood':
      return { label: t('typeMoodTitle'), icon: <Smile className={cls} /> };
    case 'weight':
      return { label: t('typeWeightTitle'), icon: <Scale className={cls} /> };
    case 'timer':
      return { label: t('typeTimerTitle'), icon: <Timer className={cls} /> };
    case 'journal':
      return { label: t('trackingJournalTitle'), icon: <NotebookPen className={cls} /> };
    default:
      return { label: t('typeCountTitle'), icon: <CircleCheck className={cls} /> };
  }
}

function formatReminderDays(days: number[], lang: Lang): string {
  const order = getWeekdayPickerOrder(lang);
  if (days.length === 7) return lang === 'vi' ? 'Hằng ngày' : 'Daily';
  const sorted = order.filter((o) => days.includes(o.jsDay)).map((o) => o.label);
  return sorted.join(', ');
}

export function HabitFormModal({
  open,
  editingHabit,
  initialValues,
  existingHabits = [],
  customLists,
  onCreateCustomList,
  onClose,
  onSave,
  onOpenExistingHabit,
  onDelete,
}: HabitFormModalProps) {
  const { lang, t } = useI18n();

  // Core state
  const [name, setName] = useState('');
  const [type, setType] = useState<HabitType>('count');
  const [section, setSection] = useState<HabitSection>('daily');
  const [goalType, setGoalType] = useState<HabitGoalType>('positive');
  const [target, setTarget] = useState('1');
  const [targetMinutes, setTargetMinutes] = useState('0');
  const [unit, setUnit] = useState('lần');
  const [unitPlural, setUnitPlural] = useState('');
  const [goalPeriod, setGoalPeriod] = useState<HabitGoalPeriod>('day');
  const [customPeriodDays, setCustomPeriodDays] = useState(2);
  const [dayScheduleMode, setDayScheduleMode] = useState<HabitDayScheduleMode>('everyDay');
  const [daysPerWeek, setDaysPerWeek] = useState(5);
  const [weeklyDays, setWeeklyDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [reminders, setReminders] = useState<HabitReminder[]>([]);
  const [description, setDescription] = useState('');
  const [listId, setListId] = useState('default');
  const [priority, setPriority] = useState<HabitPriority>('none');
  const [stepAmount, setStepAmount] = useState(1);
  const [timerDefaultMode, setTimerDefaultMode] = useState<'stopwatch' | 'countdown'>('stopwatch');
  const [timerDefaultCountdownSeconds, setTimerDefaultCountdownSeconds] = useState(15 * 60);
  const [timerSettingsCustomized, setTimerSettingsCustomized] = useState(false);
  const [quitStartDateKey, setQuitStartDateKey] = useState(() => formatDateKey(new Date()));
  const [quitStartHour, setQuitStartHour] = useState(() => new Date().getHours());
  const [quitStartMinute, setQuitStartMinute] = useState(() => new Date().getMinutes());
  const [quitMilestonesEnabled, setQuitMilestonesEnabled] = useState(true);
  const [quitMilestones, setQuitMilestones] = useState<string[]>(() => DEFAULT_QUIT_MILESTONE_IDS);
  const [nowCheckMs, setNowCheckMs] = useState(() => Date.now());

  // Accordion & Dropdown open states
  const [remindersOpen, setRemindersOpen] = useState(true);
  const [additionalOpen, setAdditionalOpen] = useState(true);
  const [openMenu, setOpenMenu] = useState<
    null | 'goalType' | 'unit' | 'period' | 'list' | 'priority' | 'timerMode'
  >(null);

  // Sub-modals
  const [trackingPickerOpen, setTrackingPickerOpen] = useState(false);
  const [customUnitOpen, setCustomUnitOpen] = useState(false);
  const [customPeriodOpen, setCustomPeriodOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [addReminderOpen, setAddReminderOpen] = useState(false);
  const [createListOpen, setCreateListOpen] = useState(false);
  const [incrementOpen, setIncrementOpen] = useState(false);
  const [timerSettingsOpen, setTimerSettingsOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Sub-modal draft states
  const [draftSingular, setDraftSingular] = useState('');
  const [draftPlural, setDraftPlural] = useState('');
  const [draftPeriodDays, setDraftPeriodDays] = useState('2');
  const [draftRemHour, setDraftRemHour] = useState(8);
  const [draftRemMinute, setDraftRemMinute] = useState(0);
  const [draftRemDays, setDraftRemDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [draftRemLabel, setDraftRemLabel] = useState('');
  const [remEditingCol, setRemEditingCol] = useState<'hour' | 'minute' | null>(null);
  const [draftListName, setDraftListName] = useState('');
  const [draftStep, setDraftStep] = useState('1');
  const [draftTimerMode, setDraftTimerMode] = useState<'stopwatch' | 'countdown'>('stopwatch');
  const [draftCdHour, setDraftCdHour] = useState(0);
  const [draftCdMinute, setDraftCdMinute] = useState(15);
  const [cdEditingCol, setCdEditingCol] = useState<'hour' | 'minute' | null>(null);

  useEffect(() => {
    if (!open) return;
    setOpenMenu(null);
    setTrackingPickerOpen(false);
    setCustomUnitOpen(false);
    setCustomPeriodOpen(false);
    setScheduleOpen(false);
    setAddReminderOpen(false);
    setCreateListOpen(false);
    setIncrementOpen(false);
    setTimerSettingsOpen(false);
    setTimerSettingsCustomized(false);
    setConfirmDeleteOpen(false);

    const applyQuitStart = (iso?: string | null) => {
      const raw = iso ? new Date(iso) : new Date();
      const dt = Number.isFinite(raw.getTime()) ? raw : new Date();
      setQuitStartDateKey(formatDateKey(dt));
      setQuitStartHour(dt.getHours());
      setQuitStartMinute(dt.getMinutes());
    };
    setNowCheckMs(Date.now());

    if (editingHabit) {
      const initDays = editingHabit.weeklyDays?.length
        ? editingHabit.weeklyDays
        : [0, 1, 2, 3, 4, 5, 6];
      const editUnit = displayUnit(editingHabit.unit || 'lần', lang);
      setName(editingHabit.name);
      setType(editingHabit.type);
      setSection(editingHabit.section);
      setGoalType(editingHabit.goalType ?? 'positive');
      if (isHoursUnit(editUnit)) {
        const split = splitHoursAndMinutes(editingHabit.target || 0);
        setTarget(String(split.hours));
        setTargetMinutes(String(split.minutes));
      } else {
        setTarget(String(editingHabit.target || 1));
        setTargetMinutes('0');
      }
      setUnit(editUnit);
      setUnitPlural(editingHabit.unitPlural || '');
      setGoalPeriod(editingHabit.goalPeriod ?? 'day');
      setCustomPeriodDays(Math.max(2, editingHabit.customPeriodDays || 2));
      setWeeklyDays(initDays);
      setDayScheduleMode(
        editingHabit.dayScheduleMode ?? (initDays.length < 7 ? 'specificDays' : 'everyDay'),
      );
      setDaysPerWeek(Math.max(1, Math.min(7, editingHabit.daysPerWeek || 5)));
      setReminders(editingHabit.reminders ?? []);
      setDescription(editingHabit.description ?? '');
      setListId(editingHabit.listId || 'default');
      setPriority(editingHabit.priority ?? 'none');
      setStepAmount(Math.max(1, editingHabit.stepAmount || 1));
      setTimerDefaultMode(editingHabit.timerDefaultMode ?? 'stopwatch');
      setTimerDefaultCountdownSeconds(
        editingHabit.timerDefaultCountdownSeconds ??
          (editingHabit.type === 'timer'
            ? Math.max(
                60,
                Math.round(
                  isHoursUnit(editingHabit.unit)
                    ? Math.max(1 / 60, editingHabit.target || 1) * 3600
                    : Math.max(1, editingHabit.target) * 60,
                ),
              )
            : 15 * 60),
      );
      applyQuitStart(editingHabit.quitStartedAt);
      setQuitMilestonesEnabled(editingHabit.quitMilestonesEnabled ?? true);
      setQuitMilestones(editingHabit.quitMilestones ?? DEFAULT_QUIT_MILESTONE_IDS);
    } else if (initialValues) {
      const initDays = initialValues.weeklyDays?.length
        ? initialValues.weeklyDays
        : [0, 1, 2, 3, 4, 5, 6];
      const initUnit = displayUnit(
        initialValues.unit || (lang === 'vi' ? 'lần' : 'times'),
        lang,
      );
      setName(initialValues.name);
      setType(initialValues.type);
      setSection(initialValues.section);
      setGoalType(initialValues.goalType ?? 'positive');
      if (isHoursUnit(initUnit)) {
        const split = splitHoursAndMinutes(initialValues.target || 0);
        setTarget(String(split.hours));
        setTargetMinutes(String(split.minutes));
      } else {
        setTarget(String(initialValues.target || 1));
        setTargetMinutes('0');
      }
      setUnit(initUnit);
      setUnitPlural(initialValues.unitPlural ?? '');
      setGoalPeriod(initialValues.goalPeriod ?? 'day');
      setCustomPeriodDays(Math.max(2, initialValues.customPeriodDays || 2));
      setWeeklyDays(initDays);
      setDayScheduleMode(
        initialValues.dayScheduleMode ?? (initDays.length < 7 ? 'specificDays' : 'everyDay'),
      );
      setDaysPerWeek(Math.max(1, Math.min(7, initialValues.daysPerWeek || 5)));
      setReminders(initialValues.reminders ?? []);
      setDescription(initialValues.description ?? '');
      setListId(initialValues.listId || 'default');
      setPriority(initialValues.priority ?? 'none');
      setStepAmount(Math.max(1, initialValues.stepAmount || 1));
      setTimerDefaultMode(initialValues.timerDefaultMode ?? 'stopwatch');
      setTimerDefaultCountdownSeconds(
        initialValues.timerDefaultCountdownSeconds ??
          (initialValues.type === 'timer'
            ? Math.max(
                60,
                Math.round(
                  isHoursUnit(initialValues.unit)
                    ? Math.max(1 / 60, initialValues.target || 1) * 3600
                    : Math.max(1, initialValues.target) * 60,
                ),
              )
            : 15 * 60),
      );
      applyQuitStart(initialValues.quitStartedAt);
      setQuitMilestonesEnabled(initialValues.quitMilestonesEnabled ?? true);
      setQuitMilestones(initialValues.quitMilestones ?? DEFAULT_QUIT_MILESTONE_IDS);
    } else {
      setName('');
      setType('count');
      setSection('daily');
      setGoalType('positive');
      setTarget('1');
      setTargetMinutes('0');
      setUnit(lang === 'vi' ? 'lần' : 'times');
      setUnitPlural('');
      setGoalPeriod('day');
      setCustomPeriodDays(2);
      setWeeklyDays([0, 1, 2, 3, 4, 5, 6]);
      setDayScheduleMode('everyDay');
      setDaysPerWeek(5);
      setReminders([]);
      setDescription('');
      setListId('default');
      setPriority('none');
      setStepAmount(1);
      setTimerDefaultMode('stopwatch');
      setTimerDefaultCountdownSeconds(15 * 60);
      applyQuitStart(null);
      setQuitMilestonesEnabled(true);
      setQuitMilestones(DEFAULT_QUIT_MILESTONE_IDS);
    }
  }, [open, editingHabit, initialValues, lang]);

  useEffect(() => {
    if (!open || type !== 'quit') return;
    setNowCheckMs(Date.now());
    const id = window.setInterval(() => setNowCheckMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [open, type]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (openMenu) {
        setOpenMenu(null);
      } else if (
        trackingPickerOpen ||
        customUnitOpen ||
        customPeriodOpen ||
        scheduleOpen ||
        addReminderOpen ||
        createListOpen ||
        incrementOpen ||
        timerSettingsOpen
      ) {
        setTrackingPickerOpen(false);
        setCustomUnitOpen(false);
        setCustomPeriodOpen(false);
        setScheduleOpen(false);
        setAddReminderOpen(false);
        setCreateListOpen(false);
        setIncrementOpen(false);
        setTimerSettingsOpen(false);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    open,
    openMenu,
    trackingPickerOpen,
    customUnitOpen,
    customPeriodOpen,
    scheduleOpen,
    addReminderOpen,
    createListOpen,
    incrementOpen,
    timerSettingsOpen,
    onClose,
  ]);

  const unitPresets = useMemo(() => {
    const base =
      type === 'journal'
        ? [
            t('unitOptionTimes'),
            t('unitOptionWords'),
            t('unitOptionPages'),
            t('unitOptionMinutes'),
          ]
        : type === 'timer'
          ? [t('unitOptionMinutes'), t('unitOptionHours')]
          : [
              t('unitOptionTimes'),
              t('unitOptionMinutes'),
              t('unitOptionHours'),
              t('unitOptionPages'),
              t('unitOptionGlasses'),
              t('unitOptionSteps'),
              t('unitOptionKm'),
            ];
    const clean = unit.trim();
    if (clean && !base.some((u) => u.toLowerCase() === clean.toLowerCase())) {
      return [clean, ...base];
    }
    return base;
  }, [type, unit, t]);

  const duplicateHabit = useMemo(
    () => findDuplicateHabit(existingHabits, name, editingHabit?.id),
    [existingHabits, name, editingHabit?.id],
  );

  const realTodayKey = formatDateKey(new Date(nowCheckMs));

  const quitStartIso = useMemo(() => {
    const parsed = parseDateKey(quitStartDateKey);
    return new Date(
      parsed.getFullYear(),
      parsed.getMonth(),
      parsed.getDate(),
      quitStartHour,
      quitStartMinute,
      0,
      0,
    ).toISOString();
  }, [quitStartDateKey, quitStartHour, quitStartMinute]);

  const isQuitStartFuture = useMemo(() => {
    if (type !== 'quit') return false;
    if (quitStartDateKey > realTodayKey) return true;
    const parsed = parseDateKey(quitStartDateKey);
    const selectedMs = new Date(
      parsed.getFullYear(),
      parsed.getMonth(),
      parsed.getDate(),
      quitStartHour,
      quitStartMinute,
      0,
      0,
    ).getTime();
    return selectedMs > nowCheckMs;
  }, [type, quitStartDateKey, realTodayKey, quitStartHour, quitStartMinute, nowCheckMs]);

  if (!open) return null;

  const isTargetBased = type === 'count' || type === 'timer' || type === 'journal';
  const isHoursSelected = isHoursUnit(unit);
  const parsedMinutes = Math.max(
    0,
    Math.min(59, Math.round(Number(targetMinutes) || 0)),
  );
  const parsedTarget = isHoursSelected
    ? Math.max(0, Math.min(9999, Math.round(Number(target) || 0)))
    : Math.max(goalType === 'negative' ? 0 : 1, Math.min(99999, Math.round(Number(target) || 0)));
  const minMinutesForHours = goalType === 'positive' && parsedTarget === 0 ? 1 : 0;
  const effectiveMinutes = isHoursSelected ? Math.max(minMinutesForHours, parsedMinutes) : 0;
  const unitDisplay = displayHabitUnit(unit, unitPlural, parsedTarget, lang);
  const trackingMeta = getTrackingMeta(type, t);
  const weekdays = getWeekdayPickerOrder(lang);

  const handleSelectUnit = (nextUnit: string, nextPlural = '') => {
    const wasHours = isHoursUnit(unit);
    const wasMinutes = isMinutesUnit(unit);
    const willBeHours = isHoursUnit(nextUnit);
    const willBeMinutes = isMinutesUnit(nextUnit);

    if (!wasHours && willBeHours) {
      if (wasMinutes) {
        const mins = Math.max(goalType === 'negative' ? 0 : 1, Math.round(Number(target) || 0));
        setTarget(String(Math.floor(mins / 60)));
        setTargetMinutes(String(mins % 60));
      } else {
        const val = Math.max(goalType === 'negative' ? 0 : 1, Math.round(Number(target) || 1));
        setTarget(String(val));
        setTargetMinutes('0');
      }
    } else if (wasHours && !willBeHours) {
      const h = Math.max(0, Math.round(Number(target) || 0));
      const m = Math.max(0, Math.min(59, Math.round(Number(targetMinutes) || 0)));
      if (willBeMinutes) {
        const totalMins = Math.max(goalType === 'negative' ? 0 : 1, h * 60 + m);
        setTarget(String(totalMins));
      } else {
        setTarget(String(Math.max(goalType === 'negative' ? 0 : 1, h || 1)));
      }
      setTargetMinutes('0');
    }

    setUnit(nextUnit);
    setUnitPlural(nextPlural);
  };

  const handleTrackingTypeSelect = (nextType: HabitType) => {
    setType(nextType);
    if (!editingHabit) {
      setUnitPlural('');
      setTargetMinutes('0');
      setTimerSettingsCustomized(false);
      if (nextType === 'timer') {
        setTarget('30');
        setUnit(t('unitOptionMinutes'));
        setSection('daily');
        setStepAmount(1);
        setTimerDefaultMode('countdown');
        setTimerDefaultCountdownSeconds(30 * 60);
      } else if (nextType === 'journal') {
        setTarget('1');
        setUnit(t('unitOptionTimes'));
        setSection('daily');
        setStepAmount(1);
      } else if (nextType === 'quit') {
        const now = new Date();
        setNowCheckMs(now.getTime());
        setTarget('0');
        setUnit(t('unitOptionTimes'));
        setSection('other');
        setQuitStartDateKey(formatDateKey(now));
        setQuitStartHour(now.getHours());
        setQuitStartMinute(now.getMinutes());
        setQuitMilestonesEnabled(true);
        setQuitMilestones(DEFAULT_QUIT_MILESTONE_IDS);
      } else if (nextType === 'mood') {
        setTarget('5');
        setUnit('');
        setSection('other');
      } else if (nextType === 'weight') {
        setTarget('0');
        setUnit('kg');
        setSection('other');
      } else {
        setTarget('1');
        setUnit(t('unitOptionTimes'));
        setSection('daily');
        setStepAmount(1);
      }
    }
  };

  const toggleDay = (jsDay: number) => {
    setWeeklyDays((prev) => {
      if (prev.includes(jsDay)) {
        return prev.length > 1 ? prev.filter((d) => d !== jsDay) : prev;
      }
      return [...prev, jsDay];
    });
  };

  const toggleReminderDay = (jsDay: number) => {
    setDraftRemDays((prev) => {
      if (prev.includes(jsDay)) {
        return prev.length > 1 ? prev.filter((d) => d !== jsDay) : prev;
      }
      return [...prev, jsDay];
    });
  };

  const toggleMilestone = (id: string) => {
    setQuitMilestones((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || duplicateHabit || isQuitStartFuture) return;

    let finalUnit =
      unit.trim() || (type === 'timer' ? t('unitOptionMinutes') : t('unitOptionTimes'));
    let finalTarget: number;
    if (goalType === 'none') {
      finalTarget = 1;
    } else if (isHoursUnit(finalUnit)) {
      const h = Math.max(0, Math.min(9999, Math.round(Number(target) || 0)));
      let m = Math.max(0, Math.min(59, Math.round(Number(targetMinutes) || 0)));
      if (goalType === 'positive' && h === 0 && m === 0) m = 1;
      const totalMins = h * 60 + m;
      finalTarget = totalMins % 60 === 0 ? h : totalMins / 60;
    } else {
      finalTarget = Math.max(goalType === 'negative' ? 0 : 1, Math.round(Number(target) || 0));
    }

    if (type === 'quit') {
      finalTarget = 0;
      finalUnit = t('unitOptionTimes');
    } else if (type === 'mood') {
      finalTarget = 5;
      finalUnit = '';
    } else if (type === 'weight') {
      finalTarget = 0;
      finalUnit = 'kg';
    }

    const syncedCountdownSeconds =
      type === 'timer' && !editingHabit && !timerSettingsCustomized
        ? Math.max(
            60,
            Math.round(
              isHoursUnit(finalUnit)
                ? finalTarget * 3600
                : isMinutesUnit(finalUnit)
                  ? finalTarget * 60
                  : timerDefaultCountdownSeconds,
            ),
          )
        : Math.max(60, timerDefaultCountdownSeconds);

    const finalWeeklyDays =
      isTargetBased && goalPeriod === 'day'
        ? dayScheduleMode === 'specificDays'
          ? weeklyDays
          : [0, 1, 2, 3, 4, 5, 6]
        : [0, 1, 2, 3, 4, 5, 6];

    const result = await onSave(
      {
        name: trimmed,
        type,
        section,
        target: finalTarget,
        unit: finalUnit,
        unitPlural: unitPlural.trim() || undefined,
        weeklyDays: finalWeeklyDays,
        dayScheduleMode: isTargetBased && goalPeriod === 'day' ? dayScheduleMode : undefined,
        daysPerWeek:
          isTargetBased && goalPeriod === 'day' && dayScheduleMode === 'daysPerWeek'
            ? daysPerWeek
            : undefined,
        color: null,
        goalType: isTargetBased ? goalType : 'positive',
        goalPeriod: isTargetBased ? goalPeriod : 'day',
        customPeriodDays:
          isTargetBased && goalPeriod === 'custom' ? Math.max(2, customPeriodDays) : undefined,
        description: description.trim() || undefined,
        listId: listId || 'default',
        priority,
        stepAmount: Math.max(1, stepAmount),
        timerDefaultMode,
        timerDefaultCountdownSeconds: syncedCountdownSeconds,
        reminders,
        quitStartedAt: type === 'quit' ? quitStartIso : undefined,
        quitMilestonesEnabled: type === 'quit' ? quitMilestonesEnabled : undefined,
        quitMilestones: type === 'quit' ? quitMilestones : undefined,
      },
      editingHabit?.id,
    );
    if (result === false) return;
    onClose();
  };

  const goalTypeLabel =
    goalType === 'positive'
      ? t('goalPositive')
      : goalType === 'negative'
        ? t('goalNegative')
        : t('goalNone');

  const periodLabel =
    goalPeriod === 'week'
      ? t('goalPeriodWeek')
      : goalPeriod === 'month'
        ? t('goalPeriodMonth')
        : goalPeriod === 'year'
          ? t('goalPeriodYear')
          : goalPeriod === 'custom'
            ? lang === 'vi'
              ? `Mỗi ${customPeriodDays} ngày`
              : `Every ${customPeriodDays}d`
            : t('goalPeriodDay');

  const selectedListLabel =
    listId === 'default'
      ? t('listDefault')
      : customLists.find((l) => l.id === listId)?.name || t('listDefault');

  const priorityLabel =
    priority === 'low'
      ? t('priorityLow')
      : priority === 'medium'
        ? t('priorityMedium')
        : priority === 'high'
          ? t('priorityHigh')
          : t('priorityNone');

  const effectiveCountdownSeconds =
    type === 'timer' && !editingHabit && !timerSettingsCustomized
      ? Math.max(
          60,
          isHoursSelected
            ? parsedTarget * 3600 + effectiveMinutes * 60
            : isMinutesUnit(unit)
              ? Math.max(1, parsedTarget) * 60
              : timerDefaultCountdownSeconds,
        )
      : timerDefaultCountdownSeconds;
  const cdHours = Math.floor(effectiveCountdownSeconds / 3600);
  const cdMinutes = Math.floor((effectiveCountdownSeconds % 3600) / 60);
  const timerSettingsSummary =
    timerDefaultMode === 'countdown'
      ? `${t('timerCountdownTab')} · ${cdHours}h ${String(cdMinutes).padStart(2, '0')}ph`
      : t('timerStopwatchTab');

  const sortedReminders = [...reminders].sort(
    (a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute),
  );

  return (
    <div className="fixed inset-0 z-50 bg-[var(--bg-app)] lg:bg-black/70 lg:backdrop-blur-xs flex items-stretch lg:items-center lg:justify-center lg:p-6">
      <div className="fixed inset-0 hidden lg:block" onClick={onClose} />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full h-full lg:h-auto lg:max-h-[92vh] lg:max-w-2xl lg:rounded-2xl lg:border lg:border-[var(--border-subtle)] bg-[var(--bg-app)] lg:bg-[var(--bg-surface)] lg:shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Header */}
        <header className="flex items-center justify-between gap-3 px-4 py-3 shrink-0 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('back')}
            className="h-10 w-10 rounded-full flex items-center justify-center cursor-pointer transition-colors shrink-0 bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <h2 className="text-[17px] font-semibold tracking-tight truncate">
            {editingHabit ? t('habitEditTitle') : t('habitCreateTitle')}
          </h2>

          {editingHabit && onDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              aria-label={t('detailDeleteHabit')}
              title={t('detailDeleteHabit')}
              className="h-10 w-10 rounded-full flex items-center justify-center cursor-pointer transition-colors shrink-0 bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          ) : (
            <div className="w-10 shrink-0" />
          )}
        </header>

        {/* Scrollable Form Body */}
        <div
          className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5"
          onClick={() => {
            if (openMenu) setOpenMenu(null);
          }}
        >
          {/* 1. Tên ? */}
          <div className="space-y-2">
            <HelpLabel label={t('habitNameLabel')} helpText={t('helpName')} />
            <div className="relative">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('habitNamePlaceholder')}
                required
                autoFocus={!editingHabit}
                className={cn(
                  'h-11 rounded-full pr-10 text-sm',
                  duplicateHabit && 'border-amber-500/70 focus-visible:border-amber-400',
                )}
              />
              {name ? (
                <button
                  type="button"
                  onClick={() => setName('')}
                  aria-label={t('clearSearch')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : null}
            </div>

            {duplicateHabit ? (
              <div className="rounded-full border border-[var(--border-strong)]/60 bg-[var(--bg-surface-2)] pl-3.5 pr-1.5 py-1.5 flex items-center justify-between gap-2.5 text-xs text-[var(--text-secondary)]">
                <span className="truncate">
                  {duplicateHabit.archived
                    ? t('duplicateHabitArchivedWarning', { name: duplicateHabit.name })
                    : t('duplicateHabitWarning', { name: duplicateHabit.name })}
                </span>
                {onOpenExistingHabit ? (
                  <button
                    type="button"
                    onClick={() => onOpenExistingHabit(duplicateHabit)}
                    className="shrink-0 h-7 px-3 rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] text-[11px] font-semibold cursor-pointer hover:opacity-90 transition-opacity"
                  >
                    {t('duplicateHabitOpenExisting')}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* 2. Loại theo dõi ? */}
          <div className="flex items-center justify-between gap-3">
            <HelpLabel label={t('trackingTypeLabel')} helpText={t('helpTrackingType')} />

            {editingHabit ? (
              <HelpBubble
                helpText={t('cannotChangeTrackingType')}
                ariaLabel={t('trackingTypeLabel')}
                renderTrigger={({ ref, onClick, ariaDescribedBy }) => (
                  <button
                    ref={ref}
                    type="button"
                    aria-disabled="true"
                    aria-describedby={ariaDescribedBy}
                    onClick={onClick}
                    className="w-40 h-9 px-3.5 inline-flex items-center justify-between gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs sm:text-[13px] font-medium text-[var(--text-muted)] opacity-70 cursor-not-allowed transition-colors shrink-0"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      {trackingMeta.icon}
                      <span className="truncate">{trackingMeta.label}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  </button>
                )}
              />
            ) : (
              <button
                type="button"
                onClick={() => setTrackingPickerOpen(true)}
                className="w-40 h-9 px-3.5 inline-flex items-center justify-between gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs sm:text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors shrink-0"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  {trackingMeta.icon}
                  <span className="truncate">{trackingMeta.label}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              </button>
            )}
          </div>

          {/* 4. Goal Configuration (for target-based habits: count, timer, journal) */}
          {isTargetBased ? (
            <div className="space-y-4 pt-1 border-t border-[var(--border-subtle)]">
              {/* Loại mục tiêu ? */}
              <div className="flex items-center justify-between gap-3 pt-3 relative">
                <HelpLabel label={t('goalTypeLabel')} helpText={t('helpGoalType')} />

                <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                  <div className="inline-flex items-center w-40 h-9 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenMenu((m) => (m === 'goalType' ? null : 'goalType'))}
                      className="flex-1 min-w-0 h-full px-2.5 text-center truncate text-xs sm:text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]/60 cursor-pointer transition-colors"
                    >
                      {goalTypeLabel}
                    </button>
                    <div className="w-px h-5 bg-[var(--border-subtle)] shrink-0" />
                    <button
                      type="button"
                      onClick={() => setOpenMenu((m) => (m === 'goalType' ? null : 'goalType'))}
                      aria-label={t('goalTypeLabel')}
                      className="h-full w-8 shrink-0 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <ChevronDown
                        className={cn(
                          'w-4 h-4 transition-transform',
                          openMenu === 'goalType' && 'rotate-180',
                        )}
                      />
                    </button>
                  </div>

                  {openMenu === 'goalType' ? (
                    <div className="absolute right-0 top-10 z-30 w-48 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shadow-2xl p-1.5 space-y-0.5">
                      {(
                        [
                          { id: 'positive', label: t('goalPositive') },
                          { id: 'negative', label: t('goalNegative') },
                          { id: 'none', label: t('goalNone') },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setGoalType(opt.id);
                            if (opt.id === 'positive') {
                              if (isHoursSelected && parsedTarget === 0 && parsedMinutes === 0) {
                                setTargetMinutes('1');
                              } else if (!isHoursSelected && (Number(target) || 0) < 1) {
                                setTarget('1');
                              }
                            }
                            setOpenMenu(null);
                          }}
                          className={cn(
                            'w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-[13px] cursor-pointer transition-colors',
                            goalType === opt.id
                              ? 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]/70 hover:text-[var(--text-primary)]',
                          )}
                        >
                          <span>{opt.label}</span>
                          {goalType === opt.id ? <Check className="w-3.5 h-3.5" /> : null}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Target Value + Unit + Period */}
              {goalType !== 'none' ? (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/60 p-3.5 space-y-3">
                  <div className="text-xs font-medium text-[var(--text-secondary)] text-center">
                    {goalType === 'negative' ? t('goalAtMost') : t('goalAtLeast')}
                  </div>

                  <div className="flex items-center justify-center gap-2.5">
                    {/* Value Stepper: [ v | input | ^ ] */}
                    <div
                      className={cn(
                        'inline-flex items-center justify-between rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] h-11 px-1 overflow-hidden',
                        isHoursSelected && 'w-[132px] sm:w-[144px]',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (isHoursSelected) {
                            const nextHours = Math.max(0, parsedTarget - 1);
                            setTarget(String(nextHours));
                            if (
                              nextHours === 0 &&
                              parsedMinutes === 0 &&
                              goalType === 'positive'
                            ) {
                              setTargetMinutes('1');
                            }
                          } else {
                            const minVal = goalType === 'negative' ? 0 : 1;
                            setTarget(String(Math.max(minVal, parsedTarget - 1)));
                          }
                        }}
                        aria-label="-1"
                        className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors shrink-0"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={isHoursSelected || goalType === 'negative' ? 0 : 1}
                        max={99999}
                        value={target}
                        onChange={(e) => setTarget(e.target.value)}
                        onBlur={() => {
                          if (isHoursSelected) {
                            const clean = Math.max(
                              0,
                              Math.min(9999, Math.round(Number(target) || 0)),
                            );
                            setTarget(String(clean));
                            if (clean === 0 && parsedMinutes === 0 && goalType === 'positive') {
                              setTargetMinutes('1');
                            }
                          } else {
                            const minVal = goalType === 'negative' ? 0 : 1;
                            const clean = Math.max(
                              minVal,
                              Math.min(99999, Math.round(Number(target) || 0)),
                            );
                            setTarget(String(clean));
                          }
                        }}
                        className={cn(
                          'no-spinner h-full bg-transparent text-center text-base font-bold tabular-nums text-[var(--text-primary)] focus:outline-none',
                          isHoursSelected ? 'flex-1 min-w-0' : 'w-14',
                        )}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setTarget(
                            String(Math.min(isHoursSelected ? 9999 : 99999, parsedTarget + 1)),
                          )
                        }
                        aria-label="+1"
                        className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors shrink-0"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Unit Dropdown */}
                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                      <div
                        className={cn(
                          'inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] h-11 overflow-hidden',
                          isHoursSelected && 'w-[132px] sm:w-[144px]',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => setOpenMenu((m) => (m === 'unit' ? null : 'unit'))}
                          className={cn(
                            'h-full pl-4 pr-3 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors truncate',
                            isHoursSelected ? 'flex-1 min-w-0 text-center' : 'max-w-[140px]',
                          )}
                        >
                          {unitDisplay}
                        </button>
                        <div className="w-px h-5 bg-[var(--border-subtle)] shrink-0" />
                        <button
                          type="button"
                          onClick={() => setOpenMenu((m) => (m === 'unit' ? null : 'unit'))}
                          aria-label={t('unitLabel')}
                          className="h-full w-9 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                        >
                          <ChevronDown
                            className={cn(
                              'w-4 h-4 transition-transform',
                              openMenu === 'unit' && 'rotate-180',
                            )}
                          />
                        </button>
                      </div>

                      {openMenu === 'unit' ? (
                        <div className="absolute right-0 top-12 z-30 w-52 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shadow-2xl py-1.5 overflow-hidden">
                          <div className="max-h-52 overflow-y-auto px-1.5 space-y-0.5">
                            {unitPresets.map((u) => {
                              const active = unit.trim().toLowerCase() === u.toLowerCase();
                              return (
                                <button
                                  key={u}
                                  type="button"
                                  onClick={() => {
                                    handleSelectUnit(u, '');
                                    setOpenMenu(null);
                                  }}
                                  className={cn(
                                    'w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-[13px] cursor-pointer transition-colors',
                                    active
                                      ? 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold'
                                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]/70 hover:text-[var(--text-primary)]',
                                  )}
                                >
                                  <span className="truncate">{u}</span>
                                  {active ? <Check className="w-3.5 h-3.5 shrink-0" /> : null}
                                </button>
                              );
                            })}
                          </div>
                          <div className="my-1 border-t border-[var(--border-subtle)]" />
                          <div className="px-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenu(null);
                                setDraftSingular(unit);
                                setDraftPlural(unitPlural || unit);
                                setCustomUnitOpen(true);
                              }}
                              className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
                            >
                              <span>{t('unitOptionCustom')}</span>
                              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* Additional Minutes row when unit is hours */}
                  {isHoursSelected ? (
                    <>
                      <div className="text-xs font-medium text-[var(--text-muted)] text-center">
                        {t('goalAndConnector')}
                      </div>

                      <div className="flex items-center justify-center gap-2.5">
                        {/* Minutes Stepper: [ v | input | ^ ] */}
                        <div className="w-[132px] sm:w-[144px] inline-flex items-center justify-between rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] h-11 px-1 overflow-hidden">
                          <button
                            type="button"
                            onClick={() =>
                              setTargetMinutes(
                                String(Math.max(minMinutesForHours, parsedMinutes - 1)),
                              )
                            }
                            aria-label="-1m"
                            className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors shrink-0"
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={minMinutesForHours}
                            max={59}
                            value={targetMinutes}
                            onChange={(e) => setTargetMinutes(e.target.value)}
                            onBlur={() => {
                              const clean = Math.max(
                                minMinutesForHours,
                                Math.min(59, Math.round(Number(targetMinutes) || 0)),
                              );
                              setTargetMinutes(String(clean));
                            }}
                            className="no-spinner flex-1 min-w-0 h-full bg-transparent text-center text-base font-bold tabular-nums text-[var(--text-primary)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setTargetMinutes(String(Math.min(59, parsedMinutes + 1)))
                            }
                            aria-label="+1m"
                            className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors shrink-0"
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Static minutes pill matching unit dropdown width */}
                        <div className="w-[132px] sm:w-[144px] h-11 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 flex items-center justify-center text-sm font-medium text-[var(--text-primary)]">
                          {t('unitOptionMinutes')}
                        </div>
                      </div>
                    </>
                  ) : null}

                  {/* mỗi + Period selector */}
                  <div className="text-xs font-medium text-[var(--text-muted)] text-center">
                    {t('goalPerConnector')}
                  </div>

                  <div className="flex flex-col items-center gap-2">
                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] h-10 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setOpenMenu((m) => (m === 'period' ? null : 'period'))}
                          className="h-full pl-4 pr-3 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors"
                        >
                          {periodLabel}
                        </button>
                        <div className="w-px h-5 bg-[var(--border-subtle)]" />
                        <button
                          type="button"
                          onClick={() => setOpenMenu((m) => (m === 'period' ? null : 'period'))}
                          aria-label={t('goalPerConnector')}
                          className="h-full w-9 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <ChevronDown
                            className={cn(
                              'w-4 h-4 transition-transform',
                              openMenu === 'period' && 'rotate-180',
                            )}
                          />
                        </button>
                      </div>

                      {openMenu === 'period' ? (
                        <div className="absolute left-1/2 -translate-x-1/2 top-11 z-30 w-48 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shadow-2xl py-1.5">
                          <div className="px-1.5 space-y-0.5">
                            {(
                              [
                                { id: 'day', label: t('goalPeriodDay') },
                                { id: 'week', label: t('goalPeriodWeek') },
                                { id: 'month', label: t('goalPeriodMonth') },
                                { id: 'year', label: t('goalPeriodYear') },
                              ] as const
                            ).map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  setGoalPeriod(p.id);
                                  setOpenMenu(null);
                                }}
                                className={cn(
                                  'w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-[13px] cursor-pointer transition-colors',
                                  goalPeriod === p.id
                                    ? 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold'
                                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]/70 hover:text-[var(--text-primary)]',
                                )}
                              >
                                <span>{p.label}</span>
                                {goalPeriod === p.id ? <Check className="w-3.5 h-3.5" /> : null}
                              </button>
                            ))}
                          </div>
                          <div className="my-1 border-t border-[var(--border-subtle)]" />
                          <div className="px-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenu(null);
                                setDraftPeriodDays(String(Math.max(2, customPeriodDays)));
                                setCustomPeriodOpen(true);
                              }}
                              className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
                            >
                              <span>{t('goalPeriodCustom')}</span>
                              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>

                    {goalPeriod === 'day' ? (
                      <div className="w-full pt-3 mt-1 border-t border-[var(--border-subtle)]/80 space-y-2.5">
                        {/* Option 1: Mọi ngày trong tuần */}
                        <button
                          type="button"
                          onClick={() => {
                            setDayScheduleMode('everyDay');
                            setWeeklyDays([0, 1, 2, 3, 4, 5, 6]);
                          }}
                          className="w-full flex items-center gap-2.5 py-1 text-left cursor-pointer group"
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              'w-4 h-4 rounded-full shrink-0 transition-all',
                              dayScheduleMode === 'everyDay'
                                ? 'border-[4px] border-[var(--pill-bg)] bg-[var(--bg-app)]'
                                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/70 group-hover:border-[var(--border-strong)]',
                            )}
                          />
                          <span
                            className={cn(
                              'text-[13px]',
                              dayScheduleMode === 'everyDay'
                                ? 'font-semibold text-[var(--text-primary)]'
                                : 'font-medium text-[var(--text-secondary)]',
                            )}
                          >
                            {t('dayScheduleEveryDay')}
                          </span>
                        </button>

                        {/* Option 2: Các ngày cụ thể trong tuần */}
                        <div className="space-y-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDayScheduleMode('specificDays');
                              if (weeklyDays.length === 7) {
                                setWeeklyDays([1, 2, 3, 4, 5]);
                              }
                            }}
                            className="w-full flex items-center gap-2.5 py-1 text-left cursor-pointer group"
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                'w-4 h-4 rounded-full shrink-0 transition-all',
                                dayScheduleMode === 'specificDays'
                                  ? 'border-[4px] border-[var(--pill-bg)] bg-[var(--bg-app)]'
                                  : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/70 group-hover:border-[var(--border-strong)]',
                              )}
                            />
                            <span
                              className={cn(
                                'text-[13px]',
                                dayScheduleMode === 'specificDays'
                                  ? 'font-semibold text-[var(--text-primary)]'
                                  : 'font-medium text-[var(--text-secondary)]',
                              )}
                            >
                              {t('dayScheduleSpecificDays')}
                            </span>
                          </button>

                          {dayScheduleMode === 'specificDays' ? (
                            <div className="flex items-center justify-center gap-1.5 flex-wrap pt-0.5">
                              {weekdays.map((d) => {
                                const active = weeklyDays.includes(d.jsDay);
                                return (
                                  <button
                                    key={d.jsDay}
                                    type="button"
                                    onClick={() => toggleDay(d.jsDay)}
                                    className={cn(
                                      'w-9 h-9 rounded-full border text-xs font-semibold cursor-pointer transition-colors',
                                      active
                                        ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                                        : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]',
                                    )}
                                  >
                                    {d.label}
                                  </button>
                                );
                              })}
                            </div>
                          ) : null}
                        </div>

                        {/* Option 3: Số ngày mỗi tuần */}
                        <div className="space-y-2.5">
                          <button
                            type="button"
                            onClick={() => setDayScheduleMode('daysPerWeek')}
                            className="w-full flex items-center gap-2.5 py-1 text-left cursor-pointer group"
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                'w-4 h-4 rounded-full shrink-0 transition-all',
                                dayScheduleMode === 'daysPerWeek'
                                  ? 'border-[4px] border-[var(--pill-bg)] bg-[var(--bg-app)]'
                                  : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/70 group-hover:border-[var(--border-strong)]',
                              )}
                            />
                            <span
                              className={cn(
                                'text-[13px]',
                                dayScheduleMode === 'daysPerWeek'
                                  ? 'font-semibold text-[var(--text-primary)]'
                                  : 'font-medium text-[var(--text-secondary)]',
                              )}
                            >
                              {t('dayScheduleDaysPerWeek')}
                            </span>
                          </button>

                          {dayScheduleMode === 'daysPerWeek' ? (
                            <div className="flex items-center justify-center gap-3 pt-0.5">
                              <div className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] h-11 px-1 overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => setDaysPerWeek((d) => Math.max(1, d - 1))}
                                  aria-label="-1"
                                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors"
                                >
                                  <ChevronDown className="w-4 h-4" />
                                </button>
                                <span className="w-10 text-center text-base font-bold tabular-nums text-[var(--text-primary)]">
                                  {daysPerWeek}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setDaysPerWeek((d) => Math.min(7, d + 1))}
                                  aria-label="+1"
                                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors"
                                >
                                  <ChevronUp className="w-4 h-4" />
                                </button>
                              </div>
                              <span className="text-xs sm:text-[13px] font-medium text-[var(--text-secondary)]">
                                {t('daysPerWeekUnit')}
                              </span>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* 4b. Quit Configuration (for quit habits: start date/time & milestone notifications) */}
          {type === 'quit' ? (
            <div className="space-y-4 pt-3 border-t border-[var(--border-subtle)]">
              {/* Ngày bắt đầu từ bỏ ? */}
              <div className="space-y-2.5">
                <HelpLabel label={t('quitStartDateLabel')} helpText={t('helpQuitStartDate')} />

                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/60 p-3 space-y-2.5">
                  <DateTimeWheelPicker
                    dateKey={quitStartDateKey}
                    todayKey={realTodayKey}
                    includeTime
                    hour={quitStartHour}
                    minute={quitStartMinute}
                    visibleRows={5}
                    showWeekday
                    onChangeDateKey={(nextKey) => {
                      setNowCheckMs(Date.now());
                      setQuitStartDateKey(nextKey);
                    }}
                    onChangeHour={(nextH) => {
                      setNowCheckMs(Date.now());
                      setQuitStartHour(nextH);
                    }}
                    onChangeMinute={(nextM) => {
                      setNowCheckMs(Date.now());
                      setQuitStartMinute(nextM);
                    }}
                  />

                  {isQuitStartFuture ? (
                    <div className="rounded-full border border-red-500/45 bg-red-500/12 px-3.5 py-2 flex items-center justify-center gap-2 text-xs font-medium text-red-300">
                      <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                      <span>{t('quitStartFutureError')}</span>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Thông báo cột mốc */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/60 p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Award className="w-4 h-4 text-[var(--text-secondary)] shrink-0 mt-0.5" />
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[13px] font-semibold text-[var(--text-primary)] leading-snug">
                        {t('quitMilestoneTitle')}
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {t('quitMilestoneSubtitle')}
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={quitMilestonesEnabled}
                    onCheckedChange={setQuitMilestonesEnabled}
                    label={t('quitMilestoneTitle')}
                  />
                </div>

                {quitMilestonesEnabled ? (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                    {QUIT_MILESTONES.map((ms, idx) => {
                      const active = quitMilestones.includes(ms.id);
                      return (
                        <div key={ms.id} className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleMilestone(ms.id)}
                            aria-pressed={active}
                            className={cn(
                              'h-8 px-3 rounded-full border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap',
                              active
                                ? 'bg-[var(--bg-surface)] border-[var(--border-strong)]/80 text-[var(--text-primary)]'
                                : 'bg-transparent border-[var(--border-subtle)] text-[var(--text-muted)] opacity-45 hover:opacity-75',
                            )}
                          >
                            {lang === 'vi' ? ms.vi : ms.en}
                          </button>
                          {idx < QUIT_MILESTONES.length - 1 ? (
                            <ArrowRight
                              aria-hidden="true"
                              className="w-3 h-3 text-[var(--text-muted)] shrink-0"
                            />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* 5. Lời nhắc (Reminders) Collapsible Accordion */}
          <section className="pt-2 border-t border-[var(--border-subtle)] space-y-3">
            <button
              type="button"
              onClick={() => setRemindersOpen((v) => !v)}
              className="w-full flex items-center justify-between py-1 cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[var(--text-secondary)]" />
                <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                  {t('remindersSectionTitle')}
                </span>
              </div>
              <ChevronDown
                className={cn(
                  'w-4 h-4 text-[var(--text-secondary)] transition-transform',
                  !remindersOpen && '-rotate-90',
                )}
              />
            </button>

            {remindersOpen ? (
              <div className="space-y-3">
                <p className="text-xs text-[var(--text-secondary)] text-center">
                  {t('remindersCountSummary', { count: reminders.length })}
                </p>

                {reminders.length > 0 ? (
                  <div className="space-y-2">
                    {sortedReminders.map((rem) => (
                      <div
                        key={rem.id}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
                            {String(rem.hour).padStart(2, '0')}:{String(rem.minute).padStart(2, '0')}
                            {rem.label ? (
                              <span className="ml-2 text-xs font-medium text-[var(--text-secondary)]">
                                · {rem.label}
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {formatReminderDays(rem.days, lang)}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <Switch
                            checked={rem.enabled}
                            onCheckedChange={(checked) =>
                              setReminders((prev) =>
                                prev.map((r) => (r.id === rem.id ? { ...r, enabled: checked } : r)),
                              )
                            }
                            label={t('remindersSectionTitle')}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setReminders((prev) => prev.filter((r) => r.id !== rem.id))
                            }
                            aria-label={t('delete')}
                            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setScheduleOpen(true)}
                    className="h-10 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)] px-3 text-xs sm:text-[13px] font-medium text-[var(--text-primary)] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <CalendarClock className="w-4 h-4 text-[var(--text-secondary)]" />
                    <span>{t('viewScheduleBtn')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDraftRemHour(8);
                      setDraftRemMinute(0);
                      setDraftRemDays([0, 1, 2, 3, 4, 5, 6]);
                      setDraftRemLabel('');
                      setRemEditingCol(null);
                      setAddReminderOpen(true);
                    }}
                    className="h-10 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)] px-3 text-xs sm:text-[13px] font-medium text-[var(--text-primary)] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Plus className="w-4 h-4 text-[var(--text-secondary)]" />
                    <span>{t('addReminderBtn')}</span>
                  </button>
                </div>
              </div>
            ) : null}
          </section>

          {/* 6. Cài đặt bổ sung (Additional Settings) Collapsible Accordion */}
          <section className="pt-2 border-t border-[var(--border-subtle)] space-y-3.5">
            <button
              type="button"
              onClick={() => setAdditionalOpen((v) => !v)}
              className="w-full flex items-center justify-between py-1 cursor-pointer"
            >
              <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                {t('additionalSettingsTitle')}
              </span>
              <ChevronDown
                className={cn(
                  'w-4 h-4 text-[var(--text-secondary)] transition-transform',
                  !additionalOpen && '-rotate-90',
                )}
              />
            </button>

            {additionalOpen ? (
              <div className="space-y-4">
                {/* Mô tả ? */}
                <div className="space-y-2">
                  <HelpLabel label={t('descriptionLabel')} helpText={t('helpDescription')} />
                  <Input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t('optionalPlain')}
                    className="h-10 rounded-full"
                  />
                </div>

                {/* Danh sách ? */}
                <div className="flex items-center justify-between gap-3">
                  <HelpLabel label={t('listLabel')} helpText={t('helpList')} />

                  <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center w-40 h-9 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setOpenMenu((m) => (m === 'list' ? null : 'list'))}
                        className="flex-1 min-w-0 h-full px-2.5 text-center truncate text-xs sm:text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]/60 cursor-pointer transition-colors"
                      >
                        {selectedListLabel}
                      </button>
                      <div className="w-px h-5 bg-[var(--border-subtle)] shrink-0" />
                      <button
                        type="button"
                        onClick={() => setOpenMenu((m) => (m === 'list' ? null : 'list'))}
                        aria-label={t('listLabel')}
                        className="h-full w-8 shrink-0 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <ChevronDown
                          className={cn(
                            'w-4 h-4 transition-transform',
                            openMenu === 'list' && 'rotate-180',
                          )}
                        />
                      </button>
                    </div>

                    {openMenu === 'list' ? (
                      <div className="absolute right-0 bottom-11 z-30 w-52 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shadow-2xl py-1.5">
                        <div className="max-h-48 overflow-y-auto px-1.5 space-y-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setListId('default');
                              setOpenMenu(null);
                            }}
                            className={cn(
                              'w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-[13px] cursor-pointer',
                              listId === 'default'
                                ? 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]/70',
                            )}
                          >
                            <span>{t('listDefault')}</span>
                            {listId === 'default' ? <Check className="w-3.5 h-3.5" /> : null}
                          </button>

                          {customLists.map((lst) => (
                            <button
                              key={lst.id}
                              type="button"
                              onClick={() => {
                                setListId(lst.id);
                                setOpenMenu(null);
                              }}
                              className={cn(
                                'w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-[13px] cursor-pointer',
                                listId === lst.id
                                  ? 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold'
                                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]/70',
                              )}
                            >
                              <span className="truncate">{lst.name}</span>
                              {listId === lst.id ? <Check className="w-3.5 h-3.5 shrink-0" /> : null}
                            </button>
                          ))}
                        </div>

                        <div className="my-1 border-t border-[var(--border-subtle)]" />
                        <div className="px-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenu(null);
                              setDraftListName('');
                              setCreateListOpen(true);
                            }}
                            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <FolderPlus className="w-3.5 h-3.5" />
                              <span>{t('createListOption')}</span>
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Ưu tiên ? */}
                <div className="flex items-center justify-between gap-3">
                  <HelpLabel label={t('priorityLabel')} helpText={t('helpPriority')} />

                  <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center w-40 h-9 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setOpenMenu((m) => (m === 'priority' ? null : 'priority'))}
                        className="flex-1 min-w-0 h-full px-2.5 text-center truncate text-xs sm:text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]/60 cursor-pointer transition-colors"
                      >
                        {priorityLabel}
                      </button>
                      <div className="w-px h-5 bg-[var(--border-subtle)] shrink-0" />
                      <button
                        type="button"
                        onClick={() => setOpenMenu((m) => (m === 'priority' ? null : 'priority'))}
                        aria-label={t('priorityLabel')}
                        className="h-full w-8 shrink-0 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <ChevronDown
                          className={cn(
                            'w-4 h-4 transition-transform',
                            openMenu === 'priority' && 'rotate-180',
                          )}
                        />
                      </button>
                    </div>

                    {openMenu === 'priority' ? (
                      <div className="absolute right-0 bottom-11 z-30 w-48 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shadow-2xl p-1.5 space-y-0.5">
                        {(
                          [
                            { id: 'none', label: t('priorityNone') },
                            { id: 'low', label: t('priorityLow') },
                            { id: 'medium', label: t('priorityMedium') },
                            { id: 'high', label: t('priorityHigh') },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setPriority(opt.id);
                              setOpenMenu(null);
                            }}
                            className={cn(
                              'w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-[13px] cursor-pointer transition-colors',
                              priority === opt.id
                                ? 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]/70',
                            )}
                          >
                            <span>{opt.label}</span>
                            {priority === opt.id ? <Check className="w-3.5 h-3.5" /> : null}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Lượng tăng ? */}
                {isTargetBased ? (
                  <div
                    onClick={() => {
                      setDraftStep(String(stepAmount));
                      setIncrementOpen(true);
                    }}
                    className="w-full flex items-center justify-between gap-3 py-1 cursor-pointer group"
                  >
                    <div className="text-left">
                      <HelpLabel label={t('incrementLabel')} helpText={t('helpIncrement')} />
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDraftStep(String(stepAmount));
                        setIncrementOpen(true);
                      }}
                      className="w-40 h-9 px-3.5 shrink-0 inline-flex items-center justify-between gap-2 text-xs sm:text-[13px] font-medium text-[var(--text-primary)] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
                    >
                      <span className="tabular-nums truncate">
                        {stepAmount} {displayHabitUnit(unit, unitPlural, stepAmount, lang)}
                      </span>
                      <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0 group-hover:text-[var(--text-primary)] transition-colors" />
                    </button>
                  </div>
                ) : null}

                {/* Cài đặt bộ hẹn giờ ? */}
                {isTargetBased ? (
                  <div
                    onClick={() => {
                      setDraftTimerMode(timerDefaultMode);
                      setDraftCdHour(Math.floor(effectiveCountdownSeconds / 3600));
                      setDraftCdMinute(Math.floor((effectiveCountdownSeconds % 3600) / 60));
                      setCdEditingCol(null);
                      setTimerSettingsOpen(true);
                    }}
                    className="w-full flex items-center justify-between gap-3 py-1 cursor-pointer group"
                  >
                    <div className="text-left min-w-0">
                      <HelpLabel
                        label={t('timerSettingsLabel')}
                        helpText={t('helpTimerSettings')}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDraftTimerMode(timerDefaultMode);
                        setDraftCdHour(Math.floor(effectiveCountdownSeconds / 3600));
                        setDraftCdMinute(Math.floor((effectiveCountdownSeconds % 3600) / 60));
                        setCdEditingCol(null);
                        setTimerSettingsOpen(true);
                      }}
                      className="w-40 h-9 px-3.5 shrink-0 inline-flex items-center justify-between gap-2 text-xs sm:text-[13px] font-medium text-[var(--text-primary)] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
                    >
                      <span className="truncate">{timerSettingsSummary}</span>
                      <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0 group-hover:text-[var(--text-primary)] transition-colors" />
                    </button>
                  </div>
                ) : null}

                {/* Nhóm hiển thị (Thói quen hằng ngày / Thói quen khác) */}
                <div className="space-y-2 pt-1">
                  <div className="text-xs font-medium text-[var(--text-secondary)]">
                    {t('groupLabel')}
                  </div>
                  <div className="grid grid-cols-2 gap-0.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] p-[3px]">
                    {(
                      [
                        { id: 'daily', label: t('dailySection') },
                        { id: 'other', label: t('otherSection') },
                      ] as const
                    ).map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => setSection(sec.id)}
                        className={cn(
                          'h-[30px] px-2 rounded-full text-[13px] cursor-pointer transition-colors truncate',
                          section === sec.id
                            ? 'bg-[var(--seg-active-bg)] text-[var(--text-primary)] font-semibold shadow-2xs'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)] font-medium',
                        )}
                      >
                        {sec.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </section>
        </div>

        {/* Sticky Bottom Action Bar: [ X Hủy ] | [ 💾 Tạo thói quen ] */}
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 grid grid-cols-2 gap-3 shrink-0">
          <Button type="button" variant="secondary" size="lg" className="h-11" onClick={onClose}>
            <X className="w-4 h-4" />
            <span>{t('cancel')}</span>
          </Button>

          <button
            type="submit"
            disabled={!name.trim() || Boolean(duplicateHabit) || isQuitStartFuture}
            className="h-11 rounded-full text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99] disabled:opacity-45 disabled:pointer-events-none hover:opacity-90 bg-[var(--pill-bg)] text-[var(--pill-fg)]"
          >
            <Save className="w-4 h-4" />
            <span>{editingHabit ? t('saveHabitBtn') : t('createHabitBtn')}</span>
          </button>
        </div>
      </form>

      {/* Sub-view: Tracking Type Picker (when creating) */}
      <TrackingTypePicker
        open={trackingPickerOpen}
        habitName={name}
        selectedType={type}
        onSelectType={handleTrackingTypeSelect}
        onBack={() => setTrackingPickerOpen(false)}
        onNext={() => setTrackingPickerOpen(false)}
      />

      {/* Sub-Modal: Đơn vị tùy chỉnh */}
      <ModalSheet
        open={customUnitOpen}
        onClose={() => setCustomUnitOpen(false)}
        title={t('customUnitTitle')}
        maxWidthClass="max-w-sm"
        hideCloseButton
      >
        <div className="space-y-4">
          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t('customUnitSingular')}
              </label>
              <Input
                value={draftSingular}
                onChange={(e) => setDraftSingular(e.target.value)}
                placeholder="ounce"
                autoFocus
                className="rounded-full"
              />
            </div>

            <button
              type="button"
              onClick={() => setDraftPlural(draftSingular)}
              title={t('customUnitPlural')}
              className="h-9 w-9 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>

            <div className="flex-1 space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t('customUnitPlural')}
              </label>
              <Input
                value={draftPlural}
                onChange={(e) => setDraftPlural(e.target.value)}
                placeholder="ounces"
                className="rounded-full"
              />
            </div>
          </div>

          <p className="text-xs text-[var(--text-muted)] text-center">
            {t('customUnitExample', {
              singular: draftSingular.trim() || 'ounce',
              plural: draftPlural.trim() || draftSingular.trim() || 'ounces',
            })}
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" onClick={() => setCustomUnitOpen(false)}>
              {t('cancel')}
            </Button>
            <Button
              variant="primary"
              disabled={!draftSingular.trim()}
              onClick={() => {
                const s = draftSingular.trim();
                const p = draftPlural.trim();
                if (!s) return;
                handleSelectUnit(s, p && p !== s ? p : '');
                setCustomUnitOpen(false);
              }}
            >
              {t('save')}
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Sub-Modal: Chu kỳ tùy chỉnh & Các ngày trong tuần */}
      <ModalSheet
        open={customPeriodOpen}
        onClose={() => setCustomPeriodOpen(false)}
        title={t('customPeriodTitle')}
        maxWidthClass="max-w-sm"
        hideCloseButton
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              {t('customPeriodInterval')}
            </label>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setDraftPeriodDays(String(Math.max(2, (Number(draftPeriodDays) || 2) - 1)))
                }
                className="w-10 h-10 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] flex items-center justify-center cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <input
                type="number"
                inputMode="numeric"
                min={2}
                max={365}
                value={draftPeriodDays}
                onChange={(e) => setDraftPeriodDays(e.target.value)}
                className="no-spinner w-20 h-10 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-center text-base font-bold tabular-nums focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  setDraftPeriodDays(String(Math.min(365, (Number(draftPeriodDays) || 2) + 1)))
                }
                className="w-10 h-10 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] flex items-center justify-center cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <Button variant="secondary" onClick={() => setCustomPeriodOpen(false)}>
              {t('cancel')}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const safeDays = Math.max(2, Math.min(365, Math.round(Number(draftPeriodDays) || 2)));
                setCustomPeriodDays(safeDays);
                setGoalPeriod('custom');
                setCustomPeriodOpen(false);
              }}
            >
              {t('applyBtn')}
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Sub-Modal: Xem lịch lời nhắc */}
      <ModalSheet
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        title={t('reminderScheduleTitle')}
        maxWidthClass="max-w-sm"
      >
        {sortedReminders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
            {t('reminderScheduleEmpty')}
          </div>
        ) : (
          <div className="space-y-2">
            {sortedReminders.map((rem) => (
              <div
                key={rem.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="text-sm font-bold tabular-nums">
                    {String(rem.hour).padStart(2, '0')}:{String(rem.minute).padStart(2, '0')}
                    {rem.label ? ` · ${rem.label}` : ''}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {formatReminderDays(rem.days, lang)}
                  </div>
                </div>
                <Switch
                  checked={rem.enabled}
                  onCheckedChange={(checked) =>
                    setReminders((prev) =>
                      prev.map((r) => (r.id === rem.id ? { ...r, enabled: checked } : r)),
                    )
                  }
                />
              </div>
            ))}
          </div>
        )}
      </ModalSheet>

      {/* Sub-Modal: Thêm lời nhắc */}
      <ModalSheet
        open={addReminderOpen}
        onClose={() => setAddReminderOpen(false)}
        title={t('addReminderBtn')}
        maxWidthClass="max-w-sm"
        hideCloseButton
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[var(--text-secondary)] text-center">
              {t('reminderTimeLabel')}
            </div>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3 flex items-center justify-center gap-3">
              <WheelColumn
                items={HOUR_OPTIONS}
                value={draftRemHour}
                onChange={setDraftRemHour}
                ariaLabel="Reminder Hour"
                className="w-[68px]"
                isEditing={remEditingCol === 'hour'}
                onStartEdit={() => setRemEditingCol('hour')}
                renderEditor={() => (
                  <NumericUnitEditor
                    value={draftRemHour}
                    max={23}
                    ariaLabel="Reminder Hour"
                    onCommit={(h) => {
                      setDraftRemHour(h);
                      setRemEditingCol(null);
                    }}
                    onCancel={() => setRemEditingCol(null)}
                  />
                )}
              />
              <span className="text-lg font-bold text-[var(--text-primary)]">:</span>
              <WheelColumn
                items={MINUTE_OPTIONS}
                value={draftRemMinute}
                onChange={setDraftRemMinute}
                ariaLabel="Reminder Minute"
                className="w-[68px]"
                isEditing={remEditingCol === 'minute'}
                onStartEdit={() => setRemEditingCol('minute')}
                renderEditor={() => (
                  <NumericUnitEditor
                    value={draftRemMinute}
                    max={59}
                    ariaLabel="Reminder Minute"
                    onCommit={(m) => {
                      setDraftRemMinute(m);
                      setRemEditingCol(null);
                    }}
                    onCancel={() => setRemEditingCol(null)}
                  />
                )}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              {t('reminderDaysLabel')}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {weekdays.map((d) => {
                const active = draftRemDays.includes(d.jsDay);
                return (
                  <button
                    key={d.jsDay}
                    type="button"
                    onClick={() => toggleReminderDay(d.jsDay)}
                    className={cn(
                      'h-9 rounded-full border text-xs font-semibold cursor-pointer transition-colors',
                      active
                        ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                        : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-subtle)]',
                    )}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          <Input
            value={draftRemLabel}
            onChange={(e) => setDraftRemLabel(e.target.value)}
            placeholder={t('reminderLabelOptional')}
            className="rounded-full"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" onClick={() => setAddReminderOpen(false)}>
              {t('cancel')}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setReminders((prev) => [
                  ...prev,
                  {
                    id: createId(),
                    hour: draftRemHour,
                    minute: draftRemMinute,
                    days: [...draftRemDays],
                    enabled: true,
                    label: draftRemLabel.trim() || undefined,
                  },
                ]);
                setAddReminderOpen(false);
              }}
            >
              {t('save')}
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Sub-Modal: Tạo danh sách */}
      <ModalSheet
        open={createListOpen}
        onClose={() => setCreateListOpen(false)}
        title={t('createListTitle')}
        maxWidthClass="max-w-sm"
        hideCloseButton
      >
        <div className="space-y-4">
          <Input
            value={draftListName}
            onChange={(e) => setDraftListName(e.target.value)}
            placeholder={t('listNamePlaceholder')}
            autoFocus
            className="rounded-full"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" onClick={() => setCreateListOpen(false)}>
              {t('cancel')}
            </Button>
            <Button
              variant="primary"
              disabled={!draftListName.trim()}
              onClick={async () => {
                const clean = draftListName.trim();
                if (!clean) return;
                const created = await onCreateCustomList(clean);
                setListId(created.id);
                setCreateListOpen(false);
              }}
            >
              {t('save')}
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Sub-Modal: Lượng tăng tùy chỉnh */}
      <ModalSheet
        open={incrementOpen}
        onClose={() => setIncrementOpen(false)}
        title={t('customIncrementTitle')}
        maxWidthClass="max-w-sm"
        hideCloseButton
      >
        <div className="space-y-4">
          <div className="flex items-center justify-center gap-3">
            <div className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] h-12 px-1 overflow-hidden">
              <button
                type="button"
                onClick={() => setDraftStep(String(Math.max(1, (Number(draftStep) || 1) - 1)))}
                aria-label="-1"
                className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={9999}
                value={draftStep}
                onChange={(e) => setDraftStep(e.target.value)}
                onBlur={() => {
                  const val = Math.max(1, Math.min(9999, Math.round(Number(draftStep) || 1)));
                  setDraftStep(String(val));
                }}
                className="no-spinner w-14 h-full bg-transparent text-center text-lg font-bold tabular-nums text-[var(--text-primary)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setDraftStep(String(Math.min(9999, (Number(draftStep) || 1) + 1)))}
                aria-label="+1"
                className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            </div>
            <span className="text-sm font-medium text-[var(--text-secondary)]">
              {displayHabitUnit(unit, unitPlural, Number(draftStep) || 1, lang)}
            </span>
          </div>

          <p className="text-xs text-[var(--text-secondary)] text-center leading-relaxed">
            {t('customIncrementHint')}
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" onClick={() => setIncrementOpen(false)}>
              {t('cancel')}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const next = Math.max(1, Math.min(9999, Math.round(Number(draftStep) || 1)));
                setStepAmount(next);
                setIncrementOpen(false);
              }}
            >
              {t('applyBtn')}
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Sub-Modal: Cài đặt bộ hẹn giờ */}
      <ModalSheet
        open={timerSettingsOpen}
        onClose={() => setTimerSettingsOpen(false)}
        title={t('timerSettingsLabel')}
        maxWidthClass="max-w-sm"
        hideCloseButton
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <HelpLabel label={t('defaultTimerLabel')} helpText={t('helpTimerSettings')} />

            <div className="relative">
              <div className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenMenu((m) => (m === 'timerMode' ? null : 'timerMode'))}
                  className="h-9 pl-3.5 pr-3 text-xs sm:text-[13px] font-medium text-[var(--text-primary)] cursor-pointer"
                >
                  {draftTimerMode === 'countdown' ? t('timerCountdownTab') : t('timerStopwatchTab')}
                </button>
                <div className="w-px h-5 bg-[var(--border-subtle)]" />
                <button
                  type="button"
                  onClick={() => setOpenMenu((m) => (m === 'timerMode' ? null : 'timerMode'))}
                  aria-label={t('defaultTimerLabel')}
                  className="h-9 w-8 flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
                >
                  <ChevronDown
                    className={cn(
                      'w-4 h-4 transition-transform',
                      openMenu === 'timerMode' && 'rotate-180',
                    )}
                  />
                </button>
              </div>

              {openMenu === 'timerMode' ? (
                <div className="absolute right-0 top-10 z-30 w-44 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shadow-2xl p-1.5 space-y-0.5">
                  {(
                    [
                      { id: 'stopwatch', label: t('timerStopwatchTab') },
                      { id: 'countdown', label: t('timerCountdownTab') },
                    ] as const
                  ).map((mOpt) => (
                    <button
                      key={mOpt.id}
                      type="button"
                      onClick={() => {
                        setDraftTimerMode(mOpt.id);
                        setOpenMenu(null);
                      }}
                      className={cn(
                        'w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-[13px] cursor-pointer',
                        draftTimerMode === mOpt.id
                          ? 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]/70',
                      )}
                    >
                      <span>{mOpt.label}</span>
                      {draftTimerMode === mOpt.id ? <Check className="w-3.5 h-3.5" /> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
            <div className="text-xs font-medium text-[var(--text-secondary)] text-center">
              {t('defaultCountdownLabel')}
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3 flex items-center justify-center gap-3">
              <div className="flex items-center gap-1.5">
                <WheelColumn
                  items={TIMER_HOURS_OPTIONS}
                  value={draftCdHour}
                  onChange={setDraftCdHour}
                  ariaLabel={t('timerUnitHour')}
                  className="w-[54px]"
                  isEditing={cdEditingCol === 'hour'}
                  onStartEdit={() => setCdEditingCol('hour')}
                  renderEditor={() => (
                    <NumericUnitEditor
                      value={draftCdHour}
                      max={23}
                      ariaLabel={t('timerUnitHour')}
                      onCommit={(h) => {
                        setDraftCdHour(h);
                        setCdEditingCol(null);
                      }}
                      onCancel={() => setCdEditingCol(null)}
                    />
                  )}
                />
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('timerUnitHour')}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <WheelColumn
                  items={TIMER_MINUTES_OPTIONS}
                  value={draftCdMinute}
                  onChange={setDraftCdMinute}
                  ariaLabel={t('timerUnitMin')}
                  className="w-[54px]"
                  isEditing={cdEditingCol === 'minute'}
                  onStartEdit={() => setCdEditingCol('minute')}
                  renderEditor={() => (
                    <NumericUnitEditor
                      value={draftCdMinute}
                      max={59}
                      ariaLabel={t('timerUnitMin')}
                      onCommit={(m) => {
                        setDraftCdMinute(m);
                        setCdEditingCol(null);
                      }}
                      onCancel={() => setCdEditingCol(null)}
                    />
                  )}
                />
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('timerUnitMin')}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" onClick={() => setTimerSettingsOpen(false)}>
              {t('cancel')}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const totalSec = Math.max(60, draftCdHour * 3600 + draftCdMinute * 60);
                setTimerDefaultMode(draftTimerMode);
                setTimerDefaultCountdownSeconds(totalSec);
                setTimerSettingsCustomized(true);
                setTimerSettingsOpen(false);
              }}
            >
              {t('applyBtn')}
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Sub-Modal: Delete Confirmation */}
      <ModalSheet
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title={t('detailDeleteHabit')}
        maxWidthClass="max-w-sm"
        hideCloseButton
      >
        {editingHabit && onDelete ? (
          <div className="space-y-4">
            <p className="text-sm text-[var(--text-secondary)]">
              {t('detailDeleteConfirm', { name: editingHabit.name })}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="secondary" onClick={() => setConfirmDeleteOpen(false)}>
                {t('cancel')}
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  onDelete(editingHabit);
                  setConfirmDeleteOpen(false);
                  onClose();
                }}
              >
                {t('delete')}
              </Button>
            </div>
          </div>
        ) : null}
      </ModalSheet>
    </div>
  );
}
