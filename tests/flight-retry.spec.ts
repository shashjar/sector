import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

const capture = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(name + ".png") });
const entry = "tests/flight-fixture/retry.tsx";
const fragment = "taxi via Alpha, … Runway 18.";
const revised = "hold short of Runway 18";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("a keyboard retry can miss a change, recover it and compare both sets of heard words", async ({ page }) => {
  await mountFlight(page, entry);
  const press = (name: string) => button(page, name).press("Enter");
  const radio = page.getByRole("region", { name: "Last received" });
  const draft = page.getByLabel("Your call", { exact: true });
  await expect(radio).toContainText("Cross Runway 18 at Alpha");
  await draft.fill("Unsent draft");
  await press("Listen 12 s");
  await expect(radio).toContainText(fragment);
  await press("Stop");
  await expect(page.getByRole("region", { name: "Decision retry" })).toContainText("3 retries left");
  await expect(page.locator("body")).not.toContainText(revised);
  await capture(page, "decision");
  await press("Retry this decision");
  await expect(page.getByRole("heading", { name: "Attempt 2 · Paused" })).toBeFocused();
  await expect(draft).toHaveValue("");
  await expect(page.getByRole("status")).toContainText("Earlier actions come from attempt 1");
  await expect(radio).toContainText("A · B · 27");
  await expect(radio).toContainText("Cross Runway 18 at Alpha");
  await press("Swap COM 1");
  await press("Listen 12 s");
  await expect(page.locator("body")).not.toContainText("amended");
  await press("Swap COM 1");
  await draft.fill("Ground, N734KT, say again.");
  await page.keyboard.press("Enter");
  await expect(radio).toContainText(revised);
  await press("Stop");
  await press("Review attempts");
  const evidence = page.getByRole("region", { name: "Pilot evidence" });
  await expect(evidence).toContainText("Decision retry");
  await expect(evidence).toContainText("say again");
  await press("Attempt 1");
  await expect(evidence).toContainText("Started at lesson entry");
  await page.getByRole("slider").press("End");
  await expect(evidence).toContainText(fragment);
  await expect(evidence).not.toContainText("say again");
  await expect(page.getByRole("dialog")).not.toContainText(revised);
  await capture(page, "earlier");
  await press("Attempt 2");
  await expect(evidence).toContainText("say again");
});

test.describe("narrow phone", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 600 } });
  test("a canceled restart preserves all four attempts and a fresh visit drops private work", async ({ page }) => {
    await mountFlight(page, entry);
    const tap = (name: string) => button(page, name).tap();
    for (let n = 1; n <= 4; n++) {
      await expect(page.getByRole("heading", { name: `Attempt ${n} · Paused` })).toBeVisible();
      if (n === 2) await capture(page, "return-phone");
      await tap("Listen 12 s");
      await tap("Stop");
      const decision = page.getByRole("region", { name: "Decision retry" });
      await expect(decision).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth && innerWidth === 320)).toBe(true);
      if (n === 1) await capture(page, "decision-phone");
      if (n < 4) {
        await expect(button(page, "Retry this decision")).toBeInViewport({ ratio: 1 });
        await tap("Retry this decision");
      }
    }
    await expect(button(page, "Retry this decision")).toHaveCount(0);
    await expect(page.getByText(/All three decision retries used/)).toBeVisible();
    await tap("Restart");
    await tap("Keep attempts");
    await expect(page.getByRole("heading", { name: "Attempt 4 · Stopped" })).toBeVisible();
    await tap("Review attempts");
    const choice = page.getByRole("group", { name: "Attempt" });
    await expect(choice.getByRole("button")).toHaveCount(4);
    await tap("Attempt 1");
    await expect(button(page, "Attempt 1")).toHaveAttribute("aria-pressed", "true");
    await capture(page, "attempts-phone");
    await tap("Clear review");
    await tap("Clear and close");
    await tap("Restart");
    await tap("Clear and restart");
    await expect(page.getByRole("heading", { name: "Attempt 1 · Paused" })).toBeVisible();
    await page.getByLabel("Your call", { exact: true }).fill("Local only");
    await tap("Exit");
    await expect(page.locator("body")).not.toContainText("A · B · 27");
    await tap("Enter a fresh exercise");
    await expect(page.getByLabel("Your call", { exact: true })).toHaveValue("");
    await tap("Listen 12 s");
    await tap("Stop");
    await expect(page.getByRole("region", { name: "Decision retry" })).toContainText("3 retries left");
  });
});
