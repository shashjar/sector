import { encodeWav } from "@/lib/wav";

export const RECORD_SECONDS = 20;
export type VoiceState =
  | { status: "idle" | "asking" | "recording" | "finishing" }
  | { status: "error"; message: string }
  | { status: "ready"; url: string };

/** Own one permission request and one temporary WAV. The independent context
 * has no connection to the radio segmenter or the transcription queue. */
export function recordReply(update: (state: VoiceState) => void) {
  let disposed = false;
  let context: AudioContext | undefined;
  let node: AudioWorkletNode | undefined;
  let stream: MediaStream | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let url: string | undefined;

  function release() {
    clearTimeout(timer);
    stream?.getTracks().forEach(track => track.stop());
    stream = undefined;
    node?.port.close();
    node?.disconnect();
    node = undefined;
    void context?.close().catch(() => {});
    context = undefined;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    release();
    if (url) URL.revokeObjectURL(url);
  }

  function fail(message: string) {
    if (disposed) return;
    dispose();
    update({ status: "error", message });
  }

  function stop() {
    if (!node || !stream) return;
    clearTimeout(timer);
    update({ status: "finishing" });
    node.port.postMessage("stop");
    stream.getTracks().forEach(track => track.stop());
    stream = undefined;
    timer = setTimeout(() => fail("Recording interrupted. Try again."), 1500);
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === "undefined") {
      fail("This browser cannot record here. You can still say the reply aloud.");
      return;
    }
    update({ status: "asking" });
    try {
      context = new AudioContext();
      timer = setTimeout(() => fail("Couldn’t start audio. Try recording again."), 10000);
      await Promise.all([context.resume(), context.audioWorklet.addModule("/worklets/readback.js")]);
      if (disposed) return;
      clearTimeout(timer);
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      // A permission prompt can outlive the dialog, clip, tab or request.
      if (disposed) {
        mic.getTracks().forEach(track => track.stop());
        return;
      }
      stream = mic;
      node = new AudioWorkletNode(context, "readback", { processorOptions: { seconds: RECORD_SECONDS } });
      const rate = context.sampleRate;
      node.port.onmessage = (event: MessageEvent<Float32Array>) => {
        if (disposed || !node) return;
        release();
        if (!event.data.length) {
          fail("No recording received. Try again.");
          return;
        }
        url = URL.createObjectURL(encodeWav(event.data, rate, rate));
        update({ status: "ready", url });
      };
      node.onprocessorerror = () => fail("Recording interrupted. Try again.");
      mic.getAudioTracks()[0]?.addEventListener("ended", stop, { once: true });
      context.createMediaStreamSource(mic).connect(node);
      node.connect(context.destination);
      timer = setTimeout(stop, RECORD_SECONDS * 1000);
      update({ status: "recording" });
    } catch {
      fail("Microphone unavailable. Check site permissions or practice aloud.");
    }
  }

  void start();
  return { stop, dispose };
}
