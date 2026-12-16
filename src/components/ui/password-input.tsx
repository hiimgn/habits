import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from './input';

export interface PasswordInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  /** Accessible label for the button while the value is hidden (e.g. "Hiện mật khẩu"). */
  showLabel: string;
  /** Accessible label for the button while the value is visible (e.g. "Ẩn mật khẩu"). */
  hideLabel: string;
}

/**
 * Password field with an eye toggle. The value is hidden again as soon as the
 * field loses focus, so a revealed PIN never stays on screen.
 */
export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, showLabel, hideLabel, onBlur, disabled, ...props }, ref) => {
    const [visible, setVisible] = useState(false);
    const label = visible ? hideLabel : showLabel;

    return (
      <div className="relative w-full">
        <Input
          ref={ref}
          type={visible ? 'text' : 'password'}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          disabled={disabled}
          onBlur={(e) => {
            setVisible(false);
            onBlur?.(e);
          }}
          className={cn('pr-10', className)}
          {...props}
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={label}
          aria-pressed={visible}
          title={label}
          // Keep focus in the input so tapping the eye does not trigger onBlur first.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setVisible((v) => !v)}
          className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-foreground/10 cursor-pointer transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]/35 after:content-[''] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:min-w-[44px] after:min-h-[44px]"
        >
          {visible ? (
            <EyeOff className="w-4 h-4" strokeWidth={1.75} />
          ) : (
            <Eye className="w-4 h-4" strokeWidth={1.75} />
          )}
        </button>
      </div>
    );
  },
);
PasswordInput.displayName = 'PasswordInput';
