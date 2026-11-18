#!/usr/bin/env node
// Zips the built extension in dist/ into release/mailroute-inspector-v<version>.zip.
// No dependencies: uses the system `zip` so the archive matches what a person
// would make by hand, with manifest.json at the root (the Web Store requires it).

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = join(root, 'dist');
const releaseDir = join(root, 'release');

function fail(message) {
  console.error(`package: ${message}`);
  process.exit(1);
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    fail(`cannot read ${relative(root, path)}: ${error.message}`);
  }
}

const zipCheck = spawnSync('zip', ['-h'], { stdio: 'ignore' });
if (zipCheck.error || zipCheck.status !== 0) {
  fail('the `zip` command is not available. Install it (for example `apt-get install zip`) and try again.');
}

const manifestPath = join(distDir, 'manifest.json');
if (!existsSync(manifestPath)) {
  fail('dist/manifest.json not found. Run `npm run build` first.');
}

const pkg = readJson(join(root, 'package.json'));
const manifest = readJson(manifestPath);

if (manifest.version !== pkg.version) {
  fail(`version mismatch: package.json is ${pkg.version}, dist/manifest.json is ${manifest.version}. Update public/manifest.json and rebuild.`);
}

// The Web Store rejects uploads that carry a `key`, and unpacked installs do not need one.
if ('key' in manifest) {
  fail('dist/manifest.json contains a "key" field. Remove it before packaging.');
}

mkdirSync(releaseDir, { recursive: true });
const zipPath = join(releaseDir, `mailroute-inspector-v${pkg.version}.zip`);
// zip adds to an existing archive rather than replacing it, so stale files would survive.
rmSync(zipPath, { force: true });

// Run from inside dist/ so entries have no "dist/" prefix.
// -X drops extra file attributes, -D skips directory entries, -q keeps output short.
const result = spawnSync('zip', ['-r', '-X', '-D', '-q', zipPath, '.', '-x', '*.DS_Store', '-x', '*.map'], {
  cwd: distDir,
  stdio: 'inherit',
});
if (result.error || result.status !== 0) {
  fail(`zip failed${result.error ? `: ${result.error.message}` : ` with exit code ${result.status}`}`);
}

const sha256 = createHash('sha256').update(readFileSync(zipPath)).digest('hex');
console.log(`Created ${relative(root, zipPath)}`);
console.log(`SHA-256 ${sha256}`);
