import { expect, test } from "@playwright/test";
import { returnToField } from "./flight-fixture/arrival";
import { capture } from "./flight-fixture/localFlight";

test.skip(process.env.SECTOR_FLIGHT_PREVIEW !== "1", "Requires the flight preview build");
test.use({ hasTouch: true, viewport: { width: 1380, height: 860 } });

test("request a report, make an early return, then reconsider from the saved climb", async ({ page, baseURL }) => {
  test.setTimeout(360_000);
  const watch = page.getByRole("region", { name: "Destination check" });
  const desktop = { width: 1380, height: 860 };
  const phone = { width: 320, height: 620 };
  const { b, hit, clean, call, log, act, advance } = await returnToField(page, baseURL!, "normal", {
    departure: "plan", information: "Bravo",
    async climb({ hit, act, b, advance }) {
      await act("Trim +21", 140_000);
      await hit("Card");
      await act("Request update", 24_000);
      await expect(watch).toContainText("No ATIS words received");
      await expect(page.locator("body")).not.toContainText(/closes at|information Bravo/i);
      await hit("Radio");
      const summary = page.locator("summary").filter({ hasText: /Audio & COM/ });
      await summary.press("Enter");
      await hit("Edit COM 1 standby MHz");
      await page.getByRole("textbox", { name: "COM 1 standby MHz" }).fill("124.600");
      await act("Set and resume");
      await act("Transfer COM 1");
      const monitor = page.getByRole("checkbox", { name: "MON 1" });
      if (!await monitor.isChecked()) { await monitor.press("Space"); await advance(); }
      await expect(summary).toContainText("TX 119.850");
      await summary.press("Enter");
      await page.setViewportSize(phone);
      await advance(0);
      await hit("Card");
      const update = b("Request update");
      await update.focus();
      await expect(update).toBeInViewport({ ratio: 1 });
      const box = (await update.boundingBox())!;
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await advance(1000);
      await expect(watch).toContainText("Waiting for the next cycle");
      await advance(23_000);
      await expect(watch).toContainText(/information Bravo.*Runway 27 closes at 1831Z/);
      await expect(watch.getByRole("status")).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await capture(page, "phone-atis");
      await page.setViewportSize(desktop);
      await advance(15_000);
      await capture(page, "request");
    },
  });
  await expect(log).toContainText(/cleared to land/i);
  await call("Runway 27, cleared to land, N734KT.", 95_000);
  await expect(page.getByText("Touchdown · Review before rollout")).toBeVisible();
  await hit("Review");
  const record = page.getByRole("region", { name: "Changing plan comparison" });
  await expect(record).toHaveCount(0);
  await page.getByRole("textbox", { name: /Which cue/ }).fill("I left out the climb after hearing the closure time.");
  await hit("Compare with flight record");
  await expect(record).toContainText("Touchdown at");
  await record.locator("summary").press("Enter");
  await expect(record).toContainText(/Set airwork aside.*information Bravo/);
  await expect(record).toContainText("No words received");
  await capture(page, "decision");
  await hit("Practice from the outbound check");
  await expect(b("Resume")).toBeEnabled();
  await hit("Card");
  await expect(watch).not.toContainText(/closes at|words received/);
  await act("Resume", 68_000);
  await b("Throttle 50%").focus();
  await page.keyboard.press("h");
  await page.keyboard.press("z");
  // A later return with no new report. Saving a plan cannot steer the
  // airplane, grant a clearance or transmit the missed information.
  await advance(175_000);
  await hit("Plan return");
  await page.getByRole("textbox", { name: "Return plan" }).fill("I went farther west this time.");
  await act("Save plan and resume");
  await expect(b("Begin return")).toBeEnabled();
  await expect(watch).not.toContainText(/closes at/);
  await page.setViewportSize(phone);
  await advance(0);
  await hit("Card");
  await hit("Stop to discuss");
  await page.getByRole("textbox", { name: /Which cue/ }).first().fill("I needed a fresh update before continuing.");
  await hit("Compare with flight record");
  await expect(record).toContainText("Try 2 · Return planned");
  await expect(record).toContainText("Try 1 · Return planned");
  await record.locator("summary").first().press("Enter");
  await expect(record).toContainText("information Alfa");
  await expect(record).not.toContainText("Scenario boundary");
  await capture(page, "retry-phone");

  // Let the last attempt run up against the actual scenario boundary.
  // Explicitly ask for a return leg. Never supply a fix or position.
  await page.setViewportSize(desktop);
  await advance(0);
  await hit("Practice from the outbound check");
  await act("Resume", 68_000);
  await b("Throttle 50%").focus();
  await page.keyboard.press("h");
  await page.keyboard.press("z");
  for (let i = 0; i < 5; i++) await advance(110_000);
  await hit("Card");
  await hit("Plan return");
  await page.getByRole("textbox", { name: "Return plan" }).fill("I delayed my decision. Check the report before joining.");
  await act("Save plan and resume");
  await act("Begin return");
  await act("Assist · Quarry");
  for (let i = 0; i < 5; i++) await advance(100_000);
  await expect(page.getByRole("alert").filter({ hasText: "Rehearsal held for discussion" })).toBeVisible();
  await expect(b("Resume")).toBeDisabled();
  await expect(page.getByRole("timer")).toHaveText("30:59");
  await expect(page.locator("main")).not.toContainText(/closes at|information Bravo/i);
  await capture(page, "boundary");
  await hit("Review");
  await page.getByRole("textbox", { name: /Which cue/ }).first().fill("I missed the later broadcast.");
  await hit("Compare with flight record");
  await expect(record).toContainText("Scenario boundary · Runway 27 closes at 1831Z");
  await expect(record).toContainText("No supported landing.");
  await capture(page, "comparison");

  // Entry is the supplied ramp stop, even after a later closure in the air.
  await hit("Try again");
  await expect(b("Continue to Tower")).toBeEnabled();
  await hit("Stop");
  await expect(record).toHaveCount(0);
  await page.getByRole("textbox", { name: /Which cue/ }).first().fill("Check my radio setup at Bravo.");
  await hit("Compare with flight record");
  await expect(record).toContainText("Try 1 · Return planned");
  await expect(record).toContainText("Scenario boundary · Runway 27 closes at 1831Z");
  await expect(record).not.toContainText("Try 4");
  await clean();
});
