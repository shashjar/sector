import { useEffect, useId, useRef, useState } from "react";
import { CENTER, movePoint, photoPoint, radius, type Point } from "@/lib/practice/panel";
import { dimensions, target, type Station } from "@/lib/practice/walkaround";
import { Illustration } from "./Illustration";
import { hint } from "./styles";

function Scene({ station, reveal }: { station: Station; reveal: boolean }) {
  const { picture, clue } = station;
  const photo = useRef<SVGImageElement>(null);
  const size = dimensions(picture);
  const marker = target(station);
  useEffect(() => {
    if (picture.kind !== "photo") return;
    const url = URL.createObjectURL(picture.photo.blob);
    photo.current?.setAttribute("href", url);
    return () => URL.revokeObjectURL(url);
  }, [picture]);

  return (
    <svg aria-hidden="true" viewBox={`0 0 ${size.width} ${size.height}`} className="pointer-events-none absolute inset-0 size-full">
      {picture.kind === "photo"
        ? <image ref={photo} width={size.width} height={size.height} />
        : <Illustration scene={picture.scene} />}
      {marker && (
        <g transform={`translate(${marker.x * size.width} ${marker.y * size.height}) scale(${radius(marker, size) / 60})`}>
          {clue === "stain" && (
            <g fill="#282929" opacity=".78">
              <path d="M-46 1q2-9 26-9c-6-11 34-12 37-5 4 7 29 2 28 14s-21 9-33 13-55 1-58-13Z" />
              <ellipse cx="-26" cy="24" rx="8" ry="4" /><ellipse cx="32" cy="-20" rx="6" ry="3" />
              <path stroke="#94958b" strokeWidth="2" d="M-25 4h23m4 0h8" />
            </g>
          )}
          {clue === "line" && (
            <path fill="none" stroke="#262521" strokeWidth="4" d="M-43-27l19 24 12-2L3 10l6-4 17 14 16 4M-12-5l4-14 9-4" />
          )}
          {reveal && (
            <>
              <circle r="60" stroke="#0f151c" strokeWidth="5" fill="none" vectorEffect="non-scaling-stroke" />
              <circle r="60" stroke="#ffbb33" strokeWidth="3" fill="none" vectorEffect="non-scaling-stroke" />
            </>
          )}
        </g>
      )}
    </svg>
  );
}

function position(point: Point) {
  return { left: `${100 * point.x}%`, top: `${100 * point.y}%` };
}

export function Board({ station, pick, guess, reveal = false }: {
  station: Station;
  pick?: (point: Point) => void;
  guess?: Point;
  reveal?: boolean;
}) {
  const help = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLButtonElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);
  const [cursor, setCursor] = useState(CENTER);
  const [zoom, setZoom] = useState(1);
  const { width, height } = dimensions(station.picture);

  function resize(next: number) {
    const view = viewport.current!;
    const board = image.current!;
    const x = (view.scrollLeft + view.clientWidth / 2 - board.offsetLeft) / board.offsetWidth;
    const y = (view.scrollTop + view.clientHeight / 2) / board.offsetHeight;
    setZoom(next);
    requestAnimationFrame(() => {
      view.scrollLeft = x * board.offsetWidth - view.clientWidth / 2;
      view.scrollTop = y * board.offsetHeight - view.clientHeight / 2;
    });
  }

  const tool = "h-10 min-w-10 cursor-pointer rounded px-2 text-sm hover:bg-surface-2 disabled:opacity-40";
  const dot = "pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full";
  return (
    <div className="min-w-0">
      <div ref={viewport} tabIndex={zoom > 1 && !pick ? 0 : undefined} className="relative max-h-[60dvh] overflow-auto rounded-xl border border-border-strong bg-scope-void">
        <button ref={image} type="button" aria-label="Inspection view" aria-describedby={help} disabled={!pick}
          className="group relative mx-auto block cursor-crosshair overflow-hidden p-0 disabled:cursor-default"
          style={{ width: `min(${zoom * 100}%, ${60 * zoom * width / height}dvh)`, aspectRatio: `${width} / ${height}` }}
          onKeyDown={event => {
            const next = movePoint(cursor, event.key, event.shiftKey);
            if (!next) return;
            event.preventDefault();
            setCursor(next);
            requestAnimationFrame(() => cursorRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" }));
          }}
          onClick={event => {
            const point = event.detail === 0 ? cursor
              : photoPoint(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());
            setCursor(point);
            pick?.(point);
          }}>
          <Scene station={station} reveal={reveal} />
          {guess && <span aria-hidden="true" style={position(guess)} className={`${dot} size-3 border-2 border-white bg-sky-500 ring-1 ring-black`} />}
          {pick && (
            <span ref={cursorRef} aria-hidden="true" style={position(cursor)}
              className={`${dot} hidden size-7 scroll-m-5 place-items-center border-2 border-white ring-1 ring-black group-focus-visible:grid`}>
              <span className="size-1 rounded-full bg-white ring-1 ring-black" />
            </span>
          )}
        </button>
      </div>
      <div className="mt-1 flex items-center gap-1">
        <button className={tool} type="button" disabled={zoom <= 1} onClick={() => resize(zoom / 2)} aria-label="Zoom out">−</button>
        <button className={tool} type="button" onClick={() => resize(1)} aria-label="Fit view">{zoom === 1 ? "Fit" : `${zoom}×`}</button>
        <button className={tool} type="button" disabled={zoom >= 4} onClick={() => resize(zoom * 2)} aria-label="Zoom in">+</button>
        <p id={help} className={`ml-auto text-right ${hint}`}>
          {pick ? "Tap to mark, or use arrows and Enter. Shift moves faster." : "Zoom in and scroll to inspect."}
        </p>
      </div>
    </div>
  );
}
