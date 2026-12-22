import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const input = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const display = (page: Page, name: string) => page.getByRole("status", { name, exact: true });
const press = async (page: Page, ...names: string[]) => {
  for (const name of names) await button(page, name).click();
};
const code = (page: Page, digits: string) => press(page, ...digits.split("").map(n => "Code digit " + n));

async function start(page: Page) {
  const requests: string[] = [];
  await page.route(/\/api\/|liveatc\.net|aviationweather\.gov/, route => {
    requests.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 503 });
  });
  page.on("pageerror", error => requests.push(error.message));
  await page.addInitScript(() => {
    // Observe locally generated tones, without recording any audio.
    const play = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (time) {
      document.body.dataset.tones = (document.body.dataset.tones || "") + this.frequency.value + " ";
      play.call(this, time);
    };
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {
      document.body.dataset.micAccess = "requested";
      throw new Error("No microphone");
    };
  });
  await page.goto("/practice/avionics");
  await expect(page.getByRole("heading", { name: "Avionics practice" })).toBeVisible();
  await expect(page.getByRole("link", { name: /All practice/ })).toHaveAttribute("href", "/practice");
  await expect(page.getByText("Simulation", { exact: true })).toBeVisible();
  return async () => {
    expect(await page.evaluate(() => document.body.dataset.micAccess)).toBeUndefined();
    expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith("sector.practice.")))).toEqual([]);
    expect(requests).toEqual([]);
  };
}

test("guided checks distinguish standby from active and recheck previous instruments", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 850 });
  const verify = await start(page);
  const guide = page.getByRole("region", { name: "Guided exercise" });
  await press(page, "Check step");
  await expect(guide).toContainText("standby should read 122.450");
  await press(page, "Show hint");
  await expect(guide).toContainText("amber field");
  await press(page, "Increase COM 1 MHz", "Increase COM 1 kHz", "Increase COM 1 kHz", "Check step");
  await expect(guide).toContainText("Step 2");
  await expect(guide).not.toContainText("amber field");
  await press(page, "Swap COM 1", "MIC 1", "MON 2", "Check step");
  await expect(guide).toContainText("Step 3");
  await code(page, "4632");
  await press(page, "Check step");
  await expect(guide).toContainText("Select ALT");
  await press(page, "ALT", "Check step");
  await expect(guide).toContainText("Step 4");
  await press(page, "HOME", "LAKE", "FIELD", "Check step");
  await expect(guide).toContainText("GPS draft");
  await press(page, "Load route", "Check step");
  await expect(guide).toContainText("Step 5");
  await page.getByRole("combobox", { name: "Insert position" }).selectOption("2");
  await press(page, "RIDGE");
  await expect(display(page, "Loaded route")).toHaveText("HOME → LAKE → FIELD");
  await press(page, "Apply amendment", "Check step");
  await expect(guide).toContainText("Step 6");
  await expect(display(page, "Loaded route")).toHaveText("HOME → LAKE → RIDGE → FIELD");
  await press(page, "Increase COM 2 kHz", "Swap COM 2", "MIC 2", "MON 1", "Code digit 7", "Check step");
  await expect(guide).toContainText("partial code");
  await press(page, "Cancel code entry", "Check step");
  await expect(guide).toContainText("Exercise complete");
  await press(page, "Swap COM 2");
  await expect(guide).toContainText("Step 6");
  await press(page, "Swap COM 2", "Check step", "Repeat exercise");
  await expect(guide).toContainText("Step 1");
  await expect(display(page, "Loaded route")).toHaveText("No route loaded");
  await verify();
});

test("radio entries, dials, microphone routing and local tones work independently", async ({ page }) => {
  await page.setViewportSize({ width: 1152, height: 800 });
  const verify = await start(page);
  await press(page, "Free practice");
  const standby = input(page, "COM 2 standby");
  const active = display(page, "COM 2 active");
  await standby.fill("122.455");
  await expect(button(page, "Swap COM 2")).toBeDisabled();
  await expect(standby).toHaveAccessibleDescription(/0.025/);
  await expect(active).toHaveText("119.850");
  await standby.fill("136975");
  await press(page, "Swap COM 2");
  await expect(standby).toHaveValue("119.850");
  await expect(active).toHaveText("136.975");
  await press(page, "Swap COM 2", "Increase COM 2 kHz", "Increase COM 2 MHz");
  await expect(standby).toHaveValue("118.000");
  await standby.fill("123.45");
  await standby.press("Enter");
  await expect(standby).toHaveValue("123.450");
  const routing = display(page, "Headset routing");
  await expect(routing).toHaveText("COM 2 119.850");
  await press(page, "Test tones");
  await expect(page.locator("body")).toHaveAttribute("data-tones", "660 ");
  await press(page, "MON 2", "MIC 1", "Test tones");
  await expect(page.locator("body")).toHaveAttribute("data-tones", "660 440 660 ");
  await expect(routing).toHaveText("COM 1 121.700 + COM 2 119.850");
  await press(page, "MON 2");
  await expect(routing).toHaveText("COM 1 121.700");
  await page.getByRole("slider", { name: "Headset volume" }).press("Home");
  await expect(routing).toHaveText("Muted");
  await expect(button(page, "Test tones")).toBeDisabled();
  await press(page, "Guided");
  await expect(standby).toHaveValue("123.450");
  await verify();
});

test("a narrow phone can change instruments, edit a partial code, load and revert an amendment", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const verify = await start(page);
  const fits = async () => {
    const size = await page.evaluate(() => ({
      width: document.querySelector("main > div")!.scrollWidth,
      height: document.documentElement.scrollHeight,
    }));
    expect(size.width).toBeLessThanOrEqual(320);
    expect(size.height).toBeLessThanOrEqual(640);
  };
  await fits();
  await input(page, "COM 1 standby").fill("122.45");
  await press(page, "Check step", "Swap COM 1", "MIC 1", "MON 2", "Check step");
  await expect(button(page, "Transponder")).toHaveAttribute("aria-pressed", "true");
  const xpdr = display(page, "Transponder display");
  await code(page, "07");
  await press(page, "Clear last digit");
  await expect(xpdr).toHaveText("0–––");
  await expect(page.getByText(/Current 1200/)).toBeVisible();
  await code(page, "156");
  await expect(xpdr).toHaveText("0156");
  await code(page, "7600");
  await expect(page.getByText(/Special code range/)).toBeVisible();
  await button(page, "ALT").click();
  await expect(button(page, "ALT")).toBeFocused();
  await page.keyboard.type("894632");
  await expect(xpdr).toHaveText("4632");
  await expect(page.getByText(/Special code range/)).toHaveCount(0);
  await press(page, "Check step");
  await expect(button(page, "GPS")).toHaveAttribute("aria-pressed", "true");
  await press(page, "HOME", "FIELD");
  const id = input(page, "Waypoint identifier");
  await id.fill("1??");
  await expect(button(page, "Load route")).toBeDisabled();
  await expect(id).toHaveAttribute("aria-invalid", "true");
  await page.getByRole("combobox", { name: "Insert position" }).selectOption("1");
  await id.fill("lake");
  await id.press("Enter");
  await press(page, "Load route", "Check step", "FIELD");
  await expect(button(page, "Apply amendment")).toBeDisabled();
  await expect(page.getByText(/adjacent duplicates/)).toBeVisible();
  await press(page, "Revert draft", "RIDGE", "Move RIDGE up", "Remove LAKE", "Revert draft");
  await expect(page.getByRole("list", { name: "Draft waypoints" })).not.toContainText("RIDGE");
  await press(page, "RIDGE", "Move RIDGE up", "Apply amendment");
  await fits();
  await press(page, "Reset");
  await page.keyboard.press("Escape");
  await expect(display(page, "Loaded route")).toHaveText("HOME → LAKE → RIDGE → FIELD");
  await press(page, "Reset", "Reset panel", "GPS");
  await expect(display(page, "Loaded route")).toHaveText("No route loaded");
  await page.getByText("Trainer limits and references").click();
  await expect(page.getByRole("link", { name: /FAA AIM/ })).toHaveCount(2);
  await verify();
});
