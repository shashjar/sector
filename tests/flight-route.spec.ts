import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

const fixture = "tests/flight-fixture/route.tsx";
const first = /^Trace Alpha To Alpha west/;
const initial = [first, /^Trace across Runway 18/, /^Trace Alpha To Alpha at Bravo/, /^Trace Bravo/, "Mark stop here"];
const taxi = ["Save my sketch", "Taxi along Alpha", "Approach Runway 18"];
const brake = "Brake to a stop";
const again = "Ask Ground to repeat";

function bench(page: Page, touch = false) {
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
  async function press(...sequence: (string | RegExp)[]) {
    for (const name of sequence) {
      if (touch) await button(name).tap();
      else await button(name).press("Enter");
      const overflow = await page.locator("main").evaluate(main => main.scrollWidth - main.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    }
  }
  return { button, press, title: page.getByRole("heading", { level: 1 }), main: page.locator("main") };
}

test("keyboard rebrief, missed turn, deliberate stop and fresh retry keep both records", async ({ page }) => {
  await mountFlight(page, fixture);
  const { button, press, main, title } = bench(page);
  await expect(title).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button(first)).toBeFocused();
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  await expect(button(/^Trace across Runway 18/)).toBeFocused();
  await press(...initial.slice(1), ...taxi, "Cross Runway 18 on Alpha");
  await expect(main).toContainText("Transmission blocked");
  await expect(main).not.toContainText(/amended taxi|Charlie|matches|Scripted route/);
  await expect(main).toContainText("Paused · 7.8 kt");
  await expect(button("Approach the junction")).toHaveCount(0);
  await press(brake);
  await expect(main).toContainText("Paused · Stopped");
  await expect(main).not.toContainText("Charlie");
  await press(again);
  await expect(title).toHaveText("Rebrief the change");
  await expect(main).toContainText("175 m to the junction");
  await expect(page.locator("blockquote")).toContainText("Hold short of Runway 27 at Charlie.");
  await expect(button(first)).toHaveCount(0);
  await press(/^Trace Charlie/, "Mark stop here", "Save my sketch", "Approach the junction", "Stay on Alpha");
  await expect(title).toHaveText("Beyond the junction");
  await press(brake);
  await expect(main).not.toContainText(/matches|Scripted route|continued past|incursion/);
  await press("Compare sketch and taxi");
  await expect(main).toContainText("You continued past the Charlie turn");
  await expect(main).not.toContainText("incursion");
  await expect(page.getByText("Your drawing matches this instruction.")).toHaveCount(2);
  await page.getByText("Movement record", { exact: true }).press("Enter");
  await expect(main).toContainText("Tick 2790 · G1");
  await expect(main).toContainText("Tick 4797 · Charlie amendment");
  await expect(main).toContainText("E 319.40 m");
  await press("Try again");
  await expect(title).toBeFocused();
  await expect(title).toHaveText("Plan the taxi");
  await expect(main).toContainText("00:00");
  await expect(page.locator("figure polyline")).toHaveCount(0);
  await expect(main).not.toContainText(/matches|amended taxi|Movement record/);
  await expect(button("Save my sketch")).toBeDisabled();
});

test.describe("narrow phone", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 600 } });

  test("a wrong revised drawing can accompany a measured stop short of 27", async ({ page }) => {
    await mountFlight(page, fixture);
    const { press, title, main, button } = bench(page, true);
    await press(...initial, ...taxi);
    await expect(button(brake)).toBeInViewport({ ratio: 1 });
    const map = page.locator("figure");
    await expect(map.getByText("18–36", { exact: true })).toBeInViewport({ ratio: 1 });
    await press("Cross Runway 18 on Alpha");
    await expect(map.getByText("36–18", { exact: true })).toHaveCount(0);
    await press(again);
    await press(/^Trace Alpha To Alpha at Bravo/, /^Trace Bravo/, "Mark stop here", "Save my sketch");
    await press("Approach the junction");
    await expect(map.getByText("← C", { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(button(brake)).toBeInViewport({ ratio: 1 });
    await press("Turn left onto Charlie");
    await expect(title).toHaveText("Approaching Runway 27");
    await expect(map.getByText("9–27", { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(button(brake)).toBeInViewport({ ratio: 1 });
    await press(brake, "Compare sketch and taxi");
    await expect(main).toContainText("You stopped short of the 27 line on Charlie.");
    await expect(main).toContainText("At step 1, your drawing shows Alpha to the Bravo junction.");
    await expect(main).toContainText("The script calls for Charlie toward Runway 27.");
    await expect(main).not.toContainText("incursion");
    await page.getByText("Compare lines", { exact: true }).last().tap();
    await expect(page.getByRole("list", { name: "Scripted route" })).toBeVisible();
    await expect(page.locator("figure polyline[stroke='#82ebc4']").last()).toHaveCSS("stroke-dasharray", "10px, 7px");
    await press("Try again");
    await expect(title).toBeInViewport();
  });

  test("a blocked call before 18 requires clarification and a new sketch", async ({ page }) => {
    await mountFlight(page, fixture);
    const { press, main, button } = bench(page, true);
    await press("End attempt", "Next case", ...initial, ...taxi.slice(0, 2));
    await expect(main).not.toContainText(/amended taxi|hold short of Runway 18/);
    await press(brake, again);
    await expect(main).toContainText("hold short of Runway 18.");
    await expect(button("Save my sketch")).toBeDisabled();
    await press(first, "Mark stop here", "Save my sketch", "Approach Runway 18", brake);
    await expect(main).toContainText("Ended · Stopped");
    await expect(button("Cross Runway 18 on Alpha")).toHaveCount(0);
    await press("Compare sketch and taxi");
    await expect(main).toContainText("You stopped short of the 18 west line on Alpha.");
    await press("Try again");
    await expect(main).not.toContainText(/amended taxi|Transmission blocked/);
  });
});
