import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronRight, Repeat, Trash2 } from 'lucide-react';
import { DateTimeWheelPicker } from '@/components/DateTimeWheelPicker';
import {
  AppSheet,
  IconButton,
  SegmentedControl,
  WheelPickerFrame,
} from '@/components/app';
import { ConfirmActionDialog } from '@/components/measure/ConfirmActionDialog';
import {
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from '@/components/ui';
import { parseDateKey } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import {
  MAX_TASK_NOTE_LENGTH,
  formatTaskFullDateWithWeekday,
  normalizeTaskNote,
  normalizeTaskPriority,
  normalizeTaskRecurrence,
} from '@/lib/tasks';
import { cn } from '@/lib/utils';
import type { Habit, TaskPriority, TaskRecurrence } from '@/types/habit';

export interface TaskSavePayload {
  name: string;
  dueDateKey: string | null;
  priority: TaskPriority;
  taskRecurrence: TaskRecurrence;
  note: string;
}

interface TaskFormModalProps {
  open: boolean;
  editingTask: Habit | null;
  defaultDueDateKey: string | null;
  todayKey: string;
  onClose: () => void;
  onSave: (payload: TaskSavePayload, existingId?: string) => Promise<void> | void;
  onDelete?: (task: Habit) => Promise<void> | void;
}

export function TaskFormModal({
  open,
  editingTask,
  defaultDueDateKey,
  todayKey,
  onClose,
  onSave,
  onDelete,
}: TaskFormModalProps) {
  const { lang, t } = useI18n();
  const noteRef = useRef<HTMLTextAreaElement | null>(null);

  const [name, setName] = useState('');
  const [dueDateKey, setDueDateKey] = useState<string>(defaultDueDateKey || todayKey);
  const [noDeadline, setNoDeadline] = useState(false);
  const [priority, setPriority] = useState<TaskPriority>('none');
  const [recurrence, setRecurrence] = useState<TaskRecurrence>('none');
  const [note, setNote] = useState('');

  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [draftPickerDateKey, setDraftPickerDateKey] = useState<string>(todayKey);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const [baseline, setBaseline] = useState<{
    name: string;
    noDeadline: boolean;
    dueDateKey: string;
    priority: TaskPriority;
    recurrence: TaskRecurrence;
    note: string;
  }>({
    name: '',
    noDeadline: false,
    dueDateKey: todayKey,
    priority: 'none',
    recurrence: 'none',
    note: '',
  });

  useEffect(() => {
    if (!open) {
      setDatePickerOpen(false);
      setConfirmDeleteOpen(false);
      return;
    }

    if (editingTask) {
      const nextName = editingTask.name;
      const nextNoDeadline = !editingTask.dueDateKey;
      const nextDue = editingTask.dueDateKey || todayKey;
      const nextPriority = normalizeTaskPriority(editingTask.priority);
      const nextRecurrence = nextNoDeadline
        ? 'none'
        : normalizeTaskRecurrence(editingTask.taskRecurrence);
      const nextNote = normalizeTaskNote(editingTask.note);

      setName(nextName);
      setNoDeadline(nextNoDeadline);
      setDueDateKey(nextDue);
      setDraftPickerDateKey(nextDue);
      setPriority(nextPriority);
      setRecurrence(nextRecurrence);
      setNote(nextNote);
      setBaseline({
        name: nextName,
        noDeadline: nextNoDeadline,
        dueDateKey: nextDue,
        priority: nextPriority,
        recurrence: nextRecurrence,
        note: nextNote,
      });
    } else {
      const nextNoDeadline = defaultDueDateKey === null;
      const nextDue = defaultDueDateKey || todayKey;

      setName('');
      setNoDeadline(nextNoDeadline);
      setDueDateKey(nextDue);
      setDraftPickerDateKey(nextDue);
      setPriority('none');
      setRecurrence('none');
      setNote('');
      setBaseline({
        name: '',
        noDeadline: nextNoDeadline,
        dueDateKey: nextDue,
        priority: 'none',
        recurrence: 'none',
        note: '',
      });
    }
  }, [open, editingTask?.id, defaultDueDateKey, todayKey]);

  useLayoutEffect(() => {
    if (!open) return;
    const el = noteRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(88, Math.max(44, el.scrollHeight))}px`;
  }, [open, note]);

  const todayYear = useMemo(() => parseDateKey(todayKey).getFullYear(), [todayKey]);

  const isDirty = Boolean(
    open &&
      (name !== baseline.name ||
        noDeadline !== baseline.noDeadline ||
        (!noDeadline && dueDateKey !== baseline.dueDateKey) ||
        priority !== baseline.priority ||
        (!noDeadline ? recurrence : 'none') !== baseline.recurrence ||
        note !== baseline.note),
  );

  const submitTask = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onSave(
      {
        name: trimmed,
        dueDateKey: noDeadline ? null : dueDateKey || todayKey,
        priority,
        taskRecurrence: noDeadline ? 'none' : recurrence,
        note: normalizeTaskNote(note).trim(),
      },
      editingTask?.id,
    );
    onClose();
  };

  const priorityOptions = useMemo(
    () => [
      { value: 'none' as const, label: t('taskPriorityNone') },
      {
        value: 'low' as const,
        icon: <span className="w-2 h-2 rounded-full bg-[var(--dot-blue)] shrink-0" aria-hidden="true" />,
        label: t('taskPriorityLow'),
      },
      {
        value: 'medium' as const,
        icon: <span className="w-2 h-2 rounded-full bg-[var(--dot-yellow)] shrink-0" aria-hidden="true" />,
        label: t('taskPriorityMedium'),
      },
      {
        value: 'high' as const,
        icon: <span className="w-2 h-2 rounded-full bg-[var(--dot-red)] shrink-0" aria-hidden="true" />,
        label: t('taskPriorityHigh'),
      },
    ],
    [t],
  );

  return (
    <>
      <AppSheet
        open={open}
        onClose={onClose}
        size="compact"
        title={editingTask ? t('taskFormEditTitle') : t('taskFormCreateTitle')}
        titleHelpText={t('taskFormSubtitle')}
        maxWidthClass="max-w-md"
        dirty={isDirty}
        headerActions={
          editingTask && onDelete ? (
            <IconButton
              variant="ghost"
              size="sm"
              onClick={() => setConfirmDeleteOpen(true)}
              aria-label={t('delete')}
              title={t('delete')}
              className="text-[var(--destructive)] hover:bg-[var(--destructive)]/10"
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.75} />
            </IconButton>
          ) : undefined
        }
        primaryAction={{
          label: editingTask ? t('save') : t('taskCreateBtn'),
          onClick: submitTask,
          disabled: !name.trim(),
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitTask();
          }}
          className="space-y-4"
        >
          {/* 1. Task name */}
          <div>
            <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
              {t('taskNameLabel')}
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('taskNamePlaceholder')}
              required
              autoFocus={!editingTask}
              className="h-11"
            />
          </div>

          {/* 2. Due date */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {t('taskDueDateLabel')}
              </span>
              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer min-h-[44px]">
                <span>{t('taskNoDeadline')}</span>
                <Switch
                  checked={noDeadline}
                  onCheckedChange={(checked) => setNoDeadline(checked)}
                  label={t('taskNoDeadline')}
                />
              </label>
            </div>

            {!noDeadline ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraftPickerDateKey(dueDateKey || todayKey);
                    setDatePickerOpen(true);
                  }}
                  aria-label={t('taskPickDueDateAria')}
                  className="w-full min-h-[44px] px-4 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5 text-[13px] font-medium text-[var(--text-primary)] tabular-nums truncate">
                    <Calendar className="w-4 h-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.75} />
                    <span className="truncate">
                      {formatTaskFullDateWithWeekday(dueDateKey || todayKey, lang)}
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.75} />
                </button>

                <div className="flex items-center justify-between gap-3 pt-0.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                    <Repeat className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.75} />
                    <span>{t('taskRecurrenceLabel')}</span>
                  </span>
                  <Select
                    value={recurrence}
                    onValueChange={(val) => setRecurrence(val as TaskRecurrence)}
                  >
                    <SelectTrigger
                      aria-label={t('taskRecurrenceLabel')}
                      className="w-fit min-w-[136px] h-9 px-3 rounded-lg bg-[var(--bg-inset)] text-xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="end">
                      <SelectItem value="none">{t('taskRecurrenceNone')}</SelectItem>
                      <SelectItem value="daily">{t('taskRecurrenceDaily')}</SelectItem>
                      <SelectItem value="weekly">{t('taskRecurrenceWeekly')}</SelectItem>
                      <SelectItem value="monthly">{t('taskRecurrenceMonthly')}</SelectItem>
                      <SelectItem value="yearly">{t('taskRecurrenceYearly')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ) : null}
          </div>

          {/* 3. Priority */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)] block">
              {t('taskPriorityLabel')}
            </span>
            <SegmentedControl
              value={priority}
              onValueChange={setPriority}
              options={priorityOptions}
              size="sm"
              itemClassName="px-1.5 sm:px-2.5 gap-1 text-xs"
            />
          </div>

          {/* 4. Note */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t('optionalNoteLabel')}
              </label>
              {note.length >= Math.floor(MAX_TASK_NOTE_LENGTH * 0.8) ? (
                <span
                  className={cn(
                    'text-[11px] tabular-nums font-medium',
                    note.length >= MAX_TASK_NOTE_LENGTH
                      ? 'text-[var(--destructive)]'
                      : 'text-[var(--text-muted)]',
                  )}
                >
                  {note.length} / {MAX_TASK_NOTE_LENGTH}
                </span>
              ) : null}
            </div>
            <Textarea
              ref={noteRef}
              rows={1}
              maxLength={MAX_TASK_NOTE_LENGTH}
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, MAX_TASK_NOTE_LENGTH))}
              placeholder={t('taskNotePlaceholder')}
              className="min-h-[44px] max-h-[88px] resize-none overflow-y-auto leading-snug"
            />
          </div>
        </form>

        <ConfirmActionDialog
          open={confirmDeleteOpen}
          title={t('taskDeleteConfirmTitle')}
          description={t('taskDeleteConfirmDesc', { name: editingTask?.name || name })}
          confirmLabel={t('delete')}
          cancelLabel={t('cancel')}
          onCancel={() => setConfirmDeleteOpen(false)}
          onConfirm={() => {
            if (!editingTask || !onDelete) return;
            setConfirmDeleteOpen(false);
            onDelete(editingTask);
            onClose();
          }}
        />
      </AppSheet>

      {/* Layer-2 Sub-sheet for Date-only Wheel Picker */}
      <AppSheet
        open={open && datePickerOpen}
        onClose={() => setDatePickerOpen(false)}
        size="compact"
        closeIcon="back"
        title={t('taskSelectDueDateTitle')}
        maxWidthClass="max-w-md"
        zIndexClass="z-[60]"
        primaryAction={{
          label: t('doneBtn'),
          onClick: () => {
            setDueDateKey(draftPickerDateKey);
            setDatePickerOpen(false);
          },
        }}
      >
        <WheelPickerFrame className="bg-[var(--bg-surface-2)] p-2.5">
          <DateTimeWheelPicker
            dateKey={draftPickerDateKey}
            todayKey={todayKey}
            includeTime={false}
            hour={0}
            minute={0}
            dateWheelMode="ymd"
            visibleRows={5}
            minYear={todayYear - 5}
            maxYear={todayYear + 20}
            onChangeDateKey={setDraftPickerDateKey}
            onChangeHour={() => {}}
            onChangeMinute={() => {}}
          />
        </WheelPickerFrame>
      </AppSheet>
    </>
  );
}
