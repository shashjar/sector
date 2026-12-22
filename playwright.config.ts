import { defineConfig } from "@playwright/test";

const baseURL = process.env.SECTOR_URL ?? "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL,
    channel: process.env.CHROME_CHANNEL,
    launchOptions: { args: ["--mute-audio"] },
  },
  webServer: process.env.SECTOR_URL ? undefined : {
    command: "npm run start -- --hostname 127.0.0.1 --port 3100",
    url: baseURL,
  },
});
