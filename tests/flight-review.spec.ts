import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

const fixture = "tests/flight-fixture/review.tsx";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const notes = (page: Page) => page.getByRole("textbox", { name: /What did you expect/ });
const pilot = (page: Page) => page.getByRole("region", { name: "Pilot evidence" });
const capture = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(name + ".png") });
const reference = /Ground · G1|Charlie amendment|Instructor review pending|Ask an instructor|The hold short instruction is missing/;

async function absent(page: Page, text = reference) {
  const main = page.getByRole("main");
  await expect(main).not.toContainText(text);
  expect(await main.ariaSnapshot()).not.toMatch(text);
}

test("the actual parked exchange stays at the chosen point and an explanation precedes comparison", async ({ page }) => {
  await page.setViewportSize({ width: 1230, height: 1030 });
  await mountFlight(page, fixture);
  const slider = page.getByRole("slider");
  const press = (name: string) => button(page, name).press("Enter");
  const reveal = button(page, "Show comparison");
  await expect(slider).toHaveAttribute("aria-valuetext", "Point 5 · 0:02.05");
  await expect(pilot(page)).toContainText("Runway 27 via Alpha, cross 18 on Alpha, Bravo, Skyhawk 734KT.");
  await expect(pilot(page)).not.toContainText("read back hold short instruction");
  await absent(page);
  await capture(page, "parked");
  await notes(page).fill("   ");
  await expect(reveal).toBeDisabled();
  await notes(page).fill("I copied the crossing but lost track of where to stop.");
  await press("Show comparison");
  await expect(page.getByRole("heading", { name: "Compare with the record" })).toBeFocused();
  await expect(page.getByText(/The hold short instruction is missing/)).toBeVisible();
  await expect(page.getByText(/readback now matches/)).toBeVisible();
  await expect(page.getByText("Skyhawk 734KT, read back hold short instruction.", { exact: true })).toBeVisible();
  await expect(page.getByText("Hold short of Runway 27, Skyhawk 734KT.", { exact: true })).toBeVisible();
  await expect(page.getByText("Ground · G1")).toBeVisible();
  await capture(page, "parked-review");
  await press("Hide comparison");
  await absent(page);
  await expect(notes(page)).toHaveValue(/copied/);
  await slider.press("Home");
  await expect(slider).toHaveValue("1");
  await expect(notes(page)).toHaveValue("");
  await absent(page, /via Alpha|read back hold short|Runway 27/i);
  await slider.press("ArrowRight");
  await expect(pilot(page)).toContainText("say position");
  await slider.press("End");
  await expect(pilot(page)).toContainText("Hold short of Runway 27, Skyhawk 734KT.");
  await press("← Previous");
  await expect(slider).toHaveValue("6");
  await press("Transcript only");
  await expect(pilot(page)).toContainText("Alder Bend Ground, Skyhawk 734KT, request taxi.");
  await press("Next →");
  await press("Cut short");
  await expect(pilot(page)).toContainText("No later words were captured.");
  await slider.press("End");
  await expect(slider).toHaveValue("5");
  await absent(page, /read back hold short instruction|matches this script/);
});

test("compare received and withheld turns without adding a new call or path", async ({ page }) => {
  await page.setViewportSize({ width: 1320, height: 980 });
  await mountFlight(page, fixture);
  const press = (name: string) => button(page, name).press("Enter");
  await press("Alpha A");
  await expect(pilot(page)).toContainText("Continue straight.");
  await absent(page);
  await notes(page).fill("I expected the left turn farther ahead.");
  await press("Show comparison");
  await expect(page.getByText(/readback matched/)).toBeVisible();
  await expect(page.getByText(/full aircraft passed/)).toBeVisible();
  await expect(page.getByRole("img")).toBeVisible();
  await capture(page, "fork-review");
  await press("Transcript only");
  await expect(page.getByRole("img")).toHaveCount(0);
  await expect(page.getByText(/full aircraft passed/)).toBeVisible();
  await press("Alpha B");
  await absent(page, /Charlie|full aircraft passed|expected the left turn/i);
  await expect(pilot(page)).toContainText("Alpha, … Hold short of Runway 27 at …");
  await expect(notes(page)).toHaveValue("");
  await notes(page).fill("I only knew a change was coming.");
  await press("Show comparison");
  await expect(page.getByText(/still unresolved/)).toBeVisible();
  await expect(page.getByText(/The note says Bravo/)).toBeVisible();
  await press("Hide comparison");
  await absent(page, /Charlie/);
  await expect(page.getByRole("button", { name: /transmit|send|resume|tune|retry|play|enter runway/i })).toHaveCount(0);
  await press("Clear review");
  await page.keyboard.press("Escape");
  await expect(notes(page)).toHaveValue(/a change/);
  await press("Clear review");
  await press("Clear and close");
  await expect(page.getByText("Review cleared")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await absent(page, /N734KT|Alpha|I only knew|earlier points|indications|amendment/i);
});

test.describe("phone", () => {
  test.use({ viewport: { width: 320, height: 680 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });

  test("touch, short keyboard height and double text preserve the blocked interval", async ({ page }) => {
    await mountFlight(page, fixture);
    const tap = (name: string) => button(page, name).tap();
    const fits = async () => {
      const layout = await page.getByRole("main").evaluate(root => ({
        width: window.innerWidth,
        tooWide: [root, ...root.querySelectorAll("section,div,button")].filter(el => el.scrollWidth > el.clientWidth + 1)
          .map(el => el.tagName),
        small: [...root.querySelectorAll("button, input, summary, textarea")].filter(el => {
          const r = el.getBoundingClientRect();
          return r.width && (r.width < 44 || r.height < 44);
        }).map(el => el.textContent),
      }));
      expect(layout).toEqual({ width: 320, tooWide: [], small: [] });
      await expect(page.getByText("Simulation · Fictional field", { exact: true }).first()).toBeInViewport();
    };
    await tap("Alpha B");
    await expect(pilot(page)).toContainText("I thought I heard Bravo");
    await absent(page, /Charlie/);
    await fits();
    await capture(page, "phone-gap");
    await page.setViewportSize({ width: 320, height: 382 });
    await notes(page).tap();
    await notes(page).fill("I could wait and clarify.");
    await tap("Show comparison");
    await expect(page.getByText("Ground · Charlie amendment")).toBeVisible();
    await page.setViewportSize({ width: 320, height: 680 });
    await page.getByRole("heading", { name: "Compare with the record" }).evaluate(h => h.scrollIntoView({ block: "start" }));
    await fits();
    await capture(page, "phone-comparison");
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await fits();
    await tap("Hide comparison");
    await absent(page, /Charlie/);
    await tap("← Previous");
    await expect(notes(page)).toHaveValue("");
    await fits();
    await tap("Clear review");
    await tap("Clear and close");
    await expect(page.getByText("Review cleared")).toBeVisible();
  });
});
