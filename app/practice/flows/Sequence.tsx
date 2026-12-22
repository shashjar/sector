import { useLayoutEffect, useRef, useState } from "react";
import { editLine, maxLines, type Recall } from "@/lib/practice/flows";
import { secondary } from "./styles";

const tool = "size-8 cursor-pointer rounded text-lg leading-none text-text-dim hover:bg-surface-2 hover:text-text disabled:cursor-default disabled:opacity-25";

/** Shared editing surface for source material and unaided recall. The latter
 * receives only the learner's own entries, never the reference or its length. */
export function Sequence({ items, update, cursor, remember }: {
  items: string[];
  update: (items: string[]) => void;
  cursor?: Recall["cursor"];
  remember?: (cursor: Recall["cursor"]) => void;
}) {
  const [error, setError] = useState("");
  const fields = useRef<(HTMLTextAreaElement | null)[]>([]);
  const pending = useRef(cursor);
  const label = cursor ? "Recalled item" : "Checklist item";

  function focus(row: number, start = 0, end = start) {
    const field = fields.current[row];
    if (!field) return;
    field.focus({ preventScroll: true });
    field.setSelectionRange(start, end);
    field.scrollIntoView({ block: "nearest" });
  }

  useLayoutEffect(() => {
    const position = pending.current;
    pending.current = undefined;
    if (position) focus(position.row, position.start, position.end);
  }, [items]);

  function apply(items: string[], row: number, offset = 0) {
    setError("");
    pending.current = { row, start: offset, end: offset };
    update(items);
  }

  function move(from: number, to: number) {
    const next = items.slice();
    [next[from], next[to]] = [next[to], next[from]];
    apply(next, to, next[to].length);
  }

  function remove(index: number) {
    if (items[index].trim() && !confirm(`Remove item ${index + 1}?`)) return;
    const next = items.filter((_, i) => i !== index);
    apply(next.length ? next : [""], Math.min(index, Math.max(0, next.length - 1)));
  }

  function selection(row: number, field: HTMLTextAreaElement) {
    remember?.({ row, start: field.selectionStart, end: field.selectionEnd });
  }

  return (
    <>
      <ol className="space-y-2">
        {items.map((text, index) => (
          <li key={index} className="flex min-w-0 scroll-my-24 items-start gap-1 rounded-lg border border-border-strong bg-bg p-1 focus-within:border-accent">
            <span aria-hidden="true" className="tnum grid h-10 w-6 shrink-0 place-items-center font-mono text-xs text-text-dim">
              {index + 1}
            </span>
            <textarea ref={node => { fields.current[index] = node; }} aria-label={`${label} ${index + 1}`}
              rows={1} value={text} placeholder={index === 0 ? "Type or paste one item per line" : "Next item"}
              autoComplete="off" spellCheck={false} autoCorrect="off" autoCapitalize="off"
              className="field-sizing-content max-h-48 min-h-10 min-w-0 flex-1 resize-y scroll-my-24 py-2 text-base leading-6 focus:outline-none sm:text-sm"
              onFocus={event => selection(index, event.currentTarget)}
              onSelect={event => selection(index, event.currentTarget)}
              onChange={event => {
                const field = event.currentTarget;
                const result = editLine(items, index, field.value, field.selectionStart);
                if (!result.items) return setError(result.error);
                if (result.items.length !== items.length) apply(result.items, result.row, result.offset);
                else {
                  setError("");
                  update(result.items);
                  selection(index, field);
                }
              }} />
            <div className="mt-1 flex shrink-0">
              <button type="button" className={tool} disabled={!index} aria-label={`Move item ${index + 1} up`}
                onClick={() => move(index, index - 1)}>↑</button>
              <button type="button" className={tool} disabled={index === items.length - 1} aria-label={`Move item ${index + 1} down`}
                onClick={() => move(index, index + 1)}>↓</button>
              <button type="button" className={tool} disabled={items.length === 1 && !text} aria-label={`Remove item ${index + 1}`}
                onClick={() => remove(index)}>×</button>
            </div>
          </li>
        ))}
      </ol>
      {error && <p role="alert" className="mt-3 text-sm text-accent-bright">{error}</p>}
      <button type="button" className={`${secondary} mt-3 w-full`} disabled={items.length >= maxLines}
        onClick={() => apply([...items, ""], items.length)}>+ Add item</button>
    </>
  );
}
