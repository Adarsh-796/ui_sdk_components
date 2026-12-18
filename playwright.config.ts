import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:5198";

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  use: {
    baseURL,
    channel: process.env.CANVAS_BROWSER || "chrome",
    viewport: { width: 1280, height: 720 },
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5198 --strictPort",
    url: baseURL,
  },
});
