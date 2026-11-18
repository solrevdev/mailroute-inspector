# 003: Firefox

Status: Idea | Issue: #3 | Updated: 2026-11-18

## Goal

The same extension runs in desktop Firefox, from one codebase, and can be installed from addons.mozilla.org (AMO) or as a signed self-hosted file.

## Out of scope

- Firefox for Android.
- Thunderbird. It has its own extension API for messages and would be a separate spec.

## Design

- **Manifest.** Firefox supports Manifest V3, `action`, `activeTab` and `scripting`. Add `browser_specific_settings.gecko.id` (required for AMO and for a stable ID) and a `strict_min_version`. Generate a Firefox manifest at build time rather than keeping two hand-written copies.
- **APIs.** The code uses `chrome.*`. Firefox provides `chrome.*` as an alias for `browser.*` in MV3, so no polyfill should be needed. Confirm `chrome.scripting.executeScript({ func })` behaves the same.
- **Build.** Add `npm run build:firefox` writing `dist-firefox/`, and `npm run package:firefox` for the ZIP.
- **Checks.** Run Mozilla's `web-ext lint` in CI. Use `web-ext run` for manual testing.
- **Install for personal use.** Firefox release builds only install signed extensions permanently. Options: a temporary install from `about:debugging` (gone on restart), or AMO signing as an unlisted add-on, which gives a signed file without a public listing.

## Privacy and permissions

No change: `activeTab` and `scripting` only. AMO asks for a data-collection declaration; the answer is "none".

## Risks

- **activeTab differences.** Firefox grants `activeTab` on the toolbar click too, but check that injection works on `outlook.cloud.microsoft` without a host permission.
- **Clipboard.** `navigator.clipboard.writeText` from the popup should work; check the fallback.
- **Popup sizing.** Firefox sizes popups a little differently. Check the 380 px layout.
- **Playwright.** Playwright's Firefox build cannot load extensions the way Chromium can, so e2e tests stay Chromium-only. Firefox checks would be `web-ext lint` plus manual.

## Tests

- `web-ext lint` passes in CI.
- Manual: paste flow and Detect from page in Firefox on `outlook.cloud.microsoft`.

## Open questions

- Unlisted AMO signing or a public listing?
- Generate the manifest in `vite.config.ts` or with a small script?

## Done when

A signed Firefox build installs permanently, and paste and Detect both work on Outlook on the web.

Estimate: half a day to a day.
