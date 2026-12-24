import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { defaultObjective, type FocusReview } from "@/lib/practice/flight/landingLesson/focus";
import { sample } from "@/lib/practice/flight/landingLesson/focus/geometry";
import { initial } from "@/lib/practice/flight/pattern/fixtures";
import { ApproachReview, ObjectivePicker } from "./Focus";

const objective = { ...defaultObjective, expectation: "fall" as const, workload: "<pause> copy" };
const s = sample(1, "blocks", initial("final"), "off", false);
const review: FocusReview = {
  objective, truncated: false,
  visits: [{
    destination: "alder", transit: true, since: 1,
    work: { firstHeard: 400, firstNote: 600, firstCall: { tick: 500, status: "blocked", id: 1, finished: 560 } },
    approaches: [
      { circuit: 1, samples: [], changeDeg: null, goAround: 800 },
      { circuit: 2, samples: [{ ...s, angleDeg: null, indicatedKt: null }], changeDeg: null },
    ],
  }],
};
const render = (previous?: FocusReview) => renderToStaticMarkup(createElement(ApproachReview, { review, previous }));

it("offers a prediction without a measured result or a prefilled recollection", () => {
  const setup = renderToStaticMarkup(createElement(ObjectivePicker, { value: objective, onChange: () => {} }));
  expect(setup).toContain("Watch on Runway 27");
  expect(setup).not.toMatch(/recall|fixed view|ATIS received/);
  const html = render();
  expect(html).toContain("Your plan · Broad blocks · Fall");
  expect(html).toContain("&lt;pause&gt; copy");
  expect(html).toMatch(/option[^>]*selected[^>]*>Leave blank/);
  expect(html.indexOf("What do you recall")).toBeLessThan(html.indexOf("Compare the fixed view"));
});

it("distinguishes incomplete sightlines, missed stations, blocked calls and late notes", () => {
  const html = render();
  expect(html).toContain("Go-around 0:40.00");
  expect(html).toContain("No final samples");
  expect(html).toContain("No angle");
  expect(html).toContain("No sample");
  expect(html).toContain("Incomplete comparison");
  expect(html).toContain("0:25.00 · blocked");
  expect(html).toContain("Note saved 0:05.00 after that call");
});

it("pairs attempts only by visit and circuit with the same chosen reference", () => {
  expect(render(review)).toContain('aria-label="Prior trial"');
  expect(render({ ...review, visits: [{ ...review.visits[0], transit: false }] })).not.toContain('aria-label="Prior trial"');
  const html = render({ ...review, objective: { ...objective, aim: "numbers" }, truncated: true });
  expect(html).toContain("The reference changed");
  expect(html).not.toContain('aria-label="Prior trial"');
  expect(html).toContain("Record limit reached");
});

it("shows inherited readings once but retains the comparison after a new approach", () => {
  const leg = review.visits[0];
  const approach = { circuit: 1, changeDeg: null, end: "contact" as const, contactAt: 950, samples: [{ ...s, tick: 900 }] };
  const arrivals = { ...review, visits: [
    { ...leg, approaches: [approach] },
    { ...leg, since: 1600, work: {}, transit: false, approaches: [
      { ...approach, contactAt: 1750, samples: [{ ...s, tick: 1700 }] },
    ] },
  ] };
  const html = renderToStaticMarkup(createElement(ApproachReview, {
    review: arrivals, previous: arrivals, restored: { attemptNumber: 2, tick: 1000 },
  }));
  const tables = html.match(/<table .*?<\/table>/g) ?? [];
  expect(tables).toHaveLength(2);
  expect(tables[0]).toContain("Shared from Try 2");
  expect(tables[0]).not.toContain("Prior trial");
  expect(tables[1]).not.toContain("Shared from Try 2");
  expect(tables[1]).toContain("Prior trial");
  const work = html.split("Weather and Tower workload")[1].split("Which task")[0];
  expect(work.match(/Shared from Try 2/g)).toHaveLength(1);
  expect(work.match(/ATIS received/g)).toHaveLength(3);
  const restart = renderToStaticMarkup(createElement(ApproachReview, {
    review: arrivals, previous: arrivals, restored: { attemptNumber: 1, tick: 0 },
  }));
  expect(restart).not.toContain("Shared from");
  expect(restart.match(/Prior trial/g)).toHaveLength(2);
});

it("keeps each visit’s current and prior values together at the same distances", () => {
  function completed(delta: number): FocusReview {
    const approach = {
      circuit: 1, changeDeg: delta, samples: [
        { ...s, at: 1 as const, angleDeg: -7.5 },
        { ...s, at: 0.5 as const, angleDeg: -7.5 + delta / 2 },
        { ...s, at: 0.2 as const, angleDeg: -7.5 + delta },
      ],
    };
    const main = { ...review.visits[0], approaches: [approach] };
    return { ...review, visits: [main, { ...main, since: 500, transit: false }, { ...main, since: 900, destination: "copper" }] };
  }
  const html = renderToStaticMarkup(createElement(ApproachReview, { review: completed(.2), previous: completed(-1) }));
  const rows = Array.from(html.matchAll(/<table .*?<\/table>/g), ([line]) => line.replace(/<[^>]*>/g, " "));
  expect(rows).toHaveLength(3);
  for (const row of rows) {
    expect(row).toMatch(/NM\s+Now\s+Prior/);
    expect(row).toMatch(/0.2\s+-7.30°\s+-8.50°/);
    expect(row).toMatch(/Net\s+0.20° higher\s+1.00° lower/);
  }
});

it("keeps the abandoned transit once after diverting and restarting at the Lake stand", () => {
  const leg = review.visits[0];
  const diverted: FocusReview = { ...review, visits: [
    { ...leg, work: { firstHeard: 400 }, approaches: [] },
    { ...leg, since: 1001, work: { firstHeard: 1600 }, destination: "copper", approaches: [
      { circuit: 1, changeDeg: null, samples: [], end: "contact", contactAt: 3000 },
    ] },
  ] };
  function from(tick: number) {
    const html = renderToStaticMarkup(createElement(ApproachReview, {
      review: diverted, previous: diverted, restored: { attemptNumber: 1, tick },
    }));
    return html.split("Weather and Tower workload")[1].split("Which task")[0];
  }
  expect(from(800)).not.toContain("Shared from");
  expect(from(4000).match(/Shared from Try 1/g)).toHaveLength(2);
  expect(from(4000).match(/ATIS received/g)).toHaveLength(2);
});
