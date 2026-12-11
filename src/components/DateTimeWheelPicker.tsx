import { useEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import {
  NumericUnitEditor,
  WheelColumn,
  type WheelOption,
} from '@/components/app/WheelPicker';
import { addDays, formatDateKey, parseDateKey } from '@/lib/date';
import { useI18n, type Lang } from '@/lib/i18n';

export { NumericUnitEditor, WheelColumn, type WheelOption };

const EN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const VI_WEEKDAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;
const EN_WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function formatWheelDateLabel(dateKey: string, lang: Lang, showWeekday = false): string {
  const dt = parseDateKey(dateKey);
  const ddNum = dt.getDate();
  const dd = String(ddNum).padStart(2, '0');
  const monthIdx = dt.getMonth();
  const yyyy = dt.getFullYear();
  if (showWeekday) {
    const yy = String(yyyy).slice(-2);
    if (lang === 'vi') {
      return `${VI_WEEKDAYS_SHORT[dt.getDay()]}, ${ddNum} Thg ${monthIdx + 1} '${yy}`;
    }
    return `${EN_WEEKDAYS_SHORT[dt.getDay()]}, ${ddNum} ${EN_MONTHS_SHORT[monthIdx]} '${yy}`;
  }
  if (lang === 'vi') {
    return `${dd} Thg ${monthIdx + 1} ${yyyy}`;
  }
  return `${dd} ${EN_MONTHS_SHORT[monthIdx]} ${yyyy}`;
}

function daysDiff(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

interface NumericDateEditorProps {
  dateKey: string;
  onCommit: (nextDateKey: string) => void;
  onCancel: () => void;
}

function NumericDateEditor({ dateKey, onCommit, onCancel }: NumericDateEditorProps) {
  const initial = parseDateKey(dateKey);
  const [dayText, setDayText] = useState(() => String(initial.getDate()).padStart(2, '0'));
  const [monthText, setMonthText] = useState(() => String(initial.getMonth() + 1).padStart(2, '0'));
  const [yearText, setYearText] = useState(() => String(initial.getFullYear()));

  const containerRef = useRef<HTMLDivElement | null>(null);
  const dayRef = useRef<HTMLInputElement | null>(null);
  const monthRef = useRef<HTMLInputElement | null>(null);
  const yearRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    dayRef.current?.focus();
    dayRef.current?.select();
  }, []);

  const commitValue = () => {
    const fallback = parseDateKey(dateKey);
    const rawYear = parseInt(yearText, 10);
    let year = Number.isFinite(rawYear) ? rawYear : fallback.getFullYear();
    if (year >= 0 && year < 100) year += 2000;
    year = Math.max(2000, Math.min(2099, year));

    const rawMonth = parseInt(monthText, 10);
    const month = Number.isFinite(rawMonth)
      ? Math.max(1, Math.min(12, rawMonth))
      : fallback.getMonth() + 1;

    const maxDayInMonth = new Date(year, month, 0).getDate();
    const rawDay = parseInt(dayText, 10);
    const day = Number.isFinite(rawDay)
      ? Math.max(1, Math.min(maxDayInMonth, rawDay))
      : fallback.getDate();

    onCommit(formatDateKey(new Date(year, month - 1, day, 12, 0, 0, 0)));
  };

  const commitRef = useRef(commitValue);
  commitRef.current = commitValue;
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleNativeKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        commitRef.current();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        cancelRef.current();
      }
    };
    el.addEventListener('keydown', handleNativeKeyDown, { capture: true });
    return () => el.removeEventListener('keydown', handleNativeKeyDown, { capture: true });
  }, []);

  const handleGroupBlur = (e: FocusEvent<HTMLDivElement>) => {
    const nextFocused = e.relatedTarget as Node | null;
    if (nextFocused && containerRef.current?.contains(nextFocused)) return;
    commitValue();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      commitValue();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onCancel();
    }
  };

  return (
    <div
      ref={containerRef}
      onBlur={handleGroupBlur}
      className="flex items-center justify-center gap-0.5 text-[15px] font-semibold tabular-nums text-[var(--text-primary)]"
    >
      <input
        ref={dayRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={2}
        aria-label="Day"
        value={dayText}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const clean = e.target.value.replace(/\D/g, '').slice(0, 2);
          setDayText(clean);
          if (clean.length === 2) {
            monthRef.current?.focus();
            monthRef.current?.select();
          }
        }}
        onKeyDown={handleKeyDown}
        className="w-7 h-8 rounded-md bg-transparent text-center focus:outline-none focus:bg-[var(--bg-surface)]"
      />
      <span className="text-[var(--text-muted)] font-normal">/</span>
      <input
        ref={monthRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={2}
        aria-label="Month"
        value={monthText}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const clean = e.target.value.replace(/\D/g, '').slice(0, 2);
          setMonthText(clean);
          if (clean.length === 2) {
            yearRef.current?.focus();
            yearRef.current?.select();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Backspace' && monthText.length === 0) {
            dayRef.current?.focus();
          }
          handleKeyDown(e);
        }}
        className="w-7 h-8 rounded-md bg-transparent text-center focus:outline-none focus:bg-[var(--bg-surface)]"
      />
      <span className="text-[var(--text-muted)] font-normal">/</span>
      <input
        ref={yearRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={4}
        aria-label="Year"
        value={yearText}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const clean = e.target.value.replace(/\D/g, '').slice(0, 4);
          setYearText(clean);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Backspace' && yearText.length === 0) {
            monthRef.current?.focus();
          }
          handleKeyDown(e);
        }}
        className="w-12 h-8 rounded-md bg-transparent text-center focus:outline-none focus:bg-[var(--bg-surface)]"
      />
    </div>
  );
}

interface DateTimeWheelPickerProps {
  dateKey: string;
  todayKey: string;
  includeTime: boolean;
  hour: number;
  minute: number;
  visibleRows?: 3 | 5;
  showWeekday?: boolean;
  futureDays?: number;
  /** 'single' keeps combined recent-days column; 'ymd' splits Day | Month | Year; 'ym' splits Month | Year. */
  mode?: 'single' | 'ymd' | 'ym';
  /** Legacy alias for `mode`. */
  dateWheelMode?: 'single' | 'ymd' | 'ym';
  minYear?: number;
  maxYear?: number;
  onChangeDateKey: (next: string) => void;
  onChangeHour: (next: number) => void;
  onChangeMinute: (next: number) => void;
}

const HOUR_OPTIONS: WheelOption<number>[] = Array.from({ length: 24 }, (_, h) => ({
  value: h,
  label: String(h).padStart(2, '0'),
}));

const MINUTE_OPTIONS: WheelOption<number>[] = Array.from({ length: 60 }, (_, m) => ({
  value: m,
  label: String(m).padStart(2, '0'),
}));

export function DateTimeWheelPicker({
  dateKey,
  todayKey,
  includeTime,
  hour,
  minute,
  visibleRows = 3,
  showWeekday = false,
  futureDays = 7,
  mode,
  dateWheelMode = 'single',
  minYear,
  maxYear,
  onChangeDateKey,
  onChangeHour,
  onChangeMinute,
}: DateTimeWheelPickerProps) {
  const { lang } = useI18n();
  const activeWheelMode = mode ?? dateWheelMode;
  const [editingCol, setEditingCol] = useState<
    'date' | 'day' | 'month' | 'year' | 'hour' | 'minute' | null
  >(null);

  const todayYear = useMemo(() => parseDateKey(todayKey).getFullYear(), [todayKey]);
  const parsedDate = useMemo(() => parseDateKey(dateKey), [dateKey]);
  const selectedYear = parsedDate.getFullYear();
  const selectedMonth = parsedDate.getMonth() + 1;
  const selectedDay = parsedDate.getDate();

  const resolvedMinYear = Math.min(minYear ?? todayYear - 5, selectedYear);
  const resolvedMaxYear = Math.max(maxYear ?? todayYear + 20, selectedYear);

  // Only expand the date wheel bounds if dateKey falls outside the cached window,
  // avoiding rebuilding ~373 Date objects on every single day scroll tick.
  const baseStart = useMemo(() => addDays(todayKey, -365), [todayKey]);
  const baseEnd = useMemo(() => addDays(todayKey, Math.max(1, futureDays)), [todayKey, futureDays]);
  const startKey = dateKey < baseStart ? addDays(dateKey, -30) : baseStart;
  const endKey = dateKey > baseEnd ? addDays(dateKey, 30) : baseEnd;

  useEffect(() => {
    if (!includeTime && (editingCol === 'hour' || editingCol === 'minute')) {
      setEditingCol(null);
    }
  }, [includeTime, editingCol]);

  const dateOptions = useMemo<WheelOption<string>[]>(() => {
    if (activeWheelMode === 'ymd' || activeWheelMode === 'ym') return [];
    const total = Math.max(1, daysDiff(startKey, endKey) + 1);
    return Array.from({ length: total }, (_, i) => {
      const dk = addDays(startKey, i);
      return {
        value: dk,
        label: formatWheelDateLabel(dk, lang, showWeekday),
      };
    });
  }, [activeWheelMode, startKey, endKey, lang, showWeekday]);

  const maxDayInMonth = useMemo(
    () => new Date(selectedYear, selectedMonth, 0).getDate(),
    [selectedYear, selectedMonth],
  );

  const dayOptions = useMemo<WheelOption<number>[]>(
    () =>
      Array.from({ length: maxDayInMonth }, (_, i) => {
        const d = i + 1;
        return { value: d, label: String(d).padStart(2, '0') };
      }),
    [maxDayInMonth],
  );

  const monthOptions = useMemo<WheelOption<number>[]>(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        value: i + 1,
        label: lang === 'vi' ? `Thg ${i + 1}` : EN_MONTHS_SHORT[i],
      })),
    [lang],
  );

  const yearOptions = useMemo<WheelOption<number>[]>(() => {
    const count = Math.max(1, resolvedMaxYear - resolvedMinYear + 1);
    return Array.from({ length: count }, (_, i) => {
      const y = resolvedMinYear + i;
      return { value: y, label: String(y) };
    });
  }, [resolvedMinYear, resolvedMaxYear]);

  const commitYMD = (nextYear: number, nextMonth: number, nextDay: number) => {
    const safeYear = Math.max(resolvedMinYear, Math.min(resolvedMaxYear, nextYear));
    const safeMonth = Math.max(1, Math.min(12, nextMonth));
    const maxDay = new Date(safeYear, safeMonth, 0).getDate();
    const safeDay = Math.max(1, Math.min(maxDay, nextDay));
    onChangeDateKey(formatDateKey(new Date(safeYear, safeMonth - 1, safeDay, 12, 0, 0, 0)));
  };

  if (activeWheelMode === 'ym' && !includeTime) {
    return (
      <div className="flex items-center justify-center gap-3 px-1">
        <WheelColumn
          items={monthOptions}
          value={selectedMonth}
          onChange={(m) => commitYMD(selectedYear, m, 1)}
          ariaLabel="Month"
          visibleRows={visibleRows}
          className="w-[112px] sm:w-[132px] shrink-0"
          isEditing={editingCol === 'month'}
          onStartEdit={() => setEditingCol('month')}
          renderEditor={() => (
            <NumericUnitEditor
              value={selectedMonth}
              min={1}
              max={12}
              ariaLabel="Month"
              onCommit={(nextMonth) => {
                commitYMD(selectedYear, nextMonth, 1);
                setEditingCol(null);
              }}
              onCancel={() => setEditingCol(null)}
            />
          )}
        />

        <WheelColumn
          items={yearOptions}
          value={selectedYear}
          onChange={(y) => commitYMD(y, selectedMonth, 1)}
          ariaLabel="Year"
          visibleRows={visibleRows}
          className="w-[100px] sm:w-[116px] shrink-0"
          isEditing={editingCol === 'year'}
          onStartEdit={() => setEditingCol('year')}
          renderEditor={() => (
            <NumericUnitEditor
              value={selectedYear}
              min={resolvedMinYear}
              max={resolvedMaxYear}
              digits={4}
              ariaLabel="Year"
              onCommit={(nextYear) => {
                commitYMD(nextYear, selectedMonth, 1);
                setEditingCol(null);
              }}
              onCancel={() => setEditingCol(null)}
            />
          )}
        />
      </div>
    );
  }

  if (activeWheelMode === 'ymd' && !includeTime) {
    return (
      <div className="flex items-center justify-center gap-2 sm:gap-3 px-1">
        <WheelColumn
          items={dayOptions}
          value={selectedDay}
          onChange={(d) => commitYMD(selectedYear, selectedMonth, d)}
          ariaLabel="Day"
          visibleRows={visibleRows}
          className="w-[74px] sm:w-[84px] shrink-0"
          isEditing={editingCol === 'day'}
          onStartEdit={() => setEditingCol('day')}
          renderEditor={() => (
            <NumericUnitEditor
              value={selectedDay}
              min={1}
              max={maxDayInMonth}
              ariaLabel="Day"
              onCommit={(nextDay) => {
                commitYMD(selectedYear, selectedMonth, nextDay);
                setEditingCol(null);
              }}
              onCancel={() => setEditingCol(null)}
            />
          )}
        />

        <WheelColumn
          items={monthOptions}
          value={selectedMonth}
          onChange={(m) => commitYMD(selectedYear, m, selectedDay)}
          ariaLabel="Month"
          visibleRows={visibleRows}
          className="flex-1 min-w-[96px] max-w-[132px]"
          isEditing={editingCol === 'month'}
          onStartEdit={() => setEditingCol('month')}
          renderEditor={() => (
            <NumericUnitEditor
              value={selectedMonth}
              min={1}
              max={12}
              ariaLabel="Month"
              onCommit={(nextMonth) => {
                commitYMD(selectedYear, nextMonth, selectedDay);
                setEditingCol(null);
              }}
              onCancel={() => setEditingCol(null)}
            />
          )}
        />

        <WheelColumn
          items={yearOptions}
          value={selectedYear}
          onChange={(y) => commitYMD(y, selectedMonth, selectedDay)}
          ariaLabel="Year"
          visibleRows={visibleRows}
          className="w-[84px] sm:w-[96px] shrink-0"
          isEditing={editingCol === 'year'}
          onStartEdit={() => setEditingCol('year')}
          renderEditor={() => (
            <NumericUnitEditor
              value={selectedYear}
              min={resolvedMinYear}
              max={resolvedMaxYear}
              digits={4}
              ariaLabel="Year"
              onCommit={(nextYear) => {
                commitYMD(nextYear, selectedMonth, selectedDay);
                setEditingCol(null);
              }}
              onCancel={() => setEditingCol(null)}
            />
          )}
        />
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center gap-2 sm:gap-3 px-1">
      <WheelColumn
        items={dateOptions}
        value={dateKey}
        onChange={onChangeDateKey}
        ariaLabel="Date"
        visibleRows={visibleRows}
        className={includeTime ? 'flex-1 min-w-[148px]' : 'w-full max-w-[240px]'}
        isEditing={editingCol === 'date'}
        onStartEdit={() => setEditingCol('date')}
        renderEditor={() => (
          <NumericDateEditor
            dateKey={dateKey}
            onCommit={(nextKey) => {
              onChangeDateKey(nextKey);
              setEditingCol(null);
            }}
            onCancel={() => setEditingCol(null)}
          />
        )}
      />

      {includeTime ? (
        <>
          <WheelColumn
            items={HOUR_OPTIONS}
            value={hour}
            onChange={onChangeHour}
            ariaLabel="Hour"
            visibleRows={visibleRows}
            className="w-[58px] sm:w-[64px] shrink-0"
            isEditing={editingCol === 'hour'}
            onStartEdit={() => setEditingCol('hour')}
            renderEditor={() => (
              <NumericUnitEditor
                value={hour}
                max={23}
                ariaLabel="Hour"
                onCommit={(nextH) => {
                  onChangeHour(nextH);
                  setEditingCol(null);
                }}
                onCancel={() => setEditingCol(null)}
              />
            )}
          />

          <span className="text-base font-bold text-[var(--text-primary)] select-none pb-0.5">
            :
          </span>

          <WheelColumn
            items={MINUTE_OPTIONS}
            value={minute}
            onChange={onChangeMinute}
            ariaLabel="Minute"
            visibleRows={visibleRows}
            className="w-[58px] sm:w-[64px] shrink-0"
            isEditing={editingCol === 'minute'}
            onStartEdit={() => setEditingCol('minute')}
            renderEditor={() => (
              <NumericUnitEditor
                value={minute}
                max={59}
                ariaLabel="Minute"
                onCommit={(nextM) => {
                  onChangeMinute(nextM);
                  setEditingCol(null);
                }}
                onCancel={() => setEditingCol(null)}
              />
            )}
          />
        </>
      ) : null}
    </div>
  );
}
