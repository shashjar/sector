/**
 * Look for a steady open receiver, without treating a busy frequency as noise.
 * Run once per completed clip on the main thread. The worklet still sends the
 * full signal to playback and capture.
 */
type Profile = "steady" | "varying" | "moderate" | "uncertain";

export function noiseProfile(samples: Float32Array, sampleRate: number): Profile {
  const size = Math.round(sampleRate * 0.02);
  if (!Number.isFinite(size) || size < 1) return "uncertain";
  const powers: number[] = [];
  for (let start = 0; start + size <= samples.length; start += size) {
    let sum = 0;
    for (let i = start; i < start + size; i++) sum += samples[i] ** 2;
    powers.push(sum / size);
  }

  // Trim quiet preroll and hang, allowing one partial frame on either side.
  // Keep internal pauses, which are useful evidence against steady noise.
  // Once a receiver opens, the worklet counts even quiet speech down to
  // its -62 dB closing threshold. The shortest real capture is 250 ms.
  const active = (power: number) => power >= 10 ** (-62 / 10);
  const first = powers.findIndex(active);
  const last = powers.findLastIndex(active);
  if (first < 0 || last - first < 9) return "uncertain";
  const levels = powers.slice(first + 1, last).sort((a, b) => a - b);
  const low = levels[Math.floor(levels.length * 0.1)];
  const median = levels[Math.floor(levels.length / 2)];
  const high = levels[Math.floor(levels.length * 0.9)];

  // The central 80% of frames fit within 3 dB, with no strong syllable peaks.
  if (high <= low * 2 && low > 0 && levels.at(-1)! <= median * 4) return "steady";
  // A short call over a 25s open carrier can fall entirely above p90.
  // Require at least 160 ms of strong peaks to discount isolated clicks.
  if (levels.at(-8)! > median * 6.3) return "varying";
  // Demand variation above the median, so a carrier dropout alone won't
  // trigger recovery. Weaker modulation needs confirmation on the next clip.
  if (high > median * 1.5) {
    if (high > low * 6.3) return "varying";
    if (high > low * 2) return "moderate";
  }
  return "uncertain";
}

export function createNoiseGuard() {
  let paused = false;
  let consecutive = 0;
  let lastEnded = -Infinity;
  let lastAtLimit = false;
  let previousModerate = false;

  // One guard belongs to a single audio graph. Observe replay-only clips too,
  // so switching transcription on cannot override a still-noisy receiver.
  return (samples: Float32Array, sampleRate: number, receivedAt: number, reason: "silence" | "max-length") => {
    const profile = noiseProfile(samples, sampleRate);
    const gap = receivedAt - lastEnded - 1000 * samples.length / sampleRate;
    if (profile !== "steady" || gap > 5_000 || receivedAt < lastEnded) consecutive = 0;
    if (profile === "steady") {
      consecutive++;
      // Two back-to-back 25s cuts, or four closely spaced bursts.
      if (consecutive >= 4 || (consecutive >= 2 && lastAtLimit && reason === "max-length")) paused = true;
    } else if (profile === "varying" || (profile === "moderate" && previousModerate)) {
      paused = false;
    }
    previousModerate = profile === "moderate";
    lastEnded = receivedAt;
    lastAtLimit = reason === "max-length";
    return paused;
  };
}
