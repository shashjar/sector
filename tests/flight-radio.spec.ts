import { expect, test, type Page } from "@playwright/test";
import { isolated } from "./flight-fixture/isolation";

const route = "/practice/flight";
const request = "Alder Bend Ground, Skyhawk 734KT, request taxi.";
const direct = "Alder Bend Ground, Skyhawk 734KT, West ramp, request taxi.";
const position = "West ramp, Skyhawk 734KT.";
const taxi = "Skyhawk 734KT, Runway 27, taxi via Alpha, Bravo. Cross Runway 18 at Alpha. Hold short of Runway 27.";
const partial = "Runway 27 via Alpha, cross 18 on Alpha, Bravo, Skyhawk 734KT.";
const ask = "Skyhawk 734KT, read back hold short instruction.";
const repair = "Hold short of Runway 27, Skyhawk 734KT.";
const full = "Runway 27 via Alpha, cross 18 on Alpha, Bravo, hold short of Runway 27, Skyhawk 734KT.";

async function enter(page: Page, baseURL: string, touch = false) {
  const clean = await isolated(page, baseURL);
  // The flight clock deliberately pauses after a slow frame. Drive browser
  // frames in lesson time so machine load cannot strand a pending reply.
  const time = new Date("2026-12-24T12:00:00Z");
  await page.clock.install({ time });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  async function press(name: string) {
    if (touch) await button(name).tap();
    else await button(name).press("Enter");
    if (name === "Send and resume") await page.clock.runFor(1050);
  }
  const log = page.getByRole("log", { name: "Radio calls" });
  const field = page.getByRole("textbox", { name: "Your call" });
  const exact = (text: string) => page.getByText(text, { exact: true });
  async function call(text: string) {
    await press("Your call");
    await expect(field).toBeFocused();
    await expect(field).toBeEmpty();
    await field.fill(text);
    await press("Send and resume");
    await expect(log.getByText(text, { exact: true }).last()).toBeVisible();
  }
  await page.goto(route);
  await press("Enter simulation");
  await expect(button("Your call")).toBeEnabled();
  await page.clock.pauseAt(new Date(time.getTime() + 60000));
  return { clean, button, press, log, field, exact, call };
}

if (process.env.SECTOR_FLIGHT_PREVIEW === "1") {
  test("keyboard · repair the missed stop, review both replies, retry from the ramp and leave", async ({ page, baseURL }) => {
    const { press, button, exact, log, field, clean, call } = await enter(page, baseURL!);
    await expect(page.locator("main")).not.toContainText(/Alpha|hold short|One way to say it/i);
    await page.keyboard.press("Tab");
    await expect(button("Your call")).toBeFocused();
    await press("Your call");
    await expect(button("Send and resume")).toBeDisabled();
    await field.fill("    ");
    await expect(button("Send and resume")).toBeDisabled();
    await field.fill("never transmit this");
    await page.keyboard.press("Escape");
    await expect(button("Your call")).toBeFocused();
    await expect(button("Resume")).toBeEnabled();
    await press("Your call");
    await expect(field).toHaveValue("never transmit this");
    await press("Discard and resume");
    await expect(button("Pause")).toBeEnabled();
    await expect(log).not.toContainText("never transmit");
    await call(request);
    await expect(exact("Skyhawk 734KT, say position.")).toBeVisible();
    await expect(log).not.toContainText("Runway");
    await call(position);
    await expect(exact(taxi)).toBeVisible();
    await call(partial);
    await expect(exact(ask)).toBeVisible();
    await expect(button("Your call")).toBeFocused();
    await expect(log).not.toContainText(repair);
    await expect(button("Show comparison")).toHaveCount(0);
    await call(repair);
    await expect(exact("Matches this script · Still parked")).toBeVisible();
    await expect(button("Review")).toBeFocused();
    await press("Review");
    await expect(exact(partial)).toBeVisible();
    await expect(exact(repair)).toBeVisible();
    await expect(exact("Which words changed where you’d stop?")).toBeVisible();
    await press("Review one decision");
    const decision = page.getByRole("dialog", { name: "Decision review", exact: true });
    await expect.poll(async () => {
      await page.clock.runFor(350);
      return decision.isVisible();
    }).toBe(true);
    const cursor = decision.getByRole("slider");
    await expect(cursor).toBeFocused();
    const evidence = decision.getByRole("region", { name: "Pilot evidence" });
    await expect(evidence).toContainText(partial);
    await expect(decision).not.toContainText(ask);
    await expect(decision).not.toContainText(repair);
    await decision.getByRole("textbox").fill("I missed the next hold limit.");
    await decision.getByRole("button", { name: "Show comparison" }).press("Enter");
    await expect(decision).toContainText("The hold short instruction is missing");
    await expect(decision).toContainText(repair);
    await cursor.press("ArrowLeft");
    await expect(decision).not.toContainText(repair);
    await page.keyboard.press("Escape");
    await press("Keep review");
    await cursor.press("ArrowRight");
    await expect(decision.getByRole("textbox")).toHaveValue("I missed the next hold limit.");
    await press("Clear review");
    await press("Clear and close");
    await expect(button("Review one decision")).toBeFocused();
    await expect(decision).toHaveCount(0);
    await expect(log).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(full);
    await press("Show comparison");
    await expect(page.locator("main")).toContainText(full);
    await expect(page.getByText(/no complete hold/)).toBeVisible();
    const replies = page.getByRole("list", { name: "Your readbacks" }).getByRole("listitem");
    await expect(replies).toHaveCount(2);
    await expect(replies.last()).toContainText("The script combined this hold");
    await expect(replies.last()).not.toContainText("Ground");
    await replies.first().evaluate(el => el.scrollIntoView({ block: "center" }));
    await page.screenshot({ path: test.info().outputPath("repair-keyboard.png") });
    await press("Try again");
    await expect(page.getByRole("heading", { name: "Alder Bend", exact: true })).toBeFocused();
    await expect(page.getByRole("timer")).toHaveText("00:00");
    await expect(page.locator("main")).not.toContainText(/Alpha|hold short/i);
    await call(direct);
    await expect(exact(taxi)).toBeVisible();
    await expect(log).not.toContainText("say position");
    await call(full);
    await press("Review");
    await page.getByText(/Earlier attempt 1/).press("Space");
    await expect(exact(ask)).toBeVisible();
    await expect(exact(repair)).toBeVisible();
    await clean();
    await page.getByRole("link", { name: /All practice/ }).press("Enter");
    await page.getByRole("link", { name: "Discard and leave" }).press("Enter");
    await expect(page).toHaveURL("/practice");
    await page.goBack();
    await expect(button("Enter simulation")).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/Alpha|hold short|Earlier attempt/);
    await clean();
  });

  test("repeat, standby and identity alone cannot unlock a worked readback", async ({ page, baseURL }) => {
    const { call, clean, press, button, log, exact } = await enter(page, baseURL!);
    await call(direct.replace("734KT", "743KT"));
    await expect(page.getByText(/No reply for N734KT/)).toBeVisible();
    await expect(log).not.toContainText("Runway");
    await call(direct);
    await expect(exact(taxi)).toBeVisible();
    await call("Skyhawk 734KT, say again.");
    await expect(exact(taxi)).toHaveCount(2);
    await call("Stand by, N734KT.");
    await expect(page.getByText(/Standing by/)).toBeVisible();
    await call("Runway 27, Skyhawk 743KT.");
    await expect(page.getByText(/No reply for N734KT/)).toBeVisible();
    await call("N734KT");
    await expect(button("Your call")).toBeEnabled();
    await press("Stop");
    await press("Show comparison");
    await expect(page.getByRole("list", { name: "Your readbacks" })).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(full);
    await press("Restart");
    await press("Start again");
    await expect(log).not.toContainText(/743KT|Stand by|Alpha/);
    await press("Stop");
    await expect(button("Show comparison")).toHaveCount(0);
    await clean();
  });

  test("stopping before Ground answers keeps the pending prompt out of the comparison", async ({ page, baseURL }) => {
    const { call, press, field, button, log, exact, clean } = await enter(page, baseURL!);
    await call(direct);
    await expect(exact(taxi)).toBeVisible();
    await press("Your call");
    await field.fill(partial);
    await button("Send and resume").press("Enter");
    await page.clock.runFor(100);
    await expect(log).toContainText(partial);
    await expect(exact(ask)).toHaveCount(0);
    await press("Stop");
    await expect(exact("Stopped before the reply.")).toBeVisible();
    await press("Show comparison");
    const replies = page.getByRole("list", { name: "Your readbacks" });
    await expect(replies).toContainText(partial);
    await expect(replies).not.toContainText(/Ground|no complete hold/);
    await expect(exact(ask)).toHaveCount(0);
    await clean();
  });

  test("a disputed crossing during standby cannot be repaired by the hold alone", async ({ page, baseURL }) => {
    const { call, clean, button, exact } = await enter(page, baseURL!);
    await call(direct);
    await call(partial);
    await expect(exact(ask)).toBeVisible();
    await call("Stand by, cross 19 on Charlie, N734KT.");
    await expect(exact("Skyhawk 734KT, say again.")).toBeVisible();
    await call(repair);
    await expect(exact("Skyhawk 734KT, read back crossing and location.")).toBeVisible();
    await expect(button("Your call")).toBeEnabled();
    await call("Cross 18 on Alpha, Skyhawk 734KT.");
    await expect(exact("Matches this script · Still parked")).toBeVisible();
    await clean();
  });

  test("an unidentified refusal prevents a hold alone from completing the original exchange", async ({ page, baseURL }, info) => {
    const { call, button, press, exact, clean } = await enter(page, baseURL!);
    await call(direct);
    await call(partial);
    await expect(exact(ask)).toBeVisible();
    await call("Ground, unable.");
    await expect(exact("Say full aircraft identification.")).toBeVisible();
    await call(repair);
    await expect(button("Review")).toHaveCount(0);
    await expect(exact("Skyhawk 734KT, verify departure runway.")).toBeVisible();
    await call(full);
    await press("Review");
    await press("Show comparison");
    const replies = page.getByRole("list", { name: "Your readbacks" }).getByRole("listitem");
    await expect(replies).toHaveCount(3);
    await expect(replies.first()).toContainText("Ground, unable.");
    await expect(replies.first()).toContainText("After this call the script needed a fresh readback.");
    await expect(replies.nth(1)).not.toContainText("Ground, unable.");
    await expect(replies.nth(1)).toContainText("the departure runway, the taxi route, and where to cross");
    await expect(replies.last()).toContainText("resolved the remaining details");
    await page.setViewportSize({ width: 390, height: 844 });
    await replies.first().getByText("Intervening call", { exact: false }).evaluate(el => el.scrollIntoView({ block: "center" }));
    await expect(replies.nth(1)).toBeInViewport({ ratio: 0.99 });
    await page.screenshot({ path: info.outputPath("fresh-readback.png") });
    await page.setViewportSize({ width: 320, height: 600 });
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    expect(await replies.evaluateAll(rows => rows.every(row => row.scrollWidth <= row.clientWidth + 1))).toBe(true);
    await clean();
  });

  test("changing the crossing to a stop requires a fresh crossing after fixing the hold", async ({ page, baseURL }, info) => {
    const { call, button, press, exact, clean } = await enter(page, baseURL!);
    await call(direct);
    await call(partial);
    await expect(exact(ask)).toBeVisible();
    const disputed = "Correction, hold short of Runway 18 at Alpha, Skyhawk 734KT.";
    await call(disputed);
    await call(repair);
    await expect(button("Review")).toHaveCount(0);
    await expect(exact("Skyhawk 734KT, read back crossing and location.")).toBeVisible();
    await call("Cross 18 on Alpha, Skyhawk 734KT.");
    await press("Review");
    await press("Show comparison");
    const replies = page.getByRole("list", { name: "Your readbacks" }).getByRole("listitem");
    await expect(replies.nth(1)).toContainText(disputed);
    await expect(replies.nth(1)).toContainText("Check the crossing and its location again.");
    await expect(replies.nth(2)).toContainText("The script still needs the crossing and its location.");
    await expect(replies.nth(2)).not.toContainText("taxi route");
    await expect(replies.nth(3)).toContainText("resolved the remaining details");
    await replies.nth(2).evaluate(el => el.scrollIntoView({ block: "center" }));
    await page.screenshot({ path: info.outputPath("opposite-action.png") });
    await clean();
  });

  test("an incorrect crossing reopens only that detail and keeps both requests for repair", async ({ page, baseURL }) => {
    const { call, clean, button, press, exact } = await enter(page, baseURL!);
    const crossing = "Skyhawk 734KT, read back crossing and location.";
    await call(direct);
    await call(partial);
    await call("Cross 19 on Alpha, Skyhawk 734KT.");
    await expect(exact(crossing)).toHaveCount(1);
    await call(repair);
    await expect(exact(crossing)).toHaveCount(2);
    await expect(button("Review")).toHaveCount(0);
    await call("Cross 18 on Alpha, Skyhawk 734KT.");
    await press("Review");
    await press("Show comparison");
    const replies = page.getByRole("list", { name: "Your readbacks" }).getByRole("listitem");
    await expect(replies.nth(1)).toContainText(crossing);
    await expect(replies.nth(1)).toContainText("This differs from your earlier readback.");
    await expect(replies.nth(1)).toContainText("Check the crossing and its location again.");
    await expect(replies.nth(2)).toContainText(crossing);
    await expect(replies.nth(2)).toContainText("The script still needs the crossing and its location.");
    await expect(replies.nth(2)).not.toContainText("taxi route");
    await expect(replies.nth(3)).toContainText("resolved the remaining details");
    await clean();
  });

  test("blur before commit preserves a draft without sending it on resume", async ({ page, baseURL }) => {
    const { press, button, field, log, clean } = await enter(page, baseURL!);
    await press("Your call");
    await field.fill(direct);
    // No browser frame between the two events.
    await button("Send and resume").evaluate(el => {
      (el as HTMLButtonElement).click();
      window.dispatchEvent(new Event("blur"));
    });
    await expect(page.getByText(/Unsent draft/)).toBeVisible();
    await press("Resume");
    await page.clock.runFor(1050);
    await expect(page.getByRole("timer")).not.toHaveText("00:00");
    await expect(log).not.toContainText(direct);
    await press("Your call");
    await expect(field).toHaveValue(direct);
    await press("Send and resume");
    await expect(log.getByText(taxi)).toBeVisible();
    await expect(log.getByText(direct)).toHaveCount(1);
    await clean();
  });

  test.describe("phone", () => {
    test.use({ hasTouch: true, viewport: { width: 320, height: 600 } });
    test("an unfamiliar correction reopens the route before a hold-only repair", async ({ page, baseURL }, info) => {
      const { press, call, button, exact, clean } = await enter(page, baseURL!, true);
      const natural = "We’ll stop on Bravo before the paint for 27, Skyhawk 734KT.";
      const again = "Skyhawk 734KT, say again.";
      const verify = "Skyhawk 734KT, verify departure runway.";
      await call(direct);
      await expect(exact(taxi)).toBeVisible();
      await call(partial);
      await expect(exact(ask)).toBeVisible();
      await call(natural);
      await expect(exact(again)).toBeVisible();
      await call(repair);
      await expect(exact(verify)).toBeVisible();
      await expect(button("Review")).toHaveCount(0);
      await expect(button("Show comparison")).toHaveCount(0);
      await call(full);
      await press("Review");
      await expect(exact("One way to say it")).toHaveCount(0);
      await press("Show comparison");
      await exact(natural).last().evaluate(el => el.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: info.outputPath("repair.png") });
      const replies = page.getByRole("list", { name: "Your readbacks" }).getByRole("listitem");
      await expect(replies).toHaveCount(4);
      await expect(replies.nth(0)).toContainText(ask);
      await expect(replies.nth(0)).toContainText("no complete hold");
      await expect(replies.nth(1)).toContainText(again);
      await expect(replies.nth(1)).toContainText("Check the departure runway and the taxi route again.");
      await expect(replies.nth(1)).toContainText("The script still needs the hold short instruction.");
      await expect(replies.nth(2)).toContainText(verify);
      await expect(replies.nth(2)).toContainText("The hold alone names Runway 27 as your stop.");
      await expect(replies.nth(2)).toContainText("The script still needs the departure runway and the taxi route.");
      await expect(replies.nth(3)).toContainText(full);
      await expect(replies.nth(3)).not.toContainText("Ground");
      await replies.nth(2).evaluate(el => el.scrollIntoView({ block: "center" }));
      await expect(replies.nth(2)).toBeInViewport({ ratio: 0.99 });
      await page.screenshot({ path: info.outputPath("repair-hold.png") });
      await page.setViewportSize({ width: 390, height: 844 });
      await replies.nth(2).getByText("Your reply 3", { exact: false }).evaluate(el => el.scrollIntoView({ block: "center" }));
      for (const reply of [replies.nth(1), replies.nth(2)]) await expect(reply).toBeInViewport({ ratio: 0.99 });
      await page.screenshot({ path: info.outputPath("repair-pair.png") });
      await page.setViewportSize({ width: 320, height: 600 });
      await page.addStyleTag({ content: "html { font-size: 200%; }" });
      expect(await replies.evaluateAll(rows => rows.every(row => row.scrollWidth <= row.clientWidth + 1))).toBe(true);
      await press("Hide comparison");
      await expect(replies).toHaveCount(0);
      await clean();
    });
    test("the keyboard fits beside the controls and an unfamiliar repair stays open", async ({ page, baseURL }) => {
      const { press, call, button, field, log, exact, clean } = await enter(page, baseURL!, true);
      async function fits() {
        await expect(exact("Simulation")).toBeInViewport();
        for (const item of [button("Cancel"), field, button("Send and resume"), button("Discard and resume")]) {
          await expect(item).toBeInViewport({ ratio: 0.99 });
          const box = await item.boundingBox();
          expect(box!.height).toBeGreaterThanOrEqual(44);
          expect(box!.y).toBeGreaterThanOrEqual((await page.locator("header").boundingBox())!.height);
        }
        expect(await page.locator("main, main *:visible").evaluateAll(nodes => nodes.every(
          n => !n.clientWidth || n.scrollWidth <= n.clientWidth + 1))).toBe(true);
      }
      await call(direct);
      await expect(exact(taxi)).toBeVisible();
      await press("Your call");
      await expect(exact(taxi)).toBeInViewport({ ratio: 0.99 });
      await field.fill(partial);
      await fits();
      await page.setViewportSize({ width: 320, height: 380 });
      await fits();
      await expect(exact("121.700 MHz")).toBeInViewport();
      await press("Cancel");
      await expect(button("Resume")).toBeEnabled();
      await press("Your call");
      await expect(field).toHaveValue(partial);
      await press("Send and resume");
      await page.setViewportSize({ width: 320, height: 600 });
      await expect(exact(ask)).toBeInViewport();
      await call("We’ll stay this side, N734KT.");
      await expect(exact("Skyhawk 734KT, say again.")).toBeVisible();
      await expect(log).toContainText(partial);
      await expect(button("Review")).toHaveCount(0);
      await call(repair);
      await expect(exact("Matches this script · Still parked")).toBeInViewport();
      await press("Review");
      await press("Show comparison");
      const replies = page.getByRole("list", { name: "Your readbacks" }).getByRole("listitem");
      await expect(replies).toHaveCount(3);
      await expect(replies.nth(1)).toContainText("We’ll stay this side, N734KT.");
      await expect(replies.nth(1)).toContainText("The script still needs the hold short instruction.");
      await expect(replies.nth(1)).not.toContainText("taxi route");
      await expect(replies.last()).toContainText("The script combined this hold");
      await press("Try again");
      await expect(log).not.toContainText(repair);
      await page.addStyleTag({ content: "html { font-size: 200%; }" });
      await press("Your call");
      await field.fill("a".repeat(1001));
      await expect(field).toHaveValue("a".repeat(1000));
      await expect(page.getByText("0 characters left")).toBeVisible();
      await press("Cancel");
      await press("Stop");
      await expect(page.locator("main")).not.toContainText("aaaa");
      await press("Restart");
      await press("Start again");
      await expect(page.locator("main")).not.toContainText(/Earlier attempt|hold short/);
      await clean();
    });
  });
}
