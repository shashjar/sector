import { describe, expect, it, vi } from "vitest";
import { createSession, parked, resume, sampleFrame } from ".";
import { adapter, connectAdapters, type Listener } from "./adapters";

type World = { radio: { heard: number[] }; future: string };
const create = () => createSession<World, never, never>("example", {
  ...parked, world: { radio: { heard: [] }, future: "hold" },
  change: (world, action, tick) => action.source === "step"
    ? { world: { ...world, radio: { heard: [...world.radio.heard, tick] } } } : { world },
});
const interval = () => {
  const owner = new AbortController();
  return { signal: owner.signal, branch: 0, run: "example", end: () => owner.abort() };
};
const read = (world: World) => world.radio;

describe("optional session observers", () => {
  it("enables nothing by default, and a closed interval cannot start a listener", () => {
    const scope = interval();
    expect(connectAdapters(undefined, scope)).toBeUndefined();
    scope.end();
    const open = vi.fn(() => ({ read: vi.fn(), dispose: vi.fn() }));
    expect(connectAdapters({ voice: adapter(read, open) }, scope)).toBeUndefined();
    expect(open).not.toHaveBeenCalled();
  });

  it("cannot start a second slot after synchronous teardown by the first", () => {
    const scope = interval();
    const dispose = vi.fn();
    const voice = vi.fn(() => ({ read: vi.fn(), dispose: vi.fn() }));
    expect(connectAdapters({
      variant: adapter(read, () => { scope.end(); return { read: vi.fn(), dispose }; }),
      voice: adapter(read, voice),
    }, scope)).toBeUndefined();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(voice).not.toHaveBeenCalled();
  });

  it("detaches each committed sample from the world and the other observer", () => {
    const start = resume(create(), 0);
    expect(sampleFrame(start, 49)).toEqual({ session: start, samples: [] });
    const { session: finish, samples } = sampleFrame(start, 250);
    expect(samples.map(s => s.tick)).toEqual([1, 2, 3, 4, 5]);
    expect(sampleFrame(finish, 501)).toMatchObject({ session: { reason: "lag" }, samples: [] });
    const scope = interval();
    const heard: number[][] = [];
    const dispose = vi.fn();
    const deliver = connectAdapters({
      variant: adapter(read, () => ({ read: copy => { copy.heard.length = 0; }, dispose })),
      voice: adapter(read, () => ({
        read: (copy, tick) => { heard.push(copy.heard); if (tick === 3) scope.end(); }, dispose,
      })),
    }, scope);
    deliver!(samples);
    deliver!(samples);
    scope.end();
    expect(heard).toEqual([[1], [1, 2], [1, 2, 3]]);
    expect(finish.world?.radio.heard).toEqual([1, 2, 3, 4, 5]);
    expect(dispose).toHaveBeenCalledTimes(2);
  });

  it("disposes a late registration after restart and never replays old calls", async () => {
    const pending = Promise.withResolvers<Listener<World["radio"]>>();
    const open = () => pending.promise;
    const scope = interval(), next = interval();
    const { samples } = sampleFrame(resume(create(), 0), 100);
    const dispose = vi.fn(), record = vi.fn();
    const first = connectAdapters({ voice: adapter(read, open) }, scope);
    first!([samples[0]]);
    scope.end();
    const pending2 = Promise.withResolvers<Listener<World["radio"]>>();
    const second = connectAdapters({ voice: adapter(read, () => pending2.promise) }, { ...next, branch: 1 });
    second!([samples[0]]);
    pending.resolve({ read: record, dispose });
    pending2.resolve({ read: record, dispose });
    await Promise.all([pending.promise, pending2.promise]);
    first!([samples[1]]);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(record).not.toHaveBeenCalled();
    second!([samples[1]]);
    expect(record).toHaveBeenCalledExactlyOnceWith({ heard: [1, 2] }, 2);
    next.end();
    expect(dispose).toHaveBeenCalledTimes(2);
  });

  it("projects the opening state only to a synchronous opt-in, apart from later deliveries", async () => {
    const scope = interval();
    const { samples: [before, after] } = sampleFrame(resume(create(), 0), 100);
    const current = vi.fn<(copy: World["radio"], tick: number) => void>();
    const delayed = vi.fn(), record = vi.fn();
    const deliver = connectAdapters({
      voice: adapter(read, () => ({ current, read: record, dispose: vi.fn() })),
      variant: adapter(read, async () => ({ current: delayed, read: record, dispose: vi.fn() })),
    }, scope, before)!;
    await Promise.resolve();
    expect(current).toHaveBeenCalledExactlyOnceWith({ heard: [1] }, 1);
    current.mock.calls[0][0].heard.length = 0;
    expect(before.world.radio.heard).toEqual([1]);
    expect(delayed).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
    deliver([after]);
    expect(record).toHaveBeenCalledTimes(2);
    expect(record).toHaveBeenCalledWith({ heard: [1, 2] }, 2);
    scope.end();
  });

  it("checks ownership again when selecting a sample loses focus", () => {
    const scope = interval(), receive = vi.fn(), dispose = vi.fn();
    const { samples } = sampleFrame(resume(create(), 0), 50);
    const deliver = connectAdapters({ variant: adapter((world: World) => {
      scope.end();
      return read(world);
    }, () => ({ read: receive, dispose })) }, scope);
    deliver!(samples);
    expect(receive).not.toHaveBeenCalled();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it("contains rejected samples and late async disposal within their original interval", async () => {
    const problem = Promise.withResolvers<void>();
    const dispose = vi.fn(async () => { throw new Error("already released"); });
    const old = interval(), fresh = interval();
    const { samples } = sampleFrame(resume(create(), 0), 50);
    const pending = vi.fn(() => problem.promise);
    const current = vi.fn();
    const first = connectAdapters({ voice: adapter(read, () => ({ read: pending, dispose })) }, old);
    const second = connectAdapters({ voice: adapter(read, () => ({ read: current, dispose })) }, fresh);
    first!(samples);
    old.end();
    problem.reject(new Error("reader closed"));
    await Promise.resolve();
    first!(samples);
    second!(samples);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(pending).toHaveBeenCalledTimes(1);
    expect(current).toHaveBeenCalledTimes(1);
    fresh.end();
    expect(dispose).toHaveBeenCalledTimes(2);
  });

  it("isolates failed startup, reads and teardown from the other slot", async () => {
    const scope = interval();
    const { session: flight, samples } = sampleFrame(resume(create(), 0), 100);
    const working = vi.fn(), fail = vi.fn(() => { throw new Error("unavailable"); });
    const observer = adapter(read, () => ({ read: working, dispose: vi.fn() }));
    for (const variant of [
      adapter(read, fail), adapter(read, async () => fail()),
      adapter(read, () => ({ read: fail, dispose: fail })),
      adapter<World, never>(fail, () => ({ read: vi.fn(), dispose: vi.fn() })),
    ]) {
      const deliver = connectAdapters({ variant, voice: observer }, scope);
      await Promise.resolve();
      deliver!(samples);
    }
    scope.end();
    expect(working).toHaveBeenCalledTimes(8);
    expect(flight.status).toBe("running");
    expect(flight.world?.radio.heard).toEqual([1, 2]);
  });
});
