export interface LiveVolume {
  /** The last nonzero setting, restored on unmute. */
  percent: number;
  muted: boolean;
}

const KEY = "sector.liveVolume";
const DEFAULT: LiveVolume = { percent: 100, muted: false };

export function liveLevel(volume: LiveVolume) {
  return volume.muted ? 0 : volume.percent / 100;
}

export function readVolume(): LiveVolume {
  if (typeof window === "undefined") return DEFAULT;
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
    if (Number.isInteger(value?.percent) && value.percent > 0 && value.percent <= 100
      && typeof value.muted === "boolean") {
      return { percent: value.percent, muted: value.muted };
    }
  } catch {
    // Storage can be disabled or contain a damaged preference.
  }
  return DEFAULT;
}

export function saveVolume(volume: LiveVolume) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(volume));
  } catch {
    // Listening still works for this session without device storage.
  }
}
