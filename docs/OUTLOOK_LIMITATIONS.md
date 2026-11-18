# Outlook limitations

**Detect from Outlook** is a convenience. Pasting headers is the reliable path and works on any site.

## Status

Detection against real Outlook on the web is **unverified**. The end-to-end tests run against synthetic fixture pages that imitate a message-details dialog. They do not prove that the real Outlook DOM matches. This file will record real test results once someone has run them on a non-sensitive test message.

## What detection does

When you click **Detect from Outlook**, the extension runs one function in the current tab. The function:

- looks for a visible **View message details** dialog that contains header text, and returns that text; or
- returns the text you have selected, if it looks like headers.

If it finds two or more header blocks, it reports that and does not guess, so it never mixes headers from different messages in a conversation. If it finds none, the popup shows how to copy headers by hand.

## What detection does not do

- It does not call the Microsoft Graph API.
- It does not use OAuth or store tokens.
- It does not call private Outlook endpoints or intercept network traffic.
- It does not open the details dialog for you.
- It does not read the message list, other messages or other tabs.
- It does not treat the displayed `To` line as the envelope recipient.

These limits are deliberate. Reading headers through Microsoft's APIs would need sign-in, broad permissions and a server or token store, which conflicts with the extension's privacy model.

## Why it may fail

- **Outlook changes its DOM.** Microsoft updates Outlook on the web often and without notice. Class names and structure can change at any time.
- **The dialog is closed.** Outlook only puts headers in the page while the details dialog is open.
- **Headers load late or partly.** If you click before the dialog fills, detection may find nothing.
- **Several blocks are visible.** Detection refuses to guess.
- **Different Outlook hosts.** `outlook.office.com`, `outlook.office365.com`, `outlook.live.com` and regional or government clouds may differ.
- **The new Outlook desktop app and classic Outlook for Windows.** The extension cannot see into desktop apps. Copy the headers and paste them.

## Copying headers by hand

In Outlook on the web:

1. Open the message.
2. Select **...** (More actions) at the top right of the message.
3. Select **View** > **View message details**.
4. Click inside the headers, press Ctrl+A (Cmd+A on a Mac), then Ctrl+C (Cmd+C).
5. Click the MailRoute Inspector icon and paste.

Microsoft's own guide: <https://support.microsoft.com/en-us/outlook/view-internet-message-headers-in-outlook>. Menu names may change.

## Displayed recipient versus original recipient

Outlook shows the mailbox that received the message, which may be the final mailbox after an alias or forward. The headers may show a different address that was the original target. The extension reports the best-supported original recipient from the headers, and shows the final mailbox separately when the headers record one. The result is a heuristic evidence level, not proof. See [THREAT_MODEL.md](THREAT_MODEL.md).
