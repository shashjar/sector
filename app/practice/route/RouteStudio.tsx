"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import type { LonLat } from "@/lib/airspace";
import { emptyBriefing, routeIssue, summarize, topics, type Checkpoint } from "@/lib/practice/route";
import { RouteNotes, type Tab } from "./RouteNotes";

const RouteChart = dynamic(() => import("./RouteChart"), {
  ssr: false,
  loading: () => <p role="status" className="m-auto text-sm text-text-dim">Preparing the sectional…</p>,
});

export function RouteStudio() {
  const cameraRef = useRef<MapRef>(null);
  const [points, setPoints] = useState<Checkpoint[]>([]);
  const [selected, setSelected] = useState(0);
  const [briefing, setBriefing] = useState(emptyBriefing);
  const [stale, setStale] = useState(false);
  const [issue, setIssue] = useState("");
  const [moving, setMoving] = useState(false);
  const [tab, setTab] = useState<Tab>("Points");
  const [notesOpen, setNotesOpen] = useState(false);
  const summary = useMemo(() => summarize(points), [points]);
  const written = topics.some((key) => briefing[key].trim());

  function cancelMove() {
    setMoving(false);
    setIssue("");
  }

  function editGeometry(next: Checkpoint[], index: number) {
    const error = routeIssue(next);
    if (error) {
      setIssue(error);
      return;
    }
    if (written || (next.length <= points.length && next.some((point) => point.reason.trim()))) setStale(true);
    setPoints(next);
    setSelected(index);
    cancelMove();
  }

  function place(position: LonLat, airport?: string) {
    if (moving) {
      const next = points.map((point, i) => {
        if (i !== selected) return point;
        // Preserve hand-written labels while dropping a previous airport's
        // automatically suggested name when its position no longer applies.
        const custom = point.name.trim() && point.name !== point.airport;
        return { ...point, position, airport, name: custom ? point.name : airport ?? "" };
      });
      editGeometry(next, selected);
    } else {
      editGeometry([...points, { position, airport, name: airport ?? "", reason: "" }], points.length);
    }
    setTab("Points");
  }

  function remove(index: number) {
    const item = points[index];
    if (!item) return;
    if ((item.name || item.reason) && !window.confirm(`Remove checkpoint ${index + 1} and its notes?`)) return;
    const next = points.filter((_, i) => i !== index);
    editGeometry(next, Math.max(0, Math.min(index, next.length - 1)));
  }

  function select(index: number) {
    setSelected(index);
    setTab("Points");
    setNotesOpen(true);
    cancelMove();
    cameraRef.current?.jumpTo({ center: points[index].position });
  }

  function center(move: boolean) {
    setMoving(move);
    setIssue("");
    setNotesOpen(false);
    const map = cameraRef.current;
    if (map) {
      map.jumpTo({ center: points[selected].position, zoom: Math.max(9, map.getZoom()) });
      requestAnimationFrame(() => map.getCanvas().focus({ preventScroll: true }));
    }
  }

  function clear() {
    if (!window.confirm("Clear this route and all briefing notes?")) return;
    setPoints([]);
    setSelected(0);
    setBriefing(emptyBriefing);
    setStale(false);
    setTab("Points");
    cancelMove();
    setNotesOpen(false);
  }

  return (
    <main className="flex h-dvh flex-col bg-bg text-text">
      <header className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-x-2 border-b border-border bg-surface px-3 md:min-h-14 md:px-5">
        <div className="flex items-center gap-4">
          <Link href="/practice" prefetch={false} className="py-2 text-sm text-text-dim hover:text-text" onNavigate={(event) => {
            if ((points.length || written) && !window.confirm("Leave and discard this route and briefing?")) event.preventDefault();
          }}>← Practice</Link>
          <h1 className="border-l border-border-strong pl-4 text-sm font-medium max-md:sr-only">Sectional route practice</h1>
        </div>
        <span className="rounded border border-accent/40 bg-accent-wash px-2 py-1 font-mono text-[0.68rem] tracking-widest text-accent-bright uppercase">Study only</span>
        <button className="min-h-10 rounded px-2 text-sm font-medium text-accent-bright hover:bg-surface-2 md:hidden"
          aria-controls="route-notes" aria-expanded={notesOpen} onClick={() => setNotesOpen(!notesOpen)}>
          {notesOpen ? "Chart" : "Notes"} {points.length > 0 && `(${points.length})`}
        </button>
      </header>

      <div className="relative grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_21rem] lg:grid-cols-[minmax(0,1fr)_23rem]">
        <section aria-label="Route chart" className={`flex min-w-0 flex-col ${notesOpen ? "max-md:invisible" : ""}`}>
          <RouteChart cameraRef={cameraRef} points={points} summary={summary} selected={selected} moving={moving}
            issue={issue} place={place} select={select} removeLast={() => remove(points.length - 1)} cancelMove={cancelMove} />
        </section>
        <aside id="route-notes" aria-label="Route notes"
          className={`min-h-0 flex-col border-l border-border bg-surface max-md:absolute max-md:inset-0 max-md:z-20 md:flex ${notesOpen ? "flex" : "hidden"}`}>
          <RouteNotes points={points} selected={selected} summary={summary} select={select} center={center} issue={issue}
            tab={tab} switchTo={(value) => { setTab(value); cancelMove(); }}
            patch={(patch) => setPoints(points.map((point, i) => i === selected ? { ...point, ...patch } : point))}
            remove={() => remove(selected)} clear={clear} briefing={briefing}
            answer={(topic, text) => setBriefing({ ...briefing, [topic]: text })} stale={stale} dismiss={() => setStale(false)} />
        </aside>
      </div>
    </main>
  );
}
