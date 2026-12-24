import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

test.describe.configure({ timeout: 120_000 });
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const deck = (p: Page) => p.getByRole("region", { name: "Trainer A cockpit" });
const outside = (p: Page) => deck(p).getByRole("region", { name: "Outside description" });
const tick = (p: Page) => p.getByLabel("Tick", { exact: true });
const press = (p: Page, name: string) => button(p, name).press("Enter");
const trace = async (p: Page) => JSON.parse(await p.locator("#trace").innerText());
const capture = (p: Page, name: string) => p.screenshot({ path: test.info().outputPath(name + ".png") });

async function mount(page: Page, entry: string, touch = false) {
  // Test a true graphics-free entry. A hidden call to the WebGL renderer
  // would be observable even if the visible canvas were later removed.
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(fn, node, args) {
        if (/webgl/i.test(args[0])) {
          document.documentElement.dataset.gpu = "requested";
          return null;
        }
        return Reflect.apply(fn, node, args);
      },
    });
  });
  await mountFlight(page, "tests/flight-fixture/stepped.tsx");
  if (touch) await button(page, entry).tap();
  else await press(page, entry);
  await expect(outside(page)).toContainText(/horizon/i, { timeout: 80_000 });
  await expect(page.locator("html")).not.toHaveAttribute("data-gpu", "requested");
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.getByText("SIMULATION", { exact: true })).toBeInViewport();
}

test("one deliberate key press holds then releases, while a pointer straddling pause does nothing", async ({ page }) => {
  await mount(page, "West ramp");
  const brake = button(page, "Brake");
  await expect(brake).toBeDisabled();
  const announcements = await outside(page).getByRole("status").evaluateHandle(node => {
    const changes: string[] = [];
    const listener = new MutationObserver(() => changes.push(node.textContent ?? ""));
    listener.observe(node, { attributes: true, characterData: true, childList: true, subtree: true });
    return { changes, listener };
  });
  await press(page, "Resume");
  await page.getByLabel("Hold", { exact: true }).selectOption("5");
  await expect(brake).toHaveAttribute("aria-description", /0.25 s.*0.05 s/);
  await brake.focus();
  await page.keyboard.down("b");
  await page.keyboard.down("b");
  await page.keyboard.up("b");
  await expect(tick(page)).toHaveText("6");
  await expect(brake).toBeFocused();
  await expect(brake).toHaveAttribute("aria-pressed", "false");
  expect(await announcements.evaluate(({ listener, changes }) => {
    listener.disconnect();
    return changes;
  })).toEqual([]);
  expect(await trace(page)).toEqual([
    { kind: "control", frame: { source: "keyboard", actions: [{ kind: "hold", control: "brake", value: 1 }] } },
    { kind: "control", frame: { source: "keyboard", actions: [{ kind: "release", control: "brake" }] } },
  ]);
  await brake.hover();
  await page.mouse.down();
  await page.keyboard.press("p");
  await expect(brake).toBeDisabled();
  await press(page, "Resume");
  await page.mouse.up();
  await expect(tick(page)).toHaveText("6");
  await brake.evaluate((e: HTMLButtonElement) => e.click());
  await expect(tick(page)).toHaveText("12");
  expect((await trace(page))[0].frame.source).toBe("activation");
  await press(page, "Look right");
  await expect(button(page, "Look right")).toHaveAttribute("aria-pressed", "true");
  await expect(outside(page)).toContainText(/horizon/i);
  await deck(page).locator("summary", { hasText: "Aircraft controls" }).press("Enter");
  await press(page, "Assist yoke");
  await expect(button(page, "Full push")).toBeDisabled();
  await press(page, "Take yoke");
  await expect(button(page, "Full push")).toBeEnabled();
  await expect(tick(page)).toHaveText("14");
  await capture(page, "controls");
  // An ordinary tick between the start and end of a mouse gesture must
  // not prevent the pilot braking during a longer advance.
  await brake.hover();
  await page.mouse.down();
  await press(page, "Step");
  await page.mouse.up();
  await expect(tick(page)).toHaveText("21");
  expect((await trace(page))[1].frame.actions).toEqual([{ kind: "release", control: "brake" }]);
  await brake.hover();
  await page.mouse.down();
  await page.getByLabel("Hold", { exact: true }).selectOption("60");
  await page.mouse.up();
  await expect(tick(page)).toHaveText("21");
});

test("the actual cold model withholds starting and retains its disputed check", async ({ page }) => {
  await mount(page, "Cold");
  await press(page, "Resume");
  await page.getByLabel("Hold", { exact: true }).selectOption("60");
  await deck(page).locator("summary", { hasText: "Aircraft controls" }).press("Enter");
  for (const name of ["Battery", "Fuel valve open", "Mixture at run", "Hold Start"]) await press(page, name);
  await expect(tick(page)).toHaveText("64");
  await expect(page.getByRole("region", { name: "Cold study" })).toContainText("Start withheld");
  // The tachometer lags the already stopped engine (τ = 0.4 s).
  const panel = page.getByRole("region", { name: "Taxi controls" });
  await expect(panel.getByText("1 rpm", { exact: true })).toBeVisible();
  await expect(button(page, "Run")).toHaveAttribute("aria-pressed", "true");
  await capture(page, "cold-limit");
  for (let i = 0; i < 12; i++) await press(page, "Step");
  await expect(panel.getByText("0 rpm", { exact: true })).toBeVisible();
  await press(page, "Use running trainer");
  await expect(page.getByRole("region", { name: "Cold study" })).toHaveCount(0);
  await expect(tick(page)).toHaveText("77");
});

test("a draft and the selected receiver survive representation changes at zero elapsed time", async ({ page }) => {
  await mount(page, "West ramp");
  await press(page, "Resume");
  await deck(page).locator("summary", { hasText: "Radio stack controls" }).press("Enter");
  await press(page, "COM 2");
  await press(page, "Transfer COM 2");
  await expect(deck(page).getByLabel("COM 2 active MHz")).toHaveText("124.600");
  await press(page, "Your call");
  const text = "Alder Bend Ground, Skyhawk 734KT on West ramp";
  const draft = page.getByRole("textbox", { name: "Your call" });
  await draft.fill(text);
  await draft.press("b");
  await draft.press("Backspace");
  await expect(draft).toHaveValue(text);
  await expect(tick(page)).toHaveText("1");
  await press(page, "Cancel");
  await press(page, "Seated");
  await expect(button(page, "Retry 3D")).toBeVisible();
  await press(page, "Steps");
  await expect(outside(page)).toContainText(/horizon/i);
  await deck(page).locator("summary", { hasText: "Radio stack controls" }).press("Enter");
  await press(page, "COM 2");
  await expect(deck(page).getByLabel("COM 2 active MHz")).toHaveText("124.600");
  await press(page, "Continue call");
  await expect(draft).toHaveValue(text);
  await expect(draft).toBeFocused();
  await expect(tick(page)).toHaveText("1");
});

test("an aimed downwind study reveals only an anonymous shape and cannot claim visual contact", async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 920 });
  await mount(page, "Downwind");
  const before = await tick(page).innerText();
  await press(page, "Resume");
  const description = outside(page).getByRole("status");
  await expect(description).not.toContainText(/silhouette|N7|Runway|quarry|following/i);
  await press(page, "Look left");
  await expect(description).toContainText("paved strip crosses");
  await press(page, "Look ahead");
  await press(page, "Look closer");
  await press(page, "Left front");
  await press(page, "16×");
  await expect(description).toContainText(/o’clock · (Upper|Middle|Lower).*winged silhouette/i);
  await expect(description).not.toContainText(/N7|Runway|leader|occupied|cleared|runway in use/i);
  await press(page, "Read sight");
  await expect(page.locator("#trace")).toHaveAttribute("data-sight", "unavailable");
  await expect(tick(page)).toHaveText(before);
  await capture(page, "downwind");
  // A smaller apparent shape is no longer resolvable on the phone, even
  // though neither the airplane nor the traffic has moved.
  await page.setViewportSize({ width: 320, height: 600 });
  await expect(description).toContainText("No distinct aircraft shape");
  await press(page, "32×");
  await expect(description).toContainText("A small, indistinct mark.");
  await expect(description).not.toContainText(/winged|leader|N7/i);
  await expect(tick(page)).toHaveText(before);
  await page.setViewportSize({ width: 960, height: 920 });
  await expect(description).toContainText("winged silhouette");
  await button(page, "16×").press("Escape");
  await expect(button(page, "Look closer")).toBeFocused();
  await expect(description).toContainText(/horizon/i);
  await expect(description).not.toContainText("winged silhouette");
  await press(page, "Take control");
  await expect(page.getByRole("group", { name: "Leg assistance" })).toContainText("Manual");
  await expect(tick(page)).toHaveText(String(Number(before) + 1));
});

test.describe("one hand on the taxi strip", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 600 }, reducedMotion: "reduce" });
  test("can brake with the diagram open, reorient and read the panel at double text size", async ({ page }) => {
    await mount(page, "West ramp", true);
    const tap = (name: string) => button(page, name).tap();
    expect(await page.evaluate(() => innerWidth)).toBe(320);
    await tap("Resume");
    await expect(button(page, "Look ahead")).toBeInViewport();
    await expect(button(page, "Brake")).toBeInViewport();
    await capture(page, "west-320");
    await tap("Radio");
    await tap("Your call");
    const draft = page.getByRole("textbox", { name: "Your call" });
    await page.setViewportSize({ width: 320, height: 374 });
    await expect(page.getByLabel("Hold", { exact: true })).toHaveCount(0);
    await expect(draft).toBeFocused();
    await draft.pressSequentially("Alder Bend Ground");
    await expect(draft).toBeInViewport({ ratio: 0.95 });
    await expect(button(page, "Cancel")).toBeInViewport({ ratio: 0.95 });
    await capture(page, "draft-320");
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await draft.pressSequentially(",");
    await expect(draft).toBeInViewport({ ratio: 0.95 });
    await expect(draft).toBeFocused();
    await expect(tick(page)).toHaveText("0");
    await capture(page, "draft-double");
    await button(page, "Cancel").scrollIntoViewIfNeeded();
    await expect(button(page, "Cancel")).toBeInViewport({ ratio: 0.95 });
    await tap("Cancel");
    await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
    await page.setViewportSize({ width: 320, height: 600 });
    await tap("Continue call");
    await expect(draft).toHaveValue("Alder Bend Ground,");
    await tap("Cancel");
    await tap("Resume");
    await tap("Diagram");
    await tap("Brake");
    await expect(tick(page)).toHaveText("21");
    expect((await trace(page)).map((c: { frame: { source: string } }) => c.frame.source)).toEqual(["touch", "touch"]);
    await tap("Cockpit");
    await tap("Look left");
    await expect(outside(page)).toContainText(/horizon/i);
    await tap("Look ahead");
    await expect(outside(page)).toContainText(/horizon/i);
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await deck(page).locator("summary", { hasText: "Instrument and switch readings" }).tap();
    const panel = page.getByRole("region", { name: "Text panel" });
    const rpm = panel.locator("dl > div").filter({ hasText: "Tachometer" });
    await rpm.scrollIntoViewIfNeeded();
    await expect(rpm).toContainText("750 rpm");
    await expect(rpm.locator("dd")).toBeInViewport({ ratio: 0.95 });
    await expect(panel).toContainText("reach, sight recognition and handling");
    await expect(page.getByText("SIMULATION", { exact: true })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await capture(page, "panel-double-320");
    await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
    await page.setViewportSize({ width: 568, height: 320 });
    await tap("Brake");
    await expect(tick(page)).toHaveText("42");
    await expect(button(page, "Brake")).toBeInViewport();
    await capture(page, "brake-568");
  });
});
