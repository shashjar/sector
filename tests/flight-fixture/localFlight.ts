import { expect, test, type Page } from "@playwright/test";
import { isolated } from "./isolation";
import { manualFrames } from "./manualFrames";

export const ready = "Alder Bend Tower, Skyhawk 734KT, holding short of Runway 27 at Bravo, ready for departure, request west departure.";
export const go = "Runway 27, cleared for takeoff, N734KT.";
export const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
export const capture = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(name + ".png") });

// In text fallback the cockpit stack and the kneeboard can both show
// the same transfer key. These pilots use the kneeboard radio controls.
export const comRadios = (page: Page) => page.getByRole("region", { name: "Simulated COM radios", exact: true });
export function kneeboardButton(page: Page, name: string) {
  return name === "Transfer COM 1" || name === "Transfer COM 2"
    ? comRadios(page).getByRole("button", { name, exact: true })
    : button(page, name);
}

export async function enter(page: Page, baseURL: string, trial = "normal", touch = false) {
  const clean = await isolated(page, baseURL);
  page.setDefaultTimeout(18_000);
  const b = (name: string) => button(page, name);
  const hit = (name: string) => touch ? b(name).tap() : b(name).press("Enter");
  await page.goto("/practice/flight");
  await expect(page.getByRole("radio", { name: "First call" })).toBeChecked();
  if (touch) await page.getByRole("group", { name: "Choose a lesson" }).getByText("Local flight", { exact: true }).tap();
  else await page.getByRole("radio", { name: "Local flight" }).press("Space");
  await page.getByRole("combobox", { name: "Departure" }).selectOption(trial);
  await capture(page, "brief");
  await hit("Enter simulation");
  await expect(b("Continue to Tower")).toBeEnabled({ timeout: 45_000 });
  const timer = page.getByRole("timer");
  await expect(timer).toHaveText("07:50");
  await expect(b("Resume")).toBeEnabled();
  await hit("Continue to Tower");
  await expect(b("Resume")).toBeEnabled();
  return atTower(page, clean, touch);
}

export async function atTower(page: Page, clean: () => Promise<void>, touch = false,
  clock?: Awaited<ReturnType<typeof manualFrames>>) {
  const b = (name: string) => kneeboardButton(page, name);
  const hit = (name: string) => touch ? b(name).tap() : b(name).press("Enter");
  const timer = page.getByRole("timer");
  const controls = page.getByRole("region", { name: "Flight controls", exact: true }).last();
  const deck = page.getByRole("region", { name: "Trainer A cockpit" });
  await expect(controls).toContainText("69.8");
  await expect(deck.locator("canvas").first()).toBeVisible({ timeout: 45_000 });
  await capture(page, "hold");
  const advance = clock ?? await manualFrames(page);
  const act = async (name: string, ms = 50) => { await hit(name); await advance(ms); };
  const log = page.getByRole("log", { name: "Latest Tower channel receipt" });
  const call = async (text: string, ms = 10_000) => {
    await hit("Your call");
    const input = page.getByRole("textbox", { name: "Your call" });
    await expect(input).toBeFocused();
    await input.fill(text);
    await act("Send and resume", ms);
  };
  const tune = async () => {
    if (touch) await hit("Radio");
    const summary = page.locator("summary").filter({ hasText: /Audio & COM/ });
    await summary.press("Enter");
    await act("Transfer COM 2");
    await page.getByRole("radio", { name: "MIC 2", exact: true }).press("Space");
    await advance(50);
    await expect(summary).toContainText("TX 119.850");
    await summary.press("Enter");
  };
  const align = async (wait = 50) => {
    await act("Throttle 30%", 8000);
    await act("Throttle 10%", 11_550);
    await expect(controls).toContainText("20.1");
    await act("Left to W", 10_000);
    await hit("Throttle idle");
    await controls.getByRole("button", { name: "Brake", exact: true }).focus();
    await page.keyboard.down("b");
    await advance(2500);
    await page.keyboard.up("b");
    await advance(wait);
  };
  return { b, controls, deck, align, advance, act, log, hit, call, tune, clean, timer };
}
