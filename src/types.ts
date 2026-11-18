// Shared contract between the parser, the evidence engine, the Outlook
// adapter and the popup. Keep this file free of runtime code.

/** One unfolded header field, in the order it appeared in the input. */
export interface HeaderField {
  /** Header name as written, e.g. "X-Original-To". */
  name: string;
  /** Lower-cased name for matching. */
  key: string;
  /** Unfolded value with leading whitespace trimmed. */
  value: string;
  /** Original text of the field including folded lines, for evidence display. */
  raw: string;
  /** Zero-based position among all parsed fields (0 = topmost). */
  index: number;
  /** One-based line number where the field starts in the input. */
  line: number;
}

export type ParseWarningCode =
  | 'empty'
  | 'no-headers'
  | 'leading-continuation'
  | 'malformed-line'
  | 'truncated-input'
  | 'too-many-fields'
  | 'body-ignored';

export interface ParseWarning {
  code: ParseWarningCode;
  message: string;
  line?: number;
}

export interface ParseResult {
  fields: HeaderField[];
  warnings: ParseWarning[];
  /** True when the input exceeded the size limit and was cut. */
  truncated: boolean;
}

/**
 * Where a candidate address came from. Ordered roughly by how directly the
 * header records the SMTP envelope recipient.
 */
export type SourceType =
  | 'gateway-recipient' // X-antispameurope-recipient (Hornetsecurity)
  | 'gateway-archive' // X-antispameurope-Mailarchiv "for: addr"
  | 'envelope-original' // X-Original-To, Original-Recipient, X-Envelope-To, Envelope-To
  | 'delivered-to' // Delivered-To: intermediate or final mailbox
  | 'received-for' // Received: ... for <addr>
  | 'visible-to' // To:
  | 'visible-cc'; // Cc:

export type Strength = 'strong' | 'supporting' | 'weak';

export interface Candidate {
  /** Normalised, lower-cased address. */
  address: string;
  /** Header name as written in the input. */
  header: string;
  sourceType: SourceType;
  strength: Strength;
  /** The raw header text the address came from. Untrusted: render as text only. */
  rawEvidence: string;
  /** Index of the source field in ParseResult.fields. */
  fieldIndex: number;
  /**
   * For Received headers: 0 is the earliest hop (bottom-most Received),
   * counting upwards. Undefined for other headers.
   */
  relayPosition?: number;
  /** Plain-English notes on what this header does and does not prove. */
  caveats: string[];
}

export type EvidenceLevel = 'high' | 'moderate' | 'low' | 'undetermined';

export type AnalysisStatus =
  | 'identified' // one best-supported recipient
  | 'multiple' // several credible recipients, no single answer
  | 'visible-only' // only To/Cc present; recipient shown as Low
  | 'none' // headers parsed but no recipient evidence
  | 'empty' // no input
  | 'invalid'; // input does not look like headers

export interface AddressGroup {
  address: string;
  candidates: Candidate[];
}

export interface Analysis {
  status: AnalysisStatus;
  level: EvidenceLevel;
  /** The best-supported original recipient, when status is identified or visible-only. */
  recipient?: string;
  /** Short headline, e.g. "Recipient identified". */
  headline: string;
  /** One or two plain-English sentences explaining the level. */
  rationale: string;
  /** Candidates that support `recipient`, strongest first. */
  supporting: Candidate[];
  /** Other credible addresses that compete with, or replace, `recipient`. */
  conflicting: AddressGroup[];
  /** Final mailbox if the headers show delivery to a different address (alias or forward). */
  finalMailbox?: string;
  /** Visible To and Cc addresses, for context. */
  visibleRecipients: string[];
  /** Caveats that apply to the whole result. */
  caveats: string[];
  /** Parser warnings passed through for display. */
  warnings: ParseWarning[];
  /** All candidates found, in field order. */
  candidates: Candidate[];
}

/** Result returned from the injected Outlook page scan. */
export type OutlookScanResult =
  | { kind: 'headers'; text: string; source: 'dialog' | 'selection' | 'page'; origin: string }
  | { kind: 'ambiguous'; count: number; origin: string }
  | { kind: 'not-found'; origin: string; isOutlook: boolean }
  | { kind: 'unsupported'; reason: string };
