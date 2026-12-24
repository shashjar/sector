import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { CENTER, movePoint, photoPoint, radius, type Marker, type Point } from "@/lib/practice/panel";
import type { Photo } from "@/lib/practice/panelPhoto";

function position(point: Point) {
  return { left: `${point.x * 100}%`, top: `${point.y * 100}%` };
}

interface BoardProps {
  photo: Photo;
  board: React.RefObject<HTMLButtonElement | null>;
  markers?: Marker[];
  selected?: number;
  ring?: Marker;
  guess?: Point;
  pick?: (point: Point) => void;
}

export function PhotoBoard({ photo, board, markers, selected, ring, guess, pick }: BoardProps) {
  const help = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const background = useRef<HTMLSpanElement>(null);
  const crosshair = useRef<HTMLSpanElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const center = useRef<Point | null>(null);
  const [cursor, setCursor] = useState(CENTER);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const target = background.current!;
    const url = URL.createObjectURL(photo.blob);
    target.style.backgroundImage = `url("${url}")`;
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function resize(next: number) {
    const scroller = viewport.current!;
    if (next === zoom) {
      scroller.scrollIntoView({ block: "nearest" });
      return;
    }
    // Retain the viewed location through a zoom. The photo can be centered
    // within a larger viewport when the limiting dimension is height.
    const frame = scroller.getBoundingClientRect();
    center.current = photoPoint(frame.left + frame.width / 2, frame.top + frame.height / 2,
      board.current!.getBoundingClientRect());
    setZoom(next);
  }

  useLayoutEffect(() => {
    // Read the committed size. Keep geometry transition-free because even a
    // reduced-motion transition can report the old bounds for one frame.
    const scroller = viewport.current;
    const image = board.current;
    if (!center.current || !scroller || !image) return;
    const frame = scroller.getBoundingClientRect();
    const bounds = image.getBoundingClientRect();
    scroller.scrollLeft += bounds.left + center.current.x * bounds.width - frame.left - frame.width / 2;
    scroller.scrollTop += bounds.top + center.current.y * bounds.height - frame.top - frame.height / 2;
    center.current = null;
    scroller.scrollIntoView({ block: "nearest" });
    controls.current?.scrollIntoView({ block: "nearest" });
  }, [board, zoom]);

  useLayoutEffect(() => {
    if (crosshair.current?.offsetWidth) crosshair.current.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [cursor]);

  const diameter = ring ? radius(ring, photo) * 2 : 0;
  const zoomButton = "min-h-[44px] min-w-[44px] rounded-md px-[8px] text-sm hover:bg-surface-2 disabled:opacity-40";
  const dot = "pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-none";
  return (
    <div className="min-w-0">
      <div ref={viewport}
        className={`relative box-content max-h-[60dvh] overflow-auto transition-none rounded-xl border border-border-strong bg-scope-void focus-within:border-accent ${zoom > 1 ? "overscroll-contain" : ""}`}>
        <button
          ref={board}
          type="button"
          disabled={!pick}
          aria-label="Cockpit photo"
          aria-describedby={pick ? help : undefined}
          className="group relative mx-auto block cursor-crosshair overflow-hidden p-0 transition-none focus-visible:-outline-offset-2 disabled:cursor-default"
          style={{
            width: `min(${zoom * 100}%, ${60 * zoom * photo.width / photo.height}dvh)`,
            aspectRatio: `${photo.width} / ${photo.height}`,
          }}
          onKeyDown={event => {
            const next = movePoint(cursor, event.key, event.shiftKey);
            if (!next) return;
            event.preventDefault();
            setCursor(next);
          }}
          onClick={event => {
            const point = event.detail === 0 ? cursor
              : photoPoint(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());
            setCursor(point);
            pick?.(point);
          }}
        >
          <span ref={background} aria-hidden="true" className="pointer-events-none absolute inset-0 bg-size-[100%_100%]" />
          {markers?.map((marker, i) => selected !== i && (
            <span key={marker.label} style={position(marker)} aria-hidden="true"
              className={`${dot} grid size-[clamp(22px,1.5rem,36px)] place-items-center border border-accent-bright bg-bg/90 font-mono text-xs leading-none text-accent-bright shadow-md`}>
              {i + 1}
            </span>
          ))}
          {ring && <span style={{
            ...position(ring), width: `${100 * diameter / photo.width}%`, height: `${100 * diameter / photo.height}%`,
          }} aria-hidden="true" className={`${dot} border-2 border-accent-bright bg-accent/10 ring-1 ring-black/80`} />}
          {guess && <span style={{
            ...position(guess), maxWidth: `${50 * diameter / photo.width}%`, maxHeight: `${50 * diameter / photo.height}%`,
          }} aria-hidden="true" className={`${dot} size-[10px] border border-white bg-sky-500 ring-1 ring-black`} />}
          {pick && <span ref={crosshair} style={position(cursor)} aria-hidden="true"
            className={`${dot} hidden size-[24px] scroll-m-[24px] border-2 border-white ring-1 ring-black group-focus-visible:grid place-items-center`}>
            <span className="size-1 rounded-full bg-white ring-1 ring-black" />
          </span>}
        </button>
      </div>
      <div className="mt-[4px] flex flex-wrap items-start gap-x-[12px] gap-y-[4px]">
        <div ref={controls} className="flex shrink-0 scroll-my-[6px] items-center gap-[4px]">
          <button type="button" aria-label="Zoom out" className={zoomButton} disabled={zoom === 1} onClick={() => resize(zoom / 2)}>−</button>
          <button type="button" aria-label="Fit photo" className={zoomButton} onClick={() => resize(1)}>
            {zoom === 1 ? "Fit" : `${zoom}×`}
          </button>
          <button type="button" aria-label="Zoom in" className={zoomButton} disabled={zoom === 4} onClick={() => resize(zoom * 2)}>+</button>
        </div>
        {pick && <p id={help} className="min-w-0 flex-1 basis-[13rem] py-[4px] text-xs leading-snug text-text-dim">
          Tap the photo or move with arrow keys and press Enter. Shift moves faster.
        </p>}
        {zoom > 1 && !pick && <span className="py-[4px] text-xs text-text-dim">Scroll to pan</span>}
        {!pick && ring && (
          <div className="flex flex-wrap items-center gap-x-[16px] self-center text-xs text-text-dim">
            <span className="inline-flex items-center gap-[6px]">
              <span className="size-[14px] rounded-full border-2 border-accent-bright" />
              <span className="sr-only">Amber ring · </span>Target
            </span>
            {guess && <span className="inline-flex items-center gap-[6px]">
              <span className="size-[10px] rounded-full border-2 border-white bg-sky-500" />
              <span className="sr-only">Blue dot · </span>Your pick
            </span>}
          </div>
        )}
      </div>
    </div>
  );
}
