import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const protocol = require('../src/shared/protocol.js');
globalThis.GeminiInlineUIProtocol = protocol;
require('../src/content/selectors.js');
require('../src/content/detector.js');
const { replacesNativeMermaid } = globalThis.GeminiInlineUIDetector;

const chart = (title) => `{"type":"bar","title":"${title}","labels":["A","B"],"datasets":[{"label":"x","data":[1,2]}]}`;

test('splitRunOnFences separates blocks left open by a citation after the fence', () => {
  // As Gemini wrote it: one "Code snippet" block holding the rest of the reply.
  const text = [chart('One'), '```[cite: 1]', '', '```chart', chart('Two'), '```[cite: 1]', '', '### Note', '* a[cite: 1].'].join('\n');
  const parts = protocol.splitRunOnFences(text);
  assert.deepEqual(parts.map((p) => [p.type, p.lang]), [['code', ''], ['code', 'chart'], ['text', undefined]]);
  assert.equal(parts[2].text, '### Note\n* a.');
  parts.slice(0, 2).forEach((p) => assert.equal(protocol.classifyCodeBlock(p.lang || 'Code', p.code).format, 'chart'));
});

test('splitRunOnFences leaves ordinary code alone', () => {
  assert.equal(protocol.splitRunOnFences(chart('One')), null);
  assert.equal(protocol.splitRunOnFences('# Doc\n```js\nconst a = 1;\n```\n'), null);
});

test('only plans and charts replace Gemini\'s own Mermaid card', () => {
  assert.equal(replacesNativeMermaid('flowchart LR\nA --> B'), false);
  assert.equal(replacesNativeMermaid('sequenceDiagram\nA->>B: gantt'), false);
  assert.equal(replacesNativeMermaid('%% colors: Maths=blue\ngantt\n title Plan'), true);
  assert.equal(replacesNativeMermaid('---\ntitle: x\n---\npie\n "a": 1'), true);
  assert.equal(replacesNativeMermaid('xychart-beta\n bar [1, 2]'), true);
});
