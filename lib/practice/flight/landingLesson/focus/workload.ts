import type { Copper } from "../../crossCountry/copper";
import { services as copper } from "../../crossCountry/copper/field";
import type { Destination } from "../../crossCountry/navigation";
import type { Transit } from "../../crossCountry/transit";
import { services } from "../../fixtures/localLesson";
import { copyFields } from "../../ground";
import type { Approach } from "../../inboundPhase/approach";
import type { TowerRecord } from "../../outboundPhase";

export type ArrivalStage = { kind: "alder"; flight: Approach } | { kind: "copper"; flight: Copper };
export type Flying = ArrivalStage | { kind: "transit"; destination: Destination; radio: Transit["radio"] };

type Call = Pick<TowerRecord, "tick" | "status" | "finished"> & { id: number };
export type Workload = Readonly<{
  firstHeard?: number;
  firstNote?: number;
  handoff?: number;
  firstCall?: Call;
}>;

// Compare the first actual pilot transmission on this Tower channel after
// arrival starts. Delivery does not establish that Tower accepted the words.
function attempt(stage: ArrivalStage, tick: number, call?: Call): Call | undefined {
  if (call && call.status !== "pending") return call;
  if (stage.kind === "alder") {
    const { tower } = stage.flight.radio;
    if (!call) {
      const tx = tower.pending.pilot;
      if (tx?.tick === tick && tx.channelKHz === services.tower.channelKHz) {
        return { id: tx.id, tick, status: "pending", finished: null };
      }
    } else {
      const row = tower.journal[call.id - 1];
      if (row?.transmission.tick === call.tick && row.finished === tick && row.receipt) {
        return { ...call, status: row.receipt.status, finished: tick };
      }
    }
  } else {
    const radio = stage.flight.radio;
    if (!call) {
      const tx = radio.submitted.at(-1);
      if (tx?.tick === tick && tx.channelKHz === copper.tower.channelKHz) {
        return { id: tx.id, tick, status: "pending", finished: null };
      }
    } else if (!radio.pilot && radio.calls.at(-1)?.finished === tick) {
      const row = radio.calls.findLast(r => r.tick === call.tick && r.speaker === "You");
      if (row?.finished === tick) return { ...call, status: row.status, finished: tick };
    }
  }
  return call;
}

function received(stage: Flying, tick: number) {
  if (stage.kind === "transit") {
    const last = stage.radio.desk.receipts.at(-1);
    return last?.destination === stage.destination && last.tick === tick;
  }
  if (stage.kind === "copper") return stage.flight.radio.heardAt === tick;
  const line = stage.flight.radio.ground.journal.at(-1);
  return line?.source === "atis" && !line.partial && line.tick === tick;
}

// Link the actual page, including one saved after retuning. Search the
// bounded receipt record only on a new note. A shared "Alfa" proves nothing.
function linked(stage: Flying, since: number, tick: number) {
  const book = stage.kind === "transit" ? stage.radio.desk
    : stage.kind === "alder" ? stage.flight.radio.ground : stage.flight.radio;
  const page = book.copies.at(-1);
  if (page?.tick !== tick || page.reportId === null || !copyFields.some(k => page.notes[k].trim())) return false;
  const inVisit = (at: number) => since <= at && at < tick;
  if (stage.kind === "transit") {
    return "destination" in page && page.destination === stage.destination
      && stage.radio.desk.receipts.some(r => r.destination === stage.destination && r.id === page.reportId && inVisit(r.tick));
  }
  if (stage.kind === "alder") {
    return stage.flight.radio.ground.journal.some(r => r.source === "atis" && !r.partial && r.id === page.reportId && inVisit(r.tick));
  }
  // Copper's verified links use receipt ticks, not Alder's serial IDs.
  return inVisit(page.reportId);
}

export function workload(w: Workload, stage: Flying, since: number, tick: number): Workload {
  const firstHeard = w.firstHeard ?? (received(stage, tick) ? tick : undefined);
  const firstNote = w.firstNote ?? (w.firstHeard !== undefined && linked(stage, since, tick) ? tick : undefined);
  const handoff = stage.kind === "transit" && stage.radio.transfer?.destination === stage.destination
    && stage.radio.transfer.acknowledged === tick ? tick : w.handoff;
  const firstCall = stage.kind === "transit" ? w.firstCall : attempt(stage, tick, w.firstCall);
  if (w.firstHeard === firstHeard && w.firstNote === firstNote && w.handoff === handoff && w.firstCall === firstCall) return w;
  return { firstHeard, firstNote, handoff, firstCall };
}
