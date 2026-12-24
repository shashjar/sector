import { expect, type Locator, type Page } from "@playwright/test";
import { stepPilot } from "./textSteps";

// Keyboard or touch, on the public stepped clock. No injected controller,
// measured position, browser time or calls into the simulator. Each method
// ends at a point where the test can inspect the result or try another path.
export function crossPilot(page: Page, touch = false) {
  const pilot = stepPilot(page, touch);
  const { act, hit, number, advance, call, until, log, b } = pilot;
  const center = page.getByRole("log", { name: "Latest Center channel receipt" });
  const taxi = page.getByRole("log", { name: "Latest taxi channel receipt" });
  const notes = page.getByRole("region", { name: "ATIS notes" });
  const checkpoint = page.getByRole("combobox", { name: "Checkpoint", exact: true });
  const tap = (target: Locator) => touch ? target.tap() : target.press("Enter");
  const fill = (name: string, text: string) => page.getByLabel(name, { exact: true }).fill(text);

  async function tune(com: 1 | 2, frequency: string, otherTx = "122.450") {
    const summary = page.locator("summary").filter({ hasText: /Audio & COM/ });
    await tap(summary);
    const before = await number();
    const label = "COM " + com;
    await hit("Edit " + label + " standby MHz");
    await fill(label + " standby MHz", frequency);
    await hit("Set and resume");
    await expect.poll(number).toBe(before + 1);
    await act("Transfer " + label);
    await expect(page.getByLabel(label + " active MHz").last()).toHaveText(frequency);
    if (com === 2) {
      const monitor = page.getByRole("checkbox", { name: "MON 2" });
      if (!await monitor.isChecked()) {
        const tick = await number();
        if (touch) await monitor.tap();
        else await monitor.press("Space");
        await expect.poll(number).toBe(tick + 1);
      }
      await expect(monitor).toBeChecked();
    }
    await expect(summary).toContainText("TX " + (com === 2 ? otherTx : frequency));
    await tap(summary);
  }

  async function copy(code: "Alfa" | "Bravo", text: RegExp, revised = false) {
    const report = page.locator("details").filter({ hasText: "Last ATIS" });
    const summary = report.locator("summary");
    await tap(summary);
    await expect(report).toContainText(text);
    await expect(summary).not.toContainText("Incomplete");
    await tap(summary);
    if (revised) await expect(notes).toContainText("You heard a newer ATIS");
    await hit(revised ? "New copy" : "Write ATIS notes");
    await fill("Information", code);
    await fill("Runway", "27");
    if (revised) await fill("Notice", "Closing at 1804Z");
    await act("Save and resume");
    await expect(notes).toContainText(code);
    await expect(notes).not.toContainText("No complete broadcast linked");
  }

  type Fix = "viaduct" | "quarry" | "southFork" | "mill";
  async function estimate(fix: Fix, east: number, north: number, minutes: number, fuel: number) {
    await hit("Estimate position");
    await checkpoint.selectOption(fix);
    await fill("East NM", String(east));
    await fill("North NM", String(north));
    await fill("Minutes to go", String(minutes));
    await fill("Fuel to use L", String(fuel));
    await act("Save and resume");
  }
  async function mark(fix: Fix, seen: boolean) {
    await hit("Mark checkpoint");
    await checkpoint.selectOption(fix);
    await act(seen ? "In sight" : "Not seen");
  }
  async function heading(degrees: number) {
    await hit("Heading assist");
    await fill("Magnetic heading", String(degrees));
    await act("Set and resume");
  }

  async function viaduct(trial: "normal" | "closure") {
    await hit("Resume");
    await hit("Card");
    await estimate("viaduct", -8, -6, 2, .6);
    await hit("Radio");
    await tune(2, "124.600");
    await advance(45);
    await copy("Alfa", /Alder Bend information Alfa.*bird activity/i);
    await advance(10);
    await expect(center).toContainText(/eastbound/i);
    await advance(20, 15);
    if (trial === "closure") await copy("Bravo", /information Bravo.*closes at 1804Z/i, true);
    await advance(20, 5);
    if (trial === "normal") {
      await expect(center).toContainText(/change to Alder Bend Tower 119\.850, report over Quarry/i);
      await call("Alder Bend Tower 119.850, N734KT.", 3, 1);
    } else {
      await expect(center).toContainText(/unavailable.*say intentions/i);
      await advance(3, 1);
    }
    await hit("Card");
    await mark("viaduct", true);
  }

  async function revise() {
    await hit("Divert to Copper Lake");
    await fill("Reason for diversion", "Alder closes before arrival. Check Copper and reassess time and fuel.");
    await act("Save and resume");
    await heading(177);
    await estimate("southFork", -8, -3, 8, 2.4);
    await hit("Radio");
    await expect(notes).not.toContainText("Bravo");
    await tune(2, "125.325");
    await call("Lake Center, Skyhawk 734KT, request Copper Lake.", 8);
    await expect(center).toContainText(/remain this frequency/i);
    await advance(60, 5);
    await hit("Card");
    await heading(180);
    await estimate("southFork", -7.4, -4, 7, 2.1);
    await hit("Radio");
    await advance(60, 60, 60);
    await expect(center).toContainText(/change to Copper Lake Tower 118\.650, report over Mill/i);
    await call("Copper Lake Tower 118.650, report over Mill, N734KT.", 20);
    await copy("Alfa", /Copper Lake information Alfa.*Lake activity/i);
    await advance(60, 60, 60, 30, 5);
    await hit("Card");
    await mark("southFork", false);
  }

  async function arrive(frequency: string) {
    await hit("Radio");
    await tune(1, frequency);
    await expect(page.getByRole("region", { name: /Center radio$/ })).toContainText("Tower calls open after");
    await hit("Card");
    await act("Begin arrival");
    await hit("Card");
  }

  async function quarry() {
    await estimate("quarry", -8, -3, 3.5, 1.1);
    await arrive("119.850");
    await hit("Plan descent");
    await page.getByRole("textbox", { name: "Descent plan" }).fill("Check the runway and aim for pattern altitude before joining.");
    await act("Save and resume");
    await act("Show position help");
    await act("Assist · Quarry");
    await advance(60, 60, 60, 30);
    await until(/Fix aid · quarry/);
  }

  async function echo() {
    await hit("Radio");
    await call("Alder Bend Tower, Skyhawk 734KT, over the quarry inbound full stop with information Alfa.", 10, 3);
    await expect(log).toContainText(/enter left downwind/i);
    await act("Assist · Join");
    await call("Enter left downwind Runway 27, report midfield, N734KT.", 60, 60, 60, 10);
    await until(/Fix aid · midfield/);
    await call("Midfield left downwind Runway 27, full stop, N734KT.", 10, 2);
    await expect(log).toContainText(/number two/i);
    await call("Negative contact, N734KT.", 10);
    await expect(log).toContainText(/continue downwind/i);
    await advance(20, 8);
    await until(/Base at your discretion/i, log);
    await hit("Card");
    await act("27");
    await act("Echo");
    await act("Assist · Base");
    await advance(45);
    await until(/Assist · Final/);
    await act("Assist · Final");
    await advance(30, 10);
    await until(/Assist · Flare/);
    await act("Assist · Flare");
    await advance(8);
    await hit("Radio");
    await expect(log).toContainText(/cleared to land/i);
    await call("Runway 27, cleared to land, N734KT.", 60, 60, 60, 5);
    await expect(page.getByRole("group", { name: "Taxi assistance" })).toContainText("Stopped");
  }

  async function west() {
    await hit("Radio");
    await call("Clear of Runway 27 at Echo, N734KT.", 10, 2);
    await expect(taxi).toContainText(/contact Ground 121\.700/i);
    await call("Ground 121.700, N734KT.", 8);
    await tune(1, "121.700");
    await call("Alder Bend Ground, Skyhawk 734KT, clear of Runway 27 at Echo, request taxi to West ramp.", 15, 1);
    await expect(taxi).toContainText(/via Echo, Foxtrot/i);
    await call("Taxi to West ramp via Echo Foxtrot, N734KT.", 10);
    await hit("Taxi brief");
    await hit("Echo");
    await hit("Foxtrot");
    await act("Brief taxi");
    await act("Assist · Taxi");
    await advance(60, 5);
    await hit("Parking");
    await act("Assist · Park");
    await advance(60, 45, 5);
    await expect(b("End checks")).toBeEnabled();
  }

  async function mill() {
    await estimate("mill", -8, -14, 5, 1.5);
    await act("Release heading");
    await arrive("118.650");
    await act("Assist · Mill");
    // The pilot's five-minute estimate, with the cockpit clock. No hidden
    // position check, script advancement, or generated sighting.
    await advance(60, 60, 60, 60, 60);
  }

  async function copperFinal() {
    await hit("Radio");
    await call("Copper Lake Tower, Skyhawk 734KT, over Mill, full stop with Alfa.", 15);
    await expect(log).toContainText(/enter left downwind.*Report final/i);
    await call("Left downwind Runway 27, report final, Skyhawk 734KT.", 8);
    await act("Assist · Join");
    await advance(60, 60, 60, 30);
    await until(/Assist · Base/);
    await hit("Card");
    await act("27");
    await act("Assist · Base");
    await advance(60, 60, 20);
    await until(/Assist · Final/);
    await act("Assist · Final");
    await advance(45);
    await until(/Assist · Flare/);
    await act("Assist · Flare");
    await hit("Radio");
    await call("Copper Lake Tower, Skyhawk 734KT, final Runway 27.", 10, 2);
    await expect(log).toContainText(/Skyhawk 734KT, Runway 27, cleared to land/i);
  }

  async function lima() {
    await copperFinal();
    await call("Runway 27, cleared to land, Skyhawk 734KT.", 60, 20, 8);
    await expect(taxi).toContainText(/left at Lima.*121\.950/i);
    await call("Left at Lima, Ground 121.950 when clear, Skyhawk 734KT.", 8);
    await hit("Card");
    await act("Choose Lima");
    await advance(60, 60, 45);
  }

  async function lake() {
    await hit("Radio");
    await tune(1, "121.950");
    await call("Copper Lake Ground, Skyhawk 734KT, clear of Runway 27 at Lima, request Lake apron.", 15);
    await expect(taxi).toContainText(/taxi to Lake apron via Lima/i);
    await call("Taxi to Lake apron via Lima, Skyhawk 734KT.", 8);
    await hit("Card");
    await expect(page.getByText("Brief the runway exit", { exact: true })).toHaveCount(0);
    await act("Taxi to stand");
    await advance(45, 10);
  }

  async function shutdown(afterBrake?: () => Promise<void>) {
    await hit("End checks");
    const sheet = page.getByRole("region", { name: "End checks" });
    async function move(name: RegExp) {
      const tick = await number();
      await tap(sheet.getByRole("button", { name }));
      await expect.poll(number).toBe(tick + 1);
    }
    await move(/Parking brake/);
    await move(/Trim/);
    await move(/Flaps/);
    await move(/Avionics/);
    await move(/Mixture/);
    await move(/Ignition/);
    await move(/Fuel valve/);
    await advance(5);
    await expect(sheet).toContainText("Flaps indicate 0°");
    await move(/Alternator/);
    await move(/Battery/);
    await advance(5);
    await move(/Brake · Check/);
    await afterBrake?.();
    await move(/Engine · Check/);
    await tap(sheet.getByRole("button", { name: /Electrical · Check/ }));
    await expect(b("Review flight")).toBeEnabled();
  }

  return { ...pilot, center, taxi, notes, tune, copy, estimate, heading, mark, viaduct, revise, quarry,
    echo, west, mill, copperFinal, lima, lake, shutdown };
}
