import { expect, type Page } from "@playwright/test";
import type { crossPilot } from "./crossCountry";
import { capture } from "./localFlight";

// Continue only after the revised plan. Every action, hold and advance
// goes through the cockpit and the public Text steps clock.
export async function repeatTaxi(page: Page, p: ReturnType<typeof crossPilot>, touch = false) {
  const { b, hit, act, number, advance, call } = p;
  const taxi = page.getByRole("region", { name: "Taxi controls" });
  const ground = page.getByRole("log", { name: "Ground caption" });
  const preparation = page.getByRole("region", { name: "West ramp preparation" });
  const hold = page.getByRole("combobox", { name: "Hold duration" });
  const press = async (name: RegExp) => {
    const button = page.getByRole("button", { name });
    if (touch) await button.tap();
    else await button.press("Enter");
  };

  await expect(taxi).toContainText("West ramp");
  await expect(taxi).toContainText("0.00 m/s");
  await expect(ground).toBeEmpty();
  await expect(page.getByRole("log", { name: "ATIS caption" })).toContainText("Alder Bend information Alfa");
  await expect(b("Continue to Tower")).toHaveCount(0);
  await hit("Radio");
  await expect(preparation).toContainText("On Diagram, sketch it, mark the stop and save. Stop on the pad for Checks.");
  const trim = preparation.getByRole("button", { name: /^Center trim wheel/ });
  await expect(trim).toHaveAccessibleName(/^Center trim wheel (?:[1-9]\d?|100)% nose up$/);
  await expect(trim).toHaveAttribute("aria-pressed", "false");
  await capture(page, "west-preparation-" + await number());
  await expect(preparation).toContainText("20° set · 20° shown");
  await expect(page.getByRole("region", { name: "Ground exchange" })).toContainText("TX 121.700");
  if (await b("Parking brake").getAttribute("aria-pressed") === "false") await act("Parking brake");
  await expect(b("Parking brake")).toHaveAttribute("aria-pressed", "true");
  const before = await number();
  await press(/^Center trim/);
  await press(/^Flaps up/);
  await expect.poll(number).toBe(before + 2);
  await expect(trim).toHaveAccessibleName("Center trim wheel centered");
  await expect(trim).toHaveAttribute("aria-pressed", "true");
  await expect(preparation).toContainText("0° set · 20° shown");
  await call("Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.", 20);
  await expect(preparation).toContainText("0° set · 0° shown");
  await expect(ground).toContainText("Skyhawk 734KT, Runway 27, taxi via Alpha, Bravo. Cross Runway 18 at Alpha. Hold short of Runway 27.");
  await call("Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of runway 27, N734KT.", 20);
  await expect(ground).toContainText("Skyhawk 743KT, Alder Bend Ground, stand by.");
  await hit("Diagram");
  for (const name of [/Trace Alpha To Alpha west/, /Trace across Runway 18/, /Trace Alpha/, /Trace Bravo/]) await press(name);
  await hit("Mark stop here");
  await act("Save my sketch");
  await expect(page.getByRole("region", { name: "Pencil route" })).toContainText("Saved · ");

  async function roll() {
    await act("Parking brake");
    await act("Throttle 30%");
    await advance(8, 1, .5, .25, .1, .1); // 9.95 s plus the setting
    await expect(taxi).toContainText("4.00 m/s");
    await act("Throttle 10%");
  }
  async function stop() {
    await act("Throttle idle");
    await hold.selectOption({ label: "2.5s" });
    const tick = await number();
    await hit("Brake");
    await expect.poll(number).toBe(tick + 51); // 50 pressed, one release
    await expect(taxi).toContainText("0.00 m/s");
  }

  await roll();
  await advance(60, 60, 60, 60, 60, 45, 10, 2.5, 2, .25, .1, .1);
  await expect(taxi).toContainText("Bravo bend · 0.0 m");
  await act("Left to N");
  await advance(20, 8, 1); // bend and pad, one tick reserved for idle
  await expect(taxi).toContainText("000°T");
  await stop();
  await expect(taxi).toContainText("Bravo · pad");
  await act("Parking brake");
  await hit("Checks");
  await act("Begin run-up");
  for (const name of ["Check Parking handle", "Check Configuration", "Report Area behind", "Report Briefing",
    "Push", "Pull", "Roll left", "Roll right", "Left pedal", "Right pedal", "Check Pilot inputs"]) await act(name);
  await act("Throttle 50%");
  await expect(b("Check Brake hold")).toBeDisabled();
  await act("Defer call");
  await advance(5);
  await act("Check Brake hold");
  await act("Throttle idle");
  await advance(5);
  await act("Check Back at idle");
  await act("Continue taxi");
  await expect(page.getByText("Bench observations recorded")).toBeVisible();

  await roll();
  await advance(10, 3, .5, .1, .1); // 13.7 s plus 10% and idle
  await stop();
  await expect(taxi).toContainText("27 line · 7.9 m");
  await expect(b("Resume")).toBeEnabled();
  await expect(page.getByText(/Stopped on Bravo before 27/)).toContainText("No runway entry");
  await act("Continue to Tower");
  await expect(b("Resume")).toBeEnabled();
  await expect(p.log).toHaveText("Tower not monitored · Open Radio");
  // Preparation and exchange, pad transit, run-up, final taxi, handoff.
  expect(await number()).toBe(before + 805 + 8034 + 219 + 528 + 1);
  await expect(taxi).toHaveCount(0);
  await expect(page.locator("canvas")).toHaveCount(0);
}
