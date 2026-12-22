import { useEffect, useId, useRef, useState } from "react";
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
  const [cursor, setCursor] = useState(CENTER);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const target = background.current!;
    const url = URL.createObjectURL(photo.blob);
    target.style.backgroundImage = `url("${url}")`;
    board.current?.scrollIntoView({ block: "nearest" });
    return () => URL.revokeObjectURL(url);
  }, [board, photo]);

  function resize(next: number) {
    const scroller = viewport.current!;
    const image = board.current!;
    // Retain the viewed location through a zoom. The photo can be centered
    // within a larger viewport when the limiting dimension is height.
    const x = (scroller.scrollLeft + scroller.clientWidth / 2 - image.offsetLeft) / image.offsetWidth;
    const y = (scroller.scrollTop + scroller.clientHeight / 2) / image.offsetHeight;
    setZoom(next);
    requestAnimationFrame(() => {
      scroller.scrollLeft = image.offsetLeft + x * image.offsetWidth - scroller.clientWidth / 2;
      scroller.scrollTop = y * image.offsetHeight - scroller.clientHeight / 2;
    });
  }

  const diameter = ring ? radius(ring, photo) * 2 : 0;
  const zoomButton = "h-9 min-w-9 rounded-md px-2 text-sm hover:bg-surface-2 disabled:opacity-40";
  const dot = "pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full";
  return (
    <div className="min-w-0">
      <div ref={viewport}
        className={`relative max-h-[60dvh] overflow-auto rounded-xl border border-border-strong bg-scope-void focus-within:border-accent ${zoom > 1 ? "overscroll-contain" : ""}`}>
        <button
          ref={board}
          type="button"
          disabled={!pick}
          aria-label="Cockpit photo"
          aria-describedby={pick ? help : undefined}
          className="group relative mx-auto block cursor-crosshair overflow-hidden p-0 focus-visible:-outline-offset-2 disabled:cursor-default"
          style={{
            width: `min(${zoom * 100}%, ${60 * zoom * photo.width / photo.height}dvh)`,
            aspectRatio: `${photo.width} / ${photo.height}`,
          }}
          onKeyDown={event => {
            const next = movePoint(cursor, event.key, event.shiftKey);
            if (!next) return;
            event.preventDefault();
            setCursor(next);
            requestAnimationFrame(() => crosshair.current?.scrollIntoView({ block: "nearest", inline: "nearest" }));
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
              className={`${dot} grid size-5 place-items-center border border-accent-bright bg-bg/90 font-mono text-[0.65rem] text-accent-bright shadow-md sm:size-6 sm:text-xs`}>
              {i + 1}
            </span>
          ))}
          {ring && <span style={{
            ...position(ring), width: `${100 * diameter / photo.width}%`, height: `${100 * diameter / photo.height}%`,
          }} aria-hidden="true" className={`${dot} border-2 border-accent-bright bg-accent/10 ring-1 ring-black/80`} />}
          {guess && <span style={position(guess)} aria-hidden="true"
            className={`${dot} size-3 border-2 border-white bg-sky-500 shadow ring-1 ring-black`} />}
          {pick && <span ref={crosshair} style={position(cursor)} aria-hidden="true"
            className={`${dot} hidden size-6 scroll-m-6 border-2 border-white ring-1 ring-black group-focus-visible:grid place-items-center`}>
            <span className="size-1 rounded-full bg-white ring-1 ring-black" />
          </span>}
        </button>
      </div>
      <div className="mt-1 flex items-start gap-2">
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" aria-label="Zoom out" className={zoomButton} disabled={zoom === 1} onClick={() => resize(zoom / 2)}>−</button>
          <button type="button" aria-label="Fit photo" className={zoomButton} onClick={() => resize(1)}>
            {zoom === 1 ? "Fit" : `${zoom}×`}
          </button>
          <button type="button" aria-label="Zoom in" className={zoomButton} disabled={zoom === 4} onClick={() => resize(zoom * 2)}>+</button>
        </div>
        {pick && <p id={help} className="ml-auto pt-2 text-right text-xs leading-snug text-text-dim">
          Tap the photo or move with arrow keys and press Enter. Shift moves faster.
        </p>}
        {zoom > 1 && !pick && <span className="pt-2 text-xs text-text-dim">Scroll to pan</span>}
      </div>
    </div>
  );
}
