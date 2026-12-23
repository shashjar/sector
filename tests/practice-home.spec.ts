import { expect, test } from "@playwright/test";
import { simulatedReceiver } from "./clips";

test("desktop practice navigation works without tuning or contacting live services", async ({ page }) => {
  const requests: string[] = [];
  await page.route("https://tiles.arcgis.com/**", route => route.fulfill({ status: 204 }));
  await page.route(/\/api\/|liveatc\.net/, route => {
    requests.push(route.request().url());
    return route.abort();
  });
  await page.goto("/practice");
  const taxi = page.getByRole("region", { name: "Skills & review" }).getByRole("link", { name: /Taxi route/ });
  if (process.env.SECTOR_TAXI_PREVIEW === "1") {
    await taxi.click();
    await expect(page.getByRole("heading", { name: "Taxi route" })).toBeVisible();
    await page.getByRole("link", { name: /All practice/ }).click();
    await expect(page).toHaveURL("/practice#review");
    await expect(page.getByRole("heading", { name: "Skills & review" })).toBeInViewport();
  } else {
    await expect(page.locator('a[href="/practice/taxi"]')).toHaveCount(0);
  }
  for (const [name, title, section] of [
    ["Lesson planner", "Plan your next lesson"],
    ["Personal minimums", "Compare your minimums"],
    ["Readiness quiz", "Readiness quiz"],
    ["Walkaround practice", "Walkaround practice"],
    ["Avionics practice", "Avionics practice"],
    ["ATIS practice", "ATIS practice", "#radio"],
    ["Readback practice", "Readback practice", "#radio"],
    ["Traffic recall", "Traffic recall", "#radio"],
    ["Briefing practice", "Briefing practice"],
    ["Flight debrief", "Flight debrief"],
    ["Judgment scenarios", "Judgment scenarios"],
    ["Aircraft profiles", "Aircraft profiles"],
    ["Cockpit recall", "Know your panel"],
    ["Flow rehearsal", "Flow rehearsal"],
    ["Maneuver cards", "Maneuver cards"],
    ["Navigation log", "Navigation log"],
    ["Sectional route", "Sectional route practice"],
    ["Open simulation", "Fly the pattern"],
  ]) {
    await page.getByRole("link", { name: new RegExp(name) }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.getByRole("link", { name: /All practice|← Practice/ }).click();
    await expect(page).toHaveURL("/practice" + (section ?? ""));
    if (section) await expect(page.getByRole("heading", { name: "Radio & traffic" })).toBeInViewport();
  }
  await page.getByRole("link", { name: /KSQL kneeboard/ }).click();
  await expect(page.getByRole("button", { name: "Print / Save PDF" })).toBeVisible();
  expect(requests).toEqual([]);
});

test("phone menu explains the effect of leaving a receiver and links to practice", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await simulatedReceiver(page);
  await page.getByRole("button", { name: "Settings and guide" }).click();
  const practice = page.getByRole("link", { name: /Flight practice/ });
  await expect(practice).toContainText("Leaving stops audio");
  await practice.click();
  await expect(page.getByRole("heading", { name: "Flight practice" })).toBeInViewport();
  await expect(page.getByRole("link", { name: /Cockpit recall/ })).toBeVisible();
  await page.getByRole("link", { name: "Radio & traffic" }).click();
  await expect(page.getByRole("link", { name: /ATIS practice/ })).toBeInViewport();
  await page.getByRole("link", { name: "Skills & review" }).click();
  await expect(page.getByRole("link", { name: /Flight debrief/ })).toBeInViewport();
  expect(await page.locator("main").evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await page.getByRole("link", { name: /Live map/ }).click();
  await expect(page.getByText("No frequency tuned")).toBeVisible();
});

test("radio practice returns to the same section and reflows at twice the normal text size", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.fontSize = "200%"; });
  });
  await page.goto("/practice#radio");
  const overflow = () => page.locator("main, header > div, main > div, section, h3, label, button").evaluateAll(nodes =>
    nodes.filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => el.tagName + " " + el.textContent?.slice(0, 30)));
  for (const name of ["ATIS practice", "Readback practice", "Traffic recall"]) {
    await expect(page.getByRole("heading", { name: "Radio & traffic" })).toBeInViewport();
    expect(await overflow()).toEqual([]);
    await page.getByRole("link", { name: new RegExp(name) }).click();
    await expect(page.getByText("Simulation", { exact: true })).toBeInViewport();
    await expect(page.getByRole("heading", { name })).toBeVisible();
    expect(await overflow()).toEqual([]);
    await page.getByRole("link", { name: /All practice/ }).click();
    await expect(page).toHaveURL("/practice#radio");
  }
});
