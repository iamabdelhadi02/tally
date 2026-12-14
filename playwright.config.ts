import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: "http://127.0.0.1:3000",
    trace: "on-first-retry",
  },
  webServer: {
    // Tests get their own throwaway store, reset before every run, so they
    // can never touch the handed-over demo data in data/.
    command: "node scripts/reset-data.mjs && npm run dev -- --port 3000",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: false,
    timeout: 120_000,
    env: { TALLY_DATA_DIR: "data/e2e" },
  },
});
