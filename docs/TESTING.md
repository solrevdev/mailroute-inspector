# Testing

This project has three layers of testing: unit tests, end-to-end tests against synthetic pages, and manual checks in a real browser. Only manual checks in a real browser against real Outlook can show that Outlook detection works.

## Unit tests

```bash
npm test
```

Vitest runs the tests under `tests/` against the parser and evidence engine in Node. They cover the golden fixture, folding, CRLF and LF, repeated and mixed-case fields, oversized input, conflicting indicators, multiple recipients, missing `To`, `Delivered-To` alone, `smtp.rcpttodomain` alone, SRS and `Return-Path` traps, and HTML or script payloads in header values.

Use `npm run test:watch` while you work.

## End-to-end tests

```bash
npx playwright install chromium   # first time only
npm run test:e2e
```

`npm run test:e2e` builds both targets and runs two Playwright projects:

| Project | Loads | Covers |
| --- | --- | --- |
| `extension` | The built extension from `dist/`, in Chromium | The popup, and **Detect from Outlook** against local fixture pages under `tests/e2e/fixtures/` |
| `web` | `dist-web/`, served by `vite preview` on port 4174 | `tests/e2e/web.spec.ts`: the golden fixture result, an inert XSS payload, the extension link in place of Detect, the CSP meta tag, and no network request after load while you paste and copy |

Run one project with `npx playwright test --project=web` (or `--project=extension`). Build first.

To look at the web page yourself, run `npm run build:web && npm run preview:web` and open `http://localhost:4174/`.

**The fixture pages are synthetic.** They imitate the shape of a message-details dialog so the tests are repeatable. They are not copies of Outlook's real DOM, and a pass against them says nothing about whether detection works in real Outlook.

## Manual install

### Brave

1. Run `npm ci && npm run build`.
2. Open `brave://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the `dist/` folder.
5. Click the puzzle icon in the toolbar and pin **MailRoute Inspector**.

### Chrome

Use the **Dev Agents** Chrome profile for testing.

1. Run `npm ci && npm run build`.
2. Open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the `dist/` folder.
5. Click the puzzle icon in the toolbar and pin **MailRoute Inspector**.

### After a rebuild

The browser does not pick up changes on its own. After `npm run build`, or while `npm run dev` is running, click the reload icon on the extension's card in `brave://extensions` or `chrome://extensions`, then reopen the popup.

The unpacked extension ID comes from the folder path. If you move the repository, the ID changes. That only matters if something depends on the ID.

## Manual checklist

Run this before each release, in Brave and in Chrome.

### Paste flow

- [ ] Paste `tests/fixtures/golden.txt`. The popup shows `software@example.com` at High, not `bounce@example.net`.
- [ ] Paste headers with only `To` and `Cc`. The result is Low and says that `To` does not prove the envelope recipient.
- [ ] Paste headers with two different gateway recipients. The result is Undetermined and lists both.
- [ ] Paste text that is not headers. The popup says so and shows no address.
- [ ] Paste a very large block. The popup warns that it cut the input and stays responsive.
- [ ] Paste headers containing `<script>` and `<img onerror>` in values. They show as plain text and nothing runs.
- [ ] Click **Clear**. All input and results go.
- [ ] Close and reopen the popup. Nothing from the last session remains.

### Copy

- [ ] **Copy** next to the address puts only the address on the clipboard.
- [ ] **Copy evidence** puts a readable summary on the clipboard.
- [ ] Each button gives visible and announced feedback.

### Dark mode

- [ ] Switch the operating system to dark mode. The popup follows it.
- [ ] Text, borders, focus rings and evidence-level badges keep enough contrast in both themes.

### Keyboard

- [ ] Tab reaches every control in a logical order.
- [ ] Every control shows a visible focus ring.
- [ ] Enter and Space activate buttons. Expandable sections open and close from the keyboard.
- [ ] No keyboard trap.

### Screen reader

Use VoiceOver on macOS (Cmd+F5) or NVDA on Windows.

- [ ] The popup title and tagline are read.
- [ ] Buttons have clear names.
- [ ] The result, its evidence level and any error are announced when they appear.
- [ ] Copy confirmation is announced.

### Web page

Run this after the first deploy and after any change to the page, on `https://solrevdev.com/mailroute-inspector/`, in Safari, Firefox and on a phone.

- [ ] The page loads with styles, and the layout fits the screen with no sideways scroll.
- [ ] Paste `tests/fixtures/golden.txt`. The page shows `software@example.com` at High.
- [ ] There is no **Detect from page** button. The extension link opens the GitHub Releases page.
- [ ] The "How to get headers" steps show for Outlook, Gmail and Thunderbird.
- [ ] **Copy** and **Copy evidence** work.
- [ ] In DevTools, the Network tab shows no request after load while you paste and copy, and the Console shows no CSP errors.
- [ ] Reload. The pasted headers are gone.

## Testing against real Outlook

Real Outlook support is unverified until someone tests it and records the result here.

- Use a non-sensitive test message only. Send one from a personal account to a test alias, with a dull subject and body.
- Do not test on organisational mail, client mail or anything you would not post publicly.
- Open the message, then **...** > **View** > **View message details**, then click the toolbar icon and **Detect from Outlook**.
- Also test with the dialog closed, with text selected, and in a conversation with several messages open.
- Record the browser, version, date, Outlook URL and what happened. Do not record the headers.
- If the DOM has changed, file an issue that describes the structure with invented values. Do not paste real page HTML.

## AI browser assistants

Tools such as Claude in Chrome and the ChatGPT or Codex desktop apps can help with optional visual QA: checking layout, contrast, both themes and click-through flows.

- Give them sanitised data only: the synthetic fixtures and `example.com` headers.
- Do not give them organisational email content, real headers, secrets or tenant data.
- Do not give them access to a signed-in mailbox without explicit approval from the mailbox owner.
- Their output is a hint, not a result. They do not replace the unit tests, the end-to-end tests or the manual checklist above.
