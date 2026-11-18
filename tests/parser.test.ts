import { describe, expect, it } from 'vitest';
import {
  extractAddressList,
  getFields,
  isSrsAddress,
  MAX_FIELDS,
  MAX_INPUT_CHARS,
  normaliseAddress,
  parseHeaders,
  receivedFor,
} from '../src/parser/index';

describe('parseHeaders', () => {
  it('returns an empty warning for blank input', () => {
    const r = parseHeaders('   \n\n');
    expect(r.fields).toEqual([]);
    expect(r.warnings.map((w) => w.code)).toContain('empty');
  });

  it('unfolds continuation lines with spaces and tabs', () => {
    const r = parseHeaders('Subject: first\r\n second\r\n\tthird\r\nTo: a@example.com\r\n');
    expect(r.fields).toHaveLength(2);
    expect(r.fields[0]!.value).toBe('first second third');
    expect(r.fields[0]!.raw).toBe('Subject: first\n second\n\tthird');
    expect(r.fields[1]!.line).toBe(4);
  });

  it('treats header names case-insensitively and keeps duplicates in order', () => {
    const r = parseHeaders('received: one\nRECEIVED: two\nReceived: three\n');
    expect(getFields(r, 'Received').map((f) => f.value)).toEqual(['one', 'two', 'three']);
    expect(r.fields.map((f) => f.name)).toEqual(['received', 'RECEIVED', 'Received']);
  });

  it('accepts LF, CRLF and bare CR line endings alike', () => {
    const lf = parseHeaders('To: a@example.com\nFrom: b@example.net\n');
    const crlf = parseHeaders('To: a@example.com\r\nFrom: b@example.net\r\n');
    const cr = parseHeaders('To: a@example.com\rFrom: b@example.net\r');
    expect(crlf.fields.map((f) => f.value)).toEqual(lf.fields.map((f) => f.value));
    expect(cr.fields.map((f) => f.value)).toEqual(lf.fields.map((f) => f.value));
  });

  it('stops at the first blank line and ignores the body', () => {
    const r = parseHeaders('To: a@example.com\n\nHello there,\nX-Original-To: body@example.com\nThanks\n');
    expect(r.fields).toHaveLength(1);
    expect(r.warnings.map((w) => w.code)).toContain('body-ignored');
  });

  it('skips leading blank lines and a byte-order mark', () => {
    const r = parseHeaders('\uFEFF\n\n  \nTo: a@example.com\n');
    expect(r.fields).toHaveLength(1);
    expect(r.fields[0]!.name).toBe('To');
  });

  it('warns about a leading continuation line', () => {
    const r = parseHeaders('  cut off value\nTo: a@example.com\n');
    expect(r.warnings.map((w) => w.code)).toContain('leading-continuation');
    expect(r.fields).toHaveLength(1);
  });

  it('joins malformed lines to the previous field instead of dropping them', () => {
    const r = parseHeaders('Received: from a by b\nfor <x@example.com>; date\nTo: x@example.com\n');
    expect(r.fields).toHaveLength(2);
    expect(r.fields[0]!.value).toContain('for <x@example.com>');
    expect(r.warnings.map((w) => w.code)).toContain('malformed-line');
  });

  it('accepts a space before the colon', () => {
    const r = parseHeaders('Subject : hello\n');
    expect(r.fields[0]!.name).toBe('Subject');
    expect(r.fields[0]!.value).toBe('hello');
  });

  it('truncates oversized input and says so', () => {
    const big = 'X-Pad: ' + 'a'.repeat(MAX_INPUT_CHARS + 100) + '\n';
    const r = parseHeaders(big);
    expect(r.truncated).toBe(true);
    expect(r.warnings.map((w) => w.code)).toContain('truncated-input');
  });

  it('caps the number of fields', () => {
    const many = Array.from({ length: MAX_FIELDS + 50 }, (_, i) => `X-N${i}: v`).join('\n');
    const r = parseHeaders(many);
    expect(r.fields).toHaveLength(MAX_FIELDS);
    expect(r.warnings.map((w) => w.code)).toContain('too-many-fields');
  });

  it('handles a very long single header quickly', () => {
    const t = Date.now();
    const r = parseHeaders('Received: ' + 'from x '.repeat(50_000) + 'for <a@example.com>\n');
    expect(Date.now() - t).toBeLessThan(1000);
    expect(r.fields).toHaveLength(1);
  });
});

describe('address helpers', () => {
  it('normalises case and brackets', () => {
    expect(normaliseAddress('<Software@Example.COM>')).toBe('software@example.com');
    expect(normaliseAddress('not-an-address')).toBeNull();
    expect(normaliseAddress('a..b@example.com')).toBeNull();
    expect(normaliseAddress('@example.com')).toBeNull();
  });

  it('extracts addresses from address lists without display-name confusion', () => {
    expect(extractAddressList('"fake@example.org" <real@example.com>, other@example.com')).toEqual([
      'real@example.com',
      'other@example.com',
    ]);
    expect(extractAddressList('Team: a@example.com, b@example.com;')).toEqual(['a@example.com', 'b@example.com']);
    expect(extractAddressList('undisclosed-recipients:;')).toEqual([]);
    expect(extractAddressList('a@example.com (comment c@example.org)')).toEqual(['a@example.com']);
    expect(extractAddressList('Smith, John <john@example.com>')).toEqual(['john@example.com']);
  });

  it('reads only the "for" clause of a Received header', () => {
    expect(receivedFor('from a (envelope-from <x@example.net>) by b with ESMTP for <y@example.com>; date')).toBe(
      'y@example.com',
    );
    expect(receivedFor('from a by b with ESMTP id 1 for y@example.com; Tue')).toBe('y@example.com');
    expect(receivedFor('from a (helo=for@example.net) by b; date')).toBeNull();
    expect(receivedFor('from a by b with ESMTP; date')).toBeNull();
    expect(receivedFor('from a by b (Postfix, for <z@example.com>) id 2; date')).toBe('z@example.com');
  });

  it('recognises SRS addresses', () => {
    expect(isSrsAddress('SRS0=AbCd=TT=example.net=alice@example.org')).toBe(true);
    expect(isSrsAddress('srs1=x=example.org==AbCd=TT=example.net=alice@example.com')).toBe(true);
    expect(isSrsAddress('alice@example.net')).toBe(false);
  });
});

describe('hostile display names', () => {
  it('finds the address behind a quoted display name containing angle brackets', () => {
    expect(extractAddressList(`"<script>alert('x')</script>" <software@example.com>`)).toEqual(['software@example.com']);
    expect(extractAddressList(`"evil@example.org" <real@example.com>`)).toEqual(['real@example.com']);
  });
});

describe('Outlook message-details format', () => {
  const outlook = [
    'Message details',
    'Received: from AB1P123MB0001.GBRP123.PROD.OUTLOOK.COM (2603:10a6::1)',
    ' by CD2P123MB0002.GBRP123.PROD.OUTLOOK.COM with HTTPS; Tue, 17 Nov 2026 00:38:06 +0000',
    'ARC-Seal: i=2; a=rsa-sha256; s=arcselector10001; d=example.org; cv=pass;',
    '',
    'b=QkWPFgn+WpBUfChE/my688wumLrYev/vMKYi0jzEClblaMFgkJ2NvePCe4AVOSyGPznqyuHml1dpJ',
    'ePCe4AVOSyGPznqyuHml1dpJKwvvUW3TbLTurGRFGMBg4jd8OkHtat==',
    '',
    'ARC-Message-Signature: i=2; a=rsa-sha256; c=relaxed/relaxed; d=example.org;',
    ' bh=XT+8LGK6WeREbHkL1Va4T4b/eNyKaSw2PailEFEodAU=;',
    '',
    'b=oZLrrJNFeul12RcRTZjfWmIDoyVGdHRia2RgYlpOaP48I61Bk51BXitXHAZqNlgMIW2M9sIU+vC',
    'ARC-Authentication-Results: i=2; mx.example.org 1; spf=softfail smtp.rcpttodomain=example.com',
    'From: Sender <sender@example.net>',
    '',
    'To: Software <software@example.com>',
    'Subject: Test',
    'X-antispameurope-recipient: software@example.com',
  ].join('\n');

  it('skips the dialog title and reads past blank lines inside folded headers', () => {
    const r = parseHeaders(outlook);
    expect(r.fields[0]!.name).toBe('Received');
    expect(r.fields.map((f) => f.name)).toContain('X-antispameurope-recipient');
    expect(r.fields.find((f) => f.name === 'ARC-Seal')!.value).toContain('b=QkWPF');
    expect(r.warnings.map((w) => w.code)).not.toContain('body-ignored');
    expect(r.warnings.map((w) => w.code)).not.toContain('malformed-line');
  });

  it('does not read a forwarded message in the body as headers', () => {
    const r = parseHeaders(
      'Received: from a by b for <me@example.com>; date\nTo: me@example.com\n\nFrom: Other <x@example.net>\nSent: Monday\nTo: other@example.org\nSubject: Fwd\n',
    );
    expect(r.fields.map((f) => f.name)).toEqual(['Received', 'To']);
    expect(r.warnings.map((w) => w.code)).toContain('body-ignored');
  });

  it('stops at a MIME body after the headers', () => {
    const r = parseHeaders('X-Original-To: a@example.com\nContent-Type: multipart/mixed; boundary="b1"\n\n--b1\nContent-Type: text/plain\n\nHello\n');
    expect(r.fields).toHaveLength(2);
  });
});
