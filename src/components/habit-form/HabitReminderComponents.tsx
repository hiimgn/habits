import { Trash2 } from 'lucide-react';
import {
  AppSheet,
  Chip,
  EmptyState,
  IconButton,
  NumericUnitEditor,
  WheelColumn,
  WheelPickerFrame,
} from '@/components/app';
import { Input, Switch } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import type { HabitReminder } from '@/types/habit';
import {
  HOUR_OPTIONS,
  MINUTE_OPTIONS,
  formatReminderDays,
} from './habitFormShared';

export function ReminderCardList({
  sortedReminders,
  onEditReminder,
  onToggleReminderEnabled,
  emptyVariant = 'inline',
}: {
  sortedReminders: HabitReminder[];
  onEditReminder: (reminder: HabitReminder) => void;
  onToggleReminderEnabled: (id: string, enabled: boolean) => void;
  emptyVariant?: 'inline' | 'empty-state';
}) {
  const { lang, t } = useI18n();

  if (sortedReminders.length === 0) {
    if (emptyVariant === 'empty-state') {
      return <EmptyState compact description={t('reminderScheduleEmpty')} />;
    }
    return (
      <p className="text-xs text-[var(--text-muted)] py-1">
        {t('reminderScheduleEmpty')}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {sortedReminders.map((rem) => {
        const timeStr = `${String(rem.hour).padStart(2, '0')}:${String(rem.minute).padStart(2, '0')}`;
        const fullTitle = rem.label ? `${timeStr} · ${rem.label}` : timeStr;
        return (
          <div
            key={rem.id}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors hover:border-[var(--border-strong)]/60"
          >
            <button
              type="button"
              onClick={() => onEditReminder(rem)}
              aria-label={`${t('editReminderTitle')} ${fullTitle}`}
              className="flex-1 min-w-0 min-h-[44px] -my-1.5 py-1.5 text-left flex flex-col justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded-lg"
            >
              <div className="text-sm font-bold tabular-nums text-[var(--text-primary)] truncate">
                {timeStr}
                {rem.label ? ` · ${rem.label}` : ''}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">
                {formatReminderDays(rem.days, lang)}
              </div>
            </button>

            <Switch
              checked={rem.enabled}
              onCheckedChange={(checked) => onToggleReminderEnabled(rem.id, checked)}
              label={t('remindersSectionTitle')}
            />
          </div>
        );
      })}
    </div>
  );
}

export interface ReminderEditorBodyProps {
  weekdays: Array<{ jsDay: number; label: string }>;
  draftHour: number;
  setDraftHour: (next: number) => void;
  draftMinute: number;
  setDraftMinute: (next: number) => void;
  draftDays: number[];
  onToggleDay: (jsDay: number) => void;
  draftLabel: string;
  setDraftLabel: (next: string) => void;
  editingCol: 'hour' | 'minute' | null;
  setEditingCol: (next: 'hour' | 'minute' | null) => void;
}

export function ReminderEditorBody({
  weekdays,
  draftHour,
  setDraftHour,
  draftMinute,
  setDraftMinute,
  draftDays,
  onToggleDay,
  draftLabel,
  setDraftLabel,
  editingCol,
  setEditingCol,
}: ReminderEditorBodyProps) {
  const { t } = useI18n();

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-[var(--text-secondary)] text-center">
          {t('reminderTimeLabel')}
        </div>
        <WheelPickerFrame className="bg-[var(--bg-surface-2)] p-3 flex items-center justify-center gap-3">
          <WheelColumn
            items={HOUR_OPTIONS}
            value={draftHour}
            onChange={setDraftHour}
            ariaLabel="Reminder Hour"
            className="w-[68px]"
            isEditing={editingCol === 'hour'}
            onStartEdit={() => setEditingCol('hour')}
            renderEditor={() => (
              <NumericUnitEditor
                value={draftHour}
                max={23}
                ariaLabel="Reminder Hour"
                onCommit={(h) => {
                  setDraftHour(h);
                  setEditingCol(null);
                }}
                onCancel={() => setEditingCol(null)}
              />
            )}
          />
          <span className="text-lg font-bold text-[var(--text-primary)]">:</span>
          <WheelColumn
            items={MINUTE_OPTIONS}
            value={draftMinute}
            onChange={setDraftMinute}
            ariaLabel="Reminder Minute"
            className="w-[68px]"
            isEditing={editingCol === 'minute'}
            onStartEdit={() => setEditingCol('minute')}
            renderEditor={() => (
              <NumericUnitEditor
                value={draftMinute}
                max={59}
                ariaLabel="Reminder Minute"
                onCommit={(m) => {
                  setDraftMinute(m);
                  setEditingCol(null);
                }}
                onCancel={() => setEditingCol(null)}
              />
            )}
          />
        </WheelPickerFrame>
      </div>

      <div className="space-y-1.5">
        <div className="text-xs font-medium text-[var(--text-secondary)]">
          {t('reminderDaysLabel')}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {weekdays.map((d) => {
            const active = draftDays.includes(d.jsDay);
            return (
              <Chip
                key={d.jsDay}
                size="sm"
                variant={active ? 'selected' : 'default'}
                onClick={() => onToggleDay(d.jsDay)}
                aria-pressed={active}
                className="w-full h-9 px-0 font-semibold"
              >
                {d.label}
              </Chip>
            );
          })}
        </div>
      </div>

      <Input
        value={draftLabel}
        onChange={(e) => setDraftLabel(e.target.value)}
        placeholder={t('reminderLabelOptional')}
        className="rounded-full"
      />
    </div>
  );
}

export interface ReminderEditorSheetProps extends ReminderEditorBodyProps {
  open: boolean;
  isEditing: boolean;
  onClose: () => void;
  onSave: () => void;
  onDelete?: () => void;
}

export function ReminderEditorSheet({
  open,
  isEditing,
  onClose,
  onSave,
  onDelete,
  ...bodyProps
}: ReminderEditorSheetProps) {
  const { t } = useI18n();

  return (
    <AppSheet
      open={open}
      onClose={onClose}
      size="compact"
      title={isEditing ? t('editReminderTitle') : t('addReminderBtn')}
      maxWidthClass="max-w-sm"
      headerActions={
        isEditing && onDelete ? (
          <IconButton
            variant="surface-elevated"
            size="sm"
            onClick={onDelete}
            aria-label={t('deleteReminderAria')}
            title={t('deleteReminderAria')}
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.75} />
          </IconButton>
        ) : undefined
      }
      primaryAction={{
        label: t('save'),
        onClick: onSave,
      }}
    >
      <ReminderEditorBody {...bodyProps} />
    </AppSheet>
  );
}
