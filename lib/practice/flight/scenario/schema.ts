import * as z from "zod/mini";
import { field, instructions, localLesson, routes, services, trainer } from "../fixtures/localLesson";

const keys = <T extends object>(record: T) => z.enum(Object.keys(record) as (keyof T & string)[]);
const id = z.string().check(z.regex(/^[a-zA-Z][a-zA-Z0-9-]{0,31}$/));
const callsign = z.string().check(z.regex(/^N[1-9]\d\d[A-Z]{2}$/));
const point = z.tuple([z.number(), z.number(), z.number()]);
const runway = z.enum(["09", "27", "18", "36"]);
const link = keys(field.links);
const instruction = z.strictObject({
  revision: z.enum(instructions.map(i => i.revision)),
  route: keys(routes), replaces: z.nullable(id), hold: keys(field.holds),
  crossing: z.nullable(link), trigger: z.nullable(z.strictObject({ link, xM: z.number() })),
});

// Revision 1 references local geometry by ID. An author cannot smuggle in a
// different runway layout, trainer or units under the same revision.
export const manifest = z.strictObject({
  scenario: z.literal(field.id), revision: z.literal(field.revision),
  content: z.literal("west"), contentRevision: z.literal(1),
  seed: z.int().check(z.gte(0), z.lte(0xffffffff)),
  trainer: z.literal(trainer.id), trainerRevision: z.literal(trainer.revision),
  units: z.strictObject({
    position: z.literal("ENU-m"), heading: z.literal("degT"), altitude: z.literal("ft-MSL"),
    speed: z.literal("m/s"), channel: z.literal("kHz"),
  }),
  services: z.record(keys(services), z.strictObject({ station: z.string(), channelKHz: z.int() })),
  weather: z.strictObject({
    revision: z.literal(1), runway, daylight: z.literal(true), sky: z.literal("clear"),
    wind: z.strictObject({ kind: z.literal("calm") }),
    altimeterInHg: z.literal(29.92), visibilitySm: z.literal(10),
  }),
  departure: runway, landing: runway,
  start: z.strictObject({
    aircraft: id, callsign, configuration: z.literal("ready"), place: keys(field.points),
    headingTrueDeg: z.literal(90), speedMps: z.literal(0), parkingBrake: z.literal(true),
    transmitter: z.literal(1), service: z.literal("ground"), tick: z.literal(0),
    paused: z.literal(true), pilotHasControl: z.literal(true), authority: z.null(),
  }),
  traffic: z.array(z.strictObject({
    aircraft: id, callsign, positionM: point, headingTrueDeg: z.literal(0), speedMps: z.literal(0),
  })).check(z.length(1)),
  evidence: z.array(z.enum(localLesson.evidence)).check(z.length(localLesson.evidence.length)),
  routes: z.record(keys(routes), z.array(link).check(z.minLength(1), z.maxLength(16))),
  ground: z.strictObject({
    aircraft: id, service: keys(services), instructions: z.array(instruction).check(z.length(instructions.length)),
  }),
  checkpoints: z.record(keys(localLesson.checkpoints), keys(field.points)),
  flight: z.array(z.enum(localLesson.flight)).check(z.length(localLesson.flight.length)),
});

export type Manifest = z.infer<typeof manifest>;

// Inspect descriptors before parsing. Bound even malformed arrays and graphs,
// and never read a getter, accept a callback or traverse an object prototype.
export function plainData(input: unknown) {
  let remaining = 512;
  function visit(value: unknown, depth: number): boolean {
    if (--remaining < 0 || depth > 10) return false;
    if (typeof value === "string") return value.length <= 128;
    if (value === null || typeof value === "boolean" || typeof value === "number") return true;
    if (typeof value !== "object") return false;
    const array = Array.isArray(value);
    if (Object.getPrototypeOf(value) !== (array ? Array.prototype : Object.prototype)) return false;
    const names = Reflect.ownKeys(value);
    if (names.length > 64 || (array && value.length !== names.length - 1)) return false;
    return names.every((key, i) => {
      if (array && key === "length") return true;
      if (typeof key !== "string" || key.length > 64 || (array && key !== String(i))) return false;
      const entry = Object.getOwnPropertyDescriptor(value, key);
      return !!entry?.enumerable && "value" in entry && visit(entry.value, depth + 1);
    });
  }
  return visit(input, 0);
}
