import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const region = (page: Page, name: string) => page.getByRole("region", { name });
const feedback = (page: Page) => page.getByRole("textbox", { name: "Instructor feedback" });
const flags = (page: Page) => page.getByRole("checkbox", { name: "Flag missing context" });
const slider = (page: Page) => page.getByRole("slider");
const load = (page: Page, data: string | Buffer, name = "private.gpx") => page.locator('input[type="file"]').setInputFiles({
  name, mimeType: "application/gpx+xml", buffer: Buffer.from(data),
});

const gpx = (body: string) => `<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" creator="test" version="1.1">${body}</gpx>`;
const track = `<trk>
  <trkseg>
    <trkpt lat="0" lon="0"><ele>304.8</ele><time>2024-02-29T15:30:00+05:30</time></trkpt>
    <trkpt lat="0" lon="0.01"><time>2024-02-29T10:00:10Z</time></trkpt>
    <trkpt lat="0" lon="0.09"><time>2024-02-29T10:01:20Z</time></trkpt>
  </trkseg>
  <trkseg>
    <trkpt lat="0.01" lon="0.1"><time>2024-02-29T10:01:30Z</time></trkpt>
    <trkpt lat="0.00" lon="0.11"><fix>none</fix></trkpt>
    <trkpt lat="0" lon="0.12"><time>2024-02-29T10:01:50Z</time></trkpt>
    <trkpt lat="0" lon="0.13"><time>2024-02-29T10:02:00Z</time></trkpt>
  </trkseg>
</trk>`;
const plan = `<rte>
  <rtept lat="0" lon="0"><name>Start &amp; ramp</name></rtept>
  <rtept lat="0" lon="0.13"><name>&lt;Destination&gt;</name></rtept>
</rte>`;

const unexpected = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page, baseURL }) => {
  const issues: string[] = [];
  unexpected.set(page, issues);
  page.on("pageerror", (error) => issues.push(error.message));
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== new URL(baseURL!).origin || url.pathname.startsWith("/api/") || request.method() !== "GET") {
      issues.push(request.method() + " " + url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/practice/debrief");
  await expect(button(page, "Choose GPX track")).toBeVisible();
});
test.afterEach(({ page }) => expect(unexpected.get(page)).toEqual([]));

test.describe("starting a debrief on a phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 640 }, reducedMotion: "reduce" });

  async function choose(page: Page, name: string, xml: string) {
    const opening = page.waitForEvent("filechooser");
    await button(page, name).press("Enter");
    await (await opening).setFiles({ name: "synthetic.gpx", mimeType: "application/gpx+xml", buffer: Buffer.from(xml) });
  }

  for (const size of [100, 200]) {
    test(`show the example and full comparison first at ${size}% text, then leave the point in view`, async ({ page }) => {
      const main = page.getByRole("main");
      await page.evaluate(async scale => {
        document.documentElement.style.fontSize = scale + "%";
        await document.fonts.ready;
      }, size);
      await button(page, "Try example").scrollIntoViewIfNeeded();
      expect(await main.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
      await button(page, "Try example").tap();
      const title = page.getByRole("heading", { name: "Synthetic example" });
      await expect(title).toBeInViewport({ ratio: 0.99 });
      await expect(title).toBeFocused();
      await expect(page.getByText("Review only")).toBeInViewport({ ratio: 0.99 });
      const chart = region(page, "Track comparison");
      for (const field of ["Connected", "9.22 NM", "Plan", "8.81 NM", "Gaps", "1"]) {
        await expect(chart.locator("dl").getByText(field, { exact: true })).toBeInViewport({ ratio: 0.99 });
      }
      await expect(chart.getByRole("img")).toBeInViewport({ ratio: 0.99 });
      expect(await main.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);

      await slider(page).evaluate(el => el.scrollIntoView({ block: "center" }));
      await slider(page).press("Home");
      const scroll = await main.evaluate(el => el.scrollTop);
      expect(scroll).toBeGreaterThan(0);
      await page.keyboard.press("ArrowRight");
      await expect(slider(page)).toHaveValue("2");
      expect(await main.evaluate(el => el.scrollTop)).toBe(scroll);
      await button(page, "Next →").tap();
      await expect(slider(page)).toHaveValue("3");
      await expect(button(page, "Next →")).toBeInViewport();
      page.once("dialog", dialog => dialog.accept());
      await button(page, "Start over").tap();
      await expect(page.getByRole("heading", { name: "Flight debrief" })).toBeInViewport();
      await expect(page.getByRole("heading", { name: "Flight debrief" })).toBeFocused();
    });
  }

  test("open a local recording and retry rejected files from the keyboard", async ({ page }) => {
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await choose(page, "Choose GPX track", gpx(plan));
    const warning = page.getByRole("main").getByRole("alert");
    await expect(warning).toContainText("one recorded track");
    await expect(warning).toBeInViewport({ ratio: 0.99 });
    await expect(button(page, "Choose GPX track")).toBeFocused();
    await choose(page, "Choose GPX track", gpx(track + plan));
    const title = page.getByRole("heading", { name: "Your recording" });
    await expect(title).toBeInViewport({ ratio: 0.99 });
    await expect(title).toBeFocused();
    await expect(region(page, "Track comparison").locator("dl")).toBeInViewport({ ratio: 0.99 });
    await page.keyboard.press("Tab");
    await expect(button(page, "Replace GPX plan")).toBeFocused();
    await choose(page, "Replace GPX plan", gpx(track));
    await expect(warning).toContainText("previous plan is still shown");
    await expect(warning).toBeInViewport({ ratio: 0.99 });
    await expect(button(page, "Replace GPX plan")).toBeFocused();
    await choose(page, "Replace GPX plan", gpx(plan));
    await expect(warning).toHaveCount(0);
    await expect(button(page, "Replace GPX plan")).toBeFocused();
  });

  test("a plan finishing during feedback keeps the current point and editor in view", async ({ page }) => {
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await load(page, gpx(track));
    await expect(button(page, "Add GPX plan")).toBeVisible();
    await page.evaluate(() => {
      // Hold one local read open until focus has moved to the feedback.
      const read = File.prototype.arrayBuffer;
      File.prototype.arrayBuffer = async function () {
        File.prototype.arrayBuffer = read;
        await new Promise<void>(resolve => window.addEventListener("finish-plan", () => resolve(), { once: true }));
        return read.call(this);
      };
    });
    let opened = 0;
    page.on("filechooser", () => { opened++; });
    await choose(page, "Add GPX plan", gpx(plan));
    await expect(button(page, "Add GPX plan")).toBeDisabled();
    await expect(button(page, "Add GPX plan")).toBeFocused();
    await page.keyboard.press("Enter");
    await slider(page).press("End");
    await feedback(page).tap();
    await page.setViewportSize({ width: 320, height: 380 });
    await feedback(page).fill("Review the gap");
    await expect(feedback(page)).toBeInViewport({ ratio: 0.99 });
    await page.evaluate(() => window.dispatchEvent(new Event("finish-plan")));
    await expect(button(page, "Replace GPX plan")).toBeVisible();
    await expect(slider(page)).toHaveValue("6");
    await expect(feedback(page)).toHaveValue("Review the gap");
    await expect(feedback(page)).toBeFocused();
    await expect(feedback(page)).toBeInViewport({ ratio: 0.99 });
    expect(opened).toBe(1);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Space");
    await expect(flags(page)).toBeChecked();
    await expect(flags(page)).toBeInViewport({ ratio: 0.99 });
  });

  test("large text keeps paged gap controls and the chosen point reachable", async ({ page }) => {
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await load(page, gpx('<trk><trkseg>' + '<trkpt lat="5" lon="2"/>'.repeat(10) + '</trkseg></trk>'));
    await button(page, "Gaps (9)").tap();
    await button(page, "Next").tap();
    expect(await page.getByRole("main").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await button(page, "Before gap at point 10").tap();
    await expect(slider(page)).toBeFocused();
    await expect(slider(page)).toHaveValue("9");
    await expect(slider(page)).toBeInViewport({ ratio: 0.99 });
  });
});

test("compares an embedded GPX route, keeps file order and only counts connected samples", async ({ page }) => {
  await load(page, gpx(plan + track));
  const chart = region(page, "Track comparison");
  const details = region(page, "Point details");
  await expect(chart).toContainText("1.20 NM");
  await expect(chart).toContainText("7.81 NM");
  await expect(chart).toContainText("1 sample with no GPS fix omitted");
  await expect(page.getByRole("img")).toHaveAccessibleName(/6 samples, 3 gaps and 1 planned leg/);
  await expect(details).toContainText("Start & ramp → <Destination>");
  await expect(details).toContainText("1,000 ft");
  await expect(details).toContainText("2024-02-29 10:00:00 UTC");
  await expect(details).toContainText("090°T");
  await slider(page).press("ArrowRight");
  await expect(details).toContainText("Gap after · 70 s");
  await button(page, "Gaps (3)").click();
  const timeline = region(page, "Debrief timeline");
  await expect(timeline).toContainText("70 s between samples");
  await expect(timeline).toContainText("New track segment");
  await expect(timeline).toContainText("GPS fix missing");
  await button(page, "Before gap at point 4").click();
  await expect(slider(page)).toBeFocused();
  await expect(slider(page)).toHaveValue("3");
  await button(page, "After gap at point 4").click();
  await expect(slider(page)).toHaveValue("4");
  await expect(details).toContainText("0.60 NM from this leg");
  await expect(details).toContainText("Gap before · New track segment");
  await slider(page).press("End");
  await expect(slider(page)).toHaveValue("6");
  await expect(button(page, "Next →")).toBeDisabled();
});

test("separate plan imports preserve feedback, context flags and a prior plan on failure", async ({ page }) => {
  const extensions = '<extensions><foreign xmlns="urn:example"><trkpt lat="55" lon="4"/></foreign></extensions>';
  await load(page, gpx(track + extensions).replace("GPX/1/1", "GPX/1/0").replace('version="1.1"', 'version="1.0"'));
  await expect(button(page, "Add GPX plan")).toBeVisible();
  await slider(page).press("End");
  await feedback(page).fill("Discuss my private checkpoint.");
  await flags(page).check();
  await load(page, gpx(plan));
  await expect(button(page, "Replace GPX plan")).toBeVisible();
  await expect(region(page, "Point details")).toContainText("Start & ramp");
  await load(page, gpx(track));
  await expect(page.getByRole("main").getByRole("alert")).toContainText("previous plan is still shown");
  await expect(region(page, "Point details")).toContainText("Start & ramp");
  await button(page, "Remove plan").click();
  await expect(button(page, "Add GPX plan")).toBeVisible();
  await expect(region(page, "Point details")).not.toContainText("Start & ramp");
  await expect(feedback(page)).toHaveValue("Discuss my private checkpoint.");
  await slider(page).press("Home");
  await expect(feedback(page)).toHaveValue("");
  await expect(flags(page)).not.toBeChecked();
  await flags(page).check();
  const entries = region(page, "Debrief timeline").getByRole("listitem");
  await expect(entries).toHaveCount(2);
  await expect(entries.first()).toContainText("Point 1");
  await expect(entries.last()).toContainText("Point 6");
  await entries.last().getByRole("button").click();
  await expect(feedback(page)).toHaveValue("Discuss my private checkpoint.");
  await expect(flags(page)).toBeChecked();
  const download = page.waitForEvent("download");
  await button(page, "Download notes").click();
  const result = await download;
  expect(result.suggestedFilename()).toBe("sector-debrief.txt");
  const text = await readFile(await result.path(), "utf-8");
  expect(text).toContain("Point 6 · 2024-02-29 10:02:00 UTC");
  expect(text).toContain("Context missing\nDiscuss my private checkpoint.");
  expect(text).toContain("Recording gap before this point · New track segment");
  expect(text).not.toMatch(/private\.gpx|Destination/);
  const state = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href]));
  expect(state).not.toMatch(/private|checkpoint|Destination|flighttrack/i);
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: /All practice/ }).click();
  await expect(feedback(page)).toHaveValue("Discuss my private checkpoint.");
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Clear note").click();
  await expect(flags(page)).not.toBeChecked();
  await expect(entries).toHaveCount(1);
  await page.reload();
  await expect(button(page, "Choose GPX track")).toBeVisible();
  await expect(slider(page)).toHaveCount(0);
});

test("unusable and malformed inputs do not leave partial state or contact external services", async ({ page }) => {
  await load(page, gpx(track), "track.xml");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Choose a .gpx file");
  const cases: [string | Buffer, RegExp][] = [
    ["", /empty/],
    [Buffer.alloc(5 * 1024 * 1024 + 1), /over 5 MiB/],
    [Buffer.from([0xff, 0xfe]), /UTF-8/],
    ['<!DOCTYPE gpx SYSTEM "https://example.test/external">' + gpx(track), /plain GPX/],
    ['<?xml-stylesheet href="https://example.test/url"?>' + gpx(track), /plain GPX/],
    ["<gpx>", /parse GPX/],
    [gpx(track + track), /one recorded track/],
    [gpx(plan), /one recorded track/],
    [gpx('<trk><trkseg><trkpt lat="0" lon="0"/></trkseg></trk>'), /at least two/],
    [gpx(track.replace('lat="0"', 'lat="91"')), /out of range/],
    [gpx(track.replace('lon="0"', 'lon=""')), /decimal number/],
    [gpx(track.replace("+05:30", "")), /Invalid timestamp/],
    [gpx(track.replace("<ele>304.8</ele>", "<ele>12</ele><ele>14</ele>")), /one plain GPX ele/],
    [gpx(plan + plan + track), /one planned GPX route/],
    [gpx('<rte>' + '<rtept lat="0" lon="0"/>'.repeat(201) + '</rte>' + track), /2 to 200/],
    [gpx('<trk><trkseg>' + '<trkpt lat="0" lon="0"/>'.repeat(20001) + '</trkseg></trk>'), /exceeds 20,000/],
  ];
  for (const [xml, message] of cases) {
    await load(page, xml);
    await expect(page.getByRole("main").getByRole("alert")).toContainText(message);
    await expect(slider(page)).toHaveCount(0);
  }
  await load(page, gpx(track));
  await expect(slider(page)).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});

test("all-untimed files show unknown distance, paged gaps and no invented clock", async ({ page }) => {
  await load(page, gpx('<trk><trkseg>' + '<trkpt lat="5" lon="2"/>'.repeat(10) + '</trkseg></trk>'));
  await expect(region(page, "Track comparison")).toContainText("Unknown");
  await expect(region(page, "Point details")).toContainText("Time unavailable");
  await button(page, "Gaps (9)").click();
  const timeline = region(page, "Debrief timeline");
  await expect(timeline.getByRole("listitem")).toHaveCount(6);
  await button(page, "Next").click();
  await expect(timeline.getByRole("listitem")).toHaveCount(3);
  await button(page, "After gap at point 10").click();
  await expect(slider(page)).toHaveValue("10");
});

test.describe("small touch screens", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 } });
  test("touch selects the nearest sample, keeps notes separate and permits a cancellable restart", async ({ page }) => {
    await button(page, "Try example").tap();
    await expect(page.getByRole("heading", { name: "Synthetic example" })).toBeVisible();
    await feedback(page).fill("A".repeat(1200));
    await flags(page).check();
    await page.getByRole("img").tap({ position: { x: 18, y: 121 } });
    await expect(slider(page)).toHaveValue("1");
    await expect(feedback(page)).toHaveValue("");
    await expect(flags(page)).not.toBeChecked();
    for (const [width, height] of [[320, 568], [667, 320], [1024, 700]]) {
      await page.setViewportSize({ width, height });
      expect(await page.getByRole("main").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await button(page, "Next →").tap();
      await expect(button(page, "← Previous")).toBeInViewport();
    }
    page.once("dialog", (dialog) => dialog.dismiss());
    await button(page, "Start over").tap();
    await expect(button(page, "Notes (1)")).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await button(page, "Start over").tap();
    await expect(button(page, "Choose GPX track")).toBeVisible();
    await expect(feedback(page)).toHaveCount(0);
  });
});
