import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

// The adjacent cockpit uses software WebGL in the local browser fixture.
test.setTimeout(75_000);

const sheet = (p: Page) => p.getByRole("region", { name: "Kneeboard", exact: true });
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const capture = (p: Page, name: string) => p.screenshot({ path: test.info().outputPath(name + ".png") });
async function fits(p: Page) {
  const result = await sheet(p).evaluate(node => ({
    overflow: Math.max(node.scrollWidth - node.clientWidth, document.querySelector("main")!.scrollWidth - innerWidth),
    buttons: [...node.querySelectorAll("button")].filter(b => b.offsetWidth < 44 || b.offsetHeight < 44
      || b.scrollWidth > b.clientWidth).map(b => b.textContent),
  }));
  expect(result).toEqual({ overflow: 0, buttons: [] });
}

async function open(p: Page, width: number, height: number) {
  await p.setViewportSize({ width, height });
  await mountFlight(p, "tests/flight-fixture/checklists.tsx");
  await expect(sheet(p).getByRole("textbox", { name: "From memory" })).toBeVisible();
  await expect(sheet(p)).not.toContainText(/Parking brake|Avionics switch|Tachometer|Outside scan/);
  await fits(p);
}

test("recall and recover the right switch from the keyboard", async ({ page }) => {
  await open(page, 1360, 900);
  const press = (name: string) => button(page, name).press("Enter");
  const notes = sheet(page).getByRole("textbox");
  await notes.fill("Short draft");
  await notes.fill("x".repeat(1201));
  await expect(sheet(page).getByRole("alert")).toContainText("1200");
  await expect(notes).toHaveValue("Short draft");
  await notes.fill("Parking brake set\nExtra note\n0 rpm\nLooked outside");
  await notes.press("Home");
  await notes.press("Shift+ArrowRight");
  const selection = await notes.evaluate((n: HTMLTextAreaElement) => [n.selectionStart, n.selectionEnd]);
  await notes.press("Escape");
  await expect(button(page, "Resume checklist")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(notes).toBeFocused();
  expect(await notes.evaluate((n: HTMLTextAreaElement) => [n.selectionStart, n.selectionEnd])).toEqual(selection);
  await capture(page, "recall");
  await press("Reveal checklist");
  await expect(sheet(page).getByRole("textbox")).toHaveCount(0);
  await press("I recalled this");
  await press("Extra line");
  await press("Missed item");
  await press("← Back");
  await press("Missed item");
  await press("I recalled this");
  await press("I recalled this");
  await expect(sheet(page)).toContainText("1 marked missed");
  await press("Check the cockpit");
  await expect(sheet(page)).toContainText("Check 01 / 04");
  await press("Check setting");
  await press("Next →");
  await press("Check setting");
  await press("Next →");
  await press("Set aside");
  await expect(sheet(page)).toContainText("03 · Tachometer");
  await press("Avionics switch");
  await expect(button(page, "Avionics switch")).toHaveAttribute("aria-pressed", "true");
  await press("Avionics switch");
  await expect(sheet(page)).toContainText("Recheck Avionics switch");
  await capture(page, "interruption");
  await press("Resume checklist");
  await expect(sheet(page).getByRole("heading", { name: "Tachometer" })).toBeVisible();
  await expect(sheet(page)).toContainText("1 verified · 0 self-reported");
  await capture(page, "recovery");
  await press("Recheck Avionics switch");
  await expect(sheet(page)).toContainText("Changed since your check");
  await press("Check setting");
  await press("Repeat check");
  await expect(sheet(page)).toContainText("1 verified · 0 self-reported");
  await press("Check setting");
  await press("Next →");
  await press("Check reading");
  await press("Next →");
  await press("I looked outside");
  await expect(sheet(page)).toContainText("Check 04 / 04");
  await expect(sheet(page)).toContainText("3 verified · 1 self-reported");
  await expect(sheet(page).getByRole("button", { name: /Avionics switch.*Missed.*Verified/ })).toBeVisible();
  await fits(page);
  await capture(page, "review");
  await press("Restart");
  await expect(button(page, "Keep attempt")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toContainText("3 verified · 1 self-reported");
  await press("Restart");
  await press("Discard and restart");
  await expect(notes).toHaveValue("");
  await expect(sheet(page)).not.toContainText(/Parking brake|verified|Missed/);
});

test.describe("at the narrow seat", () => {
  test.use({ hasTouch: true });
  test("separate mismatch, unavailable reading, recheck, repeat and restart by touch", async ({ page }) => {
    await open(page, 320, 680);
    const tap = (name: string) => button(page, name).tap();
    await sheet(page).getByRole("textbox").tap();
    await page.setViewportSize({ width: 320, height: 380 });
    await sheet(page).getByRole("textbox").fill("Parking brake");
    await expect(sheet(page).getByRole("textbox")).toBeInViewport({ ratio: 1 });
    await expect(button(page, "Reveal checklist")).toBeInViewport({ ratio: 1 });
    await fits(page);
    await capture(page, "phone-keyboard");
    await tap("Reveal checklist");
    await tap("I recalled this");
    await page.setViewportSize({ width: 320, height: 680 });
    await tap("← Back");
    await tap("Different or unsure");
    for (let i = 0; i < 3; i++) await tap("Missed item");
    await tap("Check the cockpit");
    await tap("Check setting");
    await tap("Next →");
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await tap("Parking brake");
    await expect(sheet(page)).toContainText("Recheck Parking brake");
    await tap("Resume checklist");
    await expect(sheet(page).getByRole("heading", { name: "Avionics switch" })).toBeVisible();
    await tap("Recheck Parking brake");
    await expect(button(page, "Check setting")).toBeDisabled();
    await expect(sheet(page)).toContainText("Mismatch");
    await fits(page);
    await capture(page, "phone-interruption");
    await tap("Parking brake");
    await tap("Check setting");
    await tap("Next →");
    await tap("← Back");
    await tap("Repeat check");
    await tap("Check setting");
    await tap("Next →");
    await tap("Next →");
    await tap("Stow panel");
    await expect(button(page, "Check reading")).toBeDisabled();
    await expect(sheet(page)).toContainText("Unavailable");
    await tap("Show panel");
    await tap("Check reading");
    await expect(sheet(page)).toContainText("2 verified · 0 self-reported");
    await fits(page);
    await capture(page, "phone-recovery");
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await fits(page);
    await capture(page, "phone-200");
    await tap("Restart");
    await tap("Discard and restart");
    await expect(sheet(page).getByRole("textbox")).toHaveValue("");
    await fits(page);
    await tap("Nothing recalled · Reveal");
    await expect(sheet(page)).toContainText("4 marked missed");
    await tap("Check the cockpit");
    await expect(sheet(page)).toContainText("0 verified · 0 self-reported");
    await fits(page);
  });
});
