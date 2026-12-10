import { Minus, Plus } from 'lucide-react';
import {
  WEIGHT_MAX_KG,
  WEIGHT_MIN_KG,
  formatWeightKgValue,
  parseWeightInput,
  roundWeightKg,
} from '@/lib/measureRecords';
import { cn } from '@/lib/utils';

interface WeightNumberInputProps {
  value: string;
  onChange: (next: string) => void;
  unit?: string;
  placeholder?: string;
  errorText?: string | null;
  decreaseAriaLabel?: string;
  increaseAriaLabel?: string;
  inputAriaLabel?: string;
  autoFocus?: boolean;
  defaultStepSeed?: number;
}

export function WeightNumberInput({
  value,
  onChange,
  unit = 'kg',
  placeholder = '0.0',
  errorText,
  decreaseAriaLabel = '-0.1 kg',
  increaseAriaLabel = '+0.1 kg',
  inputAriaLabel = 'Weight (kg)',
  autoFocus = false,
  defaultStepSeed = 60,
}: WeightNumberInputProps) {
  const parsed = parseWeightInput(value);

  const stepBy = (delta: number) => {
    let base: number;
    if (parsed.ok) {
      base = parsed.value;
    } else {
      const normalized = Number(value.trim().replaceAll(',', '.'));
      if (value.trim() && Number.isFinite(normalized)) {
        base = Math.max(WEIGHT_MIN_KG, Math.min(WEIGHT_MAX_KG, normalized));
      } else {
        base = defaultStepSeed;
      }
    }
    const next = Math.max(WEIGHT_MIN_KG, Math.min(WEIGHT_MAX_KG, roundWeightKg(base + delta)));
    onChange(formatWeightKgValue(next));
  };

  return (
    <div className="space-y-1.5">
      <div
        className={cn(
          'flex items-center justify-between gap-2 rounded-full border bg-[var(--bg-surface-2)] h-12 px-1.5 transition-colors',
          errorText
            ? 'border-[var(--destructive)] focus-within:border-[var(--destructive)]'
            : 'border-[var(--border-subtle)] focus-within:border-[var(--border-strong)]',
        )}
      >
        <button
          type="button"
          onClick={() => stepBy(-0.1)}
          aria-label={decreaseAriaLabel}
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <Minus className="w-4 h-4" strokeWidth={1.75} />
        </button>

        <div className="flex-1 min-w-0 flex items-center justify-center gap-1.5 px-1">
          <input
            type="text"
            inputMode="decimal"
            autoFocus={autoFocus}
            aria-label={inputAriaLabel}
            aria-invalid={Boolean(errorText)}
            value={value}
            placeholder={placeholder}
            onChange={(e) => {
              const raw = e.target.value;
              // Allow user typing digits, comma, dot cleanly without fighting input.
              if (/^[0-9.,]*$/.test(raw)) {
                onChange(raw);
              }
            }}
            onBlur={() => {
              const check = parseWeightInput(value);
              if (check.ok) {
                onChange(formatWeightKgValue(check.value));
              }
            }}
            className="w-24 max-w-full bg-transparent text-center text-lg font-bold tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <span className="text-sm font-medium text-[var(--text-secondary)] shrink-0 select-none">
            {unit}
          </span>
        </div>

        <button
          type="button"
          onClick={() => stepBy(0.1)}
          aria-label={increaseAriaLabel}
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" strokeWidth={1.75} />
        </button>
      </div>

      {errorText ? (
        <p className="text-xs font-medium text-[var(--destructive)] px-2">{errorText}</p>
      ) : null}
    </div>
  );
}
