"use client";

import { useId, useState } from "react";
import { comIds, mhz, parseChannel, type Com as RadioId } from "@/lib/practice/avionics";
import { routeCom, type ComControl, type ComState } from "@/lib/practice/flight/com";
import { services } from "@/lib/practice/flight/fixtures/localLesson";
import { key, label } from "../avionics/styles";

type Props = {
  state: ComState;
  dispatch: (action: ComControl) => void;
  // A running rehearsal owns its editor so typing can freeze both receivers.
  editStandby?: (com: RadioId) => void;
};
const control = key + " min-w-[44px] px-1! shadow-sm active:translate-y-px";
const selector = key + " gap-[2px]! whitespace-nowrap px-[1px]! font-mono has-checked:border-[#76cfd8] has-checked:bg-[#103339] has-checked:text-[#a8f4fb]";
const digits = "tnum flex min-h-[44px] items-center justify-center font-mono text-xl font-medium";

// A draft never changes a radio. An exact entry commits to standby only,
// on Enter or blur. Removing power unmounts the editor and drops the draft.
function Unit({ state, dispatch, id, editStandby }: Props & { id: RadioId }) {
  const [draft, setDraft] = useState<string | null>(null);
  const error = useId();
  const name = "COM " + id;
  const { active, standby } = state.radio[id];
  const invalid = draft !== null && parseChannel(draft) === null;
  const service = Object.values(services).find(s => s.channelKHz === active)?.station;
  const { transmit, receive } = routeCom(state);
  const rx = receive.some(path => path.com === id) ? "RX"
    : !state.audio.monitor[id] && state.audio.mic !== id ? "RX off"
    : !state.audio.volume ? "Muted" : "RX unavailable";

  function commit() {
    if (draft !== null && !invalid) {
      dispatch({ kind: "standby", com: id, value: draft });
      setDraft(null);
    }
  }
  return (
    <section aria-label={name} className="grid min-w-0 gap-[6px] border-t border-border-strong py-[10px]">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h3 className="font-medium text-[#edf3f8]">{name}</h3>
        <span className="text-sm text-text-dim">{service ?? (active === 122450 ? "Working" : "Unassigned")}</span>
        <output aria-label={name + " routing"} className="ml-auto font-mono text-xs text-[#92e6eb]">
          {transmit?.com === id && <span className="font-semibold text-accent-bright">TX · </span>}{rx}
        </output>
      </div>
      <div className="grid items-center gap-[8px] @min-[36rem]:grid-cols-[1.05fr_1fr]">
        <div className="grid items-end gap-1 rounded-lg border border-[#2d3c47] bg-[#060b10] p-[6px] text-center shadow-inner @min-[16rem]:grid-cols-[1fr_44px_1fr]">
          <div>
            <p className={label}>Active</p>
            <output aria-label={name + " active MHz"} className={digits + " text-[#92e6eb]"}>{mhz(active)}</output>
          </div>
          <button type="button" aria-label={"Transfer " + name} title="Swap active and standby"
            className={control + " text-[#92e6eb]"} disabled={invalid}
            onKeyDown={event => { if (event.repeat && event.key === "Enter") event.preventDefault(); }}
            onClick={() => dispatch({ kind: "transfer", com: id })}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="size-6">
              <path d="m15 3 5 5-5 5M4 8h16M9 11l-5 5 5 5M4 16h16" />
            </svg>
          </button>
          {editStandby ? (
            <div className="grid min-w-0">
              <span className={label}>Standby</span>
              <button type="button" aria-label={"Edit " + name + " standby MHz"}
                className={digits + " min-w-0 cursor-pointer rounded-md border border-accent/35 bg-accent-wash text-accent-bright"}
                onClick={() => editStandby(id)}>{standby}</button>
            </div>
          ) : <label className="grid min-w-0">
            <span className={label}>Standby</span>
            <input aria-label={name + " standby MHz"} value={draft ?? standby} inputMode="decimal" autoComplete="off"
              spellCheck={false} aria-invalid={invalid} aria-describedby={invalid ? error : undefined}
              className={digits + " w-full min-w-0 rounded-md border border-accent/35 bg-accent-wash text-center text-accent-bright"}
              onFocus={event => event.currentTarget.select()} onChange={event => setDraft(event.target.value)}
              onBlur={commit} onKeyDown={event => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === "Enter" || event.key === "Escape") {
                  event.preventDefault();
                  if (event.key === "Enter") commit();
                  else setDraft(null);
                }
              }} />
          </label>}
        </div>
        <div className="grid gap-[8px] @min-[16rem]:grid-cols-2">
          {(["MHz", "kHz"] as const).map(dial =>
            <div key={dial} className="flex items-center justify-between rounded-lg bg-bg/60">
              <button type="button" className={control} disabled={invalid} aria-label={"Decrease " + name + " " + dial}
                onClick={() => dispatch({ kind: "tune", com: id, dial, direction: -1 })}>−</button>
              <span className="text-xs text-text-dim">{dial}</span>
              <button type="button" className={control} disabled={invalid} aria-label={"Increase " + name + " " + dial}
                onClick={() => dispatch({ kind: "tune", com: id, dial, direction: 1 })}>+</button>
            </div>)}
        </div>
      </div>
      {invalid && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-[10rem] flex-1 text-xs text-accent-bright" id={error}>Use 118.000–136.975 MHz in 25 kHz steps.</p>
          <button type="button" className={control} onClick={() => setDraft(null)}>Revert</button>
        </div>
      )}
    </section>
  );
}

/** Controlled text alternative for the Trainer A audio and COM stack. */
export function Com({ state, dispatch, editStandby }: Props) {
  const { powered, audio } = state;
  const group = useId();
  return (
    <section aria-label="Simulated COM radios" className="@container min-w-0 rounded-xl border border-border-strong bg-linear-to-b from-[#17202a] to-surface px-[10px] pt-[10px] shadow-md">
      {!editStandby && <div className="flex flex-wrap items-baseline justify-between gap-x-2 pb-[10px]">
        <span className="text-xs text-accent-bright">Simulation · Fictional field</span>
        <h2 className={label}>COM · MHz</h2>
      </div>}
      <div className="grid items-center gap-[4px] @min-[36rem]:grid-cols-[1.05fr_1fr] @min-[36rem]:gap-[12px] @min-[36rem]:pb-[10px]">
        <div className="grid grid-cols-2 gap-[4px] @min-[16rem]:grid-cols-4">
          {comIds.map(id =>
            <label key={id} className={selector}>
              <input type="radio" className="accent-[#92e6eb]" name={group} checked={audio.mic === id}
                onChange={() => dispatch({ kind: "mic", com: id })} /> MIC {id}
            </label>)}
          {comIds.map(id =>
            <label key={id} className={selector + " has-disabled:opacity-60"}>
              <input type="checkbox" className="accent-[#92e6eb]" checked={audio.monitor[id]} disabled={!powered}
                onChange={event => dispatch({ kind: "monitor", com: id, on: event.target.checked })} /> MON {id}
            </label>)}
        </div>
        <label className="tnum flex flex-wrap items-center gap-x-[10px] text-sm">
          <span>Volume {audio.volume}%</span>
          <input type="range" aria-label="Headset volume" className="min-h-[44px] min-w-[96px] flex-1 accent-[#92e6eb]"
            min={0} max={100} value={audio.volume} onChange={event => dispatch({ kind: "volume", volume: Number(event.target.value) })} />
        </label>
      </div>
      {powered ? comIds.map(id => <Unit key={id} id={id} state={state} dispatch={dispatch} editStandby={editStandby} />) : (
        <p role="status" className="rounded-lg border border-border bg-bg py-8 text-center text-text-dim">
          <span className="block">COM 1 and 2 off</span> No transmit or receive
        </p>
      )}
      <details className="border-t border-border text-sm text-text-dim">
        <summary className="min-h-[44px] cursor-pointer py-3">How the radios work</summary>
        <div className="grid gap-2 pb-3">
          <p>MIC selects transmit (TX) and receive (RX). MON keeps a receiver selected when you switch microphones. Zero volume mutes reception only.</p>
          <p>Type standby in MHz or step the whole MHz and fine 25 kHz dials. {editStandby
            ? "Choose a standby frequency to pause and type." : "Press Enter or leave the field to set standby."} The arrows swap active and standby.</p>
          <p>Station labels show fictional assignments. Tuning alone gives no signal. Trainer A · Text simulation only.</p>
        </div>
      </details>
    </section>
  );
}
