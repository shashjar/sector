import { describe, expect, it } from "vitest";
import { clockOffset } from "./trafficClock";

const T = 1_800_000_000_400;

/** One response as a device `ahead` ms fast would see it. `t` is true time. */
function respond(previous: number, ahead: number, options: {
  t?: number; up?: number; down?: number; pictureAge?: number;
  cached?: number; resendsDate?: boolean; date?: boolean;
} = {}) {
  const { t = T, up = 50, down = 50, pictureAge = 0, cached, resendsDate = false, date = true } = options;
  const answered = t + up;
  const headers = new Headers();
  if (date) headers.set("date", new Date(answered - (resendsDate ? cached ?? 0 : 0)).toUTCString());
  if (cached !== undefined) headers.set("age", String(Math.floor(cached / 1000)));
  return clockOffset(previous, {
    sentAt: t + ahead,
    receivedAt: answered + down + ahead,
    fetchedAt: answered - Math.max(pictureAge, cached ?? 0),
    headers,
  });
}

describe("clockOffset", () => {
  it("never adjusts a correct clock, whatever the connection or cache does", () => {
    for (let ms = 0; ms < 1000; ms += 37) {
      for (const up of [0, 80, 7000]) for (const down of [0, 80, 7000]) {
        for (const cached of [undefined, 0, 900, 4900]) for (const resendsDate of [false, true]) {
          expect(respond(0, 0, { t: T + ms, up, down, cached, resendsDate })).toBe(0);
        }
      }
    }
  });

  it("does not make a cached report younger when the original Date arrives without Age", () => {
    const fetchedAt = T - 4_000;
    const headers = new Headers({ date: new Date(fetchedAt).toUTCString() });
    expect(clockOffset(0, { sentAt: T, receivedAt: T + 50, fetchedAt, headers })).toBe(0);
  });

  it("corrects a wrong clock without overshooting it", () => {
    for (const ahead of [-3_600_000, -120_000, -10_000, 10_000, 29_000, 120_000, 3_600_000]) {
      for (let ms = 0; ms < 1000; ms += 37) {
        for (const cached of [undefined, 0, 4900]) for (const resendsDate of [false, true]) {
          const offset = respond(0, ahead, { t: T + ms, cached, resendsDate });
          expect(Math.sign(offset)).toBe(Math.sign(ahead));
          expect(Math.abs(offset)).toBeLessThanOrEqual(Math.abs(ahead));
          // One second of Date, the connection, and up to five of CDN cache.
          expect(Math.abs(ahead - offset)).toBeLessThanOrEqual(cached === undefined ? 1100 : 7100);
        }
      }
    }
  });

  it("holds its estimate between responses and follows a clock that is set right", () => {
    const first = respond(0, 29_000);
    const later = respond(first, 29_000, { t: T + 5000, up: 2000, down: 2000, cached: 3000 });
    expect(later).toBe(first);
    expect(Math.abs(respond(later, 0))).toBeLessThanOrEqual(1100);
  });

  it("corrects only an impossible future timestamp when Date is missing", () => {
    expect(respond(0, -120_000, { date: false })).toBeCloseTo(-119_950, 0);
    expect(respond(0, 29_000, { date: false })).toBe(0);
  });
});
