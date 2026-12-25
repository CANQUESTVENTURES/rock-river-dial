import { useEffect, type RefObject } from "react";

const STOPS =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]';

/**
 * Moves keyboard focus into a dialog when it opens and back to the control that opened it when it closes.
 * A modal dialog also keeps Tab inside. The dialog element needs tabIndex={-1}.
 */
export function useDialogFocus(
  ref: RefObject<HTMLElement | null>,
  { open = true, modal = false }: { open?: boolean; modal?: boolean } = {},
) {
  useEffect(() => {
    const box = ref.current;
    if (!open || !box) return;
    const opener = document.activeElement as HTMLElement | null;
    box.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const stops = [...box.querySelectorAll<HTMLElement>(STOPS)];
      const first = stops[0];
      const last = stops.at(-1);
      if (!first || !last) return;
      const at = document.activeElement;
      const outside = !box.contains(at);
      if (event.shiftKey && (at === first || at === box || outside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (at === last || outside)) {
        event.preventDefault();
        first.focus();
      }
    };
    if (modal) document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      // Leave focus alone when the listener has already moved on to something else.
      const at = document.activeElement;
      if (opener?.isConnected && (!at || at === document.body || box.contains(at)))
        opener.focus({ preventScroll: true });
    };
  }, [ref, open, modal]);
}
