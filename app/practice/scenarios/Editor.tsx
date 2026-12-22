import { useRef } from "react";
import { duplicateChoice, limits, maxBranches, newBranch, type Branch, type Scenario } from "@/lib/practice/scenarios";
import { card, field, hint, label, quiet, secondary, title } from "./styles";

type Field = keyof typeof limits;
const fields: Record<Field, { name: string; placeholder: string; rows: number }> = {
  title: { name: "Scenario title", placeholder: "A stop on the coast", rows: 1 },
  briefing: { name: "Opening brief", placeholder: "Where are you? Who’s with you? What are you trying to accomplish?", rows: 4 },
  event: { name: "Hidden event", placeholder: "What changes? Give the learner enough clues to notice a risk.", rows: 3 },
  decision: { name: "Decision point", placeholder: "What will you ask the learner to decide now?", rows: 3 },
  choice: { name: "Choice", placeholder: "One plan the learner could defend", rows: 2 },
  outcome: { name: "What happens next", placeholder: "A plausible consequence, trade-off or new fact", rows: 3 },
  followUp: { name: "Follow-up question", placeholder: "How might that change the plan?", rows: 2 },
};

const opening = ["title", "briefing"] as const;
const hidden = ["event", "decision"] as const;
const path = ["choice", "outcome", "followUp"] as const;

export function nextField(draft: Scenario) {
  for (const key of [...opening, ...hidden]) {
    if (!draft[key].trim()) return "Complete “" + fields[key].name + "” to continue.";
  }
  for (const [index, branch] of draft.branches.entries()) {
    for (const key of path) {
      if (!branch[key].trim()) return "Complete “" + fields[key].name + "” in branch " + (index + 1) + ".";
    }
  }
  return duplicateChoice(draft) ? "Give each choice different wording." : "Check all fields before practicing or saving.";
}

function DraftField({ name, value, change }: { name: Field; value: string; change: (value: string) => void }) {
  const config = fields[name];
  const props = {
    value, required: true, maxLength: limits[name], autoComplete: "off", className: field, placeholder: config.placeholder,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change(event.target.value),
  };
  return (
    <label className="block min-w-0 text-sm font-medium">
      {config.name}
      {config.rows === 1 ? <input {...props} /> : <textarea {...props} rows={config.rows} />}
      {value.length === props.maxLength && <span aria-hidden="true" className="mt-1 block text-xs text-accent-bright">Character limit reached</span>}
    </label>
  );
}

export function Editor({ draft, change, remove }: {
  draft: Scenario;
  change: (scenario: Scenario) => void;
  remove: (index: number) => void;
}) {
  const last = useRef<HTMLFieldSetElement>(null);

  function edit(index: number, name: keyof Branch, value: string) {
    const branches = draft.branches.map((branch, at) => at === index ? { ...branch, [name]: value } : branch);
    change({ ...draft, branches });
  }

  return (
    <>
      <h1 className={title}>Write a scenario</h1>
      <p className={hint + " mt-2 max-w-2xl"}>
        Start with a fictional pre-departure decision. Leave distractions, fatigue and schedule pressures for the replay.
        Use a fresh title or version name to distinguish saved copies.
      </p>
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">
        <section className={card + " grid gap-4 lg:sticky lg:top-4"}>
          <h2 className={label}>The setup</h2>
          {opening.map((name) => (
            <DraftField key={name} name={name} value={draft[name]} change={(value) => change({ ...draft, [name]: value })} />
          ))}
          <p className="border-t border-border pt-3 text-xs leading-relaxed text-[#92e6eb]">
            The learner sees only the title and opening brief until they reveal the event.
          </p>
          {hidden.map((name) => (
            <DraftField key={name} name={name} value={draft[name]} change={(value) => change({ ...draft, [name]: value })} />
          ))}
        </section>
        <section className="grid min-w-0 gap-4">
          <div>
            <h2 className="text-lg font-medium">Branches</h2>
            <p className={hint + " mt-1"}>Write two to four distinct choices. Give each a plausible outcome and a question to discuss with an instructor.</p>
          </div>
          {draft.branches.map((branch, index) => (
            <fieldset key={index} ref={index === draft.branches.length - 1 ? last : undefined} className={card}>
              <legend className="sr-only">Branch {index + 1}</legend>
              <div className="mb-3 flex min-h-8 items-center justify-between">
                <span className={label} aria-hidden="true">Branch {index + 1}</span>
                {draft.branches.length > 2 && (
                  <button className={quiet} aria-label={"Remove branch " + (index + 1)} onClick={() => remove(index)}>Remove</button>
                )}
              </div>
              <div className="grid gap-3">
                {path.map((name) => (
                  <DraftField key={name} name={name} value={branch[name]} change={(value) => edit(index, name, value)} />
                ))}
              </div>
            </fieldset>
          ))}
          {draft.branches.length < maxBranches && (
            <button className={secondary} onClick={() => {
              change({ ...draft, branches: [...draft.branches, newBranch()] });
              requestAnimationFrame(() => last.current?.querySelector("textarea")?.focus());
            }}>Add branch</button>
          )}
        </section>
      </div>
    </>
  );
}
