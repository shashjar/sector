import { existsSync, readFileSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const portFile = ".cache/agent-port";
const port = Number(process.env.SECTOR_TEST_PORT ??
  (existsSync(portFile) ? readFileSync(portFile, "utf8").trim() : 3100));
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Invalid test port");
const baseURL = process.env.SECTOR_URL ?? `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL,
    channel: process.env.CHROME_CHANNEL,
    launchOptions: { args: ["--mute-audio"] },
  },
  webServer: process.env.SECTOR_URL ? undefined : {
    command: `npm run start -- --hostname 127.0.0.1 --port ${port}`,
    url: baseURL,
  },
});
