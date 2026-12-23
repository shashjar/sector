import { expect, test } from "@playwright/test";
import { simulatedReceiver } from "./clips";

test("listen first hides all transcript clues, reveals one clip, and never sends answers", async ({ page }) => {
  const heard = "Three two Lima hold short.";
  const turn = {
    speaker: "controller", match: "low_confidence", callsign: "N5432L", confidence: 0.48,
    original: heard, corrected: null, instructions: [], runwayUnverified: false,
  };
  await page.route("**/api/ground", route => route.fulfill({ json: { transmissions: [turn] } }));
  const sent: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST") sent.push(request.postData() ?? "");
  });
  const receive = await simulatedReceiver(page, () => heard);
  const panel = page.getByRole("complementary", { name: "Transmissions" });
  const mode = panel.getByRole("button", { name: "Listen first" });
  const search = panel.getByRole("button", { name: "Search transcript" });
  const reveal = panel.getByRole("button", { name: "Reveal text" });
  await receive(4, 5);
  await expect(panel.getByText(/Low confidence/)).toHaveCount(2);
  await search.click();
  await page.getByRole("searchbox").fill("Lima");
  await mode.click();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await expect(search).toHaveCount(0);
  await expect(reveal).toHaveCount(2);
  await expect(panel).not.toContainText("Lima");
  await expect(panel).not.toContainText("N5432L");
  await panel.getByRole("button", { name: "Replay", exact: true }).first().click();
  await expect(panel.getByRole("button", { name: "End selected clip" })).toBeVisible();
  await panel.getByRole("button", { name: "Write an answer" }).first().click();
  const response = page.getByLabel("What I heard");
  await response.fill("my private practice answer");
  await receive(2, 3, 4, 5, 6);
  await expect(reveal).toHaveCount(7);
  await expect(response).toBeFocused();
  await expect(response).toBeInViewport({ ratio: 1 });
  await reveal.first().click();
  await expect(panel.getByText(/Low confidence/)).toHaveCount(1);
  await expect(panel).toContainText(heard);
  await expect(panel).toContainText("AI transcripts can be wrong");
  await expect(response).toHaveValue("my private practice answer");
  await panel.getByRole("button", { name: "Hide text" }).click();
  await expect(panel).not.toContainText(heard);
  expect(sent.join(" ")).not.toContain("my private practice answer");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("my private practice answer");

  await page.setViewportSize({ width: 320, height: 600 });
  await page.getByRole("button", { name: /Transcript 7/ }).click();
  await panel.getByRole("button", { name: "Exit practice" }).click();
  await expect(response).toHaveCount(0);
  await expect(search).toBeVisible();
  await expect(panel.getByText(/Low confidence/)).toHaveCount(7);
  expect(await panel.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
});

test("replay-only listening exercises never initiate transcription", async ({ page }) => {
  let requests = 0;
  const receive = await simulatedReceiver(page, () => { requests++; return ""; });
  const mode = page.getByRole("button", { name: "Listen first" });
  await page.getByRole("switch", { name: "Transcribe" }).click();
  await mode.click();
  await receive(2);
  await page.getByRole("button", { name: "Write an answer" }).click();
  await page.getByLabel("What I heard").fill("my guess");
  await expect(page.getByRole("button", { name: "Reveal text" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Transcribe clip/ })).toBeVisible();
  await page.reload();
  await expect(mode).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("switch", { name: "Transcribe" })).not.toBeChecked();
  expect(requests).toBe(0);
});

test("compare a private copy with the original words and retry without transcript clues", async ({ page }) => {
  const raw = "Cessna two Lima, hold short runway three zero.";
  const edited = "Cessna corrected, hold short runway 30.";
  const turn = {
    speaker: "controller", match: "unmatched", callsign: null, confidence: 0,
    original: raw, corrected: edited, instructions: [], runwayUnverified: false,
  };
  await page.route("**/api/ground", route => route.fulfill({ json: { transmissions: [turn] } }));
  const sent: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST") sent.push(request.postData() ?? "");
  });
  const receive = await simulatedReceiver(page, () => raw);
  const panel = page.getByRole("complementary", { name: "Transmissions" });
  const action = (name: string) => panel.getByRole("button", { name, exact: true }).first();
  await action("Listen first").click();
  await receive(4);
  await action("Write an answer").click();
  const answer = page.getByLabel("What I heard");
  const copy = "cessna two lima hold short runway two PRIVATE";
  await answer.fill(copy);
  await expect(action("Compare words")).toHaveCount(0);
  await action("Reveal text").click();
  await action("Compare words").press("Enter");
  const comparison = panel.getByRole("group", { name: "Listening comparison" });
  await expect(comparison).toContainText(copy);
  await expect(comparison).toContainText(raw);
  await expect(comparison).not.toContainText("corrected");
  await expect(comparison.locator("mark")).toHaveText(["two", "PRIVATE", "three", "zero."]);
  await receive(5);
  await expect(comparison).toHaveCount(1);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole("button", { name: /Transcript 2/ }).click();
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await action("Hide text").click();
  await expect(comparison).toHaveCount(0);
  await expect(panel).not.toContainText("three zero");
  await expect(answer).toHaveValue(copy);
  await action("Reveal text").click();
  await action("Compare words").click();
  await action("Clear and retry").click();
  await expect(answer).toBeFocused();
  await expect(answer).toHaveValue("");
  await expect(panel).not.toContainText("corrected");
  await expect(panel.getByRole("button", { name: "Reveal text" })).toHaveCount(2);
  expect(sent.join(" ")).not.toContain("PRIVATE");
  expect(await page.evaluate(() => JSON.stringify([sessionStorage, localStorage]))).not.toContain("PRIVATE");
});

test("a long listening comparison keeps the clip warning and starts at the first words on a phone", async ({ page }) => {
  await page.route("**/api/ground", route => route.fulfill({ json: { transmissions: [] } }));
  const receive = await simulatedReceiver(page, () => "Tower runway three zero");
  await receive(3);
  await page.getByRole("button", { name: "Flag an error" }).click();
  await page.getByLabel("Transcript error").check();
  await page.getByRole("button", { name: "Save flag" }).click();
  await page.getByRole("button", { name: "Listen first" }).click();
  await page.setViewportSize({ width: 320, height: 600 });
  await page.getByRole("button", { name: /Transcript 1/ }).click();
  const warning = page.getByText(/Flagged · Transcript error/);
  await expect(warning).toHaveCount(0);
  await page.getByRole("button", { name: "Write an answer" }).click();
  await page.getByLabel("What I heard").fill("Tower ".repeat(83));
  await page.getByRole("button", { name: "Reveal text" }).click();
  await expect(warning).toBeVisible();
  await page.getByRole("button", { name: "Compare words" }).click();
  const comparison = page.getByRole("group", { name: "Listening comparison" });
  await expect(comparison).toBeFocused();
  await expect(warning).toBeInViewport();
  await expect(comparison.getByText("Original AI")).toBeInViewport();
  await page.getByRole("button", { name: "Edit answer" }).click();
  await expect(page.getByLabel("What I heard")).toBeFocused();
});
