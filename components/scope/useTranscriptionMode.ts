"use client";

import { useEffect, useState } from "react";

export type TranscriptionPause = "unconfigured" | "unavailable" | "rate_limited";
export type TranscriptionMode = "checking" | "enabled" | "off" | TranscriptionPause;

/** Check availability before allowing any audio off the device. A failed check
 * or service outage stays in replay mode until the listener opts back in. */
export function useTranscriptionMode() {
  const [mode, setMode] = useState<TranscriptionMode>("checking");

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
    mode,
    onPause: setMode,
    onChange: (enabled: boolean) => setMode(enabled ? "checking" : "off"),
  };
}
