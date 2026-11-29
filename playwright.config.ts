import { defineConfig } from '@playwright/test';

// Two projects:
// - extension: loads dist/ into Chromium through the persistent context in
//   tests/e2e/extension.ts. Run `npm run build` first.
// - web: drives the hosted page built into dist-web/, served by vite preview.
//   Run `npm run build:web` first. test:e2e builds both.
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 30_000,
  projects: [
    { name: 'extension', testIgnore: '**/web.spec.ts' },
    {
      name: 'web',
      testMatch: '**/web.spec.ts',
      use: { baseURL: 'http://localhost:4174/', browserName: 'chromium' },
    },
  ],
  webServer: {
    command: 'npx vite preview --config vite.web.config.ts',
    url: 'http://localhost:4174/',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
