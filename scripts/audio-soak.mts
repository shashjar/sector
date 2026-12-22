/** Opt-in synthetic Chrome run. Do not connect to any live receiver. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";

const minutes = Number(process.env.SOAK_MINUTES ?? 130);
assert(Number.isInteger(minutes) && minutes >= 1, "Use a positive whole number of minutes");
const fixture = await readFile(new URL("../tests/fixtures/tone.mp3", import.meta.url), "base64");
const url = process.env.SECTOR_URL ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL, args: ["--mute-audio"] });
try {
  const page = await browser.newPage({ serviceWorkers: "block" });
  const failures: string[] = [];
  page.on("pageerror", e => failures.push(e.name));
  await page.route("**/*", route => {
    const req = route.request();
    const target = new URL(req.url());
    if (target.origin !== new URL(url).origin) return route.fulfill({ status: 204 });
    if (req.method() === "POST") failures.push("unexpected POST");
    if (target.pathname.startsWith("/api/")) {
      return route.fulfill({ json: { configured: false, aircraft: [], fetchedAt: Date.now(), observations: [] } });
    }
    return route.continue();
  });
  await page.addInitScript(({ encoded, dropAfter }) => {
    const create = URL.createObjectURL;
    const revoke = URL.revokeObjectURL;
    const held = new Set<string>();
    let created = 0, revoked = 0, connections = 0;
    URL.createObjectURL = file => {
      const href = create(file);
      if (file instanceof Blob && file.type === "audio/wav") {
        held.add(href);
        created++;
      }
      return href;
    };
    URL.revokeObjectURL = href => {
      if (held.delete(href)) revoked++;
      revoke(href);
    };
    Object.assign(window, {
      audioStats: () => ({ created, revoked, connections, held: held.size, rows: document.querySelectorAll("aside li").length }),
    });
    const mp3 = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    const fetch = window.fetch.bind(window);
    window.fetch = (input, options) => {
      const href = input instanceof Request ? input.url : String(input);
      if (!href.startsWith("https://d.liveatc.net/")) return fetch(input, options);
      connections++;
      return Promise.resolve(new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(mp3.slice());
          let clips = 1;
          const timer = setInterval(() => {
            if (clips++ < dropAfter) controller.enqueue(mp3.slice());
            else {
              clearInterval(timer);
              controller.close();
            }
          }, 4700);
          options?.signal?.addEventListener("abort", () => clearInterval(timer), { once: true });
        },
      }), { headers: { "Content-Type": "audio/mpeg" } }));
    };
  }, { encoded: fixture, dropAfter: minutes < 10 ? 2 : 80 });
  const stats = () => page.evaluate(() => (window as typeof window & {
    audioStats(): { created: number; revoked: number; held: number; rows: number; connections: number };
  }).audioStats());
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await page.goto(url);
  const tune = async (id: string) => {
    await page.getByRole("combobox", { name: /Search airports/ }).fill(id);
    await page.getByRole("option", { name: "Tune " + id + " Tower" }).click();
    await page.getByRole("contentinfo").getByText("LIVE", { exact: true }).waitFor();
  };
  let field = "KSQL";
  await tune(field);
  const start = Date.now();
  for (let i = 0; i <= minutes; i++) {
    await page.waitForTimeout(Math.max(0, start + i * 60_000 - Date.now()));
    if (i % 10 === 0 || i === minutes) await cdp.send("HeapProfiler.collectGarbage");
    const { metrics } = await cdp.send("Performance.getMetrics");
    const heap = metrics.find(m => m.name === "JSHeapUsedSize")!;
    const sample = await stats();
    console.log({ minute: i, ...sample, heapMiB: Math.round(heap.value / 1048576) });
    assert(sample.held <= 60 && sample.rows <= 60);
    assert.deepEqual(failures, []);
    if (i === minutes) break;
    if (i > 0 && i % 45 === 0) {
      field = field === "KSQL" ? "KSFO" : "KSQL";
      await tune(field);
      assert((await stats()).held <= 1);
    }
    if (i % 10 === 5 || (minutes <= 5 && i === 0)) {
      await page.getByRole("button", { name: "Replay", exact: true }).last().click();
      await page.getByRole("list").getByRole("button", { name: "Stop", exact: true }).waitFor();
    }
  }
  const last = await stats();
  assert(last.connections >= 2 && last.created >= 2 && last.rows > 0);
  await tune(field === "KSQL" ? "KSFO" : "KSQL");
  await expect.poll(async () => (await stats()).revoked).toBeGreaterThanOrEqual(last.created);
  console.log("After final retune", await stats());
} finally {
  await browser.close();
}
