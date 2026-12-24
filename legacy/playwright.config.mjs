import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests', testMatch: '*.spec.mjs', workers: 1, fullyParallel: false,
  use: { baseURL: 'http://127.0.0.1:4318', channel: 'chrome', viewport: { width: 1440, height: 1100 }, screenshot: 'only-on-failure' },
  webServer: { command: 'node tests/serve-fixture.mjs', cwd: import.meta.dirname, url: 'http://127.0.0.1:4318/api/health', reuseExistingServer: false, timeout: 20000 },
});
