import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Pencil,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { Button, Input, ModalSheet, getIntensityBarStyle } from '@/components/ui';
import {
  buildHabitTotalsByDate,
  buildMeasureByDate,
  buildQuitResetDates,
  calculateHabitStreaks,
  formatDurationVerbose,
  formatMonthYear,
  getIntensityLevel,
  getLatestMeasureOnOrBefore,
  getMeasureIntensity,
  getMonthCalendarGrid,
  getQuitDayIntensity,
  getWeekdayHeaders,
  isTargetHabit,
  parseDateKey,
} from '@/lib/date';
import { displayUnit, useI18n } from '@/lib/i18n';
import { getMoodLabel } from '@/lib/mood';
import { cn } from '@/lib/utils';
import type { Habit, HabitEntry } from '@/types/habit';

interface HabitDetailSheetProps {
  habit: Habit | null;
  entries: HabitEntry[];
  todayKey: string;
  nowMs: number;
  onClose: () => void;
  onEditHabit: (habit: Habit) => void;
  onToggleOrAdjustDay: (habit: Habit, dateKey: string) => void;
  onAddNote: (habit: Habit, dateKey: string, note: string) => void;
  onDeleteEntry: (entryId: string) => void;
}

export function HabitDetailSheet({
  habit,
  entries,
  todayKey,
  nowMs,
  onClose,
  onEditHabit,
  onToggleOrAdjustDay,
  onAddNote,
  onDeleteEntry,
}: HabitDetailSheetProps) {
  const { lang, t } = useI18n();
  const initialDate = parseDateKey(todayKey);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth0, setViewMonth0] = useState(initialDate.getMonth());
  const [noteInput, setNoteInput] = useState('');

  const totalsByDate = useMemo(
    () => (habit ? buildHabitTotalsByDate(entries, habit.id) : new Map<string, number>()),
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
  const habitEntries = useMemo(
    () =>
      habit
        ? entries
            .filter((e) => !e.deletedAt && e.habitId === habit.id)
            .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
        : [],
    [entries, habit],
  );

  if (!habit) return null;

  const isMeasure = habit.type === 'mood' || habit.type === 'weight';
  const targetBased = isTargetHabit(habit);
  const unit = displayUnit(habit.unit, lang);
  const { currentStreak, bestStreak } = calculateHabitStreaks(habit, totalsByDate, todayKey, nowMs);
  const grid = getMonthCalendarGrid(viewYear, viewMonth0);
  const weekdayHeaders = getWeekdayHeaders(lang);
  const target = Math.max(1, habit.target);

  const monthPrefix = `${viewYear}-${String(viewMonth0 + 1).padStart(2, '0')}`;
  let monthSuccessDays = 0;
  let monthTotalValue = 0;
  let monthMeasureSum = 0;
  let monthMeasureCount = 0;
  const daysInMonth = new Date(viewYear, viewMonth0 + 1, 0).getDate();
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dk = `${monthPrefix}-${String(d).padStart(2, '0')}`;
    if (dk > todayKey) break;
    if (habit.type === 'quit') {
      if (getQuitDayIntensity(habit, dk, todayKey, resetDates, habitEntries) === 4) {
        monthSuccessDays += 1;
      }
    } else if (isMeasure) {
      const mVal = measureByDate.get(dk);
      if (mVal !== undefined) {
        monthMeasureSum += mVal;
        monthMeasureCount += 1;
      }
    } else {
      const val = totalsByDate.get(dk) || 0;
      monthTotalValue += val;
      if (val >= target) monthSuccessDays += 1;
    }
  }

  const latestMeasure = isMeasure ? getLatestMeasureOnOrBefore(measureByDate, todayKey) : null;
  const resetHistory = habitEntries.filter((e) => e.kind === 'reset');

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth0 + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth0(dt.getMonth());
  };

  return (
    <ModalSheet
      open={Boolean(habit)}
      onClose={onClose}
      title={habit.name}
      subtitle={
        habit.type === 'quit'
          ? t('detailQuitSub')
          : habit.type === 'mood'
            ? t('detailMoodSub')
            : habit.type === 'weight'
              ? t('detailWeightSub')
              : t('detailTargetSub', { target: habit.target, unit })
      }
      maxWidthClass="max-w-xl"
    >
      {/* Top Action + KPI Row */}
      <div className="flex items-center justify-between gap-2">
        {isMeasure ? (
          <div className="grid grid-cols-3 gap-2 flex-1">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">{t('kpiLoggedDaysMonth')}</div>
              <div className="text-lg font-bold tabular-nums mt-0.5">
                {monthMeasureCount} {t('daysUnit')}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">{t('kpiLatest')}</div>
              <div className="text-lg font-bold tabular-nums mt-0.5 truncate">
                {latestMeasure
                  ? habit.type === 'mood'
                    ? getMoodLabel(latestMeasure.value, lang)
                    : `${latestMeasure.value} kg`
                  : t('notLogged')}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">{t('kpiMonthAvg')}</div>
              <div className="text-lg font-bold tabular-nums mt-0.5">
                {monthMeasureCount > 0
                  ? habit.type === 'mood'
                    ? (monthMeasureSum / monthMeasureCount).toFixed(1)
                    : `${(monthMeasureSum / monthMeasureCount).toFixed(1)} kg`
                  : '—'}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 flex-1">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">{t('kpiCurrentStreak')}</div>
              <div className="text-lg font-bold tabular-nums flex items-center gap-1 mt-0.5">
                {currentStreak}
                <Flame className="w-4 h-4 fill-current" />
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">{t('kpiBestStreak')}</div>
              <div className="text-lg font-bold tabular-nums mt-0.5">
                {bestStreak} {t('daysUnit')}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">
                {habit.type === 'quit' ? t('kpiCleanDays') : t('kpiMonthDone')}
              </div>
              <div className="text-lg font-bold tabular-nums mt-0.5">
                {habit.type === 'quit'
                  ? `${monthSuccessDays} ${t('daysUnit')}`
                  : `${monthSuccessDays} ${t('daysUnit')} · ${monthTotalValue} ${unit}`}
              </div>
            </div>
          </div>
        )}
        <Button
          variant="secondary"
          size="icon"
          title={t('editHabitTitle')}
          onClick={() => {
            onClose();
            onEditHabit(habit);
          }}
        >
          <Pencil className="w-4 h-4" />
        </Button>
      </div>

      {/* Interactive Monthly Calendar Heatmap */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold">
            {formatMonthYear(viewYear, viewMonth0, lang)}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="h-7 w-7 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center hover:bg-[var(--bg-surface-2)] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="h-7 w-7 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center hover:bg-[var(--bg-surface-2)] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] text-[var(--text-muted)] mb-1.5">
          {weekdayHeaders.map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {grid.map((cell) => {
            const val = totalsByDate.get(cell.dateKey) || 0;
            const mVal = measureByDate.get(cell.dateKey);
            const level =
              habit.type === 'quit'
                ? getQuitDayIntensity(habit, cell.dateKey, todayKey, resetDates, habitEntries)
                : isMeasure
                  ? getMeasureIntensity(habit.type, mVal)
                  : getIntensityLevel(val / target);
            const isToday = cell.dateKey === todayKey;
            const clickable = targetBased && cell.inMonth && cell.dateKey <= todayKey;

            return (
              <button
                key={cell.dateKey}
                type="button"
                disabled={!clickable}
                onClick={() => onToggleOrAdjustDay(habit, cell.dateKey)}
                title={
                  habit.type === 'quit'
                    ? cell.dateKey
                    : isMeasure
                      ? `${cell.dateKey}: ${
                          mVal !== undefined
                            ? habit.type === 'mood'
                              ? getMoodLabel(mVal, lang)
                              : `${mVal} kg`
                            : t('notLogged')
                        }`
                      : t('detailDayTooltip', {
                          date: cell.dateKey,
                          val,
                          target: habit.target,
                          unit,
                        })
                }
                style={{
                  backgroundColor: cell.inMonth ? getIntensityBarStyle(level) : 'transparent',
                }}
                className={cn(
                  'h-8 rounded-lg text-[11px] font-medium tabular-nums flex items-center justify-center transition-all',
                  !cell.inMonth && 'opacity-20 pointer-events-none',
                  cell.inMonth && level >= 3
                    ? 'text-[var(--pill-fg)] font-semibold'
                    : 'text-[var(--text-secondary)]',
                  isToday && 'ring-1 ring-[var(--text-primary)]',
                  clickable && 'cursor-pointer hover:opacity-85',
                )}
              >
                {cell.dayNumber}
              </button>
            );
          })}
        </div>
        {targetBased ? (
          <p className="text-[11px] text-[var(--text-muted)] mt-2.5">{t('monthTipBackfill')}</p>
        ) : null}
      </div>

      {/* Quit Streak History */}
      {habit.type === 'quit' ? (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[var(--text-secondary)]">
            {t('quitHistoryTitle', { count: resetHistory.length })}
          </div>
          {resetHistory.length === 0 ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 text-xs text-[var(--text-muted)]">
              {t('quitHistoryEmpty')}
            </div>
          ) : (
            <div className="space-y-1.5">
              {resetHistory.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold tabular-nums">
                      {t('keptForDuration', {
                        duration: formatDurationVerbose(item.value, lang),
                      })}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                      {item.dateKey} {item.note ? `· ${item.note}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteEntry(item.id)}
                    className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    title={t('deleteRecord')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Quick Note Composer */}
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = noteInput.trim();
          if (!trimmed) return;
          onAddNote(habit, todayKey, trimmed);
          setNoteInput('');
        }}
      >
        <Input
          value={noteInput}
          onChange={(e) => setNoteInput(e.target.value)}
          placeholder={t('addQuickNotePlaceholder')}
        />
        <Button type="submit" variant="primary" size="icon" title={t('saveNote')}>
          <Send className="w-4 h-4" />
        </Button>
      </form>

      {/* Recent Activity Log */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            {t('recentActivityTitle', { count: habitEntries.length })}
          </span>
          {targetBased ? (
            <button
              type="button"
              onClick={() => onToggleOrAdjustDay(habit, todayKey)}
              className="inline-flex items-center gap-1 text-xs text-[var(--text-primary)] hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t('logTodayBtn')}
            </button>
          ) : null}
        </div>
        {habitEntries.length === 0 ? (
          <div className="text-xs text-[var(--text-muted)] py-2">{t('noActivityYet')}</div>
        ) : (
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {habitEntries.slice(0, 20).map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium flex items-center gap-2">
                    <span className="text-[var(--text-muted)] tabular-nums">{entry.dateKey}</span>
                    {entry.kind === 'progress' ? (
                      <span className="tabular-nums">
                        +{entry.value} {unit}
                      </span>
                    ) : entry.kind === 'measure' ? (
                      <span className="tabular-nums">
                        {habit.type === 'mood'
                          ? getMoodLabel(entry.value, lang)
                          : `${entry.value} kg`}
                      </span>
                    ) : entry.kind === 'reset' ? (
                      <span>
                        {t('resetWithDuration', {
                          duration: formatDurationVerbose(entry.value, lang),
                        })}
                      </span>
                    ) : (
                      <span>{t('noteLabel')}</span>
                    )}
                  </div>
                  {entry.note ? (
                    <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 break-words">
                      {entry.note}
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteEntry(entry.id)}
                  className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                  title={t('delete')}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
