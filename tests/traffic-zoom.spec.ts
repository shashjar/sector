import { expect, test } from "@playwright/test";

test.use({ hasTouch: true, viewport: { width: 320, height: 580 } });

test.beforeEach(async ({ page, baseURL }) => {
  await page.route("**/*", route => {
    const { origin, pathname } = new URL(route.request().url());
    return origin === new URL(baseURL!).origin && !pathname.startsWith("/api/") && route.request().method() === "GET"
      ? route.continue() : route.abort();
  });
  await page.goto("/practice/traffic");
});

test("a keyboard user can continue by ear through new rounds without seeing the answers", async ({ page, browserName }) => {
  // macOS WebKit uses Option-Tab to include buttons in keyboard navigation.
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  async function press(...names: string[]) {
    for (const name of names) await button(name).press("Enter");
  }

  await press("Next call", "Freeze and place", "West", "Southeast", "Compare", "Try by ear");
  await press("Show text", "Next call", "Show text", "Freeze and place", "West", "Southeast", "Compare");
  await press("Replay calls", "Review");
  for (const count of [3, 5]) {
    await expect(button("Next by ear")).toBeInViewport();
    await button("Next by ear").press("Space");
    await expect(page.getByRole("heading", { name: "Call 1 of " + count })).toBeFocused();
    await page.keyboard.press(tab);
    await expect(button("Play call")).toBeFocused();
    await page.keyboard.press(tab);
    await expect(button("Show text")).toBeFocused();
    await page.keyboard.press(tab);
    await expect(button("Switch to map")).toBeFocused();
    await expect(button("Switch to map")).toBeInViewport();
    for (let i = 1; i <= count; i++) {
      await expect(page.getByRole("img")).toHaveAccessibleName("Fictional field, north up");
      await expect(page.getByRole("main")).not.toContainText(/Kite|Heron|Swift/);
      await expect(page.locator("blockquote")).toHaveCount(0);
      await press("Show text", i === count ? "Freeze and place" : "Next call");
    }
    await press("Unsure", "Unsure");
    if (count === 5) await press("Unsure");
    await press("Compare");
  }
  await press("Start over");
  await expect(page.getByRole("img")).toHaveAccessibleName("Last reports, Kite West");
  await expect(page.locator("blockquote")).toContainText("over the lake");
});

test("traffic recall reflows at 200% text, including three guesses in one direction", async ({ page }) => {
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });

  async function tap(...names: string[]) {
    for (const name of names) await page.getByRole("button", { name, exact: true }).tap();
  }

  async function checkLayout() {
    const pane = page.locator("main > div");
    expect(await pane.evaluate(el => el.scrollWidth <= el.clientWidth && window.scrollY === 0)).toBe(true);
    const issues = await pane.getByRole("button").evaluateAll(buttons => {
      const issues: string[] = [];
      for (const [i, button] of buttons.entries()) {
        const a = button.getBoundingClientRect();
        if (button.scrollWidth > button.clientWidth + 1) issues.push("Overflow in " + button.textContent);
        for (const other of buttons.slice(i + 1)) {
          const b = other.getBoundingClientRect();
          if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) {
            issues.push(button.textContent + " overlaps " + other.textContent);
          }
        }
      }
      return issues;
    });
    expect(issues).toEqual([]);
  }

  await expect(page.getByText("Kite · West")).toBeVisible();
  await checkLayout();
  await tap("Next call", "Freeze and place", "West", "West");
  await checkLayout();
  await tap("Compare", "Try by ear");
  await expect(page.getByRole("main")).not.toContainText(/Kite|Heron/);
  await tap("Show text", "Next call", "Show text", "Freeze and place", "Unsure", "Unsure", "Compare");
  await checkLayout();
  await tap("Next by ear", "Show text", "Next call");
  await checkLayout();
  await tap("Switch to map");
  await expect(page.getByRole("heading", { name: "Call 2 of 3" })).toBeFocused();
  await expect(page.getByRole("img")).toHaveAccessibleName("Last reports, Swift North, Kite East");
  await tap("Next call", "Freeze and place", "North", "East", "Compare");
  await tap("Next round", "Next call", "Next call", "Next call", "Next call", "Freeze and place");
  await tap("Northwest", "Northwest", "Northwest");
  await expect(page.getByRole("button", { name: /^(Heron|Swift|Kite) Northwest$/ })).toHaveCount(3);
  for (const width of [375, 768, 1280, 320]) {
    await page.setViewportSize({ width, height: 580 });
    await checkLayout();
  }
  await tap("Compare");
  await expect(page.getByRole("row", { name: "Kite Northwest West Call 5" })).toBeVisible();
  await checkLayout();
  await tap("Replay calls", "Next call", "Review", "Start over");
  await expect(page.getByRole("heading", { name: "Call 1 of 2" })).toBeFocused();
});
