import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/utils';

/**
 * Container with a smoothly sliding active pill background behind adjacent
 * interactive items (nav docks, segmented controls, week date strip, sidebar lists).
 * Mark the active child element with `data-pill-active="true"`.
 */
export function SlidingPillTrack({
  activeKey,
  resetKey,
  className,
  style,
  pillClassName = 'rounded-full bg-[var(--seg-active-bg)] shadow-2xs',
  onClick,
  children,
}: {
  activeKey: string | number | null | undefined;
  /** Changing this key snaps the pill immediately without animating (e.g. week swipe swap). */
  resetKey?: string | number;
  className?: string;
  style?: CSSProperties;
  pillClassName?: string;
  onClick?: (e: MouseEvent<HTMLDivElement>) => void;
  children: ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [rect, setRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    visible: boolean;
  }>({ left: 0, top: 0, width: 0, height: 0, visible: false });
  const [animate, setAnimate] = useState(false);
  const prevResetRef = useRef(resetKey);
  const wasVisibleRef = useRef(false);

  const measure = useCallback((): boolean => {
    const container = containerRef.current;
    if (!container) return false;
    const activeEl = container.querySelector<HTMLElement>('[data-pill-active="true"]');
    if (!activeEl) {
      wasVisibleRef.current = false;
      setRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return false;
    }
    const left = activeEl.offsetLeft;
    const top = activeEl.offsetTop;
    const width = activeEl.offsetWidth;
    const height = activeEl.offsetHeight;
    const visible = width > 0 && height > 0;
    setRect((prev) => {
      if (
        prev.left === left &&
        prev.top === top &&
        prev.width === width &&
        prev.height === height &&
        prev.visible === visible
      ) {
        return prev;
      }
      return { left, top, width, height, visible };
    });
    if (visible) {
      wasVisibleRef.current = true;
    } else {
      wasVisibleRef.current = false;
    }
    return visible;
  }, []);

  useLayoutEffect(() => {
    const resetChanged = prevResetRef.current !== resetKey;
    prevResetRef.current = resetKey;

    if (resetChanged || !wasVisibleRef.current) {
      setAnimate(false);
    }

    const visible = measure();
    let rafId = 0;
    if (visible && (resetChanged || !animate)) {
      rafId = window.requestAnimationFrame(() => {
        setAnimate(true);
      });
    }
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, resetKey, measure]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    let rafId = 0;
    const observer = new ResizeObserver(() => {
      const hadVisible = wasVisibleRef.current;
      const visible = measure();
      if (visible && !hadVisible) {
        setAnimate(false);
        rafId = window.requestAnimationFrame(() => {
          setAnimate(true);
        });
      }
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [measure]);

  return (
    <div ref={containerRef} onClick={onClick} style={style} className={cn('relative', className)}>
      <div
        aria-hidden="true"
        style={{
          transform: `translate3d(${rect.left}px, ${rect.top}px, 0)`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
          opacity: rect.visible ? 1 : 0,
        }}
        className={cn(
          'pointer-events-none absolute left-0 top-0 z-[1]',
          animate
            ? 'transition-[transform,width,height,opacity] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none'
            : 'transition-none',
          pillClassName,
        )}
      />
      {children}
    </div>
  );
}
