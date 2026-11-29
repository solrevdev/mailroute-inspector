# Releasing

There are three ways to run the extension, plus the hosted web page. This file covers each, then the Chrome Web Store.

| Route | Who | How |
| --- | --- | --- |
| Local unpacked | The maintainer | Load `dist/` from the local repository in Brave (primary) and in the **Dev Agents** Chrome profile (testing). |
| GitHub Releases | Anyone | Download the ZIP from a release, unzip, Load unpacked. |
| Chrome Web Store | Anyone, later and optional | Install from the store. Brave installs from the Chrome Web Store too. |
| Web page | Anyone, any browser | Open `https://solrevdev.com/mailroute-inspector/`. No install. |

## Local unpacked

```bash
npm ci
npm run build
```

Load `dist/` in `brave://extensions` or `chrome://extensions` with Developer mode on. [TESTING.md](TESTING.md) has the full steps.

Unpacked extension IDs come from the folder path. If you move the folder, the ID changes. That only matters if something depends on the ID. Do not add a `key` to the manifest to fix the ID: the Chrome Web Store rejects uploads that contain one, and `scripts/package.mjs` refuses to package one.

## Cutting a release

Releases use Semantic Versioning. Tags look like `v0.1.0`.

1. Make sure `main` is green in CI.
2. Pick the new version, for example `0.2.0`.
3. Set `"version"` in **both** `package.json` and `public/manifest.json`. The packaging script fails if they differ. Run `npm install --package-lock-only` so `package-lock.json` matches.
4. In `CHANGELOG.md`, rename `Unreleased` entries to `## [0.2.0] - YYYY-MM-DD`, add a fresh empty `## [Unreleased]`, and update the compare links at the bottom.
5. Check locally:

   ```bash
   npm run check
   npm run test:e2e
   npm run package
   ```

   The last command prints the ZIP path and its SHA-256. Unzip it into a temporary folder, load it unpacked, and run the manual checklist in [TESTING.md](TESTING.md).
6. Commit:

   ```bash
   git commit -am "chore(release): 0.2.0"
   ```

7. Tag and push:

   ```bash
   git tag -a v0.2.0 -m "v0.2.0"
   git push origin main v0.2.0
   ```

8. The `Release` workflow runs on the tag. It checks the tag matches `package.json`, runs lint, typecheck, unit tests, build and end-to-end tests, runs `npm run package`, then creates a GitHub Release with `mailroute-inspector-v0.2.0.zip` and a `.sha256` file.
9. Open the release on GitHub and paste the changelog section into the notes.

If the workflow fails, fix the problem, delete the tag (`git push --delete origin v0.2.0` and `git tag -d v0.2.0`), and tag again.

### Installing from a release

1. Download `mailroute-inspector-vX.Y.Z.zip` from the release page.
2. Optional: check it with `shasum -a 256 mailroute-inspector-vX.Y.Z.zip` and compare with the `.sha256` file.
3. Unzip it to a folder you will keep. The browser loads from that folder each time it starts.
4. Open `brave://extensions` or `chrome://extensions`, turn on Developer mode, click **Load unpacked** and select the folder.

To update, replace the folder's contents with the new release and click reload on the extension's card.

## Web page

The web page and the extension ship on different triggers:

- **Web page:** the `Pages` workflow (`.github/workflows/pages.yml`) deploys on every push to `main`, and on manual dispatch.
- **Extension:** the `Release` workflow deploys only from a `v*` tag.

So the page can run ahead of the latest extension release. Keep `main` releasable.

The `Pages` workflow runs lint, typecheck, unit tests, `npm run build:web` and the `web` Playwright project. If they pass, it publishes `dist-web/` with `actions/configure-pages`, `actions/upload-pages-artifact` and `actions/deploy-pages`. A failed check means no deploy, and the last good version stays live.

One-time setup: in the repo's **Settings** > **Pages**, set **Source** to **GitHub Actions**. Pages needs the repo to be public on the Free plan. `solrevdev.github.io` supplies the `solrevdev.com` domain, so this repo has no `CNAME` file.

### Checking a deploy

1. Open the **Actions** tab and find the `Pages` run for your commit. Every job should be green.
2. Open **Deployments** on the repo home page, or the `github-pages` environment under **Settings** > **Environments**. The latest deployment should name your commit and link the URL.
3. Open `https://solrevdev.com/mailroute-inspector/` and run the web page checks in [TESTING.md](TESTING.md#web-page). A hard reload skips any cached copy.

Icons are stored in Git LFS, so every workflow checks out with `lfs: true`. Without it, the build ships LFS pointer files in place of the PNG and SVG icons.

To redeploy without a new commit, run the `Pages` workflow from the Actions tab with **Run workflow**.

## Chrome Web Store

This step is optional. Do it only once the extension has been tested against real Outlook, or once the listing states clearly that Outlook detection is best effort.

### Developer account

1. Sign in at the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) with the Google account that will own the listing.
2. Pay the one-time registration fee and accept the developer agreement.
3. Turn on two-step verification for the account. The store requires it to publish.
4. Set and verify a contact email on the **Account** page.

### Prepare assets

- **Store icon:** 128x128 PNG. Use `public/icons/icon-128.png`.
- **Screenshots:** at least one, 1280x800 PNG or JPEG. Up to five. Use synthetic `example.com` headers only. Show the golden fixture result, a Low result, an Undetermined result, dark mode, and the Outlook fallback instructions.
- **Small promo tile:** 440x280 PNG, if the dashboard asks for it.
- **Privacy policy URL:** the public URL of [PRIVACY.md](../PRIVACY.md) on GitHub.

Do not use Microsoft, Outlook or Hornetsecurity logos in any asset.

### Upload

1. Run `npm run package` from a clean checkout of the release tag, or download the ZIP from the GitHub Release.
2. In the dashboard, click **New item** and upload `mailroute-inspector-vX.Y.Z.zip`. The ZIP has `manifest.json` at its root, as the store requires.

### Store listing

- **Name:** MailRoute Inspector
- **Summary:** use the manifest `description`.
- **Description:** what it does, the two workflows (paste and best-effort Outlook detection), the evidence levels, that results are heuristic, that nothing leaves the browser, and that it is not affiliated with Microsoft or Hornetsecurity.
- **Category:** Developer Tools or Productivity.
- **Language:** English (UK).

### Privacy practices tab

**Single purpose:**

> MailRoute Inspector shows which of the user's email addresses a message was sent to, by analysing raw email headers that the user pastes or that are visible in the active tab when the user clicks Detect.

**Permission justifications:**

- `activeTab`: Used only when the user clicks the toolbar icon and then Detect from Outlook. It gives one-time access to the current tab so the extension can read the visible message-details dialog or the user's selected text. No other tab is accessed, and access ends when the user leaves the tab.
- `scripting`: Used with activeTab to run one self-contained function in the current tab. The function reads the visible text of a message-details dialog or the user's selection and returns it to the popup. It does not modify the page, read cookies or storage, or make network requests.

**Remote code:** No, I am not using remote code. All JavaScript is bundled in the package.

**Data usage:** tick none of the data types. The extension does not collect or transmit:

- personally identifiable information
- health information
- financial and payment information
- authentication information
- personal communications
- location
- web history
- user activity
- website content

Header text is processed in memory in the popup and is never sent or stored, so it is not "collected" under the store's definition. If a reviewer asks, explain this in the same terms.

**Certifications:** tick all three:

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy:** the PRIVACY.md URL.

### Distribution and submit

1. On **Distribution**, choose **Public** or **Unlisted**, and the regions.
2. Click **Submit for review**. Review time varies.
3. After approval, add the store link to `README.md`.

### Updating the store item

1. Cut a release as above.
2. In the dashboard, open the item, choose **Package** > **Upload new package**, and upload the new ZIP. The version must be higher than the published one.
3. Update the listing and screenshots if the UI changed. If you add a permission, update the justifications and PRIVACY.md first: the browser will ask existing users to approve it.
4. Submit for review.
