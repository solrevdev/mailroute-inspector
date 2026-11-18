import {
  extractAddressList,
  extractAllAddresses,
  isSrsAddress,
  normaliseAddress,
  parseHeaders,
  receivedFor,
} from '../parser/index';
import type {
  AddressGroup,
  Analysis,
  Candidate,
  EvidenceLevel,
  HeaderField,
  ParseResult,
  SourceType,
  Strength,
} from '../types';

/** Headers that record the SMTP envelope recipient before alias expansion. */
const ENVELOPE_ORIGINAL_HEADERS = new Set([
  'x-original-to',
  'original-recipient',
  'x-envelope-to',
  'envelope-to',
  'x-envelope-recipient',
  'x-rcpt-to',
  'x-ms-exchange-organization-originalenveloperecipients',
]);

const DELIVERED_TO_HEADERS = new Set(['delivered-to', 'x-delivered-to']);

export const SOURCE_LABELS: Record<SourceType, string> = {
  'gateway-recipient': 'Gateway recipient',
  'gateway-archive': 'Gateway archive record',
  'envelope-original': 'Original envelope recipient',
  'delivered-to': 'Mailbox delivery',
  'received-for': 'SMTP relay record',
  'visible-to': 'Visible To',
  'visible-cc': 'Visible Cc',
};

/**
 * Families of evidence that are independent of each other. Two headers from the
 * same family (for example Hornetsecurity's recipient and archive headers)
 * corroborate, but do not count as independent agreement.
 */
const FAMILY: Record<SourceType, string> = {
  'gateway-recipient': 'gateway',
  'gateway-archive': 'gateway',
  'envelope-original': 'envelope',
  'delivered-to': 'delivery',
  'received-for': 'relay',
  'visible-to': 'visible',
  'visible-cc': 'visible',
};

const STRENGTH_ORDER: Record<Strength, number> = { strong: 0, supporting: 1, weak: 2 };
const SOURCE_ORDER: SourceType[] = [
  'gateway-recipient',
  'envelope-original',
  'received-for',
  'gateway-archive',
  'delivered-to',
  'visible-to',
  'visible-cc',
];

const FORGERY_CAVEAT =
  'Headers are not signed. Treat this as strong evidence, not proof: a sender can forge headers added before the message reached your own mail servers.';

export function analyse(input: string): Analysis {
  return analyseParsed(parseHeaders(input), input);
}

export function analyseParsed(parsed: ParseResult, input = ''): Analysis {
  const base = {
    supporting: [] as Candidate[],
    conflicting: [] as AddressGroup[],
    caveats: [] as string[],
    warnings: parsed.warnings,
    visibleRecipients: [] as string[],
    candidates: [] as Candidate[],
  };

  if (!input.trim() && parsed.fields.length === 0) {
    return {
      ...base,
      status: 'empty',
      level: 'undetermined',
      headline: 'Paste headers to begin',
      rationale: 'Copy the internet headers of a message and paste them here.',
    };
  }

  if (parsed.fields.length === 0 || !looksLikeMailHeaders(parsed.fields)) {
    return {
      ...base,
      status: 'invalid',
      level: 'undetermined',
      headline: 'These do not look like email headers',
      rationale:
        'Paste the full internet headers, which start with lines such as "Received:" and include "From:", "To:" and "Message-ID:".',
    };
  }

  const candidates = collectCandidates(parsed);
  const visibleRecipients = unique(
    candidates.filter((c) => c.sourceType === 'visible-to' || c.sourceType === 'visible-cc').map((c) => c.address),
  );
  const common = { ...base, candidates, visibleRecipients };

  // 1. Strong envelope evidence.
  const strong = candidates.filter((c) => c.strength === 'strong');
  if (strong.length > 0) {
    const groups = groupByAddress(strong);
    if (groups.length > 1) {
      return multiple(common, groups, candidates);
    }
    const recipient = groups[0]!.address;
    return identified(common, recipient, candidates);
  }

  // 2. Weaker envelope evidence: gateway archive, then Delivered-To.
  const archive = groupByAddress(candidates.filter((c) => c.sourceType === 'gateway-archive'));
  if (archive.length > 1) return multiple(common, archive, candidates);
  if (archive.length === 1) return identified(common, archive[0]!.address, candidates);

  const delivered = candidates.filter((c) => c.sourceType === 'delivered-to');
  if (delivered.length > 0) {
    // Delivered-To is prepended at each local delivery, so the bottom-most
    // field is the earliest one.
    const earliest = [...delivered].sort((a, b) => b.fieldIndex - a.fieldIndex)[0]!;
    return identified(common, earliest.address, candidates);
  }

  // 3. Visible recipients only.
  const visible = candidates.filter((c) => c.sourceType === 'visible-to' || c.sourceType === 'visible-cc');
  if (visible.length > 0) {
    const groups = groupByAddress(visible);
    if (groups.length === 1) {
      const g = groups[0]!;
      return {
        ...common,
        status: 'visible-only',
        level: 'low',
        recipient: g.address,
        headline: 'Only the visible To address was found',
        rationale:
          'No envelope or gateway header records the recipient. The To line is written by the sender and may differ from the address that actually received the message.',
        supporting: sortCandidates(g.candidates),
        caveats: ['The To line shows who the sender addressed, not which of your addresses received it.'],
      };
    }
    return {
      ...common,
      status: 'multiple',
      level: 'undetermined',
      headline: 'Several visible recipients, no envelope record',
      rationale:
        'The To and Cc lines list more than one address and no envelope or gateway header says which one received this copy.',
      conflicting: groups,
      caveats: ['The To and Cc lines show who the sender addressed, not which address received this copy.'],
    };
  }

  return {
    ...common,
    status: 'none',
    level: 'undetermined',
    headline: 'Recipient not found in these headers',
    rationale:
      'No recipient header was found. Make sure you copied the full internet headers rather than just the visible message details.',
    caveats: hasRcptToDomain(parsed)
      ? ['An authentication header names a recipient domain, but a domain alone is not an address, so it was not used.']
      : [],
  };
}

function identified(
  common: Omit<Analysis, 'status' | 'level' | 'headline' | 'rationale'>,
  recipient: string,
  all: Candidate[],
): Analysis {
  const supporting = sortCandidates(all.filter((c) => c.address === recipient));
  const envelopeSupport = supporting.filter((c) => c.strength !== 'weak');
  const families = new Set(envelopeSupport.map((c) => FAMILY[c.sourceType]));
  const hasStrong = supporting.some((c) => c.strength === 'strong');

  let level: EvidenceLevel;
  if (hasStrong && families.size >= 2) level = 'high';
  else if (hasStrong || supporting.some((c) => c.sourceType === 'gateway-archive')) level = 'moderate';
  else level = 'low';

  const finalMailbox = findFinalMailbox(all, recipient);

  // Other envelope addresses that do not compete with the recipient but are
  // worth showing, such as the final mailbox after an alias or forward.
  const others = groupByAddress(
    all.filter((c) => c.address !== recipient && c.sourceType !== 'visible-to' && c.sourceType !== 'visible-cc'),
  );

  const caveats: string[] = [];
  const top = supporting[0]!;
  if (level !== 'low') caveats.push(FORGERY_CAVEAT);
  if (common.visibleRecipients.length === 0) {
    caveats.push('The message has no visible To or Cc recipients, which usually means it was sent as Bcc.');
  } else if (!common.visibleRecipients.includes(recipient)) {
    caveats.push(
      'This address is not in the visible To or Cc lines. The message may have been sent as Bcc, through a mailing list, or to an alias.',
    );
  }
  if (finalMailbox) {
    caveats.push(`The message was then delivered to the mailbox ${finalMailbox}, which is where it appears in your inbox.`);
  }
  if (top.sourceType === 'delivered-to') {
    caveats.push('Delivered-To can record the final mailbox rather than the address the sender used.');
  }

  const sources = unique(envelopeSupport.map((c) => lowerFirst(SOURCE_LABELS[c.sourceType])));
  let rationale: string;
  if (level === 'high') {
    rationale = `Independent headers agree: ${joinList(sources)}.`;
  } else if (level === 'moderate') {
    rationale =
      sources.length > 1
        ? `Found in ${joinList(sources)}, all written by the same system, so there is no independent confirmation.`
        : `Found in one header (${top.header}). No other envelope header confirms it.`;
  } else {
    rationale = `Found only in ${top.header}, which may record the final mailbox rather than the original address.`;
  }

  return {
    ...common,
    status: 'identified',
    level,
    recipient,
    headline: level === 'low' ? 'Possible recipient' : 'Recipient identified',
    rationale,
    supporting,
    conflicting: others,
    ...(finalMailbox ? { finalMailbox } : {}),
    caveats,
  };
}

function multiple(
  common: Omit<Analysis, 'status' | 'level' | 'headline' | 'rationale'>,
  groups: AddressGroup[],
  all: Candidate[],
): Analysis {
  const full = groups.map((g) => ({
    address: g.address,
    candidates: sortCandidates(all.filter((c) => c.address === g.address)),
  }));
  const sameHeaderOnly = new Set(groups.flatMap((g) => g.candidates.map((c) => c.sourceType))).size === 1;
  return {
    ...common,
    status: 'multiple',
    level: 'undetermined',
    headline: 'Multiple possible recipients',
    rationale: sameHeaderOnly
      ? `${groups[0]!.candidates[0]!.header} lists ${groups.length} different addresses, so the message may have reached more than one of them.`
      : 'Envelope headers disagree about the recipient. Review the evidence below; one of these headers may be forged or come from a different hop.',
    conflicting: full,
    caveats: [FORGERY_CAVEAT],
  };
}

function findFinalMailbox(all: Candidate[], recipient: string): string | undefined {
  // Top-most Delivered-To is the last local delivery.
  const delivered = all.filter((c) => c.sourceType === 'delivered-to').sort((a, b) => a.fieldIndex - b.fieldIndex)[0];
  if (delivered && delivered.address !== recipient) return delivered.address;
  // Otherwise the latest Received "for" that differs.
  const latestFor = all
    .filter((c) => c.sourceType === 'received-for')
    .sort((a, b) => (b.relayPosition ?? 0) - (a.relayPosition ?? 0))[0];
  if (latestFor && latestFor.address !== recipient) return latestFor.address;
  return undefined;
}

function collectCandidates(parsed: ParseResult): Candidate[] {
  const out: Candidate[] = [];
  const received = parsed.fields.filter((f) => f.key === 'received');
  // Received fields are prepended, so the last one in the list is the first hop.
  const relayPos = new Map<HeaderField, number>();
  received.forEach((f, i) => relayPos.set(f, received.length - 1 - i));

  let earliestForField: HeaderField | undefined;
  for (let i = received.length - 1; i >= 0; i--) {
    const f = received[i]!;
    if (receivedFor(f.value)) {
      earliestForField = f;
      break;
    }
  }

  const push = (
    f: HeaderField,
    address: string,
    sourceType: SourceType,
    strength: Strength,
    caveats: string[],
    relayPosition?: number,
  ): void => {
    if (isSrsAddress(address)) return;
    out.push({
      address,
      header: f.name,
      sourceType,
      strength,
      rawEvidence: f.raw,
      fieldIndex: f.index,
      ...(relayPosition !== undefined ? { relayPosition } : {}),
      caveats,
    });
  };

  for (const f of parsed.fields) {
    const key = f.key;
    if (key === 'x-antispameurope-recipient') {
      for (const a of extractAllAddresses(f.value)) {
        push(f, a, 'gateway-recipient', 'strong', [
          'Added by a Hornetsecurity gateway for the recipient it accepted the message for.',
        ]);
      }
    } else if (key === 'x-antispameurope-mailarchiv') {
      for (const a of archiveAddresses(f.value)) {
        push(f, a, 'gateway-archive', 'supporting', [
          'Hornetsecurity archive record. Corroborates the gateway recipient but comes from the same system.',
        ]);
      }
    } else if (ENVELOPE_ORIGINAL_HEADERS.has(key)) {
      const value = key === 'original-recipient' ? f.value.replace(/^\s*rfc822\s*;/i, '') : f.value;
      for (const a of extractAllAddresses(value)) {
        push(f, a, 'envelope-original', 'strong', [
          'Records the envelope recipient before alias expansion or forwarding.',
        ]);
      }
    } else if (DELIVERED_TO_HEADERS.has(key)) {
      for (const a of extractAllAddresses(f.value)) {
        push(f, a, 'delivered-to', 'supporting', [
          'Shows a mailbox the message was delivered to. This can be an intermediate or final mailbox, not the original address.',
        ]);
      }
    } else if (key === 'received') {
      const a = receivedFor(f.value);
      if (!a) continue;
      const pos = relayPos.get(f) ?? 0;
      const isEarliest = f === earliestForField;
      push(
        f,
        a,
        'received-for',
        isEarliest ? 'strong' : 'supporting',
        isEarliest
          ? [
              `Earliest relay hop that names a recipient (hop ${pos + 1} of ${received.length}).`,
              'A "for" clause names the recipient of that single hop only.',
            ]
          : [
              `Later relay hop (hop ${pos + 1} of ${received.length}). A different address here usually means an alias or forward.`,
            ],
        pos,
      );
    } else if (key === 'to' || key === 'cc') {
      for (const a of extractAddressList(f.value)) {
        push(f, a, key === 'to' ? 'visible-to' : 'visible-cc', 'weak', [
          'Written by the sender. Shows who was addressed, not which address received this copy.',
        ]);
      }
    }
  }
  return out;
}

/** Addresses after "for:" in a Hornetsecurity archive header. */
function archiveAddresses(value: string): string[] {
  const m = /\bfor\s*:?\s*(.*)$/i.exec(value);
  return m ? extractAllAddresses(m[1] ?? '') : [];
}

function hasRcptToDomain(parsed: ParseResult): boolean {
  return parsed.fields.some((f) => /smtp\.rcpttodomain\s*=/i.test(f.value));
}

function looksLikeMailHeaders(fields: HeaderField[]): boolean {
  const known = new Set([
    'received',
    'from',
    'to',
    'cc',
    'subject',
    'date',
    'message-id',
    'return-path',
    'delivered-to',
    'mime-version',
    'content-type',
    'authentication-results',
    'dkim-signature',
    'x-original-to',
    'envelope-to',
    'x-envelope-to',
    'original-recipient',
  ]);
  return fields.some((f) => known.has(f.key) || f.key.startsWith('x-') || f.key.startsWith('arc-'));
}

function groupByAddress(cands: Candidate[]): AddressGroup[] {
  const map = new Map<string, Candidate[]>();
  for (const c of cands) {
    const list = map.get(c.address) ?? [];
    list.push(c);
    map.set(c.address, list);
  }
  return [...map.entries()]
    .map(([address, candidates]) => ({ address, candidates: sortCandidates(candidates) }))
    .sort((a, b) => compareCandidate(a.candidates[0]!, b.candidates[0]!));
}

function sortCandidates(c: Candidate[]): Candidate[] {
  return [...c].sort(compareCandidate);
}

function compareCandidate(a: Candidate, b: Candidate): number {
  return (
    STRENGTH_ORDER[a.strength] - STRENGTH_ORDER[b.strength] ||
    SOURCE_ORDER.indexOf(a.sourceType) - SOURCE_ORDER.indexOf(b.sourceType) ||
    a.fieldIndex - b.fieldIndex
  );
}

/** Lower-case the first letter for mid-sentence use, but keep acronyms such as SMTP. */
function lowerFirst(s: string): string {
  return /^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s;
}

function unique<T>(xs: T[]): T[] {
  return [...new Set(xs)];
}

function joinList(xs: string[]): string {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

const LEVEL_LABELS: Record<EvidenceLevel, string> = {
  high: 'High',
  moderate: 'Moderate',
  low: 'Low',
  undetermined: 'Undetermined',
};

export function levelLabel(level: EvidenceLevel): string {
  return LEVEL_LABELS[level];
}

/** Plain-text summary for the "Copy evidence" button. Contains no raw header bodies beyond the cited fields. */
export function formatEvidence(a: Analysis): string {
  const lines: string[] = ['MailRoute Inspector result'];
  if (a.recipient) lines.push(`Recipient: ${a.recipient}`);
  lines.push(`Evidence level: ${LEVEL_LABELS[a.level]}`);
  lines.push(`Result: ${a.headline}`);
  lines.push(`Why: ${a.rationale}`);
  if (a.finalMailbox) lines.push(`Delivered to mailbox: ${a.finalMailbox}`);
  if (a.supporting.length) {
    lines.push('', 'Supporting evidence:');
    for (const c of a.supporting) lines.push(`- ${SOURCE_LABELS[c.sourceType]} (${c.header}): ${c.address}`);
  }
  if (a.conflicting.length) {
    lines.push('', a.status === 'multiple' ? 'Possible recipients:' : 'Other addresses seen:');
    for (const g of a.conflicting) {
      const srcs = unique(g.candidates.map((c) => c.header)).join(', ');
      lines.push(`- ${g.address} (${srcs})`);
    }
  }
  if (a.caveats.length) {
    lines.push('', 'Caveats:');
    for (const c of a.caveats) lines.push(`- ${c}`);
  }
  lines.push('', 'Analysed locally. Heuristic evidence level, not proof.');
  return lines.join('\n');
}

export { normaliseAddress };
