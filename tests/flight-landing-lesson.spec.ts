import { expect, test, type Page } from "@playwright/test";
import { crossPilot } from "./flight-fixture/crossCountry";
import { repeatTaxi } from "./flight-fixture/repeatTaxi";
import { repeatDeparture } from "./flight-fixture/repeatDeparture";
import { isolated } from "./flight-fixture/isolation";
import { capture } from "./flight-fixture/localFlight";
import { manualFrames } from "./flight-fixture/manualFrames";

test.skip(process.env.SECTOR_FLIGHT_PREVIEW !== "1", "Requires the flight preview build");
test.describe.configure({ timeout: 450_000 });

async function start(page: Page, base: string, touch = false, seated = false) {
  page.setDefaultTimeout(14_000);
  const clean = await isolated(page, base);
  const p = crossPilot(page, touch);
  await page.goto("/practice/flight");
  const menu = page.getByRole("group", { name: "Choose a lesson" });
  await expect(menu.getByRole("radio", { name: "First call" })).toBeChecked();
  if (touch) await menu.getByText("Landing practice", { exact: true }).tap();
  else await menu.getByRole("radio", { name: "Landing practice" }).press("Space");
  await expect(page.getByRole("heading", { name: "One more landing?" })).toBeVisible();
  const pace = page.getByRole("combobox", { name: "Pace", exact: true });
  await expect(pace).toHaveValue("live");
  await expect(page.getByLabel("End checks")).toHaveValue("question");
  await expect(page.getByLabel("Watch on Runway 27")).toHaveValue("blocks");
  if (!seated) await pace.selectOption("steps");
  await capture(page, "setup");
  await p.hit("Enter simulation");
  await expect(p.b("Resume")).toBeEnabled();
  await expect(p.center).toContainText("Center 122.450", { timeout: 45_000 });
  expect(await p.number()).toBe(0);
  if (!seated) await expect(page.locator("canvas")).toHaveCount(0);
  return { ...p, clean };
}

type Pilot = Awaited<ReturnType<typeof start>>;
async function west(page: Page, p: Pilot) {
  await p.viaduct("normal");
  await p.quarry();
  await p.echo();
  await p.west();
  await p.hit("End checks");
  await expect(p.b("One more circuit")).toBeEnabled();
  await expect(p.b("Return to Copper Lake")).toBeEnabled();
  await expect(page.getByRole("heading", { name: "At West ramp" })).toBeVisible();
  await capture(page, "west");
}

async function interrupted(page: Page, p: Pilot, touch: boolean, change: boolean) {
  const sheet = page.getByRole("region", { name: "End checks" });
  await expect(sheet).toContainText("Checks set aside");
  await expect(page.getByRole("heading", { name: "A question from the instructor" })).toBeFocused();
  await expect(page.getByText(/Which call took priority on arrival/)).toBeInViewport({ ratio: 1 });
  await expect(p.b("Resume checks")).toBeInViewport();
  await expect(p.b("One more circuit")).toHaveCount(0);
  await capture(page, "question");
  if (change) {
    const brake = sheet.getByRole("button", { name: /Parking brake/ });
    for (const state of ["Released", "Set"]) {
      const before = await p.number();
      if (touch) await brake.tap();
      else await brake.press("Enter");
      await expect.poll(p.number).toBe(before + 1);
      await expect(brake).toContainText(state);
    }
  }
  await p.act("Resume checks");
  const next = change ? "Brake · Recheck" : "Engine · Check";
  await expect(p.b(next)).toBeEnabled();
  if (!touch) await expect(p.b(next)).toBeFocused();
  await capture(page, "resumed");
  if (change) await p.act("Brake · Recheck");
}

test("Forget route, arrival and workload drafts before the browser can restore this page", async ({ page, baseURL }) => {
  const clean = await isolated(page, baseURL!);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/practice/flight");
  const restore = () => page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  const enter = page.getByRole("button", { name: "Enter simulation" });
  const menu = page.getByRole("group", { name: "Choose a lesson" });
  await menu.getByRole("radio", { name: "Cross-country" }).press("Space");
  const route = page.locator("summary").filter({ hasText: "Brief your route and alternate" });
  await route.press("Enter");
  const notes = page.getByRole("textbox", { name: /Route brief/ });
  await notes.fill("Check the shelf before turning");
  await restore();
  await route.press("Enter");
  await expect(notes).toHaveValue("");

  await menu.getByRole("radio", { name: "Landing practice" }).press("Space");
  const aim = page.getByLabel("Watch on Runway 27");
  await expect(aim).toHaveValue("blocks");
  await menu.scrollIntoViewIfNeeded();
  await page.getByRole("heading", { name: "One more landing?" }).evaluate(h =>
    h.parentElement?.parentElement?.scrollIntoView({ block: "start" }));
  await capture(page, "laptop");
  await expect(enter).toBeInViewport({ ratio: 1 });
  await aim.selectOption("numbers");
  const plan = page.locator("summary").filter({ hasText: "Plan the flight and predict" });
  const workload = page.getByRole("textbox", { name: /traffic interrupts/ });
  const brief = page.getByRole("textbox", { name: /prompt an early stop/ });
  const prediction = page.getByLabel(/How do you expect it to move/);
  await plan.press("Enter");
  await brief.fill("Check fuel after turning");
  await workload.fill("Set aside my notes");
  await prediction.selectOption("rise");
  await page.getByRole("combobox", { name: "Pace", exact: true }).selectOption("steps");
  await enter.press("Enter");
  await expect(page.getByRole("button", { name: "Resume", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Stop", exact: true }).press("Enter");
  const objective = page.getByRole("region", { name: "Landing objective" });
  await expect(objective).toContainText("Set aside my notes");
  await expect(objective).toContainText("No arrival recorded");
  await restore();
  await expect(enter).toBeVisible();
  await expect(aim).toHaveValue("blocks");
  await plan.press("Enter");
  await expect(brief).toHaveValue("");
  await expect(workload).toHaveValue("");
  await expect(prediction).toHaveValue("unsure");
  await clean();
});

test("Seated in cruise · prepare a second receiver and stop without claiming a landing", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const p = await start(page, baseURL!, false, true);
  const deck = page.getByRole("region", { name: "Trainer A cockpit" });
  await expect(deck.locator("canvas").first()).toHaveAttribute("aria-busy", "false", { timeout: 45_000 });
  await capture(page, "entry");

  const advance = await manualFrames(page);
  const stack = page.getByRole("region", { name: "Radio stack" });
  await p.hit("Resume");
  await p.hit("Radios");
  await p.hit("COM 2");
  await advance(450);
  await expect(p.b("Edit COM 2 standby MHz, 124.575")).toBeEnabled();
  await p.hit("Increase COM 2 inner kHz");
  await advance(150);
  await expect(p.b("Edit COM 2 standby MHz, 124.600")).toBeEnabled();
  await p.hit("Transfer COM 2");
  await advance(150);
  await expect(stack.getByLabel("COM 2 active MHz")).toHaveText("124.600");
  await p.hit("Audio");
  await advance(400);
  await p.hit("Monitor COM 2");
  await advance(200);
  await expect(stack).toContainText("TX selected 1 · 122.450 · RX 1 + 2");
  await advance(40_000);
  const report = page.locator("details").filter({ hasText: "Last ATIS" });
  await report.locator("summary").press("Enter");
  await expect(report).toContainText(/Alder Bend information Alfa.*bird activity/i);
  await expect(report).not.toContainText("Incomplete");
  await expect(deck.locator("canvas").first()).toHaveAttribute("aria-busy", "false", { timeout: 30_000 });
  await capture(page, "monitor");
  await p.hit("Stop");
  await expect(page.getByRole("heading", { name: /Dam to Alder Bend · Flight incomplete/ })).toBeVisible();
  const objective = page.getByRole("region", { name: "Landing objective" });
  await expect(objective).toContainText("No approach recorded on this leg");
  await expect(objective).toContainText("First linked note · No record");
  await expect(objective).not.toContainText("ATIS received · No record");
  await expect(page.getByText(/Wheel contact/)).toHaveCount(0);
  await p.clean();
});

test.describe("Touch", () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true });

  test("stop before arrival and retry cruise without inheriting a later weather note", async ({ page, baseURL }) => {
    const p = await start(page, baseURL!, true);
    await p.hit("Resume");
    await p.hit("Radio");
    await p.tune(2, "124.600");
    await p.advance(45);
    await p.copy("Alfa", /Alder Bend information Alfa.*bird activity/i);
    const copied = await p.number();
    await p.hit("Stop");
    const heading = page.getByRole("heading", { name: /Dam to Alder Bend · Flight incomplete/ });
    await expect(heading).toBeVisible();
    await expect(page.getByText(/Wheel contact/)).toHaveCount(0);
    await p.hit("Practice from cruise before contact");
    await expect(p.b("Resume")).toBeEnabled();
    expect(await p.number()).toBeLessThan(copied);
    await p.hit("Resume");
    await p.advance(10);
    await p.hit("Stop");
    await expect(heading).toBeVisible();
    const work = page.locator("summary").filter({ hasText: "Weather and Tower workload" });
    await work.tap();
    const record = page.locator("details").filter({ has: work });
    // Both trials heard the report. Only the previous one saved a copy.
    await expect(record.getByText(/ATIS received · \d/)).toHaveText([
      /First linked note · No record/, /First linked note · 0:45/,
    ]);
    await expect(record).not.toContainText("Shared from");
    await expect(page.getByText(/Wheel contact/)).toHaveCount(0);
    await record.evaluate(el => el.scrollIntoView({ block: "center" }));
    await capture(page, "cruise-retry");
    await p.clean();
  });

  test("interrupt the first shutdown, change the brake and retry with the question off", async ({ page, baseURL }) => {
    const p = await start(page, baseURL!, true);
    await west(page, p);
    const at = await p.number();
    await p.hit("One more circuit");
    const why = page.getByRole("textbox", { name: /Why continue/ });
    const plan = page.getByRole("textbox", { name: /Revised arrival plan/ });
    await expect(why).toBeFocused();
    await expect(p.b("Save plan and resume")).toBeDisabled();
    await why.fill("Compare the gap again");
    await plan.fill("Left traffic.");
    await plan.press("Escape");
    await expect(p.b("One more circuit")).toBeFocused();
    await p.hit("Return to Copper Lake");
    await expect(why).toHaveValue("");
    await expect(plan).toHaveValue("");
    await expect(p.b("Save plan and resume")).toBeDisabled();
    await p.hit("Cancel");
    await expect(p.b("Return to Copper Lake")).toBeFocused();
    await p.hit("One more circuit");
    await expect(why).toHaveValue("Compare the gap again");
    await expect(plan).toHaveValue("Left traffic.");
    await p.hit("Cancel");
    await expect(p.b("One more circuit")).toBeFocused();
    await expect(p.b("Resume")).toBeEnabled();
    expect(await p.number()).toBe(at);
    await p.hit("Resume");
    await p.shutdown(() => interrupted(page, p, true, true));
    await p.hit("Review flight");
    await expect(page.getByRole("heading", { name: "West ramp · Airplane secured" })).toBeVisible();
    const review = page.locator("summary").filter({ hasText: /End checks · What/ });
    await review.tap();
    await expect(page.getByText("First open group was “Brake”", { exact: false })).toBeVisible();
    await review.evaluate(el => el.scrollIntoView({ block: "center" }));
    await capture(page, "review");
    await expect(page.getByText(/Earlier calls and measurements/)).toHaveCount(0);
    await p.hit("Practice from West after arrival");
    await expect(p.b("Resume")).toBeVisible();
    await p.hit("End checks");
    const option = page.getByLabel("Interrupt my end checks");
    await expect(option).toBeChecked();
    const restored = await p.number();
    const checkpoint = (await page.getByRole("timer").innerText()).replace(/^0(?=\d:)/, "");
    expect(restored).toBeLessThanOrEqual(at);
    await option.tap();
    await expect(option).not.toBeChecked();
    await expect.poll(p.number).toBe(restored + 1);
    await p.hit("Resume");
    await p.shutdown();
    await p.hit("Review flight");
    await review.tap();
    const quiet = page.getByText("Question off", { exact: true });
    await expect(quiet).toBeVisible();
    await expect(page.getByText(/Question after verifying “Brake”/)).toBeVisible();
    await quiet.evaluate(el => el.scrollIntoView({ block: "center" }));
    await expect(quiet).toBeInViewport();
    await capture(page, "quiet");
    await expect(page.getByText("Resumed at " + checkpoint + " from Try 1. Earlier calls and measurements", { exact: false })).toBeVisible();
    const compare = page.locator("summary").filter({ hasText: "Compare the fixed view" });
    await compare.tap();
    const table = page.getByRole("table", { name: /Alder Bend · Approach 1.*Shared from Try 1/ });
    await expect(table).toBeVisible();
    await expect(table.getByRole("columnheader", { name: "Prior trial" })).toHaveCount(0);
    await table.evaluate(el => el.scrollIntoView({ block: "center" }));
    await expect(table).toBeInViewport({ ratio: 1 });
    await capture(page, "shared-flight");
    await compare.tap();
    const work = page.locator("details").filter({ has: page.locator("summary", { hasText: "Weather and Tower workload" }) });
    await work.locator("summary").tap();
    await expect(work.getByText("Shared from Try 1")).toBeVisible();
    await expect(work.getByText(/First Tower call/)).toHaveCount(1);
    await work.evaluate(el => el.scrollIntoView({ block: "center" }));
    await capture(page, "shared-weather");
    await p.clean();
  });
});

async function again(page: Page, p: Pilot, route: "pattern" | "home", touch = false) {
  const home = route === "home";
  const { hit, act, b } = p;
  await hit(home ? "Return to Copper Lake" : "One more circuit");
  await page.getByRole("textbox", { name: /Why continue/ }).fill(home ? "Fuel checked before returning." : "Compare the reference on final.");
  await expect(b("Save plan and resume")).toBeDisabled();
  await page.getByRole("textbox", { name: /Revised arrival plan/ }).fill(home
    ? "Check weather after talking to Center. Turn to South Fork, over Mill, plan Lima after 27."
    : "Left traffic, plan to leave at Echo after a full stop on 27.");
  await capture(page, route + "-plan");
  await act("Save plan and resume");
  await repeatTaxi(page, p, touch);
  await capture(page, route + "-bravo");
  await repeatDeparture(page, p, route, touch);
}

async function toLake(page: Page, p: Pilot) {
  const { hit, advance, tune, estimate, call, heading } = p;
  const receipt = page.getByRole("log", { name: "Latest Tower and Center channel receipt" });
  const plan = page.getByRole("region", { name: "Cruise plan" });
  await hit("Card");
  await expect(p.b("Divert to Copper Lake")).toHaveCount(0);
  await expect(plan).toContainText("Request a frequency change from Alder Bend Tower");
  await hit("Radio");
  const channel = page.getByRole("region", { name: "Alder Tower and Center radio" });
  // Selecting the destination tower cannot skip the first handoff.
  await tune(1, "118.650");
  await expect(channel).toContainText("Request a frequency change from Alder Bend Tower");
  await expect(channel).not.toContainText("return to Center");
  await expect(channel).toContainText("Copper Lake Tower selected early");
  await tune(1, "119.850");
  await expect(channel).not.toContainText("selected early");
  await call("Alder Bend Tower, Skyhawk 734KT, request frequency change to Lake Center.", 10, 3);
  await expect(receipt).toContainText(/contact Lake Center 122\.450/i);
  await call("Lake Center 122.450, Skyhawk 734KT.", 5);
  await tune(1, "122.450");
  await tune(2, "125.325");
  await call("Lake Center, Skyhawk 734KT, request Copper Lake.", 8);
  await expect(receipt).toContainText(/Lake Center, remain this frequency/i);
  await capture(page, "new-service");
  await hit("Card");
  await expect(plan).toContainText("Lake Center heard");
  await expect(plan).not.toContainText("Stay with Alder Tower");
  await estimate("southFork", -5.6, 0, 10, 3);
  await heading(186);
  await hit("Chart");
  await expect(page.getByText(/Home via Bridge/)).toBeVisible();
  await capture(page, "homeward");
  await advance(60, 60, 60, 60, 60, 60);
  await hit("Radio");
  // The strip times out. Retrieve the actual handoff in the channel history.
  await expect(channel).toContainText(/change to Copper Lake Tower 118\.650, report over Mill/i);
  await call("Copper Lake Tower 118.650, report over Mill, N734KT.", 10);
  await p.copy("Alfa", /Copper Lake information Alfa.*Lake activity/i);
  await advance(60, 60, 60, 30, 5);
  await hit("Card");
  await expect(plan).toContainText("Center’s instruction received");
  await expect(plan).not.toContainText(/Stay with Alder Tower|Request a frequency change/);
  await p.mark("southFork", false);
  await capture(page, "south-fork");
  await p.mill();
  await p.lima();
  await p.lake();
}

test("From Dam via a further full stop and two taxi-backs to securing at home", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const p = await start(page, baseURL!);
  await west(page, p);
  await again(page, p, "pattern");
  await p.hit("End checks");
  await expect(p.b("One more circuit")).toHaveCount(0);
  await again(page, p, "home");
  await toLake(page, p);
  const arrival = await p.number();
  expect(arrival).toBeGreaterThan(80 * 60 * 20);
  await p.shutdown(() => interrupted(page, p, false, false));
  await p.hit("Review flight");
  await expect(page.getByRole("heading", { name: "Lake apron · Airplane secured" })).toBeVisible();
  await expect(page.locator("summary").filter({ hasText: "Wheel contact" })).toHaveCount(3);
  await expect(page.getByText(/7 · Return to Copper Lake/)).toBeVisible();
  await capture(page, "complete");
  await page.locator("summary").filter({ hasText: "Compare the fixed view" }).first().press("Enter");
  await capture(page, "angles");
  await page.locator("summary").filter({ hasText: /End checks · What/ }).press("Enter");
  await expect(page.getByText(/First open group was “Engine”/)).toBeVisible();
  await p.clean();
});
