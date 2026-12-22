import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const alert = (page: Page) => page.getByRole("main").getByRole("alert");
const review = (page: Page) => page.getByRole("button", { name: /^Review \(/ });
const aircraftUrl = "/practice/aircraft";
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
  await page.goto(aircraftUrl);
});

test.afterEach(({ page }) => {
  expect(blocked.get(page)).toEqual([]);
});

async function start(page: Page, name = "Classroom") {
  await button(page, "New profile").click();
  await field(page, "Aircraft identifier").fill(name);
}

async function save(page: Page, editing = false) {
  await button(page, editing ? "Save changes" : "Save profile").click();
  await expect(button(page, "Saved")).toBeDisabled();
}

async function goBack(page: Page) {
  await button(page, "← Profiles").click();
  await expect(button(page, "New profile")).toBeVisible();
}

test("compare two saved references, retain changed citations and require a new locator after relinking", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await start(page);
  await field(page, "Model and variant").fill("Mockup");
  await field(page, "Serial number and configuration").fill("Classroom only");
  await field(page, "Checklist title").fill("Exercise");
  await field(page, "Revision or effective date").fill("A");
  await field(page, "Applies to").fill("Mockup");
  await button(page, "Sources").click();
  await button(page, "Add source").click();
  await page.getByRole("combobox", { name: "Source type" }).selectOption("supplement");
  await field(page, "Document title").fill("Workbook");
  await field(page, "Revision or effective date").fill("B");
  await field(page, "Applies to").fill("Classroom");
  await button(page, "Entries").click();
  await page.getByRole("combobox", { name: "Entry category" }).selectOption("speed");
  await button(page, "Add entry").click();
  await field(page, "Name").fill("Exercise A");
  await field(page, "Value or wording").fill("23");
  await field(page, "Units").fill("points");
  await field(page, "Conditions or configuration").fill("Classroom only");
  const source = page.getByRole("combobox", { name: "Document" });
  await source.selectOption("checklist");
  await field(page, "Page or section").fill("Page 3");
  await button(page, "Compare another source").click();
  await expect(field(page, "Name")).toHaveValue("Exercise A");
  await expect(field(page, "Value or wording")).toHaveValue("");
  await expect(field(page, "Conditions or configuration")).toHaveValue("");
  await expect(source).toHaveValue("");
  await field(page, "Value or wording").fill("24");
  await field(page, "Units").fill("points");
  await field(page, "Conditions or configuration").fill("Classroom only");
  await source.selectOption({ index: 2 });
  await field(page, "Page or section").fill("Page 7");
  expect(await page.evaluate(async () => (await indexedDB.databases()).map(db => db.name))).not.toContain("sector-aircraft-profiles");
  await save(page);
  await page.reload();
  await button(page, "Open Classroom").click();
  await button(page, "Sources").click();
  await field(page, "Revision or effective date").fill("C");
  await review(page).click();
  await expect(page.getByText(/Possible conflicts · 1/)).toBeVisible();
  await expect(page.getByText(/Changed references · 1/)).toBeVisible();
  await expect(page.getByText(/Missing information · 4/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Exercise · A · Page 3/ })).toBeVisible();
  expect(await page.locator("main").evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.getByRole("button", { name: /24 points.*Workbook · B · Page 7/ }).first().click();
  await expect(page.getByText(/Original source · Workbook · B/)).toBeVisible();
  await button(page, "Use current reference").click();
  await expect(field(page, "Page or section")).toHaveValue("");
  await field(page, "Page or section").fill("New page");
  await save(page, true);
  await review(page).click();
  await expect(page.getByText(/Changed references/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Workbook · C · New page/ })).toBeVisible();
  await button(page, "Sources").click();
  page.once("dialog", dialog => dialog.accept());
  await button(page, "Remove source").click();
  await review(page).click();
  await expect(page.getByText(/linked source was removed/)).toBeVisible();
});

test("copy a local photo independently of Cockpit recall and reject disguised files", async ({ page }) => {
  await page.goto("/practice/panel");
  await button(page, "Try example").click();
  await button(page, "Save on device").click();
  await page.getByLabel("Panel name").fill("Mockup");
  await button(page, "Save panel").click();
  await expect(page.getByText(/Saved in this browser/)).toBeVisible();
  await page.goto(aircraftUrl);
  await start(page);
  await page.getByRole("combobox", { name: "From Cockpit recall" }).selectOption("Mockup");
  await button(page, "Copy photo").click();
  const preview = page.getByRole("img", { name: "Aircraft panel photo" });
  await expect(preview).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({
    name: "fake.png", mimeType: "image/png", buffer: Buffer.from("<svg/>"),
  });
  await expect(alert(page)).toContainText("JPEG or PNG");
  await expect(preview).toBeVisible();
  await save(page);
  await page.goto("/practice/panel");
  page.once("dialog", dialog => dialog.accept());
  await button(page, "Remove Mockup").click();
  await expect(button(page, "Remove Mockup")).toHaveCount(0);
  await page.goto(aircraftUrl);
  await button(page, "Open Classroom").click();
  await expect(preview).toBeVisible();
  await page.getByRole("button", { name: /Enlarge photo/ }).click();
  await button(page, "Actual size").click();
  await expect(page.getByRole("img", { name: "Expanded panel photo" })).toBeVisible();
  await button(page, "Fit photo").click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await button(page, "Remove photo").click();
  await save(page, true);
  await page.reload();
  await button(page, "Open Classroom").click();
  await expect(button(page, "Choose photo")).toBeVisible();
  await expect(preview).toHaveCount(0);
});

test("save multiple drafts without overwriting duplicates and remove one or all local records", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await start(page, "");
  await button(page, "Save profile").click();
  await expect(alert(page)).toContainText("identifier");
  await field(page, "Aircraft identifier").fill("First");
  await save(page);
  await goBack(page);
  await start(page, "first ");
  await button(page, "Save profile").click();
  await expect(alert(page)).toContainText("already exists");
  await field(page, "Aircraft identifier").fill("Second");
  await save(page);
  await goBack(page);
  await start(page, "Third");
  await save(page);
  await goBack(page);
  page.once("dialog", dialog => dialog.accept());
  await button(page, "Remove Second").click();
  await expect(button(page, "Open Second")).toHaveCount(0);
  await expect(button(page, "Open First")).toBeVisible();
  page.once("dialog", dialog => dialog.accept());
  await button(page, "Remove all profiles").click();
  await expect(page.getByText("No saved aircraft yet.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("No saved aircraft yet.")).toBeVisible();
});

test("keep drafts editable when saving fails and prevent updates over another tab’s changes", async ({ page }) => {
  await start(page);
  await save(page);
  await field(page, "Model and variant").fill("Local copy");
  await page.evaluate(async () => {
    // Simulate another tab committing a newer version of this record.
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("sector-aircraft-profiles");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const tx = open.result.transaction("profiles", "readwrite");
        const store = tx.objectStore("profiles");
        const read = store.getAll();
        read.onsuccess = () => store.put({ ...read.result[0], version: "changed" });
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        open.result.close();
      };
    });
  });
  await button(page, "Save changes").click();
  await expect(alert(page)).toContainText("another tab");
  await expect(field(page, "Model and variant")).toHaveValue("Local copy");
  page.once("dialog", dialog => dialog.accept());
  await goBack(page);
  await button(page, "Open Classroom").click();
  await expect(field(page, "Model and variant")).toHaveValue("");
  await page.evaluate(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
  await field(page, "Model and variant").fill("Unsaved");
  await button(page, "Save changes").click();
  await expect(alert(page)).toContainText("Couldn’t save");
  await expect(field(page, "Model and variant")).toHaveValue("Unsaved");
});
