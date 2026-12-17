// Dono: qa. Testa o build estático via `astro preview` (rode `npm run build` antes).
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.QA_PORT ?? 4322);
const BASE = process.env.QA_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './tests/.results',
  fullyParallel: true,
  // A home com 3D e 4 projetos em paralelo deixam o Firefox lento: menos workers e timeout maior evitam falsos negativos.
  workers: process.env.CI ? 2 : 3,
  timeout: 45_000,
  forbidOnly: !!process.env.CI,
  retries: 1,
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
    // GPU real (ANGLE/D3D11) para o modo completo natural do 3D (fase3.spec.ts). Sem GPU, os testes se auto-pulam.
    {
      name: 'chromium-gpu',
      testMatch: /(fase3|mobile)\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] } },
    },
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
