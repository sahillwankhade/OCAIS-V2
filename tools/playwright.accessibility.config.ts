import { defineConfig } from "@playwright/test";
import patient from "./playwright.patient.config";
import hospital from "./playwright.hospital.config";
import admin from "./playwright.platform.config";
import stations from "./playwright.stations.config";
export default defineConfig({
  testDir: ".",
  testMatch: "accessibility.spec.ts",
  workers: 1,
  timeout: 60000,
  use: { reducedMotion: "reduce", timezoneId: "Asia/Kolkata" },
  webServer: [patient, hospital, admin, stations].flatMap(
    (c) => c.webServer ?? [],
  ),
});
