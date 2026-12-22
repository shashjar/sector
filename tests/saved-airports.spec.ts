import { expect, test, type Page } from "@playwright/test";

async function visit(page: Page) {
  const requests: string[] = [];
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { configured: false } }));
  await page.route("https://d.liveatc.net/**", (route) => {
    requests.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 404 });
  });
  await page.goto("/");
  const input = page.getByRole("combobox", { name: /Search airports/ });
  await input.fill("KSQL");
  await input.press("Enter");
  await page.getByRole("button", { name: "Add KSQL to favorites" }).click();
  await expect(page.getByRole("button", { name: "Remove KSQL from favorites" })).toHaveAttribute("aria-pressed", "true");
  return { input, requests };
}

test("favorites survive reloading, support keyboard selection and can be removed without listening", async ({ page }) => {
  const { input, requests } = await visit(page);
  await page.reload();
  await input.click();
  await input.press("Tab");
  await expect(page.getByRole("button", { name: "Receivers", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Favorites", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(input).toBeFocused();
  await input.press("ArrowDown");
  await expect(page.getByRole("option", { name: /^Show KSQL/ })).toHaveAttribute("aria-selected", "true");
  await input.press("Enter");
  await page.getByRole("button", { name: "Remove KSQL from favorites" }).click();
  await input.click();
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(page.getByText(/Select the star/)).toBeVisible();
  await input.fill("KSFO");
  await expect(page.getByRole("option", { name: /^Show KSFO/ })).toBeVisible();
  await input.press("Escape");
  await expect(page.getByRole("listbox")).toBeHidden();
  expect(requests).toHaveLength(0);
});

test("recent choices fit on phones, never autoplay and clear independently", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const { input, requests } = await visit(page);
  for (const choice of ["KSFO Ground", "KSQL Tower", "KSFO Ground"]) {
    await input.fill(choice.slice(0, 4));
    await page.getByRole("option", { name: "Tune " + choice, exact: true }).click();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  }
  const before = requests.length;
  await page.reload();
  const recent = page.getByRole("button", { name: "Recent", exact: true });
  await input.click();
  await recent.click();
  const choices = page.getByRole("listbox").getByRole("option");
  await expect(choices).toHaveCount(2);
  await expect(choices.first()).toHaveAccessibleName("Tune KSFO Ground");
  await expect(choices.last()).toHaveAccessibleName("Tune KSQL Tower");
  await expect(choices.last()).toBeInViewport();
  expect(await page.getByRole("listbox").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await input.press("Enter");
  await expect(recent).toHaveAttribute("aria-pressed", "true");
  expect(requests).toHaveLength(before);
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  expect(requests.length).toBeGreaterThan(before);
  expect(requests.at(-1)).toContain("ksfo_gnd");
  await input.click();
  await recent.click();
  await page.getByRole("button", { name: "Clear history" }).click();
  await expect(page.getByText(/last six receivers/)).toBeVisible();
  await page.reload();
  await input.click();
  await recent.click();
  await expect(choices).toHaveCount(0);
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(page.getByRole("option", { name: /^Show KSQL/ })).toBeVisible();
});

test.describe("touch browsing", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 } });

  test("browse button opens saved airports without requesting the keyboard", async ({ page }) => {
    const { input, requests } = await visit(page);
    await page.getByRole("button", { name: "Browse receivers" }).tap();
    await page.getByRole("button", { name: "Favorites", exact: true }).tap();
    await expect(input).not.toBeFocused();
    await page.getByRole("option", { name: /^Show KSQL/ }).tap();
    await expect(page.getByRole("region", { name: "KSQL airport details" })).toBeVisible();
    expect(requests).toHaveLength(0);
  });
});
