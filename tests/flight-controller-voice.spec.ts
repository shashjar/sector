import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";
import { mockVoice, signal, voiceState } from "./practiceVoice";

declare global {
  interface Window {
    captured: {
      load: (() => void)[];
      calls: { lang: string; start: () => void; finish: () => void; fail: () => void }[];
    };
  }
}

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const key = (page: Page, name: string) => button(page, name).press("Enter");
const caption = (page: Page) => page.getByRole("log");
const status = (page: Page) => page.getByRole("status");
const capture = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(name + ".png") });
const enable = "Enable local voice";
const next = "Next call";
const changed = "Skyhawk 734KT, amended taxi instructions, taxi via Alpha, hold short of Runway 18.";
const spoken = "Skyhawk seven tree four Kilo Tango, amended taxi instructions, taxi via Alpha, hold short of Runway one eight.";

async function mount(page: Page, local = true) {
  await mockVoice(page, local);
  await mountFlight(page, "tests/flight-fixture/controller-voice.tsx");
  await expect(button(page, enable)).toBeVisible();
  // Retain callbacks as if the browser had copied an event to its queue
  // just before cancellation. Clearing handlers alone must not pass.
  await page.evaluate(() => {
    if (!window.voiceProbe) throw new Error("Mock voice required");
    const host = window.speechSynthesis;
    const target: EventTarget = host;
    const add = target.addEventListener.bind(target);
    const speak = host.speak.bind(host);
    const events = window.captured = { load: [], calls: [] } as Window["captured"];
    target.addEventListener = (type, listener, options) => {
      if (type === "voiceschanged" && typeof listener === "function") {
        events.load.push(() => listener(new Event(type)));
      }
      add(type, listener, options);
    };
    host.speak = item => {
      const { onstart, onend, onerror } = item;
      events.calls.push({
        lang: item.lang,
        start: () => onstart?.call(item, new Event("start") as SpeechSynthesisEvent),
        finish: () => onend?.call(item, new Event("end") as SpeechSynthesisEvent),
        fail: () => onerror?.call(item, new Event("error") as SpeechSynthesisErrorEvent),
      });
      speak(item);
    };
  });
}

async function clock(page: Page) {
  await page.clock.install({ time: new Date("2026-12-24T18:00:00Z") });
  await page.clock.pauseAt(new Date("2026-12-24T18:01:00Z"));
}

test("captions precede opt-in, clipped words stay silent and retuning cancels only the owned playback", async ({ page }) => {
  await mount(page);
  await key(page, next);
  await expect(caption(page)).toContainText("Cross Runway 18 at Alpha.");
  await key(page, enable);
  expect((await voiceState(page)).phrases).toEqual([]);
  await key(page, next);
  await expect(caption(page)).toContainText(changed);
  await expect(status(page)).toHaveText("Alder Bend Ground · Queued");
  await page.getByText("Earlier captions").click();
  await expect(page.getByRole("list")).toContainText("Cross Runway 18");
  expect(await voiceState(page)).toEqual({ phrases: [[spoken, 1, true]], cancelled: 0 });
  await capture(page, "desktop-change");
  await key(page, "Select COM 2");
  expect((await voiceState(page)).cancelled).toBe(1);
  await expect(page.getByRole("heading", { name: "COM 2 · 119.850" })).toBeVisible();
  await expect(caption(page)).toContainText("Ground · 121.700");
  await expect(caption(page)).toContainText(changed);
  await capture(page, "desktop-retune");
  await key(page, next);
  await expect(caption(page)).toContainText("Tower · 119.850");
  await expect(caption(page)).toContainText("Ground 121.700.");
  expect((await voiceState(page)).phrases[1]).toEqual([
    "Skyhawk seven tree four Kilo Tango, contact Ground one two one point seven zero zero.", 1, true,
  ]);
  await key(page, "Clipped call");
  await expect(caption(page)).toContainText("Transmission interrupted");
  expect((await voiceState(page)).phrases).toHaveLength(2);
  expect((await voiceState(page)).cancelled).toBe(2);
  await key(page, next);
  await signal(page, "failure");
  await expect(status(page)).toContainText("Playback stopped");
  expect((await voiceState(page)).cancelled).toBe(2);
  await key(page, "Select COM 1");
  await key(page, next);
  await expect(caption(page)).toContainText(changed);
  expect((await voiceState(page)).phrases).toHaveLength(3);
});

test("a delayed voice list after an amendment can never queue the previous instruction", async ({ page }) => {
  await mount(page);
  await clock(page);
  await signal(page, "empty");
  await key(page, enable);
  await key(page, next);
  await page.clock.runFor(1450);
  await key(page, next);
  await expect(caption(page)).toContainText(changed);
  await page.clock.runFor(700);
  await signal(page, "voices");
  await page.evaluate(() => window.captured.load[0]());
  expect(await voiceState(page)).toEqual({ phrases: [[spoken, 1, true]], cancelled: 0 });
  await page.clock.runFor(1299);
  await expect(status(page)).toContainText("Queued");
  await page.clock.runFor(1);
  await expect(status(page)).toContainText("too slow");
  expect((await voiceState(page)).cancelled).toBe(1);
  await expect(caption(page)).toContainText(changed);
});

test("started calls stop on change, ignore detached callbacks, and time out if they never finish", async ({ page }) => {
  await mount(page);
  await clock(page);
  await key(page, enable);
  await key(page, next);
  await page.clock.runFor(750);
  await page.evaluate(() => window.captured.calls[0].start());
  await expect(status(page)).toContainText("Speaking");
  await page.clock.runFor(950);
  await key(page, next);
  expect((await voiceState(page)).cancelled).toBe(1);
  await page.evaluate(() => {
    const prior = window.captured.calls[0];
    prior.finish(); prior.fail(); prior.start();
  });
  await expect(status(page)).toHaveText("Alder Bend Ground · Queued");
  await page.evaluate(() => window.captured.calls[1].start());
  await page.clock.fastForward(20_000);
  await expect(status(page)).toContainText("too slow");
  expect((await voiceState(page)).cancelled).toBe(2);
  await expect(caption(page)).toContainText(changed);
});

test("rejects a remote default, expired discovery, a dropped selection and removal during playback", async ({ page }) => {
  await mount(page, false);
  await clock(page);
  await key(page, enable);
  await expect(status(page)).toContainText("No local English voice");
  await key(page, next);
  await signal(page, "empty");
  await key(page, enable);
  await key(page, next);
  await page.clock.fastForward(2000);
  await expect(status(page)).toContainText("No local English voice");
  await signal(page, "voices");
  await page.evaluate(() => Object.defineProperty(SpeechSynthesisUtterance.prototype, "voice", {
    configurable: true, set() {}, get() { return null; },
  }));
  await key(page, enable);
  await key(page, next);
  await expect(status(page)).toContainText("No local English voice");
  await page.evaluate(() => Reflect.deleteProperty(SpeechSynthesisUtterance.prototype, "voice"));
  expect(await voiceState(page)).toEqual({ phrases: [], cancelled: 0 });
  await key(page, enable);
  await key(page, next);
  await signal(page, "empty");
  await page.evaluate(() => window.speechSynthesis.dispatchEvent(new Event("voiceschanged")));
  await expect(status(page)).toContainText("No local English voice");
  expect(await voiceState(page)).toEqual({ phrases: [[spoken, 1, true]], cancelled: 1 });
  await expect(caption(page)).toContainText(changed);
});

test("requires the local flag and a complete English language tag", async ({ page }) => {
  await mount(page, false);
  await page.evaluate(() => {
    const voices = window.speechSynthesis.getVoices();
    for (const lang of ["fr-FR", "english", "en-", "es-EN"]) {
      voices.push({ lang, localService: true } as SpeechSynthesisVoice);
    }
  });
  await key(page, enable);
  await expect(status(page)).toContainText("No local English voice");
  await page.evaluate(() => {
    window.speechSynthesis.getVoices().push({ lang: "en_GB", localService: true } as SpeechSynthesisVoice);
  });
  await key(page, enable);
  await key(page, next);
  await signal(page, "ended");
  await signal(page, "voices");
  await key(page, next);
  expect(await page.evaluate(() => window.captured.calls.map(c => c.lang))).toEqual(["en_GB", "en-US"]);
  expect((await voiceState(page)).cancelled).toBe(0);
});

test("never submits a changed voice or a queued default, and isolates a device exception", async ({ page }) => {
  await mount(page);
  await key(page, enable);
  await page.evaluate(() => {
    const synth = window.speechSynthesis;
    const original = synth.getVoices.bind(synth);
    let reads = 0;
    synth.getVoices = () => {
      if (++reads === 1) return original();
      synth.getVoices = original;
      return original().filter(voice => !voice.localService);
    };
  });
  await key(page, next);
  await expect(status(page)).toContainText("No local English voice");
  await key(page, enable);
  await page.evaluate(() => Object.defineProperty(window.speechSynthesis, "pending", { configurable: true, value: true }));
  await key(page, next);
  await expect(status(page)).toContainText("Playback stopped");
  expect(await voiceState(page)).toEqual({ phrases: [], cancelled: 0 });
  await page.evaluate(() => {
    Reflect.deleteProperty(window.speechSynthesis, "pending");
    window.speechSynthesis.speak = () => { throw new Error("Mock device unavailable"); };
  });
  await key(page, enable);
  await key(page, next);
  await expect(status(page)).toContainText("Playback stopped");
  await expect(caption(page)).toContainText(changed);
  expect(await voiceState(page)).toEqual({ phrases: [], cancelled: 0 });
});

test("pause, disable, hidden document, pagehide and unmount cannot leave a call running", async ({ page }) => {
  await mount(page);
  for (const [index, action] of ["Pause", "Turn voice off", "hidden", "blur", "pagehide", "Exit"].entries()) {
    await key(page, enable);
    await key(page, next);
    if (action === "hidden") {
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", { configurable: true, value: true });
        document.dispatchEvent(new Event("visibilitychange"));
        Reflect.deleteProperty(document, "hidden");
      });
    } else if (action === "pagehide" || action === "blur") {
      await page.evaluate(type => window.dispatchEvent(new Event(type)), action);
    } else {
      await key(page, action);
    }
    if (action === "Pause") await key(page, "Resume");
    if (action === "Exit") await expect(page.getByText("Simulation ended.")).toBeVisible();
    else await expect(status(page)).toContainText("Voice is off");
    await signal(page, "ended");
    await signal(page, "voices");
    const recorded = await voiceState(page);
    expect(recorded.cancelled).toBe(index + 1);
    expect(recorded.phrases).toHaveLength(index + 1);
  }
});

test.describe("compact captions", () => {
  test.use({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });

  test("a quiet fallback leaves the next full caption and controls usable", async ({ page }) => {
    await mount(page, false);
    expect(await page.evaluate(() => window.innerWidth)).toBe(320);
    await button(page, enable).tap();
    await button(page, next).tap();
    await button(page, next).tap();
    await expect(caption(page)).toContainText(changed);
    await expect(status(page)).toBeInViewport({ ratio: 1 });
    await capture(page, "phone-fallback");
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await button(page, "Select COM 2").tap();
    await button(page, next).tap();
    await expect(caption(page)).toContainText("contact Ground 121.700.");
    expect(await page.locator("main").evaluate(main => main.scrollWidth - main.clientWidth)).toBe(0);
    expect((await voiceState(page)).phrases).toEqual([]);
  });
});
