import { expect } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

test.beforeEach(async ({ page }) => {
  await mountFlight(page, "tests/flight-fixture/com.tsx");
});

test("keyboard transfer, retune during reception and manual recovery on Tower", async ({ page }) => {
  const standby = page.getByLabel("COM 1 standby MHz");
  const active = page.getByLabel("COM 1 active MHz");
  const exchange = page.getByLabel("Exchange");
  const press = (name: string) => page.getByRole("button", { name }).press("Enter");
  const call = async (text: string) => {
    const field = page.getByLabel("Pilot call");
    await field.fill(text);
    await field.press("Enter");
  };
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "MIC 1" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByLabel("COM 2 routing")).toHaveText("TX · RX");
  await page.keyboard.press("ArrowLeft");
  await press("Begin Ground call");
  await standby.fill("119.8501");
  await expect(page.getByRole("button", { name: "Transfer COM 1" })).toBeDisabled();
  await standby.press("Escape");
  await expect(standby).toHaveValue("121.400");
  await standby.fill("119.85");
  await standby.press("Enter");
  await expect(standby).toHaveValue("119.850");
  await expect(active).toHaveText("121.700");
  await press("Transfer COM 1");
  await press("Transfer COM 1");
  await press("Finish Ground call");
  await expect(exchange).toHaveText("Missed call");
  await expect(page.getByText(/contact Tower/)).toHaveCount(0);

  await press("Begin Ground call");
  await press("Finish Ground call");
  await expect(exchange).toHaveText("Skyhawk 734KT, contact Tower 119.85.");
  await call("Contact Tower 119.85, Skyhawk 734KT");
  await expect(exchange).toHaveText("acknowledged");
  const checkIn = "Alder Bend Tower, N734KT holding short of 27.";
  await call(checkIn);
  await expect(exchange).toHaveText("No response");
  await page.getByRole("button", { name: "Transfer COM 1" }).focus();
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(active).toHaveText("119.850");
  await call(checkIn);
  await expect(exchange).toHaveText("checked-in");
});

test.describe("small phone", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 600 } });

  test("prepares destination weather with TX preserved, loses power and discards an unfinished entry", async ({ page }) => {
    const tap = (name: string) => page.getByRole("button", { name }).tap();
    const stack = page.getByRole("region", { name: "Simulated COM radios" });
    const standby = page.getByLabel("COM 2 standby MHz");
    await expect(stack).toBeInViewport({ ratio: 1 });
    await expect(stack.getByText("MON 2", { exact: true })).toHaveCSS("white-space", "nowrap");
    await tap("Cruise setup");
    await tap("Increase COM 2 kHz");
    await expect(standby).toHaveValue("124.600");
    await tap("Transfer COM 2");
    await expect(page.getByLabel("COM 2 routing")).toHaveText("RX off");
    await page.getByText("MON 2", { exact: true }).tap();
    await expect(page.getByLabel("COM 2 routing")).toHaveText("RX");
    await expect(page.getByLabel("COM 2 active MHz")).toHaveText("124.600");
    await expect(page.getByLabel("COM 1 routing")).toHaveText("TX · RX");
    await expect(page.getByLabel("COM 1 active MHz")).toHaveText("122.450");
    await standby.tap();
    await standby.fill("121.");
    await tap("Toggle power");
    await expect(page.getByText("COM 1 and 2 off No transmit or receive")).toBeVisible();
    await expect(standby).toHaveCount(0);
    await expect(stack.getByRole("checkbox")).toHaveCount(0);
    await tap("Toggle power");
    await expect(standby).toHaveValue("119.850");
    await expect(stack.getByRole("checkbox", { name: "MON 2" })).toBeChecked();
    await expect(page.getByLabel("COM 2 routing")).toHaveText("RX");
    for (const size of ["100%", "200%"]) {
      await page.addStyleTag({ content: "html { font-size: " + size + "; }" });
      expect(await stack.locator("*:visible").evaluateAll(nodes => nodes.filter(node =>
        node.clientWidth && node.scrollWidth > node.clientWidth + 1).map(node => node.tagName))).toEqual([]);
      expect(await stack.locator("button, label, summary").evaluateAll(nodes => nodes.every(node =>
        node.getBoundingClientRect().height >= 44 && node.getBoundingClientRect().width >= 44))).toBe(true);
    }
  });
});
