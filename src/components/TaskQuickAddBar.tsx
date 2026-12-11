import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Plus } from 'lucide-react';
import { Input } from '@/components/ui';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { dispatchBackPress, useBackStack } from '@/lib/backStack';
import { useI18n, type TKey } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { TaskPriority } from '@/types/habit';

interface TaskQuickAddBarProps {
  placeholder: string;
  defaultDueDateKey: string | null;
  onSubmitTask: (
    name: string,
    dueDateKey: string | null,
    priority: TaskPriority,
  ) => Promise<void> | void;
  className?: string;
}

const PRIORITY_MENU_ITEMS: ReadonlyArray<{
  value: TaskPriority;
  labelKey: TKey;
  dotClass: string;
}> = [
  {
    value: 'high',
    labelKey: 'taskPriorityHigh',
    dotClass: 'bg-[var(--dot-red)]',
  },
  {
    value: 'medium',
    labelKey: 'taskPriorityMedium',
    dotClass: 'bg-[var(--dot-yellow)]',
  },
  {
    value: 'low',
    labelKey: 'taskPriorityLow',
    dotClass: 'bg-[var(--dot-blue)]',
  },
  {
    value: 'none',
    labelKey: 'taskPriorityNone',
    dotClass: 'border-[1.5px] border-[var(--dot-gray)] bg-transparent',
  },
];

export function TaskQuickAddBar({
  placeholder,
  defaultDueDateKey,
  onSubmitTask,
  className,
}: TaskQuickAddBarProps) {
  const { t } = useI18n();
  const [draft, setDraft] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [priority, setPriority] = useState<TaskPriority>('none');

  const formRef = useRef<HTMLFormElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const actionBtnRef = useRef<HTMLButtonElement | null>(null);

  const hasText = draft.trim().length > 0;

  const cancelMenu = () => {
    setMenuOpen(false);
    setPriority('none');
  };

  useBackStack({
    enabled: menuOpen,
    kind: 'popover',
    onBack: cancelMenu,
  });

  useEffect(() => {
    if (!hasText && menuOpen) {
      cancelMenu();
    }
  }, [hasText, menuOpen]);

  const submitTask = async () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    const chosenPriority = priority;
    setDraft('');
    setMenuOpen(false);
    setPriority('none');
    await onSubmitTask(trimmed, defaultDueDateKey, chosenPriority);
    inputRef.current?.focus();
  };

  return (
    <Popover
      open={menuOpen}
      onOpenChange={(next) => {
        if (!next) {
          cancelMenu();
        }
      }}
    >
      <form
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          void submitTask();
        }}
        className={cn('relative w-full', className)}
      >
        <Input
          ref={inputRef}
          type="text"
          enterKeyHint="done"
          value={draft}
          onChange={(e) => {
            const next = e.target.value;
            setDraft(next);
            if (!next.trim() && menuOpen) {
              cancelMenu();
            }
          }}
          onFocus={() => {
            formRef.current?.scrollIntoView({
              behavior: 'smooth',
              block: 'nearest',
            });
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          className="h-11 pr-12 w-full"
        />

        <PopoverAnchor asChild>
          <button
            ref={actionBtnRef}
            type="button"
            aria-disabled={!hasText ? 'true' : undefined}
            aria-haspopup={hasText ? 'menu' : undefined}
            aria-expanded={hasText ? menuOpen : undefined}
            aria-label={
              !hasText
                ? t('taskAddLabel')
                : menuOpen
                  ? t('taskQuickSubmitAria')
                  : t('taskQuickAddPriorityAria')
            }
            title={
              !hasText
                ? t('taskAddLabel')
                : menuOpen
                  ? t('taskQuickSubmitAria')
                  : t('taskQuickAddPriorityAria')
            }
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (!hasText) {
                inputRef.current?.focus();
                return;
              }
              if (!menuOpen) {
                setMenuOpen(true);
                inputRef.current?.focus();
                return;
              }
              void submitTask();
            }}
            className={cn(
              'absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center transition-[transform,opacity,background-color,color] duration-150 ease-out motion-reduce:transition-none cursor-pointer',
              'after:content-[""] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:min-w-[44px] after:min-h-[44px]',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--background)]',
              hasText
                ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] hover:opacity-90 active:scale-[0.92] motion-reduce:active:scale-100'
                : 'bg-transparent text-[var(--text-muted)] opacity-40 hover:opacity-60',
            )}
          >
            <span className="relative w-4 h-4 flex items-center justify-center" aria-hidden="true">
              <Plus
                data-open={hasText && menuOpen ? 'true' : undefined}
                className="quick-add-icon-plus absolute inset-0 w-4 h-4"
                strokeWidth={1.75}
              />
              <ArrowUp
                data-open={hasText && menuOpen ? 'true' : undefined}
                className="quick-add-icon-arrow absolute inset-0 w-4 h-4"
                strokeWidth={1.75}
              />
            </span>
          </button>
        </PopoverAnchor>
      </form>

      <PopoverContent
        side="top"
        align="end"
        sideOffset={8}
        collisionPadding={12}
        role="menu"
        aria-label={t('taskQuickAddPriorityAria')}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          inputRef.current?.focus();
        }}
        onEscapeKeyDown={(e) => {
          e.preventDefault();
          dispatchBackPress();
        }}
        onInteractOutside={(e) => {
          if (actionBtnRef.current?.contains(e.target as Node)) {
            e.preventDefault();
          }
        }}
        className="z-40 menu-popover-animated w-fit min-w-[128px] max-w-[calc(100vw-24px)] p-1 space-y-0.5"
      >
        {PRIORITY_MENU_ITEMS.map((item) => {
          const selected = priority === item.value;
          return (
            <button
              key={item.value}
              type="button"
              role="menuitemradio"
              aria-checked={selected}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setPriority(item.value);
                inputRef.current?.focus();
              }}
              className={cn(
                'menu-stagger-item w-full min-h-[40px] h-10 px-3 rounded-xl flex items-center gap-2.5 text-sm whitespace-nowrap transition-colors cursor-pointer text-left',
                selected
                  ? 'bg-[var(--seg-active-bg)] font-semibold text-[var(--text-primary)]'
                  : 'font-medium text-[var(--text-primary)] hover:bg-foreground/10 active:bg-foreground/15',
              )}
            >
              <span
                className={cn('w-2 h-2 rounded-full shrink-0', item.dotClass)}
                aria-hidden="true"
              />
              <span>{t(item.labelKey)}</span>
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}
