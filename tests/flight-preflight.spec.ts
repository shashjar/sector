import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

test.setTimeout(75_000); // The cold station can use software WebGL.

const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const title = (p: Page, name: string) => p.getByRole("heading", { name, level: 1 });
const capture = (p: Page, name: string) => p.screenshot({ path: test.info().outputPath(name + ".png") });
const mount = (p: Page) => mountFlight(p, "tests/flight-fixture/preflight.tsx");
const notes = [
  "Compare the aiming point with the far end.",
  "Review the arrival while clear of the lake.",
  "Wait if traffic calls need my attention.",
  "Stop if we lose daylight for the return.",
];

async function fits(p: Page) {
  await expect(p.getByText("Simulation", { exact: true })).toBeInViewport({ ratio: 1 });
  const size = await p.getByRole("region", { name: "Preflight" }).evaluate(row => ({
    width: Math.max(row.parentElement!.scrollWidth, row.scrollWidth) - innerWidth,
    short: Array.from(row.querySelectorAll("button, summary, textarea, label")).filter(n => {
      const { width, height } = n.getBoundingClientRect();
      return width && (width < 43.9 || height < 43.9);
    }).map(n => n.textContent),
  }));
  expect(size).toEqual({ width: 0, short: [] });
}
async function fillBrief(p: Page) {
  const text = p.getByRole("textbox");
  await expect(text).toHaveCount(4);
  for (let i = 0; i < notes.length; i++) {
    await text.nth(i).tap();
    await p.keyboard.insertText(notes[i]);
  }
}

test("brief, interrupt, repair the wrong file and old plan, then request a cold study by keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 832 });
  await mount(page);
  const press = (name: string) => button(page, name).press("Enter");
  await press("Flight A");
  await expect(title(page, "Landing practice")).toBeFocused();
  await fits(page);
  await capture(page, "brief");
  await page.keyboard.press("Tab");
  await expect(button(page, "Quick brief")).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await expect(button(page, "Full review")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/Copper Lake/)).toBeVisible();
  await capture(page, "full");
  for (const note of notes) {
    await page.keyboard.press("Tab");
    await expect(page.getByRole("textbox").nth(notes.indexOf(note))).toBeFocused();
    await page.keyboard.insertText(note);
  }
  await press("Quick brief");
  await expect(page.getByRole("textbox").first()).toHaveValue(notes[0]);
  await capture(page, "notes");
  await press("Inspect left wheel");
  await expect(title(page, "Inspect the left wheel")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button(page, "Inspection view")).toBeFocused();
  await capture(page, "wheel");
  await press("Nothing to flag");
  await expect(title(page, "A passenger interrupts")).toBeFocused();
  await expect(page.getByText(/planted|Image review|no distinct spot/)).toHaveCount(0);
  await press("Ask them to wait");
  await expect(title(page, "Return to the wheel")).toBeFocused();
  await press("N743KT");
  await expect(page.getByRole("status")).toContainText("Different airplane");
  await capture(page, "records");
  await press("Review the plan");
  await expect(title(page, "Would you ask")).toBeFocused();
  await expect(page.getByText(/planted|Image review|no distinct spot/)).toHaveCount(0);
  await expect(page.getByText(/L1 · 1750Z/)).toBeVisible();
  await expect(page.getByText(/Replaced by L2/)).toBeVisible();
  await page.getByRole("radio", { name: "Keep both landings" }).press("Space");
  await page.getByRole("textbox").pressSequentially("The second stop was our plan.");
  await press("Request a start");
  await expect(title(page, "Start still in question")).toBeFocused();
  await expect(page.getByText("Reconsider the second landing under L2.")).toBeVisible();
  await expect(page.getByText(/Consult the left wheel record/)).toBeVisible();
  await expect(button(page, "Open cold cockpit")).toHaveCount(0);
  await press("Check records");
  await press("N734KT");
  await expect(page.getByRole("status")).toContainText("Matches this airplane");
  await press("Review the plan");
  await expect(page.getByRole("radio", { name: "Keep both landings" })).toBeChecked();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("radio", { name: "One full stop" })).toBeChecked();
  const reason = page.getByRole("textbox");
  await expect(reason).toHaveValue("The second stop was our plan.");
  await reason.press("ControlOrMeta+a");
  await page.keyboard.insertText("Use one landing and debrief with my instructor.");
  await capture(page, "decision");
  await press("Request a start");
  await expect(title(page, "Start requested")).toBeFocused();
  await capture(page, "requested");
  await page.getByText(/Start still in question · Keep both/).press("Enter");
  await expect(page.getByText("The second stop was our plan.")).toBeVisible();
  await press("Open cold cockpit");
  await expect(page.getByRole("region", { name: "Kneeboard" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Engine off");
  await expect(page.getByText(/Landing objective/)).toContainText(notes[0]);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Engine start withheld");
  await expect(page.locator("canvas")).toBeVisible();
  await capture(page, "cold");
});

test("an early decision can cancel without entering the aircraft or rating an unobserved wheel", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 720 });
  await mount(page);
  await button(page, "Flight B").click();
  await button(page, "Decide now").click();
  await page.getByRole("textbox").fill("I need to check the passenger load first.");
  await button(page, "Cancel lesson").click();
  await expect(title(page, "Lesson canceled")).toBeFocused();
  await expect(page.getByText(/Not inspected/)).toBeVisible();
  await expect(page.getByText(/Dark mark|No clue|No left wheel discrepancy/)).toHaveCount(0);
  await expect(button(page, "Open cold cockpit")).toHaveCount(0);
  await expect(page.getByText("I need to check the passenger load first.")).toBeVisible();
  await fits(page);
  await capture(page, "canceled");
});

test.describe("at a narrow seat", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 640 }, reducedMotion: "reduce" });

  test("touch inspection survives a postponed decision and a short viewport, with an unresolved finding", async ({ page }) => {
    await mount(page);
    const tap = (name: string) => button(page, name).tap();
    await tap("Flight B");
    await fits(page);
    await capture(page, "phone");
    await fillBrief(page);
    await tap("Inspect left wheel");
    await fits(page);
    const image = button(page, "Inspection view");
    const size = (await image.boundingBox())!;
    await image.tap({ position: { x: size.width * 284 / 900, y: size.height * 455 / 560 } });
    await expect(button(page, "Record mark")).toBeEnabled();
    await expect(button(page, "Record mark")).toBeInViewport({ ratio: 0.95 });
    await capture(page, "phone-wheel");
    await tap("Record mark");
    await expect(title(page, "A passenger interrupts")).toBeFocused();
    await fits(page);
    await capture(page, "phone-interrupt");
    await tap("Decide now");
    await tap("Postpone");
    await expect(title(page, "Lesson postponed")).toBeFocused();
    await tap("Answer passenger");
    await tap("Pause and hear the passenger");
    await tap("N734KT");
    await expect(page.getByRole("status")).toContainText("Origin unknown");
    await expect(page.getByText("I marked an area.")).toBeVisible();
    await expect(page.getByText(/Image review|overlaps/)).toHaveCount(0);
    await fits(page);
    await capture(page, "phone-query");
    await tap("Review the plan");
    await page.getByRole("radio", { name: "One full stop" }).tap();
    await page.setViewportSize({ width: 320, height: 380 });
    const reason = page.getByRole("textbox");
    await reason.tap();
    await page.keyboard.insertText("Still unsure what left that mark.");
    await expect(reason).toBeFocused();
    await expect(reason).toBeInViewport({ ratio: 0.8 });
    await fits(page);
    await capture(page, "phone-reason");
    await page.setViewportSize({ width: 320, height: 640 });
    await tap("Request a start");
    await expect(title(page, "Start still in question")).toBeFocused();
    await expect(page.getByText(/The aircraft record has an open question/)).toBeVisible();
    await expect(page.getByText(/Your mark overlaps the patch/)).toBeVisible();
    await expect(button(page, "Open cold cockpit")).toHaveCount(0);
    await fits(page);
    await capture(page, "phone-unresolved");
    await tap("Review brief");
    await expect(page.getByText(/Training office · L2/)).toBeVisible();
    await expect(page.getByRole("textbox").nth(2)).toHaveValue(notes[2]);
    await tap("Decide now");
    await expect(reason).toHaveValue("Still unsure what left that mark.");
    await tap("Cancel lesson");
    await expect(title(page, "Lesson canceled")).toBeFocused();
    await expect(page.getByText("Still unsure what left that mark.")).toHaveCount(2);
    await expect(page.getByText("Still unsure what left that mark.").first()).toBeVisible();
    await expect(button(page, "Open cold cockpit")).toHaveCount(0);
  });

  test("200% text, short landscape and a nonvisual report all preserve the concern", async ({ page }) => {
    await mount(page);
    const tap = (name: string) => button(page, name).tap();
    await tap("Flight A");
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await expect(page.getByRole("textbox").first()).toHaveCSS("font-size", "32px");
    await tap("Full review");
    await fits(page);
    await capture(page, "phone-200");
    await tap("Inspect left wheel");
    await page.getByText("Read a description").tap();
    await expect(page.getByText(/even gray pavement/)).toBeVisible();
    await fits(page);
    await tap("Report a ground mark");
    await fits(page);
    await page.setViewportSize({ width: 568, height: 300 });
    await tap("Ask them to wait");
    await tap("N734KT");
    await expect(page.getByRole("status")).toContainText("No left wheel discrepancy");
    await fits(page);
    await tap("Review the plan");
    await fits(page);
    await tap("Request a start");
    await expect(title(page, "Start still in question")).toBeFocused();
    await fits(page);
    await capture(page, "landscape-200");
    await expect(page.getByText(/Your wheel concern/)).toBeVisible();
    await expect(button(page, "Open cold cockpit")).toHaveCount(0);
  });
});
