import { useEffect, useState } from 'react';
import { AppSheet, SlidingPillTrack } from '@/components/app';
import { Input } from '@/components/ui';
import { formatFullDate } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import { MOOD_LEVELS } from '@/lib/mood';
import { cn } from '@/lib/utils';
import type { Habit } from '@/types/habit';

interface MoodPickerModalProps {
  habit: Habit | null;
  selectedDateKey: string;
  currentValue: number | undefined;
  onClose: () => void;
  onSave: (habit: Habit, value: number, note: string) => void;
}

export function MoodPickerModal({
  habit,
  selectedDateKey,
  currentValue,
  onClose,
  onSave,
}: MoodPickerModalProps) {
  const { lang, t } = useI18n();
  const [selected, setSelected] = useState<number>(currentValue ?? 4);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!habit) return;
    setSelected(currentValue ?? 4);
    setNote('');
  }, [habit, currentValue]);

  const isDirty = note.trim().length > 0 || selected !== (currentValue ?? 4);

  return (
    <AppSheet
      open={Boolean(habit)}
      onClose={onClose}
      size="compact"
      title={habit?.name || ''}
      subtitle={t('moodPickerSub', { date: formatFullDate(selectedDateKey, lang) })}
      maxWidthClass="max-w-md"
      dirty={isDirty}
      primaryAction={
        habit
          ? {
              label: t('moodSaveBtn'),
              onClick: () => {
                onSave(habit, selected, note.trim());
                onClose();
              },
            }
          : null
      }
    >
      {habit ? (
        <>
          <SlidingPillTrack
            activeKey={selected}
            className="grid grid-cols-5 gap-1.5"
            pillClassName="rounded-2xl bg-[var(--pill-bg)] shadow-xs"
          >
            {MOOD_LEVELS.map((level) => {
              const Icon = level.icon;
              const active = selected === level.value;
              return (
                <button
                  key={level.value}
                  type="button"
                  data-pill-active={active ? 'true' : undefined}
                  onClick={() => setSelected(level.value)}
                  className={cn(
                    'relative min-h-[64px] rounded-2xl border py-3 px-1 flex flex-col items-center justify-start gap-1.5 cursor-pointer transition-colors active:scale-95',
                    active
                      ? 'bg-transparent text-[var(--pill-fg)] border-transparent'
                      : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <Icon className="w-6 h-6 shrink-0 relative z-10" strokeWidth={1.75} />
                  <span className="relative z-10 flex-1 flex items-center justify-center text-[11px] font-medium leading-tight text-center">
                    {level.label[lang]}
                  </span>
                </button>
              );
            })}
          </SlidingPillTrack>

          <div>
            <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
              {t('optionalNoteLabel')}
            </label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('moodNotePlaceholder')}
            />
          </div>
        </>
      ) : null}
    </AppSheet>
  );
}

interface WeightLogModalProps {
  habit: Habit | null;
  selectedDateKey: string;
  lastValue: number | undefined;
  onClose: () => void;
  onSave: (habit: Habit, kg: number, note: string) => void;
}

export function WeightLogModal({
  habit,
  selectedDateKey,
  lastValue,
  onClose,
  onSave,
}: WeightLogModalProps) {
  const { lang, t } = useI18n();
  const initialKg = lastValue !== undefined ? String(lastValue) : '60';
  const [kgInput, setKgInput] = useState(initialKg);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!habit) return;
    setKgInput(lastValue !== undefined ? String(lastValue) : '60');
    setNote('');
  }, [habit, lastValue]);

  const parsedKg = Number(kgInput);
  const isValidKg = Number.isFinite(parsedKg) && parsedKg >= 20 && parsedKg <= 300;
  const isDirty = note.trim().length > 0 || kgInput !== initialKg;

  const submitWeight = () => {
    if (!habit || !isValidKg) return;
    onSave(habit, Math.round(parsedKg * 10) / 10, note.trim());
    onClose();
  };

  return (
    <AppSheet
      open={Boolean(habit)}
      onClose={onClose}
      size="compact"
      title={habit?.name || ''}
      subtitle={t('weightLogSub', { date: formatFullDate(selectedDateKey, lang) })}
      maxWidthClass="max-w-md"
      dirty={isDirty}
      primaryAction={
        habit
          ? {
              label: t('weightSaveBtn'),
              onClick: submitWeight,
              disabled: !isValidKg,
            }
          : null
      }
    >
      {habit ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitWeight();
          }}
          className="space-y-4"
        >
          <div>
            <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
              {t('weightKgLabel')}
            </label>
            <Input
              type="number"
              inputMode="decimal"
              step="0.1"
              min={20}
              max={300}
              value={kgInput}
              onChange={(e) => setKgInput(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div>
            <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
              {t('optionalNoteLabel')}
            </label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('weightNotePlaceholder')}
            />
          </div>
        </form>
      ) : null}
    </AppSheet>
  );
}
