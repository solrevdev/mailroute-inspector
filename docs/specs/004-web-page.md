# 004: Hosted web page

Status: Done | Issue: #4 | Updated: 2026-11-29

## Goal

A static page at `https://solrevdev.com/mailroute-inspector/` with the popup's paste box and result view. It works in any browser, including Safari and phones, with nothing to install.

## Out of scope

- A bookmarklet. Dropped: it runs inside the mail page, page security policies may block it, and the web page covers the need.
- Detect from page. A web page cannot read another tab.
- Any server code. Everything runs in the browser.

## Hosting

`solrevdev/solrevdev.github.io` serves `solrevdev.com`, so a project repo with Pages turned on appears at `solrevdev.com/<repo>/`, like `solrevdev.com/hasclaudehadagoodday/`.

The GitHub account is on the Free plan, where Pages only works for public repos. Two ways to do it:

| Option | URL | Trade-off |
| --- | --- | --- |
| **A. Make this repo public (preferred)** | `solrevdev.com/mailroute-inspector/` | One repo and one workflow. The code is safe to publish: no secrets, fixtures use example domains only, and a scan of the full git history finds no real company domain. |
| B. A separate public repo, e.g. `solrevdev/mailroute` | `solrevdev.com/mailroute/` | This repo stays private, but its workflow needs a token to push builds to the other repo. More moving parts. |

Decision, 2026-11-18: option A. The owner is happy to make the repo public later. Build and test the page while the repo is private; Pages publishes once it goes public. Recheck the history scan just before. (Billing confirmed 2026-11-18: GitHub Free plus Copilot Pro. Copilot Pro does not include Pages for private repos.)

Done, 2026-11-29: the repo went public. Pages source is **GitHub Actions** (Settings > Pages).

## Design

- **Build.** `npm run build:web` builds the popup again as a normal page into `dist-web/`, with relative asset paths so it works under `/mailroute-inspector/`. The popup already runs without `chrome.*` and hides Detect when the APIs are missing; on the web page, replace the Detect button with a link to the extension.
- **Deploy.** A `pages.yml` workflow builds on push to `main` and publishes with the official Pages actions (`actions/upload-pages-artifact`, `actions/deploy-pages`). It runs the checks and the `web` Playwright project first.
- **Built.** `src/web/index.html` reuses `src/popup/main.ts` and `styles.css`, plus `src/web/web.css`. `vite.web.config.ts` builds it; `npm run preview:web` serves it at `http://localhost:4174/`. The CSP tag is added at build time only, so the dev server still works.
- **Lock it down.** A `<meta http-equiv="Content-Security-Policy">` tag with `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; form-action 'none'; base-uri 'none'`. `connect-src 'none'` means the page cannot send data anywhere, which anyone can check in DevTools.
- **No tracking.** No analytics, fonts or third-party assets. Say so on the page, as the extension does.
- **Help.** Show the "How to get headers" steps for Outlook, Gmail and Thunderbird, since there is no Detect button.

## Privacy and permissions

Pasted headers stay in the page's memory and vanish on reload. Nothing is stored or sent. PRIVACY.md gains a section for the web page.

## Risks

- **Trust.** Users must trust that the hosted code is the repo's code. A public repo, a build from CI only, and the strict CSP make that checkable.
- **Account security.** Whoever controls the GitHub account controls the page. Keep two-factor login on.
- **Framing.** A meta tag cannot set `frame-ancestors` and Pages cannot set headers, so the page can be framed. Low risk: it has no actions worth hijacking.
- **Pasting into a web page feels riskier than an extension**, even when it is not. The page should state plainly that nothing leaves the browser, and point to the CSP.

## Tests

- A `web` Playwright project (`tests/e2e/web.spec.ts`) runs against `dist-web/` served by `vite preview`: golden result, inert XSS payload, extension link in place of Detect, CSP meta tag present.
- One e2e test that checks no network request leaves the page after load while pasting and copying.
- Manual: open the live URL in Safari, Firefox and on a phone.

## Done when

The page is live at `solrevdev.com/mailroute-inspector/`, deploys from CI on push to `main`, passes the popup tests, and sends no network requests after it loads.
