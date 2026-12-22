import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const comparison = (page: Page) => page.getByRole("table", { name: "Leg comparison" });
const full = (page: Page) => page.getByRole("region", { name: "Full navigation log" });
const totals = (page: Page) => page.getByRole("region", { name: "Cruise totals" });

async function fill(page: Page, values: Record<string, string>) {
  for (const [name, text] of Object.entries(values)) await field(page, name).fill(text);
}

async function example(page: Page) {
  await button(page, "Try FAA example").click();
  await expect(comparison(page)).toHaveCount(0);
  await expect(field(page, "True heading")).toHaveValue("");
  await fill(page, { "Wind correction": "14", "True heading": "076", Groundspeed: "88", Time: "150", "Fuel used": "20" });
  await page.getByLabel("Correction side").selectOption("left");
  await button(page, "Check leg").click();
  await expect(comparison(page)).toBeVisible();
}

const unexpected = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page, baseURL }) => {
  const issues: string[] = [];
  unexpected.set(page, issues);
  page.on("pageerror", (error) => issues.push(error.message));
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== new URL(baseURL!).origin || url.pathname.startsWith("/api/") || request.method() !== "GET") {
      issues.push(request.method() + " " + url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/practice/navlog");
});

test.afterEach(({ page }) => expect(unexpected.get(page)).toEqual([]));

test("checks all five values against the FAA exercise and reveals the triangle only on request", async ({ page }) => {
  await expect(page.getByText("Simulation", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /All practice/ })).toHaveAttribute("href", "/practice");
  await expect(page.getByRole("img")).toHaveCount(0);
  await example(page);
  const rows = comparison(page).getByRole("row");
  await expect(rows.nth(1).getByRole("cell")).toHaveText(["14.0 L", "13.6 L", "−0.4"]);
  await expect(rows.nth(2).getByRole("cell")).toHaveText(["076.0", "076.4", "−0.4"]);
  await expect(rows.nth(3).getByRole("cell")).toHaveText(["88.0", "88.3", "−0.3"]);
  await expect(rows.nth(4).getByRole("cell")).toHaveText(["150.0", "149.4", "+0.6"]);
  await expect(rows.nth(5).getByRole("cell")).toHaveText(["20.00", "19.92", "+0.08"]);
  await expect(page.getByRole("img", { name: /Wind triangle/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Wind triangle/ })).toHaveAttribute("href", /faa\.gov\/.*phak_ch16\.pdf#page=13/);
  await expect(page.getByText(/arcsin/)).toBeVisible();

  await button(page, "Edit leg ↑").click();
  await expect(field(page, "Wind correction")).toBeFocused();
  await page.getByLabel("Correction side").selectOption("right");
  await expect(comparison(page)).toHaveCount(0);
  await expect(totals(page)).toHaveCount(0);
  await button(page, "Check leg").click();
  await expect(rows.nth(1).getByRole("cell")).toHaveText(["14.0 R", "13.6 L", "+27.6"]);
});

test("builds and compares two legs on a small screen, discards stale totals and stays private", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await example(page);
  await button(page, "Add next leg").click();
  await expect(totals(page)).toHaveCount(0);
  await expect(field(page, "From")).toHaveValue("Point B");
  await expect(field(page, "True airspeed")).toHaveValue("120");
  await expect(field(page, "Wind from")).toHaveValue("045");
  await expect(field(page, "Time")).toHaveValue("");
  await fill(page, {
    To: "My private checkpoint", Distance: "80", "True course": "090", "Wind from": "270",
    "Wind correction": "0", "True heading": "089", Groundspeed: "160", Time: "30", "Fuel used": "4",
  });
  await field(page, "Fuel used").press("Enter");
  await expect(totals(page)).toContainText("300.0 NM");
  await expect(totals(page)).toContainText("179.4");
  await expect(totals(page)).toContainText("23.92");
  await button(page, "Review full log ↓").click();
  await expect(full(page)).toBeFocused();
  await expect(full(page)).toContainText("076.4");
  await expect(full(page)).toContainText("090.0");
  await button(page, "Yours").click();
  await expect(full(page)).toContainText("089.0");
  expect(await page.getByRole("main").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByRole("button", { name: /Compare leg 1,/ }).click();
  await expect(page.getByRole("region", { name: "Compare your work" })).toBeFocused();
  await expect(field(page, "True heading")).toHaveValue("076");
  await field(page, "Distance").fill("110");
  await expect(full(page)).toHaveCount(0);
  await expect(totals(page)).toHaveCount(0);
  await page.getByLabel("Current leg").selectOption("1");
  await expect(field(page, "To")).toHaveValue("My private checkpoint");
  await expect(comparison(page)).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href]))).not.toContain("My private checkpoint");
  await page.reload();
  await expect(field(page, "From")).toHaveValue("");
  await expect(field(page, "To")).toHaveValue("");
  await expect(page.getByLabel("Current leg")).toHaveCount(0);
});

test("catches bad inputs, handles impossible wind without made-up answers and permits a calm leg", async ({ page }) => {
  await button(page, "Check leg").click();
  await expect(field(page, "Distance")).toBeFocused();
  await fill(page, {
    Distance: "15", "True course": "361", "True airspeed": "90", "Wind from": "270",
    "Wind speed": "100", "Fuel flow": "9",
  });
  await button(page, "Check leg").click();
  await expect(field(page, "True course")).toBeFocused();
  await expect(field(page, "True course")).toHaveAttribute("aria-invalid", "true");
  await field(page, "True course").fill("360");
  await button(page, "Check leg").click();
  await expect(page.getByText(/crosswind exceeds/)).toBeVisible();
  await expect(comparison(page)).toHaveCount(0);
  await field(page, "Wind from").fill("000");
  await button(page, "Check leg").click();
  await expect(page.getByText(/no positive groundspeed/)).toBeVisible();
  await fill(page, { "Wind from": "", "Wind speed": "0" });
  await button(page, "Check leg").click();
  await expect(field(page, "Wind correction")).toBeFocused();
  await expect(comparison(page)).toHaveCount(0);
  await fill(page, { "Wind correction": "0", "True heading": "359", Groundspeed: "90", Time: "10", "Fuel used": "1.5" });
  await button(page, "Check leg").click();
  await expect(comparison(page).getByRole("row").nth(2).getByRole("cell")).toHaveText(["359.0", "000.0", "−1.0"]);
  await expect(totals(page)).toContainText("1.50");
});

test("removing a checkpoint resets the affected course, cancellable changes preserve work", async ({ page }) => {
  await example(page);
  await button(page, "Add next leg").click();
  await fill(page, { To: "Lake", Distance: "40", "True course": "260" });
  await button(page, "Add next leg").click();
  await fill(page, { To: "Bridge", Distance: "10", "True course": "350", "True heading": "320" });
  await page.getByRole("navigation", { name: "Route" }).getByRole("button", { name: /Point B → Lake/ }).click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await button(page, "Remove leg").click();
  await expect(field(page, "To")).toHaveValue("Lake");
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Remove leg").click();
  await expect(field(page, "To")).toHaveValue("Bridge");
  await expect(field(page, "From")).toHaveValue("Point B");
  await expect(field(page, "True course")).toHaveValue("");
  await expect(field(page, "True heading")).toHaveValue("");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: /All practice/ }).click();
  await expect(field(page, "To")).toHaveValue("Bridge");
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Start over").click();
  await expect(field(page, "To")).toHaveValue("");
  await expect(page.getByRole("navigation", { name: "Route" })).toContainText("0 of 1 checked");
});
