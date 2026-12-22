import { useEffect, useRef, useState } from "react";
import { PHOTO_LIMITS, readPanelPhoto, type Photo } from "@/lib/practice/panelPhoto";
import { listPanels, loadPanel } from "@/lib/practice/panelStore";
import { card, hint, input, quiet, secondary } from "./fields";

function Preview({ photo }: { photo: Photo }) {
  const preview = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState(false);
  useEffect(() => {
    const src = URL.createObjectURL(photo.blob);
    for (const element of [preview.current, detail.current]) {
      if (element) element.style.backgroundImage = `url("${src}")`;
    }
    return () => URL.revokeObjectURL(src);
  }, [photo]);
  return (
    <>
      <div className="relative my-4">
        <div ref={preview} role="img" aria-label="Aircraft panel photo" className="aspect-video w-full rounded-lg bg-bg bg-contain bg-center bg-no-repeat" />
        <button className="absolute inset-0 flex cursor-zoom-in items-end justify-end rounded-lg p-2"
          onClick={() => dialog.current?.showModal()}>
          <span className="rounded bg-bg/90 px-2 py-1 text-xs">Enlarge photo ↗</span>
        </button>
      </div>
      <dialog ref={dialog} aria-label="Panel viewer" onClose={() => setZoom(false)}
        className="m-auto h-[90dvh] w-[95vw] max-w-none rounded-xl border border-border-strong bg-bg text-text backdrop:bg-black/80">
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-2 bg-surface p-2">
            <button className={secondary} aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? "Fit photo" : "Actual size"}</button>
            <button className={secondary} onClick={() => dialog.current?.close()}>Close</button>
          </div>
          <div tabIndex={0} role="region" aria-label="Aircraft panel" className="min-h-0 flex-1 overflow-auto">
            <div ref={detail} role="img" aria-label="Expanded panel photo"
              style={zoom ? { width: photo.width, height: photo.height } : undefined}
              className="h-full w-full bg-contain bg-center bg-no-repeat" />
          </div>
        </div>
      </dialog>
    </>
  );
}

export interface PhotoProps {
  image: Photo | null;
  imageError: boolean;
  attach: (read: () => Promise<Photo>) => void;
  remove: () => void;
}

export function PanelPhoto({ image, imageError, attach, remove }: PhotoProps) {
  const file = useRef<HTMLInputElement>(null);
  const [names, setNames] = useState<string[]>([]);
  const [selected, setSelected] = useState("");

  useEffect(() => {
    listPanels().then(setNames, () => setNames([]));
  }, []);

  return (
    <section className={card}>
      <h2 className="font-medium">Panel photo</h2>
      {imageError ? <p className="my-3 text-sm text-accent-bright">The saved photo couldn’t be opened.</p>
        : image ? <Preview photo={image} /> : (
          <div className="my-4 grid aspect-video max-h-44 w-full place-items-center rounded-lg border border-dashed border-border-strong bg-bg">
            <svg width="132" height="66" viewBox="0 0 132 66" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-text-faint" aria-hidden="true">
              <path d="M4 62V20Q4 4 22 4H110Q128 4 128 20V62ZM79 4V62M87 13H120V28H87ZM87 36H120V51H87Z" />
              {[19, 41, 63].map(x => [22, 44].map(y => <circle key={`${x}-${y}`} cx={x} cy={y} r="8" />))}
              <path d="M19 22l3-5m14 5h10m17 0l-3 4M14 44h10m17 0 2-4m20 4-3-4M91 21h13m-13 22h10" stroke="#ffbb33" />
            </svg>
          </div>
        )}
      <input ref={file} hidden type="file" accept="image/jpeg,image/png" aria-label="Choose a photo file" onChange={event => {
        const photo = event.target.files?.[0];
        event.target.value = "";
        if (photo) attach(() => readPanelPhoto(photo));
      }} />
      <div className="flex flex-wrap gap-2">
        <button className={secondary} onClick={() => file.current?.click()}>{image || imageError ? "Replace photo" : "Choose photo"}</button>
        {(image || imageError) && <button className={quiet} onClick={remove}>Remove photo</button>}
      </div>
      <p className={`mt-2 ${hint}`}>{PHOTO_LIMITS}</p>
      {!!names.length && (
        <div className="mt-4 border-t border-border pt-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 basis-32 text-sm">
              From Cockpit recall
              <select className={input} value={selected} onChange={event => setSelected(event.target.value)}>
                <option value="">Choose panel…</option>
                {names.map(name => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            <button className={secondary} disabled={!selected}
              onClick={() => attach(async () => (await loadPanel(selected)).photo)}>Copy photo</button>
          </div>
          <p className={`mt-2 ${hint}`}>Saving keeps a separate photo. Markers stay in Cockpit recall.</p>
        </div>
      )}
    </section>
  );
}
