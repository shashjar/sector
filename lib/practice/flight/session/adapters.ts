// These observers cannot submit commands or schedule work on the simulation
// clock. The host projects exactly what the optional adapter is allowed to see.
import type { Sample } from ".";

export type Period = Readonly<{ run: string; branch: number; signal: AbortSignal }>;
export type Listener<T> = {
  read: (value: T, tick: number) => void;
  dispose: () => void;
};

type Read<W> = (sample: Sample<W>) => void;
const attach = Symbol("attach");
type Adapter<W> = { [attach]: (period: Period) => Read<W> };
export type Adapters<W> = Partial<Record<"voice" | "variant", Adapter<W>>>;

async function release(listener?: Pick<Listener<unknown>, "dispose">) {
  try { await listener?.dispose(); }
  catch { /* Optional cleanup cannot prevent the other slot from closing. */ }
}

/** One lease per running interval, not per render. A delayed registration
 * gets only future samples. Its disposer still runs if the lease has ended. */
export function adapter<W, T>(
  select: (world: W) => T,
  open: (period: Period) => Listener<T> | Promise<Listener<T>>,
): Adapter<W> {
  return {
    [attach]({ run, branch, signal }) {
      const owner = new AbortController();
      let listener: Listener<T> | undefined;
      function close() {
        const old = listener;
        listener = undefined;
        owner.abort();
        void release(old);
      }
      function accept(next: Listener<T>) {
        if (owner.signal.aborted) void release(next);
        else listener = next;
      }
      signal.addEventListener("abort", close, { once: true });
      try {
        const next = open({ run, branch, signal: owner.signal });
        if ("then" in next) void next.then(accept, close);
        else accept(next);
      } catch { close(); }
      return ({ world, tick }) => {
        if (!listener) return;
        try {
          // A callback typed as void may still start async work. Never wait
          // on it or let its rejection escape into a later interval.
          const copy = structuredClone(select(world));
          if (!listener) return;
          const pending: unknown = listener.read(copy, tick);
          if (pending !== undefined) void Promise.resolve(pending).catch(close);
        } catch { close(); }
      };
    },
  };
}

export function connectAdapters<W>(slots: Adapters<W> | undefined, period: Period) {
  if (period.signal.aborted || !slots?.variant && !slots?.voice) return;
  const watch = slots.variant?.[attach](period);
  if (period.signal.aborted) return;
  const listen = slots.voice?.[attach](period);
  return (samples: Sample<W>[]) => {
    for (const sample of samples) {
      if (period.signal.aborted) return;
      watch?.(sample);
      listen?.(sample);
    }
  };
}
