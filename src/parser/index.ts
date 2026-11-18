import type { HeaderField, ParseResult, ParseWarning } from '../types';

/** Pasted headers above this size are cut. Real header blocks are rarely over 100 KB. */
export const MAX_INPUT_CHARS = 512 * 1024;
export const MAX_FIELDS = 2000;

// RFC 5322 field names are printable ASCII except colon. We also accept the
// space-before-colon form some tools emit ("Subject :").
const FIELD_RE = /^([!-9;-~]+)[ \t]*:(.*)$/;

/**
 * Parse an RFC 5322-style header block. Pure and deterministic.
 * Stops at the first blank line so the message body is never read.
 */
export function parseHeaders(input: string): ParseResult {
  const warnings: ParseWarning[] = [];
  const fields: HeaderField[] = [];

  if (!input || input.trim() === '') {
    warnings.push({ code: 'empty', message: 'No text to analyse.' });
    return { fields, warnings, truncated: false };
  }

  let text = input;
  let truncated = false;
  if (text.length > MAX_INPUT_CHARS) {
    text = text.slice(0, MAX_INPUT_CHARS);
    truncated = true;
    warnings.push({
      code: 'truncated-input',
      message: `Input was longer than ${Math.round(MAX_INPUT_CHARS / 1024)} KB, so only the first part was analysed.`,
    });
  }

  // Strip a byte-order mark and leading blank lines that copy-paste often adds.
  text = text.replace(/^\uFEFF/, '');
  const lines = text.split(/\r\n|\r|\n/);
  let start = 0;
  while (start < lines.length && (lines[start] ?? '').trim() === '') start++;

  let current: { name: string; value: string[]; raw: string[]; line: number } | null = null;
  const flush = (): void => {
    if (!current) return;
    if (fields.length >= MAX_FIELDS) return;
    const value = current.value
      .join(' ')
      .replace(/[ \t]+/g, ' ')
      .trim();
    fields.push({
      name: current.name,
      key: current.name.toLowerCase(),
      value,
      raw: current.raw.join('\n'),
      index: fields.length,
      line: current.line,
    });
    current = null;
  };

  let malformed = 0;
  let skippedLeading = 0;
  let seenGap = false;
  for (let i = start; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const lineNo = i + 1;

    if (line.trim() === '') {
      // Outlook's "View message details" view inserts blank lines inside
      // folded headers (ARC-Seal, DKIM-Signature). Only stop when what follows
      // does not look like more headers, otherwise later headers are lost.
      let j = i + 1;
      while (j < lines.length && (lines[j] ?? '').trim() === '') j++;
      if (j >= lines.length) break;
      const kind = headerContinuation(lines, j, current !== null, seenGap);
      if (kind === 'field') {
        flush();
        seenGap = true;
        i = j - 1;
        continue;
      }
      if (kind === 'fold') {
        seenGap = true;
        i = j - 1;
        continue;
      }
      flush();
      warnings.push({
        code: 'body-ignored',
        message: bodyIgnoredMessage(lines, j),
        line: lineNo,
      });
      break;
    }

    if (/^[ \t]/.test(line)) {
      if (current) {
        current.value.push(line.trim());
        current.raw.push(line);
      } else if (fields.length === 0) {
        warnings.push({
          code: 'leading-continuation',
          message: 'The text starts with an indented line, so the first header may be cut off.',
          line: lineNo,
        });
      }
      continue;
    }

    const m = FIELD_RE.exec(line);
    if (m) {
      flush();
      current = { name: m[1] ?? '', value: [(m[2] ?? '').trim()], raw: [line], line: lineNo };
      continue;
    }

    // Some viewers unfold headers badly and drop the leading whitespace. Treat a
    // stray line as a continuation rather than discarding evidence.
    if (!current) {
      // Text before the first header, such as a dialog title ("Message
      // details") copied with the headers. Skip it.
      skippedLeading++;
      continue;
    }
    current.value.push(line.trim());
    current.raw.push(line);
    // Outlook drops the indent on folded lines; that is expected, not malformed.
    if (FOLD_LEFTOVER_RE.test(line.trim())) continue;
    malformed++;
    if (malformed <= 3) {
      warnings.push({
        code: 'malformed-line',
        message: 'A line did not look like a header and was joined to the one above.',
        line: lineNo,
      });
    }
  }
  flush();

  if (skippedLeading > 3 && fields.length > 0) {
    warnings.push({
      code: 'malformed-line',
      message: `${skippedLeading} lines before the first header were skipped.`,
    });
  }

  if (fields.length >= MAX_FIELDS) {
    warnings.push({
      code: 'too-many-fields',
      message: `Only the first ${MAX_FIELDS} header fields were analysed.`,
    });
  }

  if (fields.length === 0) {
    warnings.push({ code: 'no-headers', message: 'No email header fields were found in the text.' });
  }

  return { fields, warnings, truncated };
}

// Pieces of a folded value that lost their indent: "b=...", encoded words, base64 runs, "==".
const FOLD_LEFTOVER_RE = /^(?:[a-z]{1,4}=\S|=\?[^?\s]+\?[BbQq]\?|[A-Za-z0-9+/]{16,}={0,2}$|={1,2}$)/;

/**
 * After a blank line, decide whether line j starts another header ('field'),
 * continues the current folded header ('fold'), or starts the body ('body').
 * Looks ahead so a body line such as "Note: see below" does not count.
 */
// Fields a forwarded message quotes in its body. After a blank line these only
// count as headers once the input has already shown Outlook-style gaps.
const PRESENTATION_FIELDS = new Set(['from', 'sent', 'to', 'cc', 'bcc', 'subject', 'date', 'reply-to', 'importance']);

function headerContinuation(
  lines: string[],
  j: number,
  inField: boolean,
  seenGap: boolean,
): 'field' | 'fold' | 'body' {
  const first = lines[j] ?? '';
  const ahead: string[] = [];
  for (let k = j; k < lines.length && ahead.length < 12; k++) {
    const l = lines[k] ?? '';
    if (l.trim() !== '') ahead.push(l);
  }
  const headerish = (l: string): boolean =>
    FIELD_RE.test(l) || /^[ \t]/.test(l) || FOLD_LEFTOVER_RE.test(l.trim());
  const share = ahead.filter(headerish).length / ahead.length;
  const laterField = ahead.slice(1).some((l) => FIELD_RE.test(l));

  const m = FIELD_RE.exec(first);
  const name = (m?.[1] ?? '').toLowerCase();
  if (m && share >= 0.75 && laterField && (seenGap || !PRESENTATION_FIELDS.has(name))) {
    return 'field';
  }
  if (inField && (FOLD_LEFTOVER_RE.test(first.trim()) || /^[ \t]/.test(first)) && laterField && share >= 0.75) {
    return 'fold';
  }
  return 'body';
}

function bodyIgnoredMessage(lines: string[], j: number): string {
  const rest = lines.slice(j).filter((l) => l.trim() !== '').length;
  const first = (lines[j] ?? '').trim();
  // Show only a short start of the line so the user can find it in the text.
  const preview = first.length > 40 ? `${first.slice(0, 40)}…` : first;
  return `Stopped at a blank line. The ${rest} line${rest === 1 ? '' : 's'} after it were treated as the message body and ignored, starting with "${preview}".`;
}

/** Find all fields with a given name, case-insensitively, in input order. */
export function getFields(parsed: ParseResult, name: string): HeaderField[] {
  const key = name.toLowerCase();
  return parsed.fields.filter((f) => f.key === key);
}

// Deliberately conservative: a dot-atom local part and a dotted domain. This
// misses quoted local parts, which almost never appear as envelope recipients.
const ADDR_SOURCE = String.raw`[A-Za-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}`;

export function addressRegex(): RegExp {
  return new RegExp(`(?<![A-Za-z0-9.!#$%&'*+/=?^_\x60{|}~-])${ADDR_SOURCE}(?![A-Za-z0-9-])`, 'g');
}

/**
 * Normalise an address: trim, strip brackets, lower-case. Local parts are
 * case-sensitive in theory, but no real mail system treats Bob@ and bob@ as
 * different people, and keeping case would split agreeing evidence in two.
 */
export function normaliseAddress(addr: string): string | null {
  const a = addr.trim().replace(/^<|>$/g, '');
  const at = a.lastIndexOf('@');
  if (at <= 0 || at === a.length - 1) return null;
  const local = a.slice(0, at);
  const domain = a.slice(at + 1).toLowerCase().replace(/\.$/, '');
  if (!/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return null;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return null;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) return null;
  return `${local.toLowerCase()}@${domain}`;
}

/**
 * Extract addresses from an address-list header value such as To or Cc.
 * Ignores display names and comments, so `"a@x.com" <b@y.com>` yields b@y.com.
 */
export function extractAddressList(value: string): string[] {
  const out: string[] = [];
  for (const part of splitAddressList(value)) {
    // Remove quoted display names first: "<b>Name</b>" <a@x> must not hide the real address.
    const unquoted = part.replace(/"(?:[^"\\]|\\.)*"/g, '');
    const angles = [...unquoted.matchAll(/<([^<>]*)>/g)];
    const angle = angles[angles.length - 1];
    const target = angle ? (angle[1] ?? '') : stripComments(unquoted);
    const m = target.match(addressRegex());
    const first = m?.[0];
    if (!first) continue;
    const n = normaliseAddress(first);
    if (n && !out.includes(n)) out.push(n);
  }
  return out;
}

/** Extract every address-looking token from free text, in order, de-duplicated. */
export function extractAllAddresses(value: string): string[] {
  const out: string[] = [];
  for (const m of value.match(addressRegex()) ?? []) {
    const n = normaliseAddress(m);
    if (n && !out.includes(n)) out.push(n);
  }
  return out;
}

function stripComments(s: string): string {
  let depth = 0;
  let out = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0) out += ch;
  }
  return out;
}

/** Split on commas that are outside quotes, angle brackets and comments. */
function splitAddressList(value: string): string[] {
  const parts: string[] = [];
  let buf = '';
  let inQuote = false;
  let angle = 0;
  let paren = 0;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i] ?? '';
    if (ch === '\\' && inQuote) {
      buf += ch + (value[i + 1] ?? '');
      i++;
      continue;
    }
    if (ch === '"' && angle === 0 && paren === 0) inQuote = !inQuote;
    else if (!inQuote) {
      if (ch === '<') angle++;
      else if (ch === '>') angle = Math.max(0, angle - 1);
      else if (ch === '(') paren++;
      else if (ch === ')') paren = Math.max(0, paren - 1);
      else if ((ch === ',' || ch === ';') && angle === 0 && paren === 0) {
        parts.push(buf);
        buf = '';
        continue;
      }
    }
    buf += ch;
  }
  if (buf.trim()) parts.push(buf);
  // Group syntax "Undisclosed recipients:;" leaves a name with a colon and no address.
  return parts.map((p) => p.replace(/^[^"<]*:(?=\s*[^@]*@)/, '')).filter((p) => p.trim() !== '');
}

/**
 * Pull the address from a Received header's "for" clause. Returns null when
 * there is none. Only the clause itself is read, never the rest of the field.
 */
export function receivedFor(value: string): string | null {
  // Strip comments first so "(envelope-from <x>)" cannot leak in, then match
  // the "for" keyword followed by an address, bracketed or bare.
  const clean = stripComments(value);
  const m = /(?:^|[\s;])for\s+<?\s*([^\s<>;]+@[^\s<>;]+?)\s*>?(?=[\s;]|$)/i.exec(clean);
  if (!m) {
    // Some MTAs put "for <x>" inside a comment, e.g. "(... for <a@b>)". Accept
    // it only in the bracketed form so prose inside comments does not match.
    const c = /\bfor\s+<([^\s<>]+@[^\s<>]+)>/i.exec(value);
    return c ? normaliseAddress(c[1] ?? '') : null;
  }
  return normaliseAddress(m[1] ?? '');
}

/** Sender Rewriting Scheme local parts, e.g. SRS0=hash=tt=example.net=bob. */
export function isSrsAddress(addr: string): boolean {
  return /^SRS[01][=+-]/i.test(addr);
}
