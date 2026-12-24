import { expect, test as base, type Page } from "@playwright/test";

export async function isolated(page: Page, baseURL: string, fixtureOnly = false) {
  const failures: string[] = [];
  page.on("pageerror", error => failures.push(error.message));
  page.on("framenavigated", frame => {
    if (frame === page.mainFrame() && /[?#]/.test(frame.url())) failures.push("Unexpected URL state");
  });
  await page.route("**/*", route => {
    const request = route.request();
    const { origin, pathname } = new URL(request.url());
    // A same-origin request to the image optimizer can fetch a remote URL.
    const asset = pathname.startsWith("/_next/static/")
      && (!fixtureOnly || ["font", "stylesheet"].includes(request.resourceType()));
    const navigation = !fixtureOnly && ["/practice", "/practice/flight", "/favicon.ico", "/icon.png"].includes(pathname);
    if (origin === new URL(baseURL).origin && request.method() === "GET" && (asset || navigation)) {
      return route.continue();
    }
    failures.push(pathname);
    return route.abort();
  });
  await page.addInitScript(() => {
    function forbidden(): never {
      document.documentElement.dataset.privateOperation = "yes";
      throw new Error("Unexpected media or storage access");
    }
    Storage.prototype.setItem = forbidden;
    IDBFactory.prototype.open = forbidden;
    navigator.sendBeacon = forbidden;
    if (window.speechSynthesis) window.speechSynthesis.speak = forbidden;
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = forbidden;
    if (window.MediaRecorder) window.MediaRecorder = new Proxy(MediaRecorder, { construct: forbidden });
    if (window.AudioContext) window.AudioContext = new Proxy(AudioContext, { construct: forbidden });
  });
  return async () => {
    expect(failures).toEqual([]);
    await expect(page.locator('script[src*="analytics"], script[src*="insights"]')).toHaveCount(0);
    expect(await page.evaluate(() => [
      document.documentElement.dataset.privateOperation, localStorage.length, sessionStorage.length,
      location.search, location.hash,
    ])).toEqual([undefined, 0, 0, "", ""]);
  };
}

// Private component mounts supply their own synthetic document. Only the
// compiled styles and fonts may reach the local server from inside that page.
export const fixtureTest = base.extend({
  page: async ({ page, baseURL }, run) => {
    const clean = await isolated(page, baseURL!, true);
    await run(page);
    await clean();
  },
});
