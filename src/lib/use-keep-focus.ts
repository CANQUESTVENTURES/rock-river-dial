import { useEffect, useRef, type RefObject } from "react";

/**
 * When a screen swap removes the focused control, keyboard and screen-reader users are dropped at the top of the
 * document. This puts them at the start of the new screen instead. `screen` names what is showing.
 */
export function useKeepFocus(ref: RefObject<HTMLElement | null>, screen: string) {
  const last = useRef<Element | null>(null);
  useEffect(() => {
    const note = (event: FocusEvent) => {
      last.current = event.target as Element;
    };
    document.addEventListener("focusin", note);
    return () => document.removeEventListener("focusin", note);
  }, []);
  useEffect(() => {
    if (last.current && !last.current.isConnected && document.activeElement === document.body)
      ref.current?.focus({ preventScroll: true });
  }, [ref, screen]);
}
