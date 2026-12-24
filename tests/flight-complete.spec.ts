import { expect, test } from "@playwright/test";
import { returnToField } from "./flight-fixture/arrival";
import { park } from "./flight-fixture/park";
import { capture } from "./flight-fixture/localFlight";

test.skip(process.env.SECTOR_FLIGHT_PREVIEW !== "1", "Requires the private flight build");
test.describe.configure({ timeout: 300_000 });

test("carry the landing roll through a Ground repair, two assisted legs and interrupted end checks", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1380, height: 860 });
  const flight = await returnToField(page, baseURL!);
  await park(page, flight);
  await flight.clean();
});

test.describe("a short phone in the landing roll", () => {
  test.use({ hasTouch: true, viewport: { width: 1280, height: 800 } });

  test("braking preempts an unfinished call without sending it or completing the flight", async ({ page, baseURL }) => {
    const { act, advance, b, call, hit, clean, timer } = await returnToField(page, baseURL!);
    await hit("Card");
    await act("Echo");
    await hit("Radio");
    await call("Runway 27, cleared to land, N734KT.", 95_000);
    await expect(b("Brake to stop")).toBeVisible();
    const summary = page.locator("summary").filter({ hasText: /Audio & COM/ });
    await summary.press("Enter");
    await hit("Edit COM 2 standby MHz");
    const dialog = page.getByRole("dialog", { name: "Standby entry" });
    await expect(dialog.getByRole("button", { name: "Brake and resume" })).toBeEnabled();
    await hit("Cancel");
    await act("Resume");
    await summary.press("Enter");
    await page.setViewportSize({ width: 360, height: 760 });
    await advance(0);
    await capture(page, "phone-roll");
    await hit("Your call");
    const draft = page.getByRole("textbox", { name: "Your call" });
    await draft.fill("Still rolling, N734KT.");
    await page.setViewportSize({ width: 320, height: 380 });
    const paused = await timer.innerText();
    await advance(4000);
    await expect(timer).toHaveText(paused);
    const brake = b("Brake and resume");
    await expect(brake).toBeInViewport({ ratio: 1 });
    await capture(page, "phone-draft");
    await brake.tap();
    await advance(1000);
    await expect(b("Braking")).toBeDisabled();
    await expect(timer).not.toHaveText(paused);
    await page.setViewportSize({ width: 320, height: 640 });
    await advance(25_000);
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Braked to a stop");
    await expect(b("Continue call")).toHaveCount(0);
    await expect(page.getByText("Draft not sent")).toBeVisible();
    await expect(page.getByText("Still rolling, N734KT.")).toBeVisible();
    await expect(b("New copy")).toHaveCount(0);
    await capture(page, "phone-braked");
    await hit("Review");
    await page.getByRole("textbox", { name: /Which cue/ }).fill("I stopped on the runway. I was still typing.");
    await hit("Compare with flight record");
    const record = page.getByRole("region", { name: "Return to parking" });
    await expect(record).toContainText("Stopped early · Flight incomplete");
    await expect(record).toContainText("Shutdown unresolved");
    await expect(record).not.toContainText("Still rolling");
    await expect(record).not.toContainText("Airplane secured");
    await capture(page, "phone-review");
    await hit("Try again");
    await advance(0);
    await expect(timer).toHaveText("07:50");
    await expect(b("Continue to Tower")).toBeEnabled();
    await expect(b("Brake to stop")).toHaveCount(0);
    await expect(b("Continue call")).toHaveCount(0);
    await clean();
  });
});
