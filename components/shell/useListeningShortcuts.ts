import { useEffect, useEffectEvent } from "react";

export const SHORTCUTS = {
  KeyR: "Replay or stop the latest clip",
  KeyM: "Mute or unmute live radio",
  KeyT: "Show or hide the transcript",
} as const;

export function useListeningShortcuts(handlers: Record<keyof typeof SHORTCUTS, () => void>) {
  const handle = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.repeat || event.isComposing || !event.altKey ||
      event.ctrlKey || event.metaKey || event.shiftKey || !Object.hasOwn(SHORTCUTS, event.code)) return;
    // Option can also type accents. Do not intercept text input, menus or
    // keyboard actions in a browser dialog.
    if (event.target instanceof HTMLElement && (event.target.isContentEditable ||
      event.target.closest("input, textarea, select, [role=textbox], dialog, [popover]"))) return;
    if (document.querySelector("dialog[open], :popover-open")) return;
    event.preventDefault();
    handlers[event.code as keyof typeof SHORTCUTS]();
  });
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) { handle(event); }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
