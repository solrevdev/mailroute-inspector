# Contributing

Thank you for helping. This file covers setup, the npm scripts, test fixture rules and commit style.

## Setup

You need Node.js 20 or later (CI uses Node 24) and npm.

```bash
git clone <your fork>
cd mailroute-inspector
npm ci
npm run build
```

Then load `dist/` as an unpacked extension. [docs/TESTING.md](docs/TESTING.md) has the steps for Brave and Chrome.

## npm scripts

| Script | What it does |
| --- | --- |
| `npm run build` | Type-checks, then builds the extension into `dist/`. |
| `npm run dev` | Rebuilds `dist/` on every change. Reload the extension after each rebuild. |
| `npm test` | Runs the Vitest unit tests once. |
| `npm run test:e2e` | Builds, then runs the Playwright end-to-end tests against synthetic fixture pages. |
| `npm run lint` | Runs ESLint. |
| `npm run typecheck` | Runs `tsc --noEmit`. |
| `npm run package` | Builds, then zips `dist/` into `release/mailroute-inspector-v<version>.zip` and prints its SHA-256. |
| `npm run check` | Runs lint, typecheck, unit tests and build. Run this before you open a pull request. |

The first time you run the end-to-end tests, install the browser with `npx playwright install chromium`.

## Pull requests

- Keep each pull request to one change.
- Add or update tests for any change to the parser or evidence engine.
- Run `npm run check` and `npm run test:e2e` before you push. CI runs both.
- Update `CHANGELOG.md` under `Unreleased`.
- Do not add permissions to `public/manifest.json` without discussing it in an issue first. The extension uses only `activeTab` and `scripting`, and the privacy policy depends on that.
- Do not add runtime dependencies without a clear reason. MV3 forbids remote code, and every dependency adds review work.

## Test fixture rules

Email headers carry personal and organisational data. These rules are strict.

- Use `example.com`, `example.net` and `example.org` (RFC 2606 reserved domains) for every address and host name.
- Never commit real headers, even with names changed. Write synthetic headers by hand.
- Never commit real Message-IDs, tenant IDs, IP addresses from real mail, DKIM signatures, ARC seals or authentication tokens.
- Never commit screenshots of a real mailbox.
- If you need to reproduce a bug from a real message, rebuild the relevant structure with invented values and check the result still shows the bug.

Reviewers will close pull requests that break these rules, and we will rewrite history to remove the data if needed.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/). Write the subject in the imperative.

```text
feat(parser): accept bare LF line endings
fix(popup): keep focus on Copy after a click
docs: explain Delivered-To caveats
test(evidence): cover conflicting gateway headers
```

Mark breaking changes with `!` or a `BREAKING CHANGE:` footer.

## Style

- UK English in prose and user-facing text.
- Short, plain sentences. No marketing claims.
- Code comments explain why, not what.
