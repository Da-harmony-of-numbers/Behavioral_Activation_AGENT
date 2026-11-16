import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: /(session-engine|support-resume)\.spec\.ts$/,
  workers: 1,
  reporter: 'list',
});
