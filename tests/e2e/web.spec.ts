import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const fixture = (name: string): string =>
  readFileSync(resolve(import.meta.dirname, '../fixtures', name), 'utf8');

async function paste(page: Page, text: string): Promise<void> {
  const box = page.getByLabel('Message headers');
  await box.fill(text);
  await box.dispatchEvent('paste');
}

test('golden fixture identifies the original recipient', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('h1')).toHaveText('MailRoute Inspector');
  await expect(page.getByLabel('Message headers')).toBeFocused();
  await paste(page, fixture('golden.txt'));
  await expect(page.getByTestId('recipient')).toHaveText('software@example.com');
  await expect(page.locator('#result')).not.toContainText('bounce@example.net');
});

test('HTML and script payloads render as inert text', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });
  await page.goto('./');
  await paste(page, fixture('xss.txt'));
  await expect(page.getByTestId('recipient')).toHaveText('software@example.com');
  expect(await page.locator('#result script, #result img, #result iframe').count()).toBe(0);
  expect(dialogs).toEqual([]);
  await expect(page.locator('#result')).toContainText('<script>');
});

test('icons load as real images, not Git LFS pointer files', async ({ page }) => {
  await page.goto('./');
  const icon = page.locator('.masthead__icon');
  await expect(icon).toBeVisible();
  expect(await icon.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test('Detect is replaced by a link to the extension, and help covers each mail app', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Detect from page' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Get the browser extension' })).toHaveAttribute(
    'href',
    'https://github.com/solrevdev/mailroute-inspector#install',
  );
  for (const app of ['Outlook', 'Gmail', 'Thunderbird']) {
    await expect(page.getByText(`How to get headers from ${app}`)).toBeVisible();
  }
});

test('the page carries a strict Content-Security-Policy and loads without violations', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text());
  });
  await page.goto('./');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("default-src 'none'");
  expect(csp).toContain("connect-src 'none'");
  expect(csp).toContain("script-src 'self'");
  await paste(page, fixture('golden.txt'));
  await expect(page.getByTestId('recipient')).toHaveText('software@example.com');
  expect(violations).toEqual([]);
});

test('no network request leaves the page after it loads', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./');
  await page.waitForLoadState('networkidle');

  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));

  await paste(page, fixture('golden.txt'));
  await expect(page.getByTestId('recipient')).toHaveText('software@example.com');
  await page.getByRole('button', { name: 'Copy address' }).click();
  await page.getByRole('button', { name: 'Copy evidence' }).click();
  for (const d of await page.locator('details').all()) await d.locator('summary').first().click();
  await page.waitForTimeout(500);

  expect(requests).toEqual([]);
});
