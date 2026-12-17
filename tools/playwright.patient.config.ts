import { defineConfig } from "@playwright/test";

const url = "http://127.0.0.1:4317";
export default defineConfig({
  testDir: ".",
  testMatch: "patient*.spec.ts",
  workers: 1,
  use: { baseURL: url, locale: "en-IN", timezoneId: "Asia/Kolkata" },
  webServer: {
    command:
      "pnpm --filter @ocaise/patient exec next start -H 127.0.0.1 -p 4317",
    cwd: process.cwd(),
    env: { OCAIS_PATIENT_PREVIEW: "1" },
    url: url + "/api/health",
    reuseExistingServer: !process.env.CI,
  },
});
