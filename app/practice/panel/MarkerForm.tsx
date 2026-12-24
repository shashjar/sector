import { useEffect, useRef } from "react";
import { LABEL_LIMIT, type Marker } from "@/lib/practice/panel";
import { field, modeButton, primary, secondary } from "./styles";

export interface Draft {
  index: number;
  marker: Marker;
}

export function MarkerForm({ draft, markers, change, cancel, commit }: {
  draft: Draft;
  markers: Marker[];
  change: (draft: Draft) => void;
  cancel: () => void;
  commit: (next: Marker[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const { index, marker } = draft;
  const editing = index >= 0;
  const label = marker.label.trim();
  const duplicate = markers.some((item, i) => i !== index && item.label.toUpperCase() === label.toUpperCase());

  useEffect(() => {
    const control = input.current;
    if (!control) return;
    if (window.matchMedia("(pointer:fine)").matches || document.activeElement?.matches(":focus-visible")) {
      control.focus({ preventScroll: true });
    }
    const form = control.form;
    if (form && form.clientHeight <= window.innerHeight) form.scrollIntoView({ block: "nearest" });
    else control.scrollIntoView({ block: "center" });
  }, []);

  return (
    <form className="min-w-0 rounded-xl border border-border-strong bg-surface p-[12px] @2xl:p-4"
      onSubmit={event => {
        event.preventDefault();
        if (duplicate || !label) return;
        const next = [...markers];
        next[editing ? index : next.length] = { ...marker, label };
        commit(next);
      }}>
      <h2 className="font-medium">{editing ? "Edit marker" : "New marker"}</h2>
      <p className="mt-1 text-sm text-text-dim">Choose another point on the photo to move this marker.</p>
      <label className="mt-4 block text-sm">
        Control or instrument
        <input ref={input} className={field} maxLength={LABEL_LIMIT} autoComplete="off" required
          value={marker.label} onChange={event => change({ index, marker: { ...marker, label: event.target.value } })}
          placeholder="e.g. Altimeter" />
      </label>
      {duplicate && <p role="alert" className="mt-2 text-xs text-accent-bright">Give each marker a distinct name.</p>}
      <p className="mt-4 text-sm">Target size</p>
      <div role="group" aria-label="Target size" className="@container mt-1 flex rounded-lg border border-border-strong bg-bg p-[2px]">
        {(["small", "medium", "large"] as const).map(size => (
          <button type="button" key={size} aria-pressed={size === marker.size}
            className={`${modeButton} capitalize`} onClick={() => change({ index, marker: { ...marker, size } })}>
            {size}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-text-dim">Answers inside the amber circle count as a hit.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="submit" className={`${primary} flex-1`} disabled={!label || duplicate}>
          {editing ? "Update marker" : "Add marker"}
        </button>
        <button type="button" className={secondary} onClick={cancel}>Cancel</button>
      </div>
      {editing && (
        <button type="button" className="mt-3 min-h-9 text-sm text-text-dim underline underline-offset-4 hover:text-text"
          onClick={() => {
            if (confirm(`Remove the marker for “${markers[index].label}”?`)) commit(markers.filter((_, i) => i !== index));
          }}>Remove marker</button>
      )}
    </form>
  );
}
