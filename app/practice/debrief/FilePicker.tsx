import { useRef } from "react";

export const button = "min-h-11 rounded-lg border border-border-strong px-3 text-sm text-text hover:bg-surface-2 disabled:opacity-50";

export function FilePicker({ label, busy, load, primary = false }: {
  label: string;
  busy: boolean;
  load: (file: File) => void;
  primary?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <input type="file" accept=".gpx" aria-label={label} ref={fileRef} hidden disabled={busy} onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) load(file);
      }} />
      {/* Keep keyboard focus for retry without pulling it back from an editor. */}
      <button type="button" data-gpx-picker aria-disabled={busy} onClick={() => { if (!busy) fileRef.current?.click(); }}
        className={primary ? "min-h-11 rounded-lg bg-accent-bright px-4 text-sm font-semibold text-[#161207] hover:bg-[#ffcd68] aria-disabled:opacity-50" : button + " aria-disabled:opacity-50"}>
        {label}
      </button>
    </>
  );
}
