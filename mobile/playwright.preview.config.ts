import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// 예시 GUI와 모의 HTTP 응답으로 검사하며, 실제 서버 없이 Expo만 실행합니다.
export default defineConfig({
  ...base,
  testMatch: /(gui|mvp)\.spec\.ts$/,
  webServer: [
    {
      command: 'npm run web -- --port 8187 --localhost',
      url: 'http://127.0.0.1:8187',
      env: { EXPO_PUBLIC_UI_MODE: 'preview', CI: '1', EXPO_OFFLINE: '1' },
      reuseExistingServer: process.env.BA_REUSE_SERVERS === '1',
      timeout: 120_000,
    },
  ],
});
