import { expect, test, type Page } from "@playwright/test";
import { mockVoice, signal, voiceState } from "./practiceVoice";
import { broadcast, reports } from "../lib/practice/atis";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const box = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });

async function exercise(page: Page) {
  const requests: string[] = [];
  await page.route(/\/api\/|liveatc\.net/, route => {
    requests.push(route.request().url());
    return route.abort();
  });
  await page.goto("/practice/atis");
  await expect(page.getByText("Simulation", { exact: true })).toBeVisible();
  return requests;
}

test("copy a fictional broadcast and compare a first call without sending or saving it", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", request => sent.push(request.url(), request.postData() ?? ""));
  const requests = await exercise(page);
  const first = broadcast(reports[0]);
  await expect(page.getByText(first.call)).toHaveCount(0);
  await expect(page.getByText("Broadcast text")).toBeVisible();
  await expect(page.getByText(first.phrase.notice)).not.toBeVisible();
  await page.getByText("Broadcast text").press("Enter");
  await expect(page.getByText(first.phrase.notice)).toBeVisible();
  await page.getByText("Broadcast text").press("Enter");
  await expect(button(page, "Compare notes")).toBeDisabled();

  await box(page, "Information").fill("E");
  await page.keyboard.press("Tab");
  await expect(box(page, "Time · UTC")).toBeFocused();
  await page.keyboard.type("1635");
  await box(page, "Altimeter · inHg").fill("3002");
  await box(page, "Your first call").fill("  ");
  await expect(button(page, "Compare notes")).toBeDisabled();
  const privateCall = "private-rehearsal-328";
  await box(page, "Your first call").fill(privateCall);
  await button(page, "Compare notes").press("Enter");
  await expect(page.getByRole("heading", { name: "Information Echo" })).toBeFocused();
  await expect(page.getByText("Matches")).toHaveCount(2);
  await expect(page.getByRole("group", { name: "Time · UTC" })).toContainText("Check time");
  await expect(page.getByText("Blank")).toHaveCount(6);
  await expect(page.getByText(privateCall)).toBeVisible();
  await expect(page.getByText(first.call)).toBeVisible();
  await button(page, "Try again").click();
  await expect(box(page, "Information")).toHaveValue("");
  await expect(box(page, "Your first call")).toHaveValue("");
  await expect(page.getByText(first.call)).toHaveCount(0);
  await page.getByRole("link", { name: /All practice/ }).click();
  await expect(page).toHaveURL("/practice#radio");
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(privateCall);
  expect(sent.join(" ")).not.toContain(privateCall);
  expect(requests).toEqual([]);
});

test("a phone user can read, say the call aloud, check long notes and try all three reports", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 600 }, hasTouch: true });
  await page.addInitScript(() => Object.defineProperty(window, "speechSynthesis", { value: undefined }));
  const requests = await exercise(page);
  const overflow = () => page.locator("main > div").first().evaluate(el => el.scrollWidth - el.clientWidth);
  for (const [i, report] of reports.entries()) {
    const script = broadcast(report);
    await expect(page.getByText(`Report ${i + 1} of 3`)).toBeVisible();
    await expect(page.getByText(script.call)).toHaveCount(0);
    await button(page, "Play ATIS").tap();
    await expect(page.getByRole("status")).toContainText("No local English voice");
    await page.getByText("Broadcast text").tap();
    await expect(page.getByText(script.phrase.code)).toBeVisible();
    await box(page, "Airport notice").fill("x".repeat(160));
    await page.getByLabel("I said my call aloud").tap();
    expect(await overflow()).toBe(0);
    await button(page, "Compare notes").tap();
    await expect(page.getByText(script.call)).toBeVisible();
    await expect(page.getByText("Simulation", { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("link", { name: /All practice/ })).toBeInViewport({ ratio: 1 });
    await expect(page.getByText(/No recording/)).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);
    expect(await overflow()).toBe(0);
    await button(page, i === 2 ? "Back to report 1" : "Next report").tap();
    await expect(box(page, "Airport notice")).toHaveValue("");
    await expect(page.getByLabel("I said my call aloud")).not.toBeChecked();
  }
  await expect(page.getByText("Report 1 of 3")).toBeVisible();
  expect(requests).toEqual([]);
  await page.close();
});

test("wait for device voices, stop during load or speech, and never fall back to remote speech", async ({ page }) => {
  await mockVoice(page);
  await exercise(page);
  await button(page, "Play ATIS").click();
  await expect(page.getByRole("status")).toContainText("No local English voice");
  await signal(page, "empty");
  await button(page, "Play ATIS").click();
  await button(page, "Stop").click();
  await signal(page, "voices");
  expect((await voiceState(page)).phrases).toHaveLength(0);
  await signal(page, "empty");
  await page.getByLabel("Slower").check();
  await button(page, "Play ATIS").click();
  await signal(page, "voices");
  await signal(page, "ended");
  await button(page, "Stop").click();
  await signal(page, "ended");
  const script = broadcast(reports[0]);
  expect(await voiceState(page)).toEqual({
    phrases: script.lines.slice(0, 2).map(line => [line, 0.76, true]), cancelled: 1,
  });
  await button(page, "Play ATIS").click();
  await signal(page, "failure");
  await expect(page.getByRole("status")).toContainText("Playback stopped");
  await button(page, "Play ATIS").click();
  await page.getByRole("link", { name: /All practice/ }).click();
  await expect(page).toHaveURL("/practice#radio");
  await expect.poll(async () => (await voiceState(page)).cancelled).toBe(3);
});

test("hear the full report, then replay only the selected field without reading answers aloud", async ({ page }) => {
  await mockVoice(page);
  await exercise(page);
  await signal(page, "voices");
  await box(page, "Information").fill("private note");
  await box(page, "Your first call").fill("private call");
  await button(page, "Play ATIS").click();
  const script = broadcast(reports[0]);
  for (let i = 0; i < script.lines.length; i++) await signal(page, "ended");
  await expect(button(page, "Play ATIS")).toBeVisible();
  await button(page, "Compare notes").click();
  await button(page, "Replay Wind · kt").click();
  await signal(page, "ended");
  expect((await voiceState(page)).phrases).toEqual([...script.lines, script.phrase.wind].map(line => [line, 1, true]));
});

test("leaving the tab stops pending and active practice audio until the learner presses play", async ({ page }) => {
  await mockVoice(page);
  await exercise(page);
  const hideAndReturn = () => page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await signal(page, "empty");
  await button(page, "Play ATIS").click();
  await hideAndReturn();
  await signal(page, "voices");
  expect((await voiceState(page)).phrases).toHaveLength(0);
  await button(page, "Play ATIS").click();
  await hideAndReturn();
  await signal(page, "ended");
  await expect(button(page, "Play ATIS")).toBeVisible();
  expect(await voiceState(page)).toEqual({
    phrases: [[broadcast(reports[0]).lines[0], 1, true]], cancelled: 1,
  });
});

test("step through a report without revealing the text or losing notes", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await mockVoice(page, true);
  const requests = await exercise(page);
  const step = page.getByLabel("One line at a time");
  const { lines } = broadcast(reports[0]);
  await box(page, "Information").fill("Echo");
  await button(page, "Play ATIS").click();
  await signal(page, "ended");
  await step.check();
  await signal(page, "ended");
  await expect(button(page, "Play line 2")).toBeVisible();
  await button(page, "Play previous line").press("Enter");
  await signal(page, "ended");
  await expect(button(page, "Play previous line")).toBeDisabled();
  await button(page, "Play line 1").click();
  await signal(page, "ended");
  for (let i = 1; i < lines.length; i++) {
    await button(page, "Play next line").click();
    await signal(page, "ended");
    await expect(button(page, "Play line " + (i + 1))).toBeVisible();
  }
  await expect(button(page, "Play next line")).toBeDisabled();
  await expect(page.getByText(lines[0], { exact: true })).not.toBeVisible();
  expect(await voiceState(page)).toEqual({
    phrases: [...lines.slice(0, 2), lines[0], ...lines].map(text => [text, 1, true]), cancelled: 1,
  });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  const controls = page.getByRole("region", { name: "Simulated broadcast" });
  expect(await controls.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await controls.getByRole("button").evaluateAll(nodes => nodes.every(el => el.scrollWidth <= el.clientWidth))).toBe(true);
  await step.uncheck();
  await expect(button(page, "Play ATIS")).toBeVisible();
  await expect(box(page, "Information")).toHaveValue("Echo");
  expect(requests).toEqual([]);
});
