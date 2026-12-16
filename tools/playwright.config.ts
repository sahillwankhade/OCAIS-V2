import { defineConfig } from "@playwright/test";

const portals = ["patient", "hospital", "admin", "display", "scan"];

export default defineConfig({
  testDir: ".",
  testMatch: ["portal.smoke.ts", "launch.spec.ts"],
  workers: 1,
  projects: portals.map((name, index) => ({
    name,
    use: {
      baseURL: "http://127.0.0.1:" + (4300 + index),
      channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    },
  })),
  webServer: portals.map((name, index) => ({
    command:
      "pnpm --filter @ocaise/" +
      name +
      " exec next start -H 127.0.0.1 -p " +
      (4300 + index),
    cwd: process.cwd(),
    url: "http://127.0.0.1:" + (4300 + index) + "/api/health",
  })),
});
