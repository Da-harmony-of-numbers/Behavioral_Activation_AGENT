import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: /journey\.spec\.ts$/,
  timeout: 45_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:8082',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    },
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 1000 } },
    },
    { name: 'mobile-web', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: 'uv run --frozen python -m uvicorn app.main:app --host 127.0.0.1 --port 8001',
      cwd: '../server',
      url: 'http://127.0.0.1:8001/health',
      env: {
        BA_DATA_DIR: './data/e2e',
        BA_MODEL_PROVIDER: 'demo',
        BA_CORS_ORIGINS: 'http://127.0.0.1:8082',
      },
      reuseExistingServer: process.env.BA_REUSE_SERVERS === '1',
    },
    {
      command: 'npm run web -- --port 8082 --localhost',
      url: 'http://127.0.0.1:8082',
      env: {
        EXPO_PUBLIC_API_URL: 'http://127.0.0.1:8001',
        EXPO_PUBLIC_UI_MODE: 'preview',
        CI: '1',
      },
      reuseExistingServer: process.env.BA_REUSE_SERVERS === '1',
      timeout: 120_000,
    },
  ],
});
