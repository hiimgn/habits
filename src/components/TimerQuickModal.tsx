import { useState } from 'react';
import { Play, Plus } from 'lucide-react';
import { AppSheet } from '@/components/app';
import { Button, Input } from '@/components/ui';
import {
  formatFullDate,
  formatHoursVerbose,
  hasFractionalMinutes,
  isHoursUnit,
} from '@/lib/date';
import { displayHabitName, displayUnit, useI18n } from '@/lib/i18n';
import type { Habit } from '@/types/habit';

interface TimerQuickModalProps {
  habit: Habit | null;
  selectedDateKey: string;
  currentValue: number;
  onClose: () => void;
  onLogMinutes: (habit: Habit, minutes: number, note?: string) => void;
  onStartTimer: (habit: Habit) => void;
}

export function TimerQuickModal({
  habit,
  selectedDateKey,
  currentValue,
  onClose,
  onLogMinutes,
  onStartTimer,
}: TimerQuickModalProps) {
  const { lang, t } = useI18n();
  const [customMin, setCustomMin] = useState('25');
  const [note, setNote] = useState('');

  const isHours = habit ? isHoursUnit(habit.unit) : false;
  const unit = habit ? displayUnit(habit.unit, lang) : '';
  const shortMin = 'm';
  const minuteUnit = lang === 'vi' ? 'phút' : 'min';
  const useDurationSub =
    habit &&
    isHours &&
    (hasFractionalMinutes(habit.target) ||
      hasFractionalMinutes(currentValue) ||
      (habit.target > 0 && habit.target < 1));
  const subtitleText = habit
    ? useDurationSub
      ? `${formatFullDate(selectedDateKey, lang)} · ${formatHoursVerbose(currentValue, lang)} / ${formatHoursVerbose(habit.target, lang)}`
      : t('quickModalSub', {
          date: formatFullDate(selectedDateKey, lang),
          current: currentValue,
          target: habit.target,
          unit,
        })
    : undefined;

  return (
    <AppSheet
      open={Boolean(habit)}
      onClose={onClose}
      size="compact"
      title={habit ? displayHabitName(habit.name, lang) : ''}
      subtitle={subtitleText}
      maxWidthClass="max-w-md"
      dirty={note.trim().length > 0}
    >
      {habit ? (
        <>
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => {
              onStartTimer(habit);
              onClose();
            }}
          >
            <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
            {t('quickOpenTimerBtn')}
          </Button>

          <div className="space-y-2">
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              {t('quickOrAddTime')}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[15, 30, 45, 60].map((m) => (
                <Button
                  key={m}
                  variant="secondary"
                  onClick={() => {
                    onLogMinutes(habit, m, note.trim());
                    setNote('');
                    onClose();
                  }}
                >
                  +{m}{shortMin}
                </Button>
              ))}
            </div>
          </div>

          <form
            className="space-y-3 pt-1"
            onSubmit={(e) => {
              e.preventDefault();
              const val = Math.max(1, Number(customMin) || 0);
              if (!val) return;
              onLogMinutes(habit, val, note.trim());
              setNote('');
              onClose();
            }}
          >
            <div className="grid grid-cols-3 gap-2">
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={600}
                value={customMin}
                onChange={(e) => setCustomMin(e.target.value)}
                placeholder={t('quickMinutesPlaceholder')}
              />
              <Input
                className="col-span-2"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('quickNotePlaceholder')}
              />
            </div>
            <Button type="submit" variant="outline" className="w-full">
              <Plus className="w-4 h-4" strokeWidth={1.75} />
              {t('quickSubmitAdd', {
                val: Math.max(1, Number(customMin) || 0),
                unit: isHours ? minuteUnit : unit,
              })}
            </Button>
          </form>
        </>
      ) : null}
    </AppSheet>
  );
}
