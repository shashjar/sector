import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { scheduleAirtime, startAirtime, stepAirtime } from "../airtime";
import { startCom } from "../com";
import { groundWords } from "../ground";
import { connectVoice, unavailable } from "./device";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function bench(hidden = () => false) {
  const local = { lang: "en-US", localService: true } as SpeechSynthesisVoice;
  const other = { ...local };
  const voices = [local, other];
  const synth = Object.assign(new EventTarget(), {
    pending: false, speaking: false,
    getVoices: () => voices,
    speak: vi.fn<(phrase: SpeechSynthesisUtterance) => void>(),
    cancel: vi.fn(),
  });
  const create = vi.fn((text: string) => ({ text } as SpeechSynthesisUtterance));
  const show = vi.fn();
  const fallback = vi.fn();
  const lifetime = new AbortController();
  const com = startCom();
  let air = startAirtime();
  const update = connectVoice(air, lifetime.signal, {
    synth: synth as unknown as SpeechSynthesis, create, hidden,
  }, show, fallback)!;
  function receive(revision: "G1" | "G2" = "G1") {
    const tick = air.tick + 1;
    const tx = { source: "ground", tick, id: tick, revision, text: groundWords[revision], channelKHz: 121700 } as const;
    const frame = stepAirtime(scheduleAirtime(air, tx, com, { duration: 1 }), tick, com);
    update(frame, com, revision);
    air = frame.air;
    return create.mock.results.at(-1)!.value as SpeechSynthesisUtterance;
  }
  return { synth, local, voices, other, receive, show, fallback, lifetime };
}

// Keep event copies to simulate a device that dispatched before cleanup.
function events(item: SpeechSynthesisUtterance) {
  const { onstart, onend, onerror } = item;
  return {
    start: (utterance = item) => onstart?.call(item, { utterance } as SpeechSynthesisEvent),
    end: () => onend?.call(item, { utterance: item } as SpeechSynthesisEvent),
    fail: () => onerror?.call(item, { utterance: item } as SpeechSynthesisErrorEvent),
  };
}

it("does not cancel after a rejected submission or terminal callback, even when another producer starts", () => {
  for (const outcome of ["throw", "synchronous error", "error", "end"]) {
    const { synth, receive, fallback, lifetime } = bench();
    synth.speak.mockImplementation(item => {
      synth.speaking = true; // An unrelated producer owns the queue now.
      if (outcome === "throw") throw new Error("Not submitted");
      if (outcome === "synchronous error") events(item).fail();
    });
    const late = events(receive());
    if (outcome === "error") late.fail();
    if (outcome === "end") late.end();
    late.start(); late.fail(); late.end();
    lifetime.abort();
    vi.runAllTimers();
    expect(synth.cancel).not.toHaveBeenCalled();
    expect(fallback).toHaveBeenCalledTimes(outcome === "end" ? 0 : 1);
  }
});

it.each(["pending", "speaking", "hidden", "aborted"] as const)(
  "does not take the queue when device selection becomes %s during verification", outcome => {
    let hidden = false;
    const { synth, receive, lifetime, voices } = bench(() => hidden);
    let reads = 0;
    synth.getVoices = () => {
      if (++reads === 2) {
        if (outcome === "hidden") hidden = true;
        else if (outcome === "aborted") lifetime.abort();
        else synth[outcome] = true;
      }
      return voices;
    };
    receive();
    expect(reads).toBe(2);
    expect(synth.speak).not.toHaveBeenCalled();
    lifetime.abort();
    vi.runAllTimers();
    expect(synth.cancel).not.toHaveBeenCalled();
  },
);

const damage = [
  "removed", "remote", "reassigned", "device language", "utterance language",
  "both languages", "cleared", "words",
] as const;

it("does not submit twice when discovery synchronously dispatches another list notification", () => {
  const { synth, receive, lifetime, voices } = bench();
  let nested = false;
  synth.getVoices = () => {
    if (!nested) {
      nested = true;
      synth.dispatchEvent(new Event("voiceschanged"));
    }
    return voices;
  };
  receive();
  expect(synth.speak).toHaveBeenCalledOnce();
  lifetime.abort();
  expect(synth.cancel).toHaveBeenCalledOnce();
});

it.each(damage)("withholds %s on delayed start and on a voice change, even after start", change => {
  for (const event of ["delayed start", "voice list", "after start"]) {
    const { synth, local, other, voices, receive, show, fallback, lifetime } = bench();
    const item = receive();
    const saved = events(item);
    if (event === "after start") {
      saved.start();
      expect(show).toHaveBeenCalledWith("Alder Bend Ground · Speaking");
      show.mockClear();
    }
    switch (change) {
      case "removed": voices.shift(); break;
      case "remote": Object.assign(local, { localService: false }); break;
      case "reassigned": item.voice = other; break;
      case "device language": Object.assign(local, { lang: "en-GB" }); break;
      case "utterance language": item.lang = "en-GB"; break;
      case "both languages": Object.assign(local, { lang: "en-GB" }); item.lang = "en-GB"; break;
      case "cleared": item.voice = null; break;
      case "words": item.text = "unrecognized"; break;
    }
    if (event === "delayed start") saved.start();
    else synth.dispatchEvent(new Event("voiceschanged"));
    saved.start(); saved.fail(); saved.end();
    lifetime.abort();
    vi.runAllTimers();
    expect(show).not.toHaveBeenCalledWith("Alder Bend Ground · Speaking");
    expect(fallback).toHaveBeenCalledExactlyOnceWith(unavailable);
    expect(synth.cancel).toHaveBeenCalledTimes(1);
  }
});

it("requires the exact submitted utterance and ignores reentrant cancellation events", () => {
  const { synth, receive, fallback, show } = bench();
  const item = receive();
  const saved = events(item);
  synth.cancel.mockImplementation(() => { saved.end(); saved.fail(); saved.start(); });
  saved.start({ ...item } as SpeechSynthesisUtterance);
  expect(fallback).toHaveBeenCalledExactlyOnceWith(unavailable);
  expect(synth.cancel).toHaveBeenCalledTimes(1);
  expect(show).not.toHaveBeenCalledWith("Alder Bend Ground · Speaking");
});

it("waits for synchronous submission to return before cancelling an invalidated selection", () => {
  for (const rejected of [true, false]) {
    const { synth, receive, fallback, show } = bench();
    let cancellationsDuringSubmit = -1;
    synth.speak.mockImplementation(item => {
      item.voice = null;
      events(item).start();
      cancellationsDuringSubmit = synth.cancel.mock.calls.length;
      if (rejected) throw new Error("Rejected");
    });
    receive();
    expect(cancellationsDuringSubmit).toBe(0);
    expect(fallback).toHaveBeenCalledExactlyOnceWith(unavailable);
    expect(synth.cancel).toHaveBeenCalledTimes(rejected ? 0 : 1);
    expect(show).not.toHaveBeenCalledWith("Alder Bend Ground · Speaking");
  }
});
