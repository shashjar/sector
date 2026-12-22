import { expect, test, type Page } from "@playwright/test";

async function tune(page: Page, field: string, position = "Tower") {
  await page.getByRole("combobox", { name: /Search airports/ }).fill(field);
  await page.getByRole("option", { name: `Tune ${field} ${position}`, exact: true }).click();
  await expect(page.getByRole("contentinfo")).toContainText(field);
}

test("capture and replay survive map changes, retuning cancels an upload", async ({ page }) => {
  // WebKit doesn't expose Blob request bodies through Playwright's network
  // events. Inspect the outgoing WAV at fetch without changing the payload.
  await page.addInitScript(() => {
    const fetch = window.fetch;
    window.fetch = function (input, init) {
      if (input === "/api/transcribe" && init?.method === "POST" && init.body instanceof Blob) {
        void init.body.slice(0, 4).text().then(signature => {
          document.documentElement.dataset.wavSignature = signature;
        });
      }
      return fetch(input, init);
    };
  });
  // Synthetic tone + silence, through the real MP3 decoder and segmenter.
  // An exhausted stream reconnects. Only the first connection has audio.
  let connections = 0;
  await page.route("https://d.liveatc.net/**", (route) =>
    ++connections === 1
      ? route.fulfill({ path: "tests/fixtures/tone.mp3", contentType: "audio/mpeg" })
      : route.fulfill({ status: 404 }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.route("**/api/ground", (route) => route.abort());
  const upload = Promise.withResolvers<void>();
  await page.route("**/api/transcribe", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { configured: true } });
    await upload.promise;
    await route.fulfill({ json: { text: "Old transmission" } });
  });

  await page.goto("/");
  await expect(page.getByRole("switch", { name: "Transcribe" })).toBeChecked();
  const request = page.waitForRequest((req) => req.method() === "POST" && req.url().endsWith("/api/transcribe"));
  await tune(page, "KSQL");
  const clip = await request;
  await expect(page.locator("html")).toHaveAttribute("data-wav-signature", "RIFF");

  for (const name of ["Sectional", "Street", "Satellite"]) {
    const option = page.getByRole("radio", { name });
    await option.click();
    await expect(option).toBeChecked();
    await expect(page.getByRole("contentinfo")).toContainText("KSQL");
  }
  const list = page.getByRole("list");
  await list.getByRole("button", { name: "Replay" }).click();
  await expect(list.getByRole("button", { name: "Stop" })).toBeVisible();
  await expect(list.getByRole("button", { name: "Replay" })).toBeVisible();
  await expect(list).toContainText("Transcribing");

  const cancelled = page.waitForEvent("requestfailed", (request) => request === clip);
  await tune(page, "KSFO", "Tower + Ground + Delivery");
  await cancelled;
  upload.resolve();
  await expect(list).toBeHidden();
  await expect(page.getByText("Old transmission")).toHaveCount(0);
});

test("replay-only fallback keeps clips local until an explicit retry", async ({ page }) => {
  const mounts = new Set<string>();
  await page.route("https://d.liveatc.net/**", (route) => {
    const mount = new URL(route.request().url()).pathname;
    if (mounts.has(mount)) return route.fulfill({ status: 404 });
    mounts.add(mount);
    return route.fulfill({ path: "tests/fixtures/tone.mp3", contentType: "audio/mpeg" });
  });
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));

  let configured = false;
  let uploads = 0;
  await page.route("**/api/transcribe", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { configured } });
    uploads++;
    return route.fulfill({ status: 429, json: { error: "internal provider details" } });
  });

  await page.goto("/");
  const toggle = page.getByRole("switch", { name: "Transcribe" });
  await expect(page.getByText(/AI Gateway is not configured/)).toBeVisible();
  await expect(toggle).not.toBeChecked();
  await tune(page, "KSQL");
  const replay = page.getByRole("button", { name: "Replay", exact: true });
  await expect(replay).toBeVisible();
  expect(uploads).toBe(0);

  configured = true;
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(replay).toBeVisible();
  expect(uploads).toBe(0);
  await tune(page, "KSFO", "Tower + Ground + Delivery");
  await expect(page.getByText(/Transcription rate limit reached/)).toBeVisible();
  await expect(toggle).not.toBeChecked();
  await expect(page.getByText("internal provider details")).toHaveCount(0);
  expect(uploads).toBe(1);

  await tune(page, "KATL");
  await expect(replay).toBeVisible();
  await replay.click();
  await expect(page.getByRole("list").getByRole("button", { name: "Stop" })).toBeVisible();
  expect(uploads).toBe(1);
});

test("a dropped stream reconnects and captures another playable clip without retuning", async ({ page }) => {
  let connections = 0;
  const second = Promise.withResolvers<void>();
  await page.route("https://d.liveatc.net/**", async route => {
    const attempt = ++connections;
    if (attempt > 2) return route.fulfill({ status: 404 });
    if (attempt === 2) await second.promise;
    return route.fulfill({ path: "tests/fixtures/tone.mp3", contentType: "audio/mpeg" });
  });
  await page.route("**/api/transcribe", route => route.fulfill({ json: { configured: false } }));
  await page.route("**/api/wx?*", route => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", route =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.goto("/");
  await tune(page, "KSQL");
  const list = page.getByRole("list");
  const replay = list.getByRole("button", { name: "Replay", exact: true });
  await expect(replay).toHaveCount(1, { timeout: 10000 });
  await expect.poll(() => connections).toBe(2);
  second.resolve();
  await expect(replay).toHaveCount(2, { timeout: 10000 });
  await replay.last().click();
  await expect(list.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
  await expect(replay).toHaveCount(2);
  await expect(page.getByRole("contentinfo")).toContainText("KSQL");
});
