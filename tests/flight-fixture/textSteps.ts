import { expect, type Page } from "@playwright/test";
import { button } from "./localFlight";

// Use the public clock for the entire flow. No injected timers, commands,
// test-world state or guarantees about what the caller will receive.
export function stepPilot(page: Page, touch: boolean) {
  const b = (name: string) => button(page, name);
  const timer = page.getByRole("timer");
  const length = page.getByRole("combobox", { name: "Step length" });
  const log = page.getByRole("log", { name: "Latest Tower channel receipt" });
  const strip = page.getByRole("group", { name: "Leg assistance" });
  const hit = (name: string) => touch ? b(name).tap() : b(name).press("Enter");
  const number = async () => {
    const [minute, second] = (await timer.innerText()).split(":").map(Number);
    return Math.round((minute * 60 + second) * 20);
  };
  async function act(name: string) {
    const before = await number();
    await hit(name);
    await expect.poll(number).toBe(before + 1);
  }
  type Interval = 0.05 | 0.1 | 0.25 | 0.5 | 1 | 2 | 2.5 | 3 | 5 | 8 | 10 | 15 | 20 | 30 | 45 | 60;
  async function advance(...seconds: Interval[]) {
    for (const amount of seconds) {
      const before = await number();
      await length.selectOption({ label: amount + "s" });
      await hit("Advance");
      await expect(b("End step")).toHaveCount(0, { timeout: 24_000 });
      if (!await b("Advance").count()) return;
      await expect.poll(number).toBe(before + Math.round(amount * 20));
    }
  }
  async function until(pattern: RegExp, target = strip) {
    for (let i = 0; i < 25 && !pattern.test(await target.innerText()); i++) await advance(2);
    await expect(target).toContainText(pattern);
  }
  async function call(text: string, ...seconds: Interval[]) {
    await hit("Your call");
    const input = page.getByRole("textbox", { name: "Your call" });
    await input.fill(text);
    await act("Send and resume");
    await advance(...seconds);
  }
  const plan = "Check the weather, then call when I can give a position.";
  async function inbound() {
    await hit("Resume");
    await hit("Card");
    await act("Skip exercise");
    await hit("Plan return");
    await page.getByRole("textbox", { name: "Return plan" }).fill(plan);
    await act("Save plan and resume");
    await act("Begin return");
    await hit("Plan descent");
    await page.getByRole("textbox", { name: "Descent plan" }).fill("Monitor the descent and leave time to identify the runway.");
    await act("Save and resume");
    await act("Show position help");
    await act("Assist · Quarry");
  }
  async function weather() {
    await hit("Radio");
    const panel = page.locator("summary").filter({ hasText: /Audio & COM/ });
    if (touch) await panel.tap();
    else await panel.press("Enter");
    await hit("Edit COM 1 standby MHz");
    await page.getByRole("textbox", { name: "COM 1 standby MHz" }).fill("124.600");
    await act("Set and resume");
    await act("Transfer COM 1");
    const monitor = page.getByRole("checkbox", { name: "MON 1" });
    if (!await monitor.isChecked()) {
      const before = await number();
      if (touch) await monitor.tap();
      else await monitor.press("Space");
      await expect.poll(number).toBe(before + 1);
    }
    // Both the cockpit radio stack and the side editor must agree.
    await expect(page.getByLabel("COM 1 active MHz")).toHaveText(["124.600", "124.600"]);
    if (touch) await panel.tap();
    else await panel.press("Enter");
    await advance(60, 60, 45, 5);
    await until(/Fix aid · quarry/);
    const report = page.locator("details").filter({ hasText: "Last ATIS" });
    if (touch) await report.locator("summary").tap();
    else await report.locator("summary").press("Enter");
    await expect(report).toContainText(/information Alfa/i);
  }
  return { b, hit, act, timer, log, strip, number, call, advance, until, inbound, weather, plan };
}
