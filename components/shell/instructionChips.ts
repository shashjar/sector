import type { TranscriptTurn } from "@/components/scope/useTranscripts";

/** What a controller actually said, reduced to the numbers worth glancing at. */
export const INSTRUCTION_LABELS: Record<TranscriptTurn["instructions"][number]["type"], string> = {
  landing_clearance: "Cleared to land",
  takeoff_clearance: "Cleared for takeoff",
  line_up_and_wait: "Line up and wait",
  taxi: "Taxi",
  hold_short: "Hold short",
  heading: "Heading",
  altitude: "Altitude",
  speed: "Speed",
  squawk: "Squawk",
  frequency_change: "Frequency",
  traffic_advisory: "Traffic",
  readback: "Readback",
  other: "",
};

export function instructionChips(
  instructions: TranscriptTurn["instructions"],
): string[] {
  const chips: string[] = [];
  for (const instruction of instructions) {
    const parts: string[] = [];
    const label = INSTRUCTION_LABELS[instruction.type] ?? instruction.type;
    if (label) parts.push(label);
    if (instruction.runway) parts.push(`RWY ${instruction.runway}`);
    if (instruction.headingDeg !== null)
      parts.push(`${String(Math.round(instruction.headingDeg)).padStart(3, "0")}°`);
    if (instruction.altitudeFt !== null)
      parts.push(`${instruction.altitudeFt.toLocaleString()} ft`);
    if (instruction.speedKt !== null) parts.push(`${instruction.speedKt} kt`);
    if (instruction.squawk) parts.push(instruction.type === "squawk" ? instruction.squawk : `SQ ${instruction.squawk}`);
    if (instruction.frequencyMhz !== null)
      parts.push(instruction.frequencyMhz.toFixed(3));
    if (parts.length > 0) chips.push(parts.join(" "));
  }
  return chips;
}
