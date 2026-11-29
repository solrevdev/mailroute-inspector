import { analyse, formatEvidence } from '../evidence';
import { detectFromActiveTab, hasExtensionApis } from '../outlook/detect';
import type { AddressGroup, Analysis, Candidate, EvidenceLevel, SourceType, Strength } from '../types';

// Everything shown here may come from mail headers, which are untrusted.
// Build the DOM with createElement and textContent only. Never innerHTML.

const LEVEL_LABEL: Record<EvidenceLevel, string> = {
  high: 'High evidence',
  moderate: 'Moderate evidence',
  low: 'Low evidence',
  undetermined: 'Undetermined',
};

const SOURCE_LABEL: Record<SourceType, string> = {
  'gateway-recipient': 'Security gateway recipient',
  'gateway-archive': 'Gateway archive record',
  'envelope-original': 'Original envelope recipient',
  'delivered-to': 'Delivery record',
  'received-for': 'Relay hop "for" clause',
  'visible-to': 'Visible To field',
  'visible-cc': 'Visible Cc field',
};

const STRENGTH_LABEL: Record<Strength, string> = {
  strong: 'Strong',
  supporting: 'Supporting',
  weak: 'Weak',
};

const DEBOUNCE_MS = 250;

type Attrs = Record<string, string>;
type Child = Node | string | null | undefined | false;

/**
 * Split an address so it wraps after the @ rather than at a hyphen in the
 * domain: a break at "-" reads like part of the address. textContent is unchanged.
 */
function addressParts(address: string): Child[] {
  const at = address.lastIndexOf('@');
  if (at < 0) return [address];
  return [
    h('span', { class: 'address-part' }, [address.slice(0, at + 1)]),
    document.createElement('wbr'),
    h('span', { class: 'address-part' }, [address.slice(at + 1)]),
  ];
}

function h(tag: string, attrs: Attrs = {}, children: Child[] = []): HTMLElement {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (name === 'class') node.className = value;
    else node.setAttribute(name, value);
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node as T;
}

const input = byId<HTMLTextAreaElement>('headers');
const result = byId<HTMLElement>('result');
const liveSummary = byId<HTMLElement>('live-summary');
const notice = byId<HTMLElement>('notice');
// The hosted web page has no Detect button: a web page cannot read another tab.
const detectBtn = document.getElementById('detect') as HTMLButtonElement | null;
const copyEvidenceBtn = byId<HTMLButtonElement>('copy-evidence');
const clearBtn = byId<HTMLButtonElement>('clear');
const howto = byId<HTMLDetailsElement>('howto');

let current: Analysis | null = null;
let debounceTimer: number | undefined;

/* Clipboard */

async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Falls through to the legacy path, which works in more contexts.
  }
  const scratch = document.createElement('textarea');
  scratch.value = text;
  scratch.setAttribute('readonly', '');
  scratch.style.position = 'fixed';
  scratch.style.opacity = '0';
  document.body.append(scratch);
  scratch.select();
  let ok: boolean;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  scratch.remove();
  return ok;
}

const copyTimers = new WeakMap<HTMLButtonElement, number>();

function copyButton(text: string, label: string, what: string): HTMLButtonElement {
  const btn = h('button', { type: 'button', class: 'btn btn--copy', 'aria-label': `${label} ${what}` }, [label]) as HTMLButtonElement;
  btn.addEventListener('click', () => {
    void writeClipboard(text).then((ok) => {
      btn.textContent = ok ? 'Copied' : 'Copy failed';
      btn.dataset.copied = String(ok);
      announce(ok ? `Copied ${what}.` : 'Could not copy. Select the text and copy it manually.');
      window.clearTimeout(copyTimers.get(btn));
      copyTimers.set(
        btn,
        window.setTimeout(() => {
          btn.textContent = label;
          delete btn.dataset.copied;
        }, 1600),
      );
    });
  });
  return btn;
}

/* Notices */

function announce(text: string): void {
  // Clear first so repeating the same message is still read out.
  liveSummary.textContent = '';
  window.setTimeout(() => {
    liveSummary.textContent = text;
  }, 30);
}

function showNotice(text: string, tone: 'info' | 'warn' = 'info'): void {
  notice.textContent = text;
  notice.classList.toggle('notice--warn', tone === 'warn');
  notice.hidden = false;
}

function hideNotice(): void {
  notice.hidden = true;
  notice.textContent = '';
}

/* Rendering */

function badge(level: EvidenceLevel): HTMLElement {
  return h('span', { class: 'badge', 'data-level': level }, [LEVEL_LABEL[level]]);
}

function summaryText(a: Analysis): HTMLElement {
  return h('div', { class: 'summary-block' }, [
    h('p', { class: 'headline' }, [a.headline]),
    a.rationale ? h('p', { class: 'rationale' }, [a.rationale]) : null,
  ]);
}

function routeCard(a: Analysis, recipient: string): HTMLElement {
  const label = a.status === 'visible-only' ? 'Shown in the To or Cc field' : 'Addressed to';
  const first = h('div', { class: 'route__stop' }, [
    h('div', { class: 'route__top' }, [h('span', { class: 'route__label' }, [label]), badge(a.level)]),
    h('div', { class: 'address-row' }, [
      h(
        'span',
        { class: recipient.length > 28 ? 'address address--long' : 'address', 'data-testid': 'recipient' },
        addressParts(recipient),
      ),
      copyButton(recipient, 'Copy', 'address'),
    ]),
  ]);
  const card = h('div', { class: 'route', 'data-level': a.level }, [first]);
  if (a.finalMailbox && a.finalMailbox !== recipient) {
    card.append(
      h('div', { class: 'route__stop route__stop--final' }, [
        h('span', { class: 'route__label' }, ['Delivered to mailbox: ']),
        h('span', { class: 'address address--final', 'data-testid': 'final-mailbox' }, [a.finalMailbox]),
      ]),
    );
  }
  const why = summaryText(a);
  why.classList.add('route__why');
  card.append(why);
  return card;
}

function statusCard(a: Analysis, extra: Child[] = []): HTMLElement {
  return h('div', { class: 'summary-block summary-block--status', 'data-status': a.status }, [
    h('div', { class: 'status-top' }, [h('p', { class: 'headline' }, [a.headline]), badge(a.level)]),
    a.rationale ? h('p', { class: 'rationale' }, [a.rationale]) : null,
    ...extra,
  ]);
}

function describeGroup(group: AddressGroup): string {
  const kinds = Array.from(new Set(group.candidates.map((c) => SOURCE_LABEL[c.sourceType])));
  return kinds.join(', ');
}

function possibilities(groups: AddressGroup[]): HTMLElement {
  return h(
    'ul',
    { class: 'possibles', 'aria-label': 'Possible recipients' },
    groups.map((g) =>
      h('li', { class: 'possible' }, [
        h('span', { class: 'possible__text' }, [
          h('span', { class: 'possible__address' }, [g.address]),
          h('span', { class: 'possible__meta' }, [describeGroup(g)]),
        ]),
        copyButton(g.address, 'Copy', g.address),
      ]),
    ),
  );
}

function evidenceItem(c: Candidate): HTMLElement {
  return h('div', { class: 'evidence' }, [
    h('div', { class: 'evidence__head' }, [
      h('span', { class: 'evidence__header' }, [c.header]),
      h('span', { class: 'evidence__type' }, [SOURCE_LABEL[c.sourceType]]),
      h('span', { class: 'evidence__strength' }, [STRENGTH_LABEL[c.strength]]),
    ]),
    h('pre', { class: 'raw' }, [c.rawEvidence]),
    c.caveats.length ? h('ul', { class: 'caveats' }, c.caveats.map((t) => h('li', {}, [t]))) : null,
  ]);
}

function disclosure(title: string, count: number, body: Child[], testId: string): HTMLElement {
  return h('details', { class: 'more', 'data-testid': testId }, [
    h('summary', {}, [title, h('span', { class: 'more__count' }, [String(count)])]),
    h('div', { class: 'more__body' }, body),
  ]);
}

function contextList(a: Analysis): HTMLElement | null {
  if (!a.visibleRecipients.length) return null;
  return h('dl', { class: 'context' }, [
    h('dt', {}, ['Visible To/Cc']),
    h('dd', { 'data-testid': 'visible' }, [a.visibleRecipients.join(', ')]),
  ]);
}

function render(a: Analysis | null): void {
  result.replaceChildren();
  current = a;
  copyEvidenceBtn.disabled = !a || a.status === 'empty';

  if (!a || a.status === 'empty') {
    result.append(h('p', { class: 'empty' }, ['Paste raw headers above to see which address the message was sent to.']));
    return;
  }

  const parts: Child[] = [];

  switch (a.status) {
    case 'identified':
    case 'visible-only':
      if (a.recipient) {
        parts.push(routeCard(a, a.recipient));
      } else {
        // The contract says recipient is set here; stay honest if it is not.
        parts.push(statusCard(a));
      }
      break;
    case 'multiple':
      // No single answer: list every credible address with equal weight.
      parts.push(statusCard(a, [possibilities(multipleGroups(a))]));
      break;
    case 'none':
    case 'invalid':
      parts.push(statusCard(a));
      break;
  }

  if (a.status === 'multiple' && a.finalMailbox) {
    parts.push(
      h('dl', { class: 'context' }, [
        h('dt', {}, ['Delivered to mailbox']),
        h('dd', { 'data-testid': 'final-mailbox' }, [a.finalMailbox]),
      ]),
    );
  }

  parts.push(contextList(a));

  if (a.warnings.length) {
    parts.push(
      h(
        'ul',
        { class: 'warnings', 'aria-label': 'Parser warnings', 'data-testid': 'warnings' },
        a.warnings.map((w) => h('li', {}, [w.line ? `Line ${w.line}: ${w.message}` : w.message])),
      ),
    );
  }

  if (a.caveats.length && a.status !== 'invalid') {
    parts.push(h('ul', { class: 'caveats', 'aria-label': 'Caveats' }, a.caveats.map((t) => h('li', {}, [t]))));
  }

  if (a.supporting.length && a.status !== 'multiple') {
    parts.push(disclosure('Supporting evidence', a.supporting.length, a.supporting.map(evidenceItem), 'supporting'));
  }

  const others = a.status === 'multiple' ? [] : a.conflicting;
  const groups = a.status === 'multiple' ? multipleGroups(a) : others;
  if (groups.length) {
    const title = a.status === 'multiple' ? 'Evidence for each address' : 'Other candidates';
    const body = groups.map((g) =>
      h('div', { class: 'evidence' }, [
        h('span', { class: 'group__address' }, [g.address]),
        ...g.candidates.map(evidenceItem),
      ]),
    );
    parts.push(disclosure(title, groups.length, body, 'conflicting'));
  }

  for (const p of parts) if (p) result.append(p);
}

// For 'multiple' the evidence engine may or may not have picked a lead
// address; either way show it alongside the rest rather than above them.
function multipleGroups(a: Analysis): AddressGroup[] {
  const groups = [...a.conflicting];
  if (a.recipient && !groups.some((g) => g.address === a.recipient)) {
    groups.unshift({ address: a.recipient, candidates: a.supporting });
  }
  return groups;
}

function announceResult(a: Analysis): void {
  if (a.status === 'empty') return;
  const level = LEVEL_LABEL[a.level];
  if ((a.status === 'identified' || a.status === 'visible-only') && a.recipient) {
    announce(`${a.headline}: ${a.recipient}. ${level}.`);
  } else if (a.status === 'multiple') {
    announce(`${a.headline}. ${multipleGroups(a).length} possible addresses. ${level}.`);
  } else {
    announce(`${a.headline}. ${level}.`);
  }
}

/* Flow */

let lastAnalysed: string | null = null;

function runAnalysis(): void {
  window.clearTimeout(debounceTimer);
  const text = input.value;
  if (text === lastAnalysed) return;
  lastAnalysed = text;
  let a: Analysis;
  try {
    a = analyse(text);
  } catch {
    // Never surface the input itself in an error path.
    render(null);
    showNotice('Something went wrong while reading these headers. Check that you copied the full header block.', 'warn');
    return;
  }
  render(a);
  announceResult(a);
}

function scheduleAnalysis(): void {
  window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(runAnalysis, DEBOUNCE_MS);
}

input.addEventListener('input', scheduleAnalysis);
input.addEventListener('paste', () => {
  hideNotice();
  // The value updates after the paste event; analyse straight after.
  window.setTimeout(runAnalysis, 0);
});
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    lastAnalysed = null;
    runAnalysis();
  }
});

clearBtn.addEventListener('click', () => {
  input.value = '';
  lastAnalysed = null;
  hideNotice();
  render(null);
  announce('Cleared.');
  input.focus();
});

copyEvidenceBtn.addEventListener('click', () => {
  if (!current) return;
  const text = formatEvidence(current);
  void writeClipboard(text).then((ok) => {
    copyEvidenceBtn.textContent = ok ? 'Copied' : 'Copy failed';
    announce(ok ? 'Copied evidence summary.' : 'Could not copy the evidence summary.');
    window.setTimeout(() => {
      copyEvidenceBtn.textContent = 'Copy evidence';
    }, 1600);
  });
});

detectBtn?.addEventListener('click', () => {
  if (!detectBtn) return;
  if (!hasExtensionApis()) {
    showNotice('Detect from page only works when MailRoute Inspector is opened from the browser toolbar. Paste the headers instead.');
    howto.open = true;
    return;
  }
  detectBtn.disabled = true;
  const label = detectBtn.textContent;
  detectBtn.textContent = 'Looking…';
  void detectFromActiveTab()
    .then((scan) => {
      switch (scan.kind) {
        case 'headers':
          hideNotice();
          input.value = scan.text;
          lastAnalysed = null;
          runAnalysis();
          showNotice(scan.source === 'selection' ? 'Used the header text you selected on the page.' : 'Found message headers on the page.');
          break;
        case 'ambiguous':
          showNotice(
            `Found headers for ${scan.count} messages, so none were used. Open the details of one message only, or select the header text of one message, then try again.`,
            'warn',
          );
          break;
        case 'not-found':
          showNotice(
            scan.isOutlook
              ? 'No message headers are visible on this page. Open the message details in Outlook, or copy the headers and paste them here.'
              : 'No message headers were found on this page. Copy the headers and paste them here.',
          );
          howto.open = true;
          break;
        case 'unsupported':
          showNotice(scan.reason, 'warn');
          howto.open = true;
          break;
      }
    })
    .finally(() => {
      detectBtn.disabled = false;
      detectBtn.textContent = label;
    });
});

// Show the shortcut that matches the platform.
if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) {
  for (const k of document.querySelectorAll('.kbd-mod')) k.textContent = '⌘';
}

render(null);
input.focus();
