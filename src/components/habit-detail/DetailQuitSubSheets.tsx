import type { Dispatch, SetStateAction } from 'react';
import { AlertCircle, Play, SquarePen, Trash2, X } from 'lucide-react';
import { DateTimeWheelPicker } from '@/components/DateTimeWheelPicker';
import {
  AppSheet,
  ChipBadge,
  IconButton,
  RadioCard,
  WheelPickerFrame,
} from '@/components/app';
import { Button, Input } from '@/components/ui';
import { formatDateKey, formatDateTimeDMY, parseDateKey } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import type { Habit, HabitEntry } from '@/types/habit';

export interface DetailQuitSubSheetsProps {
  habit: Habit;
  todayKey: string;
  nowMs: number;
  isQuitPaused: boolean;
  hasScheduledResume: boolean;
  onQuitResumeAt?: (habit: Habit, atIso: string, note: string) => void;
  onCancelScheduledQuitResume?: (habit: Habit) => void;
  onUpdateQuitStart?: (habit: Habit, newIso: string, afterPolicy: 'delete' | 'keep') => void;
  onDeleteQuitStart?: (habit: Habit) => void;
  quitActionModalOpen: boolean;
  setQuitActionModalOpen: (next: boolean) => void;
  quitActionMode: 'reset' | 'pause' | 'resume';
  setQuitActionMode: (next: 'reset' | 'pause' | 'resume') => void;
  quitActionDateKey: string;
  setQuitActionDateKey: (next: string) => void;
  quitActionHour: number;
  setQuitActionHour: (next: number) => void;
  quitActionMinute: number;
  setQuitActionMinute: (next: number) => void;
  quitActionNoteOpen: boolean;
  setQuitActionNoteOpen: Dispatch<SetStateAction<boolean>>;
  quitActionNote: string;
  setQuitActionNote: (next: string) => void;
  quitActionError: string | null;
  setQuitActionError: (next: string | null) => void;
  onSubmitQuitAction: () => void;
  quitEditModalOpen: boolean;
  setQuitEditModalOpen: (next: boolean) => void;
  quitEditDateKey: string;
  setQuitEditDateKey: (next: string) => void;
  quitEditHour: number;
  setQuitEditHour: (next: number) => void;
  quitEditMinute: number;
  setQuitEditMinute: (next: number) => void;
  quitEditError: string | null;
  setQuitEditError: (next: string | null) => void;
  onSubmitQuitEdit: () => void;
  quitStartConflictOpen: boolean;
  setQuitStartConflictOpen: (next: boolean) => void;
  quitEditPendingIso: string | null;
  setQuitEditPendingIso: (next: string | null) => void;
  quitEditConflictEntries: HabitEntry[];
  setQuitEditConflictEntries: (next: HabitEntry[]) => void;
  quitEditAfterPolicy: 'delete' | 'keep';
  setQuitEditAfterPolicy: (next: 'delete' | 'keep') => void;
}

export function DetailQuitSubSheets({
  habit,
  todayKey,
  nowMs,
  isQuitPaused,
  hasScheduledResume,
  onQuitResumeAt,
  onCancelScheduledQuitResume,
  onUpdateQuitStart,
  onDeleteQuitStart,
  quitActionModalOpen,
  setQuitActionModalOpen,
  quitActionMode,
  setQuitActionMode,
  quitActionDateKey,
  setQuitActionDateKey,
  quitActionHour,
  setQuitActionHour,
  quitActionMinute,
  setQuitActionMinute,
  quitActionNoteOpen,
  setQuitActionNoteOpen,
  quitActionNote,
  setQuitActionNote,
  quitActionError,
  setQuitActionError,
  onSubmitQuitAction,
  quitEditModalOpen,
  setQuitEditModalOpen,
  quitEditDateKey,
  setQuitEditDateKey,
  quitEditHour,
  setQuitEditHour,
  quitEditMinute,
  setQuitEditMinute,
  quitEditError,
  setQuitEditError,
  onSubmitQuitEdit,
  quitStartConflictOpen,
  setQuitStartConflictOpen,
  quitEditPendingIso,
  setQuitEditPendingIso,
  quitEditConflictEntries,
  setQuitEditConflictEntries,
  quitEditAfterPolicy,
  setQuitEditAfterPolicy,
}: DetailQuitSubSheetsProps) {
  const { t } = useI18n();

  const selectedActionDt = parseDateKey(quitActionDateKey);
  selectedActionDt.setHours(quitActionHour, quitActionMinute, 0, 0);
  const isFutureResumeSelection =
    quitActionMode === 'resume' && selectedActionDt.getTime() > nowMs;
  const showResumeNow =
    quitActionMode === 'resume' && (hasScheduledResume || isFutureResumeSelection);
  const primaryLabel =
    quitActionMode === 'reset'
      ? t('quitResetBtn')
      : quitActionMode === 'pause'
        ? t('quitPauseBtn')
        : isFutureResumeSelection
          ? t('quitScheduleResumeBtn')
          : t('quitResumeBtn');

  return (
    <>
      {/* Modal: Ghi nhận mới (Quit Reset / Pause / Resume) */}
      <AppSheet
        open={quitActionModalOpen}
        onClose={() => setQuitActionModalOpen(false)}
        size="compact"
        title={t('quitNewEntryTitle')}
        maxWidthClass="max-w-md"
        dirty={quitActionNote.trim().length > 0}
        primaryAction={{
          label: primaryLabel,
          onClick: onSubmitQuitAction,
        }}
      >
        <div className="space-y-3">
          {quitActionError ? (
            <div className="rounded-2xl border border-[var(--destructive)]/45 bg-[var(--destructive)]/12 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-[var(--destructive)]">
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{quitActionError}</span>
            </div>
          ) : null}

          <div className="space-y-2.5" role="radiogroup">
            <RadioCard
              selected={quitActionMode === 'reset'}
              onSelect={() => {
                setQuitActionMode('reset');
                setQuitActionError(null);
              }}
              title={t('quitResetStartTitle')}
              helpText={t('quitResetStartDesc')}
            />
            <RadioCard
              selected={quitActionMode === 'pause' || quitActionMode === 'resume'}
              onSelect={() => {
                setQuitActionMode(isQuitPaused ? 'resume' : 'pause');
                setQuitActionError(null);
              }}
              title={isQuitPaused ? t('quitResumeTrackingTitle') : t('quitPauseTrackingTitle')}
              helpText={isQuitPaused ? t('quitResumeTrackingDesc') : t('quitPauseTrackingDesc')}
            />
          </div>

          <WheelPickerFrame className="px-2 py-2">
            <DateTimeWheelPicker
              dateKey={quitActionDateKey}
              todayKey={todayKey}
              includeTime={true}
              hour={quitActionHour}
              minute={quitActionMinute}
              visibleRows={5}
              showWeekday={true}
              futureDays={quitActionMode === 'resume' ? 90 : 7}
              onChangeDateKey={(dk) => {
                setQuitActionDateKey(dk);
                setQuitActionError(null);
              }}
              onChangeHour={(h) => {
                setQuitActionHour(h);
                setQuitActionError(null);
              }}
              onChangeMinute={(m) => {
                setQuitActionMinute(m);
                setQuitActionError(null);
              }}
            />
          </WheelPickerFrame>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setQuitActionNoteOpen((v) => !v)}
              className="flex-1 min-h-[44px] h-11 text-xs font-medium"
            >
              {t('skipAttachJournalNote')}
            </Button>
            <Button
              type="button"
              variant={quitActionNoteOpen ? 'primary' : 'secondary'}
              size="icon"
              onClick={() => setQuitActionNoteOpen((v) => !v)}
              aria-label={t('skipAttachJournalNote')}
              className="w-11 h-11 shrink-0"
            >
              <SquarePen className="w-4 h-4" strokeWidth={1.75} />
            </Button>
          </div>

          {quitActionNoteOpen ? (
            <Input
              autoFocus
              value={quitActionNote}
              onChange={(e) => setQuitActionNote(e.target.value)}
              placeholder={t('addQuickNotePlaceholder')}
            />
          ) : null}

          {showResumeNow ? (
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  if (hasScheduledResume) {
                    onCancelScheduledQuitResume?.(habit);
                    setQuitActionModalOpen(false);
                  } else {
                    const nowDt = new Date();
                    setQuitActionDateKey(formatDateKey(nowDt));
                    setQuitActionHour(nowDt.getHours());
                    setQuitActionMinute(nowDt.getMinutes());
                    setQuitActionError(null);
                  }
                }}
                className="min-h-[44px] h-11 text-xs font-semibold text-[var(--text-primary)] px-3"
              >
                <X className="w-3.5 h-3.5 shrink-0 text-[var(--text-primary)]" strokeWidth={1.75} />
                <span className="truncate">{t('quitCancelScheduleBtn')}</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  onQuitResumeAt?.(habit, new Date().toISOString(), quitActionNote);
                  setQuitActionModalOpen(false);
                }}
                className="min-h-[44px] h-11 text-xs font-semibold text-[var(--text-primary)] px-3"
              >
                <Play className="w-3.5 h-3.5 shrink-0 text-[var(--text-primary)]" strokeWidth={1.75} />
                <span className="truncate">{t('quitResumeNowBtn')}</span>
              </Button>
            </div>
          ) : null}
        </div>
      </AppSheet>

      {/* Modal: Sửa ghi nhận (Edit / Delete Quit Start) */}
      <AppSheet
        open={quitEditModalOpen}
        onClose={() => setQuitEditModalOpen(false)}
        size="compact"
        title={t('quitEditEntryTitle')}
        maxWidthClass="max-w-md"
        headerActions={
          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => {
              onDeleteQuitStart?.(habit);
              setQuitEditModalOpen(false);
            }}
            title={t('delete')}
            aria-label={t('delete')}
            className="text-[var(--destructive)] hover:bg-[var(--destructive)]/10"
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.75} />
          </IconButton>
        }
        primaryAction={{
          label: t('save'),
          onClick: onSubmitQuitEdit,
        }}
      >
        <div className="space-y-3">
          {quitEditError ? (
            <div className="rounded-2xl border border-[var(--destructive)]/45 bg-[var(--destructive)]/12 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-[var(--destructive)]">
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{quitEditError}</span>
            </div>
          ) : null}

          <div className="text-xs font-medium text-[var(--text-secondary)] text-center">
            {t('quitResetEntryLabel')}
          </div>

          <WheelPickerFrame className="px-2 py-2">
            <DateTimeWheelPicker
              dateKey={quitEditDateKey}
              todayKey={todayKey}
              includeTime={true}
              hour={quitEditHour}
              minute={quitEditMinute}
              visibleRows={5}
              showWeekday={true}
              onChangeDateKey={(dk) => {
                setQuitEditDateKey(dk);
                setQuitEditError(null);
              }}
              onChangeHour={(h) => {
                setQuitEditHour(h);
                setQuitEditError(null);
              }}
              onChangeMinute={(m) => {
                setQuitEditMinute(m);
                setQuitEditError(null);
              }}
            />
          </WheelPickerFrame>
        </div>
      </AppSheet>

      {/* Modal: Xác nhận xử lý các mục từ bỏ sau ngày bắt đầu mới */}
      <AppSheet
        open={quitStartConflictOpen}
        onClose={() => setQuitStartConflictOpen(false)}
        size="compact"
        title={t('quitEditEntryTitle')}
        maxWidthClass="max-w-md"
        primaryAction={{
          label:
            quitEditAfterPolicy === 'delete'
              ? t('quitDeleteAndSaveBtn')
              : t('quitKeepAndSaveBtn'),
          onClick: () => {
            if (quitEditPendingIso) {
              onUpdateQuitStart?.(habit, quitEditPendingIso, quitEditAfterPolicy);
            }
            setQuitStartConflictOpen(false);
            setQuitEditPendingIso(null);
            setQuitEditConflictEntries([]);
          },
        }}
      >
        <div className="space-y-3.5">
          <div className="text-center space-y-1">
            <div className="text-sm text-[var(--text-primary)]">
              <span className="font-medium">{t('quitNewStartPrefix')} </span>
              <span className="font-bold tabular-nums">
                {quitEditPendingIso ? formatDateTimeDMY(quitEditPendingIso) : ''}
              </span>
            </div>
            <div className="text-xs text-[var(--text-secondary)]">
              {t('quitEditConflictSubtitle')}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 max-h-40 overflow-y-auto space-y-2">
            {quitEditConflictEntries.map((entry) => {
              const badgeLabel =
                entry.kind === 'reset'
                  ? t('quitResetBtn')
                  : entry.kind === 'pause'
                    ? t('quitPauseBtn')
                    : t('quitResumeBtn');
              return (
                <div
                  key={entry.id}
                  className="flex items-center gap-2.5 text-xs"
                >
                  <ChipBadge variant="muted" size="xs" className="rounded-md bg-[var(--bg-surface-elevated)] text-[var(--text-primary)]">
                    {badgeLabel}
                  </ChipBadge>
                  <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatDateTimeDMY(entry.occurredAt)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="space-y-2" role="radiogroup">
            <RadioCard
              compact
              selected={quitEditAfterPolicy === 'delete'}
              onSelect={() => setQuitEditAfterPolicy('delete')}
              title={t('quitDeleteAfterTitle')}
              helpText={t('quitDeleteAfterDesc')}
            />
            <RadioCard
              compact
              selected={quitEditAfterPolicy === 'keep'}
              onSelect={() => setQuitEditAfterPolicy('keep')}
              title={t('quitKeepAfterTitle')}
              helpText={t('quitKeepAfterDesc')}
            />
          </div>
        </div>
      </AppSheet>
    </>
  );
}
