import { expect, test } from "@playwright/test";

test("a private map view survives reload and a round trip to KSQL practice", async ({ page }) => {
  const queries: URL[] = [];
  await page.route("**/api/traffic?*", (route) => {
    queries.push(new URL(route.request().url()));
    return route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } });
  });
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { configured: false } }));
  await page.route("https://d.liveatc.net/**", (route) => route.abort());
  await page.route(/https:\/\/[^/]+\.arcgis(?:online)?\.com\//, (route) => route.fulfill({ status: 204 }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const street = page.getByRole("radio", { name: "Street" });
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeVisible();
  const search = page.getByRole("combobox");
  await search.fill("KJFK");
  await page.getByRole("option", { name: /^Show KJFK,/ }).click();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await street.click();
  const scale = page.locator(".maplibregl-ctrl-scale");
  await expect(scale).toHaveText("1 nm");
  await expect.poll(() => queries.at(-1)?.searchParams.get("lat")).toMatch(/^40\.6/);
  const expected = queries.at(-1)!.search;
  expect(page.url()).not.toMatch(/[?#]/);

  for (const practice of [false, true]) {
    if (practice) {
      await page.getByRole("link", { name: /Practice the KSQL pattern/ }).click();
      await expect(page.getByRole("heading", { name: "Fly the pattern" })).toBeVisible();
    }
    queries.length = 0;
    if (practice) await page.getByRole("link", { name: "Return to live map" }).click();
    else await page.reload();
    await expect(street).toBeChecked();
    await expect(scale).toHaveText("1 nm");
    await expect.poll(() => queries[0]?.search).toBe(expected);
    await expect(page.getByRole("contentinfo")).toContainText("No frequency tuned");
    await expect(page.getByRole("region", { name: /airport details/ })).toHaveCount(0);
    expect(page.url()).not.toMatch(/[?#]/);
  }
});
