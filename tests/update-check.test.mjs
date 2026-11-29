import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const U = require('../src/shared/update-check.js');

test('isNewer compares dotted versions, with or without a leading v', () => {
  assert.equal(U.isNewer('v1.2.0', '1.1.0'), true);
  assert.equal(U.isNewer('1.10.0', '1.9.9'), true);
  assert.equal(U.isNewer('1.1', '1.1.0'), false);
  assert.equal(U.isNewer('v1.1.0', '1.1.0'), false);
  assert.equal(U.isNewer('1.0.9', '1.1.0'), false);
  assert.equal(U.isNewer('latest', '1.0.0'), false);
  assert.equal(U.isNewer('2.0.0-beta', '1.0.0'), false);
});

test('parseLatestRelease keeps only real releases and links to this repository', () => {
  const ok = U.parseLatestRelease({ tag_name: 'v1.2.0', html_url: 'https://github.com/Antonino545/gemini-inline-ui/releases/tag/v1.2.0' });
  assert.deepEqual(ok, { version: '1.2.0', url: 'https://github.com/Antonino545/gemini-inline-ui/releases/tag/v1.2.0' });
  assert.equal(U.parseLatestRelease({ tag_name: 'v1.2.0', html_url: 'https://evil.example/x' }).url, U.RELEASES_PAGE);
  assert.equal(U.parseLatestRelease({ tag_name: 'v2.0.0', prerelease: true }), null);
  assert.equal(U.parseLatestRelease({ tag_name: 'nightly' }), null);
  assert.equal(U.parseLatestRelease(null), null);
});

test('pendingUpdate only reports versions above the installed one', () => {
  const stored = { checkedAt: 1, latest: '1.2.0', url: 'https://github.com/Antonino545/gemini-inline-ui/releases/tag/v1.2.0' };
  assert.deepEqual(U.pendingUpdate(stored, '1.1.0'), { version: '1.2.0', url: stored.url });
  assert.equal(U.pendingUpdate(stored, '1.2.0'), null, 'already updated');
  assert.equal(U.pendingUpdate(null, '1.1.0'), null);
});

test('manifest grants alarms and the service worker loads the update checker', () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  assert.ok(manifest.permissions.includes('alarms'));
  const sw = readFileSync(new URL('../src/background/service-worker.js', import.meta.url), 'utf8');
  assert.ok(sw.includes("importScripts('../shared/update-check.js')"));
  const popup = readFileSync(new URL('../src/popup/popup.html', import.meta.url), 'utf8');
  assert.ok(popup.includes('../shared/update-check.js'));
});
