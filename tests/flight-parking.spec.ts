import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

// A software renderer can rebuild the full trainer on retry.
test.setTimeout(90_000);

const entry = "tests/flight-fixture/parking.tsx";
const takeD = ["Slow for Delta", "Turn left onto Delta"];
const exit = ["Continue to the exit stop", "Report clear to Tower", "Acknowledge and select COM 1", "Request taxi to West ramp"];
const fork = ["Read back via Foxtrot", "Taxi to the junction"];
const hardware = [/^Parking brake/i, /^Mixture/i, /^Fuel valve/i, /^Ignition/i, /^Avionics/i, /^Alternator/i, /^Battery/i];
const verify = ["Brake · Check", "Engine · Check", "Electrical · Check"];

function desk(page: Page, touch = false) {
  const main = page.getByRole("main");
  const title = page.getByRole("heading", { level: 1 });
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
  async function press(...names: (string | RegExp)[]) {
    for (const name of names) {
      const target = button(name);
      if (touch) await target.tap();
      else await target.press("Enter");
      expect(await main.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    }
  }
  return { main, title, button, press };
}

test("keyboard from touchdown to checks, with an interruption and a changed switch", async ({ page }) => {
  await mountFlight(page, entry);
  const { title, press, main, button } = desk(page);
  await expect(title).toBeFocused();
  await expect(main).toContainText("30.0 m/s");
  await page.keyboard.press("Tab");
  await expect(button("End attempt")).toBeFocused();
  await press("Panel", "Forward", ...takeD);
  await expect(title).toBeFocused();
  await expect(main).toContainText("Tail 7.0 m before it");
  await press("Report clear");
  await expect(main).toContainText("tail still occupies the runway");
  await expect(button("Taxi to the junction")).toHaveCount(0);
  await press(exit[0]);
  await expect(main).toContainText("119.850");
  await expect(main).toContainText("0.0 m/s");
  await press(...exit.slice(1));
  await expect(main).toContainText("121.700");
  await expect(main).toContainText("via Delta, Foxtrot");
  await press("Read back via Alpha");
  await expect(main).toContainText("Verify the taxiway");
  await expect(button("Taxi to the junction")).toHaveCount(0);
  await press(...fork, "Turn right", "Taxi to the original spot");
  await expect(title).toHaveText("West ramp");
  await expect(button("Finish and review")).toHaveCount(0);
  await press(...hardware);
  await expect(main).toContainText("Radio dark");
  await expect(button("Engine · Mismatch")).toBeDisabled();
  await press("Wait 4 seconds", ...verify);
  await expect(button("Finish and review")).toBeVisible();
  await press("Set aside", /^Battery/i, /^Battery/i);
  await expect(main).toContainText("Checks set aside");
  await expect(button("Electrical · Recheck")).toBeDisabled();
  await press("Resume checks");
  await expect(button("Brake · Verified")).toBeVisible();
  await expect(button("Engine · Verified")).toBeVisible();
  await expect(button("Finish and review")).toHaveCount(0);
  await press("Electrical · Recheck");
  await page.screenshot({ path: test.info().outputPath("end-checks.png") });
  await press("Finish and review");
  await expect(title).toHaveText("Trainer A secured");
  await expect(main).toContainText("1,756 m");
  await page.screenshot({ path: test.info().outputPath("parked.png") });
  await expect(button(/^Battery/i)).toHaveCount(0);
  await page.getByText("Event trace", { exact: true }).press("Enter");
  await expect(main).toContainText("Early report");
  await expect(main).toContainText("Set checks aside");
  await press("Try again");
  await expect(title).toHaveText("Touchdown on 27");
  await expect(main).not.toContainText(/Early report|Verified|Event trace|Read back/);
});

test.describe("small phone", () => {
  test.use({ viewport: { width: 320, height: 600 }, hasTouch: true, isMobile: true });

  test("passes Delta, repairs a blocked call, and uses the assigned earlier stop", async ({ page }) => {
    await mountFlight(page, entry);
    expect(await page.evaluate(() => innerWidth)).toBe(320);
    const { title, press, main, button } = desk(page, true);
    await expect(button("Slow for Delta")).toBeInViewport({ ratio: 1 });
    await expect(button("Brake to a stop")).toBeInViewport({ ratio: 1 });
    await press("End attempt");
    await expect(main).toContainText("Paused while moving");
    await press("Next case", "Coast toward Delta", "Try Delta");
    await expect(main).toContainText("23.4 m/s");
    await press("Slow for Echo", "Turn left onto Echo");
    await expect(button("Continue to the exit stop")).toBeInViewport({ ratio: 1 });
    await press(...exit);
    await expect(main).toContainText("via Echo, Foxtrot");
    await press(...fork, "Turn right");
    await expect(main).toContainText("Transmission blocked");
    await expect(main).not.toContainText(/alternate|24 m before|change parking/i);
    await expect(button("Taxi to the original spot")).toHaveCount(0);
    await press("Ask Ground to repeat", "Read back the original spot");
    await expect(main).toContainText("Verify the new stopping point");
    await press("Read back the alternate stand", "Taxi to the alternate stand");
    await expect(title).toHaveText("West ramp");
    await press(...hardware, "Wait 4 seconds", ...verify, "Finish and review");
    await expect(title).toHaveText("Trainer A secured");
    await expect(main).toContainText("Alternate");
    await expect(main).toContainText("1,732 m");
    await expect(button("Next case")).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: test.info().outputPath("alternate-phone.png") });
    await press("Try again", "Brake to a stop");
    await expect(main).toContainText("Still occupied");
    await expect(main).toContainText("Shutdown unresolved");
  });

  test("works with WebGL unavailable, preserves a wrong turn, and shows unfinished checks", async ({ page }) => {
    await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await mountFlight(page, entry);
    const { press, main } = desk(page, true);
    await expect(main).toContainText("3D unavailable");
    await press(...takeD, ...exit, ...fork, "Turn left");
    await expect(main).toContainText("wrong heading");
    await expect(main).toContainText("Shutdown unresolved");
    await press("Try again", ...takeD, ...exit, ...fork, "Turn right", "Taxi to the original spot");
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await press(/^Parking brake/i, "Brake · Check", /^Mixture/i, "End attempt");
    await expect(main).toContainText("Verified");
    await expect(main).toContainText("Mismatch");
    await expect(main).not.toContainText("Trainer A secured");
  });
});
