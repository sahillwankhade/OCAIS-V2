import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: ".",
  testMatch: "stations.spec.ts",
  workers: 1,
  use: { reducedMotion: "reduce", timezoneId: "Asia/Kolkata" },
  webServer: ["scan", "display"].map((portal, i) => ({
    command: "node tools/station-preview.mjs " + portal,
    cwd: process.cwd(),
    env: { ["OCAIS_" + portal.toUpperCase() + "_PREVIEW"]: "1" },
    url: "http://127.0.0.1:" + (4320 + i) + "/preview",
    reuseExistingServer: !process.env.CI,
  })),
});
