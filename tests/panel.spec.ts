import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const board = (page: Page) => button(page, "Cockpit photo");
const label = (page: Page) => page.getByLabel("Control or instrument", { exact: true });

async function point(page: Page, x: number, y: number) {
  const bounds = (await board(page).boundingBox())!;
  await board(page).click({ position: { x: bounds.width * x, y: bounds.height * y } });
}

async function photo(page: Page, type = "image/png", width = 960) {
  // Generate the fixture entirely in the test browser. No real photos.
  const encoded = await page.evaluate(({ mime, width }) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = width / 2;
    const context = canvas.getContext("2d")!;
    context.scale(width / 960, width / 960);
    context.fillStyle = "#112233";
    context.fillRect(0, 0, 960, 480);
    context.fillStyle = "#6688aa";
    for (const x of [240, 720]) context.fillRect(x - 40, 200, 80, 80);
    return canvas.toDataURL(mime).split(",")[1];
  }, { mime: type, width });
  await page.locator('input[type="file"]').setInputFiles({
    name: "private-photo." + (type === "image/png" ? "png" : "jpg"),
    mimeType: type, buffer: Buffer.from(encoded, "base64"),
  });
  await expect(board(page)).toBeVisible();
}

const forbidden = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page, baseURL }) => {
  const blocked: string[] = [];
  forbidden.set(page, blocked);
  page.on("pageerror", error => blocked.push(error.message));
  await page.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== "GET" || url.origin !== new URL(baseURL!).origin || url.pathname.startsWith("/api/")) {
      blocked.push(request.method() + " " + url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/practice/panel");
});

test.afterEach(({ page }) => {
  expect(forbidden.get(page)).toEqual([]);
});

test.describe("large-text cockpit controls", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 640 }, reducedMotion: "reduce" });

  test.beforeEach(async ({ page }) => {
    await page.evaluate(async () => {
      document.documentElement.style.fontSize = "200%";
      await document.fonts.ready;
    });
    expect(await page.evaluate(() => window.innerWidth)).toBe(320);
  });

  test("study all six controls on a tablet and zoom without losing the center", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await button(page, "Try example").tap();
    const picture = board(page);
    await expect(picture).toBeInViewport({ ratio: 0.99 });
    const fit = (await picture.boundingBox())!;
    expect(fit.width).toBeGreaterThan(600);
    expect(fit.width / fit.height).toBeCloseTo(2);
    for (const [x, y, name] of [
      [400, 174, "Horizon display"], [654, 174, "Right dial"], [916, 157, "Radio screen"],
      [450, 414, "Blue switch"], [974, 414, "Right radio knob"], [146, 174, "Left dial"],
    ] as const) {
      await picture.tap({ position: { x: fit.width * x / 1080, y: fit.height * y / 540 } });
      await expect(page.getByRole("heading", { level: 2, name: new RegExp(name) })).toBeInViewport();
    }
    await picture.focus();
    for (let i = 0; i < 2; i++) await page.keyboard.press("Shift+ArrowRight");
    for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowUp");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: /Right dial/ })).toBeInViewport();
    await expect(picture).toBeFocused();

    const center = () => picture.evaluate(photo => {
      const image = photo.getBoundingClientRect();
      const frame = photo.parentElement!.getBoundingClientRect();
      return {
        x: (frame.x + frame.width / 2 - image.x) / image.width,
        y: (frame.y + frame.height / 2 - image.y) / image.height,
      };
    });
    for (const [control, factor] of [["Zoom in", 2], ["Zoom in", 4], ["Zoom out", 2], ["Fit photo", 1]] as const) {
      if (factor === 4) {
        await picture.evaluate(el => el.parentElement!.scrollBy(-100, 36));
        expect((await center()).x).toBeLessThan(0.45);
      }
      const before = factor === 1 ? { x: 0.5, y: 0.5 } : await center();
      await button(page, control).tap();
      await expect(button(page, "Fit photo")).toHaveText(factor === 1 ? "Fit" : factor + "×");
      await expect(button(page, "Fit photo")).toBeInViewport({ ratio: 0.99 });
      const after = await center();
      expect(Math.abs(after.x - before.x) * fit.width * factor).toBeLessThan(2);
      expect(Math.abs(after.y - before.y) * fit.height * factor).toBeLessThan(2);
      expect((await picture.boundingBox())!.width).toBeCloseTo(fit.width * factor, 0);
    }
  });

  test("keep each hidden-label prompt with the photo on a narrow or short phone", async ({ page }) => {
    await button(page, "Try example").tap();
    await expect(button(page, "Practice")).toBeInViewport({ ratio: 0.99 });
    await page.getByRole("button", { name: /Right radio knob/ }).press("Enter");
    await expect(page.getByRole("heading", { name: /Right radio knob/ })).toBeInViewport();
    await expect(page.locator(":focus")).toBeInViewport({ ratio: 0.99 });
    await button(page, "Practice with labels hidden").tap();
    const picture = board(page);
    const target = page.getByRole("heading", { level: 2 });
    const reveal = async (width: number) => {
      await expect(target).toBeInViewport({ ratio: 0.99 });
      await expect(picture).toBeInViewport({ ratio: 0.99 });
      expect((await picture.boundingBox())!.width).toBeGreaterThan(width / 2);
      await expect(picture).toHaveText("");
      await expect(page.getByRole("region", { name: "Panel markers" })).toHaveCount(0);
      await expect(page.getByText(/Amber ring/)).toHaveCount(0);
      expect(await page.getByRole("main").evaluate(el => el.clientWidth === el.scrollWidth)).toBe(true);
      const name = await target.innerText();
      await button(page, "Zoom in").tap();
      await expect(button(page, "Fit photo")).toHaveText("2×");
      await expect(button(page, "Fit photo")).toBeInViewport({ ratio: 0.99 });
      await expect(target).toHaveText(name);
      await expect(picture).toHaveText("");
      await button(page, "Fit photo").tap();
      await button(page, "Reveal target").tap();
      await expect(page.getByText("Target revealed")).toBeInViewport();
      await expect(button(page, "Next target")).toBeInViewport({ ratio: 0.99 });
      await expect(picture).toBeInViewport({ ratio: 0.99 });
      return name;
    };
    const first = await reveal(320);
    await page.setViewportSize({ width: 568, height: 300 });
    await button(page, "Next target").tap();
    await expect(target).not.toHaveText(first);
    await reveal(568);
  });

  test("edit by keyboard and save from a short phone viewport without sideways scrolling", async ({ page }) => {
    await photo(page);
    await board(page).press("Enter");
    await label(page).tap();
    await page.setViewportSize({ width: 320, height: 380 });
    await page.keyboard.type("Test gauge");
    await expect(label(page)).toBeInViewport({ ratio: 0.99 });
    await page.keyboard.press("Tab");
    await expect(button(page, "small")).toBeFocused();
    await page.keyboard.press("Space");
    expect(await page.getByRole("main").evaluate(el => el.clientWidth === el.scrollWidth)).toBe(true);
    await button(page, "Add marker").press("Enter");
    await button(page, "Study").press("Enter");
    await expect(board(page)).toBeFocused();
    await expect(page.getByRole("heading", { name: /Test gauge/ })).toBeInViewport();
    await page.setViewportSize({ width: 320, height: 640 });
    await button(page, "Save on device").tap();
    await expect(page.getByLabel("Panel name")).toBeFocused();
    await page.setViewportSize({ width: 320, height: 380 });
    await page.keyboard.type("Test panel");
    await expect(page.getByLabel("Panel name")).toBeInViewport({ ratio: 0.99 });
    expect(await page.getByRole("dialog").evaluate(el => el.clientWidth === el.scrollWidth)).toBe(true);
    await button(page, "Save panel").tap();
    await expect(page.getByText(/Saved in this browser/)).toBeVisible();
    await button(page, "Practice").press("Enter");
    await board(page).press("Enter");
    await expect(page.getByText("Found it")).toBeInViewport();
    await button(page, "See results").press("Enter");
    await expect(page.getByText("Found 1 of 1")).toBeInViewport();
  });
});

test("reject a false photo, edit and study two markers, then practice with missed-only review", async ({ page }) => {
  await page.locator('input[type="file"]').setInputFiles({
    name: "fake.png", mimeType: "image/png", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" />'),
  });
  await expect(page.getByRole("main").getByRole("alert")).toContainText("JPEG or PNG");
  await photo(page);
  await expect(button(page, "Practice")).toBeDisabled();
  await point(page, 0.25, 0.5);
  await label(page).fill("Left dial");
  await button(page, "Add marker").click();
  await point(page, 0.75, 0.5);
  await label(page).fill("left dial");
  await expect(button(page, "Add marker")).toBeDisabled();
  await label(page).fill("Right dial");
  await label(page).press("Enter");
  await button(page, "Study").click();
  await expect(page.getByRole("heading", { name: /2 \/ 2.*Right dial/ })).toBeVisible();
  await button(page, "Previous").click();
  await expect(page.getByRole("heading", { name: /1 \/ 2.*Left dial/ })).toBeVisible();
  await button(page, "Practice with labels hidden").click();
  const target = page.getByRole("heading", { level: 2 });
  const first = await target.innerText();
  const second = first === "Left dial" ? "Right dial" : "Left dial";
  await expect(page.getByText(second)).toHaveCount(0);
  await point(page, first === "Left dial" ? 0.25 : 0.75, 0.5);
  await expect(page.getByText("Found it")).toBeVisible();
  await button(page, "Next target").click();
  await expect(target).toHaveText(second);
  await button(page, "Reveal target").click();
  await button(page, "See results").click();
  await expect(page.getByRole("heading", { name: "Found 1 of 2" })).toBeVisible();
  await button(page, "Retry missed").click();
  await expect(target).toHaveText(second);
  await point(page, 0.1, 0.1);
  await expect(page.getByText("Outside the target")).toBeVisible();
  await button(page, "See results").click();
  await expect(page.getByText("Found 0 of 1")).toBeVisible();
  expect(await page.evaluate(async () => (await indexedDB.databases()).map(db => db.name))).not.toContain("sector-panel-practice");
});

test("save normalized copies only on request, update markers, reopen, and remove local panels", async ({ page }) => {
  await photo(page, "image/jpeg", 3000);
  await point(page, 0.25, 0.5);
  await label(page).fill("Gauge");
  await button(page, "Add marker").click();
  const save = async (name: string) => {
    await button(page, "Save on device").click();
    await page.getByLabel("Panel name").fill(name);
    await button(page, "Save panel").click();
  };
  await save("Trainer");
  await expect(page.getByText(/Saved in this browser/)).toBeVisible();
  const stored = await page.evaluate(async () => {
    const record = await new Promise<{ bytes: ArrayBuffer }>((resolve, reject) => {
      const db = indexedDB.open("sector-panel-practice");
      db.onerror = () => reject(db.error);
      db.onsuccess = () => {
        const get = db.result.transaction("panels").objectStore("panels").get("Trainer");
        get.onsuccess = () => resolve(get.result);
        get.onerror = () => reject(get.error);
        db.result.close();
      };
    });
    const copy = await createImageBitmap(new Blob([record.bytes], { type: "image/jpeg" }));
    return { width: copy.width, jpeg: new DataView(record.bytes).getUint16(0), keys: Object.keys(record).sort() };
  });
  expect(stored).toEqual({ width: 2560, jpeg: 0xffd8, keys: ["bytes", "markers"] });
  await page.reload();
  await button(page, "Trainer").click();
  await expect(page.getByRole("heading", { name: /1 \/ 1.*Gauge/ })).toBeVisible();
  await button(page, "Edit").click();
  await point(page, 0.25, 0.5);
  await label(page).fill("Altimeter");
  await button(page, "Update marker").click();
  await button(page, "Save changes").click();
  await button(page, "Save panel").click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await button(page, "← All panels").click();
  await button(page, "Trainer").click();
  await expect(page.getByRole("heading", { name: /Altimeter/ })).toBeVisible();
  await button(page, "← All panels").click();
  await button(page, "Try example").click();
  await save("Trainer");
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("taken");
  await page.getByLabel("Panel name").fill("Example");
  await button(page, "Save panel").click();
  await button(page, "← All panels").click();
  page.once("dialog", dialog => dialog.accept());
  await button(page, "Remove Trainer").click();
  await expect(button(page, "Trainer")).toHaveCount(0);
  await button(page, "Try example").click();
  await save("Second");
  await button(page, "← All panels").click();
  page.once("dialog", dialog => dialog.accept());
  await button(page, "Remove all").click();
  await expect(page.getByRole("region", { name: "Saved panels" })).toHaveCount(0);
  await page.reload();
  await expect(button(page, "Try example")).toBeVisible();
  await expect(page.getByRole("region", { name: "Saved panels" })).toHaveCount(0);
});

test("use the keyboard, zoom and reveal on small screens when device storage is unavailable", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
  await photo(page);
  await board(page).focus();
  for (let i = 0; i < 5; i++) await board(page).press("Shift+ArrowRight");
  await board(page).press("Enter");
  await label(page).fill("Instrument");
  await label(page).press("Enter");
  await button(page, "Save on device").click();
  await page.getByLabel("Panel name").fill("Local");
  await button(page, "Save panel").click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("storage permissions");
  await button(page, "Cancel").click();
  await button(page, "Practice").click();
  await button(page, "Zoom in").click();
  await expect(button(page, "Fit photo")).toHaveText("2×");
  for (let i = 0; i < 5; i++) await board(page).press("Shift+ArrowRight");
  await board(page).press("Enter");
  await expect(page.getByText("Found it")).toBeVisible();
  await button(page, "See results").click();
  await page.setViewportSize({ width: 667, height: 320 });
  await button(page, "Practice all").click();
  await button(page, "Reveal target").click();
  await expect(board(page)).toBeInViewport({ ratio: 0.99 });
  await expect(button(page, "See results")).toBeInViewport({ ratio: 0.99 });
  expect(await page.locator("main").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});
