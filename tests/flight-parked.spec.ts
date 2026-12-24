import { expect, test, type Locator, type Page } from "@playwright/test";
import { isolated } from "./flight-fixture/isolation";

const pilot = "N734KT";
const request = "Alder Bend Ground, Skyhawk 734KT, West ramp, request taxi with Alfa.";
const original = "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of 27, N734KT.";
const again = "Ground, N734KT, say again.";
const revised = "Alpha, hold short of 18, N734KT.";
const firstNote = "A ×18 B | 27";
const nextNote = "A / pause at 18";
const reasoning = "Wait on Alpha. The crossing is gone.";

async function enter(page: Page, baseURL: string, touch: boolean, partialCopy = false) {
  const clean = await isolated(page, baseURL);
  const time = new Date("2026-12-24T12:00:00Z");
  await page.clock.install({ time });
  await page.goto("/practice/flight");
  const by = (name: string) => page.getByRole("button", { name, exact: true });
  const activate = (control: Locator) => touch ? control.tap() : control.press("Space");
  const press = (name: string) => touch ? by(name).tap() : by(name).press("Enter");
  const run = (ms: number) => page.clock.runFor(ms);
  const log = page.getByRole("log", { name: "Ground caption" });
  const atis = page.getByRole("log", { name: "ATIS caption" });
  const timer = page.getByRole("timer");
  const draft = page.getByRole("textbox", { name: "Your call" });
  const call = async (text: string, duration: number) => {
    await press("Your call");
    await expect(draft).toBeFocused();
    await expect(draft).toBeEmpty();
    await draft.fill(text);
    await press("Send and resume");
    await run(duration);
  };
  const note = async (text: string, edit = false) => {
    await press(edit ? "Edit taxi notes" : "Add taxi notes");
    const pad = page.getByRole("textbox", { name: /Taxi notes/ });
    await expect(pad).toBeFocused();
    if (edit) await expect(pad).toHaveValue(firstNote);
    await pad.fill(text);
    await press("Save and resume");
    if (touch && edit) {
      await page.evaluate(() => window.dispatchEvent(new Event("blur")));
      await expect(page.getByText("Changes unsaved")).toBeVisible();
      await expect(by("Continue taxi notes")).toBeFocused();
      await expect(page.getByText(firstNote, { exact: true })).toBeVisible();
      await expect(page.getByText(text, { exact: true })).toHaveCount(0);
      await press("Continue taxi notes");
      await expect(pad).toHaveValue(text);
      await press("Save and resume");
    }
    await run(100);
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    await expect(by("Edit taxi notes")).toBeFocused();
    await expect(page.getByText("Changes unsaved")).toHaveCount(0);
  };
  await expect(page.getByRole("radio", { name: "First call" })).toBeChecked();
  await page.clock.pauseAt(new Date(time.getTime() + 60000));
  await activate(touch ? page.getByText("Busy channel", { exact: true }) : page.getByRole("radio", { name: "Busy channel" }));
  await expect(by("Enter simulation")).toHaveCount(1);
  await press("Enter simulation");
  await expect(timer).toHaveText("00:00");
  await expect(by("Resume")).toBeEnabled();
  await expect(page.getByText(/Parking brake set/)).toBeVisible();
  await press("Tune radios");
  await press("Transfer COM 2");
  await run(1200);
  await activate(page.getByRole("checkbox", { name: "MON 2" }));
  await run(100);
  await press("Hide radios");
  await run(8500);
  await expect(atis).toContainText("Transmission interrupted");
  if (partialCopy) {
    await press("Write ATIS notes");
    await page.getByRole("textbox", { name: "Information" }).fill("A?");
    await press("Save and resume");
  }
  await run(12000);
  await expect(atis).toContainText("information Alfa. 1800Z");
  return { by, activate, press, run, log, timer, draft, call, note, clean };
}

if (process.env.SECTOR_FLIGHT_PREVIEW === "1") {
  test("a short keyboard leaves the active ATIS field and its label in view", async ({ page, baseURL }) => {
    const clean = await isolated(page, baseURL!);
    for (const [width, height, percent] of [[320, 380, 200], [568, 320, 100]]) {
      await page.setViewportSize({ width, height });
      await page.goto("/practice/flight");
      await page.addStyleTag({ content: "html { font-size: " + percent + "% }" });
      await page.getByText("Busy channel", { exact: true }).click();
      await page.getByRole("button", { name: "Enter simulation" }).click();
      await page.getByRole("button", { name: "Write ATIS notes" }).press("Enter");
      const header = page.locator("header");
      await expect(header.getByText("Simulation", { exact: true })).toBeInViewport({ ratio: 1 });
      await expect(header.getByRole("button", { name: "Stop" })).toBeInViewport({ ratio: 1 });
      await expect(header.getByRole("link", { name: "All practice" })).toBeInViewport({ ratio: 1 });
      const bottom = (await header.boundingBox())!.height;
      expect(bottom).toBeLessThan(height / 3);
      const fields = page.getByRole("region", { name: "ATIS notes" }).getByRole("textbox");
      for (let i = 0; i < 6; i++) {
        if (i) await page.keyboard.press("Tab");
        await expect(fields.nth(i)).toBeFocused();
        if (i === 4) {
          // The software keyboard can come back while the same field has focus.
          await page.setViewportSize({ width, height: 650 });
          await page.setViewportSize({ width, height });
          await expect(fields.nth(i)).toBeFocused();
        }
        const label = fields.nth(i).locator("..");
        await expect(label).toBeInViewport({ ratio: 0.99 });
        expect((await label.boundingBox())!.y).toBeGreaterThanOrEqual(bottom - 1);
        await page.keyboard.type("A");
      }
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Save and resume" })).toBeFocused();
    }
    await clean();
  });

  for (const touch of [false, true]) {
    test.describe(touch ? "phone · busy Ground" : "keyboard · busy Ground", () => {
      test.use({ hasTouch: touch, viewport: touch ? { width: 320, height: 600 } : { width: 1280, height: 800 } });
      test.setTimeout(150000);

      test("copy, repair, identify traffic, clarify a clipped amendment, brief, compare, retry and leave", async ({ page, baseURL }) => {
        const { by, press, run, log, timer, call, note, clean } = await enter(page, baseURL!, touch, touch);
        const fields = page.getByRole("region", { name: "ATIS notes" }).getByRole("textbox");
        await press(touch ? "New copy" : "Write ATIS notes");
        const paused = await timer.textContent();
        for (const [index, value] of ["A", "1800", "calm?", "2991", "27", "birds"].entries()) {
          const field = fields.nth(index);
          if (touch) await field.tap();
          else if (index) await page.keyboard.press("Tab");
          await expect(field).toBeFocused();
          await field.fill(value);
        }
        await run(2000);
        await expect(timer).toHaveText(paused!);
        await press("Save and resume");
        await run(100);
        await call(request.replace("West ramp, ", ""), 8000);
        await expect(log).toContainText("say position");
        await call("West ramp, " + pilot, 12000);
        await expect(log).toContainText("Cross Runway 18 at Alpha");
        await note(firstNote);
        await call("Runway 27 via Alpha, cross 18 at Alpha, Bravo, N734KT.", 11000);
        await expect(log).toContainText("read back hold short instruction");
        await call("Hold short of 27, N734KT.", 7600);
        await expect(log).toContainText("Skyhawk 743KT");
        await run(8000);
        await expect(log).toContainText("Alpha, … Runway 18.");
        await expect(page.getByText(/hold short of (runway )?18/i)).toHaveCount(0);
        await expect(by("Brief the stop")).toHaveCount(0);
        await press("Replay Ground");
        const replay = page.getByRole("complementary", { name: "Ground replay" });
        await expect(replay).toContainText("Alpha, … Runway 18.");
        await press("Earlier");
        await expect(replay).toContainText("Transmission blocked");
        await press("Close replay");
        await expect(log).toContainText("Alpha, … Runway 18.");
        await call(again, 9000);
        await expect(log).toContainText("hold short of Runway 18.");
        await note(nextNote, true);
        await call(original, 11700);
        await expect(log).toContainText("verify revised hold");
        await call(revised, 4000);
        await expect(page.getByText(original, { exact: true })).toHaveCount(0);
        await press("Brief the stop");
        const brief = page.getByRole("textbox", { name: /Where will you stop/ });
        await expect(brief).toBeFocused();
        if (touch) await page.setViewportSize({ width: 320, height: 380 });
        await brief.fill(reasoning);
        await expect(page.getByText(nextNote, { exact: true })).toBeInViewport({ ratio: 1 });
        await expect(by("Save and review")).toBeInViewport({ ratio: 1 });
        if (touch) {
          // Even with two lines of writing, keep the complete question above the keyboard.
          const zoom = await page.addStyleTag({ content: "html { font-size: 200% }" });
          await page.setViewportSize({ width: 320, height: 600 });
          await page.setViewportSize({ width: 320, height: 380 });
          await expect(brief).toBeFocused();
          await expect(brief.locator("..")).toBeInViewport({ ratio: 0.99 });
          await zoom.evaluate(element => element.parentNode?.removeChild(element));
        }
        await press("Save and review");
        if (!touch) {
          // The next frame is too late to commit. Do not review a draft, or
          // submit it on Resume without the pilot asking again.
          await page.clock.fastForward(350);
          await expect(page.getByText("Paused after delay")).toBeVisible();
          await expect(page.getByText("Stop brief unsaved")).toBeVisible();
          await expect(by("Continue stop brief")).toBeFocused();
          await press("Resume");
          await run(1200);
          await expect(by("Show comparison")).toHaveCount(0);
          await press("Continue stop brief");
          await expect(brief).toHaveValue(reasoning);
          await press("Save and review");
        }
        await run(100);
        if (touch) await page.setViewportSize({ width: 320, height: 600 });
        for (const text of [original, revised, firstNote, nextNote, "2991", reasoning]) {
          await expect(page.getByText(text, { exact: true })).toBeVisible();
        }
        await expect(page.getByText(/replaced the entire route/)).toHaveCount(0);
        const comparison = page.getByRole("note", { name: "ATIS comparison" });
        await expect(comparison).toHaveCount(0);
        await expect(page.getByText("Stop brief unsaved")).toHaveCount(0);
        await press("Show comparison");
        await expect(page.getByText(/replaced the entire route/)).toBeVisible();
        if (touch) {
          await expect(page.getByText("A?", { exact: true })).toBeVisible();
          await expect(page.getByText(/No complete report linked/)).toBeVisible();
        }
        await expect(comparison).toHaveCount(1);
        await expect(comparison).toContainText("Received at 00:21");
        await expect(comparison).toContainText("Altimeter 29.92.");
        await expect(page.getByText("2991", { exact: true })).toBeVisible();
        await press("Hide comparison");
        await expect(comparison).toHaveCount(0);
        await expect(page.getByText("Stop brief unsaved")).toHaveCount(0);
        await expect(by("Resume")).toHaveCount(0);
        const end = await timer.textContent();
        await run(3000);
        await expect(timer).toHaveText(end!);
        await press("Try again");
        await expect(timer).toHaveText("00:00");
        await expect(page.getByText(nextNote, { exact: true })).toHaveCount(0);
        await expect(page.getByText("2991")).toHaveCount(0);
        await expect(by("Replay Ground")).toHaveCount(0);
        await press("Stop");
        await page.getByText("Earlier attempt 1", { exact: true }).click();
        await expect(page.getByText(nextNote, { exact: true })).toBeVisible();
        await page.getByRole("link", { name: /All practice/ }).click();
        await page.getByRole("link", { name: "Discard and leave" }).click();
        await expect(page).toHaveURL(/\/practice$/);
        await page.goBack();
        await expect(by("Enter simulation")).toBeVisible();
        await expect(page.getByText(nextNote, { exact: true })).toHaveCount(0);
        await clean();
      });

      test("explicit standby entry, interrupted commits and a short keyboard viewport", async ({ page, baseURL }) => {
        const { press, by, run, timer, draft, clean } = await enter(page, baseURL!, touch);
        await press("Tune radios");
        await press("Edit COM 1 standby MHz");
        const field = page.getByRole("textbox", { name: "COM 1 standby MHz" });
        await expect(field).toBeFocused();
        const paused = await timer.textContent();
        await field.fill("121.712");
        await expect(by("Set and resume")).toBeDisabled();
        await run(12000);
        await expect(timer).toHaveText(paused!);
        await field.fill("122.750");
        await press("Set and resume");
        await page.evaluate(() => window.dispatchEvent(new Event("blur")));
        await run(1000);
        await expect(by("Edit COM 1 standby MHz")).toHaveText("121.400");
        await press("Edit COM 1 standby MHz");
        await expect(field).toHaveValue("122.750");
        await press("Set and resume");
        await run(100);
        await expect(by("Edit COM 1 standby MHz")).toHaveText("122.750");
        await expect(page.getByLabel("COM 1 active MHz")).toHaveText("121.700");
        await press("Hide radios");
        await press("Your call");
        if (touch) await page.setViewportSize({ width: 320, height: 380 });
        await draft.fill(request);
        await expect(draft).toBeInViewport({ ratio: 1 });
        await expect(by("Send and resume")).toBeInViewport({ ratio: 1 });
        await press("Send and resume");
        await page.evaluate(() => window.dispatchEvent(new Event("blur")));
        await run(15000);
        await press("Continue call");
        await expect(draft).toHaveValue(request);
        await press("Discard and resume");
        await run(100);
        if (touch) {
          await page.setViewportSize({ width: 320, height: 600 });
          await page.addStyleTag({ content: "html { font-size: 200% }" });
          await press("Tune radios");
          await expect(by("Hide radios")).toBeInViewport({ ratio: 1 });
          await expect(page.getByText(/Frequencies in MHz/)).toBeInViewport({ ratio: 1 });
          expect(await page.locator("main, main *:visible").evaluateAll(nodes => nodes.filter(node =>
            node.clientWidth && node.scrollWidth > node.clientWidth + 1).map(node => node.tagName))).toEqual([]);
          expect(await page.locator("main button:visible").evaluateAll(nodes =>
            nodes.every(node => node.getBoundingClientRect().height >= 44))).toBe(true);
        }
        await press("Stop");
        await expect(page.getByText(request, { exact: true })).toHaveCount(0);
        await clean();
      });

      test("wrong microphone and a completely missed amendment need manual recovery with no notes", async ({ page, baseURL }) => {
        const { press, activate, run, log, call, by, draft, clean } = await enter(page, baseURL!, touch);
        const saveDraft = async () => {
          await press("Your call");
          await draft.fill("Ground, N734KT");
          await press("Cancel");
        };
        const recheckDraft = async () => {
          await press("Continue call");
          await expect(draft).toHaveValue("Ground, N734KT");
          await expect(by("Send and resume")).toBeDisabled();
          await expect(page.getByText("Check the latest call and transmitter. Edit or confirm your draft.")).toBeVisible();
          await draft.fill(again);
          await expect(by("Send and resume")).toBeEnabled();
          await press("Discard and resume");
          await run(100);
        };
        // The same check after quiet time and after a missed instruction.
        await saveDraft();
        await press("Resume");
        await run(500);
        await recheckDraft();
        await press("Tune radios");
        await activate(page.getByRole("checkbox", { name: "MON 1" }));
        await activate(page.getByRole("radio", { name: "MIC 2" }));
        await run(100);
        await press("Hide radios");
        await call(request, 7000);
        await expect(log).not.toContainText("Cross Runway");
        await press("Tune radios");
        await activate(page.getByRole("radio", { name: "MIC 1" }));
        await run(100);
        await press("Hide radios");
        await call(request, 15000);
        await expect(log).toContainText("Cross Runway 18 at Alpha");
        await call(original, 7600);
        await saveDraft();
        await press("Tune radios");
        await press("Transfer COM 1");
        await run(15000);
        await press("Transfer COM 1");
        await run(100);
        await press("Hide radios");
        await expect(log).toContainText("Cross Runway 18 at Alpha");
        await expect(page.locator("main")).not.toContainText(/amended taxi|hold short of (runway )?18|743KT|Readback matches/i);
        await expect(by("Brief the stop")).toHaveCount(0);
        await press("Replay Ground");
        await expect(page.getByRole("complementary", { name: "Ground replay" })).toContainText("Cross Runway 18");
        await press("Close replay");
        await recheckDraft();
        await call(again, 9000);
        await expect(log).toContainText("hold short of Runway 18.");
        await call(revised, 4000);
        await expect(by("Brief the stop")).toBeEnabled();
        await press("Stop");
        await expect(page.getByText("No ATIS notes saved.")).toBeVisible();
        await expect(page.getByText("No taxi notes saved.")).toBeVisible();
        await press("Review one decision");
        const modal = page.getByRole("dialog", { name: "Decision review" });
        const stoppedAt = await page.getByRole("timer").innerText();
        // The review is a lazy chunk. Let React finish its fallback timer
        // even though the session clock must stay stopped.
        await expect.poll(async () => { await run(350); return modal.isVisible(); }).toBe(true);
        await expect(page.getByRole("timer", { includeHidden: true })).toHaveText(stoppedAt);
        await expect(modal.getByRole("region", { name: "Pilot evidence" })).toContainText(revised);
        await expect(modal).not.toContainText("Ground · G2");
        await modal.getByRole("textbox").fill("I asked for the new limit before moving.");
        await press("Show comparison");
        await expect(modal).toContainText("Ground · G2");
        await press("Clear review");
        await press("Clear and close");
        await expect(by("Show comparison")).toHaveCount(0);

        // The same clearance, a different decision. Leave Ground tuned
        // this time. The retry must not reveal or fill in missing words.
        const checkpoint = page.getByRole("region", { name: "Decision retry" });
        await expect(checkpoint).toContainText("3 retries left");
        await press("Restart");
        await press("Stay");
        await expect(page.getByRole("timer")).toHaveText(stoppedAt);
        await page.screenshot({ path: test.info().outputPath("checkpoint.png") });
        await press("Retry this decision");
        await expect(page.getByText(/Earlier actions come from attempt 1/)).toBeVisible();
        const point = await page.getByRole("timer").innerText();
        expect(point).not.toBe(stoppedAt);
        await run(3000);
        await expect(page.getByRole("timer")).toHaveText(point);
        await expect(by("Continue call")).toHaveCount(0);
        await expect(log).toContainText("Cross Runway 18 at Alpha");
        await expect(page.locator("main")).not.toContainText(/amended taxi|hold short of (runway )?18|743KT/i);
        await page.screenshot({ path: test.info().outputPath("reoriented.png") });
        await press("Resume");
        await run(16000);
        await expect(log).toContainText("taxi via Alpha, … Runway 18.");
        await expect(log).not.toContainText("hold short of Runway 18");
        await press("Stop");
        await expect(checkpoint).toContainText("2 retries left");
        await press("Review one decision");
        await expect.poll(async () => { await run(350); return modal.isVisible(); }).toBe(true);
        const evidence = modal.getByRole("region", { name: "Pilot evidence" });
        await expect(evidence).toContainText("Decision retry");
        await modal.getByRole("slider").press("End");
        await expect(evidence).toContainText("taxi via Alpha, … Runway 18.");
        await expect(modal).not.toContainText(revised);
        await page.screenshot({ path: test.info().outputPath("branches.png") });
        await press("Attempt 1");
        await expect(evidence).toContainText("Started at lesson entry");
        await expect(evidence).toContainText(revised);
        await expect(evidence).not.toContainText("taxi via Alpha, … Runway 18.");
        await press("Clear review");
        await press("Clear and close");
        await press("Try again");
        await expect(page.getByRole("timer")).toHaveText("00:00");
        await expect(by("Resume")).toBeEnabled();
        await press("Stop");
        await expect(checkpoint).toHaveCount(0);
        await expect(page.getByText("Earlier attempt 2")).toBeVisible();
        await clean();
      });
    });
  }
}
