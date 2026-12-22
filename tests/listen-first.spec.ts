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
