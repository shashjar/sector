import type { Page } from "@playwright/test";
import { resolve } from "node:path";
import { build } from "vite";

// Bundle a local test entry in memory. Only this Playwright page sees the
// synthetic document. Reuse the built Practice styles, including local fonts.
export async function mountFlight(page: Page, entry: string) {
  const output = await build({
    configFile: false, envFile: false, logLevel: "error",
    resolve: { alias: { "@": process.cwd() } },
    define: { "process.env": "{}", "process.env.NODE_ENV": JSON.stringify("production") },
    build: {
      write: false,
      lib: { entry: resolve(entry), formats: ["iife"], name: "FlightFixture" },
      rolldownOptions: { output: { codeSplitting: false } },
    },
  });
  const scripts = [output].flat().flatMap(chunk => "output" in chunk ? chunk.output : []);
  await page.route("**/practice", async route => {
    const document = await (await route.fetch()).text();
    const root = document.match(/<html[^>]*>/)?.[0];
    const viewport = document.match(/<meta [^>]*name="viewport"[^>]*>/)?.[0];
    const styles = document.match(/<link [^>]*rel="stylesheet"[^>]*>/g);
    if (!root || !viewport || !styles) throw new Error("Missing Practice viewport or styles");
    await route.fulfill({ contentType: "text/html", body:
      '<!doctype html>' + root + '<head>' + viewport + '<link rel="icon" href="data:,">' + styles.join("") +
      '</head><body class="h-full overflow-hidden"><div id="fixture"></div></body></html>' });
  }, { times: 1 });
  await page.goto("/practice");
  // Vite and Next assign different names to CSS Modules. Use Vite's
  // matching styles for components bundled by this private fixture.
  for (const part of scripts) {
    if (part.type === "asset" && part.fileName.endsWith(".css")) {
      await page.addStyleTag({ content: typeof part.source === "string" ? part.source : new TextDecoder().decode(part.source) });
    }
  }
  for (const part of scripts) {
    if (part.type === "chunk") await page.addScriptTag({ content: part.code });
  }
}
