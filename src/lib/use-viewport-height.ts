import { useEffect } from "react";

/**
 * Publishes the visible height (shrinks when the on-screen keyboard opens) as --app-h,
 * so the scroll area and the search results always fit above the keyboard.
 */
export function useViewportHeight() {
  useEffect(() => {
    const viewport = window.visualViewport;
    const root = document.documentElement;
    const sync = () =>
      root.style.setProperty("--app-h", `${Math.round(viewport?.height ?? window.innerHeight)}px`);
    sync();
    viewport?.addEventListener("resize", sync);
    window.addEventListener("resize", sync);
    return () => {
      viewport?.removeEventListener("resize", sync);
      window.removeEventListener("resize", sync);
      root.style.removeProperty("--app-h");
    };
  }, []);
}
