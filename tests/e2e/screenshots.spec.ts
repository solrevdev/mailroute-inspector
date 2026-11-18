import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from './extension';

// Regenerates the README screenshots. Off by default so normal test runs
// leave docs/ alone: SCREENSHOTS=1 npx playwright test screenshots
test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1 to regenerate screenshots');

const golden = readFileSync(resolve(import.meta.dirname, '../fixtures/golden.txt'), 'utf8');
const out = (name: string): string => resolve(import.meta.dirname, '../../docs/screenshots', name);

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme });
    test(`popup ${scheme}`, async ({ page, extensionId }) => {
      await page.goto(`chrome-extension://${extensionId}/src/popup/popup.html`);
      const box = page.getByRole('textbox', { name: 'Message headers' });
      await box.fill(golden);
      await box.dispatchEvent('paste');
      await expect(page.getByTestId('recipient')).toHaveText('software@example.com');
      await page.getByTestId('supporting').locator('summary').click();
      await box.evaluate((el) => el.blur());
      await page.locator('.app').screenshot({ path: out(`popup-${scheme}.png`) });
    });
  });
}
