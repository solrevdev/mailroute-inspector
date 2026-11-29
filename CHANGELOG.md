# Changelog

All notable changes to this project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Hosted web page at <https://solrevdev.com/mailroute-inspector/>. It reuses the popup code, links to the extension in place of **Detect from page**, and shows how to get headers in Outlook, Gmail and Thunderbird.
- `npm run build:web` and `npm run preview:web` build and serve the page from `dist-web/`.
- A strict content security policy on the page, with `connect-src 'none'`, so it cannot send data anywhere.
- A `pages.yml` workflow that tests the page and deploys it to GitHub Pages on every push to `main`.
- A `web` Playwright project, run in CI, that checks the golden result, XSS payloads, the CSP and that no request leaves the page.

### Fixed

- CI, Pages and release builds now check out Git LFS files, so they ship real icons, not LFS pointer files.

## [0.1.0] - Unreleased

### Added

- Toolbar popup that finds the best-supported original recipient from pasted raw headers.
- Header parser with folding, repeated and mixed-case fields, CRLF and LF, size limits and malformed input warnings.
- Evidence engine with High, Moderate, Low and Undetermined levels, supporting evidence, conflicting candidates and caveats.
- Support for `X-antispameurope-recipient`, `X-antispameurope-Mailarchiv`, `X-Original-To`, `Original-Recipient`, `X-Envelope-To`, `Envelope-To`, `Received ... for`, `Delivered-To`, `To` and `Cc`.
- Copy recipient and Copy evidence buttons.
- Best-effort **Detect from Outlook** that reads only a visible message-details dialog or the selected text. Tested once in Chrome on `outlook.cloud.microsoft`.
- Light and dark themes and keyboard support.
- Unit tests, end-to-end tests against synthetic fixture pages, CI and a release workflow.
- Documentation: architecture, testing, threat model, Outlook limitations, releasing and privacy policy.

### Fixed

- Read past the blank lines that Outlook's message-details view puts inside folded headers, instead of stopping early.
- Skip the dialog title above the first header without a warning.
- Drop the dialog's Close button text after the headers, which made the parser stop early.
- The "treated as the message body" warning now quotes the line where parsing stopped.
- Wrap a long recipient after the @, not at a hyphen in the domain.

[Unreleased]: https://github.com/solrevdev/mailroute-inspector/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/solrevdev/mailroute-inspector/releases/tag/v0.1.0
