import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: /(session-engine|schedule)\.spec\.ts$/,
  workers: 1,
  reporter: 'list',
});
