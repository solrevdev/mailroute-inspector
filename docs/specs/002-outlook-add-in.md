# 002: Outlook add-in

Status: Parked, not available on this tenant | Issue: #2 | Updated: 2026-11-18

## Goal

Open a message in Outlook and see its original recipient in a side pane, without opening *View message details*. Works in Outlook on the web first, and on Outlook for iOS if Microsoft allows it there.

## Step 0: can I install it? (blocks everything else)

The add-in is worth building only if a custom add-in can be installed on this account.

1. In Outlook on the web, open a message and find **Apps** (or **Get Add-ins**) in the ribbon or the message's **…** menu.
2. Look for **My add-ins** > **Custom add-ins** > **Add a custom add-in** (from a file or URL).
3. If the option is missing, the tenant blocks it. An M365 admin can allow it (role assignment that includes "My Custom Apps") or deploy the add-in centrally from the admin centre.
4. Record the result here, with the date.

Microsoft moves these menus. Check against the current Microsoft Learn page on sideloading Outlook add-ins when doing this.

Result, 2026-11-18 (partial):

- **Apps** opens the add-in store at `outlook.cloud.microsoft/host/.../browse`. It lists "Built for your organisation" (Microsoft add-ins only) and the public store.
- Installed add-ins appear in the message **…** menu under **Add-ins** and open in a side pane (Viva Insights does). So add-ins run on this account.
- `https://aka.ms/olksideload` opens the classic **Add-Ins for Outlook** dialog. **My add-ins** shows only **Store Add-ins** and **Admin Managed**. There is no **Custom Add-ins** section, so this account cannot sideload. That section appears only for users with the "My Custom Apps" role.
- Store add-ins can be added, and admin-deployed add-ins (Unsubscribe, My Templates, Bing Maps, Action Items, Viva Insights) work.

**Conclusion: sideloading is blocked, and the owner is not an M365 admin, so the add-in is parked.** The browser extension's paste and Detect flows cover the need. Revisit only if one of these changes:

1. **Admin deployment (preferred).** An M365 admin uploads the manifest in the admin centre (Settings > Integrated apps > Upload custom apps) and assigns it to one user. It then appears under Admin Managed.
2. **Allow sideloading.** An admin assigns a role that includes "My Custom Apps" to this user. Broader change to tenant policy; weigh it against the ISO 27001 controls.
3. **Publish to AppSource.** Needs a Partner Center account, Microsoft review and a public privacy policy. Too heavy for a personal tool.

Admin deployment still needs the add-in files on an HTTPS host (see Hosting).

## Out of scope

- Outlook desktop for Mac and Windows. Not used now. The same add-in should work there later with no code change, but it will not be tested.
- Writing to mail, sending, or reading any message other than the open one.

## Design

- **API.** `Office.context.mailbox.item.getAllInternetHeadersAsync()` returns the raw headers of the open message. Requirement set Mailbox 1.8. Minimum permission: **read item**, which covers only the current message.
- **Code reuse.** Move `src/parser`, `src/evidence` and `src/types.ts` into a shared core package. The extension and the add-in both import it. Consider npm workspaces: `packages/core`, `packages/extension`, `packages/outlook-addin`.
- **UI.** A task pane that reuses the popup's result view. It runs on open and when the selected message changes (`ItemChanged` event, if the pane is pinned).
- **Manifest.** Choose between the XML add-in manifest and the unified JSON manifest when building. The XML form has the widest support today; check iOS support for whichever is chosen.
- **Hosting.** Add-in files must be served over HTTPS. GitHub Pages from this repo is the simplest option. The pages hold static code only. No mail data goes to the host: headers are read and analysed inside the pane.

## Options considered and rejected

| Option | Why not |
| --- | --- |
| Browser extension clicks Outlook's menus for you | Breaks when Outlook changes, labels differ by language, and a wrong click could act on the message. |
| Outlook's internal web service with your session | Undocumented, reuses login cookies, likely rejected by store review. |
| Microsoft Graph from the browser extension | Needs an app registration and OAuth. No per-message scope, so the token can read the whole mailbox. Raises the stakes of any extension compromise. |

## Privacy and permissions

- Add-in permission: read item only.
- No server code, no storage of headers, no analytics, same as the extension.
- PRIVACY.md gains a section for the add-in and its host.

## Risks

- **Install policy.** The tenant may block custom add-ins (step 0).
- **iOS.** Outlook for iOS supports the internet headers API from version 4.2405.0, but mobile add-ins only appear if the manifest declares mobile support and the add-in uses supported surfaces. Confirm before promising iOS.
- **Public hosting.** GitHub Pages is public even if the repo is private. The code is harmless to publish, but the repo's visibility choice no longer hides it.
- **Two products to maintain.** Shared core and one CI pipeline keep this small.
- **Headers Outlook drops.** The API returns what Exchange stored. It cannot recover headers removed before delivery.

## Tests

- Unit: unchanged core tests run once for both products.
- Add-in: test the pane with a mocked `Office` object returning synthetic headers.
- Manual: sideload into Outlook on the web, open a non-sensitive test message, confirm the result matches the extension's. Then try Outlook for iOS.

## Open questions

- XML or unified manifest?
- Pin the pane so it follows the selected message, or run once per click?
- Move to a monorepo now, or copy the core first and refactor later?

## Done when

The add-in installs on this account, shows the same result as the extension for the same message in Outlook on the web, and its status on iOS is known and written down here.

Estimate: 2–3 days after step 0 passes.
