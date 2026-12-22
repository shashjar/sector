import { useState } from "react";
import { listAircraft, loadAircraft, type AircraftSummary } from "@/lib/practice/aircraftStore";
import { planGaps, roles, rules, studyAircraft, times, type Plan, type StudyAircraft } from "@/lib/practice/readiness";
import { card, hint, input, kicker, note, primary, secondary } from "./styles";

function Select<T extends string>({ label, options, value, change }: {
  label: string;
  options: Record<T, string>;
  value: T;
  change: (key: T) => void;
}) {
  return (
    <label className="block min-w-0 text-sm">
      {label}
      <select className={input} value={value} onChange={event => change(event.target.value as T)}>
        {(Object.keys(options) as T[]).map(key => <option key={key} value={key}>{options[key]}</option>)}
      </select>
    </label>
  );
}

function ChooseProfile({ select, setBusy }: {
  select: (saved: StudyAircraft) => void;
  setBusy: (busy: boolean) => void;
}) {
  const [entries, setEntries] = useState<AircraftSummary[] | null>(null);
  const [error, setError] = useState("");

  async function read(item?: AircraftSummary) {
    setBusy(true);
    setError("");
    try {
      if (item) {
        const { profile, stamp } = await loadAircraft(item.id);
        if (stamp.version !== item.version) throw new Error("Changed");
        select(studyAircraft(profile));
      } else {
        const library = await listAircraft();
        setEntries(library.entries);
        if (library.unreadable) setError("Some profiles couldn’t be read. You can enter an airplane instead.");
      }
    } catch {
      setEntries(null);
      setError("Profiles are unavailable or have changed. Try again or enter an airplane.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {entries ? (
        <div className="space-y-2">
          <p className={hint}>{entries.length ? "Choose a local study copy." : "No saved profiles in this browser."}</p>
          <div className="grid max-h-52 gap-2 overflow-y-auto">
            {entries.map(item => (
              <button type="button" key={item.id} onClick={() => read(item)} className={`${secondary} justify-start text-left`}>
                {[item.identifier, item.model].filter(Boolean).join(" · ")}
              </button>
            ))}
          </div>
          <button type="button" className="min-h-10 cursor-pointer px-1 text-sm text-text-dim"
            onClick={() => { setEntries(null); setError(""); }}>Close list</button>
        </div>
      ) : (
        <button type="button" className={secondary} onClick={() => read()}>Choose saved aircraft</button>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-accent-bright">{error}</p>}
    </div>
  );
}

export function Setup({ plan, change, start }: {
  plan: Plan;
  change: (next: Plan) => void;
  start: () => void;
}) {
  const [showGaps, setShowGaps] = useState(false);
  const [busy, setBusy] = useState(false);
  const gaps = planGaps(plan);
  const { saved } = plan;

  return (
    <form autoComplete="off" onSubmit={event => {
      event.preventDefault();
      if (busy) return;
      if (gaps.length) setShowGaps(true);
      else start();
    }}>
      <p className={kicker}>U.S. study · Parts 61 and 91</p>
      <h1 className="mt-2 text-3xl font-medium tracking-tight text-[#edf3f8] sm:text-4xl">Readiness quiz</h1>
      <p className={`mt-2 max-w-2xl ${note}`}>
        Practice six decisions about your flight. Pick the strongest evidence, compare your reasoning with official references and collect questions for your instructor.
      </p>
      <fieldset disabled={busy} className="mt-6 grid min-w-0 items-start gap-4 md:grid-cols-2 md:gap-6">
        <section className={`${card} grid gap-4`}>
          <h2 className="font-medium">Your airplane</h2>
          {saved ? (
            <>
              <div className="rounded-lg border border-border-strong bg-bg p-3">
                <p className={kicker}>Study copy</p>
                <h3 className="mt-2 font-mono">{saved.name}</h3>
                <p className={`mt-2 ${hint}`}>{saved.flags} profile flags · Check the original aircraft documents. This copy won’t update automatically.</p>
              </div>
              <button className={`${secondary} justify-self-start`} type="button"
                onClick={() => change({ ...plan, saved: null, equipment: "" })}>Change airplane</button>
            </>
          ) : (
            <>
              <label className="min-w-0 text-sm">
                Aircraft type or identifier
                <input className={input} autoCorrect="off" maxLength={120} value={plan.aircraft}
                  onChange={event => change({ ...plan, aircraft: event.target.value })} />
              </label>
              <ChooseProfile setBusy={setBusy} select={saved => change({ ...plan, saved, equipment: "" })} />
              {busy && <p role="status" className={hint}>Reading saved aircraft…</p>}
            </>
          )}
          <label className="min-w-0 border-t border-border pt-4 text-sm">
            Equipment to discuss (optional)
            <input className={input} maxLength={160} value={plan.equipment} onChange={event => change({ ...plan, equipment: event.target.value })} />
          </label>
          {!!saved?.equipment.length && (
            <label className="min-w-0 text-sm">
              Use a name from your profile
              <select className={input} value={saved.equipment.includes(plan.equipment) ? plan.equipment : ""}
                onChange={event => change({ ...plan, equipment: event.target.value })}>
                <option value="">Choose an item…</option>
                {saved.equipment.map(label => <option key={label} value={label}>{label}</option>)}
              </select>
            </label>
          )}
          <p className={hint}>The quiz imagines a fault. This exercise never changes your saved aircraft or checks equipment status.</p>
        </section>
        <section className={`${card} grid gap-4`}>
          <h2 className="font-medium">Planned flight</h2>
          <label className="min-w-0 text-sm">
            Route or lesson
            <input className={input} maxLength={160} value={plan.flight} onChange={event => change({ ...plan, flight: event.target.value })} />
          </label>
          <Select label="Your role" value={plan.role} options={roles} change={role => change({ ...plan, role })} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Flight rules" value={plan.rules} options={rules} change={rules => change({ ...plan, rules })} />
            <Select label="Timing" value={plan.time} options={times} change={time => change({ ...plan, time })} />
          </div>
          <label className="min-w-0 text-sm">
            Weather or schedule pressure (optional)
            <textarea className={input} rows={2} maxLength={240} value={plan.conditions}
              onChange={event => change({ ...plan, conditions: event.target.value })} />
          </label>
        </section>
      </fieldset>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-lg">
          {showGaps && !!gaps.length && <p role="alert" className="mb-2 text-sm text-accent-bright">Enter {gaps.join(" and ")} to start.</p>}
          <p className={hint}>Answers and notes stay in this tab. Leave out personal medical details. Reloading clears the exercise.</p>
        </div>
        <button className={primary} disabled={busy}>Start quiz →</button>
      </div>
    </form>
  );
}
