import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './extension';

const fixture = (name: string): string =>
  readFileSync(resolve(import.meta.dirname, '../fixtures', name), 'utf8');

async function openPopup(page: Page, extensionId: string): Promise<void> {
  await page.goto(`chrome-extension://${extensionId}/src/popup/popup.html`);
  await expect(page.locator('h1')).toHaveText('MailRoute Inspector');
}

async function paste(page: Page, text: string): Promise<void> {
  // Fill, then fire a real paste event so the paste handler runs too.
  const box = page.getByLabel('Message headers');
  await box.fill(text);
  await box.dispatchEvent('paste');
}

test('golden fixture identifies the original recipient, not the bounce address', async ({ page, extensionId }) => {
  await openPopup(page, extensionId);
  await expect(page.getByLabel('Message headers')).toBeFocused();
  await paste(page, fixture('golden.txt'));

  const recipient = page.getByTestId('recipient');
  await expect(recipient).toHaveText('software@example.com');
  await expect(page.locator('.badge').first()).toHaveText(/High|Moderate/);
  await expect(page.locator('#result')).not.toContainText('bounce@example.net');

  await page.getByTestId('supporting').locator('summary').click();
  await expect(page.getByTestId('supporting')).toContainText('X-antispameurope-recipient');
});

test('HTML and script payloads in headers render as inert text', async ({ page, extensionId }) => {
  const dialogs: string[] = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });
  await openPopup(page, extensionId);
  const before = await page.evaluate(() => document.querySelectorAll('script, img, iframe, b').length);

  const payload = fixture('xss.txt');
  await paste(page, payload);
  await expect(page.getByTestId('recipient')).toHaveText('software@example.com');
  for (const d of await page.locator('details.more').all()) await d.locator('summary').click();

  const after = await page.evaluate(() => ({
    count: document.querySelectorAll('script, img, iframe, b').length,
    inResult: document.querySelectorAll('#result script, #result img, #result iframe, #result b').length,
    title: document.title,
  }));
  expect(after.count).toBe(before);
  expect(after.inResult).toBe(0);
  expect(after.title).toBe('MailRoute Inspector');
  expect(dialogs).toEqual([]);
  // The payload is shown, as text.
  await expect(page.locator('#result')).toContainText('<script>');
});

test('copy button puts the address on the clipboard', async ({ page, context, extensionId }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openPopup(page, extensionId);
  await paste(page, fixture('golden.txt'));

  const copy = page.getByRole('button', { name: 'Copy address' });
  await copy.click();
  await expect(copy).toHaveText('Copied');
  await expect(page.locator('#live-summary')).toHaveText('Copied address.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('software@example.com');

  await page.getByRole('button', { name: 'Copy evidence' }).click();
  const evidence = await page.evaluate(() => navigator.clipboard.readText());
  expect(evidence).toContain('software@example.com');
});

test('conflicting strong indicators list possibilities instead of one answer', async ({ page, extensionId }) => {
  await openPopup(page, extensionId);
  await paste(page, fixture('conflict.txt'));
  await expect(page.getByTestId('recipient')).toHaveCount(0);
  const list = page.getByRole('list', { name: 'Possible recipients' });
  await expect(list).toContainText('alpha@example.com');
  await expect(list).toContainText('beta@example.com');
});

test('empty and invalid input are stated plainly', async ({ page, extensionId }) => {
  await openPopup(page, extensionId);
  await expect(page.locator('.empty')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy evidence' })).toBeDisabled();

  await page.getByLabel('Message headers').fill('just some words, not headers');
  await page.getByLabel('Message headers').press('ControlOrMeta+Enter');
  await expect(page.getByTestId('recipient')).toHaveCount(0);
  await expect(page.locator('[data-status="invalid"]')).toBeVisible();

  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByLabel('Message headers')).toHaveValue('');
  await expect(page.locator('.empty')).toBeVisible();
});
