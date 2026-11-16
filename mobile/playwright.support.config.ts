import { defineConfig } from '@playwright/test';
import base from './playwright.preview.config';
export default defineConfig({ ...base, testMatch: /support-reentry-ui\.spec\.ts$/ });
