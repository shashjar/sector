import * as z from "zod/mini";
import { briefingLinks } from "../briefingLinks";
import { type Briefing, type NoticeNotes, type ResponseNote, evidence } from "./briefing";

const text = (size: number) => z.string().check(z.maxLength(size), z.regex(/\S/));
const schema = z.strictObject({
  format: z.literal("sector.study-briefing.v1"),
  savedAt: z.int().check(z.gte(0), z.lte(8_640_000_000_000_000)),
  plan: z.strictObject({
    sample: z.boolean(),
    route: text(240),
    stops: z.array(text(1600)).check(z.minLength(3), z.maxLength(12)),
    inbound: text(400),
    reports: z.strictObject({
      metar: text(3000), taf: text(3000), wind: text(3000), pirep: text(3000), advisory: text(3000),
    }),
  }),
  notes: z.array(z.strictObject({ changes: text(1600), decision: text(1600) })).check(z.maxLength(13)),
  notices: z.strictObject({ notam: text(2000), tfr: text(2000), revision: text(2000) }),
});
export type BriefingFile = z.infer<typeof schema>;
export const maxFileBytes = 512 * 1024;

export function exportBriefing(plan: Briefing, notes: ResponseNote[], notices: NoticeNotes): BriefingFile {
  return { format: "sector.study-briefing.v1", savedAt: Date.now(), plan, notes, notices };
}

export function parseBriefing(input: string): BriefingFile | null {
  if (input.length > maxFileBytes) return null;
  try {
    const value = schema.parse(JSON.parse(input));
    return value.notes.length === value.plan.stops.length + 1 ? value : null;
  } catch {
    return null;
  }
}

// Never trust links embedded in a file. Route all lookups to known publishers.
export function savedSources({ plan, notices }: BriefingFile) {
  return [
    ...evidence.map(({ id, title, href }) => ({ id, title, href, original: plan.reports[id] })),
    { id: "notam", title: "Runway closures and other NOTAMs", href: briefingLinks.notams, original: notices.notam },
    { id: "tfr", title: "Temporary flight restrictions", href: briefingLinks.tfrs, original: notices.tfr },
  ];
}

export function comparisonStatus(previous: string, update: string) {
  if (!update.trim()) return "Not compared";
  return update.trim() === previous.trim() ? "Same text" : "Text changed";
}
