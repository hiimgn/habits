import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { AppSheet, IconButton } from '@/components/app';
import { Input, Switch } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import type { Habit } from '@/types/habit';

interface TaskFormModalProps {
  open: boolean;
  editingTask: Habit | null;
  defaultDueDateKey: string;
  onClose: () => void;
  onSave: (name: string, dueDateKey: string | null, existingId?: string) => void;
  onDelete?: (task: Habit) => void;
}

export function TaskFormModal({
  open,
  editingTask,
  defaultDueDateKey,
  onClose,
  onSave,
  onDelete,
}: TaskFormModalProps) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [dueDateKey, setDueDateKey] = useState(defaultDueDateKey);
  const [noDeadline, setNoDeadline] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setName(editingTask.name);
      if (editingTask.dueDateKey) {
        setNoDeadline(false);
        setDueDateKey(editingTask.dueDateKey);
      } else {
        setNoDeadline(true);
        setDueDateKey(defaultDueDateKey);
      }
    } else {
      setName('');
      setNoDeadline(false);
      setDueDateKey(defaultDueDateKey);
    }
  }, [open, editingTask, defaultDueDateKey]);

  const initialName = editingTask ? editingTask.name : '';
  const initialNoDeadline = editingTask ? !editingTask.dueDateKey : false;
  const initialDue = editingTask?.dueDateKey || defaultDueDateKey;
  const isDirty =
    name !== initialName ||
    noDeadline !== initialNoDeadline ||
    (!noDeadline && dueDateKey !== initialDue);

  const submitTask = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onSave(trimmed, noDeadline ? null : dueDateKey || defaultDueDateKey, editingTask?.id);
    onClose();
  };

  return (
    <AppSheet
      open={open}
      onClose={onClose}
      size="compact"
      title={editingTask ? t('taskFormEditTitle') : t('taskFormCreateTitle')}
      subtitle={t('taskFormSubtitle')}
      maxWidthClass="max-w-md"
      dirty={isDirty}
      headerActions={
        editingTask && onDelete ? (
          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => {
              onDelete(editingTask);
              onClose();
            }}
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
        <div>
          <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
            {t('taskNameLabel')}
          </label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('taskNamePlaceholder')}
            required
            autoFocus
          />
        </div>

        <div className="space-y-2.5">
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
          <Input
            type="date"
            value={dueDateKey}
            disabled={noDeadline}
            onChange={(e) => setDueDateKey(e.target.value)}
            className="disabled:opacity-45"
          />
        </div>
      </form>
    </AppSheet>
  );
}
