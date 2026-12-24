import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

test.setTimeout(90_000);
const entry = "tests/flight-fixture/coach.tsx";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const instructor = (page: Page) => page.getByRole("region", { name: "Instructor" });
const radio = (page: Page) => page.getByRole("region", { name: "Ground radio" });
const capture = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(name + ".png") });
const air = "Manage the weather copy";

async function fit(page: Page) {
  expect(await page.locator("main").evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expect(page.getByText("Simulation", { exact: true })).toBeInViewport({ ratio: 1 });
}

function controls(page: Page, touch = false) {
  return async (...actions: string[]) => {
    for (const name of actions) {
      if (touch) await button(page, name).tap();
      else await button(page, name).press("Enter");
      await fit(page);
    }
  };
}

test("listen to Ground, decline a hint and keep the original omission beside the later repair", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 760 });
  await mountFlight(page, entry);
  const press = controls(page);
  const omission = "Runway 27 via Alpha, cross 18 at Alpha, Bravo, Skyhawk 734KT.";
  const repair = "Hold short of 27, Skyhawk 734KT.";
  await press("Read back Ground");
  await expect(button(page, "Independent")).toHaveAttribute("aria-pressed", "true");
  await expect(instructor(page)).not.toContainText("Question");
  await press("Guided");
  await expect(instructor(page)).toContainText("Which parts");
  await expect(button(page, "Show hint")).toHaveCount(0);
  await press("Your call");
  const input = page.getByRole("textbox", { name: "Your call" });
  await input.fill(omission);
  await press("Send");
  await expect(radio(page)).toContainText("frequency in use");
  await expect(instructor(page)).toContainText("Quiet");
  await press("Listen 30 s");
  await expect(radio(page)).toContainText("read back hold short instruction");
  await expect(instructor(page)).not.toContainText("hold short");
  const before = await radio(page).innerText();
  const clock = await page.locator("header").innerText();
  await capture(page, "correction");
  await press("No hint");
  await expect(instructor(page)).toContainText("Hint declined");
  await expect(button(page, "Compare example")).toHaveCount(0);
  await press("Revisit", "Show hint");
  await expect(instructor(page)).toContainText("Which words gave you a limit?");
  await capture(page, "hint");
  await press("Compare example");
  await expect(instructor(page)).toContainText("hold short of Runway 27");
  expect(await page.locator("header").innerText()).toBe(clock);
  expect(await radio(page).innerText()).toBe(before);
  await press("Your call");
  await expect(input).toHaveValue("");
  await input.fill(repair);
  await press("Send", "Listen 30 s");
  await expect(radio(page)).toContainText("Skyhawk 743KT");
  await press("Stop");
  await expect(page.getByText(omission, { exact: true })).toBeVisible();
  await expect(page.getByText(repair, { exact: true })).toBeVisible();
  await expect(page.getByText(/After example/)).toBeVisible();
  await capture(page, "review");
  await press("Try again");
  await expect(button(page, "Independent")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(omission)).toHaveCount(0);
  await press("Stop");
  await expect(page.getByText("Previous attempt")).toBeVisible();
});

test("a pilot can pause now, abandon an edit or stop with an unsent draft", async ({ page }) => {
  const started = new Date("2026-12-24T13:00:00Z");
  await page.clock.install({ time: started });
  await mountFlight(page, entry);
  const press = controls(page);
  await press("Read back Ground", "Guided");
  await page.clock.pauseAt(new Date(started.getTime() + 60_000));
  await button(page, "Resume").focus();
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(button(page, "Pause")).toBeFocused();
  await page.clock.runFor(1100);
  await press("Pause");
  await expect(button(page, "Resume")).toBeFocused();
  await expect(page.locator("header")).toContainText("00:40 · Paused");
  await press("Resume");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.clock.runFor(2000);
  await expect(page.locator("header")).toContainText("00:40 · Paused");
  await press("Resume", "Your call");
  const input = page.getByRole("textbox");
  await input.fill("Unsure of my route");
  await page.clock.runFor(3000);
  await expect(page.locator("header")).toContainText("00:40 · Paused");
  await page.keyboard.press("Escape");
  await press("Resume draft");
  await expect(input).toHaveValue("Unsure of my route");
  await press("Stop");
  await expect(page.getByText("Unsubmitted draft")).toBeVisible();
  await expect(page.getByText("No submission.")).toBeVisible();
  await expect(page.getByText("Unsure of my route")).toBeVisible();
});

test.describe("touch", () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 640 }, reducedMotion: "reduce" });

  test("keep traffic and a weather fragment visible together with no coaching over the call", async ({ page }) => {
    await mountFlight(page, entry);
    expect(await page.evaluate(() => innerWidth)).toBe(320);
    const tap = controls(page, true);
    await tap(air, "Guided", "Unable to respond");
    await expect(instructor(page)).toContainText("Response left open");
    await tap("Revisit", "Later", "Next moment");
    await expect(page.getByText("Call in progress")).toBeVisible();
    await expect(instructor(page)).toContainText("Quiet");
    await expect(button(page, "Revisit")).toHaveCount(0);
    await tap("Next moment");
    await expect(page.getByText(/traffic ahead/)).toBeInViewport({ ratio: 1 });
    await expect(page.getByText(/Altimeter 29.92/)).toBeInViewport({ ratio: 1 });
    await expect(button(page, "Stop")).toBeInViewport({ ratio: 1 });
    await capture(page, "traffic");
    await tap("Next moment");
    await expect(instructor(page)).toContainText("Question deferred");
    await tap("Revisit", "Weather copy");
    await page.setViewportSize({ width: 320, height: 380 });
    await page.getByRole("textbox").fill("Alder Bend Alfa. 29.91");
    await capture(page, "edit");
    await tap("Save copy");
    await page.setViewportSize({ width: 320, height: 640 });
    await tap("Show hint");
    await expect(instructor(page)).toContainText("Which field");
    await tap("Next moment");
    await expect(instructor(page)).not.toContainText("Which field");
    await expect(button(page, "Compare example")).toHaveCount(0);
    await expect(page.getByText("Alder Bend Alfa. 29.91")).toBeVisible();
    await tap("Stop");
    await expect(page.getByText("Unable to respond")).toBeVisible();
    await tap("Vary the traffic exchange", "Guided", "Weather copy");
    await page.getByRole("textbox").fill("Alder Bend Alfa");
    await tap("Cancel", "Next moment", "Next moment", "Next moment", "Next moment");
    await expect(page.getByText(/traffic ahead/)).toBeInViewport({ ratio: 1 });
    await expect(page.getByText(/Birds near river/)).toBeInViewport({ ratio: 1 });
    await expect(instructor(page)).toContainText("Quiet");
    await expect(button(page, "Guided")).toHaveCount(0);
    await expect(page.getByText(/no longer a factor/)).toHaveCount(0);
    await capture(page, "unresolved");
    await tap("Stop");
    await expect(page.getByText("Alder Bend Alfa", { exact: true })).toBeVisible();
    await expect(page.getByText("Previous attempt")).toBeVisible();
    await expect(button(page, "Vary the traffic exchange")).toHaveCount(0);
  });

  test("center the yoke only by agreement, then recover both axes before changing pitch", async ({ page }) => {
    await mountFlight(page, entry);
    const tap = controls(page, true);
    await tap(air, "Guided");
    await page.getByText("Center yoke assist", { exact: true }).tap();
    await expect(page.getByText(/cannot hold altitude or heading/)).toBeVisible();
    await tap("Give yoke to assist");
    await expect(button(page, "Pull 0.5 s")).toHaveCount(0);
    await expect(page.getByText(/Pitch and roll centered/)).toBeVisible();
    await capture(page, "assist");
    await tap("Weather copy");
    await expect(page.getByText(/Close the editor to take controls/)).toBeVisible();
    await tap("Cancel", "Take controls");
    await expect(page.getByText("You have the controls")).toBeVisible();
    await tap("Pull 0.5 s");
    await expect(instructor(page)).toContainText("Quiet");
    await expect(page.getByText("4.3°")).toBeVisible();
    await page.setViewportSize({ width: 568, height: 320 });
    await tap("Stop");
    await expect(page.getByText("Pilot took pitch and roll")).toBeVisible();
    await expect(page.getByText("Requested half yoke pull for 0.5 s")).toBeVisible();
    await tap("Try again");
    await expect(page.getByText("You have the controls")).toBeVisible();
    await page.setViewportSize({ width: 320, height: 380 });
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await tap("Weather copy");
    await page.getByRole("textbox").fill("Wait for traffic");
    await capture(page, "large");
    await tap("Cancel", "Resume draft", "Stop");
    await expect(page.getByText("Wait for traffic")).toBeVisible();
  });
});
