import type { Page } from "@playwright/test";
import { expect, test } from "./offlineMap";

async function stubServices(page: Page) {
  const traffic: URL[] = [];
  const streams: string[] = [];
  const uploads: string[] = [];
  await page.route("**/api/traffic?*", (route) => {
    traffic.push(new URL(route.request().url()));
    return route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } });
  });
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/transcribe", (route) => {
    if (route.request().method() !== "GET") uploads.push(route.request().method());
    return route.fulfill({ json: { configured: true } });
  });
  await page.route("https://d.liveatc.net/**", (route) => {
    streams.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 404 });
  });
  await page.route(/https:\/\/[^/]+\.arcgis(?:online)?\.com\//, (route) => route.fulfill({ status: 204 }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  return { traffic, streams, uploads };
}

const shared = "/#map=40.64,-73.78,11&layer=street&airport=KSQL&feed=ksfo_twr";

test("a shared view opens the requested airport independently of the receiver and leaves audio off", async ({ page }) => {
  const { traffic, streams, uploads } = await stubServices(page);
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {
    value: { writeText: (text: string) => { document.body.dataset.copied = text; } },
  }));
  await page.goto(shared);
  const bar = page.getByRole("contentinfo");
  const airport = page.getByRole("region", { name: "KSQL airport details" });
  await expect(airport).toBeVisible();
  await expect(page.getByRole("radio", { name: "Street" })).toBeChecked();
  await expect(page.locator(".maplibregl-ctrl-scale")).toHaveText("1 nm");
  await expect.poll(() => traffic[0]?.searchParams.get("lat")).toBe("40.64000");
  expect(traffic[0].searchParams.get("lon")).toBe("-73.78000");
  await expect(bar).toContainText("Shared receiver · Off");
  await expect(bar).toContainText("KSFO Tower");

  await page.getByRole("button", { name: "Share map view" }).click();
  const popup = page.getByRole("region", { name: "Share map view" });
  const link = popup.getByRole("textbox", { name: "Map link" });
  await expect(link).toHaveValue(/#map=40.640000,-73.780000,11.000&layer=street&airport=KSQL&feed=ksfo_twr$/);
  await popup.getByRole("checkbox", { name: /KSQL/ }).uncheck();
  await expect(link).not.toHaveValue(/airport/);
  await popup.getByRole("checkbox", { name: /KSFO/ }).uncheck();
  await expect(link).not.toHaveValue(/feed/);
  await popup.getByRole("button", { name: "Copy link" }).click();
  await expect(popup.getByRole("status")).toHaveText("Link copied");
  await expect(page.locator("body")).toHaveAttribute("data-copied", await link.inputValue());
  await page.keyboard.press("Escape");
  expect(uploads).toEqual([]);
  expect(streams).toEqual([]);
  await bar.getByRole("button", { name: "Listen to KSFO Tower" }).click();
  await expect.poll(() => streams).toEqual(["/ksfo_twr"]);
  await expect(bar.getByRole("button", { name: "Try again" })).toBeVisible();
  expect(uploads).toEqual([]);
});

test("the phone airport sheet can share, dismiss an offer and copy manually without permissions", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 660 });
  const { streams, uploads } = await stubServices(page);
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await page.goto(shared);
  await page.getByRole("button", { name: "Dismiss shared receiver" }).click();
  await expect(page.getByRole("contentinfo")).toContainText("No frequency tuned");
  const airport = page.getByRole("region", { name: "KSQL airport details" });
  await airport.getByRole("button", { name: "Share map view" }).click();
  const popup = page.getByRole("region", { name: "Share map view" });
  await expect(popup).toBeInViewport({ ratio: 0.99 });
  await expect(popup.getByRole("checkbox")).toHaveCount(1);
  const link = popup.getByRole("textbox", { name: "Map link" });
  await expect(link).toHaveValue(/airport=KSQL$/);
  await popup.getByRole("button", { name: "Copy link" }).click();
  await expect(popup.getByRole("status")).toContainText("manually");
  await expect(link).toBeFocused();
  expect(await link.evaluate((element: HTMLInputElement) => element.selectionEnd === element.value.length)).toBe(true);
  await popup.getByRole("button", { name: "Close sharing" }).click();
  await airport.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Share map view" }).click();
  await expect(link).not.toHaveValue(/airport|feed/);
  expect([...streams, ...uploads]).toEqual([]);
});

test("sharing a plain map never changes the current URL or includes query parameters", async ({ page }) => {
  const { streams, uploads } = await stubServices(page);
  await page.goto("/?private=123");
  await page.getByRole("radio", { name: "Satellite" }).click();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.locator(".maplibregl-ctrl-scale")).toHaveText("1 nm");
  const original = page.url();
  for (const [width, height] of [[320, 640], [667, 320], [1024, 760]]) {
    await page.setViewportSize({ width, height });
    const trigger = page.getByRole("button", { name: "Share map view" });
    await expect(trigger).toBeInViewport({ ratio: 0.99 });
    await trigger.click();
    const link = page.getByRole("textbox", { name: "Map link" });
    await expect(link).toHaveValue(/,11\.000&layer=satellite$/);
    await expect(link).not.toHaveValue(/private|airport|feed/);
    await page.keyboard.press("Escape");
    expect(page.url()).toBe(original);
  }
  expect([...streams, ...uploads]).toEqual([]);
});
