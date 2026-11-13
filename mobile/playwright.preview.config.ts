import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// 서버 없이 예시 모드 시나리오(tests/gui.spec.ts)만 실행하는 설정입니다.
// 서버 앱이 다시 생기면 기본 설정(playwright.config.ts)으로 전체 시나리오를 실행합니다.
export default defineConfig({
  ...base,
  testMatch: /gui\.spec\.ts$/,
  webServer: [
    {
      command: 'npm run web -- --port 8082 --localhost',
      url: 'http://127.0.0.1:8082',
      env: { EXPO_PUBLIC_UI_MODE: 'preview', CI: '1' },
      reuseExistingServer: process.env.BA_REUSE_SERVERS === '1',
      timeout: 120_000,
    },
  ],
});
