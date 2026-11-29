# Architecture

MailRoute Inspector is a Manifest V3 extension with one page: the toolbar popup. All parsing and analysis run in the popup. There is no background service worker, no content script that runs on its own, and no network code.

The same code also builds a static web page, served at `https://solrevdev.com/mailroute-inspector/`. See [Two build targets](#two-build-targets).

## Modules

| Path | Role |
| --- | --- |
| `src/types.ts` | Shared types. No runtime code. The contract between every other module. |
| `src/parser/` | Pure function that turns raw header text into a list of `HeaderField` values plus warnings. Handles folding, CRLF and LF, repeated and mixed-case names, size limits, and stops at the first blank line so the body is never read. No DOM, no browser APIs. |
| `src/evidence/` | Pure function that turns parsed fields into an `Analysis`. Extracts candidate addresses from recipient headers, ranks them, groups them by address, detects conflicts and assigns an evidence level. No DOM, no browser APIs. |
| `src/outlook/` | The function injected into the active tab by **Detect from Outlook**, and the popup-side code that calls it. Returns an `OutlookScanResult`. |
| `src/popup/` | Popup HTML, CSS and TypeScript. Wires input, buttons and copy actions, and renders an `Analysis` as text nodes. The web page uses the same `main.ts` and `styles.css`. |
| `src/web/` | Web page HTML (`index.html`) and `web.css` for a wider layout. |
| `src/assets/` | Icon source SVG. PNG sizes 16, 32, 48 and 128 are generated into `public/icons/` by `npm run icons`. |
| `public/manifest.json` | The extension manifest. Vite copies `public/` into `dist/` unchanged. |

The parser and evidence engine have no dependency on Outlook or the UI. That keeps them deterministic and lets the unit tests cover them fully in Node.

## Data flow

### Paste headers

1. The user pastes text into the popup.
2. The popup calls the parser, which returns `ParseResult`.
3. The popup passes the fields to the evidence engine, which returns `Analysis`.
4. The popup renders the result. Header text is inserted with `textContent`, never as HTML.
5. When the popup closes, the browser discards everything. Nothing is stored.

### Detect from Outlook

1. The user clicks the toolbar icon. This grants `activeTab` for the current tab.
2. The user clicks **Detect from Outlook**.
3. The popup calls `chrome.scripting.executeScript` with a single self-contained function. The function runs once in the page and returns plain data.
4. The function looks for a visible message-details dialog that contains header text. If it finds exactly one, it returns that text. If the user has selected text, it can return the selection instead. If it finds two or more header blocks, it returns `ambiguous` and does not guess. If it finds none, it returns `not-found`.
5. The popup feeds any returned text into the same parser and evidence engine as the paste flow.
6. If detection fails, the popup shows the manual steps for copying headers from Outlook.

The page function returns text only. The popup treats that text as untrusted input in the same way as pasted text.

### Copy

Copy buttons call `navigator.clipboard.writeText` from the click handler. A user click is required, so no clipboard permission is needed. The extension never reads the clipboard.

## Permissions

- `activeTab`: temporary access to the current tab, granted only when the user clicks the toolbar icon.
- `scripting`: needed to run the one-off read in that tab.

There are no `host_permissions`. The extension cannot touch any page until the user clicks its icon, and then only the active tab.

## Why there is no background worker

The extension has nothing to do when the popup is closed. A service worker would add a long-lived context, a second place where data could linger, and more for a reviewer to check, with no gain. Every action starts from a click in the popup, and the popup can call `chrome.scripting` itself.

## Content security policy

`extension_pages` allows scripts from the extension only (`script-src 'self'`) and blocks objects, base URL changes and form posts. Vite bundles all code, so the extension loads no remote scripts. MV3 forbids remote code in any case.

## Build

- Vite builds `src/popup/popup.html` and its imports into `dist/`, and copies `public/` (manifest and icons) alongside.
- `npm run build` runs `tsc --noEmit` first, so type errors stop the build.
- Output is not minified and has no source maps. Readable code makes store review and audit easier, and the bundle is small.
- The build target is Chrome 120, matching `minimum_chrome_version`.
- `npm run package` zips the contents of `dist/` into `release/` with `manifest.json` at the root. See [RELEASING.md](RELEASING.md).

## Two build targets

One codebase builds two outputs. The parser, evidence engine and popup code are shared.

| Target | Command | Config | Output | Ships as |
| --- | --- | --- | --- | --- |
| Extension | `npm run build` | `vite.config.ts` | `dist/` | ZIP on a GitHub Release, from a `v*` tag |
| Web page | `npm run build:web` | `vite.web.config.ts` | `dist-web/` | GitHub Pages, on every push to `main` |

The web build differs in three ways:

- **Entry.** `src/web/index.html` loads `src/popup/main.ts`, `src/popup/styles.css` and `src/web/web.css`. A web page cannot read another tab, so the page has no Detect button and `main.ts` treats it as optional. The page links to the extension's install steps in its place, and the "How to get headers" steps for Outlook, Gmail and Thunderbird.
- **Paths.** `base: './'` gives relative asset paths, so the page works under `/mailroute-inspector/`.
- **CSP.** The build adds a `<meta http-equiv="Content-Security-Policy">` tag: `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; form-action 'none'; base-uri 'none'`. Only the build adds it, because the policy would block the Vite dev server's live-reload connection. A meta tag cannot set `frame-ancestors`, and GitHub Pages cannot set headers, so the page can be framed. See [THREAT_MODEL.md](THREAT_MODEL.md#hosted-web-page).

`npm run preview:web` serves `dist-web/` at `http://localhost:4174/`.
