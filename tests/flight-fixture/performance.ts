import { expect, type CDPSession, type Page } from "@playwright/test";

export function distribution(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (p: number) => sorted.length ? Math.round(sorted[Math.ceil(p * sorted.length) - 1] * 10) / 10 : null;
  return { n: sorted.length, p50: at(.5), p95: at(.95), p99: at(.99), max: at(1) };
}

type Resources = {
  started: number; live: number; pending: number; peak: number; submitted: number; presented: number;
  frames: number; last: number; driver: string; resolved: number;
};
declare global {
  interface Window {
    flightMeter: { read(): Resources; now(): number; delay: number; permits: number; watch(): void };
  }
}

// Loaded only in the Playwright page. Count default framebuffer draws
// separately from offscreen submissions. Do not retain retired canvases.
export async function instrument(page: Page, cost?: number) {
  await page.addInitScript(drawCost => {
    // Controlled comparison only. This synthetic clock is read by the
    // presenter, never by the lesson, Chromium's driver or the wall test.
    let stamp = 0;
    if (drawCost !== undefined) Object.defineProperty(document.timeline, "currentTime", { get: () => stamp });
    const now = performance.now.bind(performance);
    const state = {
      started: 0, live: 0, pending: 0, peak: 0, submitted: 0, presented: 0,
      frames: 0, last: 0, driver: "", resolved: 0,
    };
    const meter = window.flightMeter = { read: () => ({ ...state }), now, delay: 0, permits: Infinity, watch };
    const gl = WebGL2RenderingContext.prototype;
    const drawing = new WeakSet<WebGL2RenderingContext>();
    const create = gl.fenceSync, dispose = gl.deleteSync, check = gl.clientWaitSync;
    const active = new WeakMap<WebGLSync, number>();
    const contexts = new WeakSet<WebGL2RenderingContext>();
    const resolved = new WeakSet<WebGL2RenderingContext>();
    const blit = gl.blitFramebuffer;
    gl.blitFramebuffer = function (...args) {
      resolved.add(this);
      blit.apply(this, args);
    };
    gl.fenceSync = function (...args) {
      const fence = create.apply(this, args);
      if (fence) {
        if (!contexts.has(this)) {
          contexts.add(this);
          state.started++;
          state.live++;
          this.canvas.addEventListener("webglcontextlost", () => { state.live--; }, { once: true });
          const ext = this.getExtension("WEBGL_debug_renderer_info");
          const name = ext && this.getParameter(ext.UNMASKED_RENDERER_WEBGL);
          state.driver = /swiftshader/i.test(name) ? "SwiftShader" : /llvmpipe/i.test(name) ? "llvmpipe" : "other";
        }
        active.set(fence, now());
        state.submitted++;
        if (resolved.delete(this)) state.resolved++;
        state.peak = Math.max(state.peak, ++state.pending);
      }
      return fence;
    };
    gl.deleteSync = function (fence) {
      if (fence && active.delete(fence)) state.pending--;
      return dispose.call(this, fence);
    };
    gl.clientWaitSync = function (token, flags, timeout) {
      const status = check.call(this, token, flags, timeout);
      const when = active.get(token);
      if (status === this.CONDITION_SATISFIED || status === this.ALREADY_SIGNALED) {
        if (!meter.permits || (when !== undefined && now() - when < meter.delay)) return this.TIMEOUT_EXPIRED;
        meter.permits--;
        if (drawCost !== undefined) stamp += drawCost;
      }
      return status;
    };
    const bind = gl.bindFramebuffer;
    gl.bindFramebuffer = function (target, buffer) {
      if (target !== this.READ_FRAMEBUFFER) {
        if (buffer) drawing.add(this);
        else drawing.delete(this);
      }
      return bind.call(this, target, buffer);
    };
    const draw = gl.drawElements;
    gl.drawElements = function (...args) {
      draw.apply(this, args);
      if (contexts.has(this) && !drawing.has(this)) {
        state.presented++;
        state.last = now();
      }
    };
    // Start watching after any controlled frame clock is installed.
    function watch() {
      const schedule = requestAnimationFrame.bind(window), cancel = cancelAnimationFrame.bind(window);
      const pending = new Set<number>();
      window.requestAnimationFrame = cb => {
        const id = schedule(t => { pending.delete(id); cb(t); });
        pending.add(id);
        return id;
      };
      window.cancelAnimationFrame = id => {
        pending.delete(id);
        cancel(id);
      };
      meter.read = () => ({ ...state, frames: pending.size });
    }
  }, cost);
}

export async function memory(cdp: CDPSession) {
  await cdp.send("HeapProfiler.collectGarbage");
  const { usedSize, backingStorageSize } = await cdp.send("Runtime.getHeapUsage");
  const { nodes, jsEventListeners: listeners, documents } = await cdp.send("Memory.getDOMCounters");
  const mib = (n: number) => Math.round(n / 104857.6) / 10;
  return { heap: mib(usedSize), backing: mib(backingStorageSize), nodes, listeners, documents };
}

export const resources = (page: Page) => page.evaluate(() => window.flightMeter.read());
export const seated = (page: Page) => page.getByRole("region", { name: "Trainer A cockpit" }).locator("canvas");
export async function readySeat(page: Page) {
  await expect(seated(page)).toHaveAttribute("aria-busy", "false", { timeout: 35_000 });
}

// Use unmodified wall time. The simulator owns the clock and its lag stop.
export async function wall(page: Page, span: number, parked: boolean) {
  return page.evaluate(async ({ span, parked }) => {
    const { now, read } = window.flightMeter;
    const toggle = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("header button")]
      .find(b => b.textContent?.trim() === label);
    const seat = document.querySelector<HTMLCanvasElement>('[aria-label="Trainer A cockpit"] canvas')!;
    const keys = ["Throttle 10%", "Throttle idle"].map(name =>
      document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!);
    const frames: number[] = [], fresh: number[] = [], responses: number[] = [], controls: number[] = [];
    let issued = -1, selected = -1, key = 0, lastImage = 0;
    const monitor = new MutationObserver(() => {
      if (issued >= 0 && selected < 0 && keys[key].getAttribute("aria-pressed") === "true") selected = now();
    });
    if (parked) for (const button of keys) monitor.observe(button, { attributeFilter: ["aria-pressed"] });
    const started = now();
    toggle("Resume")!.click();
    let previous = started, next = started + 500;
    while (true) {
      await new Promise(requestAnimationFrame);
      const current = now();
      frames.push(current - previous);
      previous = current;
      const { last } = read();
      if (last > started && last !== lastImage) {
        if (lastImage) fresh.push(last - lastImage);
        lastImage = last;
      }
      if (issued >= 0 && selected >= 0) {
        if (responses.length === controls.length) responses.push(current - issued);
        if (last > selected && seat.getAttribute("aria-busy") === "false") {
          controls.push(last - issued);
          issued = -1;
          key = 1 - key;
        }
      }
      const pause = toggle("Pause");
      if (!pause || current - started >= span) {
        const elapsed = now() - started;
        monitor.disconnect();
        pause?.click();
        return { elapsed, interrupted: !pause, frames, fresh, responses, controls, outstanding: issued >= 0 };
      }
      if (parked && issued < 0 && current >= next && current < started + span - 500) {
        selected = -1;
        issued = now();
        keys[key].click();
        next = issued + 500;
      }
    }
  }, { span, parked });
}

// Inspect the browser's composited screenshot, independent of any text
// descriptor. A perfectly named sign could still have lost its pavement.
export function countPixels(page: Page, png: Buffer) {
  return page.evaluate(async bytes => {
    const image = new Image();
    image.src = "data:image/png;base64," + bytes;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 880;
    canvas.height = 500;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const counts = { red: 0, white: 0, yellow: 0, asphalt: 0, active: 0, standby: 0 };
    for (let i = 0; i < data.length; i += 4) {
      const x = (i / 4) % canvas.width, y = Math.floor(i / 4 / canvas.width);
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (x >= 390 && x < 480 && y >= 242 && y < 267) {
        if (r > 150 && g < 90 && b < 90) counts.red++;
        if (r > 210 && g > 210 && b > 210) counts.white++;
      }
      if (x > 770 && y > 300 && y < 440 && r > 150 && g > 115 && b < 110) counts.yellow++;
      if (x > 560 && x < 740 && y > 300 && y < 410 && g < 145 && Math.abs(b - r) < 32) counts.asphalt++;
      if (y < 260 && y > 165 && x > 226 && x < 333 && g > 170 && g > r + 20 && g > b + 20) counts.active++;
      if (y < 222 && y > 158 && x > 341 && x < 447 && r > 180 && g > 118 && b < 145) counts.standby++;
    }
    return counts;
  }, png.toString("base64"));
}
