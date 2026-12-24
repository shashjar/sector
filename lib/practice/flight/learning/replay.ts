import { mhz } from "../../avionics";
import { services } from "../fixtures/localLesson";
import type { Moment, Receipt } from ".";

const atis = mhz(services.atis.channelKHz);

export function receipts(row: Moment) {
  return row.heard ? [...(row.earlier ?? []), row.heard] : [];
}

// One destination per panel sample. A new call takes priority over a
// simultaneous ATIS loop, including a fresh repeat of the same words.
export function navigation(moments: readonly Moment[]) {
  let bulletin: string | undefined;
  return moments.flatMap((row, index) => {
    const previous = moments[index - 1];
    const point = (label: string, received = row.tick) =>
      [{ index, label, ...(received !== row.tick && { received }) }];
    if (!previous) {
      if (row.heard?.channel === atis) bulletin = row.heard.text;
      return point(row.phase);
    }
    let heard: Receipt | undefined;
    if (row.heard && row.heard.tick > previous.tick) {
      for (const line of receipts(row)) {
        if (line.channel !== atis) heard = line;
        else {
          if (line.text !== bulletin) heard ??= line;
          bulletin = line.text;
        }
      }
    }
    if (heard) {
      const text = heard.text.length > 44 ? heard.text.slice(0, 43) + "…" : heard.text;
      return point(heard.channel + " · " + text, heard.tick);
    }
    if (previous.phase !== row.phase) return point(row.phase);
    if (previous.aid !== row.aid) return point(row.aid ?? "Assistance ended");
    if (index + 1 === moments.length) return point("Last sample");
    return [];
  });
}
