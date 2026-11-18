import type { OutlookScanResult } from '../types';
import { scanPageForHeaders } from './scan';

// Browsers refuse script injection on these, so say so up front instead of
// surfacing a raw permissions error.
const BLOCKED_PREFIXES = [
  'chrome://',
  'edge://',
  'brave://',
  'about:',
  'chrome-extension://',
  'devtools://',
  'view-source:',
  'https://chrome.google.com/webstore',
  'https://chromewebstore.google.com',
];

export function hasExtensionApis(): boolean {
  return typeof chrome !== 'undefined' && !!chrome.tabs && !!chrome.scripting;
}

export async function detectFromActiveTab(): Promise<OutlookScanResult> {
  if (!hasExtensionApis()) {
    return {
      kind: 'unsupported',
      reason: 'Detect from page only works when MailRoute Inspector is opened from the browser toolbar.',
    };
  }
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || tab.id === undefined) {
      return { kind: 'unsupported', reason: 'No active tab was found.' };
    }
    const url = tab.url ?? '';
    if (url && BLOCKED_PREFIXES.some((p) => url.startsWith(p))) {
      return {
        kind: 'unsupported',
        reason: 'The browser does not let extensions read this page. Open your message in Outlook on the web, or paste the headers below.',
      };
    }
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: scanPageForHeaders,
    });
    const result = injection?.result as OutlookScanResult | undefined;
    if (!result || typeof result !== 'object' || !('kind' in result)) {
      return { kind: 'unsupported', reason: 'The page did not return a result. Paste the headers below instead.' };
    }
    return result;
  } catch {
    return {
      kind: 'unsupported',
      reason: 'This page could not be read. Reload the tab and try again, or paste the headers below.',
    };
  }
}
