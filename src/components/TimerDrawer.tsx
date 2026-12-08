import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Disc,
  HelpCircle,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Square,
  SquarePen,
  X,
} from 'lucide-react';
import { Button, Input, ModalSheet } from '@/components/ui';
import { addDays, isTargetHabit, parseDateKey } from '@/lib/date';
import { displayUnit, useI18n, type Lang } from '@/lib/i18n';
import { cn, createId } from '@/lib/utils';
import type { ActiveTimerState, Habit, TimerEvent, TimerLap } from '@/types/habit';

interface TimerDrawerProps {
  open: boolean;
  habits: Habit[];
  timer: ActiveTimerState | null;
  todayKey: string;
  onClose: () => void;
  onUpdateTimer: (next: ActiveTimerState | null) => void;
  onCommitActivity: (payload: {
    habitId: string;
    value: number;
    dateKey: string;
    includeTime: boolean;
    hour: number;
    minute: number;
    note: string;
  }) => void;
}

export function getTimerElapsedMs(timer: ActiveTimerState | null, nowMs: number): number {
  if (!timer) return 0;
  const baseMs = timer.accumulatedMs ?? (timer.accumulatedSeconds || 0) * 1000;
  const liveDeltaMs = timer.startedAtMs ? Math.max(0, nowMs - timer.startedAtMs) : 0;
  return baseMs + liveDeltaMs;
}

export function getTimerElapsedSeconds(timer: ActiveTimerState | null, nowMs: number): number {
  return Math.floor(getTimerElapsedMs(timer, nowMs) / 1000);
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatStopwatchClock(totalMs: number): string {
  const safeMs = Math.max(0, Math.floor(totalMs));
  const totalCentis = Math.floor(safeMs / 10);
  const centis = totalCentis % 100;
  const totalSeconds = Math.floor(totalCentis / 100);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

const VI_WEEKDAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;
const EN_WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const EN_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function formatCompactPickerDate(dateKey: string, lang: Lang): string {
  const dt = parseDateKey(dateKey);
  const wd = lang === 'vi' ? VI_WEEKDAYS_SHORT[dt.getDay()] : EN_WEEKDAYS_SHORT[dt.getDay()];
  const day = dt.getDate();
  const month0 = dt.getMonth();
  const yrShort = String(dt.getFullYear()).slice(-2);
  if (lang === 'vi') {
    return `${wd}, ${day} Thg ${month0 + 1} '${yrShort}`;
  }
  return `${wd}, ${EN_MONTHS_SHORT[month0]} ${day} '${yrShort}`;
}

function formatEventDateTime(atMs: number, lang: Lang): string {
  const dt = new Date(atMs);
  const d = dt.getDate();
  const m0 = dt.getMonth();
  const y = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  if (lang === 'vi') {
    return `${d} Thg ${m0 + 1} ${y} ${hh}:${mm}`;
  }
  return `${EN_MONTHS_SHORT[m0]} ${d}, ${y} ${hh}:${mm}`;
}

export function TimerDrawer({
  open,
  habits,
  timer,
  todayKey,
  onClose,
  onUpdateTimer,
  onCommitActivity,
}: TimerDrawerProps) {
  const { lang, t } = useI18n();
  const [tickMs, setTickMs] = useState(() => Date.now());
  const [selectedHabitId, setSelectedHabitId] = useState('');
  const [habitMenuOpen, setHabitMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [subTab, setSubTab] = useState<'laps' | 'events'>('events');

  // New Activity Modal state (opened on ■ Stop)
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveHabitId, setSaveHabitId] = useState('');
  const [saveValue, setSaveValue] = useState('1');
  const [entryDateKey, setEntryDateKey] = useState(todayKey);
  const [includeTime, setIncludeTime] = useState(true);
  const [entryHour, setEntryHour] = useState(0);
  const [entryMinute, setEntryMinute] = useState(0);
  const [attachNoteOpen, setAttachNoteOpen] = useState(false);
  const [entryNote, setEntryNote] = useState('');

  const dateInputRef = useRef<HTMLInputElement | null>(null);

  const eligibleHabits = habits.filter((h) => !h.deletedAt && !h.archived && isTargetHabit(h));

  useEffect(() => {
    if (timer?.habitId !== undefined) {
      setSelectedHabitId(timer.habitId);
    }
  }, [timer?.habitId]);

  useEffect(() => {
    if (!open) {
      setHabitMenuOpen(false);
      setHelpOpen(false);
      return;
    }
    setTickMs(Date.now());
  }, [open]);

  // Smooth centisecond refresh while open and running
  useEffect(() => {
    if (!open || !timer?.startedAtMs) return;
    setTickMs(Date.now());
    const intervalMs = timer.mode === 'countdown' ? 250 : 33;
    const id = window.setInterval(() => setTickMs(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [open, timer?.startedAtMs, timer?.mode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (saveModalOpen) {
          setSaveModalOpen(false);
        } else if (habitMenuOpen) {
          setHabitMenuOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saveModalOpen, habitMenuOpen, onClose]);

  if (!open) return null;

  const activeMode = timer?.mode || 'stopwatch';
  const activeHabitId = timer ? timer.habitId : selectedHabitId;
  const selectedHabit = eligibleHabits.find((h) => h.id === activeHabitId) || null;
  const targetSeconds = timer?.targetSeconds ?? 25 * 60;
  const elapsedMs = getTimerElapsedMs(timer, tickMs);
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const isRunning = Boolean(timer?.startedAtMs);
  const laps: TimerLap[] = timer?.laps ?? [];
  const events: TimerEvent[] = timer?.events ?? [];

  const handleSelectHabit = (nextId: string) => {
    setSelectedHabitId(nextId);
    setHabitMenuOpen(false);
    if (timer) {
      onUpdateTimer({ ...timer, habitId: nextId });
    }
  };

  const handleSwitchMode = (nextMode: 'stopwatch' | 'countdown') => {
    if (isRunning) return;
    if (nextMode === activeMode) return;
    onUpdateTimer({
      habitId: activeHabitId,
      mode: nextMode,
      targetSeconds: nextMode === 'countdown' ? targetSeconds || 25 * 60 : targetSeconds,
      startedAtMs: null,
      accumulatedSeconds: 0,
      accumulatedMs: 0,
      laps: [],
      events: [],
    });
  };

  const handleStopwatchStartOrResume = () => {
    const now = Date.now();
    const isResume = elapsedMs > 0;
    const nextEvent: TimerEvent = {
      id: createId(),
      kind: isResume ? 'resume' : 'start',
      atMs: now,
    };
    if (!isResume) {
      setSubTab('events');
    }
    onUpdateTimer({
      habitId: activeHabitId,
      mode: 'stopwatch',
      targetSeconds,
      startedAtMs: now,
      accumulatedSeconds: Math.floor(elapsedMs / 1000),
      accumulatedMs: elapsedMs,
      laps: isResume ? laps : [],
      events: isResume ? [...events, nextEvent] : [nextEvent],
    });
  };

  const handleStopwatchPause = () => {
    if (!timer || !timer.startedAtMs) return;
    const now = Date.now();
    const accruedMs = getTimerElapsedMs(timer, now);
    const pauseEvent: TimerEvent = {
      id: createId(),
      kind: 'pause',
      atMs: now,
    };
    onUpdateTimer({
      ...timer,
      startedAtMs: null,
      accumulatedSeconds: Math.floor(accruedMs / 1000),
      accumulatedMs: accruedMs,
      events: [...events, pauseEvent],
    });
  };

  const handleStopwatchLap = () => {
    if (!timer || !timer.startedAtMs) return;
    const now = Date.now();
    const cumulativeMs = getTimerElapsedMs(timer, now);
    const prevCumulativeMs = laps.length > 0 ? laps[laps.length - 1].cumulativeMs : 0;
    const splitMs = Math.max(0, cumulativeMs - prevCumulativeMs);
    const nextLap: TimerLap = {
      id: createId(),
      lapNumber: laps.length + 1,
      cumulativeMs,
      splitMs,
    };
    const lapEvent: TimerEvent = {
      id: createId(),
      kind: 'lap',
      atMs: now,
    };
    onUpdateTimer({
      ...timer,
      laps: [...laps, nextLap],
      events: [...events, lapEvent],
    });
  };

  const handleOpenStopSaveModal = () => {
    const now = new Date();
    const resolvedHabitId = activeHabitId || eligibleHabits[0]?.id || '';
    const resolvedHabit = eligibleHabits.find((h) => h.id === resolvedHabitId) || null;
    const defaultVal =
      resolvedHabit?.type === 'count'
        ? 1
        : Math.max(1, Math.round(elapsedMs / 60000));

    setSaveHabitId(resolvedHabitId);
    setSaveValue(String(defaultVal));
    setEntryDateKey(todayKey);
    setIncludeTime(true);
    setEntryHour(now.getHours());
    setEntryMinute(now.getMinutes());
    setAttachNoteOpen(false);
    setEntryNote('');
    setSaveModalOpen(true);
  };

  const handleResetStopwatch = () => {
    onUpdateTimer(
      activeHabitId
        ? {
            habitId: activeHabitId,
            mode: 'stopwatch',
            targetSeconds,
            startedAtMs: null,
            accumulatedSeconds: 0,
            accumulatedMs: 0,
            laps: [],
            events: [],
          }
        : null,
    );
  };

  // Countdown handlers (kept clean until Countdown video update)
  const countdownDisplaySeconds = Math.max(0, targetSeconds - elapsedSeconds);
  const handleCountdownToggleRun = () => {
    const targetId = activeHabitId || eligibleHabits.find((h) => h.type === 'timer')?.id || eligibleHabits[0]?.id || '';
    if (!targetId) return;
    const now = Date.now();
    if (timer && timer.startedAtMs) {
      const accruedMs = getTimerElapsedMs(timer, now);
      onUpdateTimer({
        ...timer,
        startedAtMs: null,
        accumulatedSeconds: Math.floor(accruedMs / 1000),
        accumulatedMs: accruedMs,
      });
    } else {
      onUpdateTimer({
        habitId: targetId,
        mode: 'countdown',
        targetSeconds,
        startedAtMs: now,
        accumulatedSeconds: Math.floor(elapsedMs / 1000),
        accumulatedMs: elapsedMs,
      });
    }
  };

  const handleCountdownPreset = (minutes: number) => {
    onUpdateTimer({
      habitId: activeHabitId,
      mode: 'countdown',
      targetSeconds: minutes * 60,
      startedAtMs: null,
      accumulatedSeconds: 0,
      accumulatedMs: 0,
      laps: [],
      events: [],
    });
  };

  const handleCountdownSave = () => {
    const targetId = activeHabitId || eligibleHabits.find((h) => h.type === 'timer')?.id || eligibleHabits[0]?.id || '';
    if (!targetId) return;
    const now = new Date();
    const mins = Math.max(1, Math.round(elapsedSeconds / 60));
    onCommitActivity({
      habitId: targetId,
      value: mins,
      dateKey: todayKey,
      includeTime: true,
      hour: now.getHours(),
      minute: now.getMinutes(),
      note: t('timerSessionNote', { clock: formatClock(elapsedSeconds) }),
    });
    onUpdateTimer(null);
    onClose();
  };

  const lastLapCumulativeMs = laps.length > 0 ? laps[laps.length - 1].cumulativeMs : 0;
  const currentLapMs = Math.max(0, elapsedMs - lastLapCumulativeMs);
  const showSubTabs = activeMode === 'stopwatch' && (elapsedMs > 0 || events.length > 0 || laps.length > 0);

  const saveHabit = eligibleHabits.find((h) => h.id === saveHabitId) || null;
  const parsedSaveValue = Math.max(0, Number(saveValue) || 0);
  const isFutureDate = entryDateKey > todayKey;

  return (
    <div className="fixed inset-0 z-40 bg-[var(--bg-app)] lg:bg-black/65 lg:backdrop-blur-xs flex items-stretch lg:items-center lg:justify-center lg:p-6">
      <div
        className="fixed inset-0 hidden lg:block"
        onClick={onClose}
      />

      <div className="relative z-10 w-full h-full lg:h-auto lg:max-h-[88vh] lg:max-w-lg lg:rounded-2xl lg:border lg:border-[var(--border-subtle)] bg-[var(--bg-app)] lg:bg-[var(--bg-surface)] lg:shadow-2xl flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="flex items-center justify-between gap-3 px-4 sm:px-5 pt-3 pb-3 border-b border-[var(--border-subtle)] shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('back')}
            className="h-10 w-10 lg:h-9 lg:w-9 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors shrink-0"
          >
            <ChevronLeft className="w-5 h-5 lg:w-4 lg:h-4" />
          </button>

          <h2 className="text-[17px] lg:text-lg font-semibold tracking-tight truncate">
            {t('timerDrawerTitle')}
          </h2>

          {activeMode === 'stopwatch' && elapsedMs > 0 && !isRunning ? (
            <button
              type="button"
              onClick={handleResetStopwatch}
              title={t('timerResetBtn')}
              aria-label={t('timerResetBtn')}
              className="h-10 w-10 lg:h-9 lg:w-9 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          ) : (
            <div className="w-10 lg:w-9 shrink-0" />
          )}
        </header>

        {/* Top 2-Mode Segmented Pill Switcher (Bấm giờ | Đếm ngược) */}
        <div className="px-4 sm:px-5 pt-3.5 shrink-0">
          <div className="grid grid-cols-2 gap-1 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] p-1">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => handleSwitchMode('stopwatch')}
              className={cn(
                'h-9 rounded-full text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed',
                activeMode === 'stopwatch'
                  ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] shadow-2xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              {t('timerStopwatchTab')}
            </button>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => handleSwitchMode('countdown')}
              className={cn(
                'h-9 rounded-full text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed',
                activeMode === 'countdown'
                  ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] shadow-2xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              {t('timerCountdownTab')}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 flex flex-col gap-4">
          {activeMode === 'stopwatch' ? (
            <>
              {/* Focus Habit Selector ("Tập trung ?") */}
              <div className="flex flex-col items-center gap-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    {t('timerFocusLabel')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setHelpOpen((v) => !v)}
                    aria-label={t('timerFocusHelp')}
                    className="w-4 h-4 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                  </button>
                </div>

                {helpOpen ? (
                  <div className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3.5 py-2.5 text-[11px] text-[var(--text-secondary)] text-center leading-relaxed">
                    {t('timerFocusHelp')}
                  </div>
                ) : null}

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setHabitMenuOpen((v) => !v)}
                    className={cn(
                      'h-10 min-w-[180px] max-w-[260px] px-4 rounded-full border text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer',
                      selectedHabit && (isRunning || elapsedMs > 0)
                        ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                        : 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                    )}
                  >
                    <span className="truncate">
                      {selectedHabit ? selectedHabit.name : t('timerSelectHabitPlaceholder')}
                    </span>
                    <ChevronDown
                      className={cn(
                        'w-4 h-4 shrink-0 transition-transform',
                        habitMenuOpen && 'rotate-180',
                      )}
                    />
                  </button>

                  {habitMenuOpen ? (
                    <>
                      <div
                        className="fixed inset-0 z-20"
                        onClick={() => setHabitMenuOpen(false)}
                      />
                      <div className="absolute left-1/2 -translate-x-1/2 top-12 z-30 w-60 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shadow-2xl p-1.5 space-y-1 max-h-60 overflow-y-auto">
                        <button
                          type="button"
                          onClick={() => handleSelectHabit('')}
                          className={cn(
                            'w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-full text-xs cursor-pointer transition-colors',
                            !selectedHabit
                              ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] font-semibold'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]',
                          )}
                        >
                          <span className="truncate">{t('timerNoHabitOption')}</span>
                          {!selectedHabit ? <Check className="w-3.5 h-3.5 shrink-0" /> : null}
                        </button>

                        {eligibleHabits.map((h) => {
                          const active = h.id === activeHabitId;
                          return (
                            <button
                              key={h.id}
                              type="button"
                              onClick={() => handleSelectHabit(h.id)}
                              className={cn(
                                'w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-full text-xs cursor-pointer transition-colors',
                                active
                                  ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] font-semibold'
                                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]',
                              )}
                            >
                              <span className="truncate">{h.name}</span>
                              {active ? <Check className="w-3.5 h-3.5 shrink-0" /> : null}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : null}
                </div>
              </div>

              {/* Centisecond Digital Clock Display */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] py-7 px-4 text-center">
                <div className="font-mono text-5xl sm:text-[54px] font-bold tracking-tight tabular-nums leading-none">
                  {formatStopwatchClock(elapsedMs)}
                </div>
              </div>

              {/* 2 Dynamic Pill Action Buttons ([Lap / Stop] | [Start / Pause / Resume]) */}
              <div className="grid grid-cols-2 gap-2.5">
                {!isRunning && elapsedMs > 0 ? (
                  <Button
                    variant="secondary"
                    size="lg"
                    className="h-12"
                    onClick={handleOpenStopSaveModal}
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>{t('timerStopBtn')}</span>
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    size="lg"
                    className="h-12"
                    disabled={!isRunning}
                    onClick={handleStopwatchLap}
                  >
                    <Disc className="w-4 h-4" />
                    <span>{t('timerLapBtn')}</span>
                  </Button>
                )}

                {isRunning ? (
                  <Button
                    variant="secondary"
                    size="lg"
                    className="h-12 border-[var(--border-strong)]"
                    onClick={handleStopwatchPause}
                  >
                    <Pause className="w-4 h-4 fill-current" />
                    <span>{t('timerPauseBtn')}</span>
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="lg"
                    className="h-12"
                    onClick={handleStopwatchStartOrResume}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>{elapsedMs > 0 ? t('timerResumeBtn') : t('timerStartBtn')}</span>
                  </Button>
                )}
              </div>

              {/* Sub-tabs: Vòng | Sự kiện */}
              {showSubTabs ? (
                <div className="flex-1 flex flex-col min-h-[160px] pt-1">
                  <div className="grid grid-cols-2 gap-1 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] p-1 mb-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSubTab('laps')}
                      className={cn(
                        'h-8 rounded-full text-xs font-semibold transition-colors cursor-pointer',
                        subTab === 'laps'
                          ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {t('timerLapsTab')}
                      {laps.length > 0 ? ` (${laps.length + 1})` : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubTab('events')}
                      className={cn(
                        'h-8 rounded-full text-xs font-semibold transition-colors cursor-pointer',
                        subTab === 'events'
                          ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {t('timerEventsTab')}
                      {events.length > 0 ? ` (${events.length})` : ''}
                    </button>
                  </div>

                  {subTab === 'laps' ? (
                    <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
                      {laps.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] py-6 px-4 text-center text-xs text-[var(--text-muted)]">
                          {t('timerNoLapsYet')}
                        </div>
                      ) : (
                        <>
                          {laps.map((lap) => (
                            <div
                              key={lap.id}
                              className="flex items-center justify-between rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]/70 px-4 py-2.5 text-xs"
                            >
                              <div className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                                <Disc className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                                <span>{t('timerLapItem', { n: lap.lapNumber })}</span>
                              </div>
                              <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                                {formatStopwatchClock(lap.splitMs)}
                              </span>
                            </div>
                          ))}

                          {/* Live current lap row */}
                          <div className="flex items-center justify-between rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)]/60 px-4 py-2.5 text-xs">
                            <div className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                              <Disc className={cn('w-3.5 h-3.5', isRunning && 'animate-pulse')} />
                              <span>{t('timerLapItem', { n: laps.length + 1 })}</span>
                            </div>
                            <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                              {formatStopwatchClock(currentLapMs)}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
                      {events.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-center justify-between gap-2 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]/70 px-4 py-2 text-xs"
                        >
                          <span className="text-[var(--text-secondary)] tabular-nums">
                            {formatEventDateTime(ev.atMs, lang)}
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)] shrink-0">
                            <span>
                              {ev.kind === 'start'
                                ? t('timerEventStart')
                                : ev.kind === 'lap'
                                  ? t('timerEventLap')
                                  : ev.kind === 'pause'
                                    ? t('timerEventPause')
                                    : t('timerEventResume')}
                            </span>
                            {ev.kind === 'start' || ev.kind === 'resume' ? (
                              <Play className="w-3 h-3 fill-current" />
                            ) : ev.kind === 'lap' ? (
                              <Disc className="w-3 h-3" />
                            ) : (
                              <Pause className="w-3 h-3 fill-current" />
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </>
          ) : eligibleHabits.length === 0 ? (
            <div className="text-sm text-[var(--text-muted)] text-center py-8">
              {t('timerNoEligible')}
            </div>
          ) : (
            /* Countdown tab (preserved clean monochrome layout until next video) */
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
                  {t('timerAttachLabel')}
                </label>
                <select
                  value={activeHabitId || eligibleHabits[0]?.id || ''}
                  disabled={isRunning}
                  onChange={(e) => handleSelectHabit(e.target.value)}
                  className="w-full h-10 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
                >
                  {eligibleHabits.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.target} {displayUnit(h.unit, lang)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {[15, 25, 45, 90].map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={isRunning}
                    onClick={() => handleCountdownPreset(m)}
                    className={cn(
                      'h-8 rounded-full border text-xs font-medium cursor-pointer transition-colors',
                      targetSeconds === m * 60
                        ? 'border-[var(--text-primary)] bg-[var(--bg-surface-2)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-muted)]',
                    )}
                  >
                    {t('timerMinutesBtn', { m })}
                  </button>
                ))}
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] py-8 text-center">
                <div className="font-mono text-5xl font-bold tracking-tight tabular-nums">
                  {formatClock(countdownDisplaySeconds)}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-2">
                  {elapsedSeconds > 0
                    ? t('timerRecorded', {
                        m: Math.floor(elapsedSeconds / 60),
                        s: elapsedSeconds % 60,
                      })
                    : t('timerPressStart')}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <Button
                  variant="secondary"
                  disabled={elapsedSeconds === 0 && !isRunning}
                  onClick={() => onUpdateTimer(null)}
                >
                  <RotateCcw className="w-4 h-4" />
                  {t('timerResetBtn')}
                </Button>

                <Button variant="primary" onClick={handleCountdownToggleRun}>
                  {isRunning ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" />
                      {t('timerPauseBtn')}
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      {elapsedSeconds > 0 ? t('timerResumeBtn') : t('timerStartBtn')}
                    </>
                  )}
                </Button>

                <Button
                  variant="secondary"
                  disabled={elapsedSeconds === 0}
                  onClick={handleCountdownSave}
                >
                  <Check className="w-4 h-4" />
                  {t('timerSaveMins', { m: Math.max(1, Math.round(elapsedSeconds / 60)) })}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal: "Mục hoạt động mới" (triggered when pressing ■ Stop on paused stopwatch) */}
      <ModalSheet
        open={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        title={t('timerNewActivityTitle')}
        subtitle={saveHabit ? saveHabit.name : undefined}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          {isFutureDate ? (
            <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{t('timerFutureDateError')}</span>
            </div>
          ) : null}

          {!activeHabitId ? (
            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
                {t('timerAttachLabel')}
              </label>
              {eligibleHabits.length === 0 ? (
                <div className="text-xs text-[var(--text-muted)] py-2">
                  {t('timerNoEligible')}
                </div>
              ) : (
                <select
                  value={saveHabitId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSaveHabitId(nextId);
                    const nextHabit = eligibleHabits.find((h) => h.id === nextId);
                    if (nextHabit) {
                      setSaveValue(
                        String(
                          nextHabit.type === 'count'
                            ? 1
                            : Math.max(1, Math.round(elapsedMs / 60000)),
                        ),
                      );
                    }
                  }}
                  className="w-full h-10 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
                >
                  {eligibleHabits.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ) : null}

          {/* Value Stepper Row */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-4 py-3.5 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setSaveValue(String(Math.max(1, parsedSaveValue - 1)))}
              aria-label="-1"
              className="w-9 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] flex items-center justify-center cursor-pointer transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>

            <input
              type="number"
              min={1}
              max={9999}
              value={saveValue}
              onChange={(e) => setSaveValue(e.target.value)}
              className="w-20 h-10 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center text-lg font-bold tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
            />

            <button
              type="button"
              onClick={() => setSaveValue(String(parsedSaveValue + 1))}
              aria-label="+1"
              className="w-9 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] flex items-center justify-center cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>

            <span className="text-sm font-medium text-[var(--text-secondary)]">
              {saveHabit ? displayUnit(saveHabit.unit, lang) : lang === 'vi' ? 'phút' : 'min'}
            </span>
          </div>

          {/* Date & Time Picker Card */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3.5 space-y-3">
            <div className="text-center text-xs font-medium text-[var(--text-muted)]">
              {includeTime ? t('timerAtPreposition') : t('timerOnPreposition')}
            </div>

            {/* Date Selector Row */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setEntryDateKey((prev) => addDays(prev, -1))}
                aria-label={t('prevWeek')}
                className="w-9 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] flex items-center justify-center cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (dateInputRef.current?.showPicker) {
                    dateInputRef.current.showPicker();
                  } else {
                    dateInputRef.current?.click();
                  }
                }}
                className="relative flex-1 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] px-3 text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] flex items-center justify-center cursor-pointer truncate"
              >
                <span>{formatCompactPickerDate(entryDateKey, lang)}</span>
                <input
                  ref={dateInputRef}
                  type="date"
                  value={entryDateKey}
                  onChange={(e) => {
                    if (e.target.value) setEntryDateKey(e.target.value);
                  }}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                  aria-label="Date"
                />
              </button>

              <button
                type="button"
                onClick={() => setEntryDateKey((prev) => addDays(prev, 1))}
                aria-label={t('nextWeek')}
                className="w-9 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] flex items-center justify-center cursor-pointer shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Time Selector Row (when Thêm giờ? is ON) */}
            {includeTime ? (
              <div className="flex items-center justify-center gap-2">
                <select
                  value={entryHour}
                  onChange={(e) => setEntryHour(Number(e.target.value))}
                  aria-label="Hour"
                  className="h-9 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-semibold tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)] cursor-pointer"
                >
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}
                    </option>
                  ))}
                </select>
                <span className="text-sm font-bold text-[var(--text-muted)]">:</span>
                <select
                  value={entryMinute}
                  onChange={(e) => setEntryMinute(Number(e.target.value))}
                  aria-label="Minute"
                  className="h-9 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-semibold tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)] cursor-pointer"
                >
                  {Array.from({ length: 60 }, (_, m) => (
                    <option key={m} value={m}>
                      {String(m).padStart(2, '0')}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            {/* Toggle: Thêm giờ? */}
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {t('timerIncludeTimeLabel')}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={includeTime}
                onClick={() => setIncludeTime((v) => !v)}
                className={cn(
                  'relative w-11 h-6 rounded-full border transition-colors cursor-pointer p-0.5',
                  includeTime
                    ? 'bg-[var(--pill-bg)] border-[var(--pill-bg)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-subtle)]',
                )}
              >
                <span
                  className={cn(
                    'block w-4.5 h-4.5 rounded-full transition-transform',
                    includeTime
                      ? 'translate-x-5 bg-[var(--pill-fg)]'
                      : 'translate-x-0 bg-[var(--text-muted)]',
                  )}
                />
              </button>
            </div>
          </div>

          {/* Journal Note Toggle */}
          <button
            type="button"
            onClick={() => setAttachNoteOpen((v) => !v)}
            className={cn(
              'w-full h-11 rounded-full border px-4 flex items-center justify-between text-xs sm:text-[13px] font-medium transition-colors cursor-pointer',
              attachNoteOpen
                ? 'bg-[var(--bg-surface-elevated)] border-[var(--border-strong)] text-[var(--text-primary)]'
                : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <span>{t('timerAttachNoteBtn')}</span>
            <SquarePen className="w-4 h-4 shrink-0" />
          </button>

          {attachNoteOpen ? (
            <Input
              value={entryNote}
              onChange={(e) => setEntryNote(e.target.value)}
              placeholder={t('quickNotePlaceholder')}
              autoFocus
            />
          ) : null}

          {/* Cancel & Save Pill Buttons */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <Button
              variant="secondary"
              size="lg"
              onClick={() => setSaveModalOpen(false)}
            >
              <X className="w-4 h-4" />
              <span>{t('cancel')}</span>
            </Button>

            <Button
              variant="primary"
              size="lg"
              disabled={isFutureDate || !saveHabitId || parsedSaveValue <= 0}
              onClick={() => {
                if (isFutureDate || !saveHabitId || parsedSaveValue <= 0) return;
                onCommitActivity({
                  habitId: saveHabitId,
                  value: parsedSaveValue,
                  dateKey: entryDateKey,
                  includeTime,
                  hour: entryHour,
                  minute: entryMinute,
                  note: entryNote.trim(),
                });
                setSaveModalOpen(false);
                onUpdateTimer(null);
                onClose();
              }}
            >
              <Save className="w-4 h-4" />
              <span>{t('save')}</span>
            </Button>
          </div>
        </div>
      </ModalSheet>
    </div>
  );
}
