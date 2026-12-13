import { defineConfig } from "@playwright/test";
const url = "http://127.0.0.1:4316";
export default defineConfig({
  testDir: ".",
  testMatch: "ui.spec.ts",
  workers: 1,
  use: { baseURL: url, reducedMotion: "reduce" },
  webServer: {
    command: "pnpm preview:ui",
    cwd: process.cwd(),
    url,
    reuseExistingServer: !process.env.CI,
  },
});
