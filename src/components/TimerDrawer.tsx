import { useEffect, useState } from 'react';
import { Check, Pause, Play, RotateCcw } from 'lucide-react';
import { Button, ModalSheet } from '@/components/ui';
import { isTargetHabit } from '@/lib/date';
import { displayUnit, useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { ActiveTimerState, Habit } from '@/types/habit';

interface TimerDrawerProps {
  open: boolean;
  habits: Habit[];
  timer: ActiveTimerState | null;
  onClose: () => void;
  onUpdateTimer: (next: ActiveTimerState | null) => void;
  onCommitMinutes: (habitId: string, minutes: number, note: string) => void;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function getTimerElapsedSeconds(timer: ActiveTimerState | null, nowMs: number): number {
  if (!timer) return 0;
  const liveDelta = timer.startedAtMs ? Math.max(0, Math.floor((nowMs - timer.startedAtMs) / 1000)) : 0;
  return timer.accumulatedSeconds + liveDelta;
}

export function TimerDrawer({
  open,
  habits,
  timer,
  onClose,
  onUpdateTimer,
  onCommitMinutes,
}: TimerDrawerProps) {
  const { lang, t } = useI18n();
  const [tickMs, setTickMs] = useState(() => Date.now());
  const eligibleHabits = habits.filter((h) => !h.deletedAt && !h.archived && isTargetHabit(h));
  const defaultHabitId = eligibleHabits.find((h) => h.type === 'timer')?.id || eligibleHabits[0]?.id || '';

  const [selectedHabitId, setSelectedHabitId] = useState(defaultHabitId);

  useEffect(() => {
    if (timer?.habitId) {
      setSelectedHabitId(timer.habitId);
    } else if (!selectedHabitId && defaultHabitId) {
      setSelectedHabitId(defaultHabitId);
    }
  }, [timer?.habitId, defaultHabitId, selectedHabitId]);

  useEffect(() => {
    if (!open && !timer?.startedAtMs) return;
    setTickMs(Date.now());
    const id = window.setInterval(() => setTickMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [open, timer?.startedAtMs]);

  const activeHabitId = timer?.habitId || selectedHabitId || defaultHabitId;
  const activeMode = timer?.mode || 'stopwatch';
  const targetSeconds = timer?.targetSeconds ?? 25 * 60;
  const elapsedSeconds = getTimerElapsedSeconds(timer, tickMs);
  const isRunning = Boolean(timer?.startedAtMs);

  const displaySeconds =
    activeMode === 'countdown' ? Math.max(0, targetSeconds - elapsedSeconds) : elapsedSeconds;

  const handleToggleRun = () => {
    if (!activeHabitId) return;
    const now = Date.now();
    if (timer && timer.startedAtMs) {
      const accrued = getTimerElapsedSeconds(timer, now);
      onUpdateTimer({ ...timer, startedAtMs: null, accumulatedSeconds: accrued });
    } else {
      onUpdateTimer({
        habitId: activeHabitId,
        mode: activeMode,
        targetSeconds,
        startedAtMs: now,
        accumulatedSeconds: timer?.accumulatedSeconds || 0,
      });
    }
  };

  const handleModeOrPreset = (mode: 'stopwatch' | 'countdown', minutes: number) => {
    onUpdateTimer({
      habitId: activeHabitId,
      mode,
      targetSeconds: minutes * 60,
      startedAtMs: null,
      accumulatedSeconds: 0,
    });
  };

  const handleSave = () => {
    if (!activeHabitId) return;
    const mins = Math.max(1, Math.round(elapsedSeconds / 60));
    onCommitMinutes(activeHabitId, mins, t('timerSessionNote', { clock: formatClock(elapsedSeconds) }));
    onUpdateTimer(null);
    onClose();
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={t('timerDrawerTitle')}
      subtitle={t('timerDrawerSub')}
      maxWidthClass="max-w-md"
    >
      {eligibleHabits.length === 0 ? (
        <div className="text-sm text-[var(--text-muted)] text-center py-6">
          {t('timerNoEligible')}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Habit Selector */}
          <div>
            <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
              {t('timerAttachLabel')}
            </label>
            <select
              value={activeHabitId}
              disabled={isRunning}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedHabitId(nextId);
                if (timer) {
                  onUpdateTimer({ ...timer, habitId: nextId });
                }
              }}
              className="w-full h-10 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-4 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
            >
              {eligibleHabits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.target} {displayUnit(h.unit, lang)})
                </option>
              ))}
            </select>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1.5 rounded-full bg-[var(--bg-inset)] p-1 border border-[var(--border-subtle)]">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => handleModeOrPreset('stopwatch', Math.round(targetSeconds / 60))}
              className={cn(
                'h-8 rounded-full text-xs font-semibold cursor-pointer transition-colors',
                activeMode === 'stopwatch'
                  ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)]'
                  : 'text-[var(--text-secondary)]',
              )}
            >
              {t('timerStopwatch')}
            </button>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => handleModeOrPreset('countdown', Math.round(targetSeconds / 60) || 25)}
              className={cn(
                'h-8 rounded-full text-xs font-semibold cursor-pointer transition-colors',
                activeMode === 'countdown'
                  ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)]'
                  : 'text-[var(--text-secondary)]',
              )}
            >
              {t('timerCountdown')}
            </button>
          </div>

          {activeMode === 'countdown' ? (
            <div className="grid grid-cols-4 gap-1.5">
              {[15, 25, 45, 90].map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={isRunning}
                  onClick={() => handleModeOrPreset('countdown', m)}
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
          ) : null}

          {/* Big Monochrome Clock */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] py-8 text-center">
            <div className="font-mono text-5xl font-bold tracking-tight tabular-nums">
              {formatClock(displaySeconds)}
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

          {/* Controls */}
          <div className="grid grid-cols-3 gap-2">
            <Button
              variant="secondary"
              disabled={elapsedSeconds === 0 && !isRunning}
              onClick={() => onUpdateTimer(null)}
            >
              <RotateCcw className="w-4 h-4" />
              {t('timerResetBtn')}
            </Button>

            <Button variant="primary" onClick={handleToggleRun}>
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
              onClick={handleSave}
            >
              <Check className="w-4 h-4" />
              {t('timerSaveMins', { m: Math.max(1, Math.round(elapsedSeconds / 60)) })}
            </Button>
          </div>
        </div>
      )}
    </ModalSheet>
  );
}
