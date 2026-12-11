import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { recordResizeObserverCallback } from '@/lib/layoutDebug';
import { cn } from '@/lib/utils';

interface ChipScrollerProps {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  fadeSizePx?: number;
  wrapOnDesktop?: boolean;
}

/**
 * Horizontal chip row with completely hidden scrollbar and smooth edge fade
 * whenever content extends past the left or right viewport edges.
 */
export function ChipScroller({
  children,
  className,
  innerClassName,
  fadeSizePx = 22,
  wrapOnDesktop = false,
}: ChipScrollerProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [edges, setEdges] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });

  const updateEdges = useCallback((fromObserver = false) => {
    if (fromObserver) {
      recordResizeObserverCallback('ChipScroller');
    }
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 2) {
      setEdges((prev) => (prev.left || prev.right ? { left: false, right: false } : prev));
      return;
    }
    const left = el.scrollLeft > 3;
    const right = el.scrollLeft < maxScroll - 3;
    setEdges((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    updateEdges(false);
    const rafId = window.requestAnimationFrame(() => updateEdges(false));
    const el = scrollerRef.current;
    const innerEl = innerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      return () => window.cancelAnimationFrame(rafId);
    }
    const observer = new ResizeObserver(() => updateEdges(true));
    observer.observe(el);
    if (innerEl) observer.observe(innerEl);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [updateEdges, children]);

  const maskGradient = (() => {
    if (!edges.left && !edges.right) return undefined;
    const leftStop = edges.left ? `transparent 0px, black ${fadeSizePx}px` : 'black 0px';
    const rightStop = edges.right
      ? `black calc(100% - ${fadeSizePx}px), transparent 100%`
      : 'black 100%';
    return `linear-gradient(to right, ${leftStop}, ${rightStop})`;
  })();

  return (
    <div
      ref={scrollerRef}
      onScroll={() => updateEdges(false)}
      style={
        maskGradient
          ? { maskImage: maskGradient, WebkitMaskImage: maskGradient }
          : undefined
      }
      className={cn(
        'overflow-x-auto no-scrollbar',
        wrapOnDesktop && 'lg:overflow-visible',
        className,
      )}
    >
      <div
        ref={innerRef}
        className={cn(
          'flex items-center gap-2 w-max min-w-full',
          wrapOnDesktop && 'lg:w-full lg:flex-wrap',
          innerClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}
