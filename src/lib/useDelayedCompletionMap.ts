import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { recordLayoutEffectSetState } from '@/lib/layoutDebug';
import {
  resolveGroupCollapseOnCompletionChange,
  resolveGroupCollapseOnManualToggle,
  type GroupCollapseRecord,
  type HabitGroupKey,
} from '@/lib/grouping';
import {
  AUTO_COLLAPSE_DELAY_MS,
  FLIP_SLIDE_DURATION_MS,
  SORT_DELAY_MS,
  prefersReducedMotion,
} from '@/lib/motionTiming';

/**
 * Pure framework-agnostic controller managing delayed completion state for group sorting.
 * - Initial entries and context switches (date/day/filter change) synchronize immediately (0ms).
 * - While `isPageCovered === true`, pending sort timers are cancelled and NO new countdown starts;
 *   `lastRealMap` still tracks latest real completion while `delayedMap` preserves the pre-cover order.
 * - When uncovered (`isPageCovered === false`), any divergence between latest real state and delayed state
 *   starts a `delayMs` timer; reverting back to `delayedMap` before commit cancels the timer cleanly.
 */
export class DelayedCompletionController {
  private delayedMap = new Map<string, boolean>();
  private lastRealMap = new Map<string, boolean>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private contextKey = '';
  private initialized = false;
  private covered = false;
  private disposed = false;

  constructor(private readonly delayMs = SORT_DELAY_MS) {}

  getContextKey(): string {
    return this.contextKey;
  }

  hasInitialized(): boolean {
    return this.initialized;
  }

  hasPendingTimers(): boolean {
    return this.timers.size > 0;
  }

  getSnapshot(
    realMap: ReadonlyMap<string, boolean>,
    nextContextKey: string,
  ): Map<string, boolean> {
    if (!this.initialized || this.contextKey !== nextContextKey) {
      return new Map(realMap);
    }
    const snapshot = new Map<string, boolean>();
    for (const [id, realVal] of realMap.entries()) {
      if (!this.lastRealMap.has(id)) {
        snapshot.set(id, realVal);
      } else {
        snapshot.set(id, this.delayedMap.get(id) ?? realVal);
      }
    }
    return snapshot;
  }

  sync(
    realMap: ReadonlyMap<string, boolean>,
    nextContextKey: string,
    onCommit: () => void,
    isPageCovered = false,
  ): boolean {
    if (this.disposed) return false;
    this.covered = isPageCovered;

    if (!this.initialized || this.contextKey !== nextContextKey) {
      this.clearAllTimers();
      this.initialized = true;
      this.contextKey = nextContextKey;
      this.delayedMap = new Map(realMap);
      this.lastRealMap = new Map(realMap);
      return false;
    }

    // Remove entries that no longer exist in the current list
    for (const id of Array.from(this.timers.keys())) {
      if (!realMap.has(id)) {
        this.clearTimer(id);
      }
    }
    for (const id of Array.from(this.delayedMap.keys())) {
      if (!realMap.has(id)) {
        this.delayedMap.delete(id);
      }
    }
    for (const id of Array.from(this.lastRealMap.keys())) {
      if (!realMap.has(id)) {
        this.lastRealMap.delete(id);
      }
    }

    let immediateChanged = false;

    if (isPageCovered) {
      // Cancel all sort countdowns while covered; do not start timers until uncovered.
      this.clearAllTimers();
      for (const [id, realVal] of realMap.entries()) {
        const prevReal = this.lastRealMap.get(id);
        if (prevReal === undefined) {
          this.delayedMap.set(id, realVal);
          this.lastRealMap.set(id, realVal);
          immediateChanged = true;
        } else {
          this.lastRealMap.set(id, realVal);
        }
      }
      return immediateChanged;
    }

    for (const [id, realVal] of realMap.entries()) {
      const prevReal = this.lastRealMap.get(id);
      if (prevReal === undefined) {
        // Newly added item adopts real state immediately
        this.delayedMap.set(id, realVal);
        this.lastRealMap.set(id, realVal);
        immediateChanged = true;
        continue;
      }

      const currentDelayed = this.delayedMap.get(id) ?? prevReal;
      const realChanged = prevReal !== realVal;
      this.lastRealMap.set(id, realVal);

      if (realVal === currentDelayed) {
        // Already matches sorted state (or reverted before timer / while covered) -> cancel timer
        if (this.timers.has(id)) {
          this.clearTimer(id);
        }
        continue;
      }

      if (realChanged || !this.timers.has(id)) {
        this.clearTimer(id);
        const timerId = setTimeout(() => {
          this.timers.delete(id);
          if (this.disposed || this.covered) return;
          if (this.lastRealMap.get(id) === realVal) {
            this.delayedMap.set(id, realVal);
            onCommit();
          }
        }, this.delayMs);
        this.timers.set(id, timerId);
      }
    }

    return immediateChanged;
  }

  clearTimer(id: string): void {
    const existing = this.timers.get(id);
    if (existing !== undefined) {
      clearTimeout(existing);
      this.timers.delete(id);
    }
  }

  clearAllTimers(): void {
    for (const timerId of this.timers.values()) {
      clearTimeout(timerId);
    }
    this.timers.clear();
  }

  dispose(): void {
    this.disposed = true;
    this.clearAllTimers();
  }
}

export interface GroupCollapseSyncItem {
  key: Exclude<HabitGroupKey, 'other'>;
  hasNormalHabits: boolean;
  delayedGroupDone: boolean;
  realGroupDone: boolean;
  /** Current sorted habit ID signature for this group; change indicates cards will slide. */
  orderSignature: string;
}

export interface GroupCollapseSyncInput {
  dayKey: string;
  contextKey: string;
  isPageCovered: boolean;
  reducedMotion: boolean;
  groups: GroupCollapseSyncItem[];
}

/**
 * Pure framework-agnostic controller managing group auto-collapse timing & cover deferral.
 * - Initial mount never auto-collapses.
 * - Day rollover resets collapse records (`records = {}`).
 * - Context switches (selectedDateKey/filter) release auto-collapsed incomplete groups, preserve manual overrides, and never auto-collapse.
 * - Auto-collapse chains strictly AFTER card slide finishes:
 *   (slideDurationMs if cards reordered and !reducedMotion else 0) + autoCollapseDelayMs.
 * - If `isPageCovered` becomes true while waiting, the timer cancels and restarts from `autoCollapseDelayMs` when uncovered
 *   (only if still complete & eligible).
 */
export class GroupAutoCollapseController {
  private dayKey = '';
  private contextKey = '';
  private initialized = false;
  private covered = false;
  private disposed = false;
  private records: Partial<Record<HabitGroupKey, GroupCollapseRecord>> = {};
  private prevGroupDone: Partial<Record<HabitGroupKey, boolean>> = {};
  private prevOrderSig: Partial<Record<HabitGroupKey, string>> = {};
  private pendingAutoCollapse: Partial<Record<HabitGroupKey, boolean>> = {};
  private timers: Partial<Record<HabitGroupKey, ReturnType<typeof setTimeout>>> = {};

  constructor(
    private readonly autoCollapseDelayMs = AUTO_COLLAPSE_DELAY_MS,
    private readonly slideDurationMs = FLIP_SLIDE_DURATION_MS,
  ) {}

  getRecordsSnapshot(): Partial<Record<HabitGroupKey, GroupCollapseRecord>> {
    return { ...this.records };
  }

  getActiveDayKey(): string {
    return this.dayKey;
  }

  hasPendingTimer(key: HabitGroupKey): boolean {
    return this.timers[key] !== undefined;
  }

  toggle(
    key: Exclude<HabitGroupKey, 'other'>,
    isRestrictOnly: boolean,
    delayedGroupDone: boolean,
    onCommit: () => void,
  ): void {
    if (this.disposed) return;
    this.clearTimer(key);
    delete this.pendingAutoCollapse[key];
    this.records = {
      ...this.records,
      [key]: resolveGroupCollapseOnManualToggle(
        this.records[key],
        isRestrictOnly,
        delayedGroupDone,
      ),
    };
    onCommit();
  }

  sync(input: GroupCollapseSyncInput, onCommit: () => void): boolean {
    if (this.disposed) return false;
    this.covered = input.isPageCovered;

    if (!this.initialized) {
      this.initialized = true;
      this.dayKey = input.dayKey;
      this.contextKey = input.contextKey;
      this.records = {};
      this.prevGroupDone = {};
      this.prevOrderSig = {};
      for (const g of input.groups) {
        this.prevGroupDone[g.key] = g.delayedGroupDone;
        this.prevOrderSig[g.key] = g.orderSignature;
      }
      return false;
    }

    if (this.dayKey !== input.dayKey) {
      this.clearAllTimers();
      this.dayKey = input.dayKey;
      this.contextKey = input.contextKey;
      const hadRecords = Object.keys(this.records).length > 0;
      this.records = {};
      this.pendingAutoCollapse = {};
      this.prevGroupDone = {};
      this.prevOrderSig = {};
      for (const g of input.groups) {
        this.prevGroupDone[g.key] = g.delayedGroupDone;
        this.prevOrderSig[g.key] = g.orderSignature;
      }
      if (hadRecords) {
        onCommit();
      }
      return hadRecords;
    }

    if (this.contextKey !== input.contextKey) {
      this.clearAllTimers();
      this.contextKey = input.contextKey;
      this.pendingAutoCollapse = {};
      this.prevGroupDone = {};
      this.prevOrderSig = {};
      let needsPatch = false;
      const nextRecords = { ...this.records };
      for (const g of input.groups) {
        this.prevGroupDone[g.key] = g.delayedGroupDone;
        this.prevOrderSig[g.key] = g.orderSignature;
        const rec = nextRecords[g.key];
        if (rec?.collapsed && rec.source === 'auto' && !g.delayedGroupDone) {
          nextRecords[g.key] = {
            collapsed: false,
            source: 'default',
            suppressAutoCollapse: false,
          };
          needsPatch = true;
        }
      }
      if (needsPatch) {
        this.records = nextRecords;
        onCommit();
      }
      return needsPatch;
    }

    // Clear timers/pending for groups no longer present
    const presentKeys = new Set<HabitGroupKey>(input.groups.map((g) => g.key));
    for (const k of Object.keys(this.timers) as HabitGroupKey[]) {
      if (!presentKeys.has(k)) {
        this.clearTimer(k);
        delete this.pendingAutoCollapse[k];
      }
    }

    let recordsChanged = false;
    const nextRecords = { ...this.records };

    for (const g of input.groups) {
      const prevDone = Boolean(this.prevGroupDone[g.key]);
      const nextDone = g.delayedGroupDone;
      const prevSig = this.prevOrderSig[g.key];
      const orderChanged = prevSig !== undefined && prevSig !== g.orderSignature;

      this.prevGroupDone[g.key] = nextDone;
      this.prevOrderSig[g.key] = g.orderSignature;

      const currentRecord = nextRecords[g.key];
      const transition = resolveGroupCollapseOnCompletionChange({
        hasNormalHabits: g.hasNormalHabits,
        prevGroupDone: prevDone,
        nextGroupDone: nextDone,
        record: currentRecord,
      });

      if (transition.nextRecord) {
        nextRecords[g.key] = transition.nextRecord;
        recordsChanged = true;
      }

      if (transition.cancelAutoCollapse || !g.realGroupDone) {
        this.clearTimer(g.key);
        delete this.pendingAutoCollapse[g.key];
        continue;
      }

      let didJustSlide = false;
      if (transition.scheduleAutoCollapse && g.realGroupDone) {
        this.pendingAutoCollapse[g.key] = true;
        didJustSlide = orderChanged && !input.reducedMotion;
      }

      const activeRecord = nextRecords[g.key];
      if (!this.pendingAutoCollapse[g.key]) {
        continue;
      }

      if (
        !g.hasNormalHabits ||
        !g.delayedGroupDone ||
        !g.realGroupDone ||
        activeRecord?.suppressAutoCollapse ||
        activeRecord?.collapsed
      ) {
        this.clearTimer(g.key);
        delete this.pendingAutoCollapse[g.key];
        continue;
      }

      if (input.isPageCovered) {
        // Defer auto-collapse while covered; keep pendingAutoCollapse armed
        this.clearTimer(g.key);
        continue;
      }

      if (this.timers[g.key] === undefined) {
        const waitMs = (didJustSlide ? this.slideDurationMs : 0) + this.autoCollapseDelayMs;
        const groupKey = g.key;
        this.timers[groupKey] = setTimeout(() => {
          delete this.timers[groupKey];
          if (this.disposed || this.covered) return;
          const latest = this.records[groupKey];
          if (latest?.suppressAutoCollapse || latest?.collapsed) {
            delete this.pendingAutoCollapse[groupKey];
            return;
          }
          delete this.pendingAutoCollapse[groupKey];
          this.records = {
            ...this.records,
            [groupKey]: {
              collapsed: true,
              source: 'auto',
              suppressAutoCollapse: false,
            },
          };
          onCommit();
        }, waitMs);
      }
    }

    if (recordsChanged) {
      this.records = nextRecords;
      onCommit();
    }
    return recordsChanged;
  }

  clearTimer(key: HabitGroupKey): void {
    const timer = this.timers[key];
    if (timer !== undefined) {
      clearTimeout(timer);
      delete this.timers[key];
    }
  }

  clearAllTimers(): void {
    for (const key of Object.keys(this.timers) as HabitGroupKey[]) {
      this.clearTimer(key);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.clearAllTimers();
  }
}

/**
 * React hook returning a Map<habitId, delayedCompleted> that:
 * - Updates immediately (0ms) on initial mount or when `contextKey` changes.
 * - Defers countdowns while `isPageCovered` is true.
 * - Waits `delayMs` (default SORT_DELAY_MS) after uncover or completion change.
 */
export function useDelayedCompletionMap(
  realDoneById: ReadonlyMap<string, boolean>,
  contextKey: string,
  isPageCovered = false,
  delayMs = SORT_DELAY_MS,
): Map<string, boolean> {
  const controllerRef = useRef<DelayedCompletionController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new DelayedCompletionController(delayMs);
  }
  const [version, setVersion] = useState(0);
  const bumpVersion = useCallback(() => {
    setVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    const controller = controllerRef.current;
    return () => {
      controller?.clearAllTimers();
    };
  }, []);

  useLayoutEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    const immediateChanged = controller.sync(realDoneById, contextKey, bumpVersion, isPageCovered);
    if (immediateChanged) {
      recordLayoutEffectSetState('useDelayedCompletionMap:bumpVersion');
      bumpVersion();
    }
  }, [realDoneById, contextKey, isPageCovered, bumpVersion]);

  return useMemo(
    () => controllerRef.current!.getSnapshot(realDoneById, contextKey),
    [realDoneById, contextKey, version],
  );
}

/**
 * React hook binding `GroupAutoCollapseController` above tab switches so group collapse records
 * and pending auto-collapse waits persist across cover states & tab switches.
 */
export function useGroupAutoCollapse(input: GroupCollapseSyncInput, enabled = true): {
  collapseRecords: Partial<Record<HabitGroupKey, GroupCollapseRecord>>;
  toggleGroupCollapsed: (
    key: Exclude<HabitGroupKey, 'other'>,
    isRestrictOnly: boolean,
    delayedGroupDone: boolean,
  ) => void;
} {
  const controllerRef = useRef<GroupAutoCollapseController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new GroupAutoCollapseController(
      AUTO_COLLAPSE_DELAY_MS,
      FLIP_SLIDE_DURATION_MS,
    );
  }
  const [version, setVersion] = useState(0);
  const bumpVersion = useCallback(() => {
    setVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    const controller = controllerRef.current;
    return () => {
      controller?.clearAllTimers();
    };
  }, []);

  useLayoutEffect(() => {
    if (!enabled) return;
    const changed = controllerRef.current?.sync(input, bumpVersion);
    if (changed) {
      recordLayoutEffectSetState('useGroupAutoCollapse:bumpVersion');
    }
  }, [enabled, input, bumpVersion]);

  const collapseRecords = useMemo(() => {
    void version;
    const ctrl = controllerRef.current!;
    if (ctrl.getActiveDayKey() && ctrl.getActiveDayKey() !== input.dayKey) {
      return {};
    }
    return ctrl.getRecordsSnapshot();
  }, [input.dayKey, version]);

  const toggleGroupCollapsed = useCallback(
    (
      key: Exclude<HabitGroupKey, 'other'>,
      isRestrictOnly: boolean,
      delayedGroupDone: boolean,
    ) => {
      controllerRef.current?.toggle(key, isRestrictOnly, delayedGroupDone, bumpVersion);
    },
    [bumpVersion],
  );

  return { collapseRecords, toggleGroupCollapsed };
}

export { prefersReducedMotion };
