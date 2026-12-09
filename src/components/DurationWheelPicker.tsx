import { useState } from 'react';
import {
  NumericUnitEditor,
  WheelColumn,
  type WheelOption,
} from '@/components/app/WheelPicker';
import { useI18n } from '@/lib/i18n';

const HOURS_0_23: WheelOption<number>[] = Array.from({ length: 24 }, (_, h) => ({
  value: h,
  label: String(h),
}));

const MINS_SECS_0_59: WheelOption<number>[] = Array.from({ length: 60 }, (_, n) => ({
  value: n,
  label: String(n),
}));

interface DurationWheelPickerProps {
  totalSeconds: number;
  onChangeTotalSeconds: (nextTotalSeconds: number) => void;
}

export function DurationWheelPicker({
  totalSeconds,
  onChangeTotalSeconds,
}: DurationWheelPickerProps) {
  const { t } = useI18n();
  const [editingUnit, setEditingUnit] = useState<'hour' | 'minute' | 'second' | null>(null);

  const safeTotal = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.min(23, Math.floor(safeTotal / 3600));
  const minutes = Math.floor((safeTotal % 3600) / 60);
  const seconds = safeTotal % 60;

  const emit = (h: number, m: number, s: number) => {
    onChangeTotalSeconds(h * 3600 + m * 60 + s);
  };

  return (
    <div className="relative py-1 select-none">
      {/* Unified full-width center highlight pill matching reference video */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-1 top-1/2 -translate-y-1/2 h-[44px] rounded-2xl bg-[var(--bg-surface-elevated)] ring-1 ring-[var(--border-subtle)]/70"
      />

      <div className="relative z-10 grid grid-cols-3 gap-1 px-3 sm:px-6 items-center">
        {/* Hours */}
        <div className="flex items-center justify-center gap-1">
          <WheelColumn
            items={HOURS_0_23}
            value={hours}
            onChange={(nextH) => emit(nextH, minutes, seconds)}
            ariaLabel={t('timerUnitHour')}
            visibleRows={5}
            showHighlight={false}
            className="w-12 sm:w-14"
            isEditing={editingUnit === 'hour'}
            onStartEdit={() => setEditingUnit('hour')}
            renderEditor={() => (
              <NumericUnitEditor
                value={hours}
                max={23}
                ariaLabel={t('timerUnitHour')}
                onCommit={(nextH) => {
                  emit(nextH, minutes, seconds);
                  setEditingUnit(null);
                }}
                onCancel={() => setEditingUnit(null)}
              />
            )}
          />
          <span className="text-xs sm:text-[13px] font-medium text-[var(--text-secondary)] pointer-events-none">
            {t('timerUnitHour')}
          </span>
        </div>

        {/* Minutes */}
        <div className="flex items-center justify-center gap-1">
          <WheelColumn
            items={MINS_SECS_0_59}
            value={minutes}
            onChange={(nextM) => emit(hours, nextM, seconds)}
            ariaLabel={t('timerUnitMin')}
            visibleRows={5}
            showHighlight={false}
            className="w-12 sm:w-14"
            isEditing={editingUnit === 'minute'}
            onStartEdit={() => setEditingUnit('minute')}
            renderEditor={() => (
              <NumericUnitEditor
                value={minutes}
                max={59}
                ariaLabel={t('timerUnitMin')}
                onCommit={(nextM) => {
                  emit(hours, nextM, seconds);
                  setEditingUnit(null);
                }}
                onCancel={() => setEditingUnit(null)}
              />
            )}
          />
          <span className="text-xs sm:text-[13px] font-medium text-[var(--text-secondary)] pointer-events-none">
            {t('timerUnitMin')}
          </span>
        </div>

        {/* Seconds */}
        <div className="flex items-center justify-center gap-1">
          <WheelColumn
            items={MINS_SECS_0_59}
            value={seconds}
            onChange={(nextS) => emit(hours, minutes, nextS)}
            ariaLabel={t('timerUnitSec')}
            visibleRows={5}
            showHighlight={false}
            className="w-12 sm:w-14"
            isEditing={editingUnit === 'second'}
            onStartEdit={() => setEditingUnit('second')}
            renderEditor={() => (
              <NumericUnitEditor
                value={seconds}
                max={59}
                ariaLabel={t('timerUnitSec')}
                onCommit={(nextS) => {
                  emit(hours, minutes, nextS);
                  setEditingUnit(null);
                }}
                onCancel={() => setEditingUnit(null)}
              />
            )}
          />
          <span className="text-xs sm:text-[13px] font-medium text-[var(--text-secondary)] pointer-events-none">
            {t('timerUnitSec')}
          </span>
        </div>
      </div>
    </div>
  );
}
