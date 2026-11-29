# MailRoute Inspector

A privacy-first Chrome and Brave extension that tells you which of your addresses an email was sent to, using its raw internet headers.

> Status: 0.1.0, in development. The paste-headers flow is the reliable path. Outlook on the web detection is best effort. It works in Chrome and Brave on `outlook.cloud.microsoft` (tested 18 November 2026).

![MailRoute Inspector popup](docs/screenshots/popup-light.png)

## The problem

If several addresses (say `info@`, `software@` and `sales@`) are aliases or forwarders into one Microsoft 365 mailbox, Outlook on the web shows the final mailbox. It hides the address the sender actually used. The headers still record it, but reading them by hand is slow.

MailRoute Inspector reads the headers locally, picks the best-supported original recipient, shows the evidence, and says plainly when the evidence is weak or contradictory. It never invents an address.

## Features

- **One answer, with reasons.** A large, copyable recipient address, an evidence level and a short plain-English rationale.

- **Evidence you can check.** Each supporting header is listed with its raw text and what it does and does not prove.

- **Honest about doubt.** Conflicting indicators show "Multiple possible recipients", not a guess. A visible `To` line alone is marked Low.

- **Works anywhere.** Paste headers from Outlook, Gmail, Thunderbird or any other client. No Outlook tab needed.

- **Outlook on the web shortcut.** "Detect from page" reads an open *View message details* dialog, or header text you have selected. It refuses to mix two messages.

- **Private by design.** No network requests, no storage of headers, no analytics, no remote code. Two permissions: `activeTab` and `scripting`.

- Light and dark themes, full keyboard use, screen reader labels.

## How it decides

The parser unfolds headers, stops at the first blank line, and collects every candidate address with its source. The evidence engine then weighs them in this order:

| Header | What it records | Strength |
| --- | --- | --- |
| `X-antispameurope-recipient` | Hornetsecurity gateway's accepted recipient | Strong |
| `X-Original-To`, `Original-Recipient`, `X-Envelope-To`, `Envelope-To` | Envelope recipient before alias expansion | Strong |
| Earliest `Received: ... for <addr>` | Recipient of the first relay hop that names one | Strong |
| `X-antispameurope-Mailarchiv` (`for: addr`) | Hornetsecurity archive record | Supporting |
| Later `Received ... for`, `Delivered-To` | Forward targets and final mailboxes | Supporting |
| `To`, `Cc` | What the sender wrote | Weak |

Never treated as recipients: `Return-Path`, `From`, `Reply-To`, `Sender`, `smtp.mailfrom`, SRS-rewritten addresses, `Message-ID`, and `smtp.rcpttodomain` (a domain is not an address).

| Level | Meaning |
| --- | --- |
| **High** | Two or more independent envelope or gateway sources agree. |
| **Moderate** | One strong source, or gateway headers from a single system. |
| **Low** | Only `Delivered-To` or the visible `To` line. |
| **Undetermined** | Sources disagree, or there is no recipient evidence. |

Levels are heuristic. Headers are not signed, and a sender can forge any header added before the message reached your own servers. This is a recipient finder, not a phishing or authenticity checker.

## Install

The extension is not on the Chrome Web Store yet. You build it from this repo and load it unpacked. Brave and Chrome both use the same build.

```bash
git clone https://github.com/solrevdev/mailroute-inspector.git
cd mailroute-inspector
npm ci
npm run build        # writes the extension to dist/
```

Then, in either browser:

1. Open `brave://extensions` (Brave) or `chrome://extensions` (Chrome).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and pick the `dist/` folder.
4. Open the extensions menu (puzzle icon) and pin **MailRoute Inspector**.

After you pull changes, run `npm run build` again and click the reload icon on the extension's card. `npm run dev` rebuilds on every save.

### Where to load it

| Browser | Use | Notes |
| --- | --- | --- |
| Brave | Daily use | Primary target. Load unpacked from `dist/`. |
| Chrome, "Dev Agents" profile | Testing, and AI-assisted visual checks | Remove it from this profile once stable if you like. |
| Chrome, other profiles | Optional | Same steps. |

The extension ID of an unpacked extension comes from the folder path, so it changes if you move the repo. Nothing in the extension depends on its ID.

### Distribution options

1. **Local unpacked (now).** Load `dist/` from your clone. Best for a personal tool: you control every update.
2. **GitHub Releases.** Pushing a `vX.Y.Z` tag builds `mailroute-inspector-vX.Y.Z.zip` and attaches it to a release. Unzip it anywhere and load that folder unpacked. Useful for a second machine without Node.
3. **Chrome Web Store (later, optional).** Upload the same ZIP. Brave installs from the Chrome Web Store too, so one listing covers both. The code already meets the store's rules: Manifest V3, no remote code, minimal permissions and a privacy policy. See [docs/RELEASING.md](docs/RELEASING.md).

## Use

### Paste headers (works on any page)

1. In Outlook on the web, open the message.
2. Choose **…** (More actions) > **View** > **View message details**.
3. Select all the header text and copy it.
4. Click the MailRoute Inspector icon and paste. It analyses at once.
5. Click **Copy** to copy the address, or **Copy evidence** for a plain-text summary.

Other clients: Gmail calls it *Show original*; Thunderbird calls it *View Source*. Paste the part above the first blank line, or paste the lot; the body is ignored.

### Detect from page (Outlook, best effort)

Open **View message details** for one message, then click the icon and **Detect from page**. The extension reads only the visible dialog text or your current selection, and only after you click. If it finds no headers, or headers from more than one message, it says so and asks you to paste instead. See [docs/OUTLOOK_LIMITATIONS.md](docs/OUTLOOK_LIMITATIONS.md).

## Use it in the browser

No extension? Open [solrevdev.com/mailroute-inspector](https://solrevdev.com/mailroute-inspector/) in any browser, including Safari and phones, and paste the headers. It runs the same code as the popup, without **Detect from page**.

The page sends nothing. Its content security policy sets `connect-src 'none'`, so it cannot make network requests, which you can check in DevTools. Pasted headers vanish when you reload. See [PRIVACY.md](PRIVACY.md#the-web-page).

## Permissions

| Permission | Why |
| --- | --- |
| `activeTab` | Grants access to the current tab only, only after you click the toolbar icon, and only until you leave the page. Used by **Detect from page**. |
| `scripting` | Runs one small function in that tab to read the visible message-details text. Nothing stays behind in the page. |

No host permissions, no `storage`, no `clipboardRead`, no `webRequest`, no background service worker. Copying uses the standard clipboard API from your click. Full details: [PRIVACY.md](PRIVACY.md) and [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

## Limitations

- Outlook on the web changes its page often. Detection reads visible text, so it may stop finding the dialog. Pasting always works.
- Outlook may strip some headers, such as `X-Original-To`, before showing them. If the headers do not record the original address, nothing can recover it.
- Pasted text cannot prove which headers your own servers added. Forged headers can mislead any header tool.
- The extension runs in desktop Chrome and Brave only. It is not tested in Edge, Firefox or mobile browsers. Use the web page there.

## Roadmap

Planned features each have a spec in [docs/specs/](docs/specs/README.md) and a linked issue.

| Feature | Status |
| --- | --- |
| [Gmail support](docs/specs/001-gmail-support.md): Detect from *Show original*, plus-address notes | Planned |
| [Outlook add-in](docs/specs/002-outlook-add-in.md): headers without opening *View message details* | Parked: the tenant blocks custom add-ins |
| [Firefox](docs/specs/003-firefox.md): same extension, signed for Firefox | Idea |
| [Hosted web page](docs/specs/004-web-page.md): paste headers at [solrevdev.com/mailroute-inspector](https://solrevdev.com/mailroute-inspector/), nothing to install | Done |

For similar tools and how this one differs, see [docs/PRIOR_ART.md](docs/PRIOR_ART.md).

## Develop

```bash
npm run dev          # rebuild dist/ on change
npm test             # unit tests (Vitest)
npm run test:e2e     # build both targets, then browser tests (Playwright)
npm run build:web    # build the web page into dist-web/
npm run preview:web  # serve dist-web/ at http://localhost:4174/
npm run lint
npm run typecheck
npm run check        # lint, typecheck, test and build
npm run package      # release ZIP in release/
npm run icons        # regenerate PNG icons from src/assets/icon.svg
```

Test fixtures use `example.com`, `example.net` and `example.org` only. Never commit real headers, addresses, tenant IDs or Message-IDs. See [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/TESTING.md](docs/TESTING.md).

| Folder | Contents |
| --- | --- |
| `src/parser/` | Pure header parser and address helpers |
| `src/evidence/` | Evidence engine and levels |
| `src/outlook/` | Page scan injected on click |
| `src/popup/` | Toolbar popup, also used by the web page |
| `src/web/` | Web page HTML and wider layout CSS |
| `src/assets/` | Source SVG icons |
| `public/` | `manifest.json` and generated PNG icons |
| `tests/` | Unit tests, fixtures and Playwright tests |
| `docs/` | Architecture, testing, threat model, Outlook notes, releasing, feature specs, original project brief |

## Releasing

Bump the version in `package.json` and `public/manifest.json`, update [CHANGELOG.md](CHANGELOG.md), then push a tag such as `v0.1.0`. CI builds the ZIP and creates the GitHub Release. The web page deploys on every push to `main`. Steps for the Chrome Web Store are in [docs/RELEASING.md](docs/RELEASING.md).

## References

- [Chrome extensions: develop](https://developer.chrome.com/docs/extensions/develop)
- [chrome.action](https://developer.chrome.com/docs/extensions/reference/api/action)
- [chrome.scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting)
- [Permissions list](https://developer.chrome.com/docs/extensions/reference/permissions-list)
- [View internet message headers in Outlook](https://support.microsoft.com/en-us/outlook/view-internet-message-headers-in-outlook)

Not affiliated with Microsoft or Hornetsecurity. Product names belong to their owners.

## Licence

[MIT](LICENSE)
