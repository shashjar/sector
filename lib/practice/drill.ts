export const drillSeconds = 5 * 60;

// Accumulate visible, unpaused intervals using monotonic time. Browser timers
// only refresh the display and may fire late, especially on a busy device.
export function createDrill(phase: string, now = () => performance.now()) {
  let left = drillSeconds * 1000;
  let started: number | null = null;
  function remaining(at = now()) {
    return started === null ? left : Math.max(0, left - (at - started));
  }
  return {
    phase,
    remaining,
    setRunning(run: boolean) {
      const at = now();
      left = remaining(at);
      started = run && left ? at : null;
    },
  };
}

export type Drill = ReturnType<typeof createDrill>;
