import { expect, test, type Page } from "@playwright/test";

const url = "/practice/readiness";
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const select = (page: Page, name: string) => page.getByRole("combobox", { name, exact: true });
const note = (page: Page) => field(page, "Question for my instructor (optional)");
const unsure = (page: Page) => button(page, /I’m unsure/);
const next = (page: Page) => button(page, /Next question/);
const failures = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page, baseURL }) => {
  const issues: string[] = [];
  failures.set(page, issues);
  page.on("pageerror", error => issues.push(error.message));
  await page.route("**/*", route => {
    const request = route.request();
    const address = new URL(request.url());
    if (request.method() !== "GET" || address.origin !== new URL(baseURL!).origin || address.pathname.startsWith("/api/")) {
      issues.push(request.method() + " " + address.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(url);
});

test.afterEach(({ page }) => {
  expect(failures.get(page)).toEqual([]);
});

test("compare six choices, revisit gaps and retain instructor questions without saving or transmitting answers", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await button(page, /Start quiz/).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("an airplane and a route or lesson");
  await field(page, "Aircraft type or identifier").fill("Training mockup");
  await field(page, "Route or lesson").fill("My local exercise");
  await field(page, "Equipment to discuss (optional)").fill("Classroom display");
  await field(page, "Weather or schedule pressure (optional)").fill("Short rental slot");
  await select(page, "Your role").selectOption("dual");
  await select(page, "Flight rules").selectOption("visual");
  await select(page, "Timing").selectOption("both");
  await button(page, /Start quiz/).click();
  await expect(page.getByRole("heading", { name: /My local exercise.*Training mockup/ })).toBeVisible();
  await expect(page.getByText(/school checkout leave/)).toHaveCount(0);
  await button(page, /Check the reservation/).press("Enter");
  await expect(page.getByText(/school checkout leave/)).toBeVisible();
  await note(page).fill("Which records should I bring?");
  await next(page).click();

  await button(page, /Assess current fitness/).click();
  await expect(page.getByText(/In your scenario.*Short rental slot/)).toBeVisible();
  await expect(page.getByRole("link", { name: /FAA AIM/ })).toHaveAttribute("href", /^https:\/\/www\.faa\.gov\//);
  await page.getByRole("checkbox", { name: "Practice this again" }).check();
  await next(page).click();
  await button(page, /Match the aircraft identity/).click();
  await next(page).click();
  await button(page, /The inspection program/).click();
  await expect(page.getByText(/instruction is for hire/)).toBeVisible();
  await next(page).click();
  await expect(page.getByText(/extending into darkness under VFR/)).toBeVisible();
  await button(page, /Compare the intended operation/).click();
  await next(page).click();
  await expect(page.getByText(/Imagine “Classroom display”/)).toBeVisible();
  await unsure(page).click();
  await expect(page.getByRole("link", { name: /91.213/ })).toHaveAttribute("href", /section-91\.213$/);
  await button(page, "See debrief").click();
  await expect(page.getByText("Which records should I bring?")).toBeVisible();
  expect(await page.locator("main").evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);

  await button(page, "Retry flagged (3)").click();
  await expect(note(page)).toHaveCount(0);
  await button(page, /Identify the pilot’s role/).click();
  await expect(note(page)).toHaveValue("Which records should I bring?");
  await next(page).click();
  await button(page, /Assess current fitness/).click();
  await next(page).click();
  await button(page, /Describe the fault/).click();
  await button(page, "See debrief").click();
  await expect(button(page, /Retry flagged/)).toHaveCount(0);
  await expect(page.getByText(/Answers can’t establish/)).toBeVisible();
  await button(page, "Practice all again").click();
  await expect(page.getByText("Retry 1 of 6")).toBeVisible();
  const local = await page.evaluate(async () => ({
    db: (await indexedDB.databases()).map(item => item.name),
    text: JSON.stringify([localStorage, sessionStorage]),
  }));
  expect(local.db).not.toContain("sector-aircraft-profiles");
  expect(local.text).not.toMatch(/Training mockup|Short rental slot|Which records/);
  page.once("dialog", dialog => dialog.dismiss());
  await button(page, "Edit scenario").click();
  await expect(page.getByText("Retry 1 of 6")).toBeVisible();
  page.once("dialog", dialog => dialog.accept());
  await button(page, "Edit scenario").click();
  await expect(field(page, "Route or lesson")).toHaveValue("My local exercise");
});

test("use only an explicitly selected study copy and preserve the saved aircraft unchanged", async ({ page }) => {
  await page.goto("/practice/aircraft");
  await button(page, "New profile").click();
  await field(page, "Aircraft identifier").fill("Mockup");
  await field(page, "Checklist title").fill("Workbook");
  await field(page, "Revision or effective date").fill("A");
  await button(page, "Entries").click();
  await button(page, "Add entry").click();
  await field(page, "Name").fill("Exercise dial");
  await field(page, "Value or wording").fill("Private equipment details");
  await button(page, "Save profile").click();
  await expect(button(page, "Saved")).toBeDisabled();

  const record = () => page.evaluate(async () => {
    return new Promise<unknown>((resolve, reject) => {
      const open = indexedDB.open("sector-aircraft-profiles");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const get = open.result.transaction("profiles").objectStore("profiles").getAll();
        get.onsuccess = () => resolve(get.result);
        get.onerror = () => reject(get.error);
        open.result.close();
      };
    });
  });
  const before = await record();
  await page.goto(url);
  await expect(page.getByText("Mockup")).toHaveCount(0);
  await page.evaluate(() => {
    const list = indexedDB.databases.bind(indexedDB);
    indexedDB.databases = async () => {
      await new Promise(resolve => window.addEventListener("release-list", resolve, { once: true }));
      return list();
    };
  });
  await button(page, "Choose saved aircraft").click();
  await expect(button(page, /Start quiz/)).toBeDisabled();
  await expect(field(page, "Route or lesson")).toBeDisabled();
  await page.evaluate(() => window.dispatchEvent(new Event("release-list")));
  await button(page, "Mockup").click();
  await select(page, "Use a name from your profile").selectOption("Exercise dial");
  await field(page, "Route or lesson").fill("Classroom exercise");
  await select(page, "Your role").selectOption("solo");
  await select(page, "Flight rules").selectOption("instrument");
  await select(page, "Timing").selectOption("night");
  await button(page, /Start quiz/).click();
  await expect(page.getByText(/proposed student solo in Mockup/)).toBeVisible();
  await unsure(page).click();
  await expect(page.getByText(/conflict in privileges/)).toBeVisible();
  await next(page).click();
  await unsure(page).click();
  await next(page).click();
  await unsure(page).click();
  await expect(page.getByText(/Your profile mentions “Workbook · A”/)).toBeVisible();
  await next(page).click();
  await unsure(page).click();
  await next(page).click();
  await unsure(page).click();
  await expect(page.getByRole("link", { name: /91.411/ })).toBeVisible();
  await next(page).click();
  await expect(page.getByText(/Imagine “Exercise dial”/)).toBeVisible();
  await expect(page.getByText("Private equipment details")).toHaveCount(0);
  expect(await record()).toEqual(before);
});

test("keep one-time practice available without browser storage", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.evaluate(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
  await button(page, "Choose saved aircraft").click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Profiles are unavailable");
  await field(page, "Aircraft type or identifier").fill("Training mockup");
  await field(page, "Route or lesson").fill("Exercise");
  await button(page, /Start quiz/).click();
  await unsure(page).click();
  await expect(page.getByText(/timing still undecided/)).toBeVisible();
  await expect(page.getByText(/intended flight rules still open/)).toBeVisible();
});
