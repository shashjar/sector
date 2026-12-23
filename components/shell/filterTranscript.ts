import type { Transmission } from "@/components/scope/useSegmenter";
import type { TranscriptEntry, TranscriptTurn } from "@/components/scope/useTranscripts";

import { INSTRUCTION_LABELS, instructionChips } from "./instructionChips";

const groups = ["Review", "Verified callsigns", "Runways", "Instructions"] as const;
type Group = typeof groups[number];

export interface TranscriptTag {
  group: Group;
  label: string;
}

export interface TranscriptFilter {
  query: string;
  tag: TranscriptTag | null;
}

export const EMPTY_FILTER: TranscriptFilter = { query: "", tag: null };

function tags(turn: TranscriptTurn) {
  const result: TranscriptTag[] = [];
  // An inferred suffix or uncertain identifier is never a verified filter.
  if (turn.match === "matched" && turn.callsign && !turn.suggestion) {
    result.push({ group: "Verified callsigns", label: turn.callsign.toUpperCase() });
  }
  for (const instruction of turn.instructions) {
    if (instruction.runway) result.push({ group: "Runways", label: "Runway " + instruction.runway });
    const label = INSTRUCTION_LABELS[instruction.type];
    if (label) result.push({ group: "Instructions", label });
  }
  return result;
}

/** Keep the selected option when its last clip ages out. Quietly returning
 * to all traffic would change the meaning of a callsign-filtered list. */
export function transcriptOptions(entries: Map<string, TranscriptEntry>, selected: TranscriptTag | null) {
  const choices = new Map(groups.map((group) => [group, new Set<string>()]));
  if (selected) choices.get(selected.group)?.add(selected.label);
  for (const { flag, grounded } of entries.values()) {
    if (flag) {
      choices.get("Review")?.add("Flagged by me");
      continue;
    }
    for (const turn of grounded ?? []) {
      for (const { group, label } of tags(turn)) choices.get(group)?.add(label);
    }
  }
  return Array.from(choices, ([group, values]) => ({
    group,
    labels: [...values].sort((a, b) => a.localeCompare(b, "en", { numeric: true })),
  })).filter(({ labels }) => labels.length);
}

function normalize(text: string) {
  return text.toLowerCase()
    .replace(/\b(?:runway|rwy)\s*(?=\d)/g, "rwy ")
    .replace(/\brunway\b/g, "rwy")
    .replace(/\b(\d{1,2})\s+(left|right|cent(?:er|re)|[lrc])\b/g, (_, n, side) => n + side[0])
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replace(/[^\p{L}\p{N}.]+/gu, " ").trim();
}

/** Match one turn at a time. A different aircraft in the same recording
 * must not satisfy the other half of a search. Keep the original clip for
 * replay, without changing the transcript used by aircraft history. */
export function filterTranscript(
  clips: Transmission[],
  entries: Map<string, TranscriptEntry>,
  filter: TranscriptFilter | null,
) {
  if (!filter || (!filter.query.trim() && !filter.tag)) return { clips, entries };
  const { query, tag } = filter;
  const words = normalize(query).split(" ");
  function matches(text: string) {
    const normalized = normalize(text);
    return words.every((word) => normalized.includes(word));
  }
  function matchesTurn(turn: TranscriptTurn) {
    const labels = tags(turn);
    if (tag && !labels.some((item) => item.group === tag.group && item.label === tag.label)) return false;
    if (!query.trim()) return true;
    return matches([
      turn.original, turn.corrected,
      ...labels.map((item) => item.label),
      ...instructionChips(turn.instructions),
      ...turn.instructions.map((instruction) => instruction.type),
    ].join(" "));
  }

  const results = new Map<string, TranscriptEntry>();
  for (const clip of clips) {
    const entry = entries.get(clip.id);
    if (!entry?.raw) continue;
    // A flag covers the entire recording. Search the original words only,
    // even if a caller still has the derived turns for undo.
    if (entry.flag) {
      if ((!tag || tag.group === "Review") && matches(entry.raw)) {
        results.set(clip.id, { status: "done", raw: entry.raw, flag: entry.flag });
      }
      continue;
    }
    if (tag?.group === "Review") continue;
    if (!entry.grounded?.length) {
      if (!tag && matches(entry.raw)) results.set(clip.id, entry);
      continue;
    }
    const grounded = entry.grounded.filter(matchesTurn);
    if (grounded.length) results.set(clip.id, { ...entry, grounded });
  }
  return { clips: clips.filter((clip) => results.has(clip.id)), entries: results };
}
