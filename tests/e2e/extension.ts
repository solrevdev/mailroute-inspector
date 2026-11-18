import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { test as base, chromium, type BrowserContext } from '@playwright/test';

export const DIST = realpathSync(resolve(import.meta.dirname, '../../dist'));

/**
 * The manifest has no background service worker, so Playwright's usual trick
 * of reading the id from context.serviceWorkers() does not apply. Chromium
 * derives an unpacked extension's id from its absolute path: SHA-256 of the
 * path, first 32 hex digits, each digit 0-f mapped to a-p.
 */
export function unpackedExtensionId(path: string): string {
  const hex = createHash('sha256').update(path).digest('hex').slice(0, 32);
  return [...hex].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
}

// colorScheme is Playwright's built-in option; specs set it with test.use().
type Fixtures = {
  context: BrowserContext;
  extensionId: string;
};

export const test = base.extend<Fixtures>({
  context: async ({ colorScheme }, use) => {
    const context = await chromium.launchPersistentContext('', {
      // The bundled 'chromium' channel supports extensions in headless mode.
      channel: 'chromium',
      colorScheme,
      viewport: { width: 380, height: 760 },
      deviceScaleFactor: 2,
      args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`],
    });
    await use(context);
    await context.close();
  },
  // Playwright fixtures must destructure their first argument.
  // eslint-disable-next-line no-empty-pattern
  extensionId: async ({}, use) => {
    await use(unpackedExtensionId(DIST));
  },
});

export const expect = test.expect;
