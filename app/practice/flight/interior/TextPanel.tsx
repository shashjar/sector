import { instrumentLayout, readInstrument, stackLayout } from "@/lib/practice/flight/interior/panel";
import { controlReadings, type SeatSnapshot } from "@/lib/practice/flight/interior/seat";

function Readings({ title, rows }: { title: string; rows: readonly (readonly [string, string])[] }) {
  return (
    <section>
      <h3 className="pb-2 font-medium text-text">{title}</h3>
      <dl className="divide-y divide-border border-y border-border text-sm">
        {rows.map(([name, value]) => (
          <div key={name} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2">
            <dt className="text-text-dim">{name}</dt>
            <dd className="min-w-0 wrap-anywhere tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function TextPanel({ seat }: { seat: SeatSnapshot }) {
  return (
    <section className="mx-auto max-w-6xl space-y-4 p-4" aria-label="Text panel">
      <p className="text-sm text-text-dim">
        These are the current indications and control positions. Reading them here leaves reach, sight recognition and handling untested.
      </p>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Readings title="Flight and engine" rows={instrumentLayout.map(({ id, label }) => [label, readInstrument(id, seat.indications)])} />
        <Readings title="Radio and navigation" rows={stackLayout.map(({ id, label }) => [label, readInstrument(id, seat.indications)])} />
        <Readings title="Physical controls" rows={controlReadings(seat.controls)} />
      </div>
    </section>
  );
}
