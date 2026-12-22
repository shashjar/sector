"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

export type TranscriptionPause = "unconfigured" | "unavailable" | "rate_limited";
export type TranscriptionMode = "checking" | "enabled" | "off" | TranscriptionPause;

const key = "sector.replayOnly";
const subscribe = () => () => {};

function initialMode(): TranscriptionMode {
  try {
    if (localStorage.getItem(key) === "true") return "off";
  } catch {
    // Preferences can be unavailable in private browsing.
  }
  return "checking";
}

/** Check availability before allowing any audio off the device. A failed check
 * or service outage stays in replay mode until the listener opts back in. */
export function useTranscriptionMode() {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const [mode, setMode] = useState<TranscriptionMode>(initialMode);

  useEffect(() => {
    // An opt-out applies to other open tabs too. Never resume uploads remotely.
    function sync(event: StorageEvent) {
      if (event.key === key && event.newValue === "true") setMode("off");
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  useEffect(() => {
    if (mode !== "checking") return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let current = true;

    async function check() {
      try {
        const response = await fetch("/api/transcribe", { cache: "no-store", signal: controller.signal });
        const result = response.ok ? await response.json() : null;
        if (!current) return;
        if (result?.configured === true) setMode("enabled");
        else setMode(result?.configured === false ? "unconfigured" : "unavailable");
      } catch {
        if (current) setMode("unavailable");
      } finally {
        clearTimeout(timer);
      }
    }

    void check();
    return () => {
      current = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [mode]);

  return {
    mode: hydrated ? mode : "checking" as const,
    onPause: setMode,
    onChange(enabled: boolean) {
      setMode(enabled ? "checking" : "off");
      try {
        localStorage.setItem(key, String(!enabled));
      } catch {
        // Always honor the switch even when the browser cannot persist it.
      }
    },
  };
}
