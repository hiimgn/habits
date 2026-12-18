import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { AppSheet, IconButton, type AppSheetStep } from '@/components/app';
import {
  ReminderCardList,
  ReminderEditorBody,
} from '@/components/habit-form/HabitReminderComponents';
import { getWeekdayPickerOrder } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
} from '@/lib/notifications';
import { createId } from '@/lib/utils';
import type { Habit, HabitReminder } from '@/types/habit';

export interface DetailRemindersSheetProps {
  open: boolean;
  habit: Habit;
  onClose: () => void;
  onUpdateHabitReminders?: (habit: Habit, reminders: HabitReminder[]) => Promise<void> | void;
}

export function DetailRemindersSheet({
  open,
  habit,
  onClose,
  onUpdateHabitReminders,
}: DetailRemindersSheetProps) {
  const { lang, t } = useI18n();
  const [stepIndex, setStepIndex] = useState(0);
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [draftHour, setDraftHour] = useState(8);
  const [draftMinute, setDraftMinute] = useState(0);
  const [draftDays, setDraftDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [draftLabel, setDraftLabel] = useState('');
  const [editingCol, setEditingCol] = useState<'hour' | 'minute' | null>(null);

  useEffect(() => {
    if (!open) {
      setStepIndex(0);
      setEditingReminderId(null);
      setEditingCol(null);
    }
  }, [open]);

  const weekdays = useMemo(() => getWeekdayPickerOrder(lang), [lang]);
  const reminders = habit.reminders ?? [];
  const sortedReminders = useMemo(
    () =>
      [...reminders].sort(
        (a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute),
      ),
    [reminders],
  );

  const openAddStep = () => {
    setEditingReminderId(null);
    setDraftHour(8);
    setDraftMinute(0);
    setDraftDays([0, 1, 2, 3, 4, 5, 6]);
    setDraftLabel('');
    setEditingCol(null);
    setStepIndex(1);
  };

  const openEditStep = (rem: HabitReminder) => {
    setEditingReminderId(rem.id);
    setDraftHour(rem.hour);
    setDraftMinute(rem.minute);
    setDraftDays(rem.days.length > 0 ? [...rem.days] : [0, 1, 2, 3, 4, 5, 6]);
    setDraftLabel(rem.label ?? '');
    setEditingCol(null);
    setStepIndex(1);
  };

  const toggleDraftDay = (jsDay: number) => {
    setDraftDays((prev) => {
      if (prev.includes(jsDay)) {
        return prev.length > 1 ? prev.filter((d) => d !== jsDay) : prev;
      }
      return [...prev, jsDay];
    });
  };

  const handleToggleEnabled = (id: string, enabled: boolean) => {
    const next = reminders.map((r) => (r.id === id ? { ...r, enabled } : r));
    void onUpdateHabitReminders?.(habit, next);
    if (enabled) {
      void getNotificationPermissionStatus().then((perm) => {
        if (perm === 'prompt') {
          void requestNotificationPermission();
        }
      });
    }
  };

  const handleSaveEditor = () => {
    let next: HabitReminder[];
    if (editingReminderId) {
      next = reminders.map((r) =>
        r.id === editingReminderId
          ? {
              ...r,
              hour: draftHour,
              minute: draftMinute,
              days: [...draftDays],
              label: draftLabel.trim() || undefined,
            }
          : r,
      );
    } else {
      next = [
        ...reminders,
        {
          id: createId(),
          hour: draftHour,
          minute: draftMinute,
          days: [...draftDays],
          enabled: true,
          label: draftLabel.trim() || undefined,
        },
      ];
    }
    void onUpdateHabitReminders?.(habit, next);
    setEditingReminderId(null);
    setEditingCol(null);
    setStepIndex(0);
    void getNotificationPermissionStatus().then((perm) => {
      if (perm === 'prompt') {
        void requestNotificationPermission();
      }
    });
  };

  const handleDeleteEditor = () => {
    if (!editingReminderId) return;
    const next = reminders.filter((r) => r.id !== editingReminderId);
    void onUpdateHabitReminders?.(habit, next);
    setEditingReminderId(null);
    setEditingCol(null);
    setStepIndex(0);
  };

  const steps: AppSheetStep[] = [
    {
      id: 'list',
      title: t('remindersSectionTitle'),
      headerActions: (
        <IconButton
          variant="surface-elevated"
          size="sm"
          onClick={openAddStep}
          aria-label={t('addReminderBtn')}
          title={t('addReminderBtn')}
        >
          <Plus className="w-4 h-4" strokeWidth={2} />
        </IconButton>
      ),
      primaryAction: null,
    },
    {
      id: 'editor',
      title: editingReminderId ? t('editReminderTitle') : t('addReminderBtn'),
      headerActions: editingReminderId ? (
        <IconButton
          variant="surface-elevated"
          size="sm"
          onClick={handleDeleteEditor}
          aria-label={t('deleteReminderAria')}
          title={t('deleteReminderAria')}
        >
          <Trash2 className="w-4 h-4" strokeWidth={1.75} />
        </IconButton>
      ) : null,
      primaryAction: {
        label: t('save'),
        onClick: handleSaveEditor,
      },
    },
  ];

  return (
    <AppSheet
      open={open}
      onClose={onClose}
      size="compact"
      title={t('remindersSectionTitle')}
      maxWidthClass="max-w-sm"
      steps={steps}
      step={stepIndex}
      onStepChange={(next) => {
        setStepIndex(next);
        if (next === 0) {
          setEditingReminderId(null);
          setEditingCol(null);
        }
      }}
    >
      {stepIndex === 0 ? (
        <ReminderCardList
          sortedReminders={sortedReminders}
          onEditReminder={openEditStep}
          onToggleReminderEnabled={handleToggleEnabled}
          emptyVariant="empty-state"
        />
      ) : (
        <ReminderEditorBody
          weekdays={weekdays}
          draftHour={draftHour}
          setDraftHour={setDraftHour}
          draftMinute={draftMinute}
          setDraftMinute={setDraftMinute}
          draftDays={draftDays}
          onToggleDay={toggleDraftDay}
          draftLabel={draftLabel}
          setDraftLabel={setDraftLabel}
          editingCol={editingCol}
          setEditingCol={setEditingCol}
        />
      )}
    </AppSheet>
  );
}
