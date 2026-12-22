import { useState, useSyncExternalStore } from "react";

const compactQuery = "(max-width: 849px)";

function subscribe(notify: () => void) {
  const media = window.matchMedia(compactQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

/** A narrow window starts on the map. Preserve the desktop preference on rotation. */
export function useTranscriptVisibility() {
  const compact = useSyncExternalStore(
    subscribe, () => window.matchMedia(compactQuery).matches, () => false,
  );
  const [sidebar, setSidebar] = useState(true);
  const [overlay, setOverlay] = useState(false);
  return {
    compact,
    visible: compact ? overlay : sidebar,
    setVisible: compact ? setOverlay : setSidebar,
  };
}
