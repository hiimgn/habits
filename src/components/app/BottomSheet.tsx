import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHandle,
  DrawerHeader,
  DrawerOverlay,
  DrawerPortal,
  DrawerTitle,
} from '@/components/ui/drawer';
import { IconButton } from '@/components/app/IconButton';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
  centered?: boolean;
  hideCloseButton?: boolean;
  hideHeaderDivider?: boolean;
  hideHandle?: boolean;
  zIndexClass?: string;
}

/**
 * Standardized BottomSheet built on shadcn/vaul Drawer:
 * swipe-to-dismiss bottom sheet on mobile, crisp centered dialog on sm+,
 * supporting title, optional subtitle, and optional footer actions.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidthClass = 'max-w-lg',
  centered = false,
  hideCloseButton = false,
  hideHeaderDivider = true,
  hideHandle = false,
  zIndexClass = 'z-50',
}: BottomSheetProps) {
  const { t } = useI18n();

  return (
    <Drawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      repositionInputs={false}
    >
      <DrawerPortal>
        <DrawerOverlay className={zIndexClass} />
        <DrawerContent
          className={cn(
            zIndexClass,
            'fixed inset-x-0 bottom-0 flex justify-center sm:inset-0 sm:items-center sm:p-4 sm:pointer-events-none',
            centered && 'inset-0 items-center p-4',
          )}
        >
          <div
            className={cn(
              'pointer-events-auto w-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden',
              centered ? 'rounded-2xl' : 'rounded-t-3xl sm:rounded-2xl',
              maxWidthClass,
            )}
          >
            {!centered && !hideHandle ? <DrawerHandle className="sm:hidden" /> : null}

            <DrawerHeader
              className={cn(
                'relative shrink-0',
                hideHeaderDivider
                  ? 'pt-4 sm:pt-5 pb-2'
                  : 'py-4 border-b border-[var(--border-subtle)]',
              )}
            >
              <DrawerTitle className={cn(!hideCloseButton && 'pr-9')}>
                {title}
              </DrawerTitle>
              {subtitle ? (
                <DrawerDescription>{subtitle}</DrawerDescription>
              ) : (
                <DrawerDescription className="sr-only">{title}</DrawerDescription>
              )}
              {!hideCloseButton ? (
                <IconButton
                  variant="ghost"
                  size="sm"
                  onClick={onClose}
                  aria-label={t('close')}
                  className="absolute right-3.5 top-3.5 sm:right-4 sm:top-4"
                >
                  <X className="w-4 h-4" strokeWidth={1.75} />
                </IconButton>
              ) : null}
            </DrawerHeader>

            <div
              className={cn(
                'overflow-y-auto px-5 sm:px-6 space-y-4',
                footer ? 'pb-3' : 'pb-5 sm:pb-6',
                hideHeaderDivider ? 'pt-2' : 'pt-4',
              )}
            >
              {children}
            </div>

            {footer ? <DrawerFooter>{footer}</DrawerFooter> : null}
          </div>
        </DrawerContent>
      </DrawerPortal>
    </Drawer>
  );
}

export const ModalSheet = BottomSheet;
