import { expect, test } from "@playwright/test";
import { simulatedReceiver } from "./clips";

test("consent applies to one local clip, not the receiver or later captures", async ({ page }) => {
  let uploads = 0;
  const matches: string[] = [];
  await page.route("**/api/ground", route => {
    matches.push(route.request().postDataJSON().candidates.airport);
    return route.fulfill({ json: { transmissions: [] } });
  });
  const capture = await simulatedReceiver(page, () => { uploads++; return "San Carlos Tower"; });
  const toggle = page.getByRole("switch", { name: "Transcribe" });
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await capture(2, 4);
  const requests = page.getByRole("button", { name: /Transcribe clip/ });
  const dialog = page.getByRole("dialog", { name: "One clip only" });
  await requests.last().click();
  await expect(dialog).toContainText("4.0 seconds");
  await page.setViewportSize({ width: 375, height: 640 });
  await expect(dialog).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(requests).toHaveCount(2);
  await page.setViewportSize({ width: 320, height: 560 });
  await page.getByRole("button", { name: /Transcript 2/ }).click();
  await requests.first().click();
  await expect(dialog).toBeInViewport({ ratio: 1 });
  await expect(dialog).toContainText("2.0 seconds");
  expect(uploads).toBe(0);
  await dialog.getByRole("button", { name: "Send this clip" }).click();
  await expect(page.getByText("San Carlos Tower", { exact: true })).toBeVisible();
  await expect(toggle).not.toBeChecked();
  await capture(3);
  await expect(requests).toHaveCount(2);
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(requests).toHaveCount(2);
  expect(uploads).toBe(1);
  expect(matches).toEqual(["KSQL"]);
});

test("retry a failed upload and then failed matching without another upload", async ({ page }) => {
  let matches = 0;
  let uploads = 0;
  await page.route("**/api/ground", route => ++matches === 1
    ? route.fulfill({ status: 502 }) : route.fulfill({ json: { transmissions: [] } }));
  const capture = await simulatedReceiver(page, () => "unused");
  await page.route("**/api/transcribe", route => ++uploads === 1
    ? route.fulfill({ status: 502 }) : route.fulfill({ json: { text: "Request taxi." } }));
  await capture(2);
  await page.getByRole("button", { name: /Retry transcription/ }).click();
  await page.getByRole("button", { name: "Send this clip" }).click();
  await page.getByRole("button", { name: /Retry matching/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Audio stays here");
  await dialog.getByRole("button", { name: "Send text only" }).click();
  await expect(page.getByText("No transmission identified")).toBeVisible();
  await expect(page.getByText("Request taxi.")).toBeVisible();
  expect([uploads, matches]).toEqual([2, 2]);
});

test("an evicted clip dismisses its consent dialog and cannot send its replacement", async ({ page }) => {
  let uploads = 0;
  const capture = await simulatedReceiver(page, () => { uploads++; return ""; });
  await page.getByRole("switch", { name: "Transcribe" }).click();
  await capture(4);
  const requests = page.getByRole("button", { name: /Transcribe clip/ });
  await requests.first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await capture(...Array(60).fill(1));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(requests).toHaveCount(60);
  expect(uploads).toBe(0);
});
