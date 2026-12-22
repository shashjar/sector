import { expect, test, type Page } from "@playwright/test";
import diagrams from "../public/data/procedures/sql/diagrams.json";

const path = "/practice/ksql/kneeboard";
const printButton = (page: Page) => page.getByRole("button", { name: "Print / Save PDF" });
const fields = ["Airplane", "Callsign", "Starting ramp", "Instructor’s goals", "Practice area", "Checkpoints", "Open questions"];

test.beforeEach(async ({ context }) => {
  await context.route(/\/api\/|liveatc\.net/, (route) => route.abort());
});

test("only an explicit action copies the setup into a separate ephemeral sheet", async ({ page, context }) => {
  const requests: string[] = [];
  context.on("request", (request) => requests.push(request.url(), request.postData() ?? ""));
  await page.goto("/practice/ksql");
  const data = ["Test aircraft", "N631YP", "Training apron", "Rehearse three concise calls."];
  for (const [i, value] of data.entries()) await page.getByLabel(fields[i]).fill(value);
  expect(context.pages()).toHaveLength(1);
  const [sheet] = await Promise.all([
    page.waitForEvent("popup"),
    page.getByRole("button", { name: "Open kneeboard" }).click(),
  ]);
  await expect(sheet).toHaveURL(path);
  for (const [i, value] of data.entries()) await expect(sheet.getByLabel(fields[i])).toHaveValue(value);
  await expect(sheet.getByRole("button", { name: "Close sheet" })).toBeVisible();
  expect(await sheet.evaluate(() => window.opener)).toBeNull();
  const note = "Instructor-only test note";
  await sheet.getByLabel("Open questions").fill(note);
  await sheet.getByLabel("Callsign").fill("N635XX");
  await expect(page.getByLabel("Callsign")).toHaveValue(data[1]);
  const storage = await sheet.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  for (const value of [...data, note, "N635XX"]) {
    expect(decodeURIComponent(requests.join(" "))).not.toContain(value);
    expect(storage).not.toContain(value);
  }
  await sheet.reload();
  await expect(printButton(sheet)).toBeEnabled();
  for (const label of fields) await expect(sheet.getByLabel(label)).toHaveValue("");
});

test("a blocked pop-up offers a blank sheet without losing lesson inputs", async ({ page }) => {
  await page.addInitScript(() => { window.open = () => null; });
  await page.goto("/practice/ksql");
  await page.getByLabel("Callsign").fill("N640JD");
  await page.getByRole("button", { name: "Open kneeboard" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("New tab blocked");
  await expect(page.getByRole("link", { name: "open a blank sheet" })).toHaveAttribute("href", path);
  await expect(page.getByLabel("Callsign")).toHaveValue("N640JD");
});

test("a phone-sized editor prints one complete Letter or A4 page even at field limits", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(path);
  await expect(printButton(page)).toBeEnabled();
  await expect(page.getByRole("img", { name: /FAA San Carlos/ })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("118.025");
  await expect(page.getByRole("main")).toContainText("going around runway");
  await page.evaluate(() => document.fonts.ready);
  const checkPages = async () => {
    for (const format of ["Letter", "A4"]) {
      const pdf = await page.pdf({ format });
      expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g), format).toHaveLength(1);
    }
  };
  await checkPages();
  for (const label of fields) {
    const input = page.getByRole("textbox", { name: label, exact: true });
    const size = Number(await input.getAttribute("maxlength"));
    await input.fill("W".repeat(size - 4) + "DONE");
  }
  expect(await page.getByRole("main").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await checkPages();
  await page.emulateMedia({ media: "print" });
  await expect(printButton(page)).toBeHidden();
  await expect(page.getByText(/W+DONE/).filter({ visible: true })).toHaveCount(fields.length);
  await expect(page.getByText(/Do not use for flight/)).toBeVisible();
  await expect(page.getByText(/Review current FAA charts/)).toBeVisible();
  await expect(page.getByRole("img", { name: /FAA San Carlos/ })).toBeVisible();
});

test("the diagram can recover, and an open sheet flags expired data at the cycle boundary", async ({ page }) => {
  const last = diagrams[diagrams.length - 1];
  await page.clock.setFixedTime(new Date(last.start));
  let fail = true;
  await page.route("**/data/procedures/sql/*.png", (route) =>
    fail ? route.fulfill({ status: 503 }) : route.continue());
  await page.goto(path);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Diagram unavailable");
  await expect(printButton(page)).toBeDisabled();
  await page.getByLabel("Practice area").fill("Pattern");
  fail = false;
  await page.getByRole("button", { name: "Retry diagram" }).click();
  await expect(printButton(page)).toBeEnabled();
  const pdf = page.getByRole("link", { name: /FAA diagram PDF/ });
  await expect(pdf).toHaveAttribute("href", last.source);
  const caption = page.getByRole("figure");
  await expect(caption).toContainText("Cycle age · less than 1 hour");
  await page.clock.setFixedTime(new Date(Date.parse(last.start) + 2 * 86_400_000));
  const age = caption.getByText("Cycle age · 2 days");
  await expect(age).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(age).toBeHidden();
  await expect(caption.getByText(/09:01 UTC/)).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  await page.clock.setFixedTime(new Date(last.end));
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Expired edition");
  await expect(caption).toContainText("Past cycle · 28 days since start");
  await expect(pdf).toBeHidden();
  await expect(page.getByRole("link", { name: /FAA search/ })).toBeVisible();
  await expect(page.getByLabel("Practice area")).toHaveValue("Pattern");
});
