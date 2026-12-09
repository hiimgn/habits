import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Ban,
  Bell,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  FolderPlus,
  NotebookPen,
  Plus,
  RefreshCw,
  Scale,
  Smile,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { DateTimeWheelPicker } from '@/components/DateTimeWheelPicker';
import {
  AppSheet,
  Chip,
  ChipScroller,
  EmptyState,
  HelpBubble,
  IconButton,
  NumericUnitEditor,
  RadioCard,
  SegmentedControl,
  WheelColumn,
  WheelPickerFrame,
  type WheelOption,
} from '@/components/app';
import {
  Button,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@/components/ui';
import { useBackStack } from '@/lib/backStack';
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
  HabitReminder,
  HabitSection,
  HabitType,
} from '@/types/habit';

export interface HabitFormBodyProps {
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
  onRequestTrackingPicker?: (currentPartial: Partial<HabitDraft>) => void;
  externalType?: HabitType;
  submitRef?: MutableRefObject<(() => void) | null>;
  onFormStateChange?: (state: { dirty: boolean; canSubmit: boolean }) => void;
  confirmDeleteOpen?: boolean;
  onConfirmDeleteOpenChange?: (open: boolean) => void;
}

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

const TOUCH_PAD =
  'relative after:content-[""] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:min-w-[44px] after:min-h-[44px]';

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
      <HelpBubble helpText={helpText} ariaLabel={`${label} (?)`} />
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
      return { label: t('typeQuitTitle'), icon: <Ban className={cls} strokeWidth={1.75} /> };
    case 'mood':
      return { label: t('typeMoodTitle'), icon: <Smile className={cls} strokeWidth={1.75} /> };
    case 'weight':
      return { label: t('typeWeightTitle'), icon: <Scale className={cls} strokeWidth={1.75} /> };
    case 'timer':
      return { label: t('typeTimerTitle'), icon: <Timer className={cls} strokeWidth={1.75} /> };
    case 'journal':
      return {
        label: t('trackingJournalTitle'),
        icon: <NotebookPen className={cls} strokeWidth={1.75} />,
      };
    default:
      return { label: t('typeCountTitle'), icon: <CircleCheck className={cls} strokeWidth={1.75} /> };
  }
}

function formatReminderDays(days: number[], lang: Lang): string {
  const order = getWeekdayPickerOrder(lang);
  if (days.length === 7) return lang === 'vi' ? 'Hằng ngày' : 'Daily';
  const sorted = order.filter((o) => days.includes(o.jsDay)).map((o) => o.label);
  return sorted.join(', ');
}

export function HabitFormBody({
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
  onRequestTrackingPicker,
  externalType,
  submitRef,
  onFormStateChange,
  confirmDeleteOpen: controlledConfirmDeleteOpen,
  onConfirmDeleteOpenChange,
}: HabitFormBodyProps) {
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
  const baselineSnapshotRef = useRef<string | null>(null);

  // Accordion & Dropdown open states
  const [remindersOpen, setRemindersOpen] = useState(true);
  const [additionalOpen, setAdditionalOpen] = useState(true);
  const [openMenu, setOpenMenu] = useState<null | 'unit' | 'period' | 'list'>(null);

  // Sub-modals
  const [customUnitOpen, setCustomUnitOpen] = useState(false);
  const [customPeriodOpen, setCustomPeriodOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [addReminderOpen, setAddReminderOpen] = useState(false);
  const [createListOpen, setCreateListOpen] = useState(false);
  const [incrementOpen, setIncrementOpen] = useState(false);
  const [timerSettingsOpen, setTimerSettingsOpen] = useState(false);
  const [internalConfirmDeleteOpen, setInternalConfirmDeleteOpen] = useState(false);

  const confirmDeleteOpen =
    controlledConfirmDeleteOpen !== undefined ? controlledConfirmDeleteOpen : internalConfirmDeleteOpen;
  const setConfirmDeleteOpen = (next: boolean) => {
    if (onConfirmDeleteOpenChange) {
      onConfirmDeleteOpenChange(next);
    } else {
      setInternalConfirmDeleteOpen(next);
    }
  };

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

  // Register floating dropdown menu on BackStack
  useBackStack({
    enabled: open && openMenu !== null,
    kind: 'popover',
    onBack: () => setOpenMenu(null),
  });

  useEffect(() => {
    if (!open) return;
    setOpenMenu(null);
    setCustomUnitOpen(false);
    setCustomPeriodOpen(false);
    setScheduleOpen(false);
    setAddReminderOpen(false);
    setCreateListOpen(false);
    setIncrementOpen(false);
    setTimerSettingsOpen(false);
    setTimerSettingsCustomized(false);
    if (onConfirmDeleteOpenChange) {
      onConfirmDeleteOpenChange(false);
    } else {
      setInternalConfirmDeleteOpen(false);
    }

    const now = new Date();
    setNowCheckMs(now.getTime());

    const resolveDt = (iso?: string | null) => {
      const raw = iso ? new Date(iso) : now;
      return Number.isFinite(raw.getTime()) ? raw : now;
    };

    if (editingHabit) {
      const initDays = editingHabit.weeklyDays?.length
        ? editingHabit.weeklyDays
        : [0, 1, 2, 3, 4, 5, 6];
      const editUnit = displayUnit(editingHabit.unit || 'lần', lang);
      const split = isHoursUnit(editUnit)
        ? splitHoursAndMinutes(editingHabit.target || 0)
        : null;
      const initTarget = split ? String(split.hours) : String(editingHabit.target || 1);
      const initTargetMinutes = split ? String(split.minutes) : '0';
      const initGoalType = editingHabit.goalType ?? 'positive';
      const initGoalPeriod = editingHabit.goalPeriod ?? 'day';
      const initCustomPeriodDays = Math.max(2, editingHabit.customPeriodDays || 2);
      const initDayMode =
        editingHabit.dayScheduleMode ?? (initDays.length < 7 ? 'specificDays' : 'everyDay');
      const initDaysPerWeek = Math.max(1, Math.min(7, editingHabit.daysPerWeek || 5));
      const initReminders = editingHabit.reminders ?? [];
      const initDesc = editingHabit.description ?? '';
      const initListId = editingHabit.listId || 'default';
      const initStep = Math.max(1, editingHabit.stepAmount || 1);
      const initTimerMode = editingHabit.timerDefaultMode ?? 'stopwatch';
      const initCdSec =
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
          : 15 * 60);
      const qDt = resolveDt(editingHabit.quitStartedAt);
      const qDk = formatDateKey(qDt);
      const qH = qDt.getHours();
      const qM = qDt.getMinutes();
      const qMsEnabled = editingHabit.quitMilestonesEnabled ?? true;
      const qMs = editingHabit.quitMilestones ?? DEFAULT_QUIT_MILESTONE_IDS;

      setName(editingHabit.name);
      setType(editingHabit.type);
      setSection(editingHabit.section);
      setGoalType(initGoalType);
      setTarget(initTarget);
      setTargetMinutes(initTargetMinutes);
      setUnit(editUnit);
      setUnitPlural(editingHabit.unitPlural || '');
      setGoalPeriod(initGoalPeriod);
      setCustomPeriodDays(initCustomPeriodDays);
      setWeeklyDays(initDays);
      setDayScheduleMode(initDayMode);
      setDaysPerWeek(initDaysPerWeek);
      setReminders(initReminders);
      setDescription(initDesc);
      setListId(initListId);
      setStepAmount(initStep);
      setTimerDefaultMode(initTimerMode);
      setTimerDefaultCountdownSeconds(initCdSec);
      setQuitStartDateKey(qDk);
      setQuitStartHour(qH);
      setQuitStartMinute(qM);
      setQuitMilestonesEnabled(qMsEnabled);
      setQuitMilestones(qMs);

      baselineSnapshotRef.current = JSON.stringify({
        name: editingHabit.name,
        type: editingHabit.type,
        section: editingHabit.section,
        goalType: initGoalType,
        target: initTarget,
        targetMinutes: initTargetMinutes,
        unit: editUnit,
        unitPlural: editingHabit.unitPlural || '',
        goalPeriod: initGoalPeriod,
        customPeriodDays: initCustomPeriodDays,
        weeklyDays: initDays,
        dayScheduleMode: initDayMode,
        daysPerWeek: initDaysPerWeek,
        reminders: initReminders,
        description: initDesc,
        listId: initListId,
        stepAmount: initStep,
        timerDefaultMode: initTimerMode,
        timerDefaultCountdownSeconds: initCdSec,
        quitStartDateKey: qDk,
        quitStartHour: qH,
        quitStartMinute: qM,
        quitMilestonesEnabled: qMsEnabled,
        quitMilestones: qMs,
      });
    } else if (initialValues) {
      const initDays = initialValues.weeklyDays?.length
        ? initialValues.weeklyDays
        : [0, 1, 2, 3, 4, 5, 6];
      const initUnit = displayUnit(
        initialValues.unit || (lang === 'vi' ? 'lần' : 'times'),
        lang,
      );
      const split = isHoursUnit(initUnit)
        ? splitHoursAndMinutes(initialValues.target || 0)
        : null;
      const initTarget = split ? String(split.hours) : String(initialValues.target || 1);
      const initTargetMinutes = split ? String(split.minutes) : '0';
      const initGoalType = initialValues.goalType ?? 'positive';
      const initGoalPeriod = initialValues.goalPeriod ?? 'day';
      const initCustomPeriodDays = Math.max(2, initialValues.customPeriodDays || 2);
      const initDayMode =
        initialValues.dayScheduleMode ?? (initDays.length < 7 ? 'specificDays' : 'everyDay');
      const initDaysPerWeek = Math.max(1, Math.min(7, initialValues.daysPerWeek || 5));
      const initReminders = initialValues.reminders ?? [];
      const initDesc = initialValues.description ?? '';
      const initListId = initialValues.listId || 'default';
      const initStep = Math.max(1, initialValues.stepAmount || 1);
      const initTimerMode = initialValues.timerDefaultMode ?? 'stopwatch';
      const initCdSec =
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
          : 15 * 60);
      const qDt = resolveDt(initialValues.quitStartedAt);
      const qDk = formatDateKey(qDt);
      const qH = qDt.getHours();
      const qM = qDt.getMinutes();
      const qMsEnabled = initialValues.quitMilestonesEnabled ?? true;
      const qMs = initialValues.quitMilestones ?? DEFAULT_QUIT_MILESTONE_IDS;

      setName(initialValues.name);
      setType(initialValues.type);
      setSection(initialValues.section);
      setGoalType(initGoalType);
      setTarget(initTarget);
      setTargetMinutes(initTargetMinutes);
      setUnit(initUnit);
      setUnitPlural(initialValues.unitPlural ?? '');
      setGoalPeriod(initGoalPeriod);
      setCustomPeriodDays(initCustomPeriodDays);
      setWeeklyDays(initDays);
      setDayScheduleMode(initDayMode);
      setDaysPerWeek(initDaysPerWeek);
      setReminders(initReminders);
      setDescription(initDesc);
      setListId(initListId);
      setStepAmount(initStep);
      setTimerDefaultMode(initTimerMode);
      setTimerDefaultCountdownSeconds(initCdSec);
      setQuitStartDateKey(qDk);
      setQuitStartHour(qH);
      setQuitStartMinute(qM);
      setQuitMilestonesEnabled(qMsEnabled);
      setQuitMilestones(qMs);

      baselineSnapshotRef.current = JSON.stringify({
        name: initialValues.name,
        type: initialValues.type,
        section: initialValues.section,
        goalType: initGoalType,
        target: initTarget,
        targetMinutes: initTargetMinutes,
        unit: initUnit,
        unitPlural: initialValues.unitPlural ?? '',
        goalPeriod: initGoalPeriod,
        customPeriodDays: initCustomPeriodDays,
        weeklyDays: initDays,
        dayScheduleMode: initDayMode,
        daysPerWeek: initDaysPerWeek,
        reminders: initReminders,
        description: initDesc,
        listId: initListId,
        stepAmount: initStep,
        timerDefaultMode: initTimerMode,
        timerDefaultCountdownSeconds: initCdSec,
        quitStartDateKey: qDk,
        quitStartHour: qH,
        quitStartMinute: qM,
        quitMilestonesEnabled: qMsEnabled,
        quitMilestones: qMs,
      });
    } else {
      const defUnit = lang === 'vi' ? 'lần' : 'times';
      const qDk = formatDateKey(now);
      const qH = now.getHours();
      const qM = now.getMinutes();
      setName('');
      setType('count');
      setSection('daily');
      setGoalType('positive');
      setTarget('1');
      setTargetMinutes('0');
      setUnit(defUnit);
      setUnitPlural('');
      setGoalPeriod('day');
      setCustomPeriodDays(2);
      setWeeklyDays([0, 1, 2, 3, 4, 5, 6]);
      setDayScheduleMode('everyDay');
      setDaysPerWeek(5);
      setReminders([]);
      setDescription('');
      setListId('default');
      setStepAmount(1);
      setTimerDefaultMode('stopwatch');
      setTimerDefaultCountdownSeconds(15 * 60);
      setQuitStartDateKey(qDk);
      setQuitStartHour(qH);
      setQuitStartMinute(qM);
      setQuitMilestonesEnabled(true);
      setQuitMilestones(DEFAULT_QUIT_MILESTONE_IDS);

      baselineSnapshotRef.current = JSON.stringify({
        name: '',
        type: 'count',
        section: 'daily',
        goalType: 'positive',
        target: '1',
        targetMinutes: '0',
        unit: defUnit,
        unitPlural: '',
        goalPeriod: 'day',
        customPeriodDays: 2,
        weeklyDays: [0, 1, 2, 3, 4, 5, 6],
        dayScheduleMode: 'everyDay',
        daysPerWeek: 5,
        reminders: [],
        description: '',
        listId: 'default',
        stepAmount: 1,
        timerDefaultMode: 'stopwatch',
        timerDefaultCountdownSeconds: 15 * 60,
        quitStartDateKey: qDk,
        quitStartHour: qH,
        quitStartMinute: qM,
        quitMilestonesEnabled: true,
        quitMilestones: DEFAULT_QUIT_MILESTONE_IDS,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingHabit, initialValues, lang]);

  const applyTrackingTypeDefaults = useCallback(
    (nextType: HabitType) => {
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
    },
    [editingHabit, t],
  );

  // Sync external tracking type change from CreateHabitSheet step 1
  useEffect(() => {
    if (!open || editingHabit || !externalType || externalType === type) return;
    applyTrackingTypeDefaults(externalType);
  }, [open, editingHabit, externalType, type, applyTrackingTypeDefaults]);

  useEffect(() => {
    if (!open || type !== 'quit') return;
    setNowCheckMs(Date.now());
    const id = window.setInterval(() => setNowCheckMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [open, type]);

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

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        name,
        type,
        section,
        goalType,
        target,
        targetMinutes,
        unit,
        unitPlural,
        goalPeriod,
        customPeriodDays,
        weeklyDays,
        dayScheduleMode,
        daysPerWeek,
        reminders,
        description,
        listId,
        stepAmount,
        timerDefaultMode,
        timerDefaultCountdownSeconds,
        quitStartDateKey,
        quitStartHour,
        quitStartMinute,
        quitMilestonesEnabled,
        quitMilestones,
      }),
    [
      name,
      type,
      section,
      goalType,
      target,
      targetMinutes,
      unit,
      unitPlural,
      goalPeriod,
      customPeriodDays,
      weeklyDays,
      dayScheduleMode,
      daysPerWeek,
      reminders,
      description,
      listId,
      stepAmount,
      timerDefaultMode,
      timerDefaultCountdownSeconds,
      quitStartDateKey,
      quitStartHour,
      quitStartMinute,
      quitMilestonesEnabled,
      quitMilestones,
    ],
  );

  const isDirty = Boolean(
    open && baselineSnapshotRef.current !== null && currentSnapshot !== baselineSnapshotRef.current,
  );
  const canSubmit = Boolean(name.trim() && !duplicateHabit && !isQuitStartFuture);

  const isTargetBased = type === 'count' || type === 'timer' || type === 'journal';
  const isHoursSelected = isHoursUnit(unit);
  const parsedMinutes = Math.max(0, Math.min(59, Math.round(Number(targetMinutes) || 0)));
  const parsedTarget = isHoursSelected
    ? Math.max(0, Math.min(9999, Math.round(Number(target) || 0)))
    : Math.max(goalType === 'negative' ? 0 : 1, Math.min(99999, Math.round(Number(target) || 0)));
  const minMinutesForHours = goalType === 'positive' && parsedTarget === 0 ? 1 : 0;
  const effectiveMinutes = isHoursSelected ? Math.max(minMinutesForHours, parsedMinutes) : 0;
  const unitDisplay = displayHabitUnit(unit, unitPlural, parsedTarget, lang);
  const trackingMeta = getTrackingMeta(type, t);
  const weekdays = getWeekdayPickerOrder(lang);

  const executeSave = useCallback(async () => {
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
        goalType: isTargetBased ? goalType : 'positive',
        goalPeriod: isTargetBased ? goalPeriod : 'day',
        customPeriodDays:
          isTargetBased && goalPeriod === 'custom' ? Math.max(2, customPeriodDays) : undefined,
        description: description.trim() || undefined,
        listId: listId || 'default',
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
  }, [
    name,
    duplicateHabit,
    isQuitStartFuture,
    unit,
    type,
    t,
    goalType,
    target,
    targetMinutes,
    editingHabit,
    timerSettingsCustomized,
    timerDefaultCountdownSeconds,
    isTargetBased,
    goalPeriod,
    dayScheduleMode,
    weeklyDays,
    onSave,
    section,
    unitPlural,
    daysPerWeek,
    customPeriodDays,
    description,
    listId,
    stepAmount,
    timerDefaultMode,
    reminders,
    quitStartIso,
    quitMilestonesEnabled,
    quitMilestones,
    onClose,
  ]);

  useEffect(() => {
    if (submitRef) {
      submitRef.current = () => {
        void executeSave();
      };
    }
  }, [submitRef, executeSave]);

  useEffect(() => {
    onFormStateChange?.({ dirty: isDirty, canSubmit });
  }, [onFormStateChange, isDirty, canSubmit]);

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
      ? `${t('timerCountdownTab')} · ${cdHours}h ${String(cdMinutes).padStart(2, '0')}${lang === 'vi' ? 'ph' : 'm'}`
      : t('timerStopwatchTab');

  const sortedReminders = [...reminders].sort(
    (a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute),
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void executeSave();
      }}
      onClick={() => {
        if (openMenu) setOpenMenu(null);
      }}
      className="space-y-5"
    >
      {/* 1. Tên */}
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
              duplicateHabit &&
                'border-[var(--status-warning-border)] focus-visible:border-[var(--status-warning-border)]',
            )}
          />
          {name ? (
            <IconButton
              variant="ghost"
              size="xs"
              onClick={() => setName('')}
              aria-label={t('clearSearch')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </IconButton>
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
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => onOpenExistingHabit(duplicateHabit)}
                className="shrink-0 h-8 px-3 text-[11px]"
              >
                {t('duplicateHabitOpenExisting')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* 2. Loại theo dõi */}
      <div className="flex items-center justify-between gap-3">
        <HelpLabel label={t('trackingTypeLabel')} helpText={t('helpTrackingType')} />

        {editingHabit || !onRequestTrackingPicker ? (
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
                className={cn(
                  TOUCH_PAD,
                  'w-40 h-9 px-3.5 inline-flex items-center justify-between gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs sm:text-[13px] font-medium text-[var(--text-muted)] opacity-70 cursor-not-allowed transition-colors shrink-0',
                )}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  {trackingMeta.icon}
                  <span className="truncate">{trackingMeta.label}</span>
                </span>
                <ChevronRight
                  className="w-4 h-4 text-[var(--text-muted)] shrink-0"
                  strokeWidth={1.75}
                />
              </button>
            )}
          />
        ) : (
          <button
            type="button"
            onClick={() =>
              onRequestTrackingPicker({
                name,
                type,
                description,
                listId,
                reminders,
              })
            }
            className={cn(
              TOUCH_PAD,
              'w-40 h-9 px-3.5 inline-flex items-center justify-between gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs sm:text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors shrink-0',
            )}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              {trackingMeta.icon}
              <span className="truncate">{trackingMeta.label}</span>
            </span>
            <ChevronRight
              className="w-4 h-4 text-[var(--text-muted)] shrink-0"
              strokeWidth={1.75}
            />
          </button>
        )}
      </div>

      {/* 4. Goal Configuration (for target-based habits: count, timer, journal) */}
      {isTargetBased ? (
        <div className="space-y-4 pt-1 border-t border-[var(--border-subtle)]">
          {/* Loại mục tiêu */}
          <div className="flex items-center justify-between gap-3 pt-3">
            <HelpLabel label={t('goalTypeLabel')} helpText={t('helpGoalType')} />

            <Select
              value={goalType}
              onValueChange={(next) => {
                const nextGoalType = next as HabitGoalType;
                setGoalType(nextGoalType);
                if (nextGoalType === 'positive') {
                  if (isHoursSelected && parsedTarget === 0 && parsedMinutes === 0) {
                    setTargetMinutes('1');
                  } else if (!isHoursSelected && (Number(target) || 0) < 1) {
                    setTarget('1');
                  }
                }
              }}
            >
              <SelectTrigger
                className="w-40 bg-[var(--bg-surface-2)] shrink-0"
                aria-label={t('goalTypeLabel')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="positive">{t('goalPositive')}</SelectItem>
                <SelectItem value="negative">{t('goalNegative')}</SelectItem>
                <SelectItem value="none">{t('goalNone')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Target Value + Unit + Period */}
          {goalType !== 'none' ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/60 p-3.5 space-y-3">
              <div className="text-xs font-medium text-[var(--text-secondary)] text-center">
                {goalType === 'negative' ? t('goalAtMost') : t('goalAtLeast')}
              </div>

              <div className="flex items-center justify-center gap-2.5">
                {/* Value Stepper */}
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
                    className={cn(
                      TOUCH_PAD,
                      'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors shrink-0',
                    )}
                  >
                    <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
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
                    className={cn(
                      TOUCH_PAD,
                      'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors shrink-0',
                    )}
                  >
                    <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>

                {/* Single-Pill Unit Dropdown (no vertical | bar) */}
                <Popover
                  open={openMenu === 'unit'}
                  onOpenChange={(next) => setOpenMenu(next ? 'unit' : null)}
                >
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label={t('unitLabel')}
                      aria-expanded={openMenu === 'unit'}
                      className={cn(
                        TOUCH_PAD,
                        'inline-flex items-center justify-between gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] h-11 px-4 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors',
                        isHoursSelected ? 'w-[132px] sm:w-[144px]' : 'max-w-[176px]',
                      )}
                    >
                      <span className="truncate">{unitDisplay}</span>
                      <ChevronDown
                        className={cn(
                          'w-4 h-4 text-[var(--text-secondary)] transition-transform shrink-0',
                          openMenu === 'unit' && 'rotate-180',
                        )}
                        strokeWidth={1.75}
                      />
                    </button>
                  </PopoverTrigger>

                  <PopoverContent
                    side="bottom"
                    align="end"
                    sideOffset={4}
                    collisionPadding={12}
                    role="menu"
                    onOpenAutoFocus={(e) => e.preventDefault()}
                    onCloseAutoFocus={(e) => e.preventDefault()}
                    className="w-fit min-w-[112px] max-w-[calc(100vw-24px)] p-1 overflow-hidden"
                  >
                    <div className="max-h-52 overflow-y-auto space-y-0.5">
                      {unitPresets.map((u) => {
                        const active = unit.trim().toLowerCase() === u.toLowerCase();
                        return (
                          <button
                            key={u}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              handleSelectUnit(u, '');
                              setOpenMenu(null);
                            }}
                            className={cn(
                              'w-full min-h-[40px] h-10 flex items-center justify-between gap-2 px-3 rounded-xl text-sm whitespace-nowrap cursor-pointer transition-colors',
                              active
                                ? 'bg-foreground/10 text-foreground font-semibold'
                                : 'text-foreground/85 hover:bg-foreground/10 hover:text-foreground',
                            )}
                          >
                            <span>{u}</span>
                            {active ? <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} /> : null}
                          </button>
                        );
                      })}
                    </div>
                    <div className="my-1 border-t border-[var(--border-subtle)]" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenu(null);
                        setDraftSingular(unit);
                        setDraftPlural(unitPlural || unit);
                        setCustomUnitOpen(true);
                      }}
                      className="w-full min-h-[40px] h-10 flex items-center justify-between gap-2 px-3 rounded-xl text-sm font-medium whitespace-nowrap text-foreground hover:bg-foreground/10 cursor-pointer transition-colors"
                    >
                      <span>{t('unitOptionCustom')}</span>
                      <ChevronRight className="w-3.5 h-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                    </button>
                  </PopoverContent>
                </Popover>
              </div>

              {/* Additional Minutes row when unit is hours */}
              {isHoursSelected ? (
                <>
                  <div className="text-xs font-medium text-[var(--text-muted)] text-center">
                    {t('goalAndConnector')}
                  </div>

                  <div className="flex items-center justify-center gap-2.5">
                    <div className="w-[132px] sm:w-[144px] inline-flex items-center justify-between rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] h-11 px-1 overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          setTargetMinutes(
                            String(Math.max(minMinutesForHours, parsedMinutes - 1)),
                          )
                        }
                        aria-label="-1m"
                        className={cn(
                          TOUCH_PAD,
                          'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors shrink-0',
                        )}
                      >
                        <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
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
                        className={cn(
                          TOUCH_PAD,
                          'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors shrink-0',
                        )}
                      >
                        <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                    </div>

                    <div className="w-[132px] sm:w-[144px] h-11 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 flex items-center justify-center text-sm font-medium text-[var(--text-primary)]">
                      {t('unitOptionMinutes')}
                    </div>
                  </div>
                </>
              ) : null}

              {/* mỗi + Single-Pill Period selector (no vertical | bar) */}
              <div className="text-xs font-medium text-[var(--text-muted)] text-center">
                {t('goalPerConnector')}
              </div>

              <div className="flex flex-col items-center gap-2">
                <Popover
                  open={openMenu === 'period'}
                  onOpenChange={(next) => setOpenMenu(next ? 'period' : null)}
                >
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label={t('goalPerConnector')}
                      aria-expanded={openMenu === 'period'}
                      className={cn(
                        TOUCH_PAD,
                        'inline-flex items-center justify-between gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] h-10 px-4 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors',
                      )}
                    >
                      <span>{periodLabel}</span>
                      <ChevronDown
                        className={cn(
                          'w-4 h-4 text-[var(--text-secondary)] transition-transform shrink-0',
                          openMenu === 'period' && 'rotate-180',
                        )}
                        strokeWidth={1.75}
                      />
                    </button>
                  </PopoverTrigger>

                  <PopoverContent
                    side="bottom"
                    align="center"
                    sideOffset={4}
                    collisionPadding={12}
                    role="menu"
                    onOpenAutoFocus={(e) => e.preventDefault()}
                    onCloseAutoFocus={(e) => e.preventDefault()}
                    className="w-fit min-w-[112px] max-w-[calc(100vw-24px)] p-1"
                  >
                    <div className="space-y-0.5">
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
                          role="menuitem"
                          onClick={() => {
                            setGoalPeriod(p.id);
                            setOpenMenu(null);
                          }}
                          className={cn(
                            'w-full min-h-[40px] h-10 flex items-center justify-between gap-2 px-3 rounded-xl text-sm whitespace-nowrap cursor-pointer transition-colors',
                            goalPeriod === p.id
                              ? 'bg-foreground/10 text-foreground font-semibold'
                              : 'text-foreground/85 hover:bg-foreground/10 hover:text-foreground',
                          )}
                        >
                          <span>{p.label}</span>
                          {goalPeriod === p.id ? (
                            <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                          ) : null}
                        </button>
                      ))}
                    </div>
                    <div className="my-1 border-t border-[var(--border-subtle)]" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenu(null);
                        setDraftPeriodDays(String(Math.max(2, customPeriodDays)));
                        setCustomPeriodOpen(true);
                      }}
                      className="w-full min-h-[40px] h-10 flex items-center justify-between gap-2 px-3 rounded-xl text-sm font-medium whitespace-nowrap text-foreground hover:bg-foreground/10 cursor-pointer transition-colors"
                    >
                      <span>{t('goalPeriodCustom')}</span>
                      <ChevronRight className="w-3.5 h-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                    </button>
                  </PopoverContent>
                </Popover>

                {goalPeriod === 'day' ? (
                  <div
                    className="w-full pt-3 mt-1 border-t border-[var(--border-subtle)]/80 space-y-2"
                    role="radiogroup"
                  >
                    <RadioCard
                      compact
                      selected={dayScheduleMode === 'everyDay'}
                      onSelect={() => {
                        setDayScheduleMode('everyDay');
                        setWeeklyDays([0, 1, 2, 3, 4, 5, 6]);
                      }}
                      title={<span className="text-[13px]">{t('dayScheduleEveryDay')}</span>}
                    />

                    <div className="space-y-2">
                      <RadioCard
                        compact
                        selected={dayScheduleMode === 'specificDays'}
                        onSelect={() => {
                          setDayScheduleMode('specificDays');
                          if (weeklyDays.length === 7) {
                            setWeeklyDays([1, 2, 3, 4, 5]);
                          }
                        }}
                        title={<span className="text-[13px]">{t('dayScheduleSpecificDays')}</span>}
                      />

                      {dayScheduleMode === 'specificDays' ? (
                        <div className="flex items-center justify-center gap-1.5 flex-wrap pt-0.5">
                          {weekdays.map((d) => {
                            const active = weeklyDays.includes(d.jsDay);
                            return (
                              <Chip
                                key={d.jsDay}
                                size="sm"
                                variant={active ? 'selected' : 'default'}
                                onClick={() => toggleDay(d.jsDay)}
                                aria-pressed={active}
                                className="w-9 h-9 px-0 font-semibold"
                              >
                                {d.label}
                              </Chip>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>

                    <div className="space-y-2">
                      <RadioCard
                        compact
                        selected={dayScheduleMode === 'daysPerWeek'}
                        onSelect={() => setDayScheduleMode('daysPerWeek')}
                        title={<span className="text-[13px]">{t('dayScheduleDaysPerWeek')}</span>}
                      />

                      {dayScheduleMode === 'daysPerWeek' ? (
                        <div className="flex items-center justify-center gap-3 pt-0.5">
                          <div className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] h-11 px-1 overflow-hidden">
                            <button
                              type="button"
                              onClick={() => setDaysPerWeek((d) => Math.max(1, d - 1))}
                              aria-label="-1"
                              className={cn(
                                TOUCH_PAD,
                                'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors',
                              )}
                            >
                              <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
                            </button>
                            <span className="w-10 text-center text-base font-bold tabular-nums text-[var(--text-primary)]">
                              {daysPerWeek}
                            </span>
                            <button
                              type="button"
                              onClick={() => setDaysPerWeek((d) => Math.min(7, d + 1))}
                              aria-label="+1"
                              className={cn(
                                TOUCH_PAD,
                                'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer transition-colors',
                              )}
                            >
                              <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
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

      {/* 4b. Quit Configuration */}
      {type === 'quit' ? (
        <div className="space-y-4 pt-3 border-t border-[var(--border-subtle)]">
          <div className="space-y-2.5">
            <HelpLabel label={t('quitStartDateLabel')} helpText={t('helpQuitStartDate')} />

            <WheelPickerFrame className="bg-[var(--bg-surface-2)]/60 p-3 space-y-2.5">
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
                <div className="rounded-full border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3.5 py-2 flex items-center justify-center gap-2 text-xs font-medium text-[var(--status-danger-text)]">
                  <AlertCircle
                    className="w-4 h-4 shrink-0 text-[var(--status-danger-text)]"
                    strokeWidth={1.75}
                  />
                  <span>{t('quitStartFutureError')}</span>
                </div>
              ) : null}
            </WheelPickerFrame>
          </div>

          {/* Thông báo cột mốc */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/60 p-3.5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Award
                  className="w-4 h-4 text-[var(--text-secondary)] shrink-0 mt-0.5"
                  strokeWidth={1.75}
                />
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
              <ChipScroller fadeSizePx={14} className="gap-1.5 pt-0.5">
                {QUIT_MILESTONES.map((ms, idx) => {
                  const active = quitMilestones.includes(ms.id);
                  return (
                    <div key={ms.id} className="flex items-center gap-1.5 shrink-0">
                      <Chip
                        size="md"
                        variant={active ? 'default' : 'muted'}
                        onClick={() => toggleMilestone(ms.id)}
                        aria-pressed={active}
                        className={cn(
                          active
                            ? 'bg-[var(--bg-surface)] border-[var(--border-strong)]/80 text-[var(--text-primary)]'
                            : 'bg-transparent opacity-50 hover:opacity-80',
                        )}
                      >
                        {lang === 'vi' ? ms.vi : ms.en}
                      </Chip>
                      {idx < QUIT_MILESTONES.length - 1 ? (
                        <ArrowRight
                          aria-hidden="true"
                          className="w-3 h-3 text-[var(--text-muted)] shrink-0"
                          strokeWidth={1.75}
                        />
                      ) : null}
                    </div>
                  );
                })}
              </ChipScroller>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* 5. Lời nhắc (Reminders) Collapsible Accordion */}
      <section className="pt-2 border-t border-[var(--border-subtle)] space-y-3">
        <button
          type="button"
          onClick={() => setRemindersOpen((v) => !v)}
          className="w-full min-h-[44px] flex items-center justify-between py-1 cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
            <span className="text-[14px] font-semibold text-[var(--text-primary)]">
              {t('remindersSectionTitle')}
            </span>
          </div>
          <ChevronDown
            className={cn(
              'w-4 h-4 text-[var(--text-secondary)] transition-transform',
              !remindersOpen && '-rotate-90',
            )}
            strokeWidth={1.75}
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
                      <IconButton
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setReminders((prev) => prev.filter((r) => r.id !== rem.id))
                        }
                        aria-label={t('delete')}
                        className="text-[var(--text-muted)] hover:bg-[var(--bg-surface)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </IconButton>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2.5">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setScheduleOpen(true)}
                className="h-10 text-xs sm:text-[13px]"
              >
                <CalendarClock className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
                <span>{t('viewScheduleBtn')}</span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setDraftRemHour(8);
                  setDraftRemMinute(0);
                  setDraftRemDays([0, 1, 2, 3, 4, 5, 6]);
                  setDraftRemLabel('');
                  setRemEditingCol(null);
                  setAddReminderOpen(true);
                }}
                className="h-10 text-xs sm:text-[13px]"
              >
                <Plus className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
                <span>{t('addReminderBtn')}</span>
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      {/* 6. Cài đặt bổ sung (Additional Settings) Collapsible Accordion */}
      <section className="pt-2 border-t border-[var(--border-subtle)] space-y-3.5">
        <button
          type="button"
          onClick={() => setAdditionalOpen((v) => !v)}
          className="w-full min-h-[44px] flex items-center justify-between py-1 cursor-pointer"
        >
          <span className="text-[14px] font-semibold text-[var(--text-primary)]">
            {t('additionalSettingsTitle')}
          </span>
          <ChevronDown
            className={cn(
              'w-4 h-4 text-[var(--text-secondary)] transition-transform',
              !additionalOpen && '-rotate-90',
            )}
            strokeWidth={1.75}
          />
        </button>

        {additionalOpen ? (
          <div className="space-y-4">
            {/* Mô tả */}
            <div className="space-y-2">
              <HelpLabel label={t('descriptionLabel')} helpText={t('helpDescription')} />
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('optionalPlain')}
                className="h-10 rounded-full"
              />
            </div>

            {/* Danh sách (single pill trigger without vertical | bar) */}
            <div className="flex items-center justify-between gap-3">
              <HelpLabel label={t('listLabel')} helpText={t('helpList')} />

              <Popover
                open={openMenu === 'list'}
                onOpenChange={(next) => setOpenMenu(next ? 'list' : null)}
              >
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label={t('listLabel')}
                    aria-expanded={openMenu === 'list'}
                    className={cn(
                      TOUCH_PAD,
                      'inline-flex items-center justify-between gap-2 w-40 h-9 px-3.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs sm:text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors shrink-0',
                    )}
                  >
                    <span className="truncate">{selectedListLabel}</span>
                    <ChevronDown
                      className={cn(
                        'w-4 h-4 text-[var(--text-secondary)] transition-transform shrink-0',
                        openMenu === 'list' && 'rotate-180',
                      )}
                      strokeWidth={1.75}
                    />
                  </button>
                </PopoverTrigger>

                <PopoverContent
                  side="top"
                  align="end"
                  sideOffset={4}
                  collisionPadding={12}
                  role="menu"
                  onOpenAutoFocus={(e) => e.preventDefault()}
                  onCloseAutoFocus={(e) => e.preventDefault()}
                  className="w-fit min-w-[112px] max-w-[calc(100vw-24px)] p-1"
                >
                  <div className="max-h-48 overflow-y-auto space-y-0.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setListId('default');
                        setOpenMenu(null);
                      }}
                      className={cn(
                        'w-full min-h-[40px] h-10 flex items-center justify-between gap-2 px-3 rounded-xl text-sm whitespace-nowrap cursor-pointer transition-colors',
                        listId === 'default'
                          ? 'bg-foreground/10 text-foreground font-semibold'
                          : 'text-foreground/85 hover:bg-foreground/10 hover:text-foreground',
                      )}
                    >
                      <span>{t('listDefault')}</span>
                      {listId === 'default' ? (
                        <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                      ) : null}
                    </button>

                    {customLists.map((lst) => (
                      <button
                        key={lst.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setListId(lst.id);
                          setOpenMenu(null);
                        }}
                        className={cn(
                          'w-full min-h-[40px] h-10 flex items-center justify-between gap-2 px-3 rounded-xl text-sm whitespace-nowrap cursor-pointer transition-colors',
                          listId === lst.id
                            ? 'bg-foreground/10 text-foreground font-semibold'
                            : 'text-foreground/85 hover:bg-foreground/10 hover:text-foreground',
                        )}
                      >
                        <span className="truncate max-w-[200px]">{lst.name}</span>
                        {listId === lst.id ? (
                          <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                        ) : null}
                      </button>
                    ))}
                  </div>

                  <div className="my-1 border-t border-[var(--border-subtle)]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenu(null);
                      setDraftListName('');
                      setCreateListOpen(true);
                    }}
                    className="w-full min-h-[40px] h-10 flex items-center justify-between gap-2 px-3 rounded-xl text-sm font-medium whitespace-nowrap text-foreground hover:bg-foreground/10 cursor-pointer transition-colors"
                  >
                    <span className="inline-flex items-center gap-2">
                      <FolderPlus className="w-4 h-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                      <span>{t('createListOption')}</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                  </button>
                </PopoverContent>
              </Popover>
            </div>

            {/* Lượng tăng */}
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
                  className={cn(
                    TOUCH_PAD,
                    'w-40 h-9 px-3.5 shrink-0 inline-flex items-center justify-between gap-2 text-xs sm:text-[13px] font-medium text-[var(--text-primary)] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)] cursor-pointer transition-colors',
                  )}
                >
                  <span className="tabular-nums truncate">
                    {stepAmount} {displayHabitUnit(unit, unitPlural, stepAmount, lang)}
                  </span>
                  <ChevronRight
                    className="w-4 h-4 text-[var(--text-muted)] shrink-0 group-hover:text-[var(--text-primary)] transition-colors"
                    strokeWidth={1.75}
                  />
                </button>
              </div>
            ) : null}

            {/* Cài đặt bộ hẹn giờ */}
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
                  className={cn(
                    TOUCH_PAD,
                    'w-40 h-9 px-3.5 shrink-0 inline-flex items-center justify-between gap-2 text-xs sm:text-[13px] font-medium text-[var(--text-primary)] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)] cursor-pointer transition-colors',
                  )}
                >
                  <span className="truncate">{timerSettingsSummary}</span>
                  <ChevronRight
                    className="w-4 h-4 text-[var(--text-muted)] shrink-0 group-hover:text-[var(--text-primary)] transition-colors"
                    strokeWidth={1.75}
                  />
                </button>
              </div>
            ) : null}

            {/* Nhóm hiển thị */}
            <div className="space-y-2 pt-1">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {t('groupLabel')}
              </div>
              <SegmentedControl
                value={section}
                onValueChange={setSection}
                options={[
                  { value: 'daily', label: t('dailySection') },
                  { value: 'other', label: t('otherSection') },
                ]}
              />
            </div>
          </div>
        ) : null}
      </section>

      {/* Layer-2 Sub-Modal: Đơn vị tùy chỉnh */}
      <AppSheet
        open={customUnitOpen}
        onClose={() => setCustomUnitOpen(false)}
        size="compact"
        title={t('customUnitTitle')}
        maxWidthClass="max-w-sm"
        primaryAction={{
          label: t('save'),
          disabled: !draftSingular.trim(),
          onClick: () => {
            const s = draftSingular.trim();
            const p = draftPlural.trim();
            if (!s) return;
            handleSelectUnit(s, p && p !== s ? p : '');
            setCustomUnitOpen(false);
          },
        }}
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

            <IconButton
              variant="surface-elevated"
              size="md"
              onClick={() => setDraftPlural(draftSingular)}
              title={t('customUnitPlural')}
              aria-label={t('customUnitPlural')}
              className="h-9 w-9 text-[var(--text-secondary)]"
            >
              <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
            </IconButton>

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
        </div>
      </AppSheet>

      {/* Layer-2 Sub-Modal: Chu kỳ tùy chỉnh */}
      <AppSheet
        open={customPeriodOpen}
        onClose={() => setCustomPeriodOpen(false)}
        size="compact"
        title={t('customPeriodTitle')}
        maxWidthClass="max-w-sm"
        primaryAction={{
          label: t('applyBtn'),
          onClick: () => {
            const safeDays = Math.max(2, Math.min(365, Math.round(Number(draftPeriodDays) || 2)));
            setCustomPeriodDays(safeDays);
            setGoalPeriod('custom');
            setCustomPeriodOpen(false);
          },
        }}
      >
        <div className="space-y-2">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            {t('customPeriodInterval')}
          </label>
          <div className="flex items-center justify-center gap-2">
            <IconButton
              variant="surface-elevated"
              size="md"
              onClick={() =>
                setDraftPeriodDays(String(Math.max(2, (Number(draftPeriodDays) || 2) - 1)))
              }
              aria-label="-1"
            >
              <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
            </IconButton>
            <input
              type="number"
              inputMode="numeric"
              min={2}
              max={365}
              value={draftPeriodDays}
              onChange={(e) => setDraftPeriodDays(e.target.value)}
              className="no-spinner w-20 h-10 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-center text-base font-bold tabular-nums focus:outline-none"
            />
            <IconButton
              variant="surface-elevated"
              size="md"
              onClick={() =>
                setDraftPeriodDays(String(Math.min(365, (Number(draftPeriodDays) || 2) + 1)))
              }
              aria-label="+1"
            >
              <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
            </IconButton>
          </div>
        </div>
      </AppSheet>

      {/* Layer-2 Sub-Modal: Xem lịch lời nhắc */}
      <AppSheet
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        size="compact"
        title={t('reminderScheduleTitle')}
        maxWidthClass="max-w-sm"
      >
        {sortedReminders.length === 0 ? (
          <EmptyState compact description={t('reminderScheduleEmpty')} />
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
                  label={t('remindersSectionTitle')}
                />
              </div>
            ))}
          </div>
        )}
      </AppSheet>

      {/* Layer-2 Sub-Modal: Thêm lời nhắc */}
      <AppSheet
        open={addReminderOpen}
        onClose={() => setAddReminderOpen(false)}
        size="compact"
        title={t('addReminderBtn')}
        maxWidthClass="max-w-sm"
        primaryAction={{
          label: t('save'),
          onClick: () => {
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
          },
        }}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[var(--text-secondary)] text-center">
              {t('reminderTimeLabel')}
            </div>
            <WheelPickerFrame className="bg-[var(--bg-surface-2)] p-3 flex items-center justify-center gap-3">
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
            </WheelPickerFrame>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              {t('reminderDaysLabel')}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {weekdays.map((d) => {
                const active = draftRemDays.includes(d.jsDay);
                return (
                  <Chip
                    key={d.jsDay}
                    size="sm"
                    variant={active ? 'selected' : 'default'}
                    onClick={() => toggleReminderDay(d.jsDay)}
                    aria-pressed={active}
                    className="w-full h-9 px-0 font-semibold"
                  >
                    {d.label}
                  </Chip>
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
        </div>
      </AppSheet>

      {/* Layer-2 Sub-Modal: Tạo danh sách */}
      <AppSheet
        open={createListOpen}
        onClose={() => setCreateListOpen(false)}
        size="compact"
        title={t('createListTitle')}
        maxWidthClass="max-w-sm"
        primaryAction={{
          label: t('save'),
          disabled: !draftListName.trim(),
          onClick: () => {
            const clean = draftListName.trim();
            if (!clean) return;
            void Promise.resolve(onCreateCustomList(clean)).then((created) => {
              setListId(created.id);
              setCreateListOpen(false);
            });
          },
        }}
      >
        <Input
          value={draftListName}
          onChange={(e) => setDraftListName(e.target.value)}
          placeholder={t('listNamePlaceholder')}
          autoFocus
          className="rounded-full"
        />
      </AppSheet>

      {/* Layer-2 Sub-Modal: Lượng tăng tùy chỉnh */}
      <AppSheet
        open={incrementOpen}
        onClose={() => setIncrementOpen(false)}
        size="compact"
        title={t('customIncrementTitle')}
        maxWidthClass="max-w-sm"
        primaryAction={{
          label: t('applyBtn'),
          onClick: () => {
            const next = Math.max(1, Math.min(9999, Math.round(Number(draftStep) || 1)));
            setStepAmount(next);
            setIncrementOpen(false);
          },
        }}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-center gap-3">
            <div className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] h-12 px-1 overflow-hidden">
              <button
                type="button"
                onClick={() => setDraftStep(String(Math.max(1, (Number(draftStep) || 1) - 1)))}
                aria-label="-1"
                className={cn(
                  TOUCH_PAD,
                  'w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors',
                )}
              >
                <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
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
                className={cn(
                  TOUCH_PAD,
                  'w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors',
                )}
              >
                <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
            <span className="text-sm font-medium text-[var(--text-secondary)]">
              {displayHabitUnit(unit, unitPlural, Number(draftStep) || 1, lang)}
            </span>
          </div>

          <p className="text-xs text-[var(--text-secondary)] text-center leading-relaxed">
            {t('customIncrementHint')}
          </p>
        </div>
      </AppSheet>

      {/* Layer-2 Sub-Modal: Cài đặt bộ hẹn giờ */}
      <AppSheet
        open={timerSettingsOpen}
        onClose={() => setTimerSettingsOpen(false)}
        size="compact"
        title={t('timerSettingsLabel')}
        maxWidthClass="max-w-sm"
        primaryAction={{
          label: t('applyBtn'),
          onClick: () => {
            const totalSec = Math.max(60, draftCdHour * 3600 + draftCdMinute * 60);
            setTimerDefaultMode(draftTimerMode);
            setTimerDefaultCountdownSeconds(totalSec);
            setTimerSettingsCustomized(true);
            setTimerSettingsOpen(false);
          },
        }}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <HelpLabel label={t('defaultTimerLabel')} helpText={t('helpTimerSettings')} />

            <Select
              value={draftTimerMode}
              onValueChange={(v) => setDraftTimerMode(v as 'stopwatch' | 'countdown')}
            >
              <SelectTrigger
                className="w-36 bg-[var(--bg-surface-2)] shrink-0"
                aria-label={t('defaultTimerLabel')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="stopwatch">{t('timerStopwatchTab')}</SelectItem>
                <SelectItem value="countdown">{t('timerCountdownTab')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
            <div className="text-xs font-medium text-[var(--text-secondary)] text-center">
              {t('defaultCountdownLabel')}
            </div>

            <WheelPickerFrame className="bg-[var(--bg-surface-2)] p-3 flex items-center justify-center gap-3">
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
            </WheelPickerFrame>
          </div>
        </div>
      </AppSheet>

      {/* Layer-2 Sub-Modal: Delete Confirmation */}
      <AppSheet
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        size="compact"
        title={t('detailDeleteHabit')}
        maxWidthClass="max-w-sm"
        primaryAction={
          editingHabit && onDelete
            ? {
                label: t('delete'),
                variant: 'danger',
                onClick: () => {
                  onDelete(editingHabit);
                  setConfirmDeleteOpen(false);
                  onClose();
                },
              }
            : undefined
        }
      >
        {editingHabit && onDelete ? (
          <p className="text-sm text-[var(--text-secondary)]">
            {t('detailDeleteConfirm', { name: editingHabit.name })}
          </p>
        ) : null}
      </AppSheet>
    </form>
  );
}

/**
 * Standalone AppSheet for editing (or directly opening) a single HabitForm step.
 */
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
  const { t } = useI18n();
  const submitRef = useRef<(() => void) | null>(null);
  const [formState, setFormState] = useState({ dirty: false, canSubmit: false });
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  return (
    <AppSheet
      open={open}
      onClose={onClose}
      size="form"
      title={editingHabit ? t('habitEditTitle') : t('habitCreateTitle')}
      maxWidthClass="max-w-2xl"
      dirty={formState.dirty}
      headerActions={
        editingHabit && onDelete ? (
          <IconButton
            variant="surface-elevated"
            size="sm"
            onClick={() => setConfirmDeleteOpen(true)}
            aria-label={t('detailDeleteHabit')}
            title={t('detailDeleteHabit')}
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.75} />
          </IconButton>
        ) : undefined
      }
      primaryAction={{
        label: editingHabit ? t('saveHabitBtn') : t('createHabitBtn'),
        disabled: !formState.canSubmit,
        onClick: () => submitRef.current?.(),
      }}
    >
      <HabitFormBody
        open={open}
        editingHabit={editingHabit}
        initialValues={initialValues}
        existingHabits={existingHabits}
        customLists={customLists}
        onCreateCustomList={onCreateCustomList}
        onClose={onClose}
        onSave={onSave}
        onOpenExistingHabit={onOpenExistingHabit}
        onDelete={onDelete}
        submitRef={submitRef}
        onFormStateChange={setFormState}
        confirmDeleteOpen={confirmDeleteOpen}
        onConfirmDeleteOpenChange={setConfirmDeleteOpen}
      />
    </AppSheet>
  );
}
