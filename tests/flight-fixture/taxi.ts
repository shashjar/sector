import { expect, test, type Page } from "@playwright/test";
import { manualFrames } from "./manualFrames";
import { isolated } from "./isolation";

export const request = "Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.";
export const initial = "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of runway 27, N734KT.";
export const b = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });

export async function enter(page: Page, baseURL: string, scenario: string, phone = false, cold = false) {
  const clean = await isolated(page, baseURL);
  page.setDefaultTimeout(14_000);
  await page.goto("/practice/flight");
  const role = (name: string) => page.getByRole("radio", { name });
  const hit = (name: string | RegExp) => phone ? b(page, name).tap() : b(page, name).press("Enter");
  const choose = async (name: string) => phone ? page.getByText(name, { exact: true }).tap() : role(name).press("Space");
  await expect(role("First call")).toBeChecked();
  if (scenario === "local") {
    await choose("Local flight");
    await choose("West ramp");
  } else {
    await choose("Ramp to hold");
    await expect(role("Cold cockpit")).toBeChecked();
    if (!cold) await choose("Already running");
    await page.getByLabel("Ground scenario").selectOption(scenario);
  }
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

export async function taxiToBravo(page: Page, session: Awaited<ReturnType<typeof enter>>) {
  const { advance, act, hit, copy, call, taxi, sketch, accelerate, stop, capture } = session;
  await copy();
  await call(request);
  await call(initial);
  await sketch("initial");
  await accelerate();
  await act("Parking brake", 50);
  await expect(b(page, "Parking brake")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("Stop before setting the parking brake.")).toBeVisible();
  await advance(359_950);
  await expect(page.getByText("Stop before setting the parking brake.")).toHaveCount(0);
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
}
