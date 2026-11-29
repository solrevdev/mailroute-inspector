# Privacy policy

Last updated: 29 November 2026

MailRoute Inspector is a browser extension, and a web page at `https://solrevdev.com/mailroute-inspector/`, that reads email headers you give it and shows which of your addresses a message was sent to. This policy explains what each does with data.

## Summary

MailRoute Inspector does not collect, send, sell or share any data. All analysis happens inside your browser. The extension has no server, and the web page is static files with no server code.

## What the extension reads

The extension reads data only after you act:

- **Headers you paste.** When you paste text into the popup, the extension parses it in the popup.
- **The current tab, when you ask.** When you click **Detect from Outlook**, the extension runs a one-off script in the tab you are viewing. The script reads the visible text of an open message-details dialog, or the text you have selected. It returns that text to the popup and then stops. It does not read other tabs, cookies, storage, network traffic or the rest of the page.

## What the extension stores

Nothing. The extension does not use `chrome.storage`, cookies, IndexedDB or local storage for header data. Pasted headers and results exist only in the popup's memory and are gone when the popup closes.

## What the extension sends

Nothing. The extension makes no network requests. It has no analytics, crash reporting, telemetry or advertising. Its content security policy blocks remote scripts.

## Clipboard

When you click a **Copy** button, the extension writes the address or the evidence summary to your clipboard. It never reads your clipboard. Pasting uses your browser's normal paste action.

## Permissions

- `activeTab`: gives temporary access to the current tab only after you click the toolbar icon. Access ends when you leave or close the tab.
- `scripting`: lets the extension run the one-off read described above in that tab.

The extension does not request host permissions, storage, clipboard read, web request or background access.

## The web page

The web page runs the same code as the popup, without **Detect from page**. It cannot read other tabs.

- **What it reads.** Only the headers you paste into it.
- **What it stores.** Nothing. Pasted headers and results live only in the page's memory and are gone when you reload or close it.
- **What it sends.** Nothing. Its content security policy sets `connect-src 'none'`, so the browser blocks any network request from the page's code. You can check this in your browser's DevTools.
- **Tracking.** No analytics, cookies, fonts or third-party assets.
- **Hosting.** GitHub Pages serves the files. GitHub may log your visit, as it does for any Pages site. See [GitHub's privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). The page itself sends GitHub nothing after it loads.

## Third parties

The extension shares no data with anyone, including the developer, Microsoft or any email security vendor. It is not affiliated with Microsoft or Hornetsecurity.

## Children

The extension does not knowingly collect data from anyone, including children.

## Changes

If this policy changes, the new version will appear in this file with a new date, and the change will be noted in [CHANGELOG.md](CHANGELOG.md). A change that adds data collection would also need a new permission, which your browser would ask you to approve.

## Contact

Open an issue in the project's GitHub repository. For a security matter, follow [SECURITY.md](SECURITY.md).
