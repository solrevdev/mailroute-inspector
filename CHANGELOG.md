# Changelog

All notable changes to this project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - Unreleased

### Added

- Toolbar popup that finds the best-supported original recipient from pasted raw headers.
- Header parser with folding, repeated and mixed-case fields, CRLF and LF, size limits and malformed input warnings.
- Evidence engine with High, Moderate, Low and Undetermined levels, supporting evidence, conflicting candidates and caveats.
- Support for `X-antispameurope-recipient`, `X-antispameurope-Mailarchiv`, `X-Original-To`, `Original-Recipient`, `X-Envelope-To`, `Envelope-To`, `Received ... for`, `Delivered-To`, `To` and `Cc`.
- Copy recipient and Copy evidence buttons.
- Best-effort **Detect from Outlook** that reads only a visible message-details dialog or the selected text. Not yet verified against real Outlook.
- Light and dark themes and keyboard support.
- Unit tests, end-to-end tests against synthetic fixture pages, CI and a release workflow.
- Documentation: architecture, testing, threat model, Outlook limitations, releasing and privacy policy.

[Unreleased]: https://github.com/solrevdev/mailroute-inspector/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/solrevdev/mailroute-inspector/releases/tag/v0.1.0
