import type { Page } from "@playwright/test";
import { expect, test } from "./offlineMap";

async function visit(page: Page, playable?: string) {
  const requests: string[] = [];
  // Search still uses the actual airport directory. Regional geometry
  // should not compete with live playback on software-rendered maps.
  await page.route("**/chart/*.geojson", r =>
    r.fulfill({ json: { type: "FeatureCollection", features: [] } }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/traffic?*", r => r.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.route("**/api/wx?*", r => r.fulfill({ json: { observations: [] } }));
  await page.route("https://d.liveatc.net/**", r => {
    requests.push(new URL(r.request().url()).pathname);
    if (requests.at(-1) === playable) {
      return r.fulfill({ path: "tests/fixtures/tone.mp3", contentType: "audio/mpeg" });
    }
    return r.fulfill({ status: 404 });
  });
  await page.goto("/");
  return { requests, search: page.getByRole("combobox", { name: /Search airports/ }) };
}

test("a backup at Lawrence restores playable audio without retuning", async ({ page }) => {
  const { requests, search } = await visit(page, "/klwm2_murp_twr");
  await search.fill("KLWM");
  await page.getByRole("option", { name: "Tune KLWM Tower", exact: true }).click();
  // Observe the primary failure and handoff separately from the audio
  // thread delivering the first complete clip.
  await expect.poll(() => requests.slice(0, 2)).toEqual(["/klwm_twr", "/klwm2_murp_twr"]);
  await expect(page.getByRole("button", { name: "Replay", exact: true })).toBeVisible({ timeout: 10000 });
  await expect(page.getByRole("button", { name: "Play selected clip" })).toBeEnabled();
  await expect(page.getByRole("contentinfo")).toContainText("KLWM Tower");
});

test("Boston lets listeners choose a tower sector, ground or ATIS without opening audio while browsing", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 670 });
  const { requests, search } = await visit(page);
  await search.fill("KBOS");
  const group = page.getByRole("group", { name: "KBOS", exact: true });
  const options = group.getByRole("option");
  for (const [i, role] of ["Tower", "Ground", "ATIS"].entries()) {
    await expect(options.nth(i + 1)).toHaveAccessibleName("Tune KBOS " + role);
  }
  expect(await group.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await search.press("Enter");
  const panel = page.getByRole("region", { name: "KBOS airport details" });
  await panel.getByText("More receivers", { exact: false }).click();
  await expect(panel.getByRole("button", { name: /KBOS East tower/ })).toContainText("132.225");
  await expect(panel.getByRole("button", { name: /Listen on 121.750/ })).toHaveCount(0);
  expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  expect(requests).toEqual([]);
  await panel.getByRole("button", { name: /Listen on 132.225/ }).click();
  await expect.poll(() => requests.at(-1)).toBe("/kbos1_twr_132225");
  await expect(page.getByRole("contentinfo")).toContainText("KBOS East tower");
  for (const [query, target] of [["BOS ground", "kbos1_gnd_121900"], ["KBOS 135.0", "kbos1_atis"]]) {
    await search.fill(query);
    await expect(page.getByRole("listbox").getByRole("option")).toHaveCount(2);
    await search.press("ArrowDown");
    await search.press("Enter");
    await expect.poll(() => requests.at(-1)).toBe("/" + target);
  }
});
