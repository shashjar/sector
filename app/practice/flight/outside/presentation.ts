import {
  Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, SRGBColorSpace, WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import { renderBudget } from "@/lib/practice/flight/renderBudget";
import type { Viewport } from "@/lib/practice/flight/projection";

// A slow driver can block the browser compositor until every draw on the
// page canvas finishes. Render the scene offscreen. Only touch that canvas
// when the GPU has finished, with one image waiting at most.
export function presentation(renderer: WebGLRenderer, gl: WebGL2RenderingContext) {
  const quality = Math.min(4, renderer.capabilities.maxSamples);
  const target = new WebGLRenderTarget(1, 1, { colorSpace: SRGBColorSpace, samples: quality, resolveDepthBuffer: false });
  const material = new MeshBasicMaterial({
    map: target.texture, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const screen = new Mesh(new PlaneGeometry(2, 2), material);
  const lens = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
  lens.position.z = 1;
  // Measure compositor opportunities independently of the flight clock.
  // In particular, multiple steps in a replay frame cannot age a fence.
  const stamp = () => Number(document.timeline?.currentTime ?? performance.now());
  let fence: WebGLSync | null = null;
  let poll: number | undefined;
  const budget = renderBudget();
  let started = 0, inspecting = false, checked = false, shown = false;
  const ratio = renderer.getPixelRatio();

  function cancel() {
    if (poll !== undefined) cancelAnimationFrame(poll);
    poll = undefined;
    if (fence) gl.deleteSync(fence);
    fence = null;
  }

  return {
    begin(w: number, h: number, area: Viewport, inspect = false) {
      // Preserve resolution and native legend pixels at every level.
      started = stamp();
      inspecting = inspect;
      const finish = budget.begin(started, inspect);
      const samples = finish === "economy" ? 0 : quality;
      if (target.samples !== samples) {
        target.dispose();
        target.samples = samples;
        checked = false;
      }
      const width = Math.floor(w * ratio), height = Math.floor(h * ratio);
      const resize = width !== target.width || height !== target.height;
      target.setSize(width, height);
      target.viewport.set(area.left, area.top, area.width, area.height).multiplyScalar(ratio).round();
      renderer.setRenderTarget(target);
      // A signalled fence says nothing about allocation success. Check
      // the framebuffer only on creation, never on a steady draw.
      if (!checked || resize) {
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          throw new Error("No complete cockpit framebuffer");
        }
        checked = true;
      }
      return finish;
    },
    submit(done: () => void, failed: (cause: "timeout" | "sync") => void) {
      renderer.setRenderTarget(null);
      const token = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!token) throw new Error("Scene sync unavailable");
      fence = token;
      gl.flush();
      // WebGL cannot signal until control returns to the event loop.
      // Never busy-wait, even across a hidden tab or driver loss.
      // Shader compilation can delay the first picture. Once any image
      // has been presented, even an idle restart uses the shorter budget.
      const timeout = shown ? 2500 : 6000;
      let elapsed = 0, previous = started;
      const check = () => {
        if (token !== fence) return;
        let status: number;
        try {
          status = gl.clientWaitSync(token, 0, 0);
        } catch {
          status = gl.WAIT_FAILED;
        }
        const now = stamp();
        if (!document.hidden) elapsed += Math.max(0, Math.min(100, now - previous));
        previous = now;
        if (status === gl.TIMEOUT_EXPIRED && elapsed < timeout) {
          poll = requestAnimationFrame(check);
          return;
        }
        cancel();
        if (status === gl.CONDITION_SATISFIED || status === gl.ALREADY_SIGNALED) done();
        else failed(status === gl.TIMEOUT_EXPIRED ? "timeout" : "sync");
      };
      poll = requestAnimationFrame(check);
    },
    present(w: number, h: number, superseded = false) {
      const canvas = renderer.domElement;
      if (canvas.width !== target.width || canvas.height !== target.height) renderer.setSize(w, h, false);
      // WebGLRenderer floors the drawing size but rounds the viewport.
      // Use exactly one texel per output pixel, even at fractional DPR.
      renderer.setViewport(0, 0, target.width / ratio, target.height / ratio);
      renderer.render(screen, lens);
      shown = true;
      return budget.complete(started, stamp(), inspecting, superseded);
    },
    // Superseded on the same visible surface. Count the completed draw
    // without copying it to the canvas or spending first-load allowance.
    discard(paused: boolean) {
      return budget.complete(started, stamp(), inspecting || paused, true);
    },
    cancel,
    dispose() {
      cancel();
      screen.geometry.dispose();
      material.dispose();
      target.dispose();
    },
  };
}
