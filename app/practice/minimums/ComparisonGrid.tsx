import { formatReading, measures, type ComparisonRow, type Measure, type Inputs } from "@/lib/practice/minimums";

const grid = "grid-cols-3 items-start gap-x-2 gap-y-2 sm:grid-cols-[1.1fr_1fr_1fr_1fr] sm:gap-x-4";
const columns = { scenario: "Scenario", personal: "My limit", instructor: "Instructor" };
export type Column = keyof typeof columns;
type Editor = {
  entries: Record<Column, Inputs>;
  change: (column: Column, key: Measure, value: string) => void;
};

function Value({ column, row, editor }: {
  column: Column;
  row: ComparisonRow;
  editor?: Editor;
}) {
  const { key } = row;
  const measure = measures[key];
  const reading = column === "scenario" ? row.observed : row[column].limit;
  const result = column === "scenario" ? null : row[column].result;
  const statusId = column + "-" + key;
  const invalid = reading.kind === "invalid";
  const conflict = row.observed.kind === "conflict";
  const outside = result?.kind === "outside";
  const attention = outside || conflict || result?.kind === "at" || invalid;
  const description = [statusId, invalid && key + "-error", conflict && "wind-conflict"].filter(Boolean).join(" ");
  const label = <span className="mb-1 block text-xs text-text-dim sm:sr-only">{columns[column]}</span>;
  const formatted = formatReading(key, reading);
  return (
    <div className="min-w-0">
      {editor ? (
        <label className="block">
          {label}
          <input type="text" inputMode={key === "ceiling" ? "numeric" : "decimal"} autoComplete="off" spellCheck={false}
            aria-label={columns[column] + " " + measure.label.toLowerCase() + " (" + measure.unit + ")"}
            aria-invalid={invalid || reading.kind === "conflict"} aria-describedby={description}
            value={editor.entries[column][key]} onChange={(event) => editor.change(column, key, event.target.value)} placeholder="—"
            className={`tnum min-h-11 w-full min-w-0 rounded-lg border bg-bg px-2 py-2 text-base placeholder:text-text-faint sm:px-3 ${invalid || reading.kind === "conflict" ? "border-accent" : "border-border-strong"} ${column === "scenario" ? "text-[#92e6eb]" : ""}`} />
        </label>
      ) : (
        <p className={`tnum text-sm wrap-anywhere ${column === "scenario" ? "text-[#92e6eb]" : ""}`}>{label}{formatted}</p>
      )}
      {(editor || result) && (
        <p id={statusId} className={`mt-1.5 text-xs leading-snug wrap-anywhere ${attention ? "text-accent-bright" : "text-text-dim"}`}>
          {outside && <strong className="block font-medium">Outside</strong>}
          {result?.detail ?? formatted}
        </p>
      )}
    </div>
  );
}

export function ComparisonGrid({ rows, editor }: {
  rows: ComparisonRow[];
  editor?: Editor;
}) {
  return (
    <section aria-label="Compare limits" className="min-w-0 rounded-xl border border-border-strong bg-surface">
      {editor && (
        <div className="border-b border-border p-4 sm:px-5">
          <h2 className="text-lg font-medium tracking-tight text-[#edf3f8]">Your limits</h2>
          <p className="mt-1 text-sm leading-relaxed text-text-dim">
            Use the limits you and your instructor set in advance. Leave unknowns blank. Your limits carry across scenarios.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-text-dim">
            Use whole feet above ground, statute miles and knots. Include gusts in both wind values. Use a crosswind component for the same runway and period.
          </p>
        </div>
      )}
      <div className={grid + " hidden border-b border-border px-5 py-3 text-xs text-text-dim sm:grid"} aria-hidden="true">
        <span>Measure</span><span className="text-[#92e6eb]">Scenario</span><span>My limit</span><span>Instructor</span>
      </div>
      {rows.map((row) => {
        const { key } = row;
        const { label, direction, unit } = measures[key];
        const invalid = [row.observed, row.personal.limit, row.instructor.limit].some((entry) => entry.kind === "invalid");
        return (
          <fieldset key={key} className="min-w-0 border-b border-border px-3 py-4 last:border-none sm:px-5">
            <legend className="sr-only">{label} in {unit}</legend>
            <div className={"grid " + grid}>
              <div className="col-span-3 flex flex-wrap items-baseline justify-between gap-x-2 sm:col-span-1 sm:block sm:pt-1">
                <h3 className="text-sm font-medium">{label}</h3>
                <p className="text-xs text-text-dim sm:mt-1">{direction === "minimum" ? "Min" : "Max"} · {unit}</p>
              </div>
              {(Object.keys(columns) as Column[]).map((column) => (
                <Value key={column} column={column} row={row} editor={editor} />
              ))}
            </div>
            {editor && invalid && (
              <p id={key + "-error"} className="mt-2 text-xs leading-relaxed text-accent-bright">
                {key === "ceiling" ? "Use whole feet without commas or units."
                  : key === "visibility" ? "Use a nonnegative number of miles, such as 1.5 or 1 1/2. Leave uncertain or open-ended reports blank."
                    : "Use a nonnegative number of knots without units."}
                {" "}Enter up to six whole digits{key === "ceiling" ? "." : " and three decimal places."}
              </p>
            )}
            {key === "wind" && row.observed.kind === "conflict" && (
              <p role="alert" id="wind-conflict" className="mt-2 text-xs leading-relaxed text-accent-bright">
                Peak crosswind can’t exceed peak wind over the same period. Verify both scenario values.
              </p>
            )}
          </fieldset>
        );
      })}
    </section>
  );
}
