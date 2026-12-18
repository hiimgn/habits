import type { Dispatch, SetStateAction } from 'react';
import { ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import {
  AppSheet,
  IconButton,
  NumericUnitEditor,
  WheelColumn,
  WheelPickerFrame,
} from '@/components/app';
import {
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { displayHabitName, displayHabitUnit, useI18n } from '@/lib/i18n';
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
} from '@/lib/notifications';
import { cn, createId } from '@/lib/utils';
import type {
  Habit,
  HabitGoalPeriod,
  HabitList,
  HabitReminder,
} from '@/types/habit';
import { ReminderEditorSheet } from './HabitReminderComponents';
import {
  FORM_SELECT_NO_TRUNCATE_CLASS,
  HelpLabel,
  TIMER_HOURS_OPTIONS,
  TIMER_MINUTES_OPTIONS,
  TOUCH_PAD,
} from './habitFormShared';

export interface HabitFormSubSheetsProps {
  editingHabit: Habit | null;
  onClose: () => void;
  onCreateCustomList: (name: string) => Promise<HabitList> | HabitList;
  onArchiveHabit?: (habit: Habit) => Promise<void> | void;
  onDelete?: (habit: Habit) => void;
  unit: string;
  unitPlural: string;
  weekdays: Array<{ jsDay: number; label: string }>;
  setReminders: Dispatch<SetStateAction<HabitReminder[]>>;
  onDeleteReminder: (id: string) => void;
  handleSelectUnit: (nextUnit: string, nextPlural?: string) => void;
  toggleReminderDay: (jsDay: number) => void;
  setCustomPeriodDays: (next: number) => void;
  setGoalPeriod: (next: HabitGoalPeriod) => void;
  setListId: (next: string) => void;
  setStepAmount: (next: number) => void;
  setTimerDefaultMode: (next: 'stopwatch' | 'countdown') => void;
  setTimerDefaultCountdownSeconds: (next: number) => void;
  setTimerSettingsCustomized: (next: boolean) => void;
  customUnitOpen: boolean;
  setCustomUnitOpen: (next: boolean) => void;
  draftSingular: string;
  setDraftSingular: (next: string) => void;
  draftPlural: string;
  setDraftPlural: (next: string) => void;
  customPeriodOpen: boolean;
  setCustomPeriodOpen: (next: boolean) => void;
  draftPeriodDays: string;
  setDraftPeriodDays: (next: string) => void;
  reminderEditorOpen: boolean;
  setReminderEditorOpen: (next: boolean) => void;
  editingReminderId: string | null;
  setEditingReminderId: (next: string | null) => void;
  draftRemHour: number;
  setDraftRemHour: (next: number) => void;
  draftRemMinute: number;
  setDraftRemMinute: (next: number) => void;
  draftRemDays: number[];
  draftRemLabel: string;
  setDraftRemLabel: (next: string) => void;
  remEditingCol: 'hour' | 'minute' | null;
  setRemEditingCol: (next: 'hour' | 'minute' | null) => void;
  createListOpen: boolean;
  setCreateListOpen: (next: boolean) => void;
  draftListName: string;
  setDraftListName: (next: string) => void;
  incrementOpen: boolean;
  setIncrementOpen: (next: boolean) => void;
  draftStep: string;
  setDraftStep: (next: string) => void;
  timerSettingsOpen: boolean;
  setTimerSettingsOpen: (next: boolean) => void;
  draftTimerMode: 'stopwatch' | 'countdown';
  setDraftTimerMode: (next: 'stopwatch' | 'countdown') => void;
  draftCdHour: number;
  setDraftCdHour: (next: number) => void;
  draftCdMinute: number;
  setDraftCdMinute: (next: number) => void;
  cdEditingCol: 'hour' | 'minute' | null;
  setCdEditingCol: (next: 'hour' | 'minute' | null) => void;
  confirmDeleteOpen: boolean;
  setConfirmDeleteOpen: (next: boolean) => void;
}

export function HabitFormSubSheets({
  editingHabit,
  onClose,
  onCreateCustomList,
  onArchiveHabit,
  onDelete,
  unit,
  unitPlural,
  weekdays,
  setReminders,
  onDeleteReminder,
  handleSelectUnit,
  toggleReminderDay,
  setCustomPeriodDays,
  setGoalPeriod,
  setListId,
  setStepAmount,
  setTimerDefaultMode,
  setTimerDefaultCountdownSeconds,
  setTimerSettingsCustomized,
  customUnitOpen,
  setCustomUnitOpen,
  draftSingular,
  setDraftSingular,
  draftPlural,
  setDraftPlural,
  customPeriodOpen,
  setCustomPeriodOpen,
  draftPeriodDays,
  setDraftPeriodDays,
  reminderEditorOpen,
  setReminderEditorOpen,
  editingReminderId,
  setEditingReminderId,
  draftRemHour,
  setDraftRemHour,
  draftRemMinute,
  setDraftRemMinute,
  draftRemDays,
  draftRemLabel,
  setDraftRemLabel,
  remEditingCol,
  setRemEditingCol,
  createListOpen,
  setCreateListOpen,
  draftListName,
  setDraftListName,
  incrementOpen,
  setIncrementOpen,
  draftStep,
  setDraftStep,
  timerSettingsOpen,
  setTimerSettingsOpen,
  draftTimerMode,
  setDraftTimerMode,
  draftCdHour,
  setDraftCdHour,
  draftCdMinute,
  setDraftCdMinute,
  cdEditingCol,
  setCdEditingCol,
  confirmDeleteOpen,
  setConfirmDeleteOpen,
}: HabitFormSubSheetsProps) {
  const { lang, t } = useI18n();

  return (
    <>
      {/* Layer-2 Sub-Modal: Đơn vị tùy chỉnh */}
      <AppSheet
        open={customUnitOpen}
        onClose={() => setCustomUnitOpen(false)}
        size="compact"
        title={t('customUnitTitle')}
        maxWidthClass="max-w-sm"
        primaryAction={{
          label: t('save'),
          disabled: !draftSingular.trim(),
          onClick: () => {
            const s = draftSingular.trim();
            const p = draftPlural.trim();
            if (!s) return;
            handleSelectUnit(s, p && p !== s ? p : '');
            setCustomUnitOpen(false);
          },
        }}
      >
        <div className="space-y-4">
          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t('customUnitSingular')}
              </label>
              <Input
                value={draftSingular}
                onChange={(e) => setDraftSingular(e.target.value)}
                placeholder="ounce"
                autoFocus
                className="rounded-full"
              />
            </div>

            <IconButton
              variant="surface-elevated"
              size="md"
              onClick={() => setDraftPlural(draftSingular)}
              title={t('customUnitPlural')}
              aria-label={t('customUnitPlural')}
              className="h-9 w-9 text-[var(--text-secondary)]"
            >
              <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
            </IconButton>

            <div className="flex-1 space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t('customUnitPlural')}
              </label>
              <Input
                value={draftPlural}
                onChange={(e) => setDraftPlural(e.target.value)}
                placeholder="ounces"
                className="rounded-full"
              />
            </div>
          </div>

          <p className="text-xs text-[var(--text-muted)] text-center">
            {t('customUnitExample', {
              singular: draftSingular.trim() || 'ounce',
              plural: draftPlural.trim() || draftSingular.trim() || 'ounces',
            })}
          </p>
        </div>
      </AppSheet>

      {/* Layer-2 Sub-Modal: Chu kỳ tùy chỉnh */}
      <AppSheet
        open={customPeriodOpen}
        onClose={() => setCustomPeriodOpen(false)}
        size="compact"
        title={t('customPeriodTitle')}
        maxWidthClass="max-w-sm"
        primaryAction={{
          label: t('applyBtn'),
          onClick: () => {
            const safeDays = Math.max(2, Math.min(365, Math.round(Number(draftPeriodDays) || 2)));
            setCustomPeriodDays(safeDays);
            setGoalPeriod('custom');
            setCustomPeriodOpen(false);
          },
        }}
      >
        <div className="space-y-2">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            {t('customPeriodInterval')}
          </label>
          <div className="flex items-center justify-center gap-2">
            <IconButton
              variant="surface-elevated"
              size="md"
              onClick={() =>
                setDraftPeriodDays(String(Math.max(2, (Number(draftPeriodDays) || 2) - 1)))
              }
              aria-label="-1"
            >
              <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
            </IconButton>
            <input
              type="number"
              inputMode="numeric"
              min={2}
              max={365}
              value={draftPeriodDays}
              onChange={(e) => setDraftPeriodDays(e.target.value)}
              className="w-20 h-10 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-center text-base font-bold tabular-nums focus:outline-none"
            />
            <IconButton
              variant="surface-elevated"
              size="md"
              onClick={() =>
                setDraftPeriodDays(String(Math.min(365, (Number(draftPeriodDays) || 2) + 1)))
              }
              aria-label="+1"
            >
              <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
            </IconButton>
          </div>
        </div>
      </AppSheet>

      {/* Layer-2 Sub-Modal: Thêm / Sửa lời nhắc */}
      <ReminderEditorSheet
        open={reminderEditorOpen}
        isEditing={Boolean(editingReminderId)}
        onClose={() => {
          setReminderEditorOpen(false);
          setEditingReminderId(null);
        }}
        onSave={() => {
          if (editingReminderId) {
            setReminders((prev) =>
              prev.map((r) =>
                r.id === editingReminderId
                  ? {
                      ...r,
                      hour: draftRemHour,
                      minute: draftRemMinute,
                      days: [...draftRemDays],
                      label: draftRemLabel.trim() || undefined,
                    }
                  : r,
              ),
            );
          } else {
            setReminders((prev) => [
              ...prev,
              {
                id: createId(),
                hour: draftRemHour,
                minute: draftRemMinute,
                days: [...draftRemDays],
                enabled: true,
                label: draftRemLabel.trim() || undefined,
              },
            ]);
          }
          setReminderEditorOpen(false);
          setEditingReminderId(null);
          void getNotificationPermissionStatus().then((perm) => {
            if (perm === 'prompt') {
              void requestNotificationPermission();
            }
          });
        }}
        onDelete={
          editingReminderId
            ? () => {
                onDeleteReminder(editingReminderId);
                setReminderEditorOpen(false);
                setEditingReminderId(null);
              }
            : undefined
        }
        weekdays={weekdays}
        draftHour={draftRemHour}
        setDraftHour={setDraftRemHour}
        draftMinute={draftRemMinute}
        setDraftMinute={setDraftRemMinute}
        draftDays={draftRemDays}
        onToggleDay={toggleReminderDay}
        draftLabel={draftRemLabel}
        setDraftLabel={setDraftRemLabel}
        editingCol={remEditingCol}
        setEditingCol={setRemEditingCol}
      />

      {/* Layer-2 Sub-Modal: Tạo danh sách */}
      <AppSheet
        open={createListOpen}
        onClose={() => setCreateListOpen(false)}
        size="compact"
        title={t('createListTitle')}
        maxWidthClass="max-w-sm"
        primaryAction={{
          label: t('save'),
          disabled: !draftListName.trim(),
          onClick: () => {
            const clean = draftListName.trim();
            if (!clean) return;
            void Promise.resolve(onCreateCustomList(clean)).then((created) => {
              setListId(created.id);
              setCreateListOpen(false);
            });
          },
        }}
      >
        <Input
          value={draftListName}
          onChange={(e) => setDraftListName(e.target.value)}
          placeholder={t('listNamePlaceholder')}
          autoFocus
          className="rounded-full"
        />
      </AppSheet>

      {/* Layer-2 Sub-Modal: Lượng tăng tùy chỉnh */}
      <AppSheet
        open={incrementOpen}
        onClose={() => setIncrementOpen(false)}
        size="compact"
        title={t('customIncrementTitle')}
        titleHelpText={t('customIncrementHint')}
        maxWidthClass="max-w-sm"
        primaryAction={{
          label: t('applyBtn'),
          onClick: () => {
            const next = Math.max(1, Math.min(9999, Math.round(Number(draftStep) || 1)));
            setStepAmount(next);
            setIncrementOpen(false);
          },
        }}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-center gap-3">
            <div className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] h-12 px-1 overflow-hidden">
              <button
                type="button"
                onClick={() => setDraftStep(String(Math.max(1, (Number(draftStep) || 1) - 1)))}
                aria-label="-1"
                className={cn(
                  TOUCH_PAD,
                  'w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors',
                )}
              >
                <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
              </button>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={9999}
                value={draftStep}
                onChange={(e) => setDraftStep(e.target.value)}
                onBlur={() => {
                  const val = Math.max(1, Math.min(9999, Math.round(Number(draftStep) || 1)));
                  setDraftStep(String(val));
                }}
                className="w-14 h-full bg-transparent text-center text-lg font-bold tabular-nums text-[var(--text-primary)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setDraftStep(String(Math.min(9999, (Number(draftStep) || 1) + 1)))}
                aria-label="+1"
                className={cn(
                  TOUCH_PAD,
                  'w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer transition-colors',
                )}
              >
                <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
            <span className="text-sm font-medium text-[var(--text-secondary)]">
              {displayHabitUnit(unit, unitPlural, Number(draftStep) || 1, lang)}
            </span>
          </div>
        </div>
      </AppSheet>

      {/* Layer-2 Sub-Modal: Cài đặt bộ hẹn giờ */}
      <AppSheet
        open={timerSettingsOpen}
        onClose={() => setTimerSettingsOpen(false)}
        size="compact"
        title={t('timerSettingsLabel')}
        maxWidthClass="max-w-sm"
        primaryAction={{
          label: t('applyBtn'),
          onClick: () => {
            const totalSec = Math.max(60, draftCdHour * 3600 + draftCdMinute * 60);
            setTimerDefaultMode(draftTimerMode);
            setTimerDefaultCountdownSeconds(totalSec);
            setTimerSettingsCustomized(true);
            setTimerSettingsOpen(false);
          },
        }}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <HelpLabel label={t('defaultTimerLabel')} helpText={t('helpTimerSettings')} />
            </div>

            <Select
              value={draftTimerMode}
              onValueChange={(v) => setDraftTimerMode(v as 'stopwatch' | 'countdown')}
            >
              <SelectTrigger
                className={cn(
                  'w-fit min-w-[120px] shrink-0 whitespace-nowrap',
                  FORM_SELECT_NO_TRUNCATE_CLASS,
                  'min-h-[40px] h-10 px-3 bg-[var(--bg-surface-2)]',
                )}
                aria-label={t('defaultTimerLabel')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="stopwatch">{t('timerStopwatchTab')}</SelectItem>
                <SelectItem value="countdown">{t('timerCountdownTab')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
            <div className="text-xs font-medium text-[var(--text-secondary)] text-center">
              {t('defaultCountdownLabel')}
            </div>

            <WheelPickerFrame className="bg-[var(--bg-surface-2)] p-3 flex items-center justify-center gap-3">
              <div className="flex items-center gap-1.5">
                <WheelColumn
                  items={TIMER_HOURS_OPTIONS}
                  value={draftCdHour}
                  onChange={setDraftCdHour}
                  ariaLabel={t('timerUnitHour')}
                  className="w-[54px]"
                  isEditing={cdEditingCol === 'hour'}
                  onStartEdit={() => setCdEditingCol('hour')}
                  renderEditor={() => (
                    <NumericUnitEditor
                      value={draftCdHour}
                      max={23}
                      ariaLabel={t('timerUnitHour')}
                      onCommit={(h) => {
                        setDraftCdHour(h);
                        setCdEditingCol(null);
                      }}
                      onCancel={() => setCdEditingCol(null)}
                    />
                  )}
                />
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('timerUnitHour')}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <WheelColumn
                  items={TIMER_MINUTES_OPTIONS}
                  value={draftCdMinute}
                  onChange={setDraftCdMinute}
                  ariaLabel={t('timerUnitMin')}
                  className="w-[54px]"
                  isEditing={cdEditingCol === 'minute'}
                  onStartEdit={() => setCdEditingCol('minute')}
                  renderEditor={() => (
                    <NumericUnitEditor
                      value={draftCdMinute}
                      max={59}
                      ariaLabel={t('timerUnitMin')}
                      onCommit={(m) => {
                        setDraftCdMinute(m);
                        setCdEditingCol(null);
                      }}
                      onCancel={() => setCdEditingCol(null)}
                    />
                  )}
                />
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('timerUnitMin')}
                </span>
              </div>
            </WheelPickerFrame>
          </div>
        </div>
      </AppSheet>

      {/* Layer-2 Sub-Modal: Delete Confirmation */}
      <AppSheet
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        size="compact"
        title={t('detailDeleteHabit')}
        maxWidthClass="max-w-sm"
        primaryAction={
          editingHabit && onDelete && (editingHabit.archived || !onArchiveHabit)
            ? {
                label: t('delete'),
                variant: 'danger',
                onClick: () => {
                  onDelete(editingHabit);
                  setConfirmDeleteOpen(false);
                  onClose();
                },
              }
            : undefined
        }
        footer={
          editingHabit && onDelete && !editingHabit.archived && onArchiveHabit ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  void onArchiveHabit(editingHabit);
                  setConfirmDeleteOpen(false);
                  onClose();
                }}
                className="min-h-[44px] h-11 px-4 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] active:scale-[0.98] transition-all cursor-pointer"
              >
                {t('archiveAction')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(editingHabit);
                  setConfirmDeleteOpen(false);
                  onClose();
                }}
                className="min-h-[44px] h-11 px-4 rounded-full border border-[var(--destructive)]/45 bg-[var(--destructive)]/12 text-sm font-semibold text-[var(--destructive)] hover:bg-[var(--destructive)]/18 active:scale-[0.98] transition-all cursor-pointer"
              >
                {t('delete')}
              </button>
            </div>
          ) : undefined
        }
      >
        {editingHabit && onDelete ? (
          <div className="space-y-2">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {t('detailDeleteConfirm', { name: displayHabitName(editingHabit.name, lang) })}
            </p>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {t('detailDeleteWarning')}
            </p>
          </div>
        ) : null}
      </AppSheet>
    </>
  );
}
