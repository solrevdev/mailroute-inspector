# 001: Gmail support

Status: Planned | Issue: #1 | Updated: 2026-11-18

## Goal

On a Gmail *Show original* page, one click on **Detect from page** finds the recipient. Plus addresses such as `john+test@example.com` show as the recipient, with the base mailbox noted.

## Out of scope

- The Gmail API or any Google sign-in. Publishing an extension with Gmail's restricted scopes requires a paid security assessment, and it would hold a token that can read the whole mailbox.
- Reading headers from the normal Gmail message view. Gmail does not show them there.

## Design

1. **Scan.** *Show original* opens a page on `mail.google.com` with the raw message in a `<pre>` block. The existing scan already reads `<pre>`, and the parser stops before the body. Confirm this on a real page before changing code.
2. **Known site.** Add `mail.google.com` to the scan's list of known webmail hosts, so "not found" on Gmail says "Open the message, choose ⋮ > Show original, then try again" rather than the Outlook steps.
3. **Instructions.** Add a Gmail section beside "How to get headers from Outlook". Rename the disclosure "How to get headers".
4. **Plus addresses.** When the recipient has a `+tag` and the final mailbox is the same address without it, add a caveat: "`+test` is a sub-address of `john@example.com`." Keep the two addresses distinct. Do not strip tags when grouping evidence, because some providers use `-` or other separators and a wrong merge would hide a real difference.
5. **Expected headers.** Gmail usually records the tagged address in the earliest `Received: ... for <john+test@...>` and the base mailbox in `Delivered-To`. The engine already reports the first as the recipient and the second as the delivered mailbox.

## Privacy and permissions

No change. `activeTab` already covers the *Show original* tab after a click. No host permission for `mail.google.com`.

## Risks

- **Page size.** *Show original* includes the full message, attachments too. The scan cuts text at 512 KB. Headers come first, so this is safe, but the cut text can include part of the body. The parser ignores it.
- **Google Groups.** Mail to a group records the group address in the earliest `for` clause, then each member's mailbox later. That answer is correct but may surprise.
- **Workspace aliases.** A domain alias or routing rule may leave no envelope header showing the original address. The result then falls to Low, honestly.
- **Gmail changes the page.** Low risk: *Show original* has been a plain `<pre>` page for years. The paste route still works if it changes.

## Tests

- Unit: synthetic plus-address fixture (`john+test@example.com` in `Received for`, `john@example.com` in `Delivered-To`). Expect the tagged address, the base mailbox as delivered mailbox, and the sub-address caveat.
- Unit: Google Group fixture.
- E2e: synthetic *Show original*-shaped page with headers and a body in one `<pre>`.
- Manual: one real Gmail message sent to a `+test` address, in Chrome and Brave.

## Open questions

- Does Gmail ever keep the `+tag` in `Delivered-To`? Check on the real test message.
- Should "Copy" offer the base mailbox as well as the tagged address?

## Done when

Detect from page works on a real *Show original* page in Chrome and Brave, the plus-address caveat shows, and the tests above pass.

Estimate: about half a day.
