import { expect, test, type Page } from "@playwright/test";

async function tune(page: Page, field: string) {
  await page.getByRole("combobox").fill(field);
  await page.getByRole("option", { name: `Tune ${field} Tower` }).click();
  await expect(page.getByRole("contentinfo")).toContainText(field);
}

test("capture and replay survive map changes, retuning cancels an upload", async ({ page }) => {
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
    await upload.promise;
    await route.fulfill({ json: { text: "Old transmission" } });
  });

  await page.goto("/");
  const request = page.waitForRequest("**/api/transcribe");
  await tune(page, "KSQL");
  const clip = await request;
  expect(clip.postDataBuffer()?.subarray(0, 4).toString()).toBe("RIFF");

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
  await tune(page, "KSFO");
  await cancelled;
  upload.resolve();
  await expect(list).toBeHidden();
  await expect(page.getByText("Old transmission")).toHaveCount(0);
});
