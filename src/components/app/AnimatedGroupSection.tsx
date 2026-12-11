import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  clearContextSnapPending,
  completeGroupCollapseMotion,
  computeStackOffsetPx,
  createInitialGroupCollapseMotionState,
  getGroupCollapseTimings,
  reduceGroupCollapseMotion,
  type GroupCollapseMotionState,
  type GroupCollapseTimings,
} from '@/lib/groupMotion';
import { recordFlipExecution } from '@/lib/layoutDebug';
import { shouldRunFlipLayout } from '@/lib/layoutStability';
import { FLIP_SLIDE_DURATION_MS, prefersReducedMotion } from '@/lib/motionTiming';
import { cn } from '@/lib/utils';

const FLIP_EASING = 'cubic-bezier(0.4, 0, 0.2, 1)';

export function getGroupCardStackStyle(
  index: number,
  total: number,
  isCollapsed: boolean,
  shouldAnimate: boolean,
  isAnimating: boolean,
  timings?: GroupCollapseTimings,
): CSSProperties {
  const delay = timings?.cardDelays[index] ?? 0;
  const duration = timings?.cardDurationMs ?? 0;
  const easing = timings?.easing ?? FLIP_EASING;
  const showTransform = isCollapsed || shouldAnimate;

  return {
    zIndex: Math.max(1, total - index),
    transform: showTransform
      ? isCollapsed
        ? 'translate3d(0, var(--stack-dy, -12px), 0) scale(0.97)'
        : 'translate3d(0, 0, 0) scale(1)'
      : undefined,
    opacity: isCollapsed ? 0 : 1,
    willChange: isAnimating ? 'transform, opacity' : undefined,
    transitionProperty: shouldAnimate ? 'transform, opacity' : 'none',
    transitionDuration: shouldAnimate ? `${duration}ms` : '0ms',
    transitionTimingFunction: easing,
    transitionDelay: shouldAnimate ? `${delay}ms` : '0ms',
  };
}

export function useStackSlotOffsets(
  slotElsRef: { current: Map<string, HTMLDivElement> },
  orderedIds: string[],
  layoutKey: string,
) {
  const orderedIdsRef = useRef(orderedIds);
  orderedIdsRef.current = orderedIds;
  const orderKey = orderedIds.join(',');
  useLayoutEffect(() => {
    const ids = orderedIdsRef.current;
    for (let i = 0; i < ids.length; i++) {
      const el = slotElsRef.current.get(ids[i]);
      if (!el) continue;
      const shift = computeStackOffsetPx(el.offsetTop, i);
      const nextVal = `${shift}px`;
      if (el.style.getPropertyValue('--stack-dy') !== nextVal) {
        el.style.setProperty('--stack-dy', nextVal);
      }
    }
  }, [orderKey, layoutKey, slotElsRef]);
}

export function useGroupCollapseMotion({
  contextKey,
  isCollapsed,
  cardCount,
}: {
  contextKey: string;
  isCollapsed: boolean;
  cardCount: number;
}): {
  motion: GroupCollapseMotionState;
  timings: GroupCollapseTimings;
} {
  const [motion, setMotion] = useState<GroupCollapseMotionState>(() =>
    createInitialGroupCollapseMotionState(contextKey, isCollapsed),
  );
  const reducedMotion = prefersReducedMotion();

  const nextMotion = reduceGroupCollapseMotion(motion, {
    contextKey,
    isCollapsed,
    reducedMotion,
  });
  if (nextMotion !== motion) {
    setMotion(nextMotion);
  }

  useEffect(() => {
    if (!nextMotion.contextSnapPending) return;
    setMotion(clearContextSnapPending);
  }, [nextMotion.contextSnapPending]);

  const activeDirection =
    nextMotion.direction ?? (nextMotion.isCollapsed ? 'collapse' : 'expand');
  const timings = getGroupCollapseTimings(
    cardCount,
    activeDirection,
    reducedMotion || !nextMotion.shouldAnimate,
  );

  useEffect(() => {
    if (!nextMotion.isAnimating || !nextMotion.direction || reducedMotion) {
      return;
    }
    const timer = window.setTimeout(() => {
      setMotion(completeGroupCollapseMotion);
    }, timings.settleDurationMs + 24);
    return () => {
      window.clearTimeout(timer);
    };
  }, [
    nextMotion.isAnimating,
    nextMotion.direction,
    nextMotion.isCollapsed,
    nextMotion.contextKey,
    timings.settleDurationMs,
    reducedMotion,
  ]);

  return { motion: nextMotion, timings };
}

export function AnimatedGroupSection({
  isCollapsed,
  contextKey,
  cardCount,
  renderHeader,
  children,
}: {
  isCollapsed: boolean;
  contextKey: string;
  cardCount: number;
  renderHeader: (chevronStyle: CSSProperties) => ReactNode;
  children: (args: {
    motion: GroupCollapseMotionState;
    timings: GroupCollapseTimings;
  }) => ReactNode;
}) {
  const { motion, timings } = useGroupCollapseMotion({
    contextKey,
    isCollapsed,
    cardCount,
  });

  const chevronStyle: CSSProperties = {
    transitionProperty: motion.shouldAnimate ? 'transform' : 'none',
    transitionDuration: motion.shouldAnimate ? `${timings.heightDurationMs}ms` : '0ms',
    transitionTimingFunction: timings.easing,
  };

  return (
    <section>
      {renderHeader(chevronStyle)}
      <div
        className={cn('grid group-collapse-track', isCollapsed && 'pointer-events-none')}
        style={{
          gridTemplateRows: isCollapsed ? '0fr' : '1fr',
          transitionProperty: motion.shouldAnimate ? 'grid-template-rows' : 'none',
          transitionDuration: motion.shouldAnimate ? `${timings.heightDurationMs}ms` : '0ms',
          transitionTimingFunction: timings.easing,
          transitionDelay: motion.shouldAnimate ? `${timings.heightDelayMs}ms` : '0ms',
        }}
        inert={isCollapsed ? true : undefined}
        aria-hidden={isCollapsed || undefined}
      >
        <div className="min-h-0 overflow-hidden">{children({ motion, timings })}</div>
      </div>
    </section>
  );
}

export function StaticAnimatedCardGrid({
  ids,
  layoutKey,
  className,
  isCollapsed,
  motion,
  timings,
  renderItem,
}: {
  ids: string[];
  layoutKey: string;
  className: string;
  isCollapsed: boolean;
  motion: GroupCollapseMotionState;
  timings: GroupCollapseTimings;
  renderItem: (id: string, index: number) => ReactNode;
}) {
  const slotElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  useStackSlotOffsets(slotElsRef, ids, layoutKey);

  return (
    <div className={cn('relative', className)}>
      {ids.map((id, idx) => (
        <div
          key={id}
          ref={(node) => {
            if (node) {
              slotElsRef.current.set(id, node);
            } else {
              slotElsRef.current.delete(id);
            }
          }}
          className="group-collapse-card min-w-0 relative"
          style={getGroupCardStackStyle(
            idx,
            ids.length,
            isCollapsed,
            motion.shouldAnimate,
            motion.isAnimating,
            timings,
          )}
        >
          {renderItem(id, idx)}
        </div>
      ))}
    </div>
  );
}

/**
 * Shared animated card grid supporting BOTH card-stack collapse/expand AND
 * FLIP sliding when items reorder or leave after delayed completion.
 */
export function FlipAnimatedCardGrid({
  ids,
  animateContextKey,
  layoutKey,
  className,
  isCollapsed,
  suppressFlip = false,
  motion,
  timings,
  renderItem,
}: {
  ids: string[];
  animateContextKey: string;
  layoutKey: string;
  className: string;
  isCollapsed: boolean;
  suppressFlip?: boolean;
  motion: GroupCollapseMotionState;
  timings: GroupCollapseTimings;
  renderItem: (id: string, index: number) => ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const slotElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const prevRectsRef = useRef<Map<string, { left: number; top: number }>>(new Map());
  const prevOrderRef = useRef<string>('');
  const prevContextRef = useRef<string>(animateContextKey);
  const cleanupFnsRef = useRef<Map<string, () => void>>(new Map());

  const idsRef = useRef(ids);
  idsRef.current = ids;
  const orderSignature = ids.join(',');

  const clearItemAnimation = (id: string) => {
    const cleanup = cleanupFnsRef.current.get(id);
    if (cleanup) {
      cleanup();
      cleanupFnsRef.current.delete(id);
    }
  };

  const clearAllAnimations = () => {
    for (const cleanup of cleanupFnsRef.current.values()) {
      cleanup();
    }
    cleanupFnsRef.current.clear();
  };

  useEffect(() => {
    const handleResize = () => {
      clearAllAnimations();
      prevOrderRef.current = '';
      prevRectsRef.current = new Map();
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      clearAllAnimations();
    };
  }, []);

  useStackSlotOffsets(slotElsRef, ids, layoutKey);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (suppressFlip || isCollapsed) {
      const hadRunningFlip = cleanupFnsRef.current.size > 0;
      const orderChangedWhileSuppressed =
        prevOrderRef.current !== '' && prevOrderRef.current !== orderSignature;
      if (hadRunningFlip || orderChangedWhileSuppressed) {
        clearAllAnimations();
        prevOrderRef.current = '';
        prevRectsRef.current = new Map();
      }
      return;
    }

    const action = shouldRunFlipLayout({
      prevContext: prevContextRef.current,
      nextContext: animateContextKey,
      prevOrderSignature: prevOrderRef.current,
      nextOrderSignature: orderSignature,
      reducedMotion: prefersReducedMotion(),
    });

    if (action === 'skip') {
      return;
    }

    const currentIds = idsRef.current;
    const containerRect = container.getBoundingClientRect();
    const nextRects = new Map<string, { left: number; top: number }>();

    for (const id of currentIds) {
      const el = slotElsRef.current.get(id);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      nextRects.set(id, {
        left: r.left - containerRect.left,
        top: r.top - containerRect.top,
      });
    }

    if (action === 'reset') {
      clearAllAnimations();
      prevContextRef.current = animateContextKey;
      prevOrderRef.current = orderSignature;
      prevRectsRef.current = nextRects;
      return;
    }

    const animatedNodes: { id: string; el: HTMLDivElement; dy: number }[] = [];

    for (const id of currentIds) {
      const el = slotElsRef.current.get(id);
      const prevPos = prevRectsRef.current.get(id);
      const nextPos = nextRects.get(id);
      if (!el || !prevPos || !nextPos) continue;

      const dx = prevPos.left - nextPos.left;
      const dy = prevPos.top - nextPos.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;

      clearItemAnimation(id);
      el.style.transition = 'none';
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      el.style.willChange = 'transform';
      el.style.zIndex = dy > 0 ? '1' : '2';
      animatedNodes.push({ id, el, dy });
    }

    if (animatedNodes.length > 0) {
      recordFlipExecution();
      void container.offsetHeight;
      const rafId = window.requestAnimationFrame(() => {
        for (const { id, el } of animatedNodes) {
          el.style.transition = `transform ${FLIP_SLIDE_DURATION_MS}ms ${FLIP_EASING}`;
          el.style.transform = 'translate3d(0, 0, 0)';

          const finish = () => {
            el.style.transition = '';
            el.style.transform = '';
            el.style.willChange = '';
            el.style.zIndex = '';
            el.removeEventListener('transitionend', onTransitionEnd);
            window.clearTimeout(fallbackTimer);
            cleanupFnsRef.current.delete(id);
          };
          const onTransitionEnd = (ev: TransitionEvent) => {
            if (ev.target === el && ev.propertyName === 'transform') {
              finish();
            }
          };
          el.addEventListener('transitionend', onTransitionEnd);
          const fallbackTimer = window.setTimeout(finish, FLIP_SLIDE_DURATION_MS + 60);
          cleanupFnsRef.current.set(id, () => {
            el.removeEventListener('transitionend', onTransitionEnd);
            window.clearTimeout(fallbackTimer);
            el.style.transition = '';
            el.style.transform = '';
            el.style.willChange = '';
            el.style.zIndex = '';
          });
        }
      });

      for (const { id, el } of animatedNodes) {
        if (!cleanupFnsRef.current.has(id)) {
          cleanupFnsRef.current.set(id, () => {
            window.cancelAnimationFrame(rafId);
            el.style.transition = '';
            el.style.transform = '';
            el.style.willChange = '';
            el.style.zIndex = '';
          });
        }
      }
    }

    prevContextRef.current = animateContextKey;
    prevOrderRef.current = orderSignature;
    prevRectsRef.current = nextRects;
  }, [orderSignature, animateContextKey, suppressFlip, isCollapsed]);

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      {ids.map((id, idx) => (
        <div
          key={id}
          ref={(node) => {
            if (node) {
              slotElsRef.current.set(id, node);
            } else {
              slotElsRef.current.delete(id);
            }
          }}
          className="min-w-0 relative"
        >
          <div
            className="group-collapse-card relative"
            style={getGroupCardStackStyle(
              idx,
              ids.length,
              isCollapsed,
              motion.shouldAnimate,
              motion.isAnimating,
              timings,
            )}
          >
            {renderItem(id, idx)}
          </div>
        </div>
      ))}
    </div>
  );
}
