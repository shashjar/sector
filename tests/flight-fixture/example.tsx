import { lazy } from "react";
import { createRoot } from "react-dom/client";
import { FlightRoom, type FlightLesson } from "@/app/practice/flight/FlightRoom";
import { createSession, parked } from "@/lib/practice/flight/session";

const sample: FlightLesson<string, string, never, string> = {
  title: "Fixture",
  briefing: "Submit a private test response.",
  start: run => createSession<string, string, never>(run, {
    ...parked, world: "",
    change(world, action) {
      if (action.source !== "pilot") return { world };
      if (action.command === "observed") {
        return { world, evidence: [{ source: "session", kind: "observed", entity: "camera" }] };
      }
      return {
        world: world + action.command, suspend: action.command === "conflict",
        evidence: [{ source: "pilot", kind: "submitted", entity: "own" }],
      };
    },
  }),
  observe: world => world,
  measure: () => "observed",
  slots: {
    radio: lazy(() => import("./Editor")),
    coach: lazy(async () => { throw new Error("Deliberately absent"); }),
    review: ({ seat, history }) => <>
      <p>{history.filter(row => row.kind === "submitted").length} submissions · {seat}</p>
      <p>Observed at {history.filter(row => row.kind === "observed").map(row => row.tick).join(", ")}</p>
    </>,
  },
};

createRoot(document.getElementById("fixture")!).render(<FlightRoom lesson={sample} />);
