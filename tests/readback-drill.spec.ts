import { expect, test, type Page } from "@playwright/test";
import { mockVoice, signal, voiceState } from "./practiceVoice";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const input = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const row = (page: Page, name: string) =>
  page.getByRole("row").filter({ has: page.getByRole("rowheader", { name, exact: true }) });

async function start(page: Page, localVoice = false) {
  const problems: string[] = [];
  page.on("pageerror", error => problems.push(error.message));
  await page.route(/\/api\/|^https:\/\//, route => {
    problems.push(new URL(route.request().url()).pathname);
    return route.abort();
  });
  await mockVoice(page, localVoice);
  await page.addInitScript(() => {
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {
      document.body.dataset.microphone = "requested";
      throw new Error("No microphone");
    };
  });
  await page.goto("/practice/readback");
  await expect(page.getByRole("heading", { name: "Readback practice" })).toBeVisible();
  await expect(page.getByText("Simulation", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /All practice/ })).toHaveAttribute("href", "/practice#radio");
  return async () => {
    expect(await page.evaluate(() => [
      document.body.dataset.microphone, ...window.voiceProbe.state().phrases.filter(([, , local]) => !local),
      ...Object.keys(localStorage), ...Object.keys(sessionStorage),
    ].filter(Boolean))).toEqual([]);
    expect(problems).toEqual([]);
  };
}

test("keyboard and text work without a local voice, with no example before an attempt", async ({ page, browserName }) => {
  const verify = await start(page);
  await button(page, "Play call").press("Enter");
  await expect(page.getByRole("status")).toContainText("No local English voice");
  await expect(page.getByText(/hold short/i)).toHaveCount(0);
  await button(page, "Show text").press("Enter");
  await expect(page.getByText(/Birch Ground, hold short/)).toBeVisible();
  await expect(page.getByText("One possible reply")).toHaveCount(0);
  await expect(page.getByRole("table")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(input(page, "Callsign")).toBeFocused();
  await page.keyboard.type("   ");
  await expect(button(page, "Compare details")).toBeDisabled();
  await page.keyboard.type("N246SP");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(input(page, "Runway")).toBeFocused();
  await page.keyboard.type("28L");
  // macOS WebKit uses Option-Tab to include buttons in keyboard navigation.
  await page.keyboard.press(browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab");
  await expect(button(page, "Compare details")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Check your copy" })).toBeFocused();
  await expect(row(page, "Callsign")).toContainText("Match");
  await expect(row(page, "Action")).toContainText("Missing");
  await expect(row(page, "Runway")).toContainText("Review");
  await expect(row(page, "Runway")).toContainText("28R");
  await expect(page.getByText(/Hold short of runway two eight right, Cessna/)).toBeVisible();
  await button(page, "Try again").press("Enter");
  await expect(button(page, "Play call")).toBeFocused();
  await expect(input(page, "Runway")).toHaveValue("");
  await expect(page.getByText(/hold short/i)).toHaveCount(0);
  await verify();
});

test("only the selected script plays, and switching calls interrupts playback without losing notes", async ({ page }) => {
  const verify = await start(page, true);
  const cancelled = async () => (await voiceState(page)).cancelled;
  await page.getByRole("checkbox", { name: "Slow" }).check();
  await input(page, "Action").fill("my private notes");
  await button(page, "Play call").click();
  expect((await voiceState(page)).phrases).toEqual([
    ["Cessna two four six sierra papa, Birch Ground, hold short of runway two eight right.", 0.76, true],
  ]);
  await signal(page, "ended");
  await button(page, "Replay call").click();
  await button(page, "Stop call").click();
  await expect.poll(cancelled).toBe(1);
  await button(page, "Replay call").click();
  await button(page, "Vector").click();
  await expect.poll(cancelled).toBe(2);
  await expect(input(page, "Callsign")).toHaveValue("");
  await button(page, "Taxi").click();
  await expect(input(page, "Action")).toHaveValue("my private notes");
  await button(page, "Compare details").click();
  await button(page, "Hear reply").click();
  expect((await voiceState(page)).phrases.at(-1)?.[0]).toBe("Hold short of runway two eight right, Cessna two four six sierra papa.");
  await button(page, "Try again").click();
  await expect.poll(cancelled).toBe(3);
  await verify();
});

test("the recap points to omitted and different details and reflects a retry", async ({ page }) => {
  const verify = await start(page);
  const answers = [
    ["N246SP", "holding short", "28 right"],
    ["N264SP", "turn left", "080", "Climb and maintain", "4000"],
    ["N628KA", "Monitor", "Birch Tower", "118.650"],
    ["", "462"],
  ];
  for (const [at, copy] of answers.entries()) {
    await expect(page.getByRole("textbox")).toHaveCount(copy.length);
    for (const [i, text] of copy.entries()) await page.getByRole("textbox").nth(i).fill(text);
    await button(page, "Compare details").click();
    await expect(page.getByText("Ask your instructor")).toBeVisible();
    await button(page, at === answers.length - 1 ? "Review set" : "Next call").click();
  }
  await expect(page.getByRole("heading", { name: "Details to revisit" })).toBeFocused();
  await expect(page.getByText("All typed details match", { exact: false })).toHaveCount(2);
  await expect(button(page, "Handoff Instruction")).toBeVisible();
  await button(page, "Code Callsign, Squawk").click();
  await expect(row(page, "Squawk")).toContainText("0462");
  await button(page, "Try again").click();
  await input(page, "Callsign").fill("N426SP");
  await input(page, "Squawk").fill("0462");
  await button(page, "Compare details").click();
  await button(page, "Review set").click();
  await expect(button(page, "Code All typed details match")).toBeVisible();
  await button(page, "Clear and repeat set").click();
  await expect(input(page, "Callsign")).toHaveValue("");
  await expect(button(page, "Taxi")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Handoff").click();
  await expect(input(page, "Next station")).toHaveValue("");
  await verify();
});

test.describe("narrow phone", () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true });

  test("touch, long notes, references and reload stay usable and local", async ({ page }) => {
    const verify = await start(page);
    await button(page, "Vector").tap();
    await button(page, "Show text").tap();
    await expect(page.getByText(/turn left heading zero eight zero/)).toBeVisible();
    await input(page, "Callsign").fill("x".repeat(64));
    await input(page, "Heading").fill("080");
    const instruction = input(page, "Vertical instruction");
    await instruction.fill("Climb and maintain");
    expect(await instruction.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await button(page, "Compare details").tap();
    await expect(row(page, "Callsign")).toContainText("Review");
    await expect(row(page, "Heading")).toContainText("Match");
    await expect(row(page, "Turn")).toContainText("Missing");
    await page.getByText(/Practice limits/).tap();
    await expect(page.getByText(/FAA Aeronautical Information Manual/)).toContainText("July 9, 2026");
    await expect(page.locator('a[href^="https://www.faa.gov/"]')).toHaveCount(4);
    for (const element of [page.getByRole("table"), page.getByRole("main")]) {
      expect(await element.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    }
    await button(page, "Try again").tap();
    await input(page, "Callsign").fill("N264SP");
    await verify();
    await page.reload();
    await button(page, "Vector").tap();
    await expect(input(page, "Callsign")).toHaveValue("");
    await verify();
  });
});
