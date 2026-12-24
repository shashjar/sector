import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { stand } from "@/lib/practice/flight/landingLesson/checks";
import { flyWest, LessonPilot } from "@/lib/practice/flight/landingLesson/replay";
import { reviewLesson, type Review as Result } from "@/lib/practice/flight/landingLesson/view";
import { Review } from "./Review";

const render = (result: Result, previous: Result | null = null) =>
  renderToStaticMarkup(createElement(Review, { result, previous })).replace(/<[^>]+>/g, "");

it("reports the last actual phase, with no invented leg, contact or question at entry", () => {
  const html = render(reviewLesson(new LessonPilot().current));
  expect(html).toContain("Flight incomplete");
  expect(html).toContain("No arrival recorded");
  expect(html).toContain("Question planned but never delivered");
  expect(html).not.toMatch(/Wheel contact|Previous flight|Return to Copper Lake|Airplane secured/);
});

it("distinguishes ending at West, continuing, and returning to the actual open check", () => {
  const west = flyWest().point();
  const p = west();
  const opening = reviewLesson(p.current);
  expect(render(opening)).toContain("West ramp · Shutdown incomplete");
  p.choose("pattern");
  const taxi = render(reviewLesson(p.current));
  expect(taxi).toContain("West ramp · Continued before shutdown");
  expect(taxi).toContain("2 · Taxi for closed traffic");
  expect(taxi).not.toContain("Ground exchange and notes");
  expect(taxi).not.toContain("Compare track and estimates");
  expect(taxi.match(/Wheel contact/g)).toHaveLength(1);
  expect(taxi).not.toContain("Airplane secured");

  const interrupted = west();
  interrupted.checks({ kind: "switch", control: "parkingBrake" });
  interrupted.checks({ kind: "check", index: 0, revision: stand(interrupted.active)!.sheet.revision });
  const pending = render(reviewLesson(interrupted.current));
  expect(pending).toContain("Question after verifying “Brake”");
  expect(pending).toContain("No return to the checks recorded.");
  interrupted.checks({ kind: "switch", control: "parkingBrake" });
  interrupted.checks({ kind: "switch", control: "parkingBrake" });
  interrupted.checks({ kind: "resume" });
  const other = west();
  other.decide({ kind: "interrupt", enabled: false });
  const comparison = render(reviewLesson(interrupted.current), reviewLesson(other.current));
  expect(comparison).toContain("First open group was “Brake”");
  expect(comparison).toContain("Question off");
  expect(comparison).toContain("Previous flight · West ramp · Shutdown incomplete");
}, 60_000);

it("keeps the same elapsed clock beyond an hour in both disclosure and interruption labels", () => {
  const initial = reviewLesson(new LessonPilot().current);
  if (initial.last.kind !== "route") throw new Error("Missing cruise");
  const { record } = initial.last;
  const navigation = { ...record.navigation, last: { ...record.navigation.last, tick: 101_175 } };
  const long: Result = {
    ...initial, last: { ...initial.last, record: { ...record, navigation } },
    checks: { enabled: true, event: { tick: 72_000, verified: "Brake", resumed: 72_001, next: "Engine" } },
  };
  const html = render(long);
  expect(html).toContain("Through 84:18.75");
  expect(html).toContain("60:00.00 · Question");
  expect(html).toContain("60:00.05 · Resumed");
});
