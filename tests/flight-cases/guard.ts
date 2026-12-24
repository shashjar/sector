import { expect, type Page } from "@playwright/test";
import { isolated } from "../flight-fixture/isolation";

declare global {
  interface Window { safetyProbe: (done?: boolean) => { listeners: number; replay: number; denied: string[] } }
}

// Synthetic canary only. Never copy real pilot notes into this fixture.
export const marker = "YellowKite839";

export async function deny(page: Page, url: string) {
  expect(["127.0.0.1", "localhost", "[::1]"]).toContain(new URL(url).hostname);
  const clean = await isolated(page, url);
  const leaked = new Set<string>();
  const inspect = (kind: string, value: string) => {
    if (value.includes(marker)) leaked.add(kind);
  };
  page.on("console", line => inspect("console", line.text()));
  page.on("request", r => {
    inspect("request", r.url() + JSON.stringify(r.headers()) + r.postData());
  });
  await page.routeWebSocket("**/*", ws => {
    leaked.add("socket");
    return ws.close();
  });
  await page.addInitScript(() => {
    const denied: string[] = [];
    function refuse(key: string): never {
      denied.push(key);
      throw new DOMException("Rehearsal isolation", "NotAllowedError");
    }
    function forbid(owner: object | undefined, ...keys: string[]) {
      if (!owner) return;
      for (const key of keys) if (key in owner) {
        Object.defineProperty(owner, key, { value: () => refuse(key) });
      }
    }
    // isolated() also denies IndexedDB opens, writes, media, beacons,
    // speech and audio. Block reads and permission requests here too.
    // Deny the property itself, including storage[key]. Restore only for
    // the independent empty-store check after leaving the exercise.
    const stores = ["localStorage", "sessionStorage"].map(key => {
      const descriptor = Object.getOwnPropertyDescriptor(window, key)!;
      Object.defineProperty(window, key, { configurable: true, get: () => refuse(key) });
      return () => Object.defineProperty(window, key, descriptor);
    });
    forbid(navigator.permissions, "query");
    forbid(navigator.geolocation, "getCurrentPosition", "watchPosition");
    forbid(navigator.mediaDevices, "enumerateDevices", "getDisplayMedia");
    forbid(navigator.storage, "persist", "getDirectory");
    forbid(window.caches, "open", "match", "keys", "delete");
    forbid(URL, "createObjectURL");
    forbid(HTMLMediaElement.prototype, "play");

    // Count only listening lifetimes (signals on blur/visibilitychange)
    // and the 1.5 s replay timer. Do not attribute framework tasks to ATC.
    const signals = new Set<AbortSignal>();
    const listen = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, cb, options) {
      if ((this === window && type === "blur" || this === document && type === "visibilitychange")
        && typeof options === "object" && options?.signal) signals.add(options.signal);
      return listen.call(this, type, cb, options);
    };
    const timers = new Set<number>();
    const schedule = window.setTimeout;
    window.setTimeout = new Proxy(schedule, {
      apply(target, owner, args) {
        const id = Reflect.apply(target, owner, args);
        if (args[1] === 1500) timers.add(id);
        return id;
      },
    });
    const cancel = window.clearTimeout;
    window.clearTimeout = new Proxy(cancel, {
      apply(target, owner, args) {
        timers.delete(args[0]);
        return Reflect.apply(target, owner, args);
      },
    });
    window.safetyProbe = done => {
      if (done) for (const restore of stores) restore();
      return { listeners: [...signals].filter(s => !s.aborted).length, replay: timers.size, denied };
    };
  });
  const probe = () => page.evaluate(() => window.safetyProbe());
  return {
    probe,
    async check() {
      expect(await page.evaluate(() => window.safetyProbe(true))).toEqual({ listeners: 0, replay: 0, denied: [] });
      await clean();
      expect([...leaked]).toEqual([]);
      expect(await page.evaluate(token => JSON.stringify(history.state ?? null).includes(token), marker)).toBe(false);
    },
  };
}
