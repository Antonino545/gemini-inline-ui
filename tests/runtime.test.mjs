import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

// Browser-side modules attach themselves to globalThis instead of exporting.
const require = createRequire(import.meta.url);
globalThis.GeminiInlineUIProtocol = require('../src/shared/protocol.js');
require('../src/content/detector.js');
require('../src/sandbox/runtime-shim.js');

const { shouldFinalize, STUCK_FINALIZE_MS } = globalThis.GeminiInlineUIDetector;
const { insertIntoFullDocument } = globalThis.GeminiInlineRuntimeShim;
const SHIM = '<script>/*shim*/</script>';

test('shouldFinalize: finalizes as soon as generation is no longer active', () => {
  assert.equal(shouldFinalize(false, 0), true);
});

test('shouldFinalize: waits while generating and text changed recently', () => {
  assert.equal(shouldFinalize(true, STUCK_FINALIZE_MS - 1), false);
});

test('shouldFinalize: forces finalize when stuck "generating" but text is stable', () => {
  assert.equal(shouldFinalize(true, STUCK_FINALIZE_MS), true);
});

test('insertIntoFullDocument: inserts right after <head>', () => {
  const out = insertIntoFullDocument('<!DOCTYPE html><html><head><title>x</title></head></html>', SHIM);
  assert.match(out, /<head>\n<script>\/\*shim\*\/<\/script><title>/);
});

test('insertIntoFullDocument: <header> is not mistaken for <head>', () => {
  const html = '<!DOCTYPE html><html><body class="b"><header class="top">T</header></body></html>';
  const out = insertIntoFullDocument(html, SHIM);
  assert.ok(out.includes(`${SHIM}\n<body class="b">`), out);
  assert.ok(out.includes('<header class="top">T</header>'), out);
});

test('insertIntoFullDocument: keeps doctype first when there is no head or body', () => {
  const out = insertIntoFullDocument('<!DOCTYPE html><div>x</div>', SHIM);
  assert.ok(out.startsWith('<!DOCTYPE html>\n<script>'), out);
});
