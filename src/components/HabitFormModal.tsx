import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button, Input, ModalSheet } from '@/components/ui';
import { getWeekdayPickerOrder } from '@/lib/date';
import { displayUnit, useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Habit, HabitDraft, HabitSection, HabitType } from '@/types/habit';

interface HabitFormModalProps {
  open: boolean;
  editingHabit: Habit | null;
  initialValues?: HabitDraft | null;
  onClose: () => void;
  onSave: (values: HabitDraft, existingId?: string) => void;
  onDelete?: (habit: Habit) => void;
}

export function HabitFormModal({
  open,
  editingHabit,
  initialValues,
  onClose,
  onSave,
  onDelete,
}: HabitFormModalProps) {
  const { lang, t } = useI18n();
  const [name, setName] = useState('');
  const [type, setType] = useState<HabitType>('count');
  const [section, setSection] = useState<HabitSection>('daily');
  const [target, setTarget] = useState('1');
  const [unit, setUnit] = useState('lần');
  const [weeklyDays, setWeeklyDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);

  useEffect(() => {
    if (!open) return;
    if (editingHabit) {
      setName(editingHabit.name);
      setType(editingHabit.type);
      setSection(editingHabit.section);
      setTarget(String(editingHabit.target || 1));
      setUnit(displayUnit(editingHabit.unit || 'lần', lang));
      setWeeklyDays(
        editingHabit.weeklyDays?.length ? editingHabit.weeklyDays : [0, 1, 2, 3, 4, 5, 6],
      );
    } else if (initialValues) {
      setName(initialValues.name);
      setType(initialValues.type);
      setSection(initialValues.section);
      setTarget(String(initialValues.target));
      setUnit(displayUnit(initialValues.unit, lang));
      setWeeklyDays(
        initialValues.weeklyDays?.length ? initialValues.weeklyDays : [0, 1, 2, 3, 4, 5, 6],
      );
    } else {
      setName('');
      setType('count');
      setSection('daily');
      setTarget('1');
      setUnit(lang === 'vi' ? 'lần' : 'times');
      setWeeklyDays([0, 1, 2, 3, 4, 5, 6]);
    }
  }, [open, editingHabit, initialValues, lang]);

  const handleTypeChange = (nextType: HabitType) => {
    setType(nextType);
    if (!editingHabit) {
      if (nextType === 'timer') {
        setTarget('45');
        setUnit(lang === 'vi' ? 'phút' : 'min');
        setSection('daily');
      } else if (nextType === 'quit') {
        setTarget('0');
        setUnit(lang === 'vi' ? 'lần' : 'times');
        setSection('other');
      } else if (nextType === 'mood') {
        setTarget('5');
        setUnit('');
        setSection('other');
      } else if (nextType === 'weight') {
        setTarget('0');
        setUnit('kg');
        setSection('other');
      } else {
        setTarget('1');
        setUnit(lang === 'vi' ? 'lần' : 'times');
        setSection('daily');
      }
    }
  };

  const toggleDay = (jsDay: number) => {
    setWeeklyDays((prev) => {
      if (prev.includes(jsDay)) {
        return prev.length > 1 ? prev.filter((d) => d !== jsDay) : prev;
      }
      return [...prev, jsDay];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    let parsedTarget = Math.max(1, Number(target) || 1);
    let cleanUnit =
      unit.trim() ||
      (type === 'timer' ? (lang === 'vi' ? 'phút' : 'min') : lang === 'vi' ? 'lần' : 'times');

    if (type === 'quit') {
      parsedTarget = 0;
      cleanUnit = lang === 'vi' ? 'lần' : 'times';
    } else if (type === 'mood') {
      parsedTarget = 5;
      cleanUnit = '';
    } else if (type === 'weight') {
      parsedTarget = 0;
      cleanUnit = 'kg';
    }

    onSave(
      {
        name: trimmed,
        type,
        section,
        target: parsedTarget,
        unit: cleanUnit,
        weeklyDays,
      },
      editingHabit?.id,
    );
    onClose();
  };

  const isTargetBased = type === 'count' || type === 'timer';
  const subtitle = editingHabit
    ? t('habitFormUnlimited')
    : initialValues
      ? t('habitFormFromSuggestion')
      : t('habitFormUnlimited');

  const presets: Array<{ label: string; values: Omit<HabitDraft, 'weeklyDays'> }> = [
    {
      label: t('presetWater'),
      values: {
        name: lang === 'vi' ? 'Uống nước' : 'Drink Water',
        type: 'count',
        section: 'daily',
        target: 8,
        unit: lang === 'vi' ? 'ly' : 'glasses',
      },
    },
    {
      label: t('presetRead'),
      values: {
        name: lang === 'vi' ? 'Đọc sách' : 'Read',
        type: 'count',
        section: 'daily',
        target: 20,
        unit: lang === 'vi' ? 'trang' : 'pages',
      },
    },
    {
      label: t('presetStudy'),
      values: {
        name: lang === 'vi' ? 'Học bài' : 'Study',
        type: 'timer',
        section: 'daily',
        target: 90,
        unit: lang === 'vi' ? 'phút' : 'min',
      },
    },
    {
      label: t('presetQuitLate'),
      values: {
        name: lang === 'vi' ? 'Ngủ trước 12h' : 'Sleep Early',
        type: 'quit',
        section: 'other',
        target: 0,
        unit: lang === 'vi' ? 'lần' : 'times',
      },
    },
  ];

  const weekdays = getWeekdayPickerOrder(lang);

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={editingHabit ? t('habitFormEditTitle') : t('habitFormCreateTitle')}
      subtitle={subtitle}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {!editingHabit && !initialValues ? (
          <div>
            <label className="text-xs font-medium text-[var(--text-muted)] block mb-2">
              {t('quickPresetsLabel')}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setName(p.values.name);
                    setType(p.values.type);
                    setSection(p.values.section);
                    setTarget(String(p.values.target));
                    setUnit(p.values.unit);
                  }}
                  className="px-3 py-1.5 rounded-full text-xs border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div>
          <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
            {t('habitNameLabel')}
          </label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('habitNamePlaceholder')}
            required
            autoFocus
          />
        </div>

        <div>
          <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
            {t('trackingTypeLabel')}
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'count', title: t('typeCountTitle'), desc: t('typeCountDesc') },
                { id: 'timer', title: t('typeTimerTitle'), desc: t('typeTimerDesc') },
                { id: 'quit', title: t('typeQuitTitle'), desc: t('typeQuitDesc') },
                { id: 'mood', title: t('typeMoodTitle'), desc: t('typeMoodDesc') },
                { id: 'weight', title: t('typeWeightTitle'), desc: t('typeWeightDesc') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleTypeChange(opt.id)}
                className={cn(
                  'rounded-2xl border p-2.5 text-left transition-colors cursor-pointer',
                  type === opt.id
                    ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] border-[var(--border-subtle)]',
                )}
              >
                <div className="text-xs font-semibold">{opt.title}</div>
                <div
                  className={cn(
                    'text-[11px] mt-0.5',
                    type === opt.id ? 'opacity-75' : 'text-[var(--text-muted)]',
                  )}
                >
                  {opt.desc}
                </div>
              </button>
            ))}
          </div>
        </div>

        {isTargetBased ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
                {t('targetPerDayLabel')}
              </label>
              <Input
                type="number"
                min={1}
                max={9999}
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
                {t('unitLabel')}
              </label>
              <Input
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder={t('unitPlaceholder')}
              />
            </div>
          </div>
        ) : null}

        <div>
          <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
            {t('groupLabel')}
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'daily', label: t('dailySection') },
                { id: 'other', label: t('otherSection') },
              ] as const
            ).map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setSection(sec.id)}
                className={cn(
                  'rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer transition-colors',
                  section === sec.id
                    ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
                )}
              >
                {sec.label}
              </button>
            ))}
          </div>
        </div>

        {isTargetBased ? (
          <div>
            <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
              {t('weekdaysLabel')}
            </label>
            <div className="grid grid-cols-7 gap-1.5">
              {weekdays.map((d) => {
                const active = weeklyDays.includes(d.jsDay);
                return (
                  <button
                    key={d.jsDay}
                    type="button"
                    onClick={() => toggleDay(d.jsDay)}
                    className={cn(
                      'h-9 rounded-full border text-xs font-semibold cursor-pointer transition-colors',
                      active
                        ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                        : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-subtle)]',
                    )}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2 pt-2">
          {editingHabit && onDelete ? (
            <Button
              variant="destructive"
              onClick={() => {
                onDelete(editingHabit);
                onClose();
              }}
            >
              <Trash2 className="w-4 h-4" />
              {t('delete')}
            </Button>
          ) : (
            <div />
          )}
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose}>
              {t('cancel')}
            </Button>
            <Button type="submit" variant="primary">
              {editingHabit ? t('saveChangesBtn') : t('createHabitBtn')}
            </Button>
          </div>
        </div>
      </form>
    </ModalSheet>
  );
}
