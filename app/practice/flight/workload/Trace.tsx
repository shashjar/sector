import type { Comparison } from "@/lib/practice/flight/arrivalPrep";
import { exactClock as time } from "../FlightRoom";
import styles from "./trace.module.css";

type Strip = { attemptNumber: number; comparison: Comparison };

// Plot only full lines. Receiving an interrupted line does not establish
// which parts of its airtime were audible. Put fragments in the sequence.
function Tracks({ attemptNumber, comparison: c, scale }: Strip & { scale: number }) {
  function range(start: number, end: number) {
    return { left: (start - 1) * 100 / scale + "%", width: (end - start + 1) * 100 / scale + "%" };
  }
  const { coverage, through, weather, periods, copies } = c.work;
  const marker = (tick: number) => ({ left: tick * 100 / scale + "%" });
  return <div className={styles.pair}>
    <span className="font-medium">Try {attemptNumber}</span>
    <div className={styles.plot}>
      <div>
        {coverage && <i className={styles.range} style={range(coverage, through)} />}
        {weather.map(s => s.status === "received" && <i className={styles.line} key={s.start} style={range(s.start, s.end)} />)}
      </div>
      <div>
        {periods.map(p => <i className={styles[p.kind]} key={p.kind} style={range(p.start, p.end)} />)}
      </div>
      {c.current.tick > 0 && <i className={styles.issue} style={marker(c.current.tick)} />}
      {copies.map(({ tick, deferred }) => <i key={tick} style={marker(tick)} className={deferred ? styles.defer : styles.save} />)}
      <i className={styles.end} style={marker(c.tick)} />
    </div>
  </div>;
}

export function Trace({ entry, other }: { entry: Strip; other?: Strip }) {
  const scale = Math.max(entry.comparison.tick, other?.comparison.tick ?? 0, 1);
  if (scale < 2) return null;
  const rows = other ? [entry.comparison, other.comparison] : [entry.comparison];
  const shows = (kind: "traffic" | "handoff") => rows.some(c => c.work.periods.some(p => p.kind === kind));
  return <figure aria-hidden="true" className="space-y-1 py-1 text-xs">
    <div className={styles.pair}><span>Elapsed</span>
      <div className="flex flex-wrap justify-between gap-x-2 font-mono tabular-nums text-text-dim">
        <span>00:00</span><span>{time(scale)}</span>
      </div>
    </div>
    {other && <Tracks {...other} scale={scale} />}
    <Tracks {...entry} scale={scale} />
    <figcaption className={styles.key}>
      {rows.some(c => c.firstReceived) && <span><i className={styles.line} />Whole ATIS lines</span>}
      {rows.some(c => c.work.coverage) && <span><i className={styles.range} />In range</span>}
      {shows("traffic") && <span><i className={styles.traffic} />Traffic watch</span>}
      {shows("handoff") && <span><i className={styles.handoff} />Handoff open</span>}
      {rows.some(c => c.current.tick) && <span><i className={styles.issue} />New ATIS</span>}
      {rows.some(c => c.work.copies.some(p => !p.deferred)) && <span><i className={styles.save} />Saved</span>}
      {rows.some(c => c.work.deferrals.length) && <span><i className={styles.defer} />Deferred</span>}
    </figcaption>
  </figure>;
}
