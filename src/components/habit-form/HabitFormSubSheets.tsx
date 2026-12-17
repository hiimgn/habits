import type { Dispatch, SetStateAction } from 'react';
import { ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import {
  AppSheet,
  Chip,
  EmptyState,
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
  Switch,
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
import {
  FORM_SELECT_NO_TRUNCATE_CLASS,
  HOUR_OPTIONS,
  HelpLabel,
  MINUTE_OPTIONS,
  TIMER_HOURS_OPTIONS,
  TIMER_MINUTES_OPTIONS,
  TOUCH_PAD,
  formatReminderDays,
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
  sortedReminders: HabitReminder[];
  setReminders: Dispatch<SetStateAction<HabitReminder[]>>;
  onToggleReminderEnabled: (id: string, enabled: boolean) => void;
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
  scheduleOpen: boolean;
  setScheduleOpen: (next: boolean) => void;
  addReminderOpen: boolean;
  setAddReminderOpen: (next: boolean) => void;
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
  sortedReminders,
  setReminders,
  onToggleReminderEnabled,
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
  scheduleOpen,
  setScheduleOpen,
  addReminderOpen,
  setAddReminderOpen,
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

      {/* Layer-2 Sub-Modal: Xem lịch lời nhắc */}
      <AppSheet
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        size="compact"
        title={t('reminderScheduleTitle')}
        maxWidthClass="max-w-sm"
      >
        {sortedReminders.length === 0 ? (
          <EmptyState compact description={t('reminderScheduleEmpty')} />
        ) : (
          <div className="space-y-2">
            {sortedReminders.map((rem) => (
              <div
                key={rem.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="text-sm font-bold tabular-nums">
                    {String(rem.hour).padStart(2, '0')}:{String(rem.minute).padStart(2, '0')}
                    {rem.label ? ` · ${rem.label}` : ''}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {formatReminderDays(rem.days, lang)}
                  </div>
                </div>
                <Switch
                  checked={rem.enabled}
                  onCheckedChange={(checked) => onToggleReminderEnabled(rem.id, checked)}
                  label={t('remindersSectionTitle')}
                />
              </div>
            ))}
          </div>
        )}
      </AppSheet>

      {/* Layer-2 Sub-Modal: Thêm lời nhắc */}
      <AppSheet
        open={addReminderOpen}
        onClose={() => setAddReminderOpen(false)}
        size="compact"
        title={t('addReminderBtn')}
        maxWidthClass="max-w-sm"
        primaryAction={{
          label: t('save'),
          onClick: () => {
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
            setAddReminderOpen(false);
            void getNotificationPermissionStatus().then((perm) => {
              if (perm === 'prompt') {
                void requestNotificationPermission();
              }
            });
          },
        }}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[var(--text-secondary)] text-center">
              {t('reminderTimeLabel')}
            </div>
            <WheelPickerFrame className="bg-[var(--bg-surface-2)] p-3 flex items-center justify-center gap-3">
              <WheelColumn
                items={HOUR_OPTIONS}
                value={draftRemHour}
                onChange={setDraftRemHour}
                ariaLabel="Reminder Hour"
                className="w-[68px]"
                isEditing={remEditingCol === 'hour'}
                onStartEdit={() => setRemEditingCol('hour')}
                renderEditor={() => (
                  <NumericUnitEditor
                    value={draftRemHour}
                    max={23}
                    ariaLabel="Reminder Hour"
                    onCommit={(h) => {
                      setDraftRemHour(h);
                      setRemEditingCol(null);
                    }}
                    onCancel={() => setRemEditingCol(null)}
                  />
                )}
              />
              <span className="text-lg font-bold text-[var(--text-primary)]">:</span>
              <WheelColumn
                items={MINUTE_OPTIONS}
                value={draftRemMinute}
                onChange={setDraftRemMinute}
                ariaLabel="Reminder Minute"
                className="w-[68px]"
                isEditing={remEditingCol === 'minute'}
                onStartEdit={() => setRemEditingCol('minute')}
                renderEditor={() => (
                  <NumericUnitEditor
                    value={draftRemMinute}
                    max={59}
                    ariaLabel="Reminder Minute"
                    onCommit={(m) => {
                      setDraftRemMinute(m);
                      setRemEditingCol(null);
                    }}
                    onCancel={() => setRemEditingCol(null)}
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
                const active = draftRemDays.includes(d.jsDay);
                return (
                  <Chip
                    key={d.jsDay}
                    size="sm"
                    variant={active ? 'selected' : 'default'}
                    onClick={() => toggleReminderDay(d.jsDay)}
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
            value={draftRemLabel}
            onChange={(e) => setDraftRemLabel(e.target.value)}
            placeholder={t('reminderLabelOptional')}
            className="rounded-full"
          />
        </div>
      </AppSheet>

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
