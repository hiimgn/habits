import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Transient bottom-of-screen toast. `toast` holds the text while it is mounted and
 * `toastVisible` drives the fade in/out so the element can animate before unmounting.
 */
export function useToast() {
  const [toast, setToast] = useState<string | null>(null);
  const [toastVisible, setToastVisible] = useState(false);
  const toastHideTimerRef = useRef<number | null>(null);
  const toastUnmountTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    if (toastHideTimerRef.current !== null) {
      window.clearTimeout(toastHideTimerRef.current);
    }
    if (toastUnmountTimerRef.current !== null) {
      window.clearTimeout(toastUnmountTimerRef.current);
    }
    setToast(msg);
    window.requestAnimationFrame(() => {
      setToastVisible(true);
    });
    toastHideTimerRef.current = window.setTimeout(() => {
      toastHideTimerRef.current = null;
      setToastVisible(false);
      toastUnmountTimerRef.current = window.setTimeout(() => {
        toastUnmountTimerRef.current = null;
        setToast(null);
      }, 200);
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastHideTimerRef.current !== null) window.clearTimeout(toastHideTimerRef.current);
      if (toastUnmountTimerRef.current !== null) window.clearTimeout(toastUnmountTimerRef.current);
    };
  }, []);

  return { toast, toastVisible, showToast };
}
