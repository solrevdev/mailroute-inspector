# 004: Web page and bookmarklet

Status: Idea | Issue: #4 | Updated: 2026-11-18

## Goal

People who cannot or will not install an extension can still use the engine:

1. **Web page.** A static page with the popup's paste box, served from GitHub Pages. Works in any browser, including Safari and on phones.
2. **Bookmarklet.** A bookmark that, clicked on an open *Message details* dialog, reads the headers and shows the result in an overlay.

## Out of scope

- Any server code. Both run entirely in the browser.

## Design

### Web page

- Build the popup a second time as a normal page (`npm run build:web` to `dist-web/`). The popup already works without `chrome.*` and hides Detect when the APIs are missing.
- Publish with GitHub Pages from a workflow. Pages is public even if the repo is private.
- Add a strict Content-Security-Policy `<meta>` tag and no third-party assets, so the page provably cannot send data anywhere.

### Bookmarklet

- Bundle `scanPageForHeaders`, the parser, the evidence engine and a small overlay into one script.
- The bookmarklet is a short `javascript:` loader. Two shapes:
  - **Inline:** the whole bundle inside the bookmark. No network fetch, but the bundle (about 40 KB) may be over some browsers' bookmark length limits.
  - **Loader:** the bookmark loads the bundle from the GitHub Pages site. Smaller, but the host page's CSP may block the script, and it fetches code at click time.
- Prefer inline if size allows.

## Privacy and permissions

- No permissions to grant, which is the appeal.
- The web page receives pasted headers, but they never leave the page.

## Risks

- **Runs inside the mail page.** A bookmarklet executes in Outlook's page context. The page's own scripts could, in principle, see or alter what it does. The extension's popup avoids this, because only the small scan function runs in the page and the analysis runs in the extension.
- **CSP.** Outlook sets a Content-Security-Policy. Browsers usually let bookmarklets run despite page CSP, but behaviour differs between browsers and has changed over time. The loader shape is more likely to be blocked than the inline one. Test in Chrome, Brave, Firefox and Safari before promising support.
- **Updates.** An inline bookmarklet never updates itself; users must replace it. A loader always runs the latest code, which is also a supply-chain risk if the Pages site is compromised.
- **Overlay styling.** The overlay must not inherit Outlook's CSS. Use a Shadow DOM root.
- **Trust.** Users are trained not to run bookmarklets from strangers. This option suits people who read the code.

## Tests

- Web page: reuse the popup e2e tests against `dist-web/`.
- Bookmarklet: e2e on the synthetic Outlook-like fixture pages, run through `page.evaluate`.
- Manual: real Outlook on the web in each browser.

## Open questions

- Is the web page alone enough? It covers most of the value with almost no risk.
- Inline or loader bookmarklet?

## Done when

The web page is live on GitHub Pages and passes the popup tests. The bookmarklet, if built, works on real Outlook in at least Chrome and Firefox, with the CSP results written down here.

Estimate: web page half a day; bookmarklet one to two days more.
