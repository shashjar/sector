import type { LessonSetup } from "@/lib/practice/lesson";

export const sheetPath = "/practice/ksql/kneeboard";
export const setupLimits = { airplane: 40, callsign: 24, ramp: 65, goals: 260 } satisfies Record<keyof LessonSetup, number>;
const request = "sector.ksql.kneeboard.ready";
const reply = "sector.ksql.kneeboard.setup";

function readSetup(value: unknown): LessonSetup | null {
  if (!value || typeof value !== "object") return null;
  const fields = value as Record<string, unknown>;
  const setup = {} as LessonSetup;
  for (const key of Object.keys(setupLimits) as (keyof LessonSetup)[]) {
    const field = fields[key];
    if (typeof field !== "string" || field.length > setupLimits[key]) return null;
    setup[key] = field;
  }
  return setup;
}

/** The original lesson stays open. Never put notes in a URL or browser storage. */
export function openWithSetup(setup: LessonSetup) {
  const sheet = window.open(sheetPath, "_blank");
  if (!sheet) return false;
  const origin = window.location.origin;
  const send = (event: MessageEvent) => {
    if (event.origin !== origin || event.source !== sheet || event.data !== request) return;
    window.removeEventListener("message", send);
    sheet.postMessage({ type: reply, setup: readSetup(setup) }, origin);
  };
  window.addEventListener("message", send, { signal: AbortSignal.timeout(30_000) });
  return true;
}

export function receiveSetup(apply: (value: LessonSetup) => void) {
  const opener: Window | null = window.opener;
  if (!opener) return;
  const origin = window.location.origin;
  try {
    if (opener.location.origin !== origin || opener.location.pathname !== "/practice/ksql") return;
  } catch {
    // A sheet opened from another site is always blank.
    return;
  }
  function accept(event: MessageEvent) {
    if (event.origin !== origin || event.source !== opener || event.data?.type !== reply) return;
    const setup = readSetup(event.data.setup);
    if (!setup) return;
    window.removeEventListener("message", accept);
    window.opener = null;
    apply(setup);
  }
  window.addEventListener("message", accept, { signal: AbortSignal.timeout(30_000) });
  opener.postMessage(request, origin);
  return () => window.removeEventListener("message", accept);
}
