import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const view = (page: Page) => button(page, "Inspection view");
const reveal = (page: Page) => button(page, "Reveal comparison");
const failures = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page, baseURL }) => {
  const issues: string[] = [];
  failures.set(page, issues);
  page.on("pageerror", error => issues.push(error.message));
  page.on("console", message => {
    if (message.type() === "error" && /hydrat/i.test(message.text())) issues.push(message.text());
  });
  await page.route("**/*", route => {
    const request = route.request();
    const address = new URL(request.url());
    if (request.method() !== "GET" || address.origin !== new URL(baseURL!).origin || address.pathname.startsWith("/api/")) {
      issues.push(request.method() + " " + address.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/practice/walkaround");
});

test.afterEach(({ page }) => {
  expect(failures.get(page)).toEqual([]);
});

async function photo(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 480;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#dbdbdb";
    context.fillRect(0, 0, 800, 480);
    context.fillStyle = "#223344";
    context.fillRect(0, 150, 800, 40);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.locator('input[type="file"]').setInputFiles({
    name: "private-photo.png", mimeType: "image/png", buffer: Buffer.from(data, "base64"),
  });
  await expect(view(page).locator("image")).toHaveAttribute("href", /^blob:/);
}

async function point(page: Page, x: number, y: number) {
  const box = (await view(page).boundingBox())!;
  await view(page).click({ position: { x: x * box.width, y: y * box.height } });
}

async function guidance(page: Page, name: string, clue: string) {
  await field(page, "Station name").fill(name);
  await page.getByRole("combobox", { name: "Planted clue" }).selectOption(clue);
  await field(page, "Observation to reveal").fill("Instructor observation " + name);
  await field(page, "Why it matters").fill("Instructor reasoning");
  await field(page, "Where to verify it").fill("Workshop reference");
}

test("inspect three scenes, compare a guess, handle no planted clue and repeat only uncertainty", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await button(page, /Start example/).click();
  await expect(page.getByRole("heading", { name: "Landing gear" })).toBeVisible();
  await expect(reveal(page)).toBeDisabled();
  await expect(page.getByText(/dark patch sits/)).toHaveCount(0);
  await point(page, 284 / 900, 455 / 560);
  await field(page, "What would you inspect?").fill("A spot beside the wheel");
  await field(page, "Why does it matter?").fill("Look into the source");
  await field(page, "Where would you verify an unfamiliar finding?").fill("With my instructor");
  await reveal(page).click();
  await expect(page.getByText("Your mark is in the exercise area")).toBeVisible();
  await expect(page.getByText(/dark patch sits/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Airplane Flying Handbook/ })).toHaveAttribute("href", /^https:\/\/www\.faa\.gov\//);
  await button(page, /Next station/).click();
  await expect(field(page, "Why does it matter?")).toHaveValue("");
  await button(page, "No planted clue").click();
  await reveal(page).click();
  await expect(page.getByText(/A real issue could still be present/)).toBeVisible();
  await button(page, /Next station/).click();
  await button(page, "I’m unsure").click();
  await reveal(page).click();
  await expect(page.getByText(/jagged line/)).toBeVisible();
  await button(page, "See debrief").click();
  await button(page, "Retry flagged (1)").click();
  await expect(page.getByRole("heading", { name: "Engine cowling" })).toBeVisible();
  await point(page, 626 / 900, 213 / 560);
  await reveal(page).click();
  await button(page, "See debrief").click();
  await expect(button(page, /Retry flagged/)).toHaveCount(0);
  await button(page, "Practice all again").click();
  await expect(page.getByText(/Station 1 of 3/)).toBeVisible();
  expect(await page.locator("main").evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
});

test("validate local files, hide instructor notes and remove every station after practice", async ({ page }) => {
  await page.locator('input[type="file"]').setInputFiles({
    name: "fake.png", mimeType: "image/png", buffer: Buffer.from("<svg/>"),
  });
  await expect(page.getByRole("main").getByRole("alert")).toContainText("JPEG or PNG");
  await photo(page);
  await guidance(page, "Wing", "line");
  await expect(button(page, "Hide answers")).toBeDisabled();
  await point(page, 0.4, 0.5);
  await expect(button(page, "Hide answers")).toBeEnabled();
  await photo(page);
  await expect(field(page, "Station name")).toHaveValue("");
  await guidance(page, "Fuselage", "none");
  await button(page, "Move earlier").click();
  await expect(button(page, "Move earlier")).toBeDisabled();
  await button(page, "Hide answers").click();
  await expect(view(page)).toHaveCount(0);
  await expect(page.getByText(/Instructor observation/)).toHaveCount(0);
  await button(page, "Start walkaround").click();
  await expect(page.getByRole("heading", { name: "Fuselage" })).toBeVisible();
  await button(page, "No planted clue").click();
  await reveal(page).click();
  await expect(page.getByText("Instructor observation Fuselage")).toBeVisible();
  await button(page, /Next station/).click();
  await expect(page.getByText(/Instructor observation/)).toHaveCount(0);
  await expect(view(page).locator("image")).toHaveAttribute("href", /^blob:/);
  await point(page, 0.9, 0.1);
  await reveal(page).click();
  await expect(page.getByText("Compare the highlighted area")).toBeVisible();
  await expect(page.getByText("Instructor observation Wing")).toBeVisible();
  await button(page, "See debrief").click();
  await button(page, "Edit stations").click();
  page.once("dialog", dialog => dialog.accept());
  await button(page, "Remove station").click();
  await expect(field(page, "Station name")).toHaveValue("Wing");
  page.once("dialog", dialog => dialog.accept());
  await button(page, "Clear exercise").click();
  await expect(button(page, "Choose first photo")).toBeVisible();
  await expect(view(page)).toHaveCount(0);
  const saved = await page.evaluate(async () => ({
    names: (await indexedDB.databases()).map(item => item.name),
    text: JSON.stringify([sessionStorage, localStorage]),
  }));
  expect(saved.names.filter(name => name?.startsWith("sector-"))).toEqual([]);
  expect(saved.text).not.toMatch(/Instructor reasoning|private-photo|Workshop reference/);
});

test("mark an existing detail with keyboard controls and zoom", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await photo(page);
  await guidance(page, "Test", "marked");
  await view(page).press("Shift+ArrowRight");
  await view(page).press("Shift+ArrowRight");
  await view(page).press("Enter");
  await button(page, /Back to station controls/).click();
  await expect(button(page, "Hide answers")).toBeInViewport();
  await button(page, "Hide answers").click();
  await button(page, "Start walkaround").click();
  await button(page, "Zoom in").click();
  await expect(button(page, "Fit view")).toHaveText("2×");
  await view(page).press("Shift+ArrowRight");
  await view(page).press("Shift+ArrowRight");
  await view(page).press("Enter");
  await reveal(page).click();
  await expect(page.getByText("Your mark is in the exercise area")).toBeVisible();
  await page.getByRole("checkbox", { name: /Practice this station/ }).check();
  await button(page, "See debrief").click();
  await expect(button(page, "Retry flagged (1)")).toBeVisible();
});
