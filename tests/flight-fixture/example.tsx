import { lazy } from "react";
import { createRoot } from "react-dom/client";
import { FlightRoom, type FlightLesson } from "@/app/practice/flight/FlightRoom";
import { createSession, parked } from "@/lib/practice/flight/session";

const sample: FlightLesson<string, string, never, string> = {
  title: "Fixture",
  briefing: "Submit a private test response.",
  start: run => createSession<string, string, never>(run, {
    ...parked, world: "",
    change: (world, action) => action.source !== "pilot" ? { world } : {
      world: world + action.command, suspend: action.command === "conflict",
      evidence: [{ source: "pilot", kind: "submitted", entity: "own" }],
    },
  }),
  observe: world => world,
  slots: {
    radio: lazy(() => import("./Editor")),
    coach: lazy(async () => { throw new Error("Deliberately absent"); }),
    review: ({ seat, history }) => <p>{history.length} submissions · {seat}</p>,
  },
};

createRoot(document.getElementById("fixture")!).render(<FlightRoom lesson={sample} />);
