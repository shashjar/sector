import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import type { Guidance } from "@/lib/practice/flight/learning";
import { Instructor } from "../coach/Instructor";
import { stepMs } from "@/lib/practice/flight/session";
import type { Mode } from "@/lib/practice/flight/coach";
import { key, primary } from "../../avionics/styles";
import type { Pace, Settings } from "./pace";
import type { TimeControls } from "./types";
import styles from "./clock.module.css";

const field = "min-h-11 min-w-0 cursor-pointer rounded-md border border-border-strong bg-surface px-2 text-sm text-text";
const labels = { live: "Seated · 1×", half: "Seated · ½×", steps: "Text steps" } as const;
const short = { live: "1×", half: "½×", steps: "Steps" } as const;
const paces: Pace[] = ["live", "half", "steps"];

export function Speed({ value, onChange }: { value: Pace; onChange: (pace: Pace) => void }) {
  return <label className="grid min-w-0 gap-1">Pace
    <select className={field} value={value} onChange={e => onChange(e.currentTarget.value as Pace)}>
      {paces.map(p => <option value={p} key={p}>{labels[p]}</option>)}
    </select>
  </label>;
}

export function Instructions({ pace }: { pace: Pace }) {
  return pace === "steps"
    ? <p>Resume to enable the controls. Each action advances 0.05 s. When the guide says hold, set Hold and press once. Release adds 0.05 s. Advance to listen or let the airplane move. No visual credit.</p>
    : pace === "half" ? <p>The aircraft, radio and traffic all run at half speed.</p> : null;
}

export function Setup({ pace, onPace, mode, onMode }: {
  pace: Pace; onPace: (pace: Pace) => void; mode: Mode; onMode: (mode: Mode) => void;
}) {
  return <div className="mt-3 space-y-2 text-sm leading-5 text-text-dim">
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2">
      <label className="grid min-w-0 gap-1">Coaching
        <select value={mode} onChange={e => onMode(e.currentTarget.value as Mode)} className={field}>
          <option value="independent">Independent</option>
          <option value="guided">Guided</option>
        </select>
      </label>
      <Speed value={pace} onChange={onPace} />
    </div>
    {mode === "guided" && <p>Open Guide at a quiet moment. Try your answer before asking for a hint.</p>}
    <Instructions pace={pace} />
  </div>;
}

function InstructorPause({ guide }: { guide: Guidance }) {
  const [draft, edit] = useState("");
  const { coach, orientation, request, answer, response } = guide;
  return <>
    <div className="space-y-1">
      <p>{orientation.phase}{orientation.aid && " · Assistance · " + orientation.aid}</p>
      <p className="font-mono text-xs text-[#acf2ff]">{orientation.panel}</p>
      <p className="font-mono text-xs">{orientation.routing}</p>
    </div>
    <Instructor coach={coach} request={request} />
    {coach.quiet && <p className="text-text-dim">Finish flying, listening or writing first. Ask at a quiet stop or in cruise.</p>}
    {coach.cue && coach.stage === "observe" && <>
      <label className="block">Your answer
        <textarea className="mt-1 block w-full rounded-md border border-border-strong bg-bg p-2 text-base"
          autoComplete="off" spellCheck={false} rows={2} maxLength={400}
          value={draft} onChange={e => edit(e.currentTarget.value)} />
      </label>
      <button className={key} disabled={!draft.trim()} onClick={() => {
        answer(coach.ticket, draft);
        edit("");
      }}>Answer without transmitting</button>
    </>}
    {coach.cue && response && <p className="whitespace-pre-wrap text-text-dim">Your answer · {response}</p>}
  </>;
}

export function PracticeSettings({ timing, pause, guide }: {
  timing: TimeControls; pause: () => void; guide?: Guidance;
}) {
  const guided = guide?.coach.mode === "guided";
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const { settings, configure } = timing;
  return <>
    <button className="min-h-[44px] min-w-[44px] cursor-pointer px-1 text-xs font-medium text-[#a8f4fb] hover:underline sm:text-sm"
      aria-label={"Pace and coaching · " + labels[settings.pace] + (guided ? " · Guided" : "")}
      aria-haspopup="dialog" onClick={() => {
        if (guide) guide.show(true);
        else pause();
        dialog.current?.showModal();
        close.current?.focus({ preventScroll: true });
      }}>{guided ? "Guide" : "Pace"}<span className="@max-[18rem]/toolbar:hidden"> · {short[settings.pace]}</span></button>
    <dialog ref={dialog} onCancel={() => guide?.show(false)} aria-labelledby="clock-heading"
      className="m-auto max-h-[90dvh] w-[min(94vw,28rem)] max-w-none space-y-3 overflow-y-auto overscroll-contain rounded-lg border border-border-strong bg-surface p-4 text-sm leading-5 text-text backdrop:bg-black/70">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h2 id="clock-heading" className="text-lg font-medium">Pace and coaching</h2>
        <button ref={close} className={key} onClick={() => { guide?.show(false); dialog.current?.close(); }}>Close</button>
      </div>
      <p className="text-text-dim">Paused · Held controls released. Check settings and motion before resuming.</p>
      <Speed value={settings.pace} onChange={pace => configure({ ...settings, pace })} />
      <Instructions pace={settings.pace} />
      {guide?.visible && <InstructorPause guide={guide} />}
    </dialog>
  </>;
}

// A held key can repeat after focus has moved to a replacement button.
// Enter clicks on keydown. Repeated Space can arm a click for keyup.
function preventHeldPress(e: KeyboardEvent<HTMLButtonElement>) {
  if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
}

// Key each action separately so Space cannot activate its replacement.
// A touch can still synthesize a click on the new button under the finger.
// Check the original pointer target and keep direct switch access intact.
export function useClockActivation(onClick: (event: MouseEvent<HTMLButtonElement>) => void) {
  const pressed = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (pressed.current && !pressed.current.isConnected) pressed.current = null;
  });
  return {
    onKeyDown: preventHeldPress,
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      pressed.current = e.isPrimary && e.button === 0 ? e.currentTarget : null;
    },
    onPointerCancel() { pressed.current = null; },
    onClick(e: MouseEvent<HTMLButtonElement>) {
      const sameButton = pressed.current === e.currentTarget;
      pressed.current = null;
      if (e.detail === 0 || sameButton) onClick(e);
    },
  };
}

// The clock can finish between press and release. Retain focus only
// if the pilot was still on this control when the action changed.
export function ClockButton({ className, children, onClick, disabled }: {
  className: string; children: string; onClick: () => void; disabled?: boolean;
}) {
  const activation = useClockActivation(onClick);
  const focused = useRef(false);
  const track = useCallback((node: HTMLButtonElement | null) => {
    if (!node) return;
    if (focused.current && document.activeElement === document.body) node.focus({ preventScroll: true });
    return () => { focused.current = document.activeElement === node; };
  }, []);
  return <button key={children} ref={track} type="button" disabled={disabled} className={className} {...activation}>{children}</button>;
}

const both = [0.05, 0.1, 0.25, 0.5, 1, 2, 2.5, 3, 5, 8, 10, 15];
const lengths = {
  advance: [...both, 20, 30, 45, 60],
  hold: [...both, 17, 20],
};
export function StepStrip({ timing }: { timing: TimeControls }) {
  const { settings, advance, remaining, stop, configure } = timing;
  function duration(name: keyof Omit<Settings, "pace">) {
    return <select value={settings[name]} aria-label={name === "hold" ? "Hold duration" : "Step length"}
      className="min-h-[44px] max-w-full min-w-0 cursor-pointer rounded-md border border-border-strong bg-surface px-1 font-mono text-xs text-text"
      onChange={event => configure({ ...settings, [name]: Number(event.currentTarget.value) })}>
      {lengths[name].map(seconds =>
        <option key={seconds} value={Math.round(seconds * 1000 / stepMs)}>{seconds}s</option>)}
    </select>;
  }
  return <div role="group" aria-label="Text steps"
    className={styles.steps + " flex shrink-0 flex-wrap items-center justify-center gap-x-2 bg-surface px-1 text-sm shadow-[inset_0_-1px_var(--border)]"}>
    <div className="flex min-w-0 flex-wrap items-center gap-1">
      <ClockButton className={primary + " px-2 text-sm"} onClick={() => remaining ? stop() : advance()}>
        {remaining ? "End step" : "Advance"}
      </ClockButton>
      {duration("advance")}
    </div>
    <label className="flex min-w-0 flex-wrap items-center gap-1 text-text-dim">Hold {duration("hold")}</label>
    <button className={key + " px-1.5 text-xs max-[23rem]:hidden"} disabled={!!remaining} onClick={() => advance(true)}
      onKeyDown={preventHeldPress} aria-label="Advance 0.05 seconds">+.05s</button>
  </div>;
}
