// A small, closed phrase set for the fictional desk. Display as optional
// worked examples only. Sending any of them is a separate pilot action.
export const copperWords = {
  inbound: "Copper Lake Tower, Skyhawk 734KT, over Mill, full stop with Alfa.",
  entry: "Left downwind Runway 27, report final, Skyhawk 734KT.",
  final: "Copper Lake Tower, Skyhawk 734KT, final Runway 27.",
  land: "Runway 27, cleared to land, Skyhawk 734KT.",
  exit: "Left at Lima, Ground 121.950 when clear, Skyhawk 734KT.",
  clear: "Copper Lake Ground, Skyhawk 734KT, clear of Runway 27 at Lima, request Lake apron.",
  taxi: "Taxi to Lake apron via Lima, Skyhawk 734KT.",
  repeatTower: "Copper Lake Tower, Skyhawk 734KT, say again.",
  repeatGround: "Copper Lake Ground, Skyhawk 734KT, say again.",
} as const;

// Require one complete ID at an edge of the turn, after any opening
// address. Nothing else is discarded, so a second ID, question, conflicting
// number or changed qualifier prevents a match on the remaining words.
const caller = /(?:^| )((?:sky ?hawk )?(?:n ?|november )?(?:(?:734|7 3 4) ?k ?t|(?:734|7 3 4|seven (?:tree|three) four) kilo tango))(?= |$)/;

export function pilotWords(text: string, addresses: readonly string[]) {
  const tidy = text.toLowerCase().trim().replace(/\.$/, "").replace(/[,\s]+/g, " ").trim();
  const address = addresses.find(a => tidy.startsWith(a + " "));
  const body = address ? tidy.slice(address.length + 1) : tidy;
  const id = caller.exec(body);
  if (!id) return null;
  const before = body.slice(0, id.index), after = body.slice(id.index + id[0].length).trim();
  if (before && after) return null;
  return { address, identified: /^(?:sky|n)/.test(id[1]), action: before || after };
}

const tower = "copper lake tower", ground = "copper lake ground";
const inbound = /^(?:over|at) (?:the )?mill (?:inbound )?(?:for )?(?:a )?full stop (?:with (?:information |atis )?|information |atis )al(?:f|ph)a$/;
const entry = /^(?:enter |entering )?left downwind (?:for )?(?:runway )?27 (?:will )?report final$/;
const final = /^(?:on )?final (?:for )?(?:runway )?27$/;
const landing = /^(?:(?:runway )?27 cleared to land|cleared to land (?:runway )?27)$/;
const exit = /^(?:turn |turning )?left at lima (?:contact )?(?:copper lake )?ground (?:on )?121\.950? when clear$/;
const clear = /^clear of (?:runway )?27 at lima request (?:taxi to )?(?:the )?lake apron$/;
const taxi = /^(?:taxi to (?:the )?lake apron via lima|(?:taxi )?via lima to (?:the )?lake apron)$/;

export function copperReply(text: string): keyof typeof copperWords | null {
  const call = pilotWords(text, [tower, ground]);
  if (!call?.identified) return null;
  const words = call.action.replace(/\b(?:two seven|2 7)\b/g, "27")
    .replace(/\bone two one point (?:nine|niner) five(?: zero)?\b/, "121.95");
  if (call.address === tower) {
    if (words === "say again") return "repeatTower";
    if (inbound.test(words)) return "inbound";
    if (final.test(words)) return "final";
  }
  if (call.address === ground) {
    if (words === "say again") return "repeatGround";
    if (clear.test(words)) return "clear";
  }
  if (call.address !== ground) {
    if (entry.test(words)) return "entry";
    if (landing.test(words)) return "land";
    if (exit.test(words)) return "exit";
  }
  return call.address !== tower && taxi.test(words) ? "taxi" : null;
}
