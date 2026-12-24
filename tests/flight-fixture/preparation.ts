import { expect, test, type Page } from "@playwright/test";
import { isolated } from "./isolation";
import { manualFrames } from "./manualFrames";

export const capture = (p: Page, name: string) => p.screenshot({ path: test.info().outputPath(name + ".png") });
export const early = {
  Field: "Alder Bend", Information: "Alfa", "Time UTC": "1800Z", Wind: "Calm", "Visibility SM": "10",
  Sky: "Clear", "Altimeter inHg": "29.92", Runway: "27", Notice: "Birds near river",
};

export async function enter(page: Page, baseURL: string, trial: string, touch = false, textOnly = false, guided = false) {
  const clean = await isolated(page, baseURL);
  page.setDefaultTimeout(18_000);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const hit = (name: string) => touch ? button(name).tap() : button(name).press("Enter");
  const text = (name: string) => page.getByRole("textbox", { name, exact: true });
  await page.goto("/practice/flight");
  if (touch) await page.getByRole("group", { name: "Choose a lesson" }).getByText("Arrival prep").tap();
  else await page.getByRole("radio", { name: "Arrival prep" }).press("Space");
  await page.getByRole("combobox", { name: "Cruise", exact: true }).selectOption(trial);
  if (guided) await page.getByRole("combobox", { name: "Coaching" }).selectOption("guided");
  await capture(page, "brief");
  await hit("Enter simulation");
  const timer = page.getByRole("timer");
  const deck = page.getByRole("region", { name: "Trainer A cockpit", exact: true });
  const scan = page.getByRole("region", { name: "Flight controls", exact: true }).last();
  const log = page.getByRole("log", { name: "Last heard by channel" });
  await expect(timer).toHaveText("00:00");
  if (textOnly) await expect(deck).toContainText("3D view unavailable", { timeout: 45_000 });
  else await expect(deck.locator("canvas").first()).toBeVisible({ timeout: 45_000 });
  await expect(scan).toContainText("3000");
  await capture(page, "seat");
  const advance = await manualFrames(page);
  let tick = 0;
  const until = async (next: number) => {
    expect(next).toBeGreaterThan(tick);
    await advance((next - tick) * 50);
    tick = next;
  };
  const act = async (name: string) => { await hit(name); await until(tick + 1); };
  const monitor = async () => {
    const box = page.getByRole("checkbox", { name: "MON 2" });
    if (touch) await box.tap();
    else await box.press("Space");
    await until(tick + 1);
  };
  const call = async (words: string) => {
    await hit("Your call");
    await expect(text("Your call")).toBeFocused();
    await text("Your call").fill(words);
    await act("Send and resume");
  };
  const fill = async (values: Record<string, string>) => {
    for (const [name, value] of Object.entries(values)) await text(name).fill(value);
  };
  const setup = async () => {
    if (touch) await hit("Radio");
    await hit("Edit COM 1 standby MHz");
    await text("COM 1 standby MHz").fill("119.850");
    await act("Set and resume");
    await act("Increase COM 2 kHz");
    await act("Transfer COM 2");
    await expect(page.getByRole("region", { name: "Simulated COM radios" }).getByLabel("COM 2 active MHz")).toHaveText("124.600");
    await expect(page.getByRole("region", { name: "Simulated COM radios" }).getByLabel("COM 1 active MHz")).toHaveText("122.450");
  };
  const restore = async (next: number, clock: string) => {
    await expect(timer).toHaveText(clock);
    tick = next;
  };
  return { restore, hit, button, act, text, timer, scan, log, until, monitor, call, fill, setup, advance, clean };
}
