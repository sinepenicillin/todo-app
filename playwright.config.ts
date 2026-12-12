import { defineConfig, devices } from '@playwright/test';

const PORT = 3123;

// scripts/e2e.mjs starts an in-memory MongoDB and exports MONGODB_URI before this config runs.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/day`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: { MONGODB_URI: process.env.MONGODB_URI ?? '' },
  },
});
