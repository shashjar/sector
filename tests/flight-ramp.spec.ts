import { expect, test, type Page } from "@playwright/test";
import { isolated } from "./flight-fixture/isolation";

const request = "Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.";
const initial = "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of runway 27, N734KT.";
const repeat = "Ground, N734KT, say again.";
const stopped = "Alpha, hold short of Runway 18, N734KT.";
const crossing = "Cross Runway 18 at Alpha, taxi via Alpha, Bravo, hold short of 27 at Bravo, N734KT.";
const charlie = "Via Alpha, Charlie, hold short of 27 at Charlie, N734KT.";
const b = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });

// A default build deliberately returns 404 here. flight-room.spec.ts
// verifies that boundary in both builds.
test.skip(process.env.SECTOR_FLIGHT_PREVIEW !== "1", "Requires the flight preview build");
test.describe.configure({ timeout: 240_000 });

// The long taxi lasts several minutes. Deliver ordinary animation frames
// in batches between pilot decisions. Only the delay case exceeds the
// room's 250 ms lag limit. No edits to world, controls, radio or position.
// Browser interactions, React commits and images still use real DOM nodes.
async function manualFrames(page: Page) {
  await page.evaluate(() => {
    let now = performance.now(), next = 0;
    const queued = new Map<number, FrameRequestCallback>();
    Object.defineProperty(performance, "now", { configurable: true, value: () => now });
    window.requestAnimationFrame = callback => {
      queued.set(++next, callback);
      return next;
    };
    window.cancelAnimationFrame = id => { queued.delete(id); };
    Reflect.set(window, "stepFrames", (ms: number, stall = false) => {
      do {
        const dt = stall ? ms : Math.min(ms, 200);
        now += dt;
        const ids = [...queued.keys()];
        for (const id of ids) {
          const next = queued.get(id);
          queued.delete(id);
          next?.(now);
        }
        ms -= dt;
      } while (ms > 0);
    });
  });
  return async (ms = 50) => {
    await page.evaluate(n => Reflect.get(window, "stepFrames")(n), ms);
    // Let pending React commits reach the canvas before another gesture.
    await page.evaluate(() => new Promise<void>(resolve => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => { port1.close(); port2.close(); resolve(); };
      port2.postMessage("");
    }));
    await page.evaluate(() => Reflect.get(window, "stepFrames")(0));
  };
}

async function enter(page: Page, baseURL: string, scenario: string, phone = false, cold = false) {
  const clean = await isolated(page, baseURL);
  page.setDefaultTimeout(14_000);
  await page.goto("/practice/flight");
  const role = (name: string) => page.getByRole("radio", { name });
  const hit = (name: string | RegExp) => phone ? b(page, name).tap() : b(page, name).press("Enter");
  const choose = async (name: string) => phone ? page.getByText(name, { exact: true }).tap() : role(name).press("Space");
  await expect(role("First call")).toBeChecked();
  await choose("Ramp to hold");
  await expect(role("Cold cockpit")).toBeChecked();
  if (!cold) await choose("Already running");
  await page.getByLabel("Ground scenario").selectOption(scenario);
  await hit("Enter simulation");
  const deck = page.getByRole("region", { name: "Trainer A cockpit" });
  const taxi = page.getByRole("region", { name: "Taxi controls" });
  const timer = page.getByRole("timer");
  await expect(taxi).toContainText("West ramp");
  await expect(deck.locator("details p").first()).toContainText("is level", { timeout: 40_000 });
  await expect(deck.locator("canvas")).toBeInViewport({ ratio: 0.9 });
  const advance = await manualFrames(page);
  const act = async (name: string | RegExp, ms = 50) => { await hit(name); await advance(ms); };
  const log = page.getByRole("log", { name: "Ground caption" });
  const draft = page.getByRole("textbox", { name: "Your call" });
  const call = async (text: string, duration = 20_000) => {
    await hit("Your call");
    await draft.fill(text);
    if (await b(page, "Keep wording").isVisible()) await hit("Keep wording");
    await act("Send and resume", duration);
  };
  const copy = async () => {
    await hit("Radio");
    await hit("Tune radios");
    await act("Transfer COM 2");
    const monitor = page.getByRole("checkbox", { name: "MON 2" });
    if (phone) await monitor.tap();
    else await monitor.press("Space");
    await advance(23_000);
    await hit("Hide radios");
    await expect(page.getByRole("log", { name: "ATIS caption" })).toContainText("information Alfa");
  };
  const sketch = async (revision: "initial" | "hold" | "cross" | "charlie") => {
    await hit("Diagram");
    if (revision !== "cross" && revision !== "charlie") await hit(/Trace Alpha To Alpha west/);
    if (revision !== "hold" && revision !== "charlie") {
      await hit(/Trace across Runway 18/);
      await hit(/Trace Alpha/);
      await hit(/Trace Bravo/);
    }
    if (revision === "charlie") await hit(/Trace Charlie/);
    await hit("Mark stop here");
    await act("Save my sketch");
    await expect(page.getByRole("region", { name: "Pencil route" })).toContainText("Saved · ");
  };
  const accelerate = async () => {
    await hit("Parking brake");
    await act("Throttle 30%", 10_000);
    await expect(taxi).toContainText("4.00 m/s");
    await hit("Throttle 10%");
  };
  const stop = async () => {
    await hit("Throttle idle");
    const brake = b(page, "Brake");
    await brake.focus();
    await page.keyboard.down("b");
    await advance(2_500);
    await page.keyboard.up("b");
    await expect(taxi).toContainText("0.00 m/s");
  };
  const capture = async (name: string) => {
    await advance(0);
    await page.screenshot({ path: test.info().outputPath(name + ".png") });
  };
  return { clean, advance, hit, act, taxi, log, draft, call, timer, copy, sketch, accelerate, stop, capture };
}

test("a delayed frame cancels the queued call, shows the draft and never sends it on resume", async ({ page, baseURL }) => {
  const { clean, act, hit, draft, log, timer, copy } = await enter(page, baseURL!, "normal");
  await act("Resume");
  await copy();
  await hit("Your call");
  await draft.fill(request);
  const when = await timer.innerText();
  await hit("Send and resume");
  await page.evaluate(() => Reflect.get(window, "stepFrames")(340, true));
  await expect(page.getByText("Paused after delay")).toBeVisible();
  await expect(timer).toHaveText(when);
  const unsent = "Unsent draft. Resuming won’t send it.";
  await expect(b(page, "Continue call")).toHaveAccessibleDescription(unsent);
  await act("Resume", 20_000);
  await expect(page.getByText(unsent)).toBeVisible();
  await expect(log).not.toContainText("Cross Runway 18");
  await hit("Continue call");
  await expect(draft).toHaveValue(request);
  await expect(b(page, "Send and resume")).toBeDisabled();
  await hit("Keep wording");
  await act("Send and resume", 20_000);
  await expect(log).toContainText("Cross Runway 18");
  await expect(page.getByText(unsent)).toHaveCount(0);
  await hit("Stop");
  await clean();
});

test("repairs a hold, redraws a changed route and tries a new crossing from the same West stop", async ({ page, baseURL }) => {
  const { clean, advance, act, hit, taxi, log, timer, call, copy, sketch, accelerate, stop, capture } =
    await enter(page, baseURL!, "holdBefore18");
  await act("Resume");
  await act("Left to N");
  await expect(b(page, "Cancel")).toHaveAttribute("aria-pressed", "true");
  await act("Cancel");
  await expect(b(page, "Left to N")).toHaveAttribute("aria-pressed", "false");
  await copy();
  await call(request);
  await expect(log).toContainText(/[Cc]ross Runway 18/);
  await call("Runway 27 via Alpha, cross 18 at Alpha, Bravo, N734KT.");
  await expect(log).toContainText("read back hold short");
  await call("Hold short of Runway 27, N734KT.");
  await sketch("initial");
  await accelerate();
  await advance(90_000);
  await expect(taxi).toContainText("Alpha west");
  await hit("Radio");
  await hit("Add taxi notes");
  const before = await timer.innerText();
  const note = page.getByRole("textbox", { name: "Taxi notes" });
  await note.pressSequentially("Brake? B, b, p, Q, E");
  await note.press("ArrowLeft");
  await advance(75_000);
  await expect(timer).toHaveText(before);
  await act("Save and resume", 36_250);
  await expect(taxi).toContainText("4.00 m/s");
  await stop();
  await act("Parking brake");
  await expect(taxi).toContainText("18 line · 8.0 m");
  await call(repeat);
  await expect(log).toContainText("hold short of Runway 18");
  await call(stopped);
  await sketch("hold");
  await expect(b(page, "Wait here")).toBeEnabled();
  await capture("rebrief");
  await hit("Parking brake");
  await act("Throttle 30%", 8_000);
  await hit("Stop");
  await expect(page.getByRole("heading", { name: /Simulated incursion/ })).toBeVisible();
  await capture("crossed-without-authority");
  await hit("Practice from the 18 hold");
  await expect(taxi).toContainText("18 line · 8.0 m");
  await expect(b(page, "Resume")).toBeEnabled();
  await expect(b(page, "Parking brake")).toHaveAttribute("aria-pressed", "true");
  await act("Resume");
  await act("Wait here", 16_000);
  await expect(log).toContainText(/[Cc]ross Runway 18/);
  await call(crossing);
  await sketch("cross");
  await accelerate();
  await advance(35_000);
  await expect(taxi).toContainText("Charlie bend");
  await hit("Stop");
  await page.getByText(/Movement record/).first().press("Enter");
  await expect(page.getByText(/Began the authorized crossing/).first()).toBeVisible();
  await expect(page.getByText(/The tail cleared/).first()).toBeVisible();
  await expect(page.getByText("Earlier attempt 1")).toBeVisible();
  await clean();
});

test("flies the full Bravo taxi with a run-up interruption and both an entry and a hold retry", async ({ page, baseURL }) => {
  const { clean, advance, act, hit, copy, call, taxi, sketch, accelerate, stop, capture } =
    await enter(page, baseURL!, "normal", false, true);
  await act("Resume");
  await act("Switches");
  await act("On");
  await act("Ignition");
  await b(page, "Hold Start").focus();
  await page.keyboard.down("Space");
  await advance(500);
  await expect(page.getByRole("region", { name: "Cold study" })).toContainText("Cranking");
  await hit("Pause");
  await page.keyboard.up("Space");
  await expect(page.getByRole("region", { name: "Cold study" })).toContainText("Cranking interrupted");
  await act("Resume");
  await act("← Return");
  await act("Use running trainer");
  await copy();
  await call(request);
  await call(initial);
  await sketch("initial");
  await accelerate();
  await advance(360_000);
  await expect(taxi).toContainText("Bravo bend · 0.0 m");
  await b(page, "Left to N").focus();
  await page.keyboard.down("Enter");
  await advance(500);
  await page.keyboard.down("Enter");
  await advance(500);
  await expect(b(page, "Cancel")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.up("Enter");
  await advance(6_900);
  await expect(taxi).toContainText("000°T");
  await advance(21_200);
  await stop();
  await act("Parking brake");
  await hit("Checks");
  await act("Begin run-up");
  for (const name of ["Check Parking handle", "Check Configuration", "Report Area behind", "Report Briefing",
    "Push", "Pull", "Roll left", "Roll right", "Left pedal", "Right pedal", "Check Pilot inputs"]) await act(name);
  await act("Throttle 50%");
  await expect(b(page, "Defer call")).toBeEnabled();
  await expect(b(page, "Check Brake hold")).toBeDisabled();
  await capture("interrupted");
  await act("Defer call", 5_000);
  await act("Check Brake hold");
  await act("Throttle idle", 5_000);
  await act("Check Back at idle");
  await act("Continue taxi");
  await expect(page.getByText("Bench observations recorded")).toBeVisible();
  await accelerate();
  await advance(13_800);
  await stop();
  await expect(b(page, "Resume")).toBeEnabled();
  await expect(taxi).toContainText("27 line · 7.8 m");
  await capture("bravo");
  await hit("Review taxi");
  await expect(page.getByRole("heading", { name: /stopped short/ })).toBeVisible();
  await hit("Review one decision");
  const review = page.getByRole("dialog", { name: "Decision review" });
  await expect(review.getByRole("slider")).toBeFocused();
  await review.getByRole("slider").press("End");
  await expect(review).toContainText("Final groundspeed · 0.00 m/s");
  await expect(review).not.toContainText("Measured positions");
  await review.getByRole("textbox").fill("Check the stop before changing frequencies.");
  await review.getByRole("button", { name: "Show comparison" }).press("Enter");
  await review.getByText("Measured positions").press("Enter");
  await expect(review).toContainText("North -69.82 m");
  await hit("Clear review");
  await hit("Clear and close");
  await hit("Practice from the 27 hold");
  await expect(taxi).toContainText("27 line · 7.8 m");
  await expect(b(page, "Resume")).toBeEnabled();
  await hit("Stop");
  await hit("Try again");
  await expect(page.getByRole("region", { name: "Cold study" })).toContainText("Starter idle");
  await expect(taxi).toContainText("West ramp");
  await clean();
});

test.describe("phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });

  test("recalls on the cold kneeboard, brakes with the diagram open and retries from a measured hold", async ({ page, baseURL }) => {
    const { clean, advance, act, hit, timer, taxi, copy, call, sketch, accelerate, capture } =
      await enter(page, baseURL!, "holdBefore18", true, true);
    await act("Resume");
    await hit("Radio");
    await expect(page.getByRole("region", { name: "Ground exchange" })).toContainText("Cold study");
    await expect(b(page, "Your call")).toHaveCount(0);
    await hit("Checks");
    const notes = page.getByRole("textbox", { name: "From memory" });
    await notes.fill("Parking handle checked");
    const frozen = await timer.innerText();
    await advance(18_000);
    await expect(timer).toHaveText(frozen);
    await hit("Keep and resume");
    // Cancel the queued edit before the next 50 ms step.
    await hit("Pause");
    await expect(page.getByText(/Unsaved recall/)).toBeVisible();
    await expect(b(page, "Use running trainer and resume")).toBeDisabled();
    await expect(b(page, "Discard unsaved recall")).toBeEnabled();
    await expect(notes).toHaveValue("Parking handle checked");
    await act("Keep and resume");
    await act("Resume checklist");
    await expect(notes).toHaveValue("Parking handle checked");
    await act("Set aside");
    await act("Use running trainer");
    await copy();
    await call(request);
    await call(initial);
    await sketch("initial");
    await hit("Cockpit");
    await accelerate();
    await advance(126_250);
    await hit("Throttle idle");
    await b(page, "Brake").focus();
    await page.keyboard.down("b");
    await advance(300);
    await hit("Diagram");
    await expect(b(page, "Brake")).toHaveAttribute("aria-pressed", "true");
    await expect(b(page, "Pause")).toBeInViewport();
    await advance(2_200);
    await page.keyboard.up("b");
    await act("Parking brake");
    await expect(taxi).toContainText("18 line · 8.0 m");
    await hit("Radio");
    await call(repeat);
    await call(stopped);
    await sketch("hold");
    await capture("phone-hold");
    await hit("Stop");
    await hit("Practice from the 18 hold");
    await expect(b(page, "Resume")).toBeVisible();
    await expect(taxi).toContainText("18 line · 8.0 m");
    await hit("Stop");
    await hit("Try again");
    await expect(taxi).toContainText("West ramp");
    await hit("Checks");
    await expect(notes).toHaveValue("");
    await clean();
  });
});

test("hears a change near the fork, gets progressive help and ends on Charlie", async ({ page, baseURL }) => {
  const { clean, advance, act, hit, taxi, log, copy, call, sketch, accelerate, stop, capture } =
    await enter(page, baseURL!, "charlieStop");
  await act("Resume");
  await copy();
  await call(request);
  await call(initial);
  await sketch("initial");
  await accelerate();
  await advance(170_000);
  await stop();
  await act("Parking brake", 10_000);
  await hit("Radio");
  await call(repeat);
  await expect(log).toContainText("hold short of Runway 27 at Charlie", { ignoreCase: true });
  await call(charlie);
  await sketch("charlie");
  await accelerate();
  await advance(25_000);
  const view = page.getByRole("region", { name: "Taxi diagram" }).locator("figure").first();
  await hit("Radio");
  await b(page, "Throttle 10%").press("d");
  await expect(view).toBeInViewport();
  await expect(view).toContainText("Sign on Alpha, left arrow Charlie");
  await capture("charlie-sign");
  await advance(12_500);
  await expect(view).not.toContainText("Sign on Alpha");
  await hit("Throttle idle");
  await b(page, "Brake").focus();
  await page.keyboard.down("b");
  await advance(300);
  await b(page, "Radio").click();
  await page.keyboard.press("d");
  await expect(b(page, "Diagram")).toHaveAttribute("aria-pressed", "true");
  await expect(view).toBeInViewport();
  await expect(b(page, "Brake")).toHaveAttribute("aria-pressed", "true");
  await capture("fork");
  await advance(2_200);
  await page.keyboard.up("b");
  await act("Parking brake");
  await expect(taxi).toContainText("Charlie bend · 0.0 m");
  await hit("Radio");
  await call("Ground, N734KT Alpha at Charlie, request progressive taxi.");
  await expect(log).toContainText("turn left on Charlie");
  await hit("Parking brake");
  await hit("Throttle 30%");
  await act("Left to N", 10_000);
  await act("Throttle 10%", 2_900);
  await expect(taxi).toContainText("000°T");
  await advance(41_250);
  await stop();
  await expect(page.getByText(/Stopped on Charlie before 27/)).toBeVisible();
  await hit("Review taxi");
  await expect(page.getByText(/Charlie branch ends here/)).toBeVisible();
  await expect(b(page, /Practice from/)).toHaveCount(0);
  await clean();
});

test("carries only a completed preflight into the cold study and drops it on restart", async ({ page, baseURL }) => {
  const clean = await isolated(page, baseURL!);
  const press = (name: string) => b(page, name).press("Enter");
  const setup = page.getByRole("dialog", { name: "West ramp preflight" });
  const forms = setup.getByRole("textbox");
  await page.goto("/practice/flight");
  await expect(page.getByRole("radio", { name: "First call" })).toBeChecked();
  await page.getByRole("radio", { name: "Ramp to hold" }).press("Space");
  await press("Include preflight");
  const cue = "Watch the aiming point as we slow down.";
  await forms.first().fill(cue);
  await page.keyboard.press("Escape");
  await page.getByLabel("Ground scenario").selectOption("normal");
  await page.getByRole("radio", { name: "Already running" }).press("Space");
  await expect(b(page, "Resume preflight")).toHaveCount(0);
  await page.getByRole("radio", { name: "Cold cockpit" }).press("Space");
  await press("Resume preflight");
  await expect(forms.first()).toHaveValue(cue);
  await forms.nth(1).fill("Prepare before leaving the lake.");
  await forms.nth(2).fill("Defer when looking for traffic.");
  await forms.nth(3).fill("Stop with any doubt about daylight.");
  await press("Inspect left wheel");
  await press("Nothing to flag");
  await press("Ask them to wait");
  await press("N734KT");
  await press("Review the plan");
  await page.getByRole("radio", { name: "One full stop" }).press("Space");
  const reason = "The updated plan allows only one landing.";
  await forms.fill(reason);
  await press("Request a start");
  await press("Open cold cockpit");
  await expect(setup).toHaveCount(0);
  await expect(page.getByRole("timer")).toHaveText("00:00");
  await expect(page.getByRole("region", { name: "Cold study" })).toContainText("Starter idle");
  await page.getByText(/Your preflight decision/).press("Enter");
  await expect(page.getByText(cue)).toBeVisible();
  await expect(page.getByText(reason)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("preflight.png") });
  await press("Stop");
  await page.locator("summary").filter({ hasText: /Cold study/ }).press("Enter");
  await page.getByText(/Your preflight decision/).press("Enter");
  await expect(page.getByText(cue)).toBeVisible();
  await press("Restart");
  await press("Start again");
  await expect(page.getByRole("region", { name: "Cold study" })).toContainText("Starter idle");
  await expect(page.getByText(cue)).toHaveCount(0);
  await expect(page.getByText(/Your preflight decision/)).toHaveCount(0);
  await clean();
});

test("stopping on Bravo after skipping its pad never creates a departure checkpoint", async ({ page, baseURL }) => {
  const { clean, advance, act, hit, call, copy, sketch, accelerate, stop } = await enter(page, baseURL!, "normal");
  await act("Resume");
  await copy();
  await call(request);
  await call(initial);
  await sketch("initial");
  await accelerate();
  await advance(360_000);
  await act("Left to N", 7_900);
  await advance(41_250);
  await stop();
  await expect(page.getByText(/Stopped on Bravo before 27/)).toContainText("Run-up skipped");
  await hit("Review taxi");
  await expect(page.getByText(/Bravo run-up not attempted/)).toBeVisible();
  await expect(b(page, /Practice from/)).toHaveCount(0);
  await clean();
});
