import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

// The hosted page at solrevdev.com/mailroute-inspector/. Same code as the
// popup, built as a normal page. Output goes to dist-web/ for GitHub Pages.

export const WEB_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  // The page must never be able to send pasted headers anywhere.
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

// Build only: the dev server needs a websocket and inline client code, which this policy blocks.
function contentSecurityPolicy(): Plugin {
  return {
    name: 'mailroute-csp',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: WEB_CSP }, injectTo: 'head-prepend' },
    ],
  };
}

export default defineConfig({
  root: resolve(import.meta.dirname, 'src/web'),
  // Relative URLs so the page works under /mailroute-inspector/ and when served locally.
  base: './',
  // public/ holds the extension manifest, which does not belong on the web.
  publicDir: false,
  plugins: [contentSecurityPolicy()],
  build: {
    outDir: resolve(import.meta.dirname, 'dist-web'),
    emptyOutDir: true,
    // Unminified so anyone can read what the hosted page runs.
    minify: false,
    sourcemap: false,
    target: 'es2022',
    modulePreload: false,
    assetsInlineLimit: 0,
  },
  preview: {
    port: 4174,
    strictPort: true,
  },
});
