import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import { ChevronRight, MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';

export function SidebarGroup({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <section className={cn('space-y-0.5', className)} {...props} />;
}

export function SidebarGroupLabel({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'px-2.5 py-1 text-xs font-medium text-muted-foreground select-none',
        className,
      )}
      {...props}
    />
  );
}

export function SidebarGroupContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('space-y-0.5', className)} {...props} />;
}

export function SidebarMenu({ className, ...props }: HTMLAttributes<HTMLUListElement>) {
  return <ul className={cn('flex flex-col gap-0.5', className)} {...props} />;
}

export function SidebarMenuItem({ className, ...props }: HTMLAttributes<HTMLLIElement>) {
  return <li className={cn('list-none', className)} {...props} />;
}

export interface SidebarMenuButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  isActive?: boolean;
  icon?: ReactNode;
  trailing?: ReactNode;
  showChevron?: boolean;
  chevronRotated?: boolean;
}

export const SidebarMenuButton = forwardRef<HTMLButtonElement, SidebarMenuButtonProps>(
  (
    {
      isActive = false,
      icon,
      trailing,
      showChevron = false,
      chevronRotated = false,
      className,
      children,
      type = 'button',
      ...props
    },
    ref,
  ) => (
    <button
      ref={ref}
      type={type}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'w-full min-h-[40px] h-10 flex items-center justify-between gap-2 px-2.5 rounded-xl text-sm text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
        isActive
          ? 'bg-foreground/10 text-foreground font-semibold'
          : 'text-foreground/85 hover:bg-foreground/5 hover:text-foreground font-medium',
        className,
      )}
      {...props}
    >
      <span className="flex items-center gap-2 min-w-0 flex-1">
        {icon ? <span className="shrink-0 flex items-center justify-center">{icon}</span> : null}
        <span className="truncate">{children}</span>
      </span>
      {trailing ? <span className="shrink-0">{trailing}</span> : null}
      {showChevron ? (
        <ChevronRight
          strokeWidth={1.75}
          className={cn(
            'w-4 h-4 shrink-0 text-muted-foreground transition-transform duration-200',
            chevronRotated && 'rotate-90',
          )}
        />
      ) : null}
    </button>
  ),
);
SidebarMenuButton.displayName = 'SidebarMenuButton';

export function SidebarMenuSub({ className, ...props }: HTMLAttributes<HTMLUListElement>) {
  return (
    <ul
      className={cn(
        'ml-3 pl-2.5 mt-0.5 py-0.5 space-y-0.5 border-l border-[var(--border-subtle)]',
        className,
      )}
      {...props}
    />
  );
}

export function SidebarMenuSubItem({ className, ...props }: HTMLAttributes<HTMLLIElement>) {
  return <li className={cn('list-none', className)} {...props} />;
}

export interface SidebarMenuSubButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  isActive?: boolean;
  note?: ReactNode;
}

export const SidebarMenuSubButton = forwardRef<HTMLButtonElement, SidebarMenuSubButtonProps>(
  ({ isActive = false, note, className, children, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        'w-full min-h-[40px] h-10 flex items-center justify-between gap-2 px-2.5 rounded-lg text-[13.5px] text-left transition-colors cursor-pointer disabled:cursor-default disabled:pointer-events-none disabled:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
        isActive
          ? 'bg-foreground/10 text-foreground font-semibold'
          : 'text-foreground/80 hover:bg-foreground/5 hover:text-foreground font-normal',
        className,
      )}
      {...props}
    >
      <span className="truncate">{children}</span>
      {note ? <span className="text-xs text-muted-foreground shrink-0">{note}</span> : null}
    </button>
  ),
);
SidebarMenuSubButton.displayName = 'SidebarMenuSubButton';

export interface SidebarMoreButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
}

/** Muted "More" item (3-dot icon + muted text) for collapsing overflow items in a group. */
export const SidebarMoreButton = forwardRef<HTMLButtonElement, SidebarMoreButtonProps>(
  ({ label, className, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        'w-full min-h-[40px] h-10 flex items-center gap-2 px-2.5 rounded-xl text-sm font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
        className,
      )}
      {...props}
    >
      <MoreHorizontal className="w-4 h-4 shrink-0" strokeWidth={1.75} />
      <span className="truncate">{label}</span>
    </button>
  ),
);
SidebarMoreButton.displayName = 'SidebarMoreButton';

export function SidebarFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mt-auto pt-3 space-y-0.5', className)} {...props} />;
}
