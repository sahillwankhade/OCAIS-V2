import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:4318";
export default defineConfig({
  testDir: ".",
  testMatch: [
    "hospital.spec.ts",
    "reception.spec.ts",
    "doctor.spec.ts",
    "admin.spec.ts",
    "integrated.spec.ts",
  ],
  workers: 1,
  use: { baseURL, locale: "en-IN", reducedMotion: "reduce" },
  webServer: {
    command: "node tools/hospital-preview.mjs",
    cwd: process.cwd(),
    env: { OCAIS_HOSPITAL_PREVIEW: "1" },
    url: baseURL + "/preview",
    reuseExistingServer: !process.env.CI,
  },
});
