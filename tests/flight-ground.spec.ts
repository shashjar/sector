import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

const notes = ["A", "18:00", "calm?", "2991", "27", "birds at river"];
const request = "Alder Bend Ground, Skyhawk 734KT, West ramp, request taxi with Alpha.";
const original = "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of 27, Skyhawk 734KT.";
const name = "tests/flight-fixture/ground.tsx";

function bench(page: Page, touch = false) {
  const press = (name: string) => {
    const button = page.getByRole("button", { name, exact: true });
    return touch ? button.tap() : button.press("Enter");
  };
  const say = async (text: string) => {
    await press("Your call");
    const draft = page.getByRole("textbox", { name: "Your call" });
    await expect(draft).toBeFocused();
    await draft.fill(text);
    await press("Send and resume");
  };
  const copy = async () => {
    const inputs = page.getByRole("region", { name: "ATIS notes" }).getByRole("textbox");
    await press("Write ATIS notes");
    await expect(inputs.first()).toBeFocused();
    for (const [index, note] of notes.entries()) {
      if (touch) await inputs.nth(index).tap();
      else if (index > 0) await page.keyboard.press("Tab");
      await expect(inputs.nth(index)).toBeFocused();
      await inputs.nth(index).fill(note);
    }
  };
  return { press, say, copy, log: page.getByRole("log"), note: page.getByRole("region", { name: "ATIS notes" }) };
}

test("old copy, blocked stop, retransmission, repair and retry keep separate evidence", async ({ page }) => {
  await mountFlight(page, name);
  const { press, say, copy, log, note } = bench(page);
  await copy();
  await press("Save and resume");
  await expect(page.getByRole("button", { name: "New copy" })).toBeFocused();
  for (const value of notes) await expect(note.getByText(value, { exact: true })).toBeVisible();

  await press("Hear ATIS");
  await expect(note).not.toContainText("newer ATIS");
  await press("Next issue");
  await say(request);
  await expect(log).toContainText("verify current airport information");
  await expect(page.getByText(/Bravo|departure end/)).toHaveCount(0);
  await press("Hear ATIS");
  await expect(log).toContainText("information Bravo. 1801Z");
  await expect(note).toContainText("newer ATIS");
  await expect(note).toContainText("2991");
  await say("N734KT, information Bravo.");
  await expect(log).toContainText("Cross Runway 18 at Alpha");
  await say(original);
  await expect(page.getByText("Readback matches this script")).toBeVisible();
  await press("Block amendment");
  await expect(log).toContainText("Transmission blocked");
  await expect(page.getByText("Readback matches this script")).toHaveCount(0);
  await expect(page.getByText(/amended taxi|hold short of Runway 18/i)).toHaveCount(0);
  await say("Ground, N734KT, say again.");
  await expect(log).toContainText("taxi via Alpha, hold short of Runway 18.");
  await say(original);
  await expect(log).toContainText("verify revised hold short instruction");
  await say("Alpha, hold short of 18, N734KT");
  await expect(page.getByText("Readback matches this script")).toBeVisible();
  await expect(note).toContainText("2991");
  await press("Try again");
  await expect(log).not.toContainText(request);
  await expect(note).not.toContainText("2991");
});

test.describe("small phone", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 600 } });

  test("read the shorthand while sending with the keyboard and a flight header", async ({ page }) => {
    await mountFlight(page, name);
    const { copy, press, log } = bench(page, true);
    await copy();
    await press("Save and resume");
    const saved = page.getByRole("button", { name: "New copy" });
    await expect(saved).toBeFocused();
    await expect(saved).toBeInViewport({ ratio: 1 });
    await press("Hear ATIS");
    await press("Your call");
    // Leave the same space as the two rows of controls in FlightRoom.
    await page.addStyleTag({ content: "main { height: calc(100dvh - 104px); margin-top: 104px }" });
    await page.setViewportSize({ width: 320, height: 380 });
    const draft = page.getByRole("textbox", { name: "Your call" });
    await draft.fill(request);
    await expect.poll(() => log.evaluate(node => node.scrollHeight - node.clientHeight - node.scrollTop)).toBeLessThan(2);
    const shorthand = page.getByRole("group", { name: "Your saved ATIS notes" });
    await expect(shorthand).toContainText("2991");
    for (const target of [draft, shorthand, page.getByRole("button", { name: "Send and resume" })]) {
      await expect(target).toBeInViewport({ ratio: 1 });
    }
    await press("Send and resume");
    await expect(log).toContainText("Cross Runway 18 at Alpha");
    const next = page.getByRole("button", { name: "Your call" });
    await expect(next).toBeFocused();
    await expect(next).toBeInViewport({ ratio: 1 });
  });

  test("restore the draft, keep its source, and ask for one progressive step", async ({ page }) => {
    await mountFlight(page, name);
    const { copy, press, say, log, note } = bench(page, true);
    await copy();
    await page.setViewportSize({ width: 320, height: 360 });
    const save = page.getByRole("button", { name: "Save and resume" });
    await save.scrollIntoViewIfNeeded();
    await expect(save).toBeInViewport({ ratio: 1 });
    await press("Cancel");
    await page.setViewportSize({ width: 320, height: 600 });
    await press("Next issue");
    await press("Hear ATIS");
    await press("Continue draft");
    await expect(note.getByRole("textbox").last()).toHaveValue(notes[5]);
    await expect(note).toContainText("draft started before");
    await press("Save and resume");
    await say(request.replace("Alpha", "Bravo"));
    await say(original);
    await say("Ground, Skyhawk 734KT, request progressive taxi, East ramp.");
    await expect(log).toContainText("verify position.");
    await say("N734KT, West ramp.");
    await expect(log).toContainText("next segment is Alpha.");
    await expect(note).toContainText("2991");
    for (const size of ["100%", "200%"]) {
      await page.addStyleTag({ content: "html { font-size: " + size + "; }" });
      const stack = page.getByRole("region", { name: "Alder Bend" });
      expect(await stack.evaluate(node => node.scrollHeight <= node.clientHeight + 1)).toBe(true);
      const header = page.getByRole("heading", { name: "Alder Bend Ground" });
      await page.getByRole("main").evaluate(node => { node.scrollTop = 0; });
      await expect(header).toBeInViewport({ ratio: 1 });
      expect(await stack.locator("*:visible").evaluateAll(nodes => nodes.filter(node =>
        node.clientWidth && node.scrollWidth > node.clientWidth + 1).map(node => node.tagName))).toEqual([]);
      expect(await stack.locator("button").evaluateAll(nodes => nodes.every(node => node.getBoundingClientRect().height >= 44))).toBe(true);
    }
  });
});
