import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { BottomSheet, SlidingPillTrack } from '@/components/app';
import { Button, Input } from '@/components/ui';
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

  if (!habit) return null;

  return (
    <BottomSheet
      open={Boolean(habit)}
      onClose={onClose}
      title={habit.name}
      subtitle={t('moodPickerSub', { date: formatFullDate(selectedDateKey, lang) })}
      maxWidthClass="max-w-md"
      hideCloseButton
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              onSave(habit, selected, note.trim());
              onClose();
            }}
          >
            <Check className="w-4 h-4" strokeWidth={1.75} />
            {t('moodSaveBtn')}
          </Button>
        </div>
      }
    >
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
                'relative rounded-2xl border py-3 px-1 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors active:scale-95',
                active
                  ? 'bg-transparent text-[var(--pill-fg)] border-transparent'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
              )}
            >
              <Icon className="w-6 h-6 relative z-10" strokeWidth={1.75} />
              <span className="relative z-10 text-[11px] font-medium leading-tight text-center">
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
    </BottomSheet>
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
  const [kgInput, setKgInput] = useState(lastValue !== undefined ? String(lastValue) : '60');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!habit) return;
    setKgInput(lastValue !== undefined ? String(lastValue) : '60');
    setNote('');
  }, [habit, lastValue]);

  if (!habit) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(kgInput);
    if (!Number.isFinite(parsed) || parsed < 20 || parsed > 300) return;
    onSave(habit, Math.round(parsed * 10) / 10, note.trim());
    onClose();
  };

  return (
    <BottomSheet
      open={Boolean(habit)}
      onClose={onClose}
      title={habit.name}
      subtitle={t('weightLogSub', { date: formatFullDate(selectedDateKey, lang) })}
      maxWidthClass="max-w-md"
      hideCloseButton
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
            {t('weightKgLabel')}
          </label>
          <Input
            type="number"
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

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button type="submit" variant="primary">
            <Check className="w-4 h-4" strokeWidth={1.75} />
            {t('weightSaveBtn')}
          </Button>
        </div>
      </form>
    </BottomSheet>
  );
}
