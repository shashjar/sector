import { useRef, useState } from "react";
import { savePanel, type Panel } from "@/lib/practice/panelStore";
import { field, primary, secondary } from "./styles";

export function SavePanel({ panel, disabled, saved }: {
  panel: Panel;
  disabled: boolean;
  saved: (name: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(panel.name);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const existing = !!panel.name;

  async function save() {
    setBusy(true);
    setError("");
    try {
      await savePanel({ ...panel, name: name.trim() }, existing);
      saved(name.trim());
      dialog.current?.close();
    } catch (cause) {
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
        {existing ? "Save changes" : "Save on device"}
      </button>
      <dialog ref={dialog} aria-label="Save panel" onCancel={event => { if (busy) event.preventDefault(); }}
        className="m-auto max-h-[calc(100dvh-20px)] w-[25rem] max-w-[calc(100vw-20px)] overflow-y-auto rounded-xl border border-border-strong bg-surface p-[12px] text-text shadow-2xl transition-none backdrop:bg-black/60 @lg:p-5">
        <form onSubmit={event => { event.preventDefault(); void save(); }}>
          <h2 className="text-xl font-medium">{existing ? "Update saved panel?" : "Save on this device"}</h2>
          <p className="mt-2 text-sm leading-relaxed wrap-anywhere text-text-dim">
            {existing ? `Replace the saved markers for “${panel.name}”. ` : "Keep a resized photo and your markers in this browser. "}
            Anyone using this browser profile can open them. Remove them from All panels or clear site data.
          </p>
          {!existing && (
            <label className="mt-5 block text-sm">
              Panel name
              <input required autoFocus autoComplete="off" className={field} value={name} maxLength={64}
                disabled={busy} onChange={event => { setName(event.target.value); setError(""); }} />
            </label>
          )}
          {error && <p role="alert" className="mt-3 text-sm text-accent-bright">{error}</p>}
          <div className="mt-6 flex flex-wrap justify-end gap-2 @max-[18rem]:flex-col">
            <button type="button" disabled={busy} className={secondary} onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="submit" disabled={busy || !name.trim()} className={primary}>Save panel</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
