import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:4319";
export default defineConfig({
  testDir: ".",
  testMatch: "platform.spec.ts",
  timeout: 15000,
  workers: 1,
  use: { baseURL, locale: "en-IN", reducedMotion: "reduce" },
  webServer: {
    command: "node tools/admin-preview.mjs",
    cwd: process.cwd(),
    env: { OCAIS_ADMIN_PREVIEW: "1" },
    url: baseURL + "/preview",
    reuseExistingServer: !process.env.CI,
  },
});
