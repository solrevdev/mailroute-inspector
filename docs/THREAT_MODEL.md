# Threat model

This document lists what the extension protects, who might attack it, how it defends itself and what risks remain. The hosted web page has its own section at the end.

## Assets

- **Header text.** Raw headers hold addresses, internal host names, IP addresses and routing data. They may be personal or confidential.
- **Mailbox content in the active tab.** When the user runs detection in Outlook, the page holds far more than headers.
- **The result.** People act on the recipient the extension reports, for example to decide which alias was targeted.
- **The extension package.** A changed ZIP could do anything the permissions allow.

## Adversaries

- **Email senders who forge headers.** Anyone can write any header, including `X-Original-To`, `Received ... for` or a gateway header, before the message reaches your servers.
- **Hostile page content.** The active tab may be any website. Its DOM may contain text built to look like headers, script payloads, or several fake dialogs.
- **Hostile header content.** Header values may contain HTML, scripts, control characters or very long lines meant to break rendering or exhaust resources.
- **Supply-chain attackers.** A compromised dependency, build step or release workflow could change the shipped code.

## Mitigations

### Forged headers

- The evidence engine gives levels, not proof. The popup and docs call the result heuristic.
- High needs two or more independent envelope or gateway indicators that agree. One indicator gives Moderate at most. `To` and `Cc` alone give Low.
- Conflicting strong indicators give Undetermined and list every candidate. The engine never picks one silently.
- Sender-side fields are never recipients: `Return-Path`, `From`, `Reply-To`, `Sender`, `smtp.mailfrom`, SRS addresses and Message-ID. `smtp.rcpttodomain` gives a domain, never an address.
- `Delivered-To` is treated as a possible final mailbox, not as the original recipient.
- For `Received ... for`, the engine prefers the earliest hop and records the position.

### Hostile page DOM

- The extension runs nothing in a page until the user clicks the toolbar icon and then **Detect from Outlook**. `activeTab` limits access to that tab.
- The injected function reads text only, from a visible message-details dialog or the user's selection. It does not read cookies, storage or network traffic, and it does not call Outlook APIs.
- If it finds two or more header blocks, it refuses to guess.
- It returns plain data. The popup treats that data as untrusted, the same as pasted text.

### Hostile header content

- The popup renders all header text with `textContent`. It never uses `innerHTML` with data.
- The content security policy allows only extension scripts and blocks objects, base URL changes and form posts.
- The parser caps input size and field count, and warns when it cuts input.
- The parser stops at the first blank line, so message bodies and links are never parsed.

### Data leaks

- No network code, no analytics and no host permissions.
- No storage of headers or results. The popup's memory is freed when it closes.
- Clipboard writes happen only from a user click. The extension never reads the clipboard.

### Supply chain

- Few dependencies, all dev-only, pinned in `package-lock.json`. Installs use `npm ci`.
- No runtime dependencies are bundled from remote sources.
- Output is not minified, so reviewers can read the shipped code.
- CI runs lint, typecheck, tests and build on every push. The release workflow runs the same checks before it packages, and publishes a SHA-256 for the ZIP.

## Residual risks

- **Pasted text cannot prove which servers added which headers.** Only headers added by your own receiving servers are trustworthy, and the extension cannot tell those apart from forged ones. A careful forger can reach High.
- **Gateway header formats can change.** If Hornetsecurity or another vendor changes a header, results may drop to a lower level or miss evidence.
- **Outlook DOM changes.** Detection may stop working, or in the worst case read the wrong block of text. The refusal to guess on two blocks limits but does not remove this risk.
- **Hostile pages can feed fake headers.** On a page that is not Outlook, a page author can craft text that the injected function returns. The result is only as good as the input.
- **Copied data leaves the extension.** Once the user copies an address or evidence, other apps can read the clipboard.
- **Browser or extension compromise.** If the browser profile is compromised, these mitigations do not help.
- **Unverified real Outlook behaviour.** Detection has been tested only against synthetic fixture pages until a real test is recorded in [TESTING.md](TESTING.md).

## Hosted web page

The page at `https://solrevdev.com/mailroute-inspector/` runs the popup code as a static GitHub Pages site. It has no Detect, so it never reads another tab. The parser, evidence engine and `textContent` rendering protect it as they do the popup.

### Threats

- **Account takeover.** Whoever controls the `solrevdev` GitHub account controls the page, and could serve code that sends pasted headers away.
- **Changed hosted code.** Users must trust that the page serves the repo's code, not something else.
- **A third-party script or request.** An analytics tag, web font or CDN script would add a party that sees visits or could run code.
- **Framing.** A meta tag cannot set `frame-ancestors`, and Pages cannot set headers, so another site can show the page in a frame.
- **Users wary of pasting into a web page.** They may not trust it, even though it sends nothing.

### Mitigations

- Two-factor login stays on for the GitHub account.
- The repo is public, and only CI builds and deploys the page, after lint, typecheck, unit tests and the `web` Playwright tests pass. Anyone can compare the live files with the repo.
- The build adds a strict CSP meta tag: `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; form-action 'none'; base-uri 'none'`. `connect-src 'none'` blocks every network request from the page's code, and anyone can check that in DevTools.
- No analytics, cookies, fonts or third-party assets.
- Pasted headers live only in page memory and vanish on reload.
- An e2e test fails if any request leaves the page after load while pasting and copying.

### Residual risks

- **Account compromise beats the CSP.** An attacker who controls the repo can change the CSP too. Two-factor login is the main defence.
- **Framing.** Low risk. The page has no actions worth hijacking: no login, no settings and nothing it sends.
- **GitHub sees visits.** GitHub Pages may log IP addresses and user agents, as for any Pages site. It never sees pasted headers.
- **The page can run ahead of the extension.** It deploys on every push to `main`, the extension only from tags. Both run the same tested code, so this matters for support, not security.
