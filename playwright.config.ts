// Dono: qa. Testa o build estático via `astro preview` (rode `npm run build` antes).
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.QA_PORT ?? 4322);
const BASE = process.env.QA_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './tests/.results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { outputFolder: 'tests/.report', open: 'never' }]],
  use: {
    baseURL: BASE,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: process.env.QA_BASE_URL
    ? undefined
    : {
        command: `npx astro preview --port ${PORT}`,
        url: BASE,
        reuseExistingServer: true,
        timeout: 60_000,
      },
});
