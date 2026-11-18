import type { OutlookScanResult } from '../types';

/**
 * Looks for raw internet headers in the visible page.
 *
 * Injected with chrome.scripting.executeScript({ func }), which serialises the
 * function source. Everything it needs must live inside the body: no imports,
 * no module-level helpers, no closures over outer variables. The `import type`
 * above is erased at build time, so it is safe.
 *
 * It reads visible DOM text only: never cookies, storage or network.
 */
export function scanPageForHeaders(): OutlookScanResult {
  const MAX_CHARS = 512 * 1024;
  const OUTLOOK_HOSTS = [
    'outlook.office.com',
    'outlook.office365.com',
    'outlook.live.com',
    'outlook.cloud.microsoft',
  ];
  const origin = location.origin;
  const isOutlook = OUTLOOK_HOSTS.includes(location.hostname);

  const fieldLine = /^[A-Za-z0-9-]+:[ \t]/;
  const keyField = /^(received|message-id|return-path|delivered-to|authentication-results|x-[a-z0-9-]+):/i;

  function cap(text: string): string {
    return text.length > MAX_CHARS ? text.slice(0, MAX_CHARS) : text;
  }

  // At least two header-shaped lines, one of which is a field that only
  // appears in raw transport headers, not in a rendered message view.
  function looksLikeHeaders(text: string): boolean {
    const lines = text.slice(0, MAX_CHARS).split(/\r?\n/);
    let fields = 0;
    let key = false;
    for (const line of lines) {
      if (fieldLine.test(line)) {
        fields++;
        if (keyField.test(line)) key = true;
        if (fields >= 2 && key) return true;
      }
    }
    return false;
  }

  function textOf(el: Element): string {
    if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) return el.value;
    return (el as HTMLElement).innerText ?? el.textContent ?? '';
  }

  function isVisible(el: Element): boolean {
    const rects = el.getClientRects();
    if (rects.length === 0) return false;
    const style = getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
  }

  // Drop anything above the first header line, such as the dialog title.
  const BUTTON_LABELS = /^(close|ok|cancel|done|copy|back|fermer|schließen|cerrar|chiudi|sluiten)$/i;
  function normalise(text: string): string {
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    const first = lines.findIndex((l) => fieldLine.test(l));
    const out = first > 0 ? lines.slice(first) : lines;
    // Drop dialog buttons after the headers, such as "Close". Known labels go
    // always; other short letters-only lines only after a blank line, so a
    // header fold is never cut.
    for (;;) {
      while (out.length && (out[out.length - 1] ?? '').trim() === '') out.pop();
      const last = (out[out.length - 1] ?? '').trim();
      if (BUTTON_LABELS.test(last)) {
        out.pop();
        continue;
      }
      let k = out.length;
      while (k > 0 && /^[A-Za-z][A-Za-z ]{0,19}$/.test((out[k - 1] ?? '').trim())) k--;
      if (k === out.length || k === 0 || (out[k - 1] ?? '').trim() !== '') break;
      out.length = k;
    }
    return out.join('\n').trim();
  }

  // (a) A selection the user made on purpose wins.
  const selection = window.getSelection()?.toString() ?? '';
  if (selection && looksLikeHeaders(selection)) {
    return { kind: 'headers', text: cap(normalise(selection)), source: 'selection', origin };
  }

  // (b) Open dialogs and text blocks. Prefer the most specific element: a
  // textarea or pre inside a dialog, else the dialog's own text.
  const blocks: string[] = [];
  const seenEls = new Set<Element>();
  const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [aria-modal="true"], dialog[open]'));
  const inner = Array.from(document.querySelectorAll('textarea, pre'));

  for (const el of inner) {
    if (!isVisible(el)) continue;
    const text = textOf(el);
    if (looksLikeHeaders(text)) {
      blocks.push(normalise(text));
      seenEls.add(el);
    }
  }
  for (const dialog of dialogs) {
    if (!isVisible(dialog)) continue;
    // A dialog whose header text already came from an inner block adds nothing new.
    const hasInner = Array.from(seenEls).some((el) => dialog.contains(el));
    if (hasInner) continue;
    const text = textOf(dialog);
    if (looksLikeHeaders(text)) blocks.push(normalise(text));
  }

  const distinct = Array.from(new Set(blocks));
  if (distinct.length === 1) {
    return { kind: 'headers', text: cap(distinct[0] ?? ''), source: 'dialog', origin };
  }
  if (distinct.length > 1) {
    // Never merge: two blocks probably belong to two messages in a thread.
    return { kind: 'ambiguous', count: distinct.length, origin };
  }

  return { kind: 'not-found', origin, isOutlook };
}
