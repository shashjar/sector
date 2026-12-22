import { useId } from "react";
import type { SavedScenario, Scenario } from "@/lib/practice/scenarios";
import { examples } from "@/lib/practice/scenarioExamples";
import { card, hint, label, primary, quiet, secondary, title } from "./styles";

export const versionDate = (item: SavedScenario) => new Date(item.savedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" });

type Actions = {
  practice: (scenario: Scenario, saved?: SavedScenario) => void;
  edit: (scenario: Scenario) => void;
  remove: (item: SavedScenario) => void;
};

function Preview({ scenario, saved, actions }: { scenario: Scenario; saved?: SavedScenario; actions: Actions }) {
  const heading = useId();
  return (
    <article className={card + " flex flex-col"} aria-labelledby={heading}>
      <p className="flex items-center gap-2 text-xs text-text-dim">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-5 w-5 shrink-0 text-[#92e6eb]" stroke="currentColor" strokeWidth="1.7">
          <path d="M5 12h13M9 12l6-7h3M9 12l6 7h3" />
          {[5, 12, 19].map(y => <circle key={y} cx="19" cy={y} r="1.8" fill="currentColor" />)}
        </svg>
        {saved ? <time dateTime={new Date(saved.savedAt).toISOString()}>{versionDate(saved)}</time> : scenario.branches.length + " branches"}
      </p>
      <h3 id={heading} className="mt-3 text-xl font-medium tracking-tight text-[#edf3f8] wrap-anywhere">{scenario.title}</h3>
      <p className={hint + " mt-2 line-clamp-4 wrap-anywhere"}>{scenario.briefing}</p>
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-4">
        <button aria-describedby={heading} className={secondary} onClick={() => actions.practice(scenario, saved)}>Practice</button>
        <button aria-describedby={heading} className={quiet} onClick={() => actions.edit(scenario)}>Adapt</button>
        {saved && <button aria-describedby={heading} className={quiet + " ml-auto"} onClick={() => actions.remove(saved)}>Delete</button>}
      </div>
    </article>
  );
}

export function Library({ items, actions, create }: { items: SavedScenario[]; actions: Actions; create: () => void }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className={title}>Judgment scenarios</h1>
          <p className={hint + " mt-2 max-w-xl"}>
            Reveal an unexpected event, make a choice and explain it. Then replay the same decision with one added pressure and compare your reasoning.
          </p>
        </div>
        <button className={primary} onClick={create}>Write a scenario</button>
      </div>
      <p className="mt-5 text-xs leading-relaxed text-text-dim">
        Practice hides the event. Adapt opens the full script for editing. Only explicitly saved scenarios stay in this browser. Decisions clear on exit.
      </p>
      {items.length > 0 && (
        <section className="mt-7">
          <h2 className={label}>Saved in this browser</h2>
          <div className="mt-3 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => <Preview key={item.id} saved={item} scenario={item.scenario} actions={actions} />)}
          </div>
        </section>
      )}
      <section className="mt-7">
        <h2 className={label}>Try a scenario</h2>
        <div className="mt-3 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {examples.map((scenario) => <Preview key={scenario.title} scenario={scenario} actions={actions} />)}
        </div>
      </section>
    </>
  );
}
