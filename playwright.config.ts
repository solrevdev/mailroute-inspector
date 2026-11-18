import { defineConfig } from '@playwright/test';

// Extensions need a persistent context, which the fixtures in
// tests/e2e/extension.ts create. Run `npm run build` first (test:e2e does).
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 30_000,
});
