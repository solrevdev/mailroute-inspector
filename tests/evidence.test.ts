import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyse, formatEvidence } from '../src/evidence/index';

const fixture = (name: string): string => readFileSync(resolve(import.meta.dirname, 'fixtures', name), 'utf8');

describe('golden fixture', () => {
  const a = analyse(fixture('golden.txt'));

  it('identifies software@example.com with a High level', () => {
    expect(a.status).toBe('identified');
    expect(a.recipient).toBe('software@example.com');
    expect(a.level).toBe('high');
  });

  it('never treats Return-Path or From as a recipient', () => {
    const all = a.candidates.map((c) => c.address);
    expect(all).not.toContain('bounce@example.net');
    expect(all).not.toContain('notification@example.net');
  });

  it('cites the gateway, archive and relay headers', () => {
    const headers = a.supporting.map((c) => c.header);
    expect(headers).toContain('X-antispameurope-recipient');
    expect(headers).toContain('X-antispameurope-Mailarchiv');
    expect(headers).toContain('Received');
    expect(a.supporting[0]!.header).toBe('X-antispameurope-recipient');
    expect(a.caveats.join(' ')).toMatch(/not signed/);
  });

  it('produces a copyable evidence summary', () => {
    const text = formatEvidence(a);
    expect(text).toContain('Recipient: software@example.com');
    expect(text).toContain('Evidence level: High');
    expect(text).not.toContain('bounce@example.net');
  });
});

describe('alias and forwarding', () => {
  it('prefers X-Original-To over a different Delivered-To', () => {
    const a = analyse(fixture('alias-original-to.txt'));
    expect(a.status).toBe('identified');
    expect(a.recipient).toBe('sales@example.com');
    expect(a.finalMailbox).toBe('mailbox@example.com');
    expect(a.level).toBe('moderate');
    expect(a.conflicting.map((g) => g.address)).toContain('mailbox@example.com');
  });

  it('takes the earliest Received "for" in a forwarding chain', () => {
    const a = analyse(fixture('forward-chain.txt'));
    expect(a.recipient).toBe('john@example.org');
    expect(a.finalMailbox).toBe('final@example.com');
    const earliest = a.candidates.find((c) => c.address === 'john@example.org' && c.sourceType === 'received-for');
    expect(earliest?.relayPosition).toBe(0);
    expect(earliest?.strength).toBe('strong');
    const later = a.candidates.find((c) => c.address === 'final@example.com');
    expect(later?.strength).toBe('supporting');
  });

  it('ignores the SRS-rewritten Return-Path', () => {
    const a = analyse(fixture('forward-chain.txt'));
    expect(a.candidates.some((c) => /SRS0/i.test(c.address))).toBe(false);
    expect(a.candidates.some((c) => c.address === 'alice@example.net')).toBe(false);
  });

  it('drops SRS addresses even in recipient headers', () => {
    const a = analyse('Delivered-To: SRS0=ab=TT=example.net=x@example.org\nTo: x@example.com\n');
    expect(a.candidates.map((c) => c.address)).toEqual(['x@example.com']);
  });

  it('uses the earliest Delivered-To when only Delivered-To exists, at Low', () => {
    const a = analyse(
      'Delivered-To: final@example.com\nDelivered-To: first@example.com\nFrom: s@example.net\nSubject: x\n',
    );
    expect(a.recipient).toBe('first@example.com');
    expect(a.finalMailbox).toBe('final@example.com');
    expect(a.level).toBe('low');
  });
});

describe('weak and missing evidence', () => {
  it('gives Low and qualifies a To-only result', () => {
    const a = analyse(fixture('to-only.txt'));
    expect(a.status).toBe('visible-only');
    expect(a.level).toBe('low');
    expect(a.recipient).toBe('someone@example.com');
    expect(a.rationale).toMatch(/written by the sender/);
  });

  it('does not pick one of several visible recipients', () => {
    const a = analyse('From: s@example.net\nTo: a@example.com, b@example.com\nCc: c@example.com\nSubject: x\n');
    expect(a.status).toBe('multiple');
    expect(a.level).toBe('undetermined');
    expect(a.recipient).toBeUndefined();
    expect(a.conflicting.map((g) => g.address).sort()).toEqual(['a@example.com', 'b@example.com', 'c@example.com']);
  });

  it('handles Bcc delivery with no visible To', () => {
    const a = analyse(fixture('bcc.txt'));
    expect(a.recipient).toBe('hidden@example.com');
    expect(a.level).toBe('high');
    expect(a.visibleRecipients).toEqual([]);
    expect(a.caveats.join(' ')).toMatch(/Bcc/);
  });

  it('notes when the recipient is missing from the visible To', () => {
    const a = analyse('X-Original-To: alias@example.com\nTo: list@example.org\nFrom: s@example.net\n');
    expect(a.recipient).toBe('alias@example.com');
    expect(a.caveats.join(' ')).toMatch(/not in the visible To/);
  });

  it('never builds an address from smtp.rcpttodomain', () => {
    const a = analyse(fixture('rcpttodomain-only.txt'));
    expect(a.status).toBe('none');
    expect(a.recipient).toBeUndefined();
    expect(a.candidates).toEqual([]);
    expect(a.caveats.join(' ')).toMatch(/domain alone/);
  });

  it('reports empty input', () => {
    expect(analyse('').status).toBe('empty');
    expect(analyse('  \n ').status).toBe('empty');
  });

  it('reports text that is not headers', () => {
    expect(analyse('Hello, please find my notes attached.\nThanks').status).toBe('invalid');
    expect(analyse('Foo: bar\n').status).toBe('invalid');
  });
});

describe('conflicts and multiple recipients', () => {
  it('shows ambiguity when strong indicators disagree', () => {
    const a = analyse(fixture('conflict.txt'));
    expect(a.status).toBe('multiple');
    expect(a.level).toBe('undetermined');
    expect(a.recipient).toBeUndefined();
    expect(a.conflicting.map((g) => g.address).sort()).toEqual(['alpha@example.com', 'beta@example.com']);
    expect(a.rationale).toMatch(/disagree/);
  });

  it('reports several gateway recipients as multiple', () => {
    const a = analyse(
      'X-antispameurope-recipient: one@example.com\nX-antispameurope-recipient: two@example.com\nFrom: s@example.net\n',
    );
    expect(a.status).toBe('multiple');
    expect(a.rationale).toMatch(/2 different addresses/);
  });

  it('prefers the single envelope recipient over several To addresses', () => {
    const a = analyse('X-Original-To: b@example.com\nTo: a@example.com, b@example.com\nFrom: s@example.net\n');
    expect(a.status).toBe('identified');
    expect(a.recipient).toBe('b@example.com');
  });
});

describe('robustness', () => {
  it('handles folded, duplicated and mixed-case fields', () => {
    const a = analyse(
      [
        'received: from mail.example.net',
        '\tby gateway.example.org with ESMTP',
        '\tfor <Software@Example.COM>; Tue, 17 Nov 2026 00:14:52 +0000',
        'x-ANTISPAMEUROPE-recipient: software@example.com',
        'X-Antispameurope-Recipient: software@example.com',
        'TO: software@example.com',
        'from: n@example.net',
      ].join('\r\n'),
    );
    expect(a.status).toBe('identified');
    expect(a.recipient).toBe('software@example.com');
    expect(a.level).toBe('high');
  });

  it('gives the same result for CRLF and LF', () => {
    const lf = analyse(fixture('golden.txt').replace(/\r\n/g, '\n'));
    const crlf = analyse(fixture('golden.txt').replace(/\r?\n/g, '\r\n'));
    expect(crlf.recipient).toBe(lf.recipient);
    expect(crlf.level).toBe(lf.level);
  });

  it('survives oversized input', () => {
    const a = analyse(fixture('golden.txt') + 'X-Pad: ' + 'z'.repeat(700_000) + '\n');
    expect(a.recipient).toBe('software@example.com');
    expect(a.warnings.map((w) => w.code)).toContain('truncated-input');
  });

  it('keeps HTML and script payloads as plain data', () => {
    const a = analyse(fixture('xss.txt'));
    expect(a.recipient).toBe('software@example.com');
    expect(a.candidates.some((c) => c.address.includes('<'))).toBe(false);
    // Raw evidence is preserved verbatim; the popup must render it as text.
    expect(a.supporting.some((c) => c.rawEvidence.includes('<script>'))).toBe(true);
  });

  it('is deterministic', () => {
    const t = fixture('forward-chain.txt');
    expect(JSON.stringify(analyse(t))).toBe(JSON.stringify(analyse(t)));
  });
});
