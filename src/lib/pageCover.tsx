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
import { prefersReducedMotion } from '@/lib/motionTiming';

interface PageCoverContextValue {
  isPageCovered: boolean;
  isOverlayCovered: boolean;
  acquire: (id: symbol) => void;
  release: (id: symbol) => void;
}

const PageCoverContext = createContext<PageCoverContextValue>({
  isPageCovered: false,
  isOverlayCovered: false,
  acquire: () => {},
  release: () => {},
});

/**
 * Single source of truth for whether the Habits view (`Thói quen`) is currently covered
 * by any modal overlay (sheets, sub-sheets, timer drawer, confirm dialogs, or still-closing Vaul sheets)
 * or because `activeTab !== 'habits'`.
 * Note: `AppSidebar` intentionally does NOT register here.
 */
export function PageCoverProvider({
  isTabCovered,
  children,
}: {
  isTabCovered: boolean;
  children: ReactNode;
}) {
  const activeIdsRef = useRef<Set<symbol>>(new Set());
  const [layerCount, setLayerCount] = useState(0);

  const acquire = useCallback((id: symbol) => {
    if (!activeIdsRef.current.has(id)) {
      activeIdsRef.current.add(id);
      setLayerCount(activeIdsRef.current.size);
    }
  }, []);

  const release = useCallback((id: symbol) => {
    if (activeIdsRef.current.delete(id)) {
      setLayerCount(activeIdsRef.current.size);
    }
  }, []);

  const isOverlayCovered = layerCount > 0;
  const isPageCovered = isTabCovered || isOverlayCovered;

  const value = useMemo<PageCoverContextValue>(
    () => ({ isPageCovered, isOverlayCovered, acquire, release }),
    [isPageCovered, isOverlayCovered, acquire, release],
  );

  return <PageCoverContext.Provider value={value}>{children}</PageCoverContext.Provider>;
}

/**
 * Unified signal: true when any covering overlay (including close animation settle) is active
 * or when `activeTab !== 'habits'`.
 */
export function useIsPageCovered(): boolean {
  return useContext(PageCoverContext).isPageCovered;
}

/**
 * Overlay-only cover signal: true when any sheet, subsheet, confirm dialog, or timer drawer is open
 * (or settling closed), regardless of which top-level tab is active.
 */
export function useIsOverlayCovered(): boolean {
  return useContext(PageCoverContext).isOverlayCovered;
}

/**
 * Register a covering overlay layer with optional close-animation settle hold time.
 * When `prefers-reduced-motion: reduce` is enabled, close settle completes immediately (0ms).
 */
export function useRegisterPageCover(
  open: boolean,
  options?: { closeSettleMs?: number },
): void {
  const { acquire, release } = useContext(PageCoverContext);
  const idRef = useRef<symbol | null>(null);
  if (!idRef.current) {
    idRef.current = Symbol('page-cover');
  }
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasOpenRef = useRef(false);
  const closeSettleMs = options?.closeSettleMs ?? 0;

  useEffect(() => {
    const id = idRef.current!;

    if (open) {
      if (settleTimerRef.current !== null) {
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      wasOpenRef.current = true;
      acquire(id);
      return;
    }

    if (!wasOpenRef.current) {
      return;
    }
    wasOpenRef.current = false;

    const effectiveSettleMs = prefersReducedMotion() ? 0 : Math.max(0, closeSettleMs);
    if (effectiveSettleMs <= 0) {
      release(id);
      return;
    }

    if (settleTimerRef.current !== null) {
      clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = setTimeout(() => {
      settleTimerRef.current = null;
      release(id);
    }, effectiveSettleMs);
  }, [open, closeSettleMs, acquire, release]);

  useEffect(() => {
    const id = idRef.current!;
    return () => {
      if (settleTimerRef.current !== null) {
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      release(id);
    };
  }, [release]);
}
