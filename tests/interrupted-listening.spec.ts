import { expect, test } from "@playwright/test";

test("opting out during a reconnect keeps the next clip local and a retune clears replay", async ({ page, baseURL }) => {
  // Only the local app, synthetic receiver and explicit service fixtures may respond.
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(baseURL!).origin || url.pathname.startsWith("/api/")) return route.abort();
    return route.continue();
  });
  await page.route("**/api/wx?*", route => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", route =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));

  const reconnect = Promise.withResolvers<void>();
  const retune = Promise.withResolvers<void>();
  let sanCarlos = 0;
  let sanFrancisco = 0;
  await page.route("https://d.liveatc.net/**", async route => {
    const mount = new URL(route.request().url()).pathname;
    if (mount === "/ksql_twr" && ++sanCarlos <= 2) {
      if (sanCarlos === 2) await reconnect.promise;
    } else if (mount === "/ksfo_twr2" && ++sanFrancisco === 1) {
      await retune.promise;
    } else return route.fulfill({ status: 404 });
    return route.fulfill({ path: "tests/fixtures/tone.mp3", contentType: "audio/mpeg" });
  });

  let uploads = 0;
  const matches: string[] = [];
  await page.route("**/api/transcribe", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { configured: true } });
    return route.fulfill({ json: { text: ++uploads === 1 ? "First call" : "New call" } });
  });
  await page.route("**/api/ground", route => {
    matches.push(route.request().postDataJSON().candidates.airport);
    return route.fulfill({ json: { transmissions: [] } });
  });

  await page.addInitScript(() => {
    // Check that both WAVs actually become unreadable after retuning.
    const wavs: string[] = [];
    const create = URL.createObjectURL.bind(URL);
    URL.createObjectURL = data => {
      const url = create(data);
      if (data instanceof Blob && data.type === "audio/wav") wavs.push(url);
      return url;
    };
    Object.defineProperty(window, "readClips", { value: () =>
      Promise.all(wavs.map(url => fetch(url).then(() => true, () => false))),
    });

    // Hold a fully buffered result so abort cannot prevent its late delivery.
    const fetch = window.fetch;
    let first = true;
    window.fetch = async (input, init) => {
      const response = await fetch(input, init);
      if (input !== "/api/ground" || !first) return response;
      first = false;
      const payload = await response.json();
      const state = document.documentElement.dataset;
      state.match = "held";
      init?.signal?.addEventListener("abort", () => { state.match = "aborted"; }, { once: true });
      await new Promise<void>(resolve => window.addEventListener("release-match", () => resolve(), { once: true }));
      state.match = "returned";
      return Response.json(payload);
    };
  });

  await page.goto("/");
  const toggle = page.getByRole("switch", { name: "Transcribe" });
  const search = page.getByRole("combobox", { name: /Search airports/ });
  const clips = page.getByRole("listitem");
  const match = page.locator("html");
  const readClips = () => page.evaluate(() => Reflect.get(window, "readClips")());
  await expect(toggle).toBeChecked();
  await search.fill("KSQL");
  await page.getByRole("option", { name: "Tune KSQL Tower", exact: true }).click();
  await expect(match).toHaveAttribute("data-match", "held", { timeout: 10_000 });
  await expect.poll(() => sanCarlos).toBe(2);
  await toggle.click();
  await expect(match).toHaveAttribute("data-match", "aborted");
  await expect(clips.first()).toContainText("Matching canceled");

  reconnect.resolve();
  await expect(clips).toHaveCount(2, { timeout: 10_000 });
  await expect(page.getByRole("contentinfo")).toContainText("KSQL");
  await toggle.click();
  await expect(toggle).toBeChecked();
  await page.evaluate(() => window.dispatchEvent(new Event("release-match")));
  await expect(match).toHaveAttribute("data-match", "returned");
  await expect(clips.last().getByRole("button", { name: /Transcribe clip/ })).toBeVisible();
  expect(await readClips()).toEqual([true, true]);
  const transport = page.getByRole("group", { name: "Clip playback" });
  await transport.getByLabel("Replay speed").selectOption("0.5");
  await clips.last().getByRole("button", { name: "Replay", exact: true }).click();
  await expect(transport.getByRole("button", { name: "End selected clip" })).toBeVisible();
  await expect(clips.first()).toContainText("First call");
  await expect(clips.first()).toContainText("Matching canceled");
  expect(uploads).toBe(1);

  await search.fill("KSFO");
  await page.getByRole("option", { name: "Tune KSFO Tower + Ground + Delivery", exact: true }).click();
  await expect(page.getByRole("contentinfo")).toContainText("KSFO");
  await expect(transport).toHaveCount(0);
  await expect(clips).toHaveCount(0);
  await expect.poll(readClips).toEqual([false, false]);
  retune.resolve();
  await expect(clips).toHaveCount(1, { timeout: 10_000 });
  await expect(clips).toContainText("New call");
  await expect(clips).toContainText("No transmission identified");
  expect(uploads).toBe(2);
  expect(matches).toEqual(["KSQL", "KSFO"]);
});
