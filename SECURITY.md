# Security policy

## Reporting a vulnerability

Report security issues privately through GitHub's private vulnerability reporting:

1. Open the repository's **Security** tab.
2. Choose **Report a vulnerability**.
3. Describe the issue, the steps to reproduce it and the impact you expect.

Do not open a public issue for a security problem. Do not include real email headers or other personal data in your report. Use synthetic `example.com` headers to show the issue.

We aim to reply within 7 days. We will tell you when a fix ships and credit you in the changelog unless you ask us not to.

## Supported versions

Only the latest release receives fixes.

## Scope

In scope:

- Script injection or HTML injection through header text, selected text or page content shown in the popup.
- Any path by which header text, addresses or page content leaves the browser, or persists after the popup closes.
- The injected page function reading more than the visible message-details dialog or the user's selection.
- Use of permissions beyond `activeTab` and `scripting`, or access to tabs the user did not activate.
- Faults in the evidence engine that report a sender-side address (such as `Return-Path` or an SRS address) as the recipient.
- Weaknesses in the build or release pipeline that could change the published ZIP.

Out of scope:

- Senders forging headers. The extension reads unverified text and says so. See [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).
- Outlook DOM changes that stop detection from working. Report these as normal bugs.
- Issues that need a compromised browser, operating system or extension install.
- Bugs in Chrome, Brave or Outlook themselves.
