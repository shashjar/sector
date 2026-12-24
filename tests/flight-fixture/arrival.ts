import { expect, type Page } from "@playwright/test";
import { capture, comRadios, enter, go, ready } from "./localFlight";

type Flight = Awaited<ReturnType<typeof enter>>;
type Change = { departure: string; climb: (flight: Flight) => Promise<void>; information: "Alfa" | "Bravo" };

export async function returnToField(page: Page, baseURL: string, trial = "normal", change?: Change) {
  return returnFromTower(page, await enter(page, baseURL, change?.departure), trial, change);
}

export async function returnFromTower(page: Page, flight: Flight, trial = "normal", change?: Change) {
  const { controls, advance, act, log, hit, call, tune, b, align } = flight;
  await act("Resume", 105_000);
  await tune();
  await call(ready, 16_000);
  await expect(log).toContainText(/cleared for takeoff/i);
  await call(go);
  await align();
  await act("Throttle 100%", 17_000);
  await b("Full pull").focus();
  await page.keyboard.down("ArrowDown");
  await advance(16_900);
  await page.keyboard.up("ArrowDown");
  if (change) await change.climb(flight);
  else await act("Trim +21", 203_000);
  await b("Throttle 50%").focus();
  await page.keyboard.press("h");
  await page.keyboard.press("z");
  await advance(10_000);
  await expect(controls).toContainText("50%");
  await hit("Chart");
  await page.locator("summary").filter({ hasText: "Return reference" }).press("Enter");
  await expect(page.getByText(/Confirm the assigned entry/)).toBeVisible();
  await hit("Card");
  await act("Skip exercise");
  await hit("Plan return");
  await page.getByRole("textbox", { name: "Return plan" }).fill("Check the field report, turn toward the quarry and call Tower.");
  await act("Save plan and resume");
  if (!change) await page.getByRole("combobox", { name: "Return to Alder Bend" }).selectOption(trial);
  await act("Begin return");
  await expect(b("Go around")).toBeEnabled();
  await capture(page, "return");
  await hit("Plan descent");
  await page.getByRole("textbox", { name: "Descent plan" }).fill("Descend to pattern altitude and check for the runway. Go around if unsure.");
  await act("Save and resume");
  await act("Show position help");
  await act("Assist · Quarry");
  await hit("Radio");
  const summary = page.locator("summary").filter({ hasText: /Audio & COM/ });
  await summary.press("Enter");
  await hit("Edit COM 1 standby MHz");
  const standby = page.getByRole("dialog", { name: "Standby entry" });
  await expect(standby.getByRole("button", { name: "Go around and resume" })).toBeEnabled();
  await page.getByRole("textbox", { name: "COM 1 standby MHz" }).fill("124.600");
  await act("Set and resume");
  await act("Transfer COM 1");
  const monitor = page.getByRole("checkbox", { name: "MON 1" });
  if (!await monitor.isChecked()) { await monitor.press("Space"); await advance(); }
  await expect(comRadios(page).getByLabel("COM 1 active MHz")).toHaveText("124.600");
  await expect(summary).toContainText("TX 119.850");
  await summary.press("Enter");
  await hit("Chart");
  await advance(170_000);
  const strip = page.getByRole("group", { name: "Leg assistance" });
  // The scripted flight can move two seconds while a single cockpit
  // picture is still drawing. Check the visible controls between steps.
  // A deliberate or protective pause must interrupt this flight.
  const view = flight.deck.locator("canvas").first();
  async function scan() {
    if (await view.isVisible()) await expect(view).toHaveAttribute("aria-busy", "false");
    await expect(b("Pause")).toBeEnabled();
  }
  async function reach(target: RegExp, steps = 25) {
    await scan();
    for (let i = 0; i < steps && !target.test(await strip.innerText()); i++) {
      await advance(2000);
      await scan();
    }
    await expect(strip).toContainText(target);
  }
  await reach(/Fix aid · quarry/);
  await capture(page, "quarry");
  await hit("Radio");
  await expect(page.getByText(/No Tower calls received yet/)).toBeVisible();
  await expect(log).not.toContainText("Heard");
  await expect(page.locator("summary").filter({ hasText: "Before the return" })).toBeVisible();
  const atis = page.locator("details").filter({ hasText: "Last ATIS" });
  await atis.locator("summary").press("Enter");
  const amended = trial === "amended";
  const inbound = "Alder Bend Tower, Skyhawk 734KT, over the quarry inbound full stop with information ";
  const code = change?.information ?? (amended ? "Bravo" : "Alfa");
  await expect(atis).toContainText("information " + code);
  if (code === "Bravo") {
    await call(inbound + "Alfa.", 10_000);
    await expect(log).toContainText(/verify current airport information/i);
    await hit("New copy");
    await page.getByRole("textbox", { name: "Information", exact: true }).fill("Bravo");
    await page.getByRole("textbox", { name: "Runway", exact: true }).fill("27");
    await act("Save and resume");
    await capture(page, "fresh-copy");
  }
  await call(inbound + code + ".", 13_000);
  await expect(log).toContainText(/enter left downwind/i);
  await act("Assist · Join");
  await scan();
  const entry = "Enter left downwind Runway 27, report midfield, N734KT.";
  if (amended) {
    await call(entry, 25_000);
    await expect(log).toContainText("report abeam the numbers");
    await capture(page, "amendment");
    await call(entry);
    await expect(log).toContainText("verify entry and reporting point");
    await call("Enter left downwind Runway 27, report abeam the numbers, N734KT.", 148_000);
  } else await call(entry, 193_000);
  await reach(/Fix aid · midfield/);
  await capture(page, "downwind");
  await hit("Left");
  await advance(0);
  await capture(page, "midfield-left");
  await hit("Scan");
  await advance(0);
  if (amended) await reach(/Fix aid · abeam/);
  await call(amended ? "Left downwind Runway 27 abeam the numbers, full stop, N734KT."
    : "Midfield left downwind Runway 27, full stop, N734KT.", 12_000);
  await expect(log).toContainText(/number two/i);
  await call("Negative contact, N734KT.");
  await capture(page, "negative");
  await expect(log).toContainText("continue downwind");
  if (!amended) await advance(28_000);
  for (let i = 0; i < 17 && !(await log.innerText()).includes("Base at your discretion"); i++) {
    await advance(2000);
    await scan();
  }
  await expect(log).toContainText("Base at your discretion");
  await capture(page, "base-instruction");
  await hit("Left");
  await advance(450);
  await capture(page, "runway-side");
  await hit("Scan");
  await hit("Card");
  await act("27");
  await act("Assist · Base", 44_000);
  await reach(/Assist · Final/);
  await capture(page, "base");
  await act("Assist · Final", 42_000);
  await reach(/Assist · Flare/);
  await act("Assist · Flare", 8000);
  await hit("Forward");
  await advance(500);
  await hit("Radio");
  await capture(page, "final");
  return { ...flight, reach, strip };
}
