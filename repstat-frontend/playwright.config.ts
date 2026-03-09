import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3010",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command:
        "cd ../repstat-backend && rm -f repstat-e2e.db && APP_ENV=test DB_URL=sqlite:///./repstat-e2e.db STARTUP_DB_SYNC=true RUN_DB_SEED_ON_BOOTSTRAP=true SEED_DEMO_HISTORY=true APP_BASE_URL=http://127.0.0.1:3010 ./.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8010",
      url: "http://127.0.0.1:8010/docs",
      reuseExistingServer: false,
      timeout: 120 * 1000,
    },
    {
      command: "NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 npm run dev -- --hostname 127.0.0.1 --port 3010",
      url: "http://127.0.0.1:3010/login",
      reuseExistingServer: false,
      timeout: 120 * 1000,
    },
  ],
});
