import { useRef, useState } from "react";
import { PanelChanged, savePanel, type Panel } from "@/lib/practice/panelStore";
import { field, primary, secondary } from "./styles";

export function SavePanel({ panel, disabled, saved }: {
  panel: Panel;
  disabled: boolean;
  saved: (panel: Panel) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const existing = !!panel.name && !conflict;
  const newName = name.trim();
  const canSave = !busy && (existing || (!!newName && newName !== panel.name));

  async function save() {
    if (!canSave) return;
    setBusy(true);
    setError("");
    try {
      saved(await savePanel(panel, existing ? undefined : newName));
      setConflict(false);
      setName("");
      dialog.current?.close();
    } catch (cause) {
      if (cause instanceof PanelChanged) {
        setConflict(true);
        return;
      }
      setError(cause instanceof DOMException && cause.name === "ConstraintError"
        ? "That panel name is taken. Choose a different name."
        : "Couldn’t save in this browser. Check available space and site storage permissions.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className={secondary} disabled={disabled}
        onClick={() => { setError(""); dialog.current?.showModal(); }}>
        {conflict ? "Save as new" : existing ? "Save changes" : "Save on device"}
      </button>
      <dialog ref={dialog} aria-label="Save panel" onCancel={event => { if (busy) event.preventDefault(); }}
        className="m-auto max-h-[calc(100dvh-20px)] w-[25rem] max-w-[calc(100vw-20px)] overflow-y-auto rounded-xl border border-border-strong bg-surface p-[12px] text-text shadow-2xl transition-none backdrop:bg-black/60 @lg:p-5">
        <form onSubmit={event => { event.preventDefault(); void save(); }}>
          {conflict ? <div role="alert" id="panel-conflict">
            <h2 className="text-base font-medium text-accent-bright">Panel changed or removed</h2>
            <p className="mt-1 text-sm text-text-dim">Your edits are still here.</p>
          </div> : <>
            <h2 className="text-xl font-medium">{existing ? "Update saved panel?" : "Save on this device"}</h2>
            <p className="mt-2 text-sm leading-relaxed wrap-anywhere text-text-dim">
              {existing ? `Replace the saved markers for “${panel.name}”. ` : "Keep a resized photo and your markers in this browser. "}
              Anyone using this browser profile can open them. Remove them from All panels or clear site data.
            </p>
          </>}
          {!existing && (
            <label className={conflict ? "mt-2 block text-sm" : "mt-5 block text-sm"}>
              {conflict ? "New panel name" : "Panel name"}
              <input required autoFocus autoComplete="off" className={field} value={name} maxLength={64}
                aria-describedby={conflict ? "panel-conflict panel-privacy" : undefined}
                onFocus={event => { if (conflict) event.currentTarget.scrollIntoView({ block: "end" }); }}
                disabled={busy} onChange={event => { setName(event.target.value); setError(""); }} />
            </label>
          )}
          {error && <p role="alert" className="mt-3 text-sm text-accent-bright">{error}</p>}
          {conflict && <p id="panel-privacy" className="mt-3 text-sm text-text-dim">
            Anyone using this browser profile can open the saved photo and markers.
          </p>}
          <div className="mt-6 flex flex-wrap justify-end gap-2 @max-[18rem]:flex-col">
            <button type="button" disabled={busy} className={secondary} onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="submit" disabled={!canSave} className={primary}>
              {conflict ? "Save new panel" : "Save panel"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
