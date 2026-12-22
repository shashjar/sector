import { useRef, useState } from "react";

import { compareWords } from "@/components/shell/compareWords";
import { briefingText } from "@/lib/practice/briefing";
import {
  type BriefingFile, comparisonStatus, maxFileBytes, parseBriefing, savedSources,
} from "@/lib/practice/briefingFile";
import { dim, field, panel, secondary, Source } from "./controls";

export function OpenBriefing({ open }: { open(file: BriefingFile): void }) {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return <div className="mt-5">
    <input ref={input} type="file" aria-label="Saved study briefing" accept=".json,application/json" hidden
      onChange={async event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        setLoading(true);
        setError("");
        try {
          if (file.size > maxFileBytes) {
            setError("Choose a Sector study file up to 512 KiB.");
            return;
          }
          const parsed = parseBriefing(await file.text());
          if (!parsed) setError("Choose a valid Sector study JSON file. Text notes cannot be reopened here.");
          else open(parsed);
        } catch {
          setError("Couldn’t read this file. Try a local copy.");
        } finally {
          setLoading(false);
        }
      }} />
    <button disabled={loading} className={secondary} onClick={() => input.current?.click()}>
      {loading ? "Reading…" : "Compare a saved briefing"}
    </button>
    <p className={dim}>Open a saved Sector JSON file on this device. Compare it with new reports you provide.</p>
    {error && <p className="mt-2 text-sm text-accent-bright" role="alert">{error}</p>}
  </div>;
}

function Difference({ previous, update }: { previous: string; update: string }) {
  const { a, b, left, right } = compareWords(previous, update);
  const highlight = (words: string[], changes: Set<number>) => words.map((word, index) =>
    changes.has(index) ? <mark key={index} className="rounded bg-accent-wash font-medium text-accent-bright underline underline-offset-2">{word}</mark> : word);
  return <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
    <div><p className="label mb-2">Saved text</p><p className="whitespace-pre-wrap">{highlight(a, left)}</p></div>
    <div><p className="label mb-2">New text</p><p className="whitespace-pre-wrap">{highlight(b, right)}</p></div>
  </div>;
}

export function CompareBriefing({ file }: { file: BriefingFile }) {
  const [updates, setUpdates] = useState<Record<string, string>>({});
  const sources = savedSources(file);
  const rows = sources.map(source => {
    const update = updates[source.id] ?? "";
    return { ...source, update, status: comparisonStatus(source.original, update) };
  });
  const changed = rows.filter(row => row.status === "Text changed");
  const missing = rows.filter(row => row.status === "Not compared");
  return <>
    <h2 className="mt-4 text-xl font-medium">Compare your sources</h2>
    <p className={dim}>Saved {new Date(file.savedAt).toLocaleString()} (your time). This is a study copy. The save time does not establish report age.</p>
    <p className="mt-4 text-sm">{file.plan.route}</p>
    <p className={dim}>{file.plan.stops.join(" → ")} · Return via {file.plan.inbound}</p>
    <details className="my-4 rounded-lg border border-border bg-surface px-4">
      <summary className="cursor-pointer py-3 text-sm marker:text-accent-bright">Read saved answers and plan</summary>
      <p className="whitespace-pre-wrap pb-4 text-sm">{briefingText(file.plan, file.notes, file.notices)}</p>
    </details>
    <p className="text-sm leading-relaxed">{file.plan.sample
      ? "Fictional exercise. Change one or more clues for a second attempt. Never apply these reports to a real flight."
      : "Check the full reports, runway status, NOTAMs and restrictions again. Paste fresh information for every category. Include dates, valid times and sources."}</p>
    <p className={dim}>Only text is compared. Missing, unchanged or changed wording says nothing about safety, validity or completeness. Entries stay here until you leave.</p>
    <p role="status" className="mt-5 rounded-lg border border-border-strong px-4 py-3 text-sm">
      {changed.length} changed · {missing.length} not compared · {rows.length - changed.length - missing.length} same text
    </p>
    {rows.map(({ id, title, original, status, href, update }) => (
      <section className={panel + " mt-4"} key={id}>
        <h3 className="font-medium">{title}</h3>
        {!file.plan.sample && <p className="mt-2"><Source href={href}>Open official source</Source></p>}
        <p className="mt-3 text-sm text-accent-bright">{status}</p>
        {status === "Text changed" ? <Difference previous={original} update={update} /> :
          <p className="mt-2 whitespace-pre-wrap text-sm"><span className="label mr-2">Saved</span>{original}</p>}
        <label className="mt-4 block text-sm">New {title}
          <textarea rows={3} value={update} maxLength={4000} className={field}
            onChange={e => setUpdates({ ...updates, [id]: e.target.value })} />
          {update.length === 4000 && <span className="text-accent-bright" role="alert">
            4,000-character limit reached. Check the full source for omitted text.
          </span>}
        </label>
      </section>
    ))}
    <label className="mt-5 block text-sm">Which assumptions changed? What needs rechecking with your instructor before the lesson?
      <textarea rows={4} className={field} maxLength={2000} />
    </label>
  </>;
}
