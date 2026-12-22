import { expect, test } from "@playwright/test";

import { normalizeObservation } from "../lib/metar";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { configured: false } }));
  await page.route("**/api/wx?*", (route) => {
    const ids = new URL(route.request().url()).searchParams.get("ids")!.split(",");
    const observations = ids.filter((icaoId) => ["KSQL", "KSFO"].includes(icaoId))
      .map((icaoId) => normalizeObservation({
        icaoId, obsTime: Math.floor(Date.now() / 1000), cover: "SKC", visib: "10+",
      }));
    return route.fulfill({ json: { observations } });
  });
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.route("https://services.arcgisonline.com/**", (route) => route.fulfill({ status: 503 }));
});

test("search, receiver audio and weather survive WebGL failure and a map-only retry", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  const traffic: URL[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/traffic") traffic.push(url);
  });
  let connections = 0;
  await page.route("https://d.liveatc.net/**", (route) =>
    ++connections === 1
      ? route.fulfill({ path: "tests/fixtures/tone.mp3", contentType: "audio/mpeg" })
      : route.fulfill({ status: 404 }));

  await page.addInitScript(() => {
    // Exercise MapLibre's constructor and react-maplibre's error callback.
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = new Proxy(original, {
      apply(target, canvas, args) {
        if (args[0].startsWith("webgl") && canvas.classList.contains("maplibregl-canvas")) {
          canvas.dispatchEvent(new WebGLContextEvent("webglcontextcreationerror", {
            statusMessage: "simulated graphics driver details",
          }));
          return null;
        }
        return Reflect.apply(target, canvas, args);
      },
    });
    window.addEventListener("test-enable-map", () => { HTMLCanvasElement.prototype.getContext = original; });
  });
  await page.goto("/");
  const retry = page.getByRole("button", { name: "Retry map" });
  const weather = page.getByRole("button", { name: /^Weather report for/ });
  await expect(retry).toBeVisible();
  await expect(page.getByText(/WebGL couldn’t start/)).toBeVisible();
  await expect(page.getByText(/simulated graphics driver details/)).toHaveCount(0);
  await expect(weather).toContainText("KSQL");
  await expect(page.getByText("Acquiring traffic")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Weather radar" })).toHaveCount(0);
  for (const [width, height] of [[320, 640], [667, 320]]) {
    await page.setViewportSize({ width, height });
    await expect(retry).toBeInViewport({ ratio: 1 });
  }
  await page.setViewportSize({ width: 1280, height: 760 });

  await page.getByRole("combobox").fill("KSFO");
  await page.getByRole("option", { name: /^Show KSFO,/ }).click();
  const airport = page.getByRole("region", { name: "KSFO airport details" });
  await expect(weather).toContainText("KSFO");
  await airport.getByRole("button", { name: /KSFO Tower/ }).click();
  const replay = page.getByRole("button", { name: "Replay", exact: true });
  await expect(replay).toBeVisible();
  await expect(weather).toContainText("KSFO");
  expect(traffic).toHaveLength(0);

  await page.evaluate(() => window.dispatchEvent(new Event("test-enable-map")));
  await retry.click();
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Aircraft display · No aircraft in view" }))
    .toBeVisible({ timeout: 10_000 });
  expect(Number(traffic[0].searchParams.get("lat"))).toBeCloseTo(37.62, 1);
  await expect(weather).toContainText("KSFO");
  await expect(page.getByRole("contentinfo")).toContainText("KSFO Tower");
  await replay.click();
  await expect(page.getByRole("list").getByRole("button", { name: "Stop" })).toBeVisible();
  await expect(page.getByText("No aeronautical coverage here")).toBeVisible();
  await expect(retry).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("other startup errors show recovery without diagnosing WebGL or leaking details", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, canvas, args) {
        if (canvas.classList.contains("maplibregl-canvas")) throw new Error("simulated startup exception");
        return Reflect.apply(target, canvas, args);
      },
    });
  });
  await page.goto("/");
  const retry = page.getByRole("button", { name: "Retry map" });
  await expect(retry).toBeVisible();
  await retry.click();
  await expect(page.getByText(/The map couldn’t start/)).toBeVisible();
  await expect(page.getByText(/webgl|simulated startup exception/i)).toHaveCount(0);
  await expect(page.getByRole("combobox")).toBeVisible();
});
