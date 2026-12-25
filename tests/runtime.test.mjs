import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

// Browser-side modules attach themselves to globalThis instead of exporting.
const require = createRequire(import.meta.url);
globalThis.GeminiInlineUIProtocol = require('../src/shared/protocol.js');
require('../src/content/selectors.js');
require('../src/content/detector.js');
require('../src/sandbox/runtime-shim.js');

const { shouldFinalize, isBlockCompleteForEarlyRender, buildFlowSpecFromBlocks, STUCK_FINALIZE_MS } =
  globalThis.GeminiInlineUIDetector;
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

test('shouldFinalize: finalizes immediately while generating when block is already complete', () => {
  assert.equal(shouldFinalize(true, 0, true), true);
  assert.equal(shouldFinalize(true, 900, false), false);
});

test('isBlockCompleteForEarlyRender: detects complete html, svg, and JSON widgets without waiting for response end', () => {
  assert.equal(isBlockCompleteForEarlyRender('html', '<!DOCTYPE html><html><body>hi</body></html>'), true);
  assert.equal(isBlockCompleteForEarlyRender('html', '<!DOCTYPE html><html><body>hi'), false);
  assert.equal(isBlockCompleteForEarlyRender('html', '<!-- gemini-ui --><div>hi</div><script>x()</script>'), true);
  assert.equal(isBlockCompleteForEarlyRender('html', '<!-- gemini-ui --><div>hi</div><script>x()'), false);
  // No </html> to wait for: a closed inner element is not the end.
  assert.equal(isBlockCompleteForEarlyRender('html', '<div style="a"><div>one</div>'), false);
  assert.equal(isBlockCompleteForEarlyRender('html', '<div style="a"><div>one</div></div>'), true);
  assert.equal(isBlockCompleteForEarlyRender('svg', '<svg><circle/></svg>'), true);
  assert.equal(isBlockCompleteForEarlyRender('svg', '<svg><circle/>'), false);
  assert.equal(isBlockCompleteForEarlyRender('chart', '{"type":"bar","labels":["a"],"datasets":[{"label":"s","data":[1]}]}'), true);
  assert.equal(isBlockCompleteForEarlyRender('chart', '{"type":"bar","labels":["a"]'), false);
  // Readable once its brackets are closed, but the rest is still being written.
  assert.equal(isBlockCompleteForEarlyRender('table', '{"columns":["a"],"rows":[["1"],["2"]'), false);
  assert.equal(isBlockCompleteForEarlyRender('mermaid', 'flowchart TD\nA-->B'), false);
});

test('buildFlowSpecFromBlocks: converts structured markdown sections and loops into a flow spec', () => {
  const spec = buildFlowSpecFromBlocks([
    { kind: 'text', text: 'Il flusso di onboarding B2B trasforma un prospect in utente attivo.' },
    { kind: 'heading', text: '1. Handover' },
    { kind: 'list', items: ['Trasferimento dati CRM', 'Evitare che il cliente debba ripetere informazioni'] },
    { kind: 'heading', text: '2. Configurazione' },
    { kind: 'list', items: ['Provisioning', 'Integrazione ERP'] },
    { kind: 'heading', text: '3. Ciclo di Revisione UAT' },
    { kind: 'text', text: 'Fase iterativa prima del lancio.' },
    { kind: 'list', ordered: true, items: ['Rilascio test', 'Verifica: se emergono errori, torna al punto 1'] }
  ]);
  assert.ok(spec);
  assert.equal(spec.steps.length, 3);
  assert.equal(spec.steps[0].loop, undefined);
  assert.equal(spec.steps[0].title, '1. Handover');
  assert.deepEqual(spec.steps[0].items, ['Trasferimento dati CRM', 'Evitare che il cliente debba ripetere informazioni']);
  assert.equal(spec.steps[2].loop, '3. Ciclo di Revisione UAT');

  // Short/trivial lists should not trigger the flow button.
  assert.equal(buildFlowSpecFromBlocks([{ kind: 'list', items: ['Milk', 'Eggs', 'Bread'] }]), null);

  // Colons inside $...$ math must not split a standalone list step in half.
  const mathList = buildFlowSpecFromBlocks([
    { kind: 'text', text: `${'Intro '.repeat(26)}$a + b + c + d + e$` },
    { kind: 'list', items: [
      'Map $f: A \\to B$ for every node in the graph',
      'Check $g: X \\to Y$ before pushing to queue',
      'Prune if $t + h(u) > T_{\\max}$ across all edges',
      'Stop when destination $v = v_{\\text{target}}$ is popped'
    ] }
  ]);
  assert.ok(mathList);
  assert.equal(mathList.steps[0].title, 'Map $f: A \\to B$ for every node in the graph');
  assert.equal(mathList.steps[0].desc, '');
  assert.ok(!mathList.subtitle.endsWith('$a…') && !/\$(?:[^$]*)$/.test(mathList.subtitle.replace(/\$\$/g, '')), 'subtitle must not leave an unclosed $');

  // Images before headings, before list items, and inside standalone image-only sections.
  const imgFlow = buildFlowSpecFromBlocks([
    { kind: 'image', url: 'https://example.com/hero.jpg', caption: 'Milan' },
    { kind: 'text', text: 'Three day-trip options from Milan.' },
    { kind: 'heading', text: 'Option 1: Lake Como' },
    { kind: 'text', text: 'Lakeside drive and ferry.' },
    { kind: 'image', url: 'https://example.com/varenna.jpg', caption: 'Varenna' },
    { kind: 'list', items: ['Morning: Drive to Varenna'] },
    { kind: 'image', url: 'https://example.com/bellagio.jpg', caption: 'Bellagio' },
    { kind: 'list', items: ['Midday: Ferry to Bellagio', 'Afternoon: Return'] },
    { kind: 'heading', text: 'Option 2: Bergamo' },
    { kind: 'image', url: 'https://example.com/bergamo.jpg', caption: 'Città Alta' },
    { kind: 'heading', text: 'Option 3: Lake Iseo' },
    { kind: 'list', items: ['Ferry to Monte Isola'] }
  ]);
  assert.ok(imgFlow);
  assert.equal(imgFlow.image, 'https://example.com/hero.jpg');
  assert.equal(imgFlow.imageCaption, 'Milan');
  assert.equal(imgFlow.steps.length, 3);
  assert.deepEqual(imgFlow.steps[0].items[0], {
    text: 'Morning: Drive to Varenna',
    image: 'https://example.com/varenna.jpg',
    caption: 'Varenna'
  });
  assert.deepEqual(imgFlow.steps[0].items[1], {
    text: 'Midday: Ferry to Bellagio',
    image: 'https://example.com/bellagio.jpg',
    caption: 'Bellagio'
  });
  assert.equal(imgFlow.steps[0].items[2], 'Afternoon: Return');
  assert.equal(imgFlow.steps[1].kind, undefined);
  assert.equal(imgFlow.steps[1].image, 'https://example.com/bergamo.jpg');
  assert.equal(imgFlow.steps[1].caption, 'Città Alta');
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

require('../src/shared/dyslexic-font.js');
require('../src/sandbox/theme.js');
const { applyTheme, lightColor } = globalThis.GeminiInlineTheme;

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

test('theme: dark theme leaves documents untouched', () => {
  const html = '<style>body{background:#0d0d12;color:#ececf1}</style>';
  assert.equal(applyTheme(html, 'dark'), html);
});

test('theme: light flips page background to light and body text to dark', () => {
  assert.ok(luminance(lightColor('#0d0d12')) > 0.9);
  assert.ok(luminance(lightColor('#ececf1')) < 0.15);
});

test('theme: light keeps pure white text-on-accent and switches mermaid to its light theme', () => {
  const out = applyTheme("color:#ffffff; mermaid.initialize({ theme: 'dark' })", 'light');
  assert.ok(out.includes('#ffffff'));
  assert.ok(out.includes("theme: 'default'"));
});

test('theme: light darkens accent text enough to read on white', () => {
  for (const accent of ['#34d399', '#22d3ee', '#fbbf24', '#c4b5fd']) {
    assert.ok(luminance(lightColor(accent)) < luminance(accent), accent);
  }
});

test('theme: light flips tinted dark rgba surfaces but only softens black shadows', () => {
  const { toLight } = globalThis.GeminiInlineTheme;
  assert.equal(toLight('rgba(0, 0, 0, 0.35)'), 'rgba(0, 0, 0, 0.14)');
  const [, r, g, b, a] = toLight('rgba(22, 22, 34, 0.92)').match(/rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/);
  assert.ok(Math.min(r, g, b) > 220, 'toolbar surface becomes light');
  assert.equal(a, '0.92');
});

test('theme: applyTheme applies color palette and dyslexia/serif font presets cleanly', () => {
  const sample = '<!DOCTYPE html><html><head><style>body{background:#0d0d12;color:#ececf1;font-family:Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;border-color:#8b5cf6;background:rgba(139, 92, 246, 0.24);}</style></head><body><p>Hi</p></body></html>';
  assert.equal(applyTheme(sample, { theme: 'dark', palette: 'violet', font: 'sans' }), sample);

  const emeraldDyslexic = applyTheme(sample, { theme: 'dark', palette: 'emerald', font: 'dyslexic' });
  assert.ok(emeraldDyslexic.includes('#10b981'));
  assert.ok(emeraldDyslexic.includes('rgba(16, 185, 129, 0.24)'));
  assert.ok(!emeraldDyslexic.includes('#8b5cf6'));
  assert.ok(emeraldDyslexic.includes('OpenDyslexic'));
  assert.ok(emeraldDyslexic.includes('data:font/woff2;base64,'));
  assert.ok(emeraldDyslexic.includes('!important'));
  assert.ok(emeraldDyslexic.includes('svg text, svg tspan'));
  assert.ok(emeraldDyslexic.includes('Chart.defaults.font.family'));
  assert.ok(emeraldDyslexic.includes('letter-spacing: 0.035em !important'));

  const roseLight = applyTheme(sample, { theme: 'light', palette: 'rose', font: 'serif' });
  assert.ok(!roseLight.includes('#8b5cf6'));
  assert.ok(!roseLight.includes('#f43f5e'), 'rose dark primary gets light-adjusted');
  assert.ok(roseLight.includes('Georgia'));
});

test('fix request names the format, quotes the error and the start of the block', () => {
  const g = globalThis;
  g.GeminiInlineUISelectors = g.GeminiInlineUISelectors || {};
  require('../src/content/ui-mount.js');
  const { buildFixRequest } = g.GeminiInlineUIMount;
  const msg = buildFixRequest('chart', '\n{"type":"bar","labels":["a"]}', 'Invalid chart JSON');
  assert.match(msg, /`chart` code block/);
  assert.match(msg, /Invalid chart JSON/);
  assert.match(msg, /It starts with: \{"type":"bar"/);
});

const P = globalThis.GeminiInlineUIProtocol;
const msg = (type, extra) => P.createMessage(type, Object.assign({ instanceId: 'w1' }, extra));

test('protocol: STATE_SAVE accepts small plain objects and rejects others', () => {
  assert.equal(P.validateMessage(msg('STATE_SAVE', { state: { idx: 2, status: ['got'] } }), 'w1').ok, true);
  assert.equal(P.validateMessage(msg('STATE_SAVE', { state: [1, 2] }), 'w1').ok, false);
  assert.equal(P.validateMessage(msg('STATE_SAVE', { state: { big: 'x'.repeat(70 * 1024) } }), 'w1').ok, false);
});

test('protocol: RENDER_PAYLOAD savedState is optional but must be an object', () => {
  const base = { format: 'quiz', code: '[]' };
  assert.equal(P.validateMessage(msg('RENDER_PAYLOAD', base), 'w1').ok, true);
  assert.equal(P.validateMessage(msg('RENDER_PAYLOAD', { ...base, savedState: null }), 'w1').ok, true);
  assert.equal(P.validateMessage(msg('RENDER_PAYLOAD', { ...base, savedState: 'x' }), 'w1').ok, false);
  assert.equal(P.validateMessage(msg('RENDER_PAYLOAD', { ...base, autoImages: true }), 'w1').ok, true);
  assert.equal(P.validateMessage(msg('RENDER_PAYLOAD', { ...base, autoImages: 'yes' }), 'w1').ok, false);
});

test('protocol: EXPORT_RESULT only carries PNG data URLs or an error string', () => {
  assert.equal(P.validateMessage(msg('EXPORT_RESULT', { dataUrl: 'data:image/png;base64,AAAA' }), 'w1').ok, true);
  assert.equal(P.validateMessage(msg('EXPORT_RESULT', { dataUrl: 'javascript:alert(1)' }), 'w1').ok, false);
  assert.equal(P.validateMessage(msg('EXPORT_RESULT', { error: 'canvas tainted' }), 'w1').ok, true);
});

test('progress store: key is stable per widget and differs between widgets', () => {
  require('../src/content/progress-store.js');
  const { widgetKey } = globalThis.GeminiInlineProgressStore;
  assert.equal(widgetKey('quiz', '[1]'), widgetKey('quiz', '[1]'));
  assert.notEqual(widgetKey('quiz', '[1]'), widgetKey('quiz', '[2]'));
  assert.notEqual(widgetKey('quiz', '[1]'), widgetKey('flashcards', '[1]'));
});

test('strict policy: meta CSP comes first, our scripts get the nonce, CDN files are allowed by URL', () => {
  const { applyStrictPolicy } = globalThis.GeminiInlineRuntimeShim;
  const html = '<!DOCTYPE html><html><head><title>t</title><script src="https://cdn.jsdelivr.net/npm/x@1.0.0/x.js" integrity="sha384-a"></script></head><body><script>run()</script><script data-giu-untrusted>evil()</script></body></html>';
  const out = applyStrictPolicy(html, 'N0NCE');
  assert.match(out, /<head>\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-N0NCE' https:\/\/cdn\.jsdelivr\.net\/npm\/html-to-image@[^ ]+ https:\/\/cdn\.jsdelivr\.net\/npm\/x@1\.0\.0\/x\.js;/);
  assert.ok(out.includes('<script nonce="N0NCE">run()</script>'));
  assert.ok(out.includes('<script data-giu-untrusted>evil()</script>'), 'untrusted script must stay without nonce');
  assert.ok(!/connect-src[^;]*https/.test(out), 'no network access');
});

test('strict policy: external stylesheet links (KaTeX) are allowed in style-src and font-src', () => {
  const { applyStrictPolicy } = globalThis.GeminiInlineRuntimeShim;
  const html = '<!DOCTYPE html><html><head><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" /></head><body><script>run()</script></body></html>';
  const out = applyStrictPolicy(html, 'N0NCE');
  assert.match(out, /style-src 'unsafe-inline' https:\/\/cdn\.jsdelivr\.net\/npm\/katex@0\.16\.11\/dist\/katex\.min\.css;/);
  assert.match(out, /font-src data: https:\/\/cdn\.jsdelivr\.net;/);
});

test('protocol: EXPORT_HTML_RESULT must carry a non-empty HTML string', () => {
  assert.equal(P.validateMessage(msg('EXPORT_HTML', {}), 'w1').ok, true);
  assert.equal(P.validateMessage(msg('EXPORT_HTML_RESULT', { html: '<!DOCTYPE html><p>x</p>' }), 'w1').ok, true);
  assert.equal(P.validateMessage(msg('EXPORT_HTML_RESULT', { html: '' }), 'w1').ok, false);
  assert.equal(P.validateMessage(msg('EXPORT_HTML_RESULT', { html: 42 }), 'w1').ok, false);
});

test('progress store: an orphaned script (extension reloaded) neither throws nor saves', async () => {
  const { extensionState, save, load } = globalThis.GeminiInlineProgressStore;
  const calls = [];
  const throwing = () => { throw new Error('Extension context invalidated.'); };
  globalThis.chrome = { runtime: {}, storage: { local: { set: throwing, get: throwing } } }; // no runtime.id
  try {
    assert.equal(extensionState(), 'dead');
    assert.doesNotThrow(() => save('k', { idx: 1 }));
    assert.equal(await load('k'), null);
    globalThis.chrome = { runtime: { id: 'x' }, storage: { local: { set: (o) => { calls.push(o); return Promise.resolve(); }, get: (k, cb) => cb({}) } } };
    assert.equal(extensionState(), 'alive');
    save('k', { idx: 2 });
    assert.equal(calls.length, 1);
  } finally {
    delete globalThis.chrome;
  }
  assert.equal(extensionState(), 'none');
});

test('buildFlowSpecFromBlocks: bold labels and sub-points survive, and long explanations are only offered', () => {
  const long = 'x'.repeat(130);
  const spec = buildFlowSpecFromBlocks([
    { kind: 'heading', text: 'Setup' }, { kind: 'list', items: [{ text: 'both send at 1 Mbps.', lead: 'Start:', sub: ['Total = 2 Mbps.', 'Toll = 0.125.'] }] },
    { kind: 'heading', text: 'Balance' }, { kind: 'list', items: ['Step one', 'Step two'] },
    { kind: 'heading', text: 'Why' }, { kind: 'text', text: 'Because.' }
  ]);
  assert.deepEqual(spec.steps[0].items[0], { text: 'both send at 1 Mbps.', lead: 'Start:', sub: ['Total = 2 Mbps.', 'Toll = 0.125.'] });
  assert.equal(spec.prose, true);
  const short = buildFlowSpecFromBlocks([1, 2, 3].flatMap((i) => [{ kind: 'heading', text: `Step ${i}` }, { kind: 'text', text: 'Do it.' }]));
  assert.equal(short.prose, undefined, 'a real process may still be converted');
  const wordy = buildFlowSpecFromBlocks([1, 2, 3].flatMap((i) => [{ kind: 'heading', text: `Part ${i}` }, { kind: 'text', text: long }]));
  assert.equal(wordy.prose, true);
});

test('buildFlowSpecFromBlocks: only numbered steps count as a process', () => {
  const sections = (titles) => buildFlowSpecFromBlocks(titles.flatMap((t) => [{ kind: 'heading', text: t }, { kind: 'text', text: 'Short body.' }]));
  assert.equal(sections(['1. Plan', '2. Build', '3. Ship']).process, true);
  assert.equal(sections(['Fase 1', 'Fase 2', 'Fase 3']).process, true);
  assert.equal(sections(['The Setup', 'How they balance', 'Why it matters']).process, false);
  const list = (ordered) => buildFlowSpecFromBlocks([{ kind: 'list', ordered, items: ['Confront the technology first', 'Check the activation costs', 'Send the request online', 'Return the old modem'] }]);
  assert.equal(list(true).process, true);
  assert.equal(list(false).process, false, 'bullets are points, not steps');
});
