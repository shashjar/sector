"use client";

import { useEffect, useRef } from "react";
import { observe, start, type Command, type View, type World } from "@/lib/practice/flight/airwork";
import type { FlightLesson } from "../FlightRoom";
import { Brief } from "./Brief";
import { FlightControls, Scan } from "./Controls";
import { Review } from "./Review";
import { Outside } from "./View";
import { climb, type Controls } from "./common";

// Wide screens and short landscape phones keep the yoke beside the view.
// On a taller phone the controls scroll underneath the stationary view.
// At large type sizes use one continuous column again.
const layout = [
  "mx-auto grid w-full max-w-[128rem] grid-cols-[minmax(0,1fr)] items-start bg-surface",
  "lg:grid-cols-[minmax(0,1fr)_23rem] @min-[34rem]/room:[@media(max-height:30rem)]:grid-cols-[minmax(0,1fr)_17rem]",
  "@min-[19rem]/room:max-lg:[@media(min-height:36rem)]:h-full @min-[19rem]/room:max-lg:[@media(min-height:36rem)]:grid-rows-[auto_minmax(0,1fr)]",
].join(" ");

function Workspace(controls: Controls) {
  const start = useRef<HTMLDivElement>(null);
  // A touch user enters from the bottom of a long briefing. Return to the
  // windshield on first entry and each retry, before the first frame.
  useEffect(() => {
    const frame = requestAnimationFrame(() => start.current?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div className="@container/room min-h-0 flex-1">
      <div ref={start} className={layout}>
        <div className="min-w-0 lg:sticky lg:top-0 @min-[34rem]/room:[@media(max-height:30rem)]:sticky @min-[34rem]/room:[@media(max-height:30rem)]:top-0">
          <Outside controls={controls} />
          <Scan view={controls.seat} />
        </div>
        <div className="min-w-0 @min-[19rem]/room:max-lg:[@media(min-height:36rem)]:max-h-full @min-[19rem]/room:max-lg:[@media(min-height:36rem)]:overflow-y-auto">
          <FlightControls controls={controls} />
        </div>
      </div>
    </div>
  );
}

export const airworkLesson: FlightLesson<World, Command, never, View> = {
  title: climb.title,
  briefing: "You’ll enter paused with the engine running. Control pitch, roll, throttle and trim. Stop at any time to review or try again.",
  chooser: <Brief />,
  workspace: Workspace,
  retryFromEntry: true,
  slots: { review: Review },
  start, observe,
};
