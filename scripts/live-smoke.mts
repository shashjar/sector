/** Opt-in only. Keep real receiver and provider requests out of test discovery. */
import { chromium, type Page } from "@playwright/test";
import { catalog } from "../lib/receiverCatalog.ts";

const url = process.env.SECTOR_URL ?? "https://sector-sandy.vercel.app";

// Playwright exceptions can contain page content, URLs or request details.
// Report only our own diagnostics, even on failure.
class CheckFailure extends Error {}

async function check(label: string, run: () => Promise<string | void>) {
  try {
    const summary = await run();
    if (summary) console.log(`PASS  ${label} · ${summary}`);
  } catch (error) {
    const reason = error instanceof CheckFailure ? error.message : "expected UI unavailable or timed out";
    console.error(`FAIL  ${label} · ${reason}`);
    process.exitCode = 1;
  }
}

async function weather(page: Page) {
  await page.getByRole("combobox").fill("KSFO");
  await page.getByRole("option", { name: /^Show KSFO,/ }).click().catch(() => {
    throw new CheckFailure("airport unavailable in search");
  });
  await page.getByRole("button", { name: /^Weather report for/ }).filter({ hasText: "KSFO" }).click().catch(() => {
    throw new CheckFailure("no report for the selected airport");
  });
  const report = page.getByRole("region", { name: "KSFO weather report" });
  const stamp = await report.locator("time").first().getAttribute("datetime");
  await page.getByRole("button", { name: "Close weather report" }).click();
  const ageMinutes = (Date.now() - Date.parse(stamp ?? "")) / 60_000;
  if (!Number.isFinite(ageMinutes) || ageMinutes < 0 || ageMinutes > 75) {
    throw new CheckFailure("report missing, stale or dated in the future");
  }
  return `${Math.floor(ageMinutes)} min old`;
}

async function traffic(page: Page) {
  // The map excludes expired positions from its count, and replaces the
  // label with a warning when a fetch fails or is rate limited.
  const contacts = page.getByText(/^[1-9]\d* contacts?$/i);
  await contacts.waitFor().catch(async () => {
    if (await page.getByText("Traffic feed cooling down").isVisible()) {
      throw new CheckFailure("rate limited · wait before retrying");
    }
    throw new CheckFailure("no live contacts appeared");
  });
  return "live contacts visible";
}

declare global {
  interface Window { sectorMeterTicks: number }
}

async function audio(page: Page) {
  let status = "no stream response";
  page.on("response", (response) => {
    if (new URL(response.url()).hostname.endsWith(".liveatc.net")) status = `HTTP ${response.status()}`;
  });
  const tuner = page.getByRole("contentinfo");
  const requested = process.env.SECTOR_TEST_RECEIVER;
  for (const mount of requested ? [requested] : ["ksql_twr", "koak"]) {
    const field = Object.entries(catalog).find(([, feeds]) => feeds.some(([, id]) => id === mount));
    if (!field) throw new CheckFailure("unknown primary receiver mount");
    const [airport, feeds] = field;
    const [positions] = feeds.find(([, id]) => id === mount)!;
    const receiver = `${airport} ${positions.replaceAll(", ", " + ")}`;
    status = "no stream response";
    await page.getByRole("combobox").fill(airport);
    await page.getByRole("option", { name: `Tune ${receiver}`, exact: true }).click();
    const stop = tuner.getByRole("button", { name: "Stop" });
    await tuner.getByText(/^(LIVE( · BACKUP)?|FEED UNAVAILABLE)$/).waitFor();
    if (await tuner.getByText("FEED UNAVAILABLE", { exact: true }).isVisible()) {
      await stop.click();
      // Check a second receiver only on an explicit offline response.
      // Do not retry rate limiting or mask playback failures.
      if (!requested && mount === "ksql_twr" && /^HTTP (404|410)$/.test(status)) {
        console.warn(`WARN  KSQL Tower · ${status} · checking a second receiver`);
        continue;
      }
      throw new CheckFailure(`${receiver} unavailable · ${status}`);
    }
    await page.waitForFunction(() => window.sectorMeterTicks >= 75).catch(() => {
      throw new CheckFailure(`${receiver} · no sustained audio · ${status}`);
    });
    await tuner.getByText(/^LIVE( · BACKUP)?$/).waitFor();
    await stop.click();
    return `${receiver} · decoded audio reached the worklet`;
  }
  throw new CheckFailure("no live receiver");
}

async function run() {
  const browser = await chromium.launch({ channel: "chrome", args: ["--mute-audio"] }).catch(() => {
    throw new CheckFailure("could not launch Chrome · check the local installation");
  });
  try {
    const context = await browser.newContext({ serviceWorkers: "block" });
    let modelUpload = false;
    await context.route("**/api/**", (route) => {
      const request = route.request();
      if (["GET", "HEAD", "OPTIONS"].includes(request.method())) return route.continue();
      if (/^\/api\/(transcribe|ground)\/?$/.test(new URL(request.url()).pathname)) modelUpload = true;
      return route.abort();
    });

    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    // Count meter updates (25/s) without recording levels, samples or clips.
    // This checks sustained decoding even on a quiet frequency.
    await page.addInitScript(() => {
      window.sectorMeterTicks = 0;
      window.AudioWorkletNode = class extends AudioWorkletNode {
        constructor(...args: ConstructorParameters<typeof AudioWorkletNode>) {
          super(...args);
          if (args[1] !== "segmenter") return;
          this.port.addEventListener("message", ({ data }) => {
            if (data.type === "level") window.sectorMeterTicks++;
          });
        }
      };
    });
    await page.goto(url, { waitUntil: "domcontentloaded" });
    const toggle = page.getByRole("switch", { name: "Transcribe", disabled: false });
    if (await toggle.isChecked()) await toggle.click();
    if (await toggle.isChecked()) throw new CheckFailure("could not select replay only");
    await Promise.all([
      check("KSFO METAR", () => weather(page)),
      check("Bay Area traffic", () => traffic(page)),
    ]);
    await check("Live audio", () => audio(page));
    if (modelUpload) throw new CheckFailure("blocked an unexpected model upload");
  } finally {
    await browser.close();
  }
}

await check("Chrome session", run);
