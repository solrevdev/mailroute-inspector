import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { analyse } from '../../src/evidence/index';
import { scanPageForHeaders } from '../../src/outlook/scan';

// Serialising the function the same way chrome.scripting does (via its
// source text) also proves the body is self-contained.
const page = (name: string): string => pathToFileURL(resolve(import.meta.dirname, 'fixtures', name)).href;

test('finds the headers in a single message details dialog', async ({ page: p }) => {
  await p.goto(page('outlook-like-with-headers.html'));
  const result = await p.evaluate(scanPageForHeaders);
  expect(result.kind).toBe('headers');
  if (result.kind !== 'headers') return;
  expect(result.source).toBe('dialog');
  expect(result.text).toContain('X-antispameurope-recipient: software@example.com');
  expect(result.text.startsWith('Received:')).toBe(true);
});

test('reports not-found when no headers are visible', async ({ page: p }) => {
  await p.goto(page('outlook-like-no-headers.html'));
  const result = await p.evaluate(scanPageForHeaders);
  expect(result).toMatchObject({ kind: 'not-found', isOutlook: false });
});

test('reports ambiguous for two messages and never merges them', async ({ page: p }) => {
  await p.goto(page('outlook-like-thread.html'));
  const result = await p.evaluate(scanPageForHeaders);
  expect(result).toMatchObject({ kind: 'ambiguous', count: 2 });
});

test('a header selection made by the user wins over dialogs', async ({ page: p }) => {
  await p.goto(page('outlook-like-thread.html'));
  await p.evaluate(() => {
    const pre = document.querySelectorAll('pre')[1]!;
    const range = document.createRange();
    range.selectNodeContents(pre);
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
  });
  const result = await p.evaluate(scanPageForHeaders);
  expect(result.kind).toBe('headers');
  if (result.kind !== 'headers') return;
  expect(result.source).toBe('selection');
  expect(result.text).toContain('sales@example.com');
  expect(result.text).not.toContain('software@example.com');
});

test('reads a dialog shaped like real Outlook without the title or Close button', async ({ page: p }) => {
  await p.goto(page('outlook-like-real-dialog.html'));
  const result = await p.evaluate(scanPageForHeaders);
  expect(result.kind).toBe('headers');
  if (result.kind !== 'headers') return;
  expect(result.text.startsWith('Received:')).toBe(true);
  expect(result.text).not.toMatch(/Close\s*$/);
  expect(result.text).not.toContain('Message details');
  const a = analyse(result.text);
  expect(a.recipient).toBe('software@example.com');
  expect(a.level).toBe('high');
  expect(a.warnings).toEqual([]);
});
