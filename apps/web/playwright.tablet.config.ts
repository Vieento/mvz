import { defineConfig } from "@playwright/test";

/**
 * Prueba la app de tablet en su versión web (Expo) con tamaño de tablet horizontal.
 * Requiere Supabase local con datos de demostración y `pnpm --filter @mvz/tablet web -- --port 8090`.
 */
export default defineConfig({
  testDir: "./e2e-tablet",
  timeout: 120_000,
  workers: 1,
  use: { baseURL: "http://localhost:8090", viewport: { width: 1280, height: 800 }, locale: "es-MX", timezoneId: "America/Mexico_City", hasTouch: true },
});
