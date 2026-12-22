import type { MPEGDecodedAudio } from "mpg123-decoder";
import type { Feed } from "@/lib/feeds";

type TunerStatus = "idle" | "connecting" | "live" | "dropped" | "unavailable" | "blocked";

export interface Playback {
  worklet: AudioWorkletNode | null;
  duckGain: GainNode | null;
  error: string | null;
  status: TunerStatus;
}

export interface Receiver {
  stop: () => void;
  /** Linear gain from 0 to 1 for the live receiver only. */
  setVolume: (level: number) => void;
}

const RETRY_MS = [1000, 3000, 8000, 15000, 30000];
const STALL_MS = 15000;

/** One context per tune, one request and MP3 decoder per connection. */
export function playFeed(feed: Feed, update: (state: Playback) => void, level = 1): Receiver {
  const mount = encodeURIComponent(feed.mount);
  let context: AudioContext;
  let worklet: AudioWorkletNode | null = null;
  let duckGain: GainNode | null = null;
  let output: GainNode | null = null;
  let error: string | null = null;
  let stopped = false;
  let failures = 0;
  let nextTime = 0;
  let request: AbortController | undefined;
  let resumeTimer: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;

  function emit(status: TunerStatus) {
    if (!stopped) update({ worklet, duckGain, error, status });
  }

  // Decode the stream once for both listening and capture. WebKit can play
  // cross-origin media while feeding silence to createMediaElementSource.
  function schedule({ channelData, samplesDecoded, sampleRate }: MPEGDecodedAudio) {
    const now = context.currentTime;
    // Don't queue unlimited stale audio when the device suspends playback.
    if (nextTime - now > 10) return;
    const buffer = context.createBuffer(1, samplesDecoded, sampleRate);
    buffer.getChannelData(0).set(channelData[0]);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(worklet ?? duckGain!);
    if (nextTime <= now) nextTime = now + 0.75;
    source.start(nextTime);
    nextTime += buffer.duration;
  }

  async function connect() {
    // Keep the decoder and its Node worker shim out of the server bundle.
    if (typeof window === "undefined") return;
    const { MPEGDecoder } = await import("mpg123-decoder");
    if (stopped) return;
    const controller = new AbortController();
    request = controller;
    const decoder = new MPEGDecoder({ enableGapless: false });
    let played = false;
    let timedOut = false;
    let status: number | undefined;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    function watch() {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, STALL_MS);
    }

    await decoder.ready;
    try {
      if (stopped) return;
      watch();
      const response = await fetch(`https://d.liveatc.net/${mount}`, {
        signal: controller.signal,
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      status = response.status;
      if (response.ok && response.body && response.headers.get("content-type")?.startsWith("audio/")) {
        const reader = response.body.getReader();
        const started = context.currentTime;
        while (!stopped) {
          const { value, done } = await reader.read();
          if (done || controller.signal.aborted) break;
          const audio = decoder.decode(value);
          if (!audio.samplesDecoded) continue;
          // A quiet frequency still delivers valid MP3 frames.
          watch();
          schedule(audio);
          if (!played) emit("live");
          played = true;
          if (context.currentTime - started >= 10) failures = 0;
        }
      }
    } catch {
      // Fetch rejects on CORS failures, network loss, timeout and intentional stop.
    } finally {
      clearTimeout(watchdog);
      controller.abort();
      decoder.free();
    }
    if (stopped) return;

    // Do not hammer a receiver that's offline or rate limiting us.
    const offline = status === 404 || status === 410 || status === 429 || status === 503;
    if (!failures) {
      console.warn("[radio] stream interrupted", {
        mount, status, timedOut, stage: status === undefined ? "connect" : "read",
      });
    }
    const delay = RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)];
    emit(played ? "dropped" : "unavailable");
    retry = setTimeout(() => void connect().catch(failed), offline ? 30000 : delay);
  }

  async function start() {
    // Resume synchronously within the click handler to preserve user activation.
    context = new AudioContext();
    resumeTimer = setTimeout(() => emit("blocked"), 5000);
    try {
      await context.resume();
    } catch {
      emit("blocked");
      return;
    } finally {
      clearTimeout(resumeTimer);
    }
    if (stopped) return;
    // Keep the segmenter at full level. Replay ducking and user volume
    // multiply, so finishing a replay can never undo a mute.
    duckGain = context.createGain();
    output = context.createGain();
    output.gain.value = level;
    duckGain.connect(output);
    output.connect(context.destination);
    try {
      await context.audioWorklet.addModule("/worklets/segmenter.js");
      if (stopped) return;
      worklet = new AudioWorkletNode(context, "segmenter");
      worklet.connect(duckGain);
    } catch {
      error = "Transmission capture unavailable. Live audio is still enabled.";
      console.warn("[radio] segmenter unavailable");
    }
    if (stopped) return;
    emit("connecting");
    await connect();
  }

  function failed() {
    if (stopped) return;
    console.warn("[radio] audio setup failed");
    error = "Could not start the audio decoder.";
    emit("unavailable");
  }

  emit("connecting");
  void start().catch(failed);
  return {
    setVolume(next) {
      // Remember changes made while waiting for browser audio permission.
      level = next;
      if (!output || stopped) return;
      // Avoid clicks while dragging, and reach true silence when muted.
      const now = context.currentTime;
      const { gain } = output;
      const current = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(current, now);
      gain.linearRampToValueAtTime(level, now + 0.015);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      clearTimeout(resumeTimer);
      clearTimeout(retry);
      request?.abort();
      worklet?.port.close();
      worklet?.disconnect();
      duckGain?.disconnect();
      output?.disconnect();
      void context?.close();
    },
  };
}
