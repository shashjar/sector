import type { WebGLRenderer, WebGLRenderTarget } from "three";
import { afterEach, expect, it, vi } from "vitest";
import { viewport } from "@/lib/practice/flight/projection";
import { presentation } from "./presentation";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// No simulated clock or real driver. Control only compositor opportunities,
// fence replies and the real time each opportunity represents.
function driver(samples = 4) {
  let time = 0, id = 0;
  const queued = new Map<number, FrameRequestCallback>();
  const page = { hidden: false };
  vi.stubGlobal("document", page);
  vi.spyOn(performance, "now").mockImplementation(() => time);
  vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => {
    queued.set(++id, next);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => queued.delete(key));
  const step = (ms = 16) => {
    time += ms;
    const batch = [...queued];
    for (const [key, call] of batch) if (queued.delete(key)) call(time);
  };
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 1,
    TIMEOUT_EXPIRED: 2,
    ALREADY_SIGNALED: 3,
    CONDITION_SATISFIED: 4,
    WAIT_FAILED: 5,
    FRAMEBUFFER: 6, FRAMEBUFFER_COMPLETE: 7,
    checkFramebufferStatus: vi.fn(() => 7),
    deleteSync: vi.fn(),
    flush: vi.fn(),
    fenceSync: vi.fn((): object | null => ({})),
    clientWaitSync: vi.fn(() => 2),
  };
  const web = {
    capabilities: { maxSamples: samples }, domElement: { width: 0, height: 0 },
    getPixelRatio: () => 1.5,
    setRenderTarget: vi.fn<(target: WebGLRenderTarget | null) => void>(),
    render: vi.fn(), setSize: vi.fn(), setViewport: vi.fn(),
  };
  const surface = presentation(web as unknown as WebGLRenderer, gl as unknown as WebGL2RenderingContext);
  const done = vi.fn(), failed = vi.fn();
  const submit = (inspect = false) => {
    surface.begin(401, 205, viewport(401, 205), inspect);
    const output = web.setRenderTarget.mock.calls.at(-1)![0]!;
    surface.submit(done, failed);
    return output;
  };
  return { step, page, gl, web, surface, done, failed, queued, submit };
}

it("submits offscreen, polls without blocking and presents only on request", () => {
  const { gl, web, surface, done, failed, queued, step, submit } = driver();
  const target = submit();
  expect(target).toMatchObject({ width: 601, height: 307, samples: 4 });
  expect(web.setRenderTarget).toHaveBeenLastCalledWith(null);
  expect(gl.flush).toHaveBeenCalledTimes(1);
  expect(gl.clientWaitSync).not.toHaveBeenCalled();
  step();
  const token = gl.fenceSync.mock.results[0].value;
  expect(gl.clientWaitSync).toHaveBeenCalledWith(token, 0, 0);
  expect(web.render).not.toHaveBeenCalled();
  expect(done).not.toHaveBeenCalled();
  expect(queued.size).toBe(1);
  gl.clientWaitSync.mockReturnValue(gl.CONDITION_SATISFIED);
  step();
  expect(done).toHaveBeenCalledOnce();
  expect(gl.deleteSync).toHaveBeenCalledWith(token);
  expect(failed).not.toHaveBeenCalled();
  expect(queued.size).toBe(0);
  surface.present(401, 205);
  expect(web.setViewport).toHaveBeenCalledWith(0, 0, 601 / 1.5, 307 / 1.5);
  expect(web.render).toHaveBeenCalledOnce();
  surface.dispose();
  expect(gl.deleteSync).toHaveBeenCalledOnce();
});

it("ignores a cancelled callback even during another render, and disposes a pending fence", () => {
  const { surface, done, failed, queued, submit, gl } = driver();
  const first = submit();
  const release = vi.fn();
  first.addEventListener("dispose", release);
  const late = [...queued.values()][0];
  surface.cancel();
  submit();
  late(120);
  expect(gl.clientWaitSync).not.toHaveBeenCalled();
  surface.dispose();
  expect(release).toHaveBeenCalledOnce();
  expect(gl.deleteSync).toHaveBeenCalledTimes(2);
  expect(queued.size).toBe(0);
  expect(done).not.toHaveBeenCalled();
  expect(failed).not.toHaveBeenCalled();
});

it("bounds a cold start at six visible seconds and fails a stalled driver once", () => {
  const { step, page, gl, surface, done, failed, queued, submit } = driver();
  submit();
  page.hidden = true;
  for (let i = 0; i < 60; i++) step(100);
  page.hidden = false;
  for (let i = 0; i < 59; i++) step(100);
  expect(failed).not.toHaveBeenCalled();
  step(100);
  step(100);
  expect(failed).toHaveBeenCalledOnce();
  expect(failed).toHaveBeenCalledWith("timeout");
  expect(done).not.toHaveBeenCalled();
  expect(gl.deleteSync).toHaveBeenCalledOnce();
  expect(queued.size).toBe(0);
  surface.dispose();
});

it("preserves cold allowance after an expired draw, then limits later waits to 2.5 visible seconds", () => {
  const { step, gl, web, surface, done, failed, submit } = driver();
  submit();
  gl.clientWaitSync.mockReturnValueOnce(gl.ALREADY_SIGNALED);
  step(275);
  expect(surface.discard(false)).toBe(false);
  expect(web.render).not.toHaveBeenCalled();
  done.mockClear();
  expect(submit().samples).toBe(0);
  for (let i = 0; i < 36; i++) step(100);
  gl.clientWaitSync.mockReturnValueOnce(gl.ALREADY_SIGNALED);
  step();
  expect(done).toHaveBeenCalledOnce();
  surface.present(401, 205);
  step(8000);
  submit();
  for (let i = 0; i < 24; i++) step(100);
  expect(failed).not.toHaveBeenCalled();
  step(100);
  expect(failed).toHaveBeenCalledWith("timeout");
  surface.dispose();
});

it("checks an allocation once and rejects an incomplete surface on resize", () => {
  const { gl, surface, submit, step } = driver();
  gl.clientWaitSync.mockReturnValue(gl.ALREADY_SIGNALED);
  submit();
  step();
  submit();
  step();
  expect(gl.checkFramebufferStatus).toHaveBeenCalledOnce();
  gl.checkFramebufferStatus.mockReturnValue(0);
  expect(() => surface.begin(410, 205, viewport(410, 205))).toThrow("No complete cockpit framebuffer");
  expect(gl.checkFramebufferStatus).toHaveBeenCalledTimes(2);
  surface.dispose();
});

it("treats an error while checking the GPU as an unavailable view", () => {
  const { step, gl, surface, done, failed, queued, submit } = driver(0);
  gl.clientWaitSync.mockImplementationOnce(() => { throw new Error("lost"); });
  expect(submit().samples).toBe(0);
  step();
  expect(failed).toHaveBeenCalledOnce();
  expect(failed).toHaveBeenCalledWith("sync");
  expect(done).not.toHaveBeenCalled();
  expect(queued.size).toBe(0);
  gl.fenceSync.mockReturnValue(null);
  expect(submit).toThrow("Scene sync unavailable");
  surface.dispose();
});

it("preserves resolution, drops multisampling on a slow turn and restores it after a pause or recovery", () => {
  const { step, gl, surface, submit } = driver(2);
  gl.clientWaitSync.mockReturnValue(gl.ALREADY_SIGNALED);
  expect(submit().samples).toBe(2);
  step(130);
  surface.present(401, 205);
  expect(submit()).toMatchObject({ samples: 0, width: 601, height: 307 });
  step(120);
  surface.present(401, 205);
  step(401);
  expect(submit().samples).toBe(2);
  step(130);
  surface.present(401, 205);
  for (let i = 0; i < 45; i++) {
    expect(submit().samples).toBe(0);
    step();
    surface.present(401, 205);
  }
  expect(submit().samples).toBe(2);
  surface.dispose();
});

it("keeps paused inspections sharp and preserves the live frame budget", () => {
  const { step, gl, surface, submit } = driver();
  gl.clientWaitSync.mockReturnValue(gl.ALREADY_SIGNALED);
  for (const [inspect, samples] of [[false, 4], [false, 0], [true, 4], [true, 4], [false, 0]] as const) {
    expect(submit(inspect).samples).toBe(samples);
    step(150);
    surface.present(401, 205);
  }
  surface.dispose();
});

it("a completed but discarded hidden draw cannot lower the next visible frame's quality", () => {
  const { step, page, gl, surface, submit, done } = driver();
  gl.clientWaitSync.mockReturnValue(gl.ALREADY_SIGNALED);
  submit();
  page.hidden = true;
  step(8000);
  expect(done).toHaveBeenCalledOnce();
  page.hidden = false;
  expect(submit().samples).toBe(4);
  surface.dispose();
});
