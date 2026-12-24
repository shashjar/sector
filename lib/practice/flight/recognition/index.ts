import { mhz, parseChannel } from "../../avionics";
import { routeCom, type ComState } from "../com";
import { limitSeconds } from "../ptt";
import { approvalExpiry, tentative, usable, type DraftStub } from "./checks";

export { fixtureProfile, usable, type DraftStub } from "./checks";
export const draftDeadlineMs = 2000;

export type Turn = Readonly<{
  run: string; branch: number; aircraft: string; station: string; channelKHz: number; radio: ComState;
  revision: string; receipt: object; turn: object; take: object;
}>;

// Host owns the completed private take. Abort its lifetime synchronously
// before any retune, supersession, interruption, new take or host unmount.
export type PrivateTake = Readonly<{
  at: Turn; current(): Turn | null; signal: AbortSignal;
  durationMs: number; source: "pilot" | "overlap" | "unknown";
  replay(signal: AbortSignal, done: (failed?: boolean) => void): void;
  discard(): void;
}>;

type Proposal = NonNullable<ReturnType<typeof tentative>> & { edited: string };
type Display = Readonly<{
  phase: "ready" | "waiting" | "fallback" | "closed";
  proposal?: Proposal;
  playing: boolean;
  note: string;
}>;
export type DraftReview = ReturnType<typeof reviewTake>;

function binding(turn: Turn | null) {
  if (!turn || !turn.radio) return null;
  const { radio, channelKHz, aircraft, station, revision, run, branch, take, receipt } = turn;
  const tx = routeCom(radio).transmit;
  if (!tx || tx.channelKHz !== channelKHz || parseChannel(mhz(channelKHz)) !== channelKHz) return null;
  const generation = radio.generation[tx.com];
  if (!Number.isSafeInteger(generation) || generation < 0 || !Number.isSafeInteger(branch) || branch < 0
      || ![run, aircraft, station, revision].every(s => typeof s === "string" && s.trim())
      || ![take, receipt, turn.turn].every(token => token && typeof token === "object")) return null;
  return { run, branch, aircraft, station, channelKHz, transmitter: tx.com, generation, revision, receipt, turn: turn.turn, take };
}

const fallback = "Draft unavailable. Replay this take or type your call.";
const cleared = "Private take cleared. Type your call or try a new take.";

// The production path has no stub and cannot request recognition. The test
// can supply *only* an isolated callback. This owner has no command channel.
export function reviewTake(take: PrivateTake, stub?: DraftStub) {
  const at = binding(take.at);
  const expires = approvalExpiry(stub);
  const listeners = new Set<() => void>();
  let state: Display = { phase: "ready", playing: false, note: "" };
  let busy = false;
  let job: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function publish(next: Display) {
    state = next;
    for (const listener of listeners) listener();
  }

  function release() {
    const pending = job;
    job = null;
    clearTimeout(timer);
    pending?.abort();
  }

  function close(note = cleared) {
    if (state.phase === "closed") return;
    take.signal.removeEventListener("abort", discard);
    publish({ phase: "closed", playing: false, note });
    release();
    take.discard();
  }
  function discard() { close(); }

  function current() {
    if (state.phase === "closed") return false;
    try {
      const now = binding(take.current());
      if (at && now && !take.signal.aborted &&
          (Object.keys(at) as (keyof typeof at)[]).every(key => now[key] === at[key])) return true;
    } catch { /* A lost radio path invalidates private work. */ }
    discard();
    return false;
  }

  function withhold(note = fallback) {
    release();
    if (state.phase !== "closed") publish({ phase: "fallback", playing: false, note });
  }

  function check() {
    if (state.phase === "closed") return false;
    if (state.phase === "fallback") {
      current();
      return false;
    }
    const enabled = take.source === "pilot" && expires !== null && approvalExpiry(stub) === expires;
    // An inspection may itself invalidate the take. Check the live path last.
    if (!current()) return false;
    if (!enabled) {
      withhold();
      return false;
    }
    return true;
  }

  // The only consent action. One attempt per take, including an abstention.
  function request() {
    if (busy || job || state.phase !== "ready" || state.proposal || !check() || !stub) return;
    const id = Symbol();
    const token = job = new AbortController();
    const start = performance.now();
    const wall = Date.now();
    const expired = () => {
      if (token === job) withhold("Draft timed out. Replay this take or type your call.");
    };
    timer = setTimeout(expired, draftDeadlineMs);
    publish({ phase: "waiting", playing: false, note: "Preparing a draft…" });
    if (token.signal.aborted) return;
    try {
      stub.request(id, token.signal, (ticket, value) => {
        if (ticket !== id || token !== job || !check()) return;
        const elapsed = performance.now() - start;
        const since = Date.now() - wall;
        if (!(elapsed >= 0 && elapsed < draftDeadlineMs && since >= 0 && since < draftDeadlineMs)) return expired();
        const result = tentative(value);
        if (!result) return withhold("No usable words. Replay this take or type your call.");
        release();
        if (state.phase === "waiting") {
          publish({ phase: "ready", playing: false, proposal: { ...result, edited: result.text }, note: "" });
        }
      });
    } catch {
      if (job === token) withhold();
    }
  }

  function replay() {
    if (busy || state.phase === "closed" || state.phase === "waiting" || !current()) return;
    if (state.playing) {
      release();
      if (state.playing) publish({ ...state, playing: false });
      return;
    }
    const token = job = new AbortController();
    function done(failed = false) {
      if (job !== token || !current()) return;
      release();
      if (state.playing) publish({ ...state, playing: false, note: failed ? "Playback unavailable." : state.note });
    }
    timer = setTimeout(done, limitSeconds * 1000);
    publish({ ...state, playing: true });
    if (!token.signal.aborted) {
      try { take.replay(token.signal, done); } catch { done(true); }
    }
  }

  function edit(text: string) {
    if (!state.proposal || busy || typeof text !== "string" || !check()) return;
    publish({ ...state, proposal: { ...state.proposal, edited: text } });
  }

  // The host must decline if the typed editor is occupied. Check both the
  // last visible words and the live radio again. Never submit on confirmation.
  function confirm(visible: string, stage: (text: string) => boolean) {
    if (busy || !check() || state.playing || !state.proposal || visible !== state.proposal.edited || !usable(visible)) return false;
    busy = true;
    try {
      if (!stage(visible)) return false;
      close("Draft confirmed. Check your call before sending.");
      return true;
    } finally { busy = false; }
  }

  if (!(Number.isFinite(take.durationMs) && take.durationMs > 0 && take.durationMs <= limitSeconds * 1000)) discard();
  else {
    take.signal.addEventListener("abort", discard, { once: true });
    check();
  }

  return {
    request, replay, edit, confirm, discard, check,
    read: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
