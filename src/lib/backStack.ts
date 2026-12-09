import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';

export type BackLayerKind = 'popover' | 'subsheet' | 'sheet' | 'sidebar';

interface BackLayerEntry {
  id: number;
  kind: BackLayerKind;
  seq: number;
  onBack: () => void;
}

const KIND_PRIORITY: Record<BackLayerKind, number> = {
  popover: 40,
  subsheet: 30,
  sheet: 20,
  sidebar: 10,
};

let nextId = 1;
let nextSeq = 1;
const layers = new Map<number, BackLayerEntry>();
const listeners = new Set<() => void>();
let rootBackHandler: (() => void) | null = null;
let cachedHasOpenSheet = false;

function computeHasOpenSheet(): boolean {
  for (const layer of layers.values()) {
    if (layer.kind === 'sheet' || layer.kind === 'subsheet') {
      return true;
    }
  }
  return false;
}

function notify() {
  const next = computeHasOpenSheet();
  if (next !== cachedHasOpenSheet) {
    cachedHasOpenSheet = next;
    for (const fn of listeners) fn();
  }
}

export function registerBackLayer(options: {
  kind: BackLayerKind;
  onBack: () => void;
}): () => void {
  const id = nextId++;
  const seq = nextSeq++;
  layers.set(id, { id, kind: options.kind, seq, onBack: options.onBack });
  notify();
  return () => {
    layers.delete(id);
    notify();
  };
}

export function setRootBackHandler(handler: (() => void) | null): void {
  rootBackHandler = handler;
}

export function dispatchBackPress(): boolean {
  if (layers.size > 0) {
    let top: BackLayerEntry | null = null;
    for (const entry of layers.values()) {
      if (!top) {
        top = entry;
        continue;
      }
      const pEntry = KIND_PRIORITY[entry.kind];
      const pTop = KIND_PRIORITY[top.kind];
      if (pEntry > pTop || (pEntry === pTop && entry.seq > top.seq)) {
        top = entry;
      }
    }
    if (top) {
      top.onBack();
      return true;
    }
  }

  if (rootBackHandler) {
    rootBackHandler();
    return true;
  }
  return false;
}

export function exitAndroidApp(): void {
  if (Capacitor.isNativePlatform()) {
    void CapApp.exitApp();
  }
}

export function initPlatformBackListeners(): () => void {
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    if (e.defaultPrevented || e.isComposing) return;
    // Allow open Radix Select / listbox popovers to close themselves via Radix first
    if (document.querySelector('[role="listbox"][data-state="open"]')) return;
    if (dispatchBackPress()) {
      e.preventDefault();
    }
  };

  window.addEventListener('keydown', handleKeyDown);

  let capHandle: { remove: () => Promise<void> } | null = null;
  let cancelled = false;
  if (Capacitor.isNativePlatform()) {
    void CapApp.addListener('backButton', () => {
      // If a native DOM listbox popover is open, dismiss it first
      const openListbox = document.querySelector<HTMLElement>('[role="listbox"][data-state="open"]');
      if (openListbox) {
        openListbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return;
      }
      dispatchBackPress();
    }).then((handle) => {
      if (cancelled) {
        void handle.remove();
      } else {
        capHandle = handle;
      }
    });
  }

  return () => {
    cancelled = true;
    window.removeEventListener('keydown', handleKeyDown);
    if (capHandle) {
      void capHandle.remove();
    }
  };
}

export function useBackStack({
  enabled,
  kind,
  onBack,
}: {
  enabled: boolean;
  kind: BackLayerKind;
  onBack: () => void;
}): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!enabled) return;
    return registerBackLayer({
      kind,
      onBack: () => onBackRef.current(),
    });
  }, [enabled, kind]);
}

function subscribeHasOpenSheet(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getHasOpenSheetSnapshot(): boolean {
  return cachedHasOpenSheet;
}

export function useHasOpenSheet(): boolean {
  return useSyncExternalStore(
    subscribeHasOpenSheet,
    getHasOpenSheetSnapshot,
    () => false,
  );
}
