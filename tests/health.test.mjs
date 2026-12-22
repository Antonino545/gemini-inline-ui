import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { summarizeHealth, formatDiagnostics } = createRequire(import.meta.url)('../src/shared/health.js');
const good = {
  language: 'it', responses: 2, codeBlocks: 1, plainCode: 1, composer: true, sendButton: true,
  widgets: { ok: 1, loading: 0, error: 0, failedFormats: [] }, settings: { autoRender: true }
};
const level = (report, isGemini = true) => summarizeHealth(isGemini, report).level;

test('health: a working tab, another site and a tab without the extension', () => {
  assert.equal(level(good), 'ok');
  assert.match(summarizeHealth(true, good).detail, /^1 widget in/);
  assert.equal(level(null, false), 'idle');
  assert.equal(level(null), 'warn');
  assert.equal(level({ ...good, responses: 0, codeBlocks: 0, plainCode: 0, composer: false }), 'ok', 'an empty page is not a fault');
});

test('health: says so when Gemini changed its page', () => {
  assert.equal(level({ ...good, responses: 0 }), 'error');
  assert.match(summarizeHealth(true, { ...good, responses: 0 }).title, /page has changed/);
  assert.equal(level({ ...good, composer: false }), 'warn');
  assert.match(summarizeHealth(true, { ...good, widgets: { ok: 0, loading: 0, error: 2 } }).title, /^2 widgets/);
});

test('health: diagnostics hold counts and settings, one per line', () => {
  const report = { ...good, widgets: { ok: 1, loading: 0, error: 1, failedFormats: ['chart'] } };
  const text = formatDiagnostics({ version: '1.4.2', browser: 'Chrome/140', isGeminiTab: true, report, summary: summarizeHealth(true, report) });
  assert.match(text, /^Gemini Inline UI 1\.4\.2$/m);
  assert.match(text, /1 failed \(chart\)/);
  assert.match(text, /autoRender=true/);
});
