> Original project brief, kept for reference. Real addresses and domains have been replaced with reserved example values. The code and docs are now the source of truth where they differ.

# MailRoute Inspector - Project Development Prompt

You are a senior TypeScript/Chromium-extension engineer, defensive security engineer and UX designer. Build a functioning, polished, open-source Chrome and Brave extension named **MailRoute Inspector**, suitable for a GitHub project and potential Chrome Web Store release. Implement and test working code in this repository. Do not stop after writing a plan. Use UK English.

## The problem

Several incoming addresses (e.g. `sales@`, `software@`) are aliases or forwarders into a final Microsoft 365 inbox (`inbox@`). Outlook on the web may display the final mailbox and hide the originally addressed recipient. The extension should rapidly identify the best-supported original or earliest recorded recipient, explain the evidence and uncertainty, and never invent an address.

An observed real-world example had these agreeing header indicators:
- `To: software@example.com`
- Google's SMTP `Received: ... for <software@example.com>`
- `X-antispameurope-recipient: software@example.com`
- `X-antispameurope-Mailarchiv: ... for: software@example.com`

Do **not** commit actual company addresses, user email data, tenant IDs, Message-IDs, or real headers as test fixtures. Use fictional `example.com` addresses.

## UX and appearance

Create a beautiful, small (~380px) browser action popup, clear typography, light/dark themes, keyboard accessibility, and an original envelope+route/magnifier icon (SVG plus PNG sizes 16/32/48/128). Do not imply affiliation with Microsoft or Hornetsecurity.

Default view:
- Title: MailRoute Inspector
- Tagline: Which address received this email?
- Prominent recipient address with one-click Copy
- Evidence level: High / Moderate / Low / Undetermined, plus plain-English rationale
- Expandable supporting header evidence and conflicting candidates
- `Detect from Outlook` (best effort), `Paste headers`, `Copy evidence`, `Clear`
- Concise `Analysed locally - no email data sent` privacy note
- Honest empty/unsupported/error states, no false success

One-click convenience matters, but correctness matters more.

## The two workflows

**1. Paste headers (reliable MVP, must work on any website):**
User copies raw internet headers from Outlook, pastes into popup, and immediately sees the best-supported recipient. Automatically analyse on paste if straightforward. Optionally add a user-initiated clipboard-read button only if permission requirements and browser support justify it; otherwise keep normal paste as primary. Never persist raw headers by default.

**2. Outlook on the web (best effort):**
Support verified Outlook Web origins such as `outlook.office.com`. When user explicitly clicks the extension, detect whether the *raw internet headers for the selected message* are available in an accessible message-details DOM/dialog. Parse only if available and unambiguously associated with the selected message. Do not silently scrape private APIs, intercept authenticated Microsoft traffic, store tokens, or assume the displayed `To` is original SMTP recipient. If headers are inaccessible, show short instructions: open message > `...` > View > View message details > copy headers > paste into extension. Do not claim automatic access without testing. Handle threads/multiple messages without mixing headers. Maintain useful behaviour when Outlook's DOM changes.

## Parser and evidence engine

Write a pure, deterministic and well-tested TypeScript parser, independent of Outlook and UI. Support RFC 5322-style folding, repeated/case-insensitive headers, CRLF/LF, long headers, multiple Received hops and malformed/truncated text. Stop header parsing at first blank line and don't analyse body or external links.

Collect candidate recipient addresses together with header name, raw evidence, parsed value, source type, relay position, significance and caveats. Interpret these in context (not a naive first-match regex). Recognise:

1. Hornetsecurity `X-antispameurope-recipient` - strong gateway recipient evidence.
2. Hornetsecurity `X-antispameurope-Mailarchiv` recipient text - corroboration.
3. `X-Original-To`, `Original-Recipient`, `X-Envelope-To`, `Envelope-To`, and documented equivalent envelope/alias fields.
4. `Delivered-To` - may represent intermediate or final mailbox; do not automatically call it original.
5. `Received: ... for <address>` annotations - consider which hop is earliest and whether there are subsequent forwards.
6. `To` and `Cc` - presentation-only evidence, never claim proof of SMTP envelope recipient.

Never mistake `Return-Path`, `From`, `Reply-To`, `smtp.mailfrom`, sender rewriting scheme (SRS), Message-ID or `smtp.rcpttodomain` (domain only) for the full recipient address. Distinguish visible header recipient, observed envelope destination and actual final mailbox delivery.

Do not treat unverified header text as cryptographically trusted. If indicators agree, present a High heuristic evidence level with relevant caveats. One strong indicator may produce Moderate. Visible `To` alone produces Low. Contradictory convincing indicators produce Multiple possible recipients / Undetermined, not a fabricated definite answer. Don't invent numeric certainty percentages. No sender-authenticity or phishing verdict: this is a recipient-finding utility.

## Privacy and security

- Manifest V3; Chrome and Brave desktop.
- TypeScript and lightweight Vite or comparable reproducible setup.
- No backend, tracking, analytics, outgoing telemetry, external scripts/fonts, remote code or mailbox monitoring.
- Prefer `activeTab` and `scripting` for user-initiated targeted actions, rather than broad host permissions.
- Justify every permission in README; do not request persistent clipboard access or broad webRequest access unnecessarily.
- No Graph API, OAuth, credentials or undocumented internal Outlook endpoints in v1.
- Treat all mail-derived content as untrusted plain text; no `innerHTML`, eval or HTML execution.
- No production console logs of addresses or raw header data.
- Never follow header URLs.
- No persistent storage of raw mail data; if storing preferences, use local-only storage with minimal scope.
- All extension assets are bundled, MV3 Content Security Policy compatible, and executable offline.
- Adhere to applicable Chrome Web Store privacy, permissions and remote-code requirements.

## Testing

Use Vitest or equivalent for unit tests; browser smoke tests with Playwright or equivalent where practical. Commit only sanitised fixtures. At minimum cover:
- Hornetsecurity recipient + archive + matching `To` and `Received for` => `software@example.com`
- `X-Original-To` differs from final `Delivered-To`
- forwarding chain with multiple `Received for` entries
- SRS-rewritten `Return-Path` ignored
- no envelope fields, only `To` => Low, explicitly qualified
- Bcc delivery, missing `To`
- conflicting strong recipient indicators => ambiguity clearly shown
- multiple recipients
- malformed, folded, duplicated and mixed-case fields
- line-ending variations, oversized input
- `smtp.rcpttodomain` alone must never generate an address
- HTML/script payloads safely rendered as text
- Outlook headers not accessible => helpful paste fallback
- multiple messages in conversation => don't mix recipients.

Create a synthetic local Outlook-like fixture page for repeatable tests, but distinguish it clearly from real Outlook compatibility testing. Document installation at `chrome://extensions` and `brave://extensions` (Developer mode > Load unpacked), pinning icon, visual checks, accessibility and testing with real Outlook non-sensitive test mail.

ChatGPT/Claude browser assistants can optionally help with visual QA and click-through tests, but don't grant them organisational email content/headers, secrets, tenant data or authenticated mailbox access without explicit approval. AI-based visual inspection is not a replacement for automated tests or manual verification.

## Deliverables

Create a proper repository with:
- `README.md` (features, usage, install, permissions, caveats, screenshots once available)
- `LICENSE` (MIT default), `CONTRIBUTING.md`, `SECURITY.md`, `PRIVACY.md`, `CHANGELOG.md`
- `.gitignore`, lockfile, TypeScript/build/lint/test configuration
- `.github/workflows/ci.yml` running lint, typecheck, tests and build on PR/push
- `docs/ARCHITECTURE.md`, `docs/TESTING.md`, `docs/THREAT_MODEL.md`, `docs/OUTLOOK_LIMITATIONS.md`
- `src/parser/`, `src/evidence/`, `src/outlook/`, `src/popup/`, `src/assets/`
- `tests/fixtures/`, actual tests, valid `manifest.json` in built extension
- generated icon PNGs and source SVG
- reproducible `npm run build`, `npm test`, `npm run lint`, `npm run typecheck`
- a packaged extension ZIP for release, built locally, no embedded secrets.

Use minimal dependencies. Document CI and how to publish future releases. Use `example.com` for all public fixture recipient addresses.

## Milestones: build in this order

**M1 - working MVP:** Build popup/icons, paste-header flow, robust parser, evidence engine, copy action, real tests, Chrome/Brave unpacked package and documentation. The user should get `software@example.com` from the sample below.

**M2 - Outlook convenience:** Add explicitly invoked, limited-scope extraction from a visible raw-header details view where feasible. Always offer paste fallback. Never mark Outlook auto-detection as verified without testing in the real application.

**M3 - production polish:** Accessibility, dark mode, edge cases, security/privacy audit, screenshots, CI, documentation and release ZIP.

Golden fixture:
```text
Received: from mail.example.net by gateway.example.org with ESMTP for <software@example.com>; Tue, 17 Nov 2026 00:14:52 +0000
From: Notifications <notification@example.net>
To: software@example.com
Subject: Service update
Message-ID: <sample@example.net>
X-antispameurope-recipient: software@example.com
X-antispameurope-Mailarchiv: E-Mail archived for: software@example.com
Return-Path: <bounce@example.net>
```

**Acceptance criteria:** Install in Chrome/Brave, click polished icon, paste example headers, identify `software@example.com` (not `bounce@example.net`), show why, copy it, handle contradictory inputs honestly, avoid leaking or persisting headers, and provide a graceful fallback in Outlook when header extraction is impossible. Tests/build must pass.

On completion, report exactly which files were created, command/test results, which features were actually tested in Chrome and Brave (versus simulated), known Outlook limitations, security decisions and remaining TODOs.

**Begin implementing Milestone 1 immediately.** Do not respond only with a design, a plan or pseudocode.

## Current official references (recheck at implementation time)

- https://developer.chrome.com/docs/extensions/develop
- https://developer.chrome.com/docs/extensions/reference/api/action
- https://developer.chrome.com/docs/extensions/reference/api/scripting
- https://developer.chrome.com/docs/extensions/reference/api/sidePanel
- https://developer.chrome.com/docs/extensions/reference/permissions-list
- https://support.microsoft.com/en-us/outlook/view-internet-message-headers-in-outlook
