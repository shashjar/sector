import { z } from "zod";
import { cases } from "./cases.ts";

const run = z.array(z.object({
  id: z.string(), sha256: z.string().regex(/^[a-f0-9]{64}$/), raw: z.string(), display: z.string(),
  callsigns: z.array(z.string()), runways: z.array(z.string()),
}));

/** Score canonical tokens separately from semantic recognition. "Two eight
 * right" can be perfectly intelligible without the literal token 28R. */
export function score(input: unknown, reference: unknown) {
  const results = run.parse(input);
  const baseline = run.parse(reference);
  if (results.length !== cases.length || baseline.length !== cases.length) throw new Error("Incomplete corpus");
  return (["callsigns", "runways"] as const).map(field => {
    const stats = { field, positives: 0, rawTokens: 0, displayTokens: 0, correctLabels: 0, wrongLabels: 0, withheld: 0, controls: 0, falseLabels: 0 };
    for (const { id, callsign, runway } of cases) {
      const result = results.find(row => row.id === id);
      if (!result || result.sha256 !== baseline.find(row => row.id === id)?.sha256) {
        throw new Error("Missing or changed clip " + id);
      }
      const key = (code: string) => field === "runways" ? code.replace(/^0(?=\d)/, "") : code;
      const expected = field === "runways" ? runway : callsign;
      const labels = new Set(result[field].map(key));
      if (!expected) {
        stats.controls++;
        if (labels.size) stats.falseLabels++;
        continue;
      }
      stats.positives++;
      const token = (text: string) => {
        const tokens = text.toUpperCase().match(/[A-Z0-9]+/g) ?? [];
        return tokens.some((word, i) => key(word) === key(expected) &&
          (field === "callsigns" || /^(?:RUNWAY|RWY)$/.test(tokens[i - 1])));
      };
      if (token(result.raw)) stats.rawTokens++;
      if (token(result.display)) stats.displayTokens++;
      if (!labels.size) stats.withheld++;
      else if (labels.size === 1 && labels.has(key(expected))) stats.correctLabels++;
      else stats.wrongLabels++;
    }
    return stats;
  });
}
