import Link from "next/link";
import { useRef, useState, type MouseEvent } from "react";

import type { useTranscriptionMode } from "@/components/scope/useTranscriptionMode";
import type { TunerState } from "@/components/scope/useTuner";
import type { useDisplaySettings } from "./preferences";
import { SHORTCUTS } from "./useListeningShortcuts";

type SettingsProps = {
  display: ReturnType<typeof useDisplaySettings>;
  transcription: ReturnType<typeof useTranscriptionMode>;
  tuner: Pick<TunerState, "volume" | "setVolume">;
};

const row = "flex min-h-10 cursor-pointer items-center justify-between gap-2";
const checkbox = "size-4 shrink-0 cursor-pointer accent-accent";
const select = "rounded border border-border-strong bg-surface-2 px-2 py-1.5";

function Preferences({ display: { value, update }, transcription, tuner }: SettingsProps) {
  const { muted, percent } = tuner.volume;
  return (
    <>
      <fieldset>
        <legend className="label">Display</legend>
        <label className={row}>
          Larger transcript text
          <input type="checkbox" className={checkbox} checked={value.largeText} onChange={e => update({ largeText: e.target.checked })} />
        </label>
        <label className={row}>
          Temperature &amp; dew point
          <select className={select} value={value.fahrenheit ? "F" : "C"} onChange={e => update({ fahrenheit: e.target.value === "F" })}>
            <option value="C">°C</option><option value="F">°F</option>
          </select>
        </label>
        <label className={row}>
          Altimeter
          <select className={select} value={value.hpa ? "hPa" : "inHg"} onChange={e => update({ hpa: e.target.value === "hPa" })}>
            <option>inHg</option><option>hPa</option>
          </select>
        </label>
      </fieldset>
      <fieldset className="mt-4">
        <legend className="label">Listening</legend>
        <label className={row}>
          Student pilot mode
          <input type="checkbox" className={checkbox} checked={value.student} onChange={e => update({ student: e.target.checked })} />
        </label>
        <p className="text-xs text-text-dim">Show study notes for ATC terms and callsigns in the transcript.</p>
        <label className={row}>
          Live radio
          <input type="range" aria-label="Live radio volume" min={1} max={100} value={percent}
            onChange={e => tuner.setVolume({ percent: e.target.valueAsNumber, muted: false })}
            className="h-9 w-24 flex-1 cursor-pointer accent-accent" />
          <span className="tnum w-11 text-right">{percent}%</span>
        </label>
        <label className={row}>
          Mute live radio
          <input type="checkbox" className={checkbox} checked={muted} onChange={e => tuner.setVolume({ percent, muted: e.target.checked })} />
        </label>
        <p className="text-xs text-text-dim">Mute leaves capture and replay running.</p>
        <label className={row}>
          Transcribe new clips
          <input type="checkbox" className={checkbox} checked={transcription.mode === "enabled"}
            disabled={transcription.mode === "checking"} onChange={e => transcription.onChange(e.target.checked)} />
        </label>
        <p role="status" className="text-xs leading-relaxed text-accent-bright">{{
          checking: "Checking availability…", enabled: "", off: "Replay only",
          unconfigured: "Replay only · AI Gateway is not configured.",
          access_denied: "Replay only · AI Gateway denied access.",
          unavailable: "Replay only · Service unavailable. Check the box to retry.",
          rate_limited: "Replay only · Rate limited. Try again later.",
        }[transcription.mode]}</p>
        <p className="mt-1 text-xs leading-relaxed text-text-dim">
          When on, Sector sends clips to AI Gateway for transcription and uses nearby traffic and airport data to match calls. Turn it off to cancel pending requests and keep new clips on this device.
        </p>
      </fieldset>
    </>
  );
}

function Guide() {
  return (
    <div className="space-y-4 leading-relaxed text-text-dim [&_strong]:font-medium [&_strong]:text-text">
      <p><strong>Find a field.</strong> Search by name or code. Choose an airport for runways and frequencies, or select a receiver to listen directly. Listening connects your browser to LiveATC.net.</p>
      <p><strong>Read the map.</strong> Open the map key for symbols and chart coverage. Select an aircraft to see its data and matched radio calls. Its position may be estimated.</p>
      <p><strong>Check conditions.</strong> Open the weather bar for a decoded report and runway winds. Pin it to the tuned airport to keep that report while exploring the map.</p>
      <p><strong>Listen again.</strong> Open Transcript to replay a clip, slow it down or search the text. You can keep the last 60 clips until you switch receivers or leave the page.</p>
      <p><strong>Listen first.</strong> The headphones button hides answers until you reveal each clip. Write what you heard, then compare words with the original AI transcript. Your draft stays with the clip and clears when you exit practice. Transcription settings stay the same.</p>
      <div>
        <strong>Keyboard shortcuts</strong>
        <p className="text-xs">Use Option on a Mac. Move focus outside text fields first.</p>
        <dl className="mt-2 space-y-2 text-[0.82rem]">
          {Object.entries(SHORTCUTS).map(([code, label]) => (
            <div key={code} className="flex items-center gap-3">
              <dt><kbd className="rounded border border-border-strong bg-bg px-2 py-0.5 whitespace-nowrap text-text">Alt + {code.slice(3)}</kbd></dt>
              <dd>{label}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="border-t border-border pt-3 text-xs">Traffic from adsb.lol · METARs, forecasts and radar from NOAA · Airports and charts from OurAirports, FAA and Esri</p>
    </div>
  );
}

// Native dialogs receive backdrop events as if they targeted the dialog itself.
function onBackdrop(event: MouseEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return false;
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
  return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
}

export function Settings({ listening, startGuide, ...props }: SettingsProps & { listening: boolean; startGuide: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  const [page, setPage] = useState<"Settings" | "Guide" | null>(null);
  return (
    <>
      <button type="button" aria-label="Settings and guide" title="Settings and guide" aria-haspopup="dialog"
        onClick={() => { setPage("Settings"); dialog.current?.showModal(); }}
        className="flex h-9 shrink-0 items-center gap-2 rounded px-1 hover:bg-surface-2 hover:text-accent-bright">
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M2 4h14M2 9h14M2 14h14" />
        </svg>
        <span className="hidden font-mono text-[0.78rem] font-medium tracking-[0.22em] min-[400px]:inline">SECTOR</span>
      </button>
      <dialog ref={dialog} aria-label="Settings and guide" onClose={() => setPage(null)}
        onPointerDown={event => { pressedBackdrop.current = onBackdrop(event); }}
        onClick={event => {
          if (pressedBackdrop.current && onBackdrop(event)) event.currentTarget.close();
        }}
        className="m-auto w-[27rem] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-border-strong bg-surface text-sm text-text shadow-2xl backdrop:bg-black/60">
        <div className="flex max-h-[min(88dvh,42rem)] flex-col">
          <div className="flex shrink-0 items-center gap-1 border-b border-border p-2">
            {(["Settings", "Guide"] as const).map(name => (
              <button type="button" key={name} aria-pressed={page === name} onClick={() => setPage(name)}
                className="h-9 rounded px-3 hover:bg-surface-2 aria-pressed:bg-accent-wash aria-pressed:text-accent-bright">{name}</button>
            ))}
            <button type="button" aria-label="Close settings" className="ml-auto size-9 rounded hover:bg-surface-2" onClick={() => dialog.current?.close()}>✕</button>
          </div>
          <div key={page} className="overflow-y-auto overscroll-contain p-4">
            <Link href="/practice" prefetch={false} className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-border-strong px-3 py-2 hover:border-accent">
              <span>
                <span className="block text-accent-bright">Flight practice</span>
                <span className="mt-0.5 block text-xs text-text-dim">{listening
                  ? "Leaving stops audio and clears clips and bookmarks."
                  : "Lesson planner, cockpit recall and more"}</span>
              </span>
              <span className="text-accent-bright" aria-hidden="true">→</span>
            </Link>
            {page === "Guide" && <button type="button"
              className="mb-4 min-h-10 w-full rounded-md bg-accent px-3 text-sm font-medium text-bg hover:bg-accent-bright"
              onClick={() => { dialog.current?.close(); startGuide(); }}>Guide my first listen</button>}
            {page === "Settings" ? <Preferences {...props} /> : page === "Guide" && <Guide />}
            <p className="mt-4 rounded border border-accent/30 bg-accent-wash p-3 text-xs leading-relaxed">
              <strong className="font-medium text-accent-bright">For study only.</strong> Traffic and weather can be delayed or incomplete. AI transcripts and wind-favored runways can be wrong. Use official sources for flight decisions and navigation.
            </p>
          </div>
        </div>
      </dialog>
    </>
  );
}
