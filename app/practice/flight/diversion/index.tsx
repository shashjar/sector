import { createContext, useContext } from "react";
import {
  changingPlan, comparePlan, observePlan, practicePlan, type Command, type World,
} from "@/lib/practice/flight/diversion";
import { exercise } from "@/lib/practice/flight/diversion/lesson";
import type { HomeCommand, HomeEvent, HomeReview, HomeView, World as Local } from "@/lib/practice/flight/homePhase";
import { FlightRoom, type FlightLesson, type FlightReview } from "../FlightRoom";
import { Review } from "../outbound/Review";
import { Watch, type Controls } from "./Card";
import { Discussion } from "./Discussion";

type Base = FlightLesson<Local, HomeCommand, HomeEvent, HomeView, HomeReview>;
type Plan = FlightLesson<World, Command, HomeEvent, ReturnType<typeof observePlan>, ReturnType<typeof comparePlan>>;
const Cockpit = createContext<Base | null>(null);

function Priority(controls: Controls) {
  const Action = useContext(Cockpit)?.priority;
  return Action ? <Action {...controls} /> : null;
}

function Station(controls: Controls) {
  const Workspace = useContext(Cockpit)?.workspace;
  if (!Workspace) throw new Error("Missing local flight station");
  return <Watch value={controls}><Workspace {...controls} /></Watch>;
}

function Compare(review: FlightReview<ReturnType<typeof observePlan>, ReturnType<typeof comparePlan>>) {
  return <Review {...review} discussion={<Discussion attempts={[review, ...review.previous.toReversed()]} />} />;
}

// Only this opt-in flight carries the extra controller state. Keep the
// regular entry, prepared prefix, priority controls and physical workspace.
function changing(lesson: Base): Plan {
  const { replay, prepare, start, chooser, illustration, priority, measure, reportsConflict, retryFromEntry } = lesson;
  return {
    title: exercise.title, briefing: exercise.event + " Use Card to request an update or stop to discuss.",
    timing: lesson.timing, learning: lesson.learning,
    chooser, illustration, priority: priority && Priority, measure, reportsConflict, retryFromEntry,
    start: id => changingPlan(start(id)),
    replay: replay && { label: replay.label, *prepare(id) { return changingPlan(yield* replay.prepare(id)); } },
    prepare: prepare && (enter => prepare(factory => enter(id => changingPlan(factory(id))))),
    observe: observePlan, compare: comparePlan, practicePoint: practicePlan, workspace: Station, slots: { review: Compare },
  };
}

export function LocalRoom({ lesson, enabled }: { lesson: Base; enabled: boolean }) {
  return <Cockpit value={lesson}>
    {enabled ? <FlightRoom lesson={changing(lesson)} /> : <FlightRoom lesson={lesson} />}
  </Cockpit>;
}
