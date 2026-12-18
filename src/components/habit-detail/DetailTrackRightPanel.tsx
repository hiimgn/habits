import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import {
  Bell,
  Hash,
  Pause,
  Play,
  Plus,
  RotateCw,
  Send,
  SquarePen,
  Timer,
} from 'lucide-react';
import {
  EmptyState,
  QuitOrbitBorder,
  SegmentedProgressBorder,
} from '@/components/app';
import { Button, Input } from '@/components/ui';
import {
  formatHoursVerbose,
  formatQuitSinceTimestamp,
  getQuitElapsedMs,
  hasFractionalMinutes,
  isHabitQuitPaused,
  type SkipMode,
} from '@/lib/date';
import { formatElapsedAriaLabel, formatElapsedFromSeconds } from '@/lib/elapsed';
import { useI18n } from '@/lib/i18n';
import {
  formatWeightKgValue,
  formatWeightRecordDateParts,
} from '@/lib/measureRecords';
import { formatMoodScoreDisplay } from '@/lib/mood';
import type { getProgressRingState } from '@/lib/progressRing';
import { cn } from '@/lib/utils';
import type { Habit, HabitEntry, HabitGoalPeriod, HabitGoalType } from '@/types/habit';
import { formatEntryDateTime } from './habitDetailShared';

export interface DetailTrackRightPanelProps {
  habit: Habit;
  selectedDateKey: string;
  todayKey: string;
  isReadOnly: boolean;
  targetBased: boolean;
  goalType: HabitGoalType;
  goalPeriod: HabitGoalPeriod;
  unit: string;
  target: number;
  isHoursHabit: boolean;
  currentValue: number;
  periodValue: number;
  periodSuffix: string;
  progressPercent: number;
  heroRingState: ReturnType<typeof getProgressRingState> | null;
  selectedDaySkip: SkipMode | undefined;
  selectedMeasureVal: number | undefined;
  latestWeightOnDay: { dateKey: string; value: number } | null;
  selectedDayEntries: HabitEntry[];
  quitDetailDisplay: { line1: string; line2: string; ariaLabel?: string };
  quitMilestone: { label: string | null; percent: number };
  quitHasStartedOnSelected: boolean;
  isQuitPaused: boolean;
  hasScheduledResume: boolean;
  quitOrbitShowDot: boolean;
  quitOrbitRunning: boolean;
  quitOrbitKey: string;
  noteOpen: boolean;
  setNoteOpen: Dispatch<SetStateAction<boolean>>;
  noteInput: string;
  setNoteInput: (next: string) => void;
  onOpenInputModal: () => void;
  onOpenRemindersModal: () => void;
  onOpenTimer?: (habit: Habit) => void;
  onOpenQuitActionModal: (mode: 'reset' | 'pause' | 'resume') => void;
  onOpenQuitEditModal: () => void;
  onOpenWeightEntry?: (habit: Habit, editingEntry: HabitEntry | null) => void;
  onOpenMeasureModal?: (habit: Habit, dateKey: string) => void;
  onAddNote?: (habit: Habit, dateKey: string, note: string) => void;
  onEditEntry: (entry: HabitEntry) => void;
}

export function DetailTrackRightPanel({
  habit,
  selectedDateKey,
  todayKey,
  isReadOnly,
  targetBased,
  goalType,
  goalPeriod,
  unit,
  target,
  isHoursHabit,
  currentValue,
  periodValue,
  periodSuffix,
  progressPercent,
  heroRingState,
  selectedDaySkip,
  selectedMeasureVal,
  latestWeightOnDay,
  selectedDayEntries,
  quitDetailDisplay,
  quitMilestone,
  quitHasStartedOnSelected,
  isQuitPaused,
  hasScheduledResume,
  quitOrbitShowDot,
  quitOrbitRunning,
  quitOrbitKey,
  noteOpen,
  setNoteOpen,
  noteInput,
  setNoteInput,
  onOpenInputModal,
  onOpenRemindersModal,
  onOpenTimer,
  onOpenQuitActionModal,
  onOpenQuitEditModal,
  onOpenWeightEntry,
  onOpenMeasureModal,
  onAddNote,
  onEditEntry,
}: DetailTrackRightPanelProps) {
  const { lang, t } = useI18n();

  const quitOrbitPhaseSec = useMemo(() => {
    if (habit.type !== 'quit' || !habit.quitStartedAt) return 0;
    const elapsedMs = isHabitQuitPaused(habit)
      ? Math.max(0, Date.now() - new Date(habit.quitStartedAt).getTime())
      : getQuitElapsedMs(habit, Date.now());
    return (((elapsedMs % 60000) + 60000) % 60000) / 1000;
  }, [habit, selectedDateKey]);

  const [heroTransitionMs, setHeroTransitionMs] = useState(300);
  const prevHeroTrackRef = useRef<{ contextKey: string; periodValue: number } | null>(null);

  useLayoutEffect(() => {
    const contextKey = `${habit.id}:${selectedDateKey}`;
    const prev = prevHeroTrackRef.current;
    prevHeroTrackRef.current = { contextKey, periodValue };

    if (!prev || prev.contextKey !== contextKey) {
      setHeroTransitionMs(300);
      return;
    }

    const deltaVal = Math.abs(periodValue - prev.periodValue);
    if (deltaVal <= 1e-6) return;

    const denom = target > 0 ? target : 1;
    const deltaRatio = Math.min(1, deltaVal / denom);
    const nextMs = Math.min(850, Math.max(300, Math.round(280 + deltaRatio * 570)));
    setHeroTransitionMs(nextMs);
  }, [habit.id, selectedDateKey, periodValue, target]);

  return (
    <div className="lg:col-span-7 space-y-4">
      <div className="lg:rounded-2xl lg:border lg:border-[var(--border-subtle)] lg:bg-[var(--bg-surface)] lg:p-5 space-y-4">
        {/* Center Hero Progress Box (counter -/+ pinned at bottom footer) */}
        {targetBased ? (
          <div className="flex items-center justify-center py-2">
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                if (!isReadOnly) onOpenInputModal();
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
                    onClick={() => onOpenQuitActionModal('reset')}
                    className="h-12 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] active:scale-[0.98] px-3.5 text-[13px] font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} />
                    <span className="truncate">{t('quitResetBtn')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenQuitActionModal(isQuitPaused ? 'resume' : 'pause')}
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
                        if (!isReadOnly) onOpenQuitEditModal();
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
                          if (!isReadOnly) onOpenQuitActionModal('resume');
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
                    if (!isReadOnly) onOpenQuitEditModal();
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
                onClick={() => onOpenQuitActionModal('reset')}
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

        {/* 4-Button Quick Action Row (# Nhập | Bộ hẹn giờ | 🔔 Lời nhắc | Ghi chú) */}
        {!isReadOnly ? (
          targetBased ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={onOpenInputModal}
                className="flex-1 min-w-0 h-11 lg:h-10 px-3 text-xs sm:text-[13px] font-semibold"
              >
                <Hash className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
                <span className="truncate">{t('detailActionInput')}</span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                onClick={() => onOpenTimer?.(habit)}
                className="flex-1 min-w-0 h-11 lg:h-10 px-3 text-xs sm:text-[13px] font-semibold"
              >
                <Timer className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
                <span className="truncate">{t('detailActionTimer')}</span>
              </Button>

              <Button
                type="button"
                variant={(habit.reminders ?? []).some((r) => r.enabled) ? 'primary' : 'secondary'}
                onClick={onOpenRemindersModal}
                title={t('remindersSectionTitle')}
                aria-label={t('remindersSectionTitle')}
                className="w-11 h-11 lg:w-10 lg:h-10 shrink-0 rounded-full p-0"
              >
                <Bell className="w-4 h-4" strokeWidth={1.75} />
              </Button>

              <Button
                type="button"
                variant={noteOpen ? 'primary' : 'secondary'}
                onClick={() => setNoteOpen((v) => !v)}
                title={t('detailActionNote')}
                aria-label={t('detailActionNote')}
                className="w-11 h-11 lg:w-10 lg:h-10 shrink-0 rounded-full p-0"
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
                  onEditEntry(entry);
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
                    : entry.kind === 'reset' ? (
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
  );
}
