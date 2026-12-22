import type { Transmission } from "@/components/scope/useSegmenter";
import type { TranscriptEntry } from "@/components/scope/useTranscripts";

// Do not keep an audio URL, traffic snapshot or model job alive. Once a clip
// leaves the live buffer its bookmark contains metadata, original text and notes.
export type Bookmark = Pick<Transmission, "id" | "mount" | "receivedAt" | "durationSec"> & {
  raw: string;
  flag?: TranscriptEntry["flag"];
  note: string;
};

export const MAX_BOOKMARKS = 60;

export function bookmark(clip: Transmission, entry?: TranscriptEntry): Bookmark {
  const { id, mount, receivedAt, durationSec } = clip;
  return { id, mount, receivedAt, durationSec, raw: entry?.raw ?? "", flag: entry?.flag, note: "" };
}

/** A clip can be bookmarked while the speech request is still in flight. */
export function withTranscripts(items: Bookmark[], transcripts: Map<string, TranscriptEntry>) {
  let next = items;
  for (const [index, item] of items.entries()) {
    const entry = transcripts.get(item.id);
    if (!entry?.raw || (entry.raw === item.raw && entry.flag === item.flag)) continue;
    if (next === items) next = items.slice();
    next[index] = { ...item, raw: entry.raw, flag: entry.flag };
  }
  return next;
}
