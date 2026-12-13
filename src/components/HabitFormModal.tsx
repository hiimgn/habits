import {
  useCallback,
  useEffect,
  useLayoutEffect,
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
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleCheck,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@/components/ui';
import {
  DEFAULT_QUIT_MILESTONE_IDS,
  QUIT_MILESTONES,
  formatDateKey,
  getWeekdayPickerOrder,
  isHoursUnit,
  isMinutesUnit,
  normalizeHabitGoalType,
  parseDateKey,
  splitHoursAndMinutes,
} from '@/lib/date';
import {
  clampCustomPeriodDays,
  findExistingJournalHabit,
  getTimerModeSummary,
} from '@/lib/habitForm';
import { displayHabitUnit, displayUnit, useI18n, type Lang } from '@/lib/i18n';
import { formatWeightKgValue, parseWeightInput } from '@/lib/measureRecords';
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
} from '@/lib/notifications';
import { cn, createId, findDuplicateHabit } from '@/lib/utils';
import type { HealthConnectAutoSource } from '@/integrations/types';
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
  onRestoreHabit?: (habit: Habit) => Promise<boolean> | boolean | void;
  onArchiveHabit?: (habit: Habit) => Promise<void> | void;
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
  closeIcon?: 'close' | 'back';
  editingHabit: Habit | null;
  initialValues?: HabitDraft | null;
  existingHabits?: Habit[];
  customLists: HabitList[];
  onCreateCustomList: (name: string) => Promise<HabitList> | HabitList;
  onClose: () => void;
  onSave: (values: HabitDraft, existingId?: string) => Promise<boolean> | boolean | void;
  onOpenExistingHabit?: (habit: Habit) => void;
  onRestoreHabit?: (habit: Habit) => Promise<boolean> | boolean | void;
  onArchiveHabit?: (habit: Habit) => Promise<void> | void;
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

/**
 * Shared width class for all right-column / value pills in HabitFormBody
 * so Loại theo dõi, Chu kỳ, Lượng tăng, Danh sách, and Bộ hẹn giờ align in one column.
 */
const FORM_VALUE_PILL_WIDTH_CLASS = 'w-[136px] shrink-0 whitespace-nowrap';
const FORM_SELECT_NO_TRUNCATE_CLASS =
  '[&>span]:!overflow-visible [&>span]:!whitespace-nowrap [&>span]:!text-clip';
const TRACKING_TYPE_PILL_WIDTH_CLASS = 'w-[136px] shrink-0 whitespace-nowrap';
const GOAL_STEPPER_WIDTH_CLASS = 'w-[140px] shrink-0';
const GOAL_PILL_CLASS = 'min-w-[132px] min-h-[44px] h-11 shrink-0 whitespace-nowrap';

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
    <div className="flex items-center gap-1.5 flex-nowrap min-w-0">
      <span className="text-[13px] font-medium text-[var(--text-primary)] whitespace-nowrap">
        {label}
      </span>
      {optionalHint ? (
        <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
          {optionalHint}
        </span>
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
  onRestoreHabit,
  onArchiveHabit,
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
  const [nameLimitHintOpen, setNameLimitHintOpen] = useState(false);
  const nameLimitTimerRef = useRef<number | null>(null);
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
  const [healthAutoSource, setHealthAutoSource] = useState<HealthConnectAutoSource>('none');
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
  const [weightGoalEnabled, setWeightGoalEnabled] = useState(false);
  const [weightGoalInput, setWeightGoalInput] = useState('');
  const [nowCheckMs, setNowCheckMs] = useState(() => Date.now());
  const baselineSnapshotRef = useRef<string | null>(null);
  const goalTypeRowRef = useRef<HTMLDivElement | null>(null);
  const goalTypeLabelRef = useRef<HTMLDivElement | null>(null);
  const goalTypeSegRef = useRef<HTMLDivElement | null>(null);
  const goalTypeSegNaturalWRef = useRef<number>(0);
  const [goalTypeWrapped, setGoalTypeWrapped] = useState(false);

  // Accordion open states
  const [remindersOpen, setRemindersOpen] = useState(true);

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
  const [inlinePeriodDaysInput, setInlinePeriodDaysInput] = useState('2');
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

  const triggerNameLimitHint = useCallback(() => {
    setNameLimitHintOpen(true);
    if (nameLimitTimerRef.current !== null) {
      window.clearTimeout(nameLimitTimerRef.current);
    }
    nameLimitTimerRef.current = window.setTimeout(() => {
      setNameLimitHintOpen(false);
      nameLimitTimerRef.current = null;
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (nameLimitTimerRef.current !== null) {
        window.clearTimeout(nameLimitTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setNameLimitHintOpen(false);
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
      const initGoalType = normalizeHabitGoalType(editingHabit.goalType);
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
      const initWeightGoalEnabled = Boolean(editingHabit.weightGoalEnabled);
      const initWeightGoalInput =
        editingHabit.weightGoalKg !== null &&
        editingHabit.weightGoalKg !== undefined &&
        Number.isFinite(editingHabit.weightGoalKg)
          ? formatWeightKgValue(editingHabit.weightGoalKg)
          : '';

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
      setInlinePeriodDaysInput(String(initCustomPeriodDays));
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
      setWeightGoalEnabled(initWeightGoalEnabled);
      setWeightGoalInput(initWeightGoalInput);
      const initHealthAutoSource: HealthConnectAutoSource =
        editingHabit.healthAutoSource ?? 'none';
      setHealthAutoSource(initHealthAutoSource);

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
        weightGoalEnabled: initWeightGoalEnabled,
        weightGoalInput: initWeightGoalInput,
        healthAutoSource: initHealthAutoSource,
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
      const initGoalType = normalizeHabitGoalType(initialValues.goalType);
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
      const initWeightGoalEnabled = Boolean(initialValues.weightGoalEnabled);
      const initWeightGoalInput =
        initialValues.weightGoalKg !== null &&
        initialValues.weightGoalKg !== undefined &&
        Number.isFinite(initialValues.weightGoalKg)
          ? formatWeightKgValue(initialValues.weightGoalKg)
          : '';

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
      setInlinePeriodDaysInput(String(initCustomPeriodDays));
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
      setWeightGoalEnabled(initWeightGoalEnabled);
      setWeightGoalInput(initWeightGoalInput);
      const initHealthAutoSource: HealthConnectAutoSource =
        initialValues.healthAutoSource ?? 'none';
      setHealthAutoSource(initHealthAutoSource);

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
        weightGoalEnabled: initWeightGoalEnabled,
        weightGoalInput: initWeightGoalInput,
        healthAutoSource: initHealthAutoSource,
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
      setInlinePeriodDaysInput('2');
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
      setWeightGoalEnabled(false);
      setWeightGoalInput('');
      setHealthAutoSource('none');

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
        weightGoalEnabled: false,
        weightGoalInput: '',
        healthAutoSource: 'none',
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
        setWeightGoalEnabled(false);
        setWeightGoalInput('');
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
          setTarget('100');
          setUnit('');
          setSection('other');
          setGoalPeriod('day');
        } else if (nextType === 'weight') {
          setTarget('0');
          setUnit('kg');
          setSection('other');
          setGoalPeriod('day');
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
  const duplicateJournalHabit = useMemo(
    () =>
      type === 'journal'
        ? findExistingJournalHabit(existingHabits, editingHabit?.id)
        : undefined,
    [type, existingHabits, editingHabit?.id],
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
        weightGoalEnabled,
        weightGoalInput,
        healthAutoSource,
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
      weightGoalEnabled,
      weightGoalInput,
      healthAutoSource,
    ],
  );

  const isDirty = Boolean(
    open && baselineSnapshotRef.current !== null && currentSnapshot !== baselineSnapshotRef.current,
  );
  const isTargetBased = type === 'count' || type === 'timer' || type === 'journal';

  useLayoutEffect(() => {
    goalTypeSegNaturalWRef.current = 0;
    setGoalTypeWrapped(false);
  }, [lang, open, isTargetBased]);

  useLayoutEffect(() => {
    if (!open || !isTargetBased) return;
    const rowEl = goalTypeRowRef.current;
    const labelEl = goalTypeLabelRef.current;
    const segEl = goalTypeSegRef.current;
    if (!rowEl || !labelEl || !segEl) return;

    const evaluateWrap = () => {
      const rowW = rowEl.clientWidth;
      const labelW = labelEl.offsetWidth;
      if (!goalTypeWrapped || goalTypeSegNaturalWRef.current === 0) {
        goalTypeSegNaturalWRef.current = segEl.offsetWidth;
      }
      const naturalSegW = goalTypeSegNaturalWRef.current || segEl.offsetWidth;
      if (rowW <= 0 || naturalSegW <= 0) return;
      const needed = labelW + 12 + naturalSegW;
      const shouldWrap = rowW < needed;
      setGoalTypeWrapped((prev) => (prev === shouldWrap ? prev : shouldWrap));
    };

    evaluateWrap();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(evaluateWrap);
    observer.observe(rowEl);
    observer.observe(labelEl);
    return () => observer.disconnect();
  }, [open, isTargetBased, lang, goalTypeWrapped]);
  const isHoursSelected = isHoursUnit(unit);
  const rawTargetTrimmed = target.trim();
  const rawTargetNum = Number(target);
  const rawMinsNum = Number(targetMinutes);
  const parsedMinutes = Math.max(0, Math.min(59, Math.round(rawMinsNum || 0)));
  const parsedTarget = isHoursSelected
    ? Math.max(0, Math.min(9999, Math.round(rawTargetNum || 0)))
    : Math.max(goalType === 'negative' ? 0 : 1, Math.min(99999, Math.round(rawTargetNum || 0)));
  const minMinutesForHours = goalType === 'positive' && parsedTarget === 0 ? 1 : 0;
  const effectiveMinutes = isHoursSelected ? Math.max(minMinutesForHours, parsedMinutes) : 0;
  const isGoalTargetValid = !isTargetBased
    ? true
    : isHoursSelected
      ? (rawTargetTrimmed !== '' || targetMinutes.trim() !== '') &&
        Number.isFinite(rawTargetNum) &&
        Number.isFinite(rawMinsNum) &&
        Math.round(rawTargetNum || 0) >= 0 &&
        Math.round(rawMinsNum || 0) >= 0 &&
        (goalType === 'negative' ||
          Math.round(rawTargetNum || 0) * 60 + Math.round(rawMinsNum || 0) >= 1)
      : rawTargetTrimmed !== '' &&
        Number.isFinite(rawTargetNum) &&
        Math.round(rawTargetNum) >= (goalType === 'negative' ? 0 : 1);
  const parsedWeightGoal = useMemo(() => parseWeightInput(weightGoalInput), [weightGoalInput]);
  const isWeightGoalValid =
    type !== 'weight' || !weightGoalEnabled ? true : parsedWeightGoal.ok;
  const weightGoalErrorText =
    type === 'weight' &&
    weightGoalEnabled &&
    !parsedWeightGoal.ok &&
    parsedWeightGoal.reason !== 'empty'
      ? t('weightRangeError')
      : null;

  const canSubmit = Boolean(
    name.trim() &&
      !duplicateHabit &&
      !duplicateJournalHabit &&
      !isQuitStartFuture &&
      isGoalTargetValid &&
      isWeightGoalValid,
  );
  const unitDisplay = displayHabitUnit(unit, unitPlural, parsedTarget, lang);
  const trackingMeta = getTrackingMeta(type, t);
  const weekdays = getWeekdayPickerOrder(lang);

  const executeSave = useCallback(async () => {
    const trimmed = name.trim();
    if (
      !trimmed ||
      duplicateHabit ||
      duplicateJournalHabit ||
      isQuitStartFuture ||
      !isGoalTargetValid ||
      !isWeightGoalValid
    ) {
      return;
    }

    let finalUnit =
      unit.trim() || (type === 'timer' ? t('unitOptionMinutes') : t('unitOptionTimes'));
    let finalTarget: number;
    if (isHoursUnit(finalUnit)) {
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
      finalTarget = 100;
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

    const hasPeriodSetting = isTargetBased || type === 'weight' || type === 'mood';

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
        goalPeriod: hasPeriodSetting ? goalPeriod : 'day',
        customPeriodDays:
          hasPeriodSetting && goalPeriod === 'custom'
            ? Math.max(2, customPeriodDays)
            : undefined,
        description: description.trim() || undefined,
        listId: listId || 'default',
        stepAmount: Math.max(1, stepAmount),
        timerDefaultMode,
        timerDefaultCountdownSeconds: syncedCountdownSeconds,
        reminders,
        quitStartedAt: type === 'quit' ? quitStartIso : undefined,
        quitMilestonesEnabled: type === 'quit' ? quitMilestonesEnabled : undefined,
        quitMilestones: type === 'quit' ? quitMilestones : undefined,
        weightGoalEnabled: type === 'weight' ? weightGoalEnabled : undefined,
        weightGoalKg:
          type === 'weight'
            ? weightGoalEnabled && parsedWeightGoal.ok
              ? parsedWeightGoal.value
              : null
            : undefined,
        moodFactors: type === 'mood' ? editingHabit?.moodFactors : undefined,
        healthAutoSource:
          type === 'count' || type === 'timer'
            ? healthAutoSource === 'none'
              ? undefined
              : healthAutoSource
            : undefined,
      },
      editingHabit?.id,
    );
    if (result === false) return;
    onClose();
  }, [
    name,
    duplicateHabit,
    duplicateJournalHabit,
    isQuitStartFuture,
    isGoalTargetValid,
    isWeightGoalValid,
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
    weightGoalEnabled,
    parsedWeightGoal,
    healthAutoSource,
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
  const timerSettingsSummary = getTimerModeSummary(timerDefaultMode, lang);

  const matchedUnitPreset =
    unitPresets.find((u) => u.toLowerCase() === unit.trim().toLowerCase()) ?? unit;

  const sortedReminders = [...reminders].sort(
    (a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute),
  );

  const listRow = (
    <div className="grid grid-cols-[minmax(0,1fr)_136px] items-center gap-3">
      <div className="min-w-0 py-1">
        <HelpLabel label={t('listLabel')} helpText={t('helpList')} />
      </div>

      <Select
        value={listId}
        onValueChange={(val) => {
          if (val === '__create_list__') {
            setDraftListName('');
            setCreateListOpen(true);
            return;
          }
          setListId(val);
        }}
      >
        <SelectTrigger
          aria-label={t('listLabel')}
          className={cn(
            FORM_VALUE_PILL_WIDTH_CLASS,
            'min-h-[40px] h-10 px-3 bg-[var(--bg-surface-2)]',
          )}
        >
          <SelectValue>{selectedListLabel}</SelectValue>
        </SelectTrigger>
        <SelectContent align="end">
          <SelectItem value="default">{t('listDefault')}</SelectItem>
          {customLists.map((lst) => (
            <SelectItem key={lst.id} value={lst.id}>
              {lst.name}
            </SelectItem>
          ))}
          <SelectItem value="__create_list__">{t('createListOption')}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );

  const healthAutoOptions: Array<{ value: HealthConnectAutoSource; label: string }> = [
    { value: 'none', label: t('hcSourceNone') },
    { value: 'workout_any', label: t('hcSourceWorkoutAny') },
    { value: 'workout_strength', label: t('hcSourceWorkoutStrength') },
    { value: 'workout_running', label: t('hcSourceWorkoutRunning') },
    { value: 'steps', label: t('hcSourceSteps') },
    { value: 'calories', label: t('hcSourceCalories') },
    { value: 'distance', label: t('hcSourceDistance') },
    { value: 'sleep', label: t('hcSourceSleep') },
  ];

  const selectedHealthAutoLabel =
    healthAutoOptions.find((opt) => opt.value === healthAutoSource)?.label ?? t('hcSourceNone');

  const healthAutoRow = (
    <div className="grid grid-cols-[minmax(0,1fr)_136px] items-center gap-3">
      <div className="min-w-0 py-1">
        <HelpLabel label={t('hcHabitAutoTitle')} helpText={t('hcHabitAutoHelp')} />
      </div>

      <Select
        value={healthAutoSource}
        onValueChange={(val) => setHealthAutoSource(val as HealthConnectAutoSource)}
      >
        <SelectTrigger
          aria-label={t('hcHabitAutoTitle')}
          className={cn(
            FORM_VALUE_PILL_WIDTH_CLASS,
            'min-h-[40px] h-10 px-3 bg-[var(--bg-surface-2)]',
          )}
        >
          <SelectValue>{selectedHealthAutoLabel}</SelectValue>
        </SelectTrigger>
        <SelectContent align="end">
          {healthAutoOptions.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  const renderRemindersSection = (withTopDivider: boolean) => (
    <section
      className={cn(
        'space-y-3',
        withTopDivider && 'pt-2 border-t border-[var(--border-subtle)]',
      )}
    >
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
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void executeSave();
      }}
      className="space-y-5 pb-8"
    >
      {/* 1. Tên (tối đa 30 ký tự) */}
      <div className="space-y-2">
        <HelpLabel label={t('habitNameLabel')} helpText={t('helpName')} />
        <div className="relative">
          <Input
            value={name}
            maxLength={30}
            onChange={(e) => {
              const next = e.target.value.slice(0, 30);
              if (next.length >= 30 && name.length < 30) {
                triggerNameLimitHint();
              }
              setName(next);
            }}
            onBeforeInput={(e) => {
              const input = e.currentTarget;
              const selCollapsed = input.selectionStart === input.selectionEnd;
              const data = (e as unknown as InputEvent).data;
              if (data && name.length >= 30 && selCollapsed) {
                triggerNameLimitHint();
              }
            }}
            onPaste={(e) => {
              const input = e.currentTarget;
              const pasted = e.clipboardData?.getData('text') || '';
              const selectedLen = (input.selectionEnd ?? 0) - (input.selectionStart ?? 0);
              if (name.length - selectedLen + pasted.length >= 30) {
                triggerNameLimitHint();
              }
            }}
            placeholder={t('habitNamePlaceholder')}
            required
            autoFocus={!editingHabit}
            className={cn(
              'h-11 rounded-full bg-[var(--bg-inset)] pr-10 text-sm',
              duplicateHabit &&
                'border-[var(--destructive)] focus-visible:border-[var(--destructive)]',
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

        {nameLimitHintOpen ? (
          <div
            role="status"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--card)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] shadow-sm"
          >
            <span>{t('habitNameMax30Toast')}</span>
          </div>
        ) : null}

        {duplicateHabit ? (
          duplicateHabit.archived ? (
            <div className="rounded-2xl bg-[var(--bg-surface-2)] pl-3.5 pr-1.5 py-1.5 flex items-center justify-between gap-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--destructive)] min-w-0">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span className="truncate">{t('formDuplicateArchivedError')}</span>
              </span>
              {onRestoreHabit ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const ok = await onRestoreHabit(duplicateHabit);
                    if (ok !== false) {
                      onClose();
                    }
                  }}
                  className="shrink-0 h-8 px-3 text-[11px]"
                >
                  {t('archivedRestoreBtn')}
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-1 text-xs font-medium text-[var(--destructive)]">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>{t('formDuplicateActiveError')}</span>
            </div>
          )
        ) : null}
      </div>

      {/* 2. Mô tả (ngay dưới Tên) */}
      <div className="space-y-2">
        <HelpLabel label={t('descriptionLabel')} helpText={t('helpDescription')} />
        <Input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t('optionalPlain')}
          className="h-11 rounded-full bg-[var(--bg-inset)] text-sm"
        />
      </div>

      {/* 3. Loại theo dõi */}
      <div className="space-y-2">
        <div className="grid grid-cols-[minmax(0,1fr)_136px] items-center gap-3">
          <div className="min-w-0">
            <HelpLabel label={t('trackingTypeLabel')} helpText={t('helpTrackingType')} />
          </div>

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
                    TRACKING_TYPE_PILL_WIDTH_CLASS,
                    'h-10 px-3 inline-flex items-center justify-between gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs sm:text-[13px] font-medium text-[var(--text-muted)] opacity-70 cursor-not-allowed transition-colors',
                  )}
                >
                  <span className="flex items-center gap-1.5 min-w-0 text-left">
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
                TRACKING_TYPE_PILL_WIDTH_CLASS,
                'h-10 px-3 inline-flex items-center justify-between gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs sm:text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors',
              )}
            >
              <span className="flex items-center gap-1.5 min-w-0 text-left">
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

        {duplicateJournalHabit ? (
          duplicateJournalHabit.archived ? (
            <div className="rounded-2xl bg-[var(--bg-surface-2)] pl-3.5 pr-1.5 py-1.5 flex items-center justify-between gap-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--destructive)] min-w-0">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span className="truncate">{t('singleJournalArchivedError')}</span>
              </span>
              {onRestoreHabit ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const ok = await onRestoreHabit(duplicateJournalHabit);
                    if (ok !== false) {
                      onClose();
                    }
                  }}
                  className="shrink-0 h-8 px-3 text-[11px]"
                >
                  {t('archivedRestoreBtn')}
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-1 text-xs font-medium text-[var(--destructive)]">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>{t('singleJournalActiveError')}</span>
            </div>
          )
        ) : null}
      </div>

      {/* 4. Goal Configuration (for target-based habits: count, timer, journal) */}
      {isTargetBased ? (
        <div className="space-y-4">
          {/* Loại mục tiêu */}
          <div
            ref={goalTypeRowRef}
            className={cn(
              'flex gap-x-3 gap-y-2',
              goalTypeWrapped
                ? 'flex-col items-stretch'
                : 'flex-row items-center justify-between',
            )}
          >
            <div ref={goalTypeLabelRef} className="shrink-0 self-start sm:self-auto">
              <HelpLabel label={t('goalTypeLabel')} helpText={t('helpGoalType')} />
            </div>

            <div
              ref={goalTypeSegRef}
              className={cn(goalTypeWrapped ? 'w-full' : 'shrink-0 ml-auto')}
            >
              <SegmentedControl
                value={goalType}
                onValueChange={(nextGoalType) => {
                  setGoalType(nextGoalType);
                  if (nextGoalType === 'positive') {
                    if (isHoursSelected) {
                      const h = Math.round(Number(target) || 0);
                      const m = Math.round(Number(targetMinutes) || 0);
                      if (h <= 0 && m <= 0) {
                        setTargetMinutes('1');
                      }
                    } else if (!target.trim() || (Number(target) || 0) < 1) {
                      setTarget('1');
                    }
                  }
                }}
                fullWidth={goalTypeWrapped}
                className={cn('h-10 p-[3px] max-w-full', goalTypeWrapped && 'w-full')}
                itemClassName="h-[32px] px-3.5 text-[13px]"
                options={[
                  { value: 'positive', label: t('goalPositive') },
                  { value: 'negative', label: t('goalNegative') },
                ]}
              />
            </div>
          </div>

          {/* Target Value + Unit + Period (1 level solid shadcn container) */}
          <div className="space-y-3">
              <div className="rounded-2xl bg-[var(--bg-surface-2)] p-3.5 flex flex-col">
                <div className="text-xs font-medium text-[var(--text-secondary)] text-center mb-3">
                  {goalType === 'negative' ? t('goalAtMost') : t('goalAtLeast')}
                </div>

                <div className="grid grid-cols-[140px_minmax(132px,auto)] items-center justify-center gap-2.5">
                  {/* Value Stepper */}
                  <div
                    className={cn(
                      GOAL_STEPPER_WIDTH_CLASS,
                      'inline-flex items-center justify-between rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] h-11 px-1 overflow-hidden',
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
                      className="flex-1 min-w-0 h-full bg-transparent text-center text-base font-bold tabular-nums text-[var(--text-primary)] focus:outline-none"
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

                  {/* Shadcn Select pill for Unit */}
                  <Select
                    value={matchedUnitPreset}
                    onValueChange={(val) => {
                      if (val === '__custom_unit__') {
                        setDraftSingular(unit);
                        setDraftPlural(unitPlural || unit);
                        setCustomUnitOpen(true);
                        return;
                      }
                      handleSelectUnit(val, '');
                    }}
                  >
                    <SelectTrigger
                      centered
                      aria-label={t('unitLabel')}
                      className={cn(
                        GOAL_PILL_CLASS,
                        FORM_SELECT_NO_TRUNCATE_CLASS,
                        'w-full bg-[var(--bg-surface)]',
                      )}
                    >
                      <SelectValue>{unitDisplay}</SelectValue>
                    </SelectTrigger>
                    <SelectContent align="end">
                      {unitPresets.map((u) => (
                        <SelectItem key={u} value={u}>
                          {u}
                        </SelectItem>
                      ))}
                      <SelectItem value="__custom_unit__">{t('unitOptionCustom')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Additional Minutes row when unit is hours (smooth 150ms collapsible reveal) */}
                <div
                  aria-hidden={!isHoursSelected}
                  className={cn(
                    'grid transition-[grid-template-rows,opacity] duration-150 ease-out motion-reduce:transition-none',
                    isHoursSelected
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'grid-rows-[0fr] opacity-0 pointer-events-none',
                  )}
                >
                  <div className="overflow-hidden">
                    <div className="pt-3 flex flex-col gap-3">
                      <div className="text-xs font-medium text-[var(--text-muted)] text-center">
                        {t('goalAndConnector')}
                      </div>

                      <div className="grid grid-cols-[140px_minmax(132px,auto)] items-center justify-center gap-2.5">
                        <div
                          className={cn(
                            GOAL_STEPPER_WIDTH_CLASS,
                            'inline-flex items-center justify-between rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] h-11 px-1 overflow-hidden',
                          )}
                        >
                          <button
                            type="button"
                            tabIndex={isHoursSelected ? undefined : -1}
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
                            tabIndex={isHoursSelected ? undefined : -1}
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
                            className="flex-1 min-w-0 h-full bg-transparent text-center text-base font-bold tabular-nums text-[var(--text-primary)] focus:outline-none"
                          />
                          <button
                            type="button"
                            tabIndex={isHoursSelected ? undefined : -1}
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

                        <div
                          className={cn(
                            GOAL_PILL_CLASS,
                            'w-full rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 flex items-center justify-center text-[13px] font-medium text-[var(--text-primary)] select-none',
                          )}
                        >
                          <span className="whitespace-nowrap text-center">
                            {t('unitOptionMinutes')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* mỗi + Shadcn Select pill for Period */}
                <div className="text-xs font-medium text-[var(--text-muted)] text-center mt-3">
                  {t('goalPerConnector')}
                </div>

                <div className="flex justify-center mt-3">
                  <Select
                    value={goalPeriod}
                    onValueChange={(val) => {
                      if (val === '__custom_period__') {
                        setDraftPeriodDays(String(Math.max(2, customPeriodDays)));
                        setCustomPeriodOpen(true);
                        return;
                      }
                      setGoalPeriod(val as HabitGoalPeriod);
                    }}
                  >
                    <SelectTrigger
                      centered
                      aria-label={t('goalPerConnector')}
                      className={cn(
                        GOAL_PILL_CLASS,
                        FORM_SELECT_NO_TRUNCATE_CLASS,
                        'w-fit bg-[var(--bg-surface)]',
                      )}
                    >
                      <SelectValue>{periodLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent align="center">
                      <SelectItem value="day">{t('goalPeriodDay')}</SelectItem>
                      <SelectItem value="week">{t('goalPeriodWeek')}</SelectItem>
                      <SelectItem value="month">{t('goalPeriodMonth')}</SelectItem>
                      <SelectItem value="year">{t('goalPeriodYear')}</SelectItem>
                      {goalPeriod === 'custom' ? (
                        <SelectItem value="custom">{periodLabel}</SelectItem>
                      ) : null}
                      <SelectItem value="__custom_period__">{t('goalPeriodCustom')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Day schedule RadioCards kept at form level (1 card level, zero nesting) */}
              {goalPeriod === 'day' ? (
                <div className="w-full space-y-2" role="radiogroup">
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

      {/* 4a-tail: Lượng tăng → Danh sách → Bộ hẹn giờ → Lời nhắc (for target-based habits) */}
      {isTargetBased ? (
        <>
          <div className="space-y-4">
            {/* Lượng tăng */}
            <div className="grid grid-cols-[minmax(0,1fr)_136px] items-center gap-3">
              <div
                onClick={() => {
                  setDraftStep(String(stepAmount));
                  setIncrementOpen(true);
                }}
                className="min-w-0 py-1 text-left cursor-pointer group"
              >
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
                  FORM_VALUE_PILL_WIDTH_CLASS,
                  'h-10 px-3 inline-flex items-center justify-between gap-1.5 text-xs sm:text-[13px] font-medium text-[var(--text-primary)] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)] cursor-pointer transition-colors group',
                )}
              >
                <span className="tabular-nums truncate flex-1 text-left">
                  {stepAmount} {displayHabitUnit(unit, unitPlural, stepAmount, lang)}
                </span>
                <ChevronRight
                  className="w-4 h-4 text-[var(--text-muted)] shrink-0 group-hover:text-[var(--text-primary)] transition-colors"
                  strokeWidth={1.75}
                />
              </button>
            </div>

            {/* Danh sách */}
            {listRow}

            {/* Tự động từ Health Connect (chỉ cho thói quen Số lượng & Hẹn giờ) */}
            {type === 'count' || type === 'timer' ? healthAutoRow : null}

            {/* Bộ hẹn giờ */}
            <div className="grid grid-cols-[minmax(0,1fr)_136px] items-center gap-3">
              <div
                onClick={() => {
                  setDraftTimerMode(timerDefaultMode);
                  setDraftCdHour(Math.floor(effectiveCountdownSeconds / 3600));
                  setDraftCdMinute(Math.floor((effectiveCountdownSeconds % 3600) / 60));
                  setCdEditingCol(null);
                  setTimerSettingsOpen(true);
                }}
                className="min-w-0 py-1 text-left cursor-pointer group"
              >
                <HelpLabel label={t('timerRowLabel')} helpText={t('helpTimerSettings')} />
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
                  FORM_VALUE_PILL_WIDTH_CLASS,
                  'h-10 px-3 inline-flex items-center justify-between gap-1.5 text-xs sm:text-[13px] font-medium text-[var(--text-primary)] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)] cursor-pointer transition-colors group',
                )}
              >
                <span className="truncate flex-1 text-left">{timerSettingsSummary}</span>
                <ChevronRight
                  className="w-4 h-4 text-[var(--text-muted)] shrink-0 group-hover:text-[var(--text-primary)] transition-colors"
                  strokeWidth={1.75}
                />
              </button>
            </div>
          </div>

          {renderRemindersSection(false)}
        </>
      ) : null}

      {/* 4b. Quit Configuration */}
      {type === 'quit' ? (
        <>
          <div className="space-y-4">
            <div className="space-y-2.5">
              <HelpLabel label={t('quitStartDateLabel')} helpText={t('helpQuitStartDate')} />

              <WheelPickerFrame className="bg-[var(--bg-surface-2)] p-3 space-y-2.5">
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
                  <div className="rounded-full border border-[var(--destructive)]/45 bg-[var(--destructive)]/12 px-3.5 py-2 flex items-center justify-center gap-2 text-xs font-medium text-[var(--destructive)]">
                    <AlertCircle
                      className="w-4 h-4 shrink-0 text-[var(--destructive)]"
                      strokeWidth={1.75}
                    />
                    <span>{t('quitStartFutureError')}</span>
                  </div>
                ) : null}
              </WheelPickerFrame>
            </div>

            {/* Thông báo cột mốc */}
            <div className="rounded-2xl bg-[var(--bg-surface-2)] p-3.5 space-y-3">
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
                <ChipScroller fadeSizePx={32} className="pt-0.5" innerClassName="gap-1.5 pr-3">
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

            {listRow}
          </div>

          {renderRemindersSection(false)}
        </>
      ) : null}

      {/* 4c. Weight & Mood: (chỉ Cân nặng: Mục tiêu) → Chu kỳ → Danh sách → Lời nhắc */}
      {type === 'weight' || type === 'mood' ? (
        <>
          <div className="space-y-4">
            {type === 'weight' ? (
              <div className="rounded-2xl bg-[var(--bg-surface-2)] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <HelpLabel label={t('weightGoalToggleLabel')} helpText={t('helpWeightGoal')} />
                  </div>
                  <Switch
                    checked={weightGoalEnabled}
                    onCheckedChange={setWeightGoalEnabled}
                    label={t('weightGoalToggleLabel')}
                  />
                </div>

                {weightGoalEnabled ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)] block">
                      {t('weightGoalInputLabel')}
                    </label>
                    <div
                      className={cn(
                        'flex items-center gap-2 rounded-full border bg-[var(--bg-surface)] h-11 px-4 transition-colors',
                        weightGoalErrorText
                          ? 'border-[var(--destructive)] focus-within:border-[var(--destructive)]'
                          : 'border-[var(--border-subtle)] focus-within:border-[var(--border-strong)]',
                      )}
                    >
                      <input
                        type="text"
                        inputMode="decimal"
                        value={weightGoalInput}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (/^[0-9.,]*$/.test(raw)) {
                            setWeightGoalInput(raw);
                          }
                        }}
                        placeholder="60.0"
                        aria-label={t('weightGoalInputLabel')}
                        aria-invalid={Boolean(weightGoalErrorText)}
                        className="flex-1 min-w-0 h-full bg-transparent text-sm font-semibold tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                      />
                      <span className="text-xs font-medium text-[var(--text-muted)] shrink-0 select-none">
                        kg
                      </span>
                    </div>
                    {weightGoalErrorText ? (
                      <p className="text-xs font-medium text-[var(--destructive)] px-1">
                        {weightGoalErrorText}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-3">
              <div className="grid grid-cols-[minmax(0,1fr)_136px] items-center gap-3">
                <div className="min-w-0 py-1">
                  <HelpLabel label={t('weightGoalPeriodLabel')} helpText={t('helpWeightGoalPeriod')} />
                </div>

                <Select
                  value={goalPeriod}
                  onValueChange={(val) => {
                    const nextPeriod = val as HabitGoalPeriod;
                    setGoalPeriod(nextPeriod);
                    if (nextPeriod === 'custom') {
                      const safe = clampCustomPeriodDays(customPeriodDays);
                      setCustomPeriodDays(safe);
                      setInlinePeriodDaysInput(String(safe));
                    }
                  }}
                >
                  <SelectTrigger
                    aria-label={t('weightGoalPeriodLabel')}
                    className={cn(
                      FORM_VALUE_PILL_WIDTH_CLASS,
                      'min-h-[40px] h-10 px-3 bg-[var(--bg-surface-2)]',
                    )}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent align="end">
                    <SelectItem value="day">{t('goalPeriodDay')}</SelectItem>
                    <SelectItem value="week">{t('goalPeriodWeek')}</SelectItem>
                    <SelectItem value="month">{t('goalPeriodMonth')}</SelectItem>
                    <SelectItem value="year">{t('goalPeriodYear')}</SelectItem>
                    <SelectItem value="custom">{t('goalPeriodCustom')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {goalPeriod === 'custom' ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                    {t('customPeriodEveryLabel')}
                  </span>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] h-11 px-1 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => {
                          const next = clampCustomPeriodDays(customPeriodDays - 1);
                          setCustomPeriodDays(next);
                          setInlinePeriodDaysInput(String(next));
                        }}
                        aria-label="-1"
                        className={cn(
                          TOUCH_PAD,
                          'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors',
                        )}
                      >
                        <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={2}
                        max={365}
                        value={inlinePeriodDaysInput}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setInlinePeriodDaysInput(raw);
                          const num = Number(raw);
                          if (raw.trim() !== '' && Number.isFinite(num) && num >= 2) {
                            setCustomPeriodDays(clampCustomPeriodDays(num));
                          }
                        }}
                        onBlur={() => {
                          const safe = clampCustomPeriodDays(inlinePeriodDaysInput);
                          setCustomPeriodDays(safe);
                          setInlinePeriodDaysInput(String(safe));
                        }}
                        aria-label={t('customPeriodInterval')}
                        className="w-12 h-full bg-transparent text-center text-base font-bold tabular-nums text-[var(--text-primary)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = clampCustomPeriodDays(customPeriodDays + 1);
                          setCustomPeriodDays(next);
                          setInlinePeriodDaysInput(String(next));
                        }}
                        aria-label="+1"
                        className={cn(
                          TOUCH_PAD,
                          'w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors',
                        )}
                      >
                        <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                    </div>
                    <span className="text-[13px] font-medium text-[var(--text-secondary)] whitespace-nowrap">
                      {t('customPeriodDaysUnit')}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>

            {listRow}
          </div>

          {renderRemindersSection(false)}
        </>
      ) : null}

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
              className="w-20 h-10 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-center text-base font-bold tabular-nums focus:outline-none"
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
            void getNotificationPermissionStatus().then((perm) => {
              if (perm === 'prompt') {
                void requestNotificationPermission();
              }
            });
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
                className="w-14 h-full bg-transparent text-center text-lg font-bold tabular-nums text-[var(--text-primary)] focus:outline-none"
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
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <HelpLabel label={t('defaultTimerLabel')} helpText={t('helpTimerSettings')} />
            </div>

            <Select
              value={draftTimerMode}
              onValueChange={(v) => setDraftTimerMode(v as 'stopwatch' | 'countdown')}
            >
              <SelectTrigger
                className={cn(
                  'w-fit min-w-[120px] shrink-0 whitespace-nowrap',
                  FORM_SELECT_NO_TRUNCATE_CLASS,
                  'min-h-[40px] h-10 px-3 bg-[var(--bg-surface-2)]',
                )}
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
          editingHabit && onDelete && (editingHabit.archived || !onArchiveHabit)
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
        footer={
          editingHabit && onDelete && !editingHabit.archived && onArchiveHabit ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  void onArchiveHabit(editingHabit);
                  setConfirmDeleteOpen(false);
                  onClose();
                }}
                className="min-h-[44px] h-11 px-4 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] active:scale-[0.98] transition-all cursor-pointer"
              >
                {t('archiveAction')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(editingHabit);
                  setConfirmDeleteOpen(false);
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
        {editingHabit && onDelete ? (
          <div className="space-y-2">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {t('detailDeleteConfirm', { name: editingHabit.name })}
            </p>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {t('detailDeleteWarning')}
            </p>
          </div>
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
  closeIcon = 'close',
  editingHabit,
  initialValues,
  existingHabits = [],
  customLists,
  onCreateCustomList,
  onClose,
  onSave,
  onOpenExistingHabit,
  onRestoreHabit,
  onArchiveHabit,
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
      closeIcon={closeIcon}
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
        label: editingHabit ? t('save') : t('createHabitBtn'),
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
        onRestoreHabit={onRestoreHabit}
        onArchiveHabit={onArchiveHabit}
        onDelete={onDelete}
        submitRef={submitRef}
        onFormStateChange={setFormState}
        confirmDeleteOpen={confirmDeleteOpen}
        onConfirmDeleteOpenChange={setConfirmDeleteOpen}
      />
    </AppSheet>
  );
}
