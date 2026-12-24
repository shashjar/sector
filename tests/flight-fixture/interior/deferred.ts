export async function waitFor(until: () => boolean) {
  while (!until()) await new Promise(requestAnimationFrame);
}

// Defer the fence result, never the test clock or the WebGL draw itself.
export function deferred(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false })!;
  const check = gl.clientWaitSync.bind(gl);
  let defer = false, polling = false, done = 0;
  gl.clientWaitSync = (...args) => {
    if (defer) {
      polling = true;
      return gl.TIMEOUT_EXPIRED;
    }
    const status = check(...args);
    if (status !== gl.TIMEOUT_EXPIRED) done++;
    return status;
  };
  return {
    async hold(show: () => void) {
      polling = false;
      defer = true;
      show();
      await waitFor(() => polling);
    },
    release() { defer = false; },
    async complete() {
      const before = done;
      defer = false;
      await waitFor(() => done > before);
    },
  };
}
