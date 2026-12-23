import { expect, test, type Page } from "@playwright/test";
import { mockVoice, signal, voiceState } from "./practiceVoice";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const blocked = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page, baseURL }) => {
  const issues: string[] = [];
  blocked.set(page, issues);
  page.on("pageerror", error => issues.push(error.message));
  await page.route("**/*", route => {
    const request = route.request();
    const { pathname, origin } = new URL(request.url());
    if (request.method() !== "GET" || origin !== new URL(baseURL!).origin || pathname.startsWith("/api/")) {
      issues.push(request.method() + " " + pathname);
      return route.abort();
    }
    return route.continue();
  });
});

test.afterEach(async ({ page }) => {
  expect(blocked.get(page)).toEqual([]);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
});

async function open(page: Page) {
  await page.goto("/practice/traffic");
  await expect(page.getByRole("heading", { name: "Traffic recall" })).toBeVisible();
  await expect(page.getByText("Simulation", { exact: true })).toBeVisible();
}

async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click();
}

test("a keyboard attempt hides every report, allows corrections and survives replay", async ({ page, browserName }) => {
  await open(page);
  const board = page.getByRole("img");
  await expect(board).toHaveAccessibleName("Last reports, Kite West");
  await button(page, "Next call").press("Enter");
  await expect(page.getByRole("heading", { name: "Call 2 of 2" })).toBeFocused();
  await expect(board).toHaveAccessibleName("Last reports, Kite West, Heron Southeast");
  await button(page, "Freeze and place").press("Space");
  await expect(page.getByRole("heading", { name: "Place Kite" })).toBeFocused();
  await expect(board).toHaveCount(0);
  await expect(page.locator("blockquote")).toHaveCount(0);
  await expect(page.getByText(/rail bridge|over the lake/)).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Place Kite" }).getByRole("button")).toHaveCount(8);
  await expect(page.getByRole("table")).toHaveCount(0);
  await expect(button(page, "Compare")).toBeDisabled();
  // macOS WebKit uses Option-Tab to include buttons in keyboard navigation.
  await page.keyboard.press(browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab");
  await expect(button(page, "Kite Unplaced")).toBeFocused();
  await button(page, "North").press("Enter");
  await expect(page.getByRole("heading", { name: "Place Heron" })).toBeVisible();
  await expect(button(page, "Compare")).toBeDisabled();
  await button(page, "Unsure").press("Enter");
  await button(page, "Kite North").press("Space");
  await button(page, "West").press("Enter");
  await button(page, "Compare").press("Enter");
  await expect(page.getByRole("heading", { name: "Where did they last report?" })).toBeFocused();
  const table = page.getByRole("table");
  await expect(table.getByRole("row", { name: /Kite West West/ })).toBeVisible();
  await expect(table.getByRole("row", { name: /Heron Unsure Southeast/ })).toBeVisible();
  await click(page, "Replay calls");
  await expect(board).toHaveAccessibleName("Last reports, Kite West");
  await click(page, "Next call", "Previous", "Review");
  await expect(table).toContainText("Unsure");
  await click(page, "Try again", "Next call", "Freeze and place");
  await expect(page.getByText("Unplaced")).toHaveCount(2);
  await expect(button(page, "Compare")).toBeDisabled();
  await page.getByRole("link", { name: /All practice/ }).click();
  await expect(page).toHaveURL("/practice#radio");
});

test.describe("compact touch controls", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 600 } });

  test("separate aircraft can share a guess and the latest report supersedes earlier calls", async ({ page }) => {
    await open(page);
    async function tap(...names: string[]) {
      for (const name of names) {
        const target = button(page, name);
        await expect(target).toBeInViewport({ ratio: 0.99 });
        await target.tap();
      }
    }
    await tap("Next call", "Freeze and place", "West", "Southeast", "Compare", "Next round");
    await tap("Next call", "Next call", "Freeze and place", "North", "East", "Compare");
    await expect(page.getByText(/Swift matches call 1. Call 3 updated it/)).toBeVisible();
    await expect(page.getByRole("row", { name: /Swift North Northeast/ })).toBeVisible();
    await tap("Next round", "Next call", "Next call", "Next call", "Next call", "Freeze and place");
    await tap("North", "North", "North");
    await expect(button(page, "North")).toContainText(/Heron\s*Swift\s*Kite/);
    await tap("Compare");
    await expect(page.getByRole("table").getByRole("row")).toHaveCount(4);
    expect(await page.locator("main > div").evaluate(pane => pane.scrollWidth <= pane.clientWidth)).toBe(true);
    await tap("Start over");
    await expect(page.getByText("Round 1 of 3")).toBeVisible();
    await expect(page.getByRole("img")).toHaveAccessibleName("Last reports, Kite West");
  });
});

test("a retry by ear hides visual clues, cancels on freeze and ignores late voice events", async ({ page }) => {
  await mockVoice(page);
  await open(page);
  await click(page, "Next call", "Freeze and place", "West", "Southeast", "Compare", "Try by ear");
  await expect(page.getByRole("img")).toHaveAccessibleName("Fictional field, north up");
  await expect(page.locator("main")).not.toContainText(/Kite|Heron|lake|bridge/);
  await expect(button(page, "Next call")).toBeDisabled();

  // A remote-only voice list must reveal the caption without speaking.
  await click(page, "Play call");
  await expect(page.getByRole("status")).toContainText("No local English voice");
  await expect(page.locator("blockquote")).toContainText("over the lake");
  expect((await voiceState(page)).phrases).toEqual([]);
  await click(page, "Next call");
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(page.locator("blockquote")).toHaveCount(0);
  await signal(page, "voices");
  await click(page, "Play call");
  await signal(page, "failure");
  await expect(page.getByRole("status")).toContainText("Playback stopped");
  await expect(page.locator("blockquote")).toContainText("rail bridge");
  await click(page, "Previous", "Show text", "Next call");
  await expect(page.locator("blockquote")).toHaveCount(0);
  await click(page, "Play call", "Freeze and place");
  await signal(page, "ended");
  await signal(page, "failure");
  const spoken = ["Heron, southeast of the field, by the rail bridge.", 1, true];
  expect(await voiceState(page)).toEqual({ phrases: [spoken, spoken], cancelled: 2 });
  await expect(page.getByText("Unplaced")).toHaveCount(2);
  await expect(page.locator("blockquote")).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveCount(0);
});
