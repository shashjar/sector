import { useRef, useState } from "react";
import {
  sectionKeys, sections, standardsReminder, type Draft, type PlanFields, type Section,
} from "@/lib/practice/plan";
import { publications, topicSources } from "@/lib/practice/planTopics";
import styles from "./print.module.css";

const prompts: PlanFields = {
  title: "Name this lesson",
  objectives: "What do you want to improve?",
  prerequisites: "What should you complete or review first?",
  maneuvers: "List the activities you agreed on.",
  reading: "Add the assigned chapters, handouts or manual sections.",
  mistakes: "What should you watch for?",
  standards: "Add the criteria you agree on with your instructor.",
};

const hasNotes = (draft: Draft) => draft.source.some(line => line.trim());
const missing = "No original notes saved. Review the plan with your instructor.";

export function Worksheet({ draft, fields, change }: {
  draft: Draft;
  fields: PlanFields;
  change: (fields: PlanFields) => void;
}) {
  const sourced = hasNotes(draft);
  const original = useRef<HTMLDetailsElement>(null);
  const [highlight, setHighlight] = useState<number[]>([]);

  function showLines(lines: number[]) {
    if (!original.current) return;
    original.current.open = true;
    setHighlight(lines);
    const item = original.current.querySelector<HTMLElement>(`[data-line="${lines[0]}"]`);
    item?.focus({ preventScroll: true });
    item?.scrollIntoView({ block: "center" });
  }

  function field(key: Section) {
    const lines = draft.origins[key];
    const edited = fields[key] !== draft.fields[key];
    return (
      <div key={key} className="min-w-0">
        <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
          <label htmlFor={"plan-" + key} className="text-sm font-medium text-[#edf3f8]">{sections[key]}</label>
          {!sourced ? null : edited ? <span className="text-xs text-text-dim">Edited</span>
            : lines.length ? (
              <button className="text-xs text-text-dim underline underline-offset-4 hover:text-text" onClick={() => showLines(lines)}>
                {lines.length === 1 ? "Note line " + lines[0] : lines.length + " note lines"}
              </button>
            ) : fields[key] ? <span className="text-xs text-[#92e6eb]">Study suggestion</span> : null}
        </div>
        <textarea id={"plan-" + key} value={fields[key]} rows={key === "title" ? 1 : 2} autoComplete="off"
          className="block max-h-72 min-h-11 w-full resize-y rounded-lg border border-border-strong bg-bg px-3 py-2 text-base leading-relaxed placeholder:text-text-faint [field-sizing:content] sm:text-sm"
          placeholder={prompts[key]} onChange={(event) => change({ ...fields, [key]: event.target.value })} />
        {key === "standards" && <p className="mt-2 text-xs leading-relaxed text-accent-bright">{standardsReminder(fields.standards)}</p>}
      </div>
    );
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
      {!sourced && <p className="col-span-full text-sm text-accent-bright">{missing}</p>}
      {draft.held.length > 0 && (
        <p className="col-span-full text-sm leading-relaxed">
          <button onClick={() => showLines(draft.held)} className="text-accent-bright underline underline-offset-4">
            Check {draft.held.length === 1 ? "line " + draft.held[0] : draft.held.length + " lines"}
          </button>
          {" "}for exclusions, conditions or topics the planner couldn’t match.
        </p>
      )}
      <section aria-label="Editable lesson plan" className="grid min-w-0 gap-4 rounded-xl border border-border-strong bg-surface p-4 sm:p-5">
        {sectionKeys.map(field)}
      </section>
      <aside className="grid min-w-0 gap-5 text-sm leading-relaxed">
        {sourced && <section aria-label="Original notes" className="rounded-xl border border-border-strong bg-surface px-4 py-3">
          <details ref={original}>
            <summary className="cursor-pointer font-medium">Original notes</summary>
            <ol className="mt-2 max-h-60 overflow-y-auto">
              {draft.source.map((line, i) => (
                <li key={i} data-line={i + 1} tabIndex={-1}
                  className={`flex gap-2 rounded p-1.5 text-sm leading-relaxed wrap-anywhere focus:outline-offset-[-2px] ${highlight.includes(i + 1) ? "bg-accent-wash text-accent-bright" : ""}`}>
                  <span className="tnum min-w-4 shrink-0 text-xs text-text-dim">{i + 1}</span>
                  <span className="whitespace-pre-wrap">{line}</span>
                </li>
              ))}
            </ol>
          </details>
        </section>}
        {sourced && <section aria-label="Study matches">
          <h2 className="font-medium text-[#edf3f8]">Study matches</h2>
          <p className="mt-1 text-xs leading-relaxed text-text-dim">
            {draft.topics.length
              ? "These links match the original notes. Editing your plan leaves the matches unchanged."
              : "No matching study topics. Check the original wording and fill in the draft with your instructor."}
          </p>
          {draft.topics.map(({ topic, line }) => (
            <div key={topic.name} className="mt-3 border-t border-border pt-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <h3>{topic.name}</h3>
                <button className="text-xs text-text-dim underline underline-offset-4 hover:text-text" onClick={() => showLines([line])}>Line {line}</button>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4">
                {topicSources(topic).map(({ label, url }) => (
                  <a className="py-1 text-xs text-[#92e6eb] underline underline-offset-4" href={url} key={label} target="_blank" rel="noreferrer">{label} ↗</a>
                ))}
              </div>
            </div>
          ))}
        </section>}
        <section className="border-t border-border pt-4 text-xs leading-relaxed text-text-dim">
          <h2 className="mb-2 text-sm font-medium text-text">FAA study references</h2>
          {Object.values(publications).map((pub) => (
            <a className="block py-1 hover:text-text" key={pub.edition} href={pub.url} target="_blank" rel="noreferrer">{pub.name} · {pub.edition} ↗</a>
          ))}
          <p className="mt-2">The ACS describes certification tasks. Your instructor sets the standards for this lesson.</p>
        </section>
      </aside>
    </div>
  );
}

export function PrintedPlan({ fields, draft }: { fields: PlanFields; draft: Draft }) {
  const sourced = hasNotes(draft);
  return (
    <article className={styles.paper}>
      <p>SECTOR · Lesson draft for instructor review</p>
      <h1>{fields.title.trim() || "Untitled lesson"}</h1>
      <small>Study only. This draft grants no endorsement or flight authorization.</small>
      {!sourced && <small>{missing}</small>}
      {draft.held.length > 0 && <small>Some source notes need clarification. Check them with your instructor.</small>}
      {sectionKeys.filter((key) => key !== "title").map((key) => (
        <section key={key}>
          <h2>{sections[key]}{sourced && fields[key] && fields[key] === draft.fields[key] && !draft.origins[key].length && " · Study suggestion"}</h2>
          <p>{fields[key].trim() || "Discuss with instructor"}</p>
          {key === "standards" && <small>{standardsReminder(fields.standards)}</small>}
        </section>
      ))}
      <h2>FAA study references</h2>
      {Object.values(publications).map((pub) => <small key={pub.edition}>{pub.name} · {pub.edition}</small>)}
    </article>
  );
}
