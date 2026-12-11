import { createPortal } from 'react-dom';
import { useAppSheetContainer } from '@/components/app/AppSheet';
import { useBackStack } from '@/lib/backStack';
import { useRegisterPageCover } from '@/lib/pageCover';
import { cn } from '@/lib/utils';

interface ConfirmActionDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  variant?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Overlay alertdialog rendered inside the current AppSheet container (or body)
 * so delete confirmations inside Layer-1 or Layer-2 sheets do not add a 3rd sheet layer.
 */
export function ConfirmActionDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  variant = 'danger',
  onConfirm,
  onCancel,
}: ConfirmActionDialogProps) {
  const sheetContainer = useAppSheetContainer();

  useBackStack({
    enabled: open,
    kind: 'popover',
    onBack: onCancel,
  });

  useRegisterPageCover(open, { closeSettleMs: 0 });

  if (!open) return null;

  const target = sheetContainer ?? (typeof document !== 'undefined' ? document.body : null);
  if (!target) return null;

  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className={cn(
        sheetContainer ? 'absolute inset-0 z-40' : 'fixed inset-0 z-[80]',
        'flex items-center justify-center p-4 bg-[var(--backdrop-scrim)] backdrop-blur-xs',
      )}
    >
      <div className="w-full max-w-xs rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-2xl space-y-3.5">
        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">{title}</h3>
          <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">{description}</p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-3 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={cn(
              'min-h-[44px] px-3 rounded-full text-[13px] font-semibold cursor-pointer transition-colors',
              variant === 'danger'
                ? 'border border-[var(--destructive)]/45 bg-[var(--destructive)]/12 text-[var(--destructive)] hover:bg-[var(--destructive)]/18'
                : 'bg-[var(--pill-bg)] text-[var(--pill-fg)] hover:opacity-90',
            )}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    target,
  );
}
