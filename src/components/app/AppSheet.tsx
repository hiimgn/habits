import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { HelpBubble } from '@/components/app/HelpBubble';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHandle,
  DrawerHeader,
  DrawerOverlay,
  DrawerPortal,
  DrawerTitle,
} from '@/components/ui/drawer';
import { IconButton } from '@/components/app/IconButton';
import { dispatchBackPress, useBackStack } from '@/lib/backStack';
import { useI18n } from '@/lib/i18n';
import { SHEET_CLOSE_SETTLE_MS } from '@/lib/motionTiming';
import { useRegisterPageCover } from '@/lib/pageCover';
import { cn } from '@/lib/utils';

export interface AppSheetPrimaryAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'danger';
}

export interface AppSheetStep {
  id: string;
  title?: string;
  titleHelpText?: string;
  subtitle?: ReactNode;
  subtitleDescription?: string;
  dirty?: boolean;
  primaryAction?: AppSheetPrimaryAction | null;
  headerActions?: ReactNode;
}

export interface AppSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  titleHelpText?: string;
  subtitle?: ReactNode;
  size?: 'form' | 'compact';
  children: ReactNode;
  steps?: AppSheetStep[];
  step?: number;
  onStepChange?: (nextStep: number) => void;
  primaryAction?: AppSheetPrimaryAction | null;
  footer?: ReactNode;
  headerActions?: ReactNode;
  dirty?: boolean;
  onDiscardConfirm?: () => void;
  maxWidthClass?: string;
  centered?: boolean;
  hideCloseButton?: boolean;
  closeIcon?: 'close' | 'back';
  hideHandle?: boolean;
  zIndexClass?: string;
  contentClassName?: string;
  titleClassName?: string;
}

interface AppSheetContextValue {
  step: number;
  totalSteps: number;
  canGoBack: boolean;
  goBack: () => void;
  goToStep: (nextStep: number) => void;
  requestClose: () => void;
}

const AppSheetContainerContext = createContext<HTMLElement | null>(null);
const AppSheetDepthContext = createContext<number>(0);
const AppSheetContext = createContext<AppSheetContextValue | null>(null);

export function useAppSheetContainer(): HTMLElement | null {
  return useContext(AppSheetContainerContext);
}

export function useAppSheet(): AppSheetContextValue | null {
  return useContext(AppSheetContext);
}

/**
 * Unified floating bottom sheet built on Vaul Drawer.
 * - size="form" stays fixed at ~90dvh so multi-step flows never jump height.
 * - size="compact" fits content (up to 90dvh).
 * - Header is strictly left-aligned with zero divider; top-right swaps ✕ for ← on step >= 2.
 * - All 4 close triggers (Back/Esc, backdrop tap, ✕/←, swipe down) flow through one dirty-checked handler.
 */
export function AppSheet({
  open,
  onClose,
  title,
  titleHelpText,
  subtitle,
  size = 'compact',
  children,
  steps,
  step = 0,
  onStepChange,
  primaryAction,
  footer,
  headerActions,
  dirty = false,
  onDiscardConfirm,
  maxWidthClass = 'max-w-lg',
  centered = false,
  hideCloseButton = false,
  closeIcon = 'close',
  hideHandle = false,
  zIndexClass,
  contentClassName,
  titleClassName,
}: AppSheetProps) {
  const { t } = useI18n();
  const parentDepth = useContext(AppSheetDepthContext);
  const [containerEl, setContainerEl] = useState<HTMLDivElement | null>(null);
  const [discardIntent, setDiscardIntent] = useState<'step-back' | 'close-sheet' | null>(null);
  const backdropDownRef = useRef(false);

  const totalSteps = steps?.length ?? 1;
  const isMultiStep = Boolean(steps && steps.length > 1);
  const clampedStep = isMultiStep ? Math.max(0, Math.min(steps!.length - 1, step)) : 0;
  const activeStep = isMultiStep ? steps![clampedStep] : undefined;

  const effectiveTitle = activeStep?.title ?? title;
  const effectiveTitleHelpText =
    activeStep?.titleHelpText !== undefined ? activeStep.titleHelpText : titleHelpText;
  const effectiveSubtitle = activeStep?.subtitle !== undefined ? activeStep.subtitle : subtitle;
  const effectiveHeaderActions =
    activeStep?.headerActions !== undefined ? activeStep.headerActions : headerActions;
  const effectivePrimaryAction =
    activeStep?.primaryAction !== undefined ? activeStep.primaryAction : primaryAction;
  const effectiveDirty = activeStep?.dirty !== undefined ? activeStep.dirty : dirty;

  // Compute slide direction between step transitions
  const prevStepRef = useRef(clampedStep);
  const directionRef = useRef<'forward' | 'backward' | null>(null);
  if (clampedStep !== prevStepRef.current) {
    directionRef.current = clampedStep > prevStepRef.current ? 'forward' : 'backward';
    prevStepRef.current = clampedStep;
  }

  useEffect(() => {
    if (!open) {
      setDiscardIntent(null);
      directionRef.current = null;
      prevStepRef.current = clampedStep;
    }
  }, [open, clampedStep]);

  const executeIntent = useCallback(
    (intent: 'step-back' | 'close-sheet') => {
      if (intent === 'step-back' && isMultiStep && clampedStep > 0 && onStepChange) {
        onStepChange(clampedStep - 1);
        return;
      }
      onClose();
    },
    [isMultiStep, clampedStep, onStepChange, onClose],
  );

  const attemptClose = useCallback(
    (mode: 'back' | 'dismiss') => {
      if (!open || discardIntent !== null) return;
      const shouldStepBack =
        mode === 'back' && isMultiStep && clampedStep > 0 && Boolean(onStepChange);
      const intent: 'step-back' | 'close-sheet' = shouldStepBack ? 'step-back' : 'close-sheet';

      if (effectiveDirty) {
        setDiscardIntent(intent);
        return;
      }
      executeIntent(intent);
    },
    [open, discardIntent, isMultiStep, clampedStep, onStepChange, effectiveDirty, executeIntent],
  );

  const handleConfirmDiscard = useCallback(() => {
    const intent = discardIntent;
    setDiscardIntent(null);
    onDiscardConfirm?.();
    if (intent) {
      executeIntent(intent);
    }
  }, [discardIntent, onDiscardConfirm, executeIntent]);

  // Register sheet on centralized BackStack (depth 0 = 'sheet', depth >= 1 = 'subsheet')
  useBackStack({
    enabled: open,
    kind: parentDepth >= 1 ? 'subsheet' : 'sheet',
    onBack: () => attemptClose('back'),
  });

  // Register unified page-cover signal (stays active until Vaul close animation completes)
  useRegisterPageCover(open, { closeSettleMs: SHEET_CLOSE_SETTLE_MS });

  // Register discard confirmation overlay above the sheet
  useBackStack({
    enabled: open && discardIntent !== null,
    kind: 'popover',
    onBack: () => setDiscardIntent(null),
  });

  const contextValue = useMemo<AppSheetContextValue>(
    () => ({
      step: clampedStep,
      totalSteps,
      canGoBack: isMultiStep && clampedStep > 0 && Boolean(onStepChange),
      goBack: () => attemptClose('back'),
      goToStep: (next: number) => {
        if (!onStepChange || !steps) return;
        const clamped = Math.max(0, Math.min(steps.length - 1, next));
        onStepChange(clamped);
      },
      requestClose: () => attemptClose('dismiss'),
    }),
    [clampedStep, totalSteps, isMultiStep, onStepChange, steps, attemptClose],
  );

  const resolvedZIndex =
    zIndexClass ?? (parentDepth >= 2 ? 'z-[70]' : parentDepth === 1 ? 'z-[60]' : 'z-50');
  const showStepBackButton = isMultiStep && clampedStep > 0 && Boolean(onStepChange);
  const stepAnimClass =
    directionRef.current === 'forward'
      ? 'animate-sheet-step-forward'
      : directionRef.current === 'backward'
        ? 'animate-sheet-step-backward'
        : undefined;

  const hasPinnedPill = Boolean(effectivePrimaryAction);
  const hasFooter = hasPinnedPill || Boolean(footer);

  return (
    <Drawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) attemptClose('dismiss');
      }}
      repositionInputs={false}
    >
      <DrawerPortal>
        <DrawerOverlay className={resolvedZIndex} />
        <DrawerContent
          onEscapeKeyDown={(e) => {
            // Prevent Vaul from closing directly; route Escape through centralized BackStack instead
            e.preventDefault();
            if (document.querySelector('[role="listbox"][data-state="open"]')) return;
            dispatchBackPress();
          }}
          onPointerDown={(e) => {
            const floatingOpen = Boolean(
              document.querySelector(
                '[role="listbox"][data-state="open"], [data-radix-popper-content-wrapper]',
              ),
            );
            backdropDownRef.current = !floatingOpen && e.target === e.currentTarget;
          }}
          onClick={(e) => {
            const shouldDismiss = backdropDownRef.current && e.target === e.currentTarget;
            backdropDownRef.current = false;
            if (shouldDismiss) {
              attemptClose('dismiss');
            }
          }}
          className={cn(
            resolvedZIndex,
            'fixed inset-x-0 bottom-0 flex justify-center sm:inset-0 sm:items-center sm:p-4 sm:pointer-events-none',
            centered && 'inset-0 items-center p-4',
          )}
        >
          <div
            ref={setContainerEl}
            className={cn(
              'relative pointer-events-auto w-full flex flex-col',
              size === 'form'
                ? 'h-[90dvh] sm:h-[min(88dvh,760px)] max-h-[92dvh]'
                : 'max-h-[90dvh]',
              maxWidthClass,
            )}
          >
            <AppSheetContainerContext.Provider value={containerEl}>
              <AppSheetDepthContext.Provider value={parentDepth + 1}>
                <AppSheetContext.Provider value={contextValue}>
                  <div
                    className={cn(
                      'relative w-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl flex flex-col overflow-hidden',
                      size === 'form' ? 'flex-1 min-h-0' : 'max-h-[90dvh]',
                      centered ? 'rounded-2xl' : 'rounded-t-3xl sm:rounded-2xl',
                    )}
                  >
                    {!centered && !hideHandle ? <DrawerHandle className="sm:hidden" /> : null}

                    <DrawerHeader className="relative shrink-0 pt-3.5 sm:pt-4 pb-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 text-left">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <DrawerTitle className={cn('truncate', titleClassName)}>
                              {effectiveTitle}
                            </DrawerTitle>
                            {effectiveTitleHelpText ? (
                              <HelpBubble
                                helpText={effectiveTitleHelpText}
                                ariaLabel={effectiveTitle}
                              />
                            ) : null}
                          </div>
                          {typeof effectiveSubtitle === 'string' && effectiveSubtitle ? (
                            <DrawerDescription className="line-clamp-2 mt-0.5">
                              {effectiveSubtitle}
                            </DrawerDescription>
                          ) : (
                            <DrawerDescription className="sr-only">
                              {activeStep?.subtitleDescription ?? effectiveTitle}
                            </DrawerDescription>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0 -mt-1 -mr-1.5">
                          {effectiveHeaderActions}
                          {!hideCloseButton ? (
                            <IconButton
                              variant="ghost"
                              size="sm"
                              onClick={() => attemptClose(showStepBackButton ? 'back' : 'dismiss')}
                              aria-label={showStepBackButton || closeIcon === 'back' ? t('back') : t('close')}
                            >
                              {showStepBackButton || closeIcon === 'back' ? (
                                <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
                              ) : (
                                <X className="w-4 h-4" strokeWidth={1.75} />
                              )}
                            </IconButton>
                          ) : null}
                        </div>
                      </div>
                      {effectiveSubtitle && typeof effectiveSubtitle !== 'string' ? (
                        <div className="mt-1.5">{effectiveSubtitle}</div>
                      ) : null}
                    </DrawerHeader>

                    <div
                      className={cn(
                        'flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 pt-1.5',
                        hasPinnedPill
                          ? 'pb-[calc(4.75rem+env(safe-area-inset-bottom))]'
                          : hasFooter
                            ? 'pb-2.5'
                            : 'pb-[max(1.25rem,env(safe-area-inset-bottom))]',
                        contentClassName,
                      )}
                    >
                      <div
                        key={isMultiStep ? activeStep?.id ?? clampedStep : 'single'}
                        className={cn('space-y-3.5', stepAnimClass)}
                      >
                        {children}
                      </div>
                    </div>

                    {hasPinnedPill && effectivePrimaryAction ? (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-4 sm:px-5 pt-5 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-[var(--bg-surface)] via-[var(--bg-surface)]/92 to-transparent">
                        <button
                          type="button"
                          onClick={effectivePrimaryAction.onClick}
                          disabled={effectivePrimaryAction.disabled}
                          className={cn(
                            'pointer-events-auto w-full min-h-[44px] h-11 rounded-full text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none cursor-pointer shadow-lg',
                            effectivePrimaryAction.variant === 'danger'
                              ? 'bg-[var(--destructive)]/12 border border-[var(--destructive)]/45 text-[var(--destructive)] hover:bg-[var(--destructive)]/18'
                              : 'bg-[var(--pill-bg)] text-[var(--pill-fg)] hover:opacity-90',
                          )}
                        >
                          {effectivePrimaryAction.label}
                        </button>
                      </div>
                    ) : footer ? (
                      <div className="shrink-0 px-4 sm:px-5 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col gap-2">
                        {footer}
                      </div>
                    ) : null}

                    {discardIntent !== null ? (
                      <div
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="app-sheet-discard-title"
                        onClick={(e) => {
                          if (e.target === e.currentTarget) setDiscardIntent(null);
                        }}
                        className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-[var(--backdrop-scrim)] backdrop-blur-xs"
                      >
                        <div className="w-full max-w-xs rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-2xl space-y-3.5">
                          <div className="space-y-1.5">
                            <h3
                              id="app-sheet-discard-title"
                              className="text-base font-semibold text-[var(--text-primary)]"
                            >
                              {t('discardChangesTitle')}
                            </h3>
                            <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                              {t('discardChangesDesc')}
                            </p>
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            <button
                              type="button"
                              onClick={() => setDiscardIntent(null)}
                              className="min-h-[44px] px-3 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
                            >
                              {t('continueEditing')}
                            </button>
                            <button
                              type="button"
                              onClick={handleConfirmDiscard}
                              className="min-h-[44px] px-3 rounded-full border border-[var(--destructive)]/45 bg-[var(--destructive)]/12 text-[13px] font-semibold text-[var(--destructive)] hover:bg-[var(--destructive)]/18 cursor-pointer transition-colors"
                            >
                              {t('discardBtn')}
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </AppSheetContext.Provider>
              </AppSheetDepthContext.Provider>
            </AppSheetContainerContext.Provider>
          </div>
        </DrawerContent>
      </DrawerPortal>
    </Drawer>
  );
}
