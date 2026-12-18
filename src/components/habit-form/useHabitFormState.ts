import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import {
  DEFAULT_QUIT_MILESTONE_IDS,
  formatDateKey,
  getWeekdayPickerOrder,
  isHoursUnit,
  isMinutesUnit,
  normalizeHabitGoalType,
  parseDateKey,
  splitHoursAndMinutes,
} from '@/lib/date';
import {
  findExistingJournalHabit,
  getTimerModeSummary,
} from '@/lib/habitForm';
import { displayHabitName, displayHabitUnit, displayUnit, useI18n } from '@/lib/i18n';
import { formatWeightKgValue, parseWeightInput } from '@/lib/measureRecords';
import { findDuplicateHabit } from '@/lib/utils';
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
import { getTrackingMeta } from './habitFormShared';

export interface UseHabitFormStateArgs {
  open: boolean;
  editingHabit: Habit | null;
  initialValues?: HabitDraft | null;
  existingHabits?: Habit[];
  customLists: HabitList[];
  onClose: () => void;
  onSave: (values: HabitDraft, existingId?: string) => Promise<boolean> | boolean | void;
  externalType?: HabitType;
  submitRef?: MutableRefObject<(() => void) | null>;
  onFormStateChange?: (state: { dirty: boolean; canSubmit: boolean }) => void;
  confirmDeleteOpen?: boolean;
  onConfirmDeleteOpenChange?: (open: boolean) => void;
}

export function useHabitFormState({
  open,
  editingHabit,
  initialValues,
  existingHabits = [],
  customLists,
  onClose,
  onSave,
  externalType,
  submitRef,
  onFormStateChange,
  confirmDeleteOpen: controlledConfirmDeleteOpen,
  onConfirmDeleteOpenChange,
}: UseHabitFormStateArgs) {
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

  // Sub-modals
  const [customUnitOpen, setCustomUnitOpen] = useState(false);
  const [customPeriodOpen, setCustomPeriodOpen] = useState(false);
  const [reminderEditorOpen, setReminderEditorOpen] = useState(false);
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [createListOpen, setCreateListOpen] = useState(false);
  const [incrementOpen, setIncrementOpen] = useState(false);
  const [timerSettingsOpen, setTimerSettingsOpen] = useState(false);
  const [internalConfirmDeleteOpen, setInternalConfirmDeleteOpen] = useState(false);

  const confirmDeleteOpen =
    controlledConfirmDeleteOpen !== undefined ? controlledConfirmDeleteOpen : internalConfirmDeleteOpen;
  const setConfirmDeleteOpen = useCallback(
    (next: boolean) => {
      if (onConfirmDeleteOpenChange) {
        onConfirmDeleteOpenChange(next);
      } else {
        setInternalConfirmDeleteOpen(next);
      }
    },
    [onConfirmDeleteOpenChange],
  );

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
    setReminderEditorOpen(false);
    setEditingReminderId(null);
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

      const editName = displayHabitName(editingHabit.name, lang);
      setName(editName);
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
        name: editName,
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

  const toggleReminderEnabled = (id: string, enabled: boolean) => {
    setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, enabled } : r)));
  };

  const deleteReminder = (id: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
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

  const openCustomUnitModal = () => {
    setDraftSingular(unit);
    setDraftPlural(unitPlural || unit);
    setCustomUnitOpen(true);
  };

  const openCustomPeriodModal = () => {
    setDraftPeriodDays(String(Math.max(2, customPeriodDays)));
    setCustomPeriodOpen(true);
  };

  const openCreateListModal = () => {
    setDraftListName('');
    setCreateListOpen(true);
  };

  const openAddReminderModal = () => {
    setEditingReminderId(null);
    setDraftRemHour(8);
    setDraftRemMinute(0);
    setDraftRemDays([0, 1, 2, 3, 4, 5, 6]);
    setDraftRemLabel('');
    setRemEditingCol(null);
    setReminderEditorOpen(true);
  };

  const openEditReminderModal = (rem: HabitReminder) => {
    setEditingReminderId(rem.id);
    setDraftRemHour(rem.hour);
    setDraftRemMinute(rem.minute);
    setDraftRemDays(rem.days.length > 0 ? [...rem.days] : [0, 1, 2, 3, 4, 5, 6]);
    setDraftRemLabel(rem.label ?? '');
    setRemEditingCol(null);
    setReminderEditorOpen(true);
  };

  const openIncrementModal = () => {
    setDraftStep(String(stepAmount));
    setIncrementOpen(true);
  };

  const openTimerSettingsModal = () => {
    setDraftTimerMode(timerDefaultMode);
    setDraftCdHour(Math.floor(effectiveCountdownSeconds / 3600));
    setDraftCdMinute(Math.floor((effectiveCountdownSeconds % 3600) / 60));
    setCdEditingCol(null);
    setTimerSettingsOpen(true);
  };

  return {
    lang,
    t,
    name,
    setName,
    nameLimitHintOpen,
    triggerNameLimitHint,
    type,
    goalType,
    setGoalType,
    target,
    setTarget,
    targetMinutes,
    setTargetMinutes,
    unit,
    unitPlural,
    goalPeriod,
    setGoalPeriod,
    customPeriodDays,
    setCustomPeriodDays,
    dayScheduleMode,
    setDayScheduleMode,
    daysPerWeek,
    setDaysPerWeek,
    weeklyDays,
    setWeeklyDays,
    reminders,
    setReminders,
    healthAutoSource,
    setHealthAutoSource,
    description,
    setDescription,
    listId,
    setListId,
    stepAmount,
    setStepAmount,
    setTimerDefaultMode,
    setTimerDefaultCountdownSeconds,
    setTimerSettingsCustomized,
    quitStartDateKey,
    setQuitStartDateKey,
    quitStartHour,
    setQuitStartHour,
    quitStartMinute,
    setQuitStartMinute,
    quitMilestonesEnabled,
    setQuitMilestonesEnabled,
    quitMilestones,
    weightGoalEnabled,
    setWeightGoalEnabled,
    weightGoalInput,
    setWeightGoalInput,
    setNowCheckMs,
    customUnitOpen,
    setCustomUnitOpen,
    customPeriodOpen,
    setCustomPeriodOpen,
    reminderEditorOpen,
    setReminderEditorOpen,
    editingReminderId,
    setEditingReminderId,
    createListOpen,
    setCreateListOpen,
    incrementOpen,
    setIncrementOpen,
    timerSettingsOpen,
    setTimerSettingsOpen,
    confirmDeleteOpen,
    setConfirmDeleteOpen,
    draftSingular,
    setDraftSingular,
    draftPlural,
    setDraftPlural,
    draftPeriodDays,
    setDraftPeriodDays,
    inlinePeriodDaysInput,
    setInlinePeriodDaysInput,
    draftRemHour,
    setDraftRemHour,
    draftRemMinute,
    setDraftRemMinute,
    draftRemDays,
    draftRemLabel,
    setDraftRemLabel,
    remEditingCol,
    setRemEditingCol,
    draftListName,
    setDraftListName,
    draftStep,
    setDraftStep,
    draftTimerMode,
    setDraftTimerMode,
    draftCdHour,
    setDraftCdHour,
    draftCdMinute,
    setDraftCdMinute,
    cdEditingCol,
    setCdEditingCol,
    unitPresets,
    duplicateHabit,
    duplicateJournalHabit,
    realTodayKey,
    isQuitStartFuture,
    isTargetBased,
    isHoursSelected,
    parsedMinutes,
    parsedTarget,
    minMinutesForHours,
    weightGoalErrorText,
    unitDisplay,
    trackingMeta,
    weekdays,
    executeSave,
    handleSelectUnit,
    toggleDay,
    toggleReminderDay,
    toggleMilestone,
    toggleReminderEnabled,
    deleteReminder,
    periodLabel,
    selectedListLabel,
    timerSettingsSummary,
    matchedUnitPreset,
    sortedReminders,
    openCustomUnitModal,
    openCustomPeriodModal,
    openCreateListModal,
    openAddReminderModal,
    openEditReminderModal,
    openIncrementModal,
    openTimerSettingsModal,
  };
}
