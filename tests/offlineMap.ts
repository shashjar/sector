import { expect, test as base, type Page } from "@playwright/test";
import { BASEMAPS } from "../lib/basemaps";

// A synthetic black 256 × 256, 1-bit grayscale PNG.
const tile = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAQAAAAEAAQAAAAB0CZXLAAAAH0lEQVR4nO3BAQ0AAADCoPdPbQ43oAAAAAAAAAAAvg0hAAAB8Wch7gAAAABJRU5ErkJggg==",
  "base64",
);
const templates = new Set(Object.values(BASEMAPS).map(layer => layer.tiles));

type OfflineMap = {
  holdTiles(): { firstRequest: Promise<void>; release: () => void };
};

// Page mocks take precedence, including deliberate tile failures. Keep this
// context guard installed until teardown so even late requests stay local.
export const test = base.extend<{ offlineMap: OfflineMap }>({
  serviceWorkers: "block",
  offlineMap: [async ({ context, baseURL }, run) => {
    const local = baseURL && URL.parse(baseURL);
    if (!local || local.protocol !== "http:" || local.username || local.password
      || !["localhost", "127.0.0.1", "[::1]"].includes(local.hostname)) {
      throw new Error("Map tests require a local server.");
    }
    let blocked = 0;
    const tiles = Promise.withResolvers<void>();
    const first = Promise.withResolvers<void>();
    let hold = false;
    await context.routeWebSocket("**/*", socket => {
      blocked++;
      return socket.close();
    });
    await context.route("**/*", async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() === "GET" && url.origin === local.origin && !url.username && !url.password) {
        const path = url.pathname;
        if (path === "/api/transcribe") return route.fulfill({ json: { configured: false } });
        if (/^\/(?:_next\/static|data|fonts|worklets)\//.test(path)
          || ["/", "/practice", "/practice/ksql", "/favicon.ico", "/icon.png"].includes(path)) {
          return route.continue();
        }
      }
      const template = url.href.replace(/\/\d+\/\d+\/\d+$/, "/{z}/{y}/{x}");
      if (request.method() === "GET" && template !== url.href && templates.has(template)) {
        if (hold) {
          first.resolve();
          await tiles.promise;
        }
        return route.fulfill({ body: tile, contentType: "image/png", headers: { "Access-Control-Allow-Origin": "*" } });
      }
      blocked++;
      return route.abort();
    });
    try {
      await run({
        holdTiles() {
          hold = true;
          return { firstRequest: first.promise, release: tiles.resolve };
        },
      });
    } finally {
      tiles.resolve();
      expect(blocked, "Unmocked requests in offline map test").toBe(0);
    }
  }, { auto: true }],
});

// The contact count and directory load can precede map picking. Move the
// pointer until the map advertises an interactive hit, then click once.
// A retrying click can toggle a valid selection back off or trigger zoom.
export async function hoverMapTarget(page: Page, x: number, y: number) {
  const canvas = page.locator(".maplibregl-canvas");
  let offset = 0;
  await expect.poll(async () => {
    await page.mouse.move(x, y + offset);
    offset = 1 - offset;
    return canvas.evaluate((element, point) =>
      document.elementFromPoint(point.x, point.y) === element ? element.style.cursor : "covered", { x, y });
  }, { message: "Wait for the map marker to be selectable" }).toBe("pointer");
}

export async function selectMapTarget(page: Page, x: number, y: number) {
  await hoverMapTarget(page, x, y);
  await page.mouse.click(x, y);
}

export { expect };
