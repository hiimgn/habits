import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronLeft,
  Disc,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Square,
  SquarePen,
  Timer,
  X,
} from 'lucide-react';
import { DateTimeWheelPicker } from '@/components/DateTimeWheelPicker';
import { DurationWheelPicker } from '@/components/DurationWheelPicker';
import { Button, HelpBubble, Input, ModalSheet } from '@/components/ui';
import { isHoursUnit, isTargetHabit } from '@/lib/date';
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

function formatCountdownClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatTargetCompact(totalSeconds: number, lang: Lang): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}${lang === 'vi' ? 'ph' : 'm'}`);
  if (s > 0 || parts.length === 0) parts.push(`${s}s`);
  return parts.join(' ');
}

function playCompletionChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.16;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1000);
  } catch {
    // Audio playback is optional; ignore browser restrictions.
  }
}

const EN_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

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

  const eligibleHabits = habits.filter((h) => !h.deletedAt && !h.archived && isTargetHabit(h));
  const completedNoticeRef = useRef(false);

  useEffect(() => {
    if (timer?.habitId !== undefined) {
      setSelectedHabitId(timer.habitId);
    }
  }, [timer?.habitId]);

  useEffect(() => {
    if (!open) {
      setHabitMenuOpen(false);
      return;
    }
    setTickMs(Date.now());
  }, [open]);

  // Smooth tick refresh while open and running
  useEffect(() => {
    if (!open || !timer?.startedAtMs) return;
    setTickMs(Date.now());
    const intervalMs = timer.mode === 'countdown' ? 100 : 33;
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

  const activeMode = timer?.mode || 'stopwatch';
  const activeHabitId = timer ? timer.habitId : selectedHabitId;
  const selectedHabit = eligibleHabits.find((h) => h.id === activeHabitId) || null;
  const targetSeconds = timer?.targetSeconds ?? 15 * 60;
  const elapsedMs = getTimerElapsedMs(timer, tickMs);
  const isRunning = Boolean(timer?.startedAtMs);
  const laps: TimerLap[] = timer?.laps ?? [];
  const events: TimerEvent[] = timer?.events ?? [];

  const openStopSaveModalForMs = useCallback(
    (finalElapsedMs: number) => {
      const now = new Date();
      const resolvedHabitId = activeHabitId || eligibleHabits[0]?.id || '';
      const resolvedHabit = eligibleHabits.find((h) => h.id === resolvedHabitId) || null;
      const defaultVal =
        resolvedHabit?.type === 'count'
          ? 1
          : Math.max(1, Math.round(finalElapsedMs / 60000));

      setSaveHabitId(resolvedHabitId);
      setSaveValue(String(defaultVal));
      setEntryDateKey(todayKey);
      setIncludeTime(true);
      setEntryHour(now.getHours());
      setEntryMinute(now.getMinutes());
      setAttachNoteOpen(false);
      setEntryNote('');
      setSaveModalOpen(true);
    },
    [activeHabitId, eligibleHabits, todayKey],
  );

  // Auto-complete countdown when remaining time reaches 0
  useEffect(() => {
    if (!timer || timer.mode !== 'countdown' || !timer.startedAtMs) {
      completedNoticeRef.current = false;
      return;
    }
    const targetMs = Math.max(1000, timer.targetSeconds * 1000);
    if (elapsedMs < targetMs || completedNoticeRef.current) return;

    completedNoticeRef.current = true;
    const now = Date.now();
    const finishEvent: TimerEvent = {
      id: createId(),
      kind: 'pause',
      atMs: now,
    };
    onUpdateTimer({
      ...timer,
      startedAtMs: null,
      accumulatedSeconds: timer.targetSeconds,
      accumulatedMs: targetMs,
      events: [...(timer.events ?? []), finishEvent],
    });
    playCompletionChime();
    if (open) {
      openStopSaveModalForMs(targetMs);
    }
  }, [timer, elapsedMs, open, onUpdateTimer, openStopSaveModalForMs]);

  if (!open) return null;

  const handleSelectHabit = (nextId: string) => {
    setSelectedHabitId(nextId);
    setHabitMenuOpen(false);
    const nextHabit = eligibleHabits.find((h) => h.id === nextId);
    const isIdle = !isRunning && elapsedMs === 0;
    if (isIdle && nextHabit) {
      const nextMode = nextHabit.timerDefaultMode || 'stopwatch';
      const nextTargetSec =
        nextHabit.timerDefaultCountdownSeconds ??
        (nextHabit.type === 'timer'
          ? Math.max(
              60,
              Math.round(
                isHoursUnit(nextHabit.unit)
                  ? Math.max(1 / 60, nextHabit.target || 1) * 3600
                  : Math.max(1, nextHabit.target) * 60,
              ),
            )
          : 15 * 60);
      onUpdateTimer({
        habitId: nextId,
        mode: nextMode,
        targetSeconds: nextTargetSec,
        startedAtMs: null,
        accumulatedSeconds: 0,
        accumulatedMs: 0,
        laps: [],
        events: [],
      });
    } else if (timer) {
      onUpdateTimer({ ...timer, habitId: nextId });
    }
  };

  const handleSwitchMode = (nextMode: 'stopwatch' | 'countdown') => {
    if (isRunning) return;
    if (nextMode === activeMode) return;
    onUpdateTimer({
      habitId: activeHabitId,
      mode: nextMode,
      targetSeconds: nextMode === 'countdown' ? timer?.targetSeconds || 15 * 60 : targetSeconds,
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
    openStopSaveModalForMs(elapsedMs);
  };

  const handleResetTimer = () => {
    onUpdateTimer({
      habitId: activeHabitId,
      mode: activeMode,
      targetSeconds,
      startedAtMs: null,
      accumulatedSeconds: 0,
      accumulatedMs: 0,
      laps: [],
      events: [],
    });
  };

  // Countdown handlers
  const totalTargetMs = Math.max(1000, targetSeconds * 1000);
  const remainingMs = Math.max(0, totalTargetMs - elapsedMs);
  const countdownDisplaySeconds = Math.ceil(remainingMs / 1000);
  const countdownProgressRatio = Math.max(0, Math.min(1, remainingMs / totalTargetMs));
  const countdownHasSession = isRunning || elapsedMs > 0 || events.length > 0;

  const handleCountdownTargetChange = (nextSeconds: number) => {
    if (isRunning || elapsedMs > 0) return;
    onUpdateTimer({
      habitId: activeHabitId,
      mode: 'countdown',
      targetSeconds: nextSeconds,
      startedAtMs: null,
      accumulatedSeconds: 0,
      accumulatedMs: 0,
      laps: [],
      events: [],
    });
  };

  const handleCountdownStartOrResume = () => {
    if (targetSeconds <= 0) return;
    const now = Date.now();
    const isResume = elapsedMs > 0;
    const startMs = isResume && elapsedMs >= totalTargetMs ? 0 : elapsedMs;
    const nextEvent: TimerEvent = {
      id: createId(),
      kind: startMs > 0 ? 'resume' : 'start',
      atMs: now,
    };
    onUpdateTimer({
      habitId: activeHabitId,
      mode: 'countdown',
      targetSeconds,
      startedAtMs: now,
      accumulatedSeconds: Math.floor(startMs / 1000),
      accumulatedMs: startMs,
      laps: [],
      events: startMs > 0 ? [...events, nextEvent] : [nextEvent],
    });
  };

  const handleCountdownPause = () => {
    if (!timer || !timer.startedAtMs) return;
    const now = Date.now();
    const accruedMs = Math.min(totalTargetMs, getTimerElapsedMs(timer, now));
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

  const lastLapCumulativeMs = laps.length > 0 ? laps[laps.length - 1].cumulativeMs : 0;
  const currentLapMs = Math.max(0, elapsedMs - lastLapCumulativeMs);
  const showSubTabs = activeMode === 'stopwatch' && (elapsedMs > 0 || events.length > 0 || laps.length > 0);

  const saveHabit = eligibleHabits.find((h) => h.id === saveHabitId) || null;
  const parsedSaveValue = Math.max(0, Number(saveValue) || 0);
  const isFutureDate = entryDateKey > todayKey;

  const ringRadius = 104;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - countdownProgressRatio);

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

          {elapsedMs > 0 && !isRunning ? (
            <button
              type="button"
              onClick={handleResetTimer}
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
          <div className="grid grid-cols-2 gap-0.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] p-[3px]">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => handleSwitchMode('stopwatch')}
              className={cn(
                'h-[30px] rounded-full text-[13.5px] transition-colors cursor-pointer disabled:cursor-not-allowed',
                activeMode === 'stopwatch'
                  ? 'bg-[var(--seg-active-bg)] text-[var(--text-primary)] font-semibold shadow-2xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)] font-medium',
              )}
            >
              {t('timerStopwatchTab')}
            </button>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => handleSwitchMode('countdown')}
              className={cn(
                'h-[30px] rounded-full text-[13.5px] transition-colors cursor-pointer disabled:cursor-not-allowed',
                activeMode === 'countdown'
                  ? 'bg-[var(--seg-active-bg)] text-[var(--text-primary)] font-semibold shadow-2xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)] font-medium',
              )}
            >
              {t('timerCountdownTab')}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 flex flex-col gap-4">
          {/* Shared Focus Habit Selector ("Tập trung ?") */}
          <div className="flex flex-col items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {t('timerFocusLabel')}
              </span>
              <HelpBubble helpText={t('timerFocusHelp')} ariaLabel={t('timerFocusHelp')} />
            </div>

            <div className="relative">
              {/* shadcn ButtonGroup Split Trigger */}
              <div
                className={cn(
                  'inline-flex items-center rounded-full border bg-[var(--bg-surface-2)] shadow-2xs overflow-hidden transition-colors',
                  selectedHabit && (isRunning || elapsedMs > 0)
                    ? 'border-[var(--border-strong)]'
                    : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]/80',
                )}
              >
                <button
                  type="button"
                  onClick={() => setHabitMenuOpen((v) => !v)}
                  className="h-9 pl-4 pr-3.5 text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]/60 transition-colors cursor-pointer max-w-[210px] truncate"
                >
                  {selectedHabit ? selectedHabit.name : t('timerSelectHabitPlaceholder')}
                </button>
                <div className="w-px h-5 bg-[var(--border-subtle)] shrink-0" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setHabitMenuOpen((v) => !v)}
                  aria-label={t('timerSelectHabitPlaceholder')}
                  aria-expanded={habitMenuOpen}
                  className="h-9 w-9 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]/60 transition-colors cursor-pointer shrink-0"
                >
                  <ChevronDown
                    className={cn(
                      'w-4 h-4 transition-transform duration-150',
                      habitMenuOpen && 'rotate-180',
                    )}
                  />
                </button>
              </div>

              {habitMenuOpen ? (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setHabitMenuOpen(false)}
                  />
                  {/* shadcn DropdownMenu Card */}
                  <div className="absolute left-1/2 -translate-x-1/2 top-11 z-30 w-64 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shadow-2xl py-1.5 overflow-hidden">
                    <div className="px-3.5 py-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                      {t('timerFocusLabel')}
                    </div>

                    <div className="max-h-56 overflow-y-auto px-1.5 space-y-0.5">
                      {eligibleHabits.map((h) => {
                        const active = h.id === activeHabitId;
                        return (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => handleSelectHabit(h.id)}
                            className={cn(
                              'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] cursor-pointer transition-colors',
                              active
                                ? 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold'
                                : 'text-[var(--text-primary)] font-medium hover:bg-[var(--bg-surface-2)]/70',
                            )}
                          >
                            <span className="truncate">{h.name}</span>
                            {active ? <Check className="w-3.5 h-3.5 shrink-0" /> : null}
                          </button>
                        );
                      })}
                    </div>

                    <div className="my-1.5 border-t border-[var(--border-subtle)]" />

                    <div className="px-1.5">
                      <button
                        type="button"
                        onClick={() => handleSelectHabit('')}
                        className={cn(
                          'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] cursor-pointer transition-colors',
                          !selectedHabit
                            ? 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold'
                            : 'text-[var(--text-secondary)] font-medium hover:bg-[var(--bg-surface-2)]/70 hover:text-[var(--text-primary)]',
                        )}
                      >
                        <span className="truncate">{t('timerNoHabitOption')}</span>
                        {!selectedHabit ? <Check className="w-3.5 h-3.5 shrink-0" /> : null}
                      </button>
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          </div>

          {activeMode === 'stopwatch' ? (
            <>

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
                  <div className="grid grid-cols-2 gap-0.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] p-[3px] mb-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSubTab('laps')}
                      className={cn(
                        'h-[30px] rounded-full text-[13px] transition-colors cursor-pointer',
                        subTab === 'laps'
                          ? 'bg-[var(--seg-active-bg)] text-[var(--text-primary)] font-semibold shadow-2xs'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)] font-medium',
                      )}
                    >
                      {t('timerLapsTab')}
                      {laps.length > 0 ? ` (${laps.length + 1})` : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubTab('events')}
                      className={cn(
                        'h-[30px] rounded-full text-[13px] transition-colors cursor-pointer',
                        subTab === 'events'
                          ? 'bg-[var(--seg-active-bg)] text-[var(--text-primary)] font-semibold shadow-2xs'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)] font-medium',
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
          ) : (
            /* Countdown tab */
            <div className="flex-1 flex flex-col gap-4">
              {!countdownHasSession ? (
                /* Idle: 3-column H / M / S wheel picker */
                <DurationWheelPicker
                  totalSeconds={targetSeconds}
                  onChangeTotalSeconds={handleCountdownTargetChange}
                />
              ) : (
                /* Running or Paused: Circular progress ring + countdown clock */
                <div className="flex flex-col items-center justify-center py-2">
                  <div className="relative w-[228px] h-[228px] flex items-center justify-center">
                    <svg
                      viewBox="0 0 228 228"
                      className="w-full h-full -rotate-90"
                      aria-hidden="true"
                    >
                      <circle
                        cx="114"
                        cy="114"
                        r={ringRadius}
                        fill="none"
                        stroke="var(--border-subtle)"
                        strokeWidth="6"
                      />
                      <circle
                        cx="114"
                        cy="114"
                        r={ringRadius}
                        fill="none"
                        stroke="var(--text-primary)"
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                        className="transition-[stroke-dashoffset] duration-100 ease-linear"
                      />
                    </svg>

                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                      <div className="font-mono text-[40px] sm:text-[44px] font-bold tracking-tight tabular-nums leading-none text-[var(--text-primary)]">
                        {formatCountdownClock(countdownDisplaySeconds)}
                      </div>
                      <div className="mt-2.5 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] tabular-nums">
                        <Timer className="w-4 h-4 text-[var(--text-primary)]" />
                        <span>{formatTargetCompact(targetSeconds, lang)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 2 Dynamic Pill Action Buttons ([Stop] | [Start / Pause / Resume]) */}
              <div className="grid grid-cols-2 gap-2.5 shrink-0">
                <Button
                  variant="secondary"
                  size="lg"
                  className="h-12"
                  disabled={!countdownHasSession || isRunning}
                  onClick={handleOpenStopSaveModal}
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{t('timerStopBtn')}</span>
                </Button>

                {isRunning ? (
                  <Button
                    variant="secondary"
                    size="lg"
                    className="h-12 border-[var(--border-strong)]"
                    onClick={handleCountdownPause}
                  >
                    <Pause className="w-4 h-4 fill-current" />
                    <span>{t('timerPauseBtn')}</span>
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="lg"
                    className="h-12"
                    disabled={targetSeconds <= 0}
                    onClick={handleCountdownStartOrResume}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>{elapsedMs > 0 && elapsedMs < totalTargetMs ? t('timerResumeBtn') : t('timerStartBtn')}</span>
                  </Button>
                )}
              </div>

              {/* Events Log */}
              {events.length > 0 ? (
                <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5 pt-1 min-h-[120px]">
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
                            : ev.kind === 'pause'
                              ? t('timerEventPause')
                              : t('timerEventResume')}
                        </span>
                        {ev.kind === 'start' || ev.kind === 'resume' ? (
                          <Play className="w-3 h-3 fill-current" />
                        ) : (
                          <Pause className="w-3 h-3 fill-current" />
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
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
        hideCloseButton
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
              inputMode="numeric"
              min={1}
              max={9999}
              value={saveValue}
              onChange={(e) => setSaveValue(e.target.value)}
              onBlur={() => {
                const n = Math.round(Number(saveValue) || 0);
                setSaveValue(String(Math.max(1, Math.min(9999, n))));
              }}
              className="no-spinner w-20 h-10 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-center text-lg font-bold tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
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
              {saveHabit
                ? isHoursUnit(saveHabit.unit)
                  ? t('timerUnitMin')
                  : displayUnit(saveHabit.unit, lang)
                : lang === 'vi'
                  ? 'phút'
                  : 'min'}
            </span>
          </div>

          {/* Date & Time Picker Card */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3.5 space-y-3">
            <div className="text-center text-xs font-medium text-[var(--text-muted)]">
              {includeTime ? t('timerAtPreposition') : t('timerOnPreposition')}
            </div>

            {/* Hevy-style Swipeable + Tap-to-Type Date & Time Wheel */}
            <DateTimeWheelPicker
              dateKey={entryDateKey}
              todayKey={todayKey}
              includeTime={includeTime}
              hour={entryHour}
              minute={entryMinute}
              onChangeDateKey={setEntryDateKey}
              onChangeHour={setEntryHour}
              onChangeMinute={setEntryMinute}
            />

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
                const commitVal =
                  saveHabit && isHoursUnit(saveHabit.unit)
                    ? parsedSaveValue / 60
                    : parsedSaveValue;
                onCommitActivity({
                  habitId: saveHabitId,
                  value: commitVal,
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
