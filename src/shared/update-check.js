// Checks GitHub for a newer release of the extension. Loaded by the service worker (which
// does the daily check) and by the popup (which shows the result). Pure helpers are
// exported for the Node tests.
(function (root) {
  'use strict';

  const REPO = 'Antonino545/gemini-inline-ui';
  const LATEST_RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`;
  const RELEASES_PAGE = `https://github.com/${REPO}/releases/latest`;
  // chrome.storage.local key holding the last check: { checkedAt, latest, url }.
  const STORAGE_KEY = 'giu-update';
  const CHECK_EVERY_MINUTES = 24 * 60;

  // "v1.2.0" / "1.2" -> [1, 2, 0]; null when it isn't a plain dotted version.
  function parseVersion(v) {
    const m = String(v || '').trim().match(/^v?(\d+(?:\.\d+){0,3})$/);
    return m ? m[1].split('.').map(Number) : null;
  }

  // True when `candidate` is a strictly higher version than `current`.
  function isNewer(candidate, current) {
    const a = parseVersion(candidate);
    const b = parseVersion(current);
    if (!a || !b) return false;
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
      const x = a[i] || 0;
      const y = b[i] || 0;
      if (x !== y) return x > y;
    }
    return false;
  }

  // Reads GitHub's "latest release" JSON. Only release pages of this repository are kept as
  // the download link, so a surprising API answer can never send the user elsewhere.
  function parseLatestRelease(json) {
    if (!json || typeof json !== 'object' || json.draft || json.prerelease) return null;
    const version = parseVersion(json.tag_name);
    if (!version) return null;
    const url = typeof json.html_url === 'string' && json.html_url.indexOf(`https://github.com/${REPO}/releases/`) === 0
      ? json.html_url
      : RELEASES_PAGE;
    return { version: version.join('.'), url };
  }

  // The update to announce, or null: the stored check must name a version above the
  // installed one (after the user updates, an old "new version" record no longer counts).
  function pendingUpdate(stored, currentVersion) {
    if (!stored || !stored.latest || !isNewer(stored.latest, currentVersion)) return null;
    return { version: stored.latest, url: stored.url || RELEASES_PAGE };
  }

  const api = {
    REPO,
    LATEST_RELEASE_API,
    RELEASES_PAGE,
    STORAGE_KEY,
    CHECK_EVERY_MINUTES,
    parseVersion,
    isNewer,
    parseLatestRelease,
    pendingUpdate
  };
  root.GeminiInlineUpdate = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
