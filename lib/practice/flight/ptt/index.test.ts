import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initial, privateTalk, type Activity, type Device } from ".";

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] }));
afterEach(() => vi.useRealTimers());

function bench() {
  const life = new AbortController();
  const dispose = vi.fn();
  const stop = vi.fn();
  const pause = vi.fn();
  const play = vi.fn();
  const capture = vi.fn<Device["capture"]>(() => ({ dispose, stop }));
  const player = vi.fn<Device["player"]>(() => ({ dispose: pause, play }));
  const activity = vi.fn<(mode: Activity) => boolean>(() => true);
  let view = initial;
  const show = vi.fn((value: typeof view) => { view = value; });
  const talk = privateTalk(life.signal, { capture, player }, show, activity);
  async function record() {
    talk.arm(true);
    talk.start(8);
    const report = capture.mock.calls.at(-1)![0];
    report("recording");
    await Promise.resolve();
    return report;
  }
  return { talk, life, activity, view: () => view, show, capture, player, record, dispose, stop, play, pause };
}

it("rehearses without any device and only releases the active finger", () => {
  const { talk, view, capture, player, activity } = bench();
  expect(talk.start(7)).toBe(true);
  talk.arm(true);
  expect(talk.start("switch")).toBe(false);
  talk.stop(12);
  talk.cancel(12);
  vi.advanceTimersByTime(19_999);
  expect(view()).toMatchObject({ phase: "practice", seconds: 19 });
  vi.advanceTimersByTime(1);
  expect(view().phase).toBe("idle");
  expect(activity.mock.calls.flat()).toEqual(["talk", "idle"]);
  expect(capture).not.toHaveBeenCalled();
  expect(player).not.toHaveBeenCalled();
});

it("does not open the mic during opt-in or after a host refusal or synchronous retune", () => {
  const { talk, activity, life, view, capture } = bench();
  talk.arm(true);
  expect(capture).not.toHaveBeenCalled();
  activity.mockReturnValueOnce(false);
  expect(talk.start(" ")).toBe(false);
  expect(view().note).toContain("busy");
  activity.mockImplementationOnce(() => { life.abort(); return true; });
  expect(talk.start(" ")).toBe(false);
  expect(view().phase).toBe("offline");
  expect(capture).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});

it("cancels permission rather than stopping an unstarted recorder, including a late report", async () => {
  const { talk, capture, dispose, stop, view } = bench();
  talk.arm(true);
  talk.start("switch");
  const stale = capture.mock.calls[0][0];
  expect(view().phase).toBe("asking");
  talk.stop();
  expect(dispose).toHaveBeenCalledOnce();
  expect(stop).not.toHaveBeenCalled();
  talk.start(4);
  stale("recording");
  stale({ url: "blob:late" });
  await Promise.resolve();
  expect(view().phase).toBe("practice");
  talk.dispose();
});

it("bounds capture, waits only for delivery, then rejects orphaned completion", async () => {
  const { record, view, stop, dispose } = bench();
  const report = await record();
  vi.advanceTimersByTime(19_999);
  expect(stop).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(stop).toHaveBeenCalledOnce();
  expect(view().phase).toBe("finishing");
  vi.advanceTimersByTime(1500);
  report({ url: "blob:late" });
  await Promise.resolve();
  expect(view().phase).toBe("idle");
  expect(dispose).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it.each(["permission", "capture", "finish", "replay"])("discards stale work across sleep during %s", async stage => {
  const { talk, capture, record, view, dispose, pause } = bench();
  if (stage === "permission") {
    talk.arm(true);
    talk.start(3);
    vi.setSystemTime(Date.now() + 30_000);
    capture.mock.calls[0][0]("recording");
  } else {
    const report = await record();
    if (stage === "finish") talk.stop();
    if (stage === "replay") {
      report({ url: "blob:local" });
      await Promise.resolve();
      talk.replay();
      vi.setSystemTime(Date.now() + 30_000);
      vi.advanceTimersByTime(1000);
      expect(pause).toHaveBeenCalledOnce();
      expect(view().phase).toBe("ready");
      talk.cancel();
    } else {
      vi.setSystemTime(Date.now() + 30_000);
      report({ url: "blob:late" });
    }
  }
  await Promise.resolve();
  expect(view().phase).toBe("idle");
  expect(dispose).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it("separates the private take, denied replay, bounded playback and stale end callbacks", async () => {
  const { talk, record, player, play, pause, view, show, dispose, activity, life } = bench();
  const report = await record();
  talk.stop(8);
  report({ url: "blob:private" });
  await Promise.resolve();
  expect(view().phase).toBe("ready");
  activity.mockReturnValueOnce(false);
  talk.replay();
  expect(player).not.toHaveBeenCalled();
  talk.replay();
  const ended = player.mock.calls[0][1];
  expect(play).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(20_000);
  expect(pause).toHaveBeenCalledOnce();
  expect(view().phase).toBe("ready");
  talk.replay();
  ended(true);
  expect(view().phase).toBe("playing");
  life.abort();
  ended(false);
  expect(view().phase).toBe("offline");
  expect(pause).toHaveBeenCalledTimes(2);
  expect(dispose).toHaveBeenCalledOnce();
  expect(JSON.stringify([show.mock.calls, activity.mock.calls])).not.toContain("blob:");
  expect(vi.getTimerCount()).toBe(0);
});

it("releases a posted take even when the radio interval ends before its callback", async () => {
  const { record, life, dispose, view, talk } = bench();
  const report = await record();
  report({ url: "blob:done" });
  life.abort();
  await Promise.resolve();
  talk.replay();
  expect(dispose).toHaveBeenCalledOnce();
  expect(view().phase).toBe("offline");
  expect(vi.getTimerCount()).toBe(0);
});

it("an interrupted recorder cannot retire its replacement or finish somebody else's press", async () => {
  const { record, talk, stop, dispose, view } = bench();
  const stale = await record();
  talk.cancel(8);
  const active = await record();
  stale("failed");
  stale({ url: "blob:first" });
  await Promise.resolve();
  expect(view().phase).toBe("recording");
  talk.stop(99);
  expect(stop).not.toHaveBeenCalled();
  talk.stop(8);
  active({ url: "blob:second" });
  await Promise.resolve();
  expect(view().phase).toBe("ready");
  talk.cancel();
  expect(dispose).toHaveBeenCalledTimes(2);
});

it("rejects unexpected player sources and never reports device error details", async () => {
  const { record, talk, view, player, dispose } = bench();
  const report = await record();
  report({ url: "https://invalid.example/audio" });
  await Promise.resolve();
  talk.replay();
  expect(player).not.toHaveBeenCalled();
  expect(dispose).toHaveBeenCalledOnce();
  expect(view().phase).toBe("idle");
  expect(view().note).not.toContain("invalid.example");
});
