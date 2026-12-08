import { defineConfig } from "@playwright/test";

/** Requiere Supabase local con datos de demostración: pnpm db:reset && pnpm --filter @mvz/db seed */
export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  workers: 1,
  use: { baseURL: "http://localhost:3100", viewport: { width: 1440, height: 900 }, locale: "es-MX", timezoneId: "America/Mexico_City" },
  webServer: { command: "pnpm dev --port 3100", url: "http://localhost:3100/login", reuseExistingServer: true, timeout: 120_000 },
});
