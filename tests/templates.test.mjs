import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const P = require('../src/shared/protocol.js');
globalThis.GeminiInlineUIProtocol = P;
// Same load order as sandbox.html: base.js first, then every format file.
const TEMPLATE_DIR = new URL('../src/sandbox/templates/', import.meta.url);
require(fileURLToPath(new URL('base.js', TEMPLATE_DIR)));
for (const f of readdirSync(TEMPLATE_DIR).filter((n) => n.endsWith('.js') && n !== 'base.js')) {
  require(fileURLToPath(new URL(f, TEMPLATE_DIR)));
}
const T = globalThis.GeminiInlineTemplates;

function parsed(fn, value, key = 'spec') {
  const res = fn(typeof value === 'string' ? value : JSON.stringify(value));
  assert.ok(res.ok, res.error);
  return res[key];
}

// One representative document per format, built exactly the way sandbox.js builds them.
const DOCS = {
  flashcards: () => T.buildFlashcardsHtml(parsed(P.parseFlashcards, [{ front: 'Q', back: 'A' }], 'cards')),
  markmap: () => T.buildMarkmapHtml('# Root\n## A\n## B'),
  mermaid: () => T.buildMermaidHtml('graph TD; A-->B'),
  svg: () => T.buildSvgHtml('<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>'),
  chart: () => T.buildChartHtml(parsed(P.parseChartSpec, { type: 'bar', labels: ['a', 'b'], datasets: [{ label: 'x', data: [1, 2] }] })),
  graph: () => T.buildGraphHtml(parsed(P.parseGraphSpec, { nodes: [{ id: 'a' }, { id: 'b' }], links: [{ source: 'a', target: 'b' }] })),
  table: () => T.buildTableHtml(parsed(P.parseTableSpec, { columns: ['name', 'score'], rows: [['a', '1.5'], ['b', '2']] })),
  flow: () => T.buildFlowHtml(parsed(P.parseFlowSpec, { title: 't', steps: ['a', { loop: 'x', items: ['b'] }] })),
  metrics: () => T.buildMetricsHtml(parsed(P.parseMetricsSpec, { kpis: [{ label: 'k', value: '1' }], bars: [{ label: 'b', value: 1, max: 2 }] })),
  quiz: () => T.buildQuizHtml(parsed(P.parseQuizSpec, [{ q: '2+2?', options: ['3', '4'], answer: 1 }])),
  schema: () => T.buildSchemaHtml(parsed(P.parseSchemaSpec, {
    title: 'GTFS',
    tables: [
      { id: 'trips', name: 'trips.txt', fields: [{ name: 'trip_id', key: 'PK' }] },
      { id: 'stop_times', name: 'stop_times.txt', fields: [{ name: 'trip_id', key: 'FK' }] }
    ],
    links: [{ from: 'trips.trip_id', to: 'stop_times.trip_id' }]
  })),
  plot: () => T.buildPlotHtml(parsed(P.parsePlotSpec, {
    title: 'Damped Sine',
    functions: [{ expr: 'sin(a*x)*exp(-0.2*x)', label: 'f(x)' }],
    params: [{ name: 'a', min: 1, max: 5, value: 2 }],
    xRange: [0, 10],
    derivative: true,
    integral: [0, 3.14]
  })),
  trace: () => T.buildTraceHtml(parsed(P.parseTraceSpec, {
    title: 'Binary Search',
    complexity: 'O(log n)',
    code: ['while l <= r:', '  mid = (l + r) // 2'],
    steps: [{ line: 0, array: [1, 3, 5, 7], pointers: { l: 0, r: 3 }, vars: { target: 5 }, note: 'init' }]
  })),
  travel: () => T.buildTravelHtml(parsed(P.parseTravelSpec, {
    title: 'Kyoto Weekend',
    destination: 'Kyoto',
    duration: '2 days',
    budget: '€500',
    days: [{ day: 1, title: 'Temples', items: [{ time: '09:00', title: 'Fushimi Inari', type: 'sight', location: 'Fushimi' }] }],
    checklist: ['IC Card', 'Passport']
  })),
  recipe: () => T.buildRecipeHtml(parsed(P.parseRecipeSpec, {
    title: 'Pasta Pomodoro',
    servings: 2,
    prepTime: '5 min',
    cookTime: '15 min',
    ingredients: [{ name: 'Spaghetti', amount: 200, unit: 'g' }],
    steps: [{ text: 'Boil pasta for 10 min', timerSec: 600 }]
  }))
};

function inlineScripts(html) {
  return [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
}

for (const [format, build] of Object.entries(DOCS)) {
  test(`template ${format}: every inline <script> is valid JavaScript`, () => {
    const html = build();
    assert.match(html, /<!DOCTYPE html>/i);
    for (const code of inlineScripts(html)) {
      // Catches escapes lost inside template literals (e.g. "\d" turning into "d" mid-regex
      // is not a syntax error, but "\n" inside a string literal is).
      assert.doesNotThrow(() => new vm.Script(code), `${format} script failed to parse`);
    }
  });
}

test('template table: numeric-column regex keeps its backslashes', () => {
  assert.ok(DOCS.table().includes('(-?\\d+(?:\\.\\d+)?)'));
});

test('template quiz: whitespace-normalizing regex keeps its backslash', () => {
  assert.ok(DOCS.quiz().includes('.replace(/\\s+/g'));
});

test('sandbox.html loads every template file', () => {
  const html = readFileSync(new URL('../src/sandbox/sandbox.html', import.meta.url), 'utf8');
  for (const f of readdirSync(TEMPLATE_DIR).filter((n) => n.endsWith('.js'))) {
    assert.ok(html.includes(`templates/${f}`), `sandbox.html is missing templates/${f}`);
  }
});

test('test-payloads.js covers every SUPPORTED_FORMATS entry', () => {
  require('../tests/test-payloads.js');
  const langs = new Set((globalThis.GEMINI_TEST_PAYLOADS || []).map((p) => p.lang));
  for (const fmt of P.SUPPORTED_FORMATS) {
    assert.ok(langs.has(fmt), `test-payloads.js is missing a sample for ${fmt}`);
  }
});

test('manifest.json sandbox CSP restricts connect-src and SAVED_INFO_PROMPT omits flashcards', () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  assert.match(manifest.content_security_policy.sandbox, /\bconnect-src data: blob:/);
  assert.doesNotMatch(P.SAVED_INFO_PROMPT, /`flashcards`/);
});

test('PHOTO_BANNER_JS gates https images behind click-to-load while rendering data:image directly', () => {
  const travelHtml = DOCS.travel();
  assert.ok(travelHtml.includes('Load image'));
  assert.ok(travelHtml.includes("url.indexOf('https://') === 0"));
  assert.ok(!/<img[^>]+src="https:/i.test(travelHtml));

  const flowWithPhotos = T.buildFlowHtml(parsed(P.parseFlowSpec, {
    title: 'Lake Como',
    image: 'https://example.com/como.jpg',
    steps: [
      { title: 'Option 1', items: [{ text: 'Varenna', image: 'https://example.com/varenna.jpg', caption: 'Varenna' }] },
      { title: 'Summary', image: 'data:image/png;base64,AA==' }
    ]
  }));
  assert.ok(flowWithPhotos.includes('Load image'));
  assert.ok(flowWithPhotos.includes('Load all images'));
  assert.ok(!/<img[^>]+src="https:/i.test(flowWithPhotos));
  for (const code of inlineScripts(flowWithPhotos)) {
    assert.doesNotThrow(() => new vm.Script(code));
  }
});

test('popup.html and popup.js include opt-autoConvertAll, font, and palette controls', () => {
  const html = readFileSync(new URL('../src/popup/popup.html', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../src/popup/popup.js', import.meta.url), 'utf8');
  assert.ok(html.includes('id="opt-autoConvertAll"'));
  assert.ok(html.includes('id="opt-font"'));
  assert.ok(html.includes('value="dyslexic"'));
  assert.ok(html.includes('id="opt-palette"'));
  assert.ok(!html.includes('id="opt-autoRenderMermaid"'));
  assert.ok(!html.includes('id="copy-prompt-btn"'));
  assert.ok(!html.includes('id="opt-autoUiPrompt"'));
  assert.ok(js.includes("'autoConvertAll'"));
  assert.ok(js.includes('autoRenderMermaid: el.checked'));
  assert.ok(js.includes('palette'));
});

test('zoomable widgets only zoom on Ctrl/Cmd + wheel, never on a plain page scroll', () => {
  const docs = {
    mermaid: T.buildMermaidHtml('flowchart LR\n A --> B'),
    graph: T.buildGraphHtml(parsed(P.parseGraphSpec, { nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ from: 'a', to: 'b' }] })),
    markmap: T.buildMarkmapHtml('# Root\n## Child')
  };
  for (const [name, html] of Object.entries(docs)) {
    assert.ok(html.includes('window.giuGuardD3Zoom = function'), `${name} includes the shared zoom rule`);
    assert.ok(!/Scroll to zoom/.test(html), `${name} hint mentions the modifier`);
  }
  assert.ok(docs.graph.includes('giuGuardD3Zoom(zoom, svg)'));
  assert.ok(docs.markmap.includes('giuGuardD3Zoom(radialZoom, svg)'));
  assert.ok(docs.markmap.includes('giuGuardD3Zoom(mmInstance.zoom, mmInstance.svg)'));
  assert.ok(docs.markmap.includes('pan: false'));
  assert.ok(docs.mermaid.includes('if (!window.giuIsZoomWheel(e))'));

  // Run the shared helpers against a fake d3 zoom behaviour.
  const src = T.WHEEL_ZOOM_JS.replace(/^<script>/, '').replace(/<\/script>$/, '');
  const win = {};
  vm.runInNewContext(src, { window: win, navigator: { platform: 'MacIntel' }, document: {}, setTimeout, clearTimeout, Math });
  const zoom = { filter(fn) { this.f = fn; return this; }, wheelDelta(fn) { this.wd = fn; return this; } };
  const handlers = {};
  win.giuGuardD3Zoom(zoom, { on(name, fn) { handlers[name] = fn; return this; } });
  assert.equal(zoom.f({ type: 'wheel', deltaY: 100 }), false, 'plain wheel scrolls the page');
  assert.equal(zoom.f({ type: 'wheel', deltaY: 100, ctrlKey: true }), true, 'ctrl/pinch zooms');
  assert.equal(zoom.f({ type: 'wheel', deltaY: 100, metaKey: true }), true, 'cmd zooms');
  assert.equal(zoom.f({ type: 'mousedown', button: 0 }), true, 'drag still pans');
  assert.equal(handlers['dblclick.zoom'], null, 'double-click no longer zooms');
  // A Ctrl + mouse-wheel notch is capped (d3 would otherwise zoom 4x per notch).
  assert.ok(Math.abs(zoom.wd({ deltaY: -100, deltaMode: 0, ctrlKey: true }) - 0.25) < 1e-9);
  assert.ok(win.giuWheelZoomFactor({ deltaY: 4, deltaMode: 0, ctrlKey: true }) < 1);
});

test('templates never download files themselves (the sandboxed frame blocks it; the toolbar Export menu does it)', () => {
  for (const f of readdirSync(TEMPLATE_DIR).filter((n) => n.endsWith('.js'))) {
    const src = readFileSync(new URL(f, TEMPLATE_DIR), 'utf8');
    assert.ok(!/\.download\s*=/.test(src), `${f} sets <a download>`);
    assert.ok(!/id="(png|csv|anki)-btn"/.test(src), `${f} has its own export button`);
  }
});

test('mermaid waits for a laid-out frame before rendering and retries the layout error once', () => {
  const html = T.buildMermaidHtml('flowchart TD\n A -->|Si| B');
  // Rendering while the frame is display:none (collapsed widget, "show code", hidden tab)
  // throws "Could not find a suitable point for the given distance" for valid diagrams.
  assert.ok(/async function render\(\) \{\s*await waitForLayout\(\);/.test(html), 'render waits for layout');
  assert.ok(html.includes('viewport.getBoundingClientRect().width > 0'));
  assert.ok(html.includes('new ResizeObserver(check)'));
  assert.ok(html.includes('/suitable point for the given distance/i'), 'layout error is retried, not reported');
});
