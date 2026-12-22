import { expect, test, type Page } from "@playwright/test";

import cycles from "../public/data/procedures/cycles.json";

const first = cycles[0];
const last = cycles[cycles.length - 1];

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(first.start));
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { configured: false } }));
  await page.route(/https:\/\/[^/]+\.arcgis(?:online)?\.com\//, (route) => route.fulfill({ status: 204 }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
});

async function selectAirport(page: Page, ident: string) {
  await page.getByRole("combobox").fill(ident);
  await page.getByRole("option", { name: new RegExp(`^Show ${ident},`) }).click();
  return page.getByRole("region", { name: `${ident} airport details` });
}

test("opens dated diagrams and approaches without carrying links across airports", async ({ page }) => {
  await page.goto("/");
  const sql = await selectAirport(page, "KSQL");
  const diagram = sql.getByRole("link", { name: /Airport diagram/ });
  const base = `https://aeronav.faa.gov/d-tpp/${first.cycle}/`;
  await expect(diagram).toHaveAttribute("href", base + "09219ad.pdf");
  await expect(diagram).toHaveAttribute("target", "_blank");
  const chartInfo = sql.getByRole("region", { name: "FAA charts" });
  await expect(chartInfo).toContainText("Cycle age · less than 1 hour");
  await expect(chartInfo.getByRole("link", { name: /FAA d-TPP/ })).toHaveAttribute("href", /faa\.gov\/.*digital_products\/dtpp\/$/);
  await expect(chartInfo.getByRole("link", { name: /Chart alerts/ })).toHaveAttribute("href", /faa\.gov\/.*safety_alerts\/$/);
  await page.clock.setFixedTime(new Date(Date.parse(first.start) + 3 * 86_400_000));
  await expect(chartInfo).toContainText("Cycle age · 3 days");
  await expect(sql.getByRole("link", { name: /FAA search/ })).toHaveAttribute(
    "href", new RegExp(`/results/\\?cycle=${first.cycle}&ident=SQL$`),
  );
  await sql.getByText("Approaches (2)").click();
  await expect(sql.getByRole("link", { name: /Z RWY 30/ })).toHaveAttribute("href", base + "09219rz30.pdf");

  const haf = await selectAirport(page, "KHAF");
  await expect(haf.getByText("Approaches (2)")).toBeVisible();
  await expect(haf.getByRole("link", { name: /Airport diagram/ })).toHaveCount(0);
  await haf.getByText("Approaches (2)").click();
  await expect(haf.getByRole("link", { name: /RWY 12/ })).toHaveAttribute("href", base + "06675r12.pdf");
  expect(await haf.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test("offers retry and removes dated PDFs when the last cycle expires", async ({ page }) => {
  await page.route("**/data/procedures/*.json", (route) => route.fulfill({ status: 503 }), { times: 1 });
  await page.goto("/");
  const sql = await selectAirport(page, "KSQL");
  const diagram = sql.getByRole("link", { name: /Airport diagram/ });
  await sql.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(diagram).toHaveAttribute("href", `https://aeronav.faa.gov/d-tpp/${first.cycle}/09219ad.pdf`);
  await page.clock.setFixedTime(new Date(last.start));
  await expect(diagram).toHaveAttribute("href", `https://aeronav.faa.gov/d-tpp/${last.cycle}/09219ad.pdf`);
  await page.clock.setFixedTime(new Date(last.end));
  await expect(sql.getByText(/outside its effective dates/)).toBeVisible();
  await expect(sql.getByRole("region", { name: "FAA charts" })).not.toContainText("Cycle age");
  await expect(sql.getByRole("link", { name: /PDF/ })).toHaveCount(0);
  await expect(sql.getByRole("link", { name: /FAA search/ })).toHaveAttribute("href", /\/dtpp\/search\/$/);
});
