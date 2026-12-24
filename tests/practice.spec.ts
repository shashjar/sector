import { expect, test, type Page } from "@playwright/test";
import { buildLesson } from "../lib/practice/lesson";

const setup = { airplane: "C172", callsign: "N734SP", ramp: "Transient parking", goals: "Spacing" };
const lesson = buildLesson(setup);

async function isolatedPractice(page: Page) {
  const requests: string[] = [];
  await page.route(/\/api\/|liveatc\.net/, (route) => {
    requests.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 503 });
  });
  await page.goto("/practice/ksql");
  await expect(page.getByRole("heading", { name: "Fly the pattern" })).toBeVisible();
  return requests;
}

test("KSQL leaves retired journal entries untouched and out of the lesson", async ({ page }) => {
  const key = "sector.practice.ksql.journal.v1";
  const saved = JSON.stringify([{
    id: "previous", savedAt: 1200, well: "", surprise: "",
    repeat: [{ text: "Private earlier reminder", done: false }],
  }]);
  await page.setViewportSize({ width: 320, height: 630 });
  await page.addInitScript(({ key, saved }) => {
    localStorage.setItem(key, saved);
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (name) {
      if (name === key) Reflect.set(window, "retiredEntryRead", true);
      return get.call(this, name);
    };
  }, { key, saved });
  const requests = await isolatedPractice(page);
  const main = page.getByRole("main");
  const absent = async () => {
    await expect(main).not.toContainText(/journal|Private earlier reminder/i);
    await expect(main.getByRole("button", { name: /Question/ })).toBeVisible();
  };
  await absent();
  await main.getByRole("button", { name: "Start practice" }).click();
  await expect(main.getByRole("heading", { name: "Make a plan" })).toBeVisible();
  await absent();
  await main.getByRole("button", { name: "Debrief", exact: true }).click();
  await expect(main.getByRole("button", { name: "Set up another practice" })).toBeVisible();
  await absent();
  expect(await page.evaluate(() => Reflect.get(window, "retiredEntryRead"))).toBeUndefined();
  expect(await page.evaluate(key => localStorage[key], key)).toEqual(saved);
  expect(requests).toEqual([]);
});

test("the entire scripted lesson works without receivers, weather, traffic, or AI", async ({ page }) => {
  test.setTimeout(75_000);
  const requests = await isolatedPractice(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByLabel("Instructor’s goals").fill(setup.goals);
  await button("Start practice").click();
  await expect(page.getByText(/Your goal is/)).toContainText(setup.goals);
  for (const [index, step] of lesson.entries()) {
    await expect(page.getByRole("heading", { name: step.title, exact: true })).toBeVisible();
    await expect(page.getByText("Simulation", { exact: true })).toBeInViewport();
    await expect(page.getByText(step.review)).toHaveCount(0);
    await expect(page.getByText(step.hint)).toHaveCount(0);
    if (step.id === "runway-conflict") {
      await expect(page.getByRole("img", { name: /aircraft stopped/ })).toBeVisible();
      await button("Mark for review").click();
      await button("Show hint").click();
      await expect(page.getByText(step.hint)).toBeVisible();
    }
    if (step.mode === "point") {
      await expect(button("Review answer")).toBeDisabled();
      await button("Toe brakes").click();
    } else if (step.mode === "draw") {
      await expect(button("Review answer")).toBeDisabled();
      await button("Draw northeast").click();
      await button("Clear").click();
      await expect(button("Review answer")).toBeDisabled();
      await button("Draw southeast").click();
    } else {
      await page.getByRole("textbox", { name: "Your response" }).fill("My practice response.");
    }
    await button(step.mode === "say" ? "Compare call" : "Review answer").click();
    await expect(page.getByText(step.review)).toBeVisible();
    if (step.example) await expect(page.getByText(step.example)).toBeVisible();
    if (step.mode === "draw") await expect(page.getByText(/Dashed ·/)).toBeVisible();
    if (step.mode === "point") await expect(page.getByText(/Reference ·/)).toBeVisible();
    await button(index === lesson.length - 1 ? "Finish practice" : "Continue").click();
  }
  await expect(page.getByText(/26 of 26 decisions/)).toBeVisible();
  await page.getByRole("button", { name: /Try from memory/ }).click();
  await expect(button("From memory")).toHaveAttribute("aria-pressed", "true");
  await expect(button("Show hint")).toHaveCount(0);
  await expect(page.getByText(/Go around immediately/)).toHaveCount(0);
  await button("Review answer").click();
  await expect(page.getByText(/Go around immediately/)).toBeVisible();
  await button("Try again").click();
  await expect(page.getByText(/Go around immediately/)).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("personalize a selected phase, save a local instructor question, and return on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 660 });
  await isolatedPractice(page);
  const start = page.getByRole("button", { name: "Start practice" });
  await page.getByLabel("Callsign").fill("   ");
  await expect(start).toBeDisabled();
  await page.getByLabel("Callsign").fill("n123cd");
  await page.getByLabel("Airplane").fill("Piper Archer");
  await page.getByLabel("Starting ramp").fill("School parking");
  await page.getByLabel("Start at").selectOption("Taxi");
  await start.click();
  await expect(page.getByText(/School parking/)).toBeVisible();
  await expect(page.getByText(/KSQL · N123CD/)).toBeVisible();
  await page.getByLabel("Jump to step").selectOption({ label: "6. An unfamiliar route" });
  await page.getByRole("button", { name: "Compare call" }).click();
  await expect(page.getByText(/request progressive taxi/)).toBeVisible();
  const question = "When should I call Ground?";
  const open = page.getByRole("button", { name: /Question/i });
  await open.click();
  const input = page.getByLabel("One question for my instructor");
  await input.fill(question);
  await page.getByRole("button", { name: "Save question" }).click();
  await expect(page.getByText("Saved on this device.")).toBeVisible();
  await page.reload();
  await open.click();
  await expect(input).toHaveValue(question);
  await input.clear();
  await page.getByRole("button", { name: "Clear question" }).click();
  await expect(page.getByText("Question cleared.")).toBeVisible();
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("large-text practice leaves room for words, questions and a focused return link", async ({ page }) => {
  const overflows = () => page.locator("main").evaluate(main =>
    [main, ...main.querySelectorAll("div, form, nav, section")].some(el => el.scrollWidth > el.clientWidth + 1));
  await page.setViewportSize({ width: 768, height: 1024 });
  const requests = await isolatedPractice(page);
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByLabel("Starting ramp").fill("School parking");
  await page.getByLabel("Start at").selectOption("Taxi");
  await button("Start practice").click();
  await page.getByLabel("Jump to step").selectOption({ label: "6. An unfamiliar route" });
  const response = page.getByLabel("Your response");
  await response.fill("Request progressive taxi.");
  const available = await response.evaluate(field => {
    const style = getComputedStyle(field);
    return (field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) / parseFloat(style.fontSize);
  });
  expect(available).toBeGreaterThan(10);
  await page.setViewportSize({ width: 320, height: 640 });
  await button("Compare call").click();
  expect(await overflows()).toBe(false);
  const question = page.getByRole("button", { name: /Question$/ });
  await question.click();
  const input = page.getByLabel("One question for my instructor");
  await input.fill("Which taxiway should I confirm?");
  await page.setViewportSize({ width: 320, height: 380 });
  await expect(input).toBeInViewport({ ratio: 0.98 });
  await expect(button("Close")).toBeInViewport({ ratio: 0.98 });
  await page.keyboard.press("Shift+Tab");
  await expect(button("Close")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(question).toBeFocused();
  await button("Edit setup").click();
  expect(await overflows()).toBe(false);
  await button("Return to debrief").focus();
  await page.keyboard.press("Tab");
  const back = page.getByRole("link", { name: "All practice" });
  await expect(back).toBeFocused();
  await expect(back).toBeInViewport({ ratio: 0.98 });
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/practice$/);
  expect(requests).toEqual([]);
});

test("open practice from the San Carlos airport panel and leave live audio behind", async ({ page }) => {
  await page.route("**/api/**", (route) => route.fulfill({ status: 503 }));
  await page.route("https://d.liveatc.net/**", (route) => route.fulfill({ status: 404 }));
  await page.goto("/");
  const search = page.getByRole("combobox");
  await search.fill("KSQL");
  await page.getByRole("option", { name: "Tune KSQL Tower" }).click();
  await search.fill("KSQL");
  await page.getByRole("option", { name: /^Show KSQL,/ }).click();
  const panel = page.getByRole("region", { name: "KSQL airport details" });
  await panel.getByRole("link", { name: /Leaving stops audio and clears clips/ }).click();
  await expect(page.getByText("Simulation", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Return to live map" }).click();
  await expect(page.getByText("No frequency tuned")).toBeVisible();
});

const questionKey = "sector.practice.ksql.question.v1";
const storedQuestion = (page: Page) => page.evaluate(key => localStorage.getItem(key), questionKey);
const notice = (page: Page) => page.getByRole("dialog", { name: "Instructor question" }).getByRole("alert");
const draft = (page: Page) => page.getByLabel("One question for my instructor");
const action = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function failNextQuestionRead(page: Page) {
  await page.evaluate(key => {
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (name) {
      if (name === key) {
        Storage.prototype.getItem = get;
        throw new DOMException("Blocked", "SecurityError");
      }
      return get.call(this, name);
    };
  }, questionKey);
}

test("recover an unreadable question without replacing it or losing a new draft", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const requests = await isolatedPractice(page);
  await page.evaluate(key => localStorage.setItem(key, "Which ramp?"), questionKey);
  await failNextQuestionRead(page);
  const open = action(page, "Question");
  await open.click();
  await expect(notice(page)).toContainText("Cannot read");
  await draft(page).fill("When do I call?");
  await action(page, "Retry reading").press("Enter");
  await expect(notice(page)).toContainText("Which ramp?");
  await expect(notice(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(draft(page)).toHaveValue("When do I call?");
  expect(await storedQuestion(page)).toBe("Which ramp?");
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await failNextQuestionRead(page);
  await open.click();
  await action(page, "Retry reading").click();
  await expect(draft(page)).toHaveValue("Which ramp?");
  await draft(page).fill("Discard this draft");
  await page.keyboard.press("Escape");
  await open.press("Enter");
  await draft(page).click();
  await expect(draft(page)).toHaveValue("Which ramp?");
  expect(requests).toEqual([]);
});

test("holding Enter on retry cannot save a draft when storage recovers empty", async ({ page }) => {
  await isolatedPractice(page);
  await failNextQuestionRead(page);
  await action(page, "Instructor Question").click();
  await draft(page).fill("How do I request help?");
  await action(page, "Retry reading").focus();
  await page.keyboard.down("Enter");
  await expect(action(page, "Save question")).toBeVisible();
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  expect(await storedQuestion(page)).toBeNull();
  await expect(draft(page)).toHaveValue("How do I request help?");
  await action(page, "Save question").press("Enter");
  expect(await storedQuestion(page)).toBe("How do I request help?");
});

test("a double-click cannot confirm a newer change from another tab", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 580 });
  await isolatedPractice(page);
  const other = await page.context().newPage();
  await isolatedPractice(other);
  const edit = (text: string) => other.evaluate(([key, value]) => localStorage.setItem(key, value), [questionKey, text]);
  await edit("Which runway?");
  await action(page, "Question").click();
  await draft(page).clear();
  await edit("Which taxiway?");
  await action(page, "Clear question").click();
  await expect(notice(page)).toContainText("Which taxiway?");
  expect(await storedQuestion(page)).toBe("Which taxiway?");
  await draft(page).fill("Which exit?");
  // Same-height text keeps the confirmation button under the pointer.
  await edit("Which heading?");
  await action(page, "Replace saved question").dblclick();
  expect(await storedQuestion(page)).toBe("Which heading?");
  await expect(notice(page)).toContainText("Which heading?");
  await expect(draft(page)).toHaveValue("Which exit?");
  await action(page, "Replace saved question").press("Enter");
  expect(await storedQuestion(page)).toBe("Which exit?");
  await other.evaluate(key => localStorage.removeItem(key), questionKey);
  await action(page, "Save question").click();
  await expect(notice(page)).toContainText("was cleared");
  expect(await storedQuestion(page)).toBeNull();
  await action(page, "Restore question").click();
  expect(await storedQuestion(page)).toBe("Which exit?");
  await other.close();
});

test("a failed save or clear leaves the question intact and can be retried", async ({ page }) => {
  await isolatedPractice(page);
  await page.evaluate(key => {
    localStorage.setItem(key, "Previous question");
    const { setItem, removeItem } = Storage.prototype;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) {
        Storage.prototype.setItem = setItem;
        throw new DOMException("Full", "QuotaExceededError");
      }
      setItem.call(this, name, value);
    };
    Storage.prototype.removeItem = function (name) {
      if (name === key) {
        Storage.prototype.removeItem = removeItem;
        throw new DOMException("Blocked", "SecurityError");
      }
      removeItem.call(this, name);
    };
  }, questionKey);
  await action(page, "Instructor Question").click();
  await draft(page).fill("Next question");
  await failNextQuestionRead(page);
  await action(page, "Save question").click();
  await expect(page.getByText(/Cannot check for changes/)).toBeVisible();
  expect(await storedQuestion(page)).toBe("Previous question");
  await action(page, "Save question").click();
  await expect(page.getByText(/Change not saved/)).toBeVisible();
  await expect(draft(page)).toHaveValue("Next question");
  expect(await storedQuestion(page)).toBe("Previous question");
  await action(page, "Save question").click();
  expect(await storedQuestion(page)).toBe("Next question");
  await draft(page).clear();
  await action(page, "Clear question").click();
  await expect(page.getByText(/Change not saved/)).toBeVisible();
  expect(await storedQuestion(page)).toBe("Next question");
  await action(page, "Clear question").click();
  expect(await storedQuestion(page)).toBeNull();
});
