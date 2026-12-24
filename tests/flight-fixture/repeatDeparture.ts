import { expect, type Locator, type Page } from "@playwright/test";
import type { crossPilot } from "./crossCountry";

// Start paused after Continue to Tower. Use only the visible desk and
// stepped controls. The caller owns the clock and both stand decisions.
export async function repeatDeparture(page: Page, p: ReturnType<typeof crossPilot>,
  route: "pattern" | "home", touch = false) {
  const { act, hit, advance, until, number, log, strip, call } = p;
  const pattern = route === "pattern";
  const radio = page.getByRole("region", { name: "Tower radio" });
  const controls = page.getByRole("region", { name: "Flight controls", exact: true }).last();
  const scan = controls.getByLabel("Instrument scan and movement aids");
  const press = (target: Locator) => touch ? target.tap() : target.press("Enter");
  async function move(name: string, hold?: number) {
    if (hold) await page.getByRole("combobox", { name: "Hold duration" }).selectOption({ label: hold + "s" });
    const before = await number();
    await press(controls.getByRole("button", { name, exact: true }));
    await expect.poll(number, { timeout: 24_000 }).toBe(before + 1 + (hold ?? 0) * 20);
  }

  async function proceed(name: string) {
    if (touch) return act(name);
    // Neither a Space repeat nor a pointer release across Pause should
    // activate the replacement button and change the phase.
    const before = await number();
    const resume = name + " and resume";
    await p.b(name).focus();
    await page.keyboard.down("Space");
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await expect(p.b(resume)).toBeFocused();
    await page.keyboard.down("Space"); // held-key repeat after focus moved
    await page.keyboard.up("Space");
    await expect(p.b("Resume")).toBeEnabled();
    expect(await number()).toBe(before);
    await hit("Resume");
    await p.b(name).hover();
    await page.mouse.down();
    try {
      await hit("Pause");
      await p.b(resume).hover();
    } finally {
      await page.mouse.up();
    }
    await expect(p.b("Resume")).toBeEnabled();
    expect(await number()).toBe(before);
    await act(resume);
  }

  await expect(p.b("Resume")).toBeEnabled();
  await hit("Resume");
  await hit("Radio");
  await expect(radio).not.toContainText("Example request from Bravo");
  await p.tune(1, "119.850");
  await expect(page.getByLabel("COM 2 active MHz").last()).toHaveText("124.600");
  const request = pattern ? "left closed traffic" : "west departure";
  await call("Alder Bend Tower, Skyhawk 734KT, holding short of Runway 27 at Bravo, ready for departure, request "
    + request + ".", 15);
  await expect(log).toContainText(/Skyhawk 734KT, Runway 27, cleared for takeoff/i);
  await expect(radio).toContainText("Example request from Bravo");
  await call("Runway 27, cleared for takeoff, N734KT.", 5);

  // The aircraft spends a real interval at idle before the brake press.
  // The hold adds its own release interval, including across liftoff.
  await move("Throttle 30%");
  await advance(8);
  await move("Throttle 10%");
  await advance(10, 1, .5);
  await expect(scan).toContainText(/S of 27(?: centerline)?\s*19\.\d/);
  await move("Left to W");
  await advance(10);
  await move("Throttle idle");
  await move("Brake", 2.5);
  await expect(scan).toContainText(/GND\s*0\.0/);
  await expect(scan).toContainText(/HDG\s*267/);
  await move("Throttle 100%");
  await advance(15, 2);
  await expect(scan).toContainText(/IAS\s*(58|59|60)/);
  await move("Full pull", 17);
  await expect(scan).toContainText(/AIR\s*1[45]\./);
  await move("Trim +21");
  await hit("Chart");
  const chart = page.getByRole("complementary", { name: "Kneeboard" });
  if (!pattern) {
    await expect(chart).toContainText("West from Alder Bend");
    await advance(60, 60, 60, 20, 3);
    await move("Throttle 50%");
    await move("Trim 0");
    await advance(10);
    await expect(scan).toContainText(/ALT\s*30[0-4]\d/);
    await expect(scan).toContainText(/HDG\s*267/);
    await hit("Card");
    await proceed("Begin return");
    await hit("Radio");
    const tower = page.getByRole("region", { name: "Alder Tower and Center radio" });
    await expect(tower).toContainText("Still with Alder Bend Tower");
    await expect(tower).not.toContainText("Patterns this script can recognize");
    return;
  }

  await expect(chart).toContainText("crosswind runs south");
  await hit("Card");
  await proceed("Climb assist");
  await hit("Plan descent");
  await page.getByRole("textbox", { name: "Descent plan" })
    .fill("Aim for 1,100 ft on downwind. Go around if the runway or clearance is uncertain.");
  await act("Save and resume");
  await act("Show position help");
  await advance(8);
  await hit("Radio");
  await expect(log).toContainText(/make left traffic Runway 27, report midfield downwind/i);
  await expect(radio).not.toContainText("Reporting on downwind");
  await call("Left traffic Runway 27, report midfield downwind, N734KT.", 5);
  await expect(radio).toContainText("Reporting on downwind");
  await expect(radio).toContainText("[Reporting point] [side] downwind Runway [number]");
  await act("Assist · Crosswind");
  await expect(strip).toContainText("Armed · Crosswind");
  await advance(60);
  await until(/Assist · Downwind/);
  await act("Assist · Downwind");
  await advance(60, 30);
  await until(/Fix aid · midfield/);
  await call("Midfield left downwind Runway 27, full stop, N734KT.", 10);
  await expect(log).toContainText(/Skyhawk 734KT, continue\./i);
  await hit("Card");
  await act("27");
  await act("Echo");
  await act("Assist · Base");
  await advance(60, 45);
  await until(/Assist · Final/);
  await act("Assist · Final");
  await advance(45, 5);
  await until(/Assist · Flare/);
  await act("Assist · Flare");
  await advance(8);
  await hit("Radio");
  await expect(log).toContainText(/Skyhawk 734KT, Runway 27, cleared to land/i);
  await call("Runway 27, cleared to land, N734KT.", 60, 60, 60, 5);
  await expect(page.getByRole("group", { name: "Taxi assistance" })).toContainText("Stopped");
  await p.west();
}
