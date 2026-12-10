import { useMemo, useState } from 'react';
import { ChevronRight, Download, Trash2 } from 'lucide-react';
import { EmptyState } from '@/components/app';
import { ConfirmActionDialog } from '@/components/measure/ConfirmActionDialog';
import { useI18n } from '@/lib/i18n';
import {
  formatWeightKgValue,
  formatWeightRecordDateParts,
  normalizeLegacyMeasureRecord,
  sortMeasureEntriesNewestFirst,
} from '@/lib/measureRecords';
import { formatMoodScoreDisplay, resolveMoodFactorLabels } from '@/lib/mood';
import { cn } from '@/lib/utils';
import type { Habit, HabitEntry } from '@/types/habit';

interface MeasureHistoryTabProps {
  entries: readonly HabitEntry[];
  mode?: 'weight' | 'mood';
  habit?: Habit | null;
  unit?: string;
  isReadOnly?: boolean;
  onSelectEntry: (entry: HabitEntry) => void;
  onExportCsv: () => void;
  onDeleteAll: () => Promise<void> | void;
}

/**
 * Shared History tab view for measurement habits (Weight & Mood).
 * Lists records newest-first with CSV Export and Delete All controls at the top.
 */
export function MeasureHistoryTab({
  entries,
  mode = 'weight',
  habit,
  unit = 'kg',
  isReadOnly = false,
  onSelectEntry,
  onExportCsv,
  onDeleteAll,
}: MeasureHistoryTabProps) {
  const { lang, t } = useI18n();
  const [confirmDeleteAllOpen, setConfirmDeleteAllOpen] = useState(false);
  const isMood = mode === 'mood';

  const sortedEntries = useMemo(() => {
    const normalized = isMood
      ? entries.map((e) => normalizeLegacyMeasureRecord(e, 'mood'))
      : entries;
    return sortMeasureEntriesNewestFirst(normalized);
  }, [entries, isMood]);

  const count = sortedEntries.length;

  return (
    <div className="space-y-3.5">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onExportCsv}
          disabled={count === 0}
          className="flex-1 min-h-[44px] h-11 px-4 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-sm font-semibold text-[var(--text-primary)] inline-flex items-center justify-center gap-2 hover:border-[var(--border-strong)] active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer"
        >
          <Download className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
          <span>{t('weightExportBtn')}</span>
        </button>

        {!isReadOnly ? (
          <button
            type="button"
            onClick={() => setConfirmDeleteAllOpen(true)}
            disabled={count === 0}
            className="flex-1 min-h-[44px] h-11 px-4 rounded-full border border-[var(--destructive)]/35 bg-[var(--destructive)]/10 text-sm font-semibold text-[var(--destructive)] inline-flex items-center justify-center gap-2 hover:bg-[var(--destructive)]/16 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer"
          >
            <Trash2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>{t('weightDeleteAllBtn')}</span>
          </button>
        ) : null}
      </div>

      {count === 0 ? (
        <EmptyState compact description={t('weightHistoryEmpty')} />
      ) : (
        <div className="space-y-2">
          {sortedEntries.map((entry) => {
            const { dateTimeDMY } = formatWeightRecordDateParts(entry);
            const cleanNote = (entry.note ?? '').trim();
            const factorText = isMood
              ? resolveMoodFactorLabels(entry.factorIds, habit, lang).join(', ')
              : '';

            return (
              <button
                key={entry.id}
                type="button"
                disabled={isReadOnly}
                onClick={() => {
                  if (!isReadOnly) onSelectEntry(entry);
                }}
                className={cn(
                  'w-full min-h-[44px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3.5 py-3 flex items-center justify-between gap-3 text-left transition-colors',
                  !isReadOnly && 'hover:border-[var(--border-strong)] cursor-pointer active:scale-[0.99]',
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-bold tabular-nums text-[var(--text-primary)]">
                    {isMood
                      ? formatMoodScoreDisplay(entry.value, lang)
                      : `${formatWeightKgValue(entry.value)} ${unit}`}
                  </div>
                  {factorText ? (
                    <div className="text-xs font-medium text-[var(--text-secondary)] truncate mt-0.5">
                      {factorText}
                    </div>
                  ) : null}
                  {cleanNote ? (
                    <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                      {cleanNote}
                    </div>
                  ) : null}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-xs text-[var(--text-muted)] tabular-nums">
                    {dateTimeDMY}
                  </span>
                  {!isReadOnly ? (
                    <ChevronRight
                      className="w-4 h-4 text-[var(--text-muted)] shrink-0"
                      strokeWidth={1.75}
                    />
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <ConfirmActionDialog
        open={confirmDeleteAllOpen}
        title={t('weightDeleteAllTitle')}
        description={
          isMood
            ? t('moodDeleteAllConfirmDesc', { count })
            : t('weightDeleteAllConfirmDesc', { count })
        }
        confirmLabel={t('weightDeleteAllConfirmBtn', { count })}
        cancelLabel={t('cancel')}
        onCancel={() => setConfirmDeleteAllOpen(false)}
        onConfirm={() => {
          void Promise.resolve(onDeleteAll()).finally(() => {
            setConfirmDeleteAllOpen(false);
          });
        }}
      />
    </div>
  );
}
