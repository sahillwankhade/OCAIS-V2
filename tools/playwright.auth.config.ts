import { defineConfig } from '@playwright/test';

const portals = { patient: 4390, hospital: 4391, admin: 4392, display: 4393, scan: 4394 } as const;
export default defineConfig({
  testDir: '.',
  testMatch: ['auth.browser.ts', 'onboarding.browser.ts'],
  workers: 1,
  fullyParallel: false,
  timeout: 75_000,
  use: { serviceWorkers: 'block', trace: 'off', screenshot: 'off', video: 'off' },
  webServer: Object.entries(portals).map(([portal, port]) => ({
    command: 'pnpm --filter @ocaise/' + portal + ' exec next dev -H 127.0.0.1 -p ' + port,
    url: 'http://127.0.0.1:' + port + '/api/health',
    timeout: 120_000,
    reuseExistingServer: false,
  })),
});
