import { useEffect, useRef } from 'react';

/** Closes a popup on Escape or a click outside. Put the returned ref on the popup. */
export function useDismiss<T extends HTMLElement>(onClose: () => void, ignore?: string) {
  const panel = useRef<T>(null);
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element;
      if (!panel.current?.contains(target) && !(ignore && target.closest(ignore))) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [ignore, onClose]);
  return panel;
}
