import { expect, test, type Page } from "@playwright/test";
import { flowKey } from "../lib/practice/flows";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const localCopy = (page: Page) => page.evaluate(key => localStorage.getItem(key), flowKey);
const blocked = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page, baseURL }) => {
  const failures: string[] = [];
  blocked.set(page, failures);
  page.on("pageerror", error => failures.push(error.message));
  await page.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== "GET" || url.origin !== new URL(baseURL!).origin || url.pathname.startsWith("/api/")) {
      failures.push(request.method() + " " + url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/practice/flows");
});

test.afterEach(({ page }) => {
  expect(blocked.get(page)).toEqual([]);
});

async function prepare(page: Page) {
  await field(page, "Flow name").fill("Classroom exercise");
  await field(page, "Aircraft and configuration").fill("Mockup");
  await field(page, "Checklist source").fill("My study notes");
  await field(page, "Revision or effective date").fill("A");
  await field(page, "Page or section (optional)").fill("Page 3");
  await field(page, "Checklist item 1").fill("Alpha\nBravo\nCharlie");
  await expect(field(page, "Checklist item 3")).toHaveValue("Charlie");
}

async function reopen(page: Page, pattern: RegExp) {
  await page.reload();
  await button(page, "Saved (1)").click();
  await page.getByRole("dialog").getByRole("button", { name: pattern }).click();
}

test("pause resumes a partial line and caret, then restores the comparison and notes across reloads", async ({ page }) => {
  await prepare(page);
  await button(page, "Start recall →").click();
  await expect(field(page, "Checklist item 1")).toHaveCount(0);
  await expect(page.getByText("Bravo")).toHaveCount(0);
  await field(page, "Recalled item 1").fill("Alpha\nCharlie\nDelta");
  const line = field(page, "Recalled item 2");
  await line.focus();
  await line.press("Home");
  await line.press("Shift+ArrowRight");
  await button(page, "Pause").click();
  await expect(page.getByText("Resume at recall item 2")).toBeVisible();
  await expect(line).toHaveCount(0);
  expect(await localCopy(page)).toBeNull();
  await button(page, "Save my place").click();
  await expect(button(page, "Place saved")).toBeDisabled();
  await reopen(page, /^Paused.*recall item 2/i);
  await expect(page.getByText(/My study notes.*Revision A.*Page 3/)).toBeVisible();
  await button(page, "Resume").click();
  await expect(line).toBeFocused();
  await expect(line).toHaveValue("Charlie");
  expect(await line.evaluate((node: HTMLTextAreaElement) => [node.selectionStart, node.selectionEnd])).toEqual([0, 1]);
  await button(page, "Compare with checklist").click();
  await button(page, "I recalled this").click();
  const note = field(page, "Note for review (optional)");
  await note.fill("Review omission");
  await page.getByRole("button", { name: /Missed checklist item/ }).click();
  await expect(page.getByText("Charlie", { exact: true })).toHaveCount(2);
  await note.fill("Unfinished note");
  await button(page, "Pause").click();
  await expect(page.getByText("2 of 3 checklist items reviewed")).toBeVisible();
  await expect(page.getByText("Charlie", { exact: true })).toHaveCount(0);
  await button(page, "Update saved place").click();
  await reopen(page, /^Paused.*2 of 3 reviewed/i);
  await button(page, "Resume").click();
  await expect(note).toHaveValue("Unfinished note");
  await note.clear();
  await button(page, "← Undo comparison").click();
  await expect(note).toHaveValue("Review omission");
  await expect(page.getByText("Bravo", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Missed checklist item/ }).click();
  await button(page, "I recalled this").click();
  await expect(button(page, "I recalled this")).toHaveCount(0);
  await button(page, "Extra recall item").click();
  await expect(page.getByText(/You marked 2 of 3/)).toBeVisible();
  await expect(page.getByText("Review omission")).toBeVisible();
  await expect(page.getByText("Delta", { exact: false })).toBeVisible();
  await button(page, "Save review").click();
  await reopen(page, /^Review.*Classroom exercise/i);
  await expect(page.getByText("Your self-review")).toBeVisible();
  await button(page, "Practice again").click();
  await expect(field(page, "Recalled item 1")).toHaveValue("");
});

test("a source revision is saved as a separate copy and can be removed locally", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await prepare(page);
  await field(page, "Revision or effective date").clear();
  await button(page, "Save a copy").click();
  expect(await localCopy(page)).toBeNull();
  await field(page, "Revision or effective date").fill("A");
  await button(page, "Move item 3 up").click();
  await expect(field(page, "Checklist item 2")).toHaveValue("Charlie");
  await button(page, "Save a copy").click();
  await field(page, "Revision or effective date").fill("B");
  await button(page, "Move item 2 down").click();
  await button(page, "Save a copy").click();
  await button(page, "Saved (2)").click();
  const library = page.getByRole("dialog", { name: "Saved flows" });
  await library.getByRole("button", { name: /Revision A/ }).click();
  await expect(field(page, "Revision or effective date")).toHaveValue("A");
  await expect(field(page, "Checklist item 2")).toHaveValue("Charlie");
  await button(page, "Saved (2)").click();
  page.once("dialog", dialog => dialog.accept());
  await button(page, "Remove all saved flows").click();
  await expect(library).toContainText("You decide what to keep");
  expect(await localCopy(page)).toBeNull();
});

test("start directly from a saved reference without exposing its steps", async ({ page }) => {
  await prepare(page);
  await button(page, "Save a copy").click();
  await button(page, "New").click();
  await button(page, "Saved (1)").click();
  await button(page, "Recall without preview").click();
  await expect(field(page, "Recalled item 1")).toHaveValue("");
  await expect(field(page, "Checklist item 1")).toHaveCount(0);
  await expect(page.getByText("Bravo", { exact: true })).toHaveCount(0);
  await field(page, "Recalled item 1").pressSequentially("One");
  await field(page, "Recalled item 1").press("Enter");
  await expect(field(page, "Recalled item 2")).toBeFocused();
});

test("tab switches pause without saving and unavailable storage never blocks rehearsal", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await prepare(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException("No quota", "QuotaExceededError"); };
  });
  await button(page, "Save a copy").click();
  await expect(page.getByText(/Couldn’t save changes/)).toBeVisible();
  await button(page, "Start recall →").click();
  await field(page, "Recalled item 1").fill("Draft");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "hidden");
  });
  await expect(button(page, "Resume")).toBeVisible();
  expect(await localCopy(page)).toBeNull();
  await button(page, "Resume").click();
  await expect(field(page, "Recalled item 1")).toHaveValue("Draft");
  await button(page, "Compare with checklist").click();
  await button(page, "Different or unsure").click();
  await expect(button(page, "Missed checklist item")).toBeVisible();
  expect(await page.locator("main").evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
});
