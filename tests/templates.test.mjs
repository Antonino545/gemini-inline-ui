import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const P = require('../src/shared/protocol.js');
const R = require('../src/shared/rich-text.js');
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
  })),
  ui: () => T.buildUiHtml(parsed(P.parseUiSpec, { title: 't', state: { n: 1 }, ui: [{ type: 'slider', bind: 'n' }, { type: 'chart', labels: ['a'], values: [1] }, '$x_1$ is {n}'] }))
};

// Without the "More" list, which needs a real page (its buttons are what the tests press).
const runnable = (html) => inlineScripts(html).filter((js) => !js.includes('giuMoreViews = '));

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

const numbersOf = (...cells) => T.readTableNumbers(cells.map((c) => [c]), 1)[0].map((n) => n && n.num);

test('table numbers: Italian thousands are recognised from the whole table', () => {
  // Shapes from a real reply: the area column alone is ambiguous ("10.832").
  const rows = [['1.270.000', '10.832', '117'], ['10.010.000', '23.864', '419'], ['123.000', '3.261', '38']];
  const cols = T.readTableNumbers(rows, 3).map((c) => c.map((n) => n.num));
  assert.deepEqual(cols, [[1270000, 10010000, 123000], [10832, 23864, 3261], [117, 419, 38]]);
});

test('table numbers: the column decides what a separator means', () => {
  assert.deepEqual(numbersOf('€1,449', '€900'), [1449, 900]);
  assert.deepEqual(numbersOf('1.23 kg', '10.5 kg'), [1.23, 10.5]);
  assert.deepEqual(numbersOf('3,5%', '12,25%'), [3.5, 12.25]);
  assert.deepEqual(numbersOf('1.234,50 €', '1.234 €'), [1234.5, 1234]);
  assert.deepEqual(numbersOf('1,234.50', '1,234'), [1234.5, 1234]);
  assert.deepEqual(numbersOf('1.234', '2.345'), [1.234, 2.345]);
  assert.deepEqual(numbersOf('0.912', '0.875'), [0.912, 0.875]);
  assert.deepEqual(numbersOf('534', '1.082'), [534, 1082]);
  assert.deepEqual(numbersOf('1 270 000', "10'832"), [1270000, 10832]);
  assert.deepEqual(numbersOf('~€1,357 – €1,399', '-5', '−5', '$-5', '-$5'), [1357, -5, -5, -5, -5]);
});

test('table numbers: dates, times, versions and text are not numbers', () => {
  assert.deepEqual(numbersOf('2024-01-05', '05/01/2024', '10.12.2024', '09:30', '3/4', '1.2.3', '192.168.1.1', 'N/A', '', 'Up to 18'),
    Array(10).fill(null));
});

test('table numbers: only bare values can be charted', () => {
  const exact = T.readTableNumbers([['10 kg'], ['€5'], ['5 €'], ['~5'], ['€1,449 (16GB)'], ['10-15 h']], 1)[0].map((n) => n.exact);
  assert.deepEqual(exact, [true, true, true, false, false, false]);
});

// Runs the real table script against a minimal DOM.
function runTable(spec) {
  const make = (tag) => {
    const el = {
      tag, children: [], style: {}, dataset: {}, listeners: {}, attrs: {}, text: '', classList: { toggle() {} },
      setAttribute(name, value) { el.attrs[name] = String(value); },
      set textContent(v) { el.text = String(v); el.children = []; },
      get textContent() { return el.text + el.children.map((c) => c.textContent).join(''); },
      appendChild(c) { el.children.push(c); return c; },
      addEventListener(type, fn) { el.listeners[type] = fn; },
      querySelectorAll() { return el.children; }
    };
    return el;
  };
  const ids = {};
  const math = [];
  const document = {
    getElementById: (id) => (ids[id] = ids[id] || make(id)),
    createElement: make,
    createTextNode: (t) => ({ tag: '#text', textContent: t })
  };
  const charts = [];
  const window = { addEventListener() {}, Chart: function Chart(_, cfg) { charts.push(cfg); this.destroy = () => {}; } };
  const ctx = vm.createContext({ document, window, NodeFilter: { SHOW_TEXT: 4 } });
  for (const code of runnable(T.buildTableHtml(parsed(P.parseTableSpec, spec)))) {
    vm.runInContext(code, ctx);
    if (window.giuRenderMath) window.giuRenderMath = (el) => math.push(el);
  }
  return {
    ids, charts, math,
    column: (i) => ids['tbl-body'].children.map((tr) => tr.children[i].textContent),
    sort: (i) => ids['tbl-head'].children[0].children[i].listeners.click(),
    view: (v) => ids['view-switch'].children.find((b) => b.dataset.view === v).listeners.click()
  };
}

test('template table: sorts by number, with non-numbers last in both directions', () => {
  const t = runTable({ columns: ['Regione', 'Popolazione'], rows: [['Abruzzo', '1.270.000'], ['Lombardia', '10.010.000'], ['X', 'N/A'], ['Aosta', '123.000'], ['Molise', '289.000'], ['Umbria', '854.000']] });
  t.sort(1);
  assert.deepEqual(t.column(0), ['Aosta', 'Molise', 'Umbria', 'Abruzzo', 'Lombardia', 'X']);
  t.sort(1);
  assert.deepEqual(t.column(0), ['Lombardia', 'Abruzzo', 'Umbria', 'Molise', 'Aosta', 'X']);
});

test('template table: headers are sort buttons that say the order, and numbers line up right', () => {
  const t = runTable({ columns: ['Name', 'KB', 'Note'], rows: [['a', '10', 'x'], ['b', '9', 'y']] });
  const head = () => t.ids['tbl-head'].children[0].children;
  assert.deepEqual(head().map((th) => th.children[0].tag), ['button', 'button', 'button']);
  assert.deepEqual(head().map((th) => th.className || ''), ['', 'num', '']);
  assert.equal(head()[1].attrs['aria-sort'], undefined);
  t.sort(1);
  assert.equal(head()[1].attrs['aria-sort'], 'ascending');
  t.sort(1);
  assert.equal(head()[1].attrs['aria-sort'], 'descending');
  t.ids['tbl-search'].listeners.input({ target: { value: 'zzz' } });
  assert.match(t.ids['tbl-body'].textContent, /No rows match “zzz”/);
  assert.equal(t.ids['tbl-count'].textContent, '0 of 2');
});

test('describeChart says what a chart shows', () => {
  assert.equal(T.describeChart('Sales', 'bar', ['Jan', 'Feb'], [{ label: 'EUR', data: [3, 5] }]), 'Sales. bar chart. EUR: Jan 3; Feb 5');
  assert.equal(T.describeChart('', 'scatter', undefined, [{ data: [{ x: 1, y: 2 }] }]), 'scatter chart. 1, 2');
  assert.match(T.describeChart('Long', 'line', [], [{ label: 'a', data: Array(30).fill(1) }]), /and 18 more$/);
});

test('every built-in widget gets the accessibility layer, and its script compiles', () => {
  for (const [name, build] of Object.entries(DOCS)) {
    const html = T.addA11y(build(), (doc, extra) => extra + doc);
    assert.equal(html.split('id="giu-a11y"').length, 2, name);
    assert.ok(html.indexOf('id="giu-a11y"') < html.search(/<\/head>/i), name);
    for (const code of inlineScripts(html)) new vm.Script(code);
  }
});

test('template table: text and ISO dates still sort as text', () => {
  const t = runTable({ columns: ['n', 'd'], rows: [['item 10', '2024-02-01'], ['item 9', '2023-12-31']] });
  t.sort(0);
  assert.deepEqual(t.column(0), ['item 9', 'item 10']);
  t.sort(1);
  assert.deepEqual(t.column(1), ['2023-12-31', '2024-02-01']);
});

test('template table: charts use real values, one column at a time when sizes differ a lot', () => {
  const t = runTable({ columns: ['r', 'pop', 'km²', 'dens'], rows: [['A', '1.270.000', '10.832', '117'], ['B', '10.010.000', '23.864', '419']] });
  t.view('bar');
  assert.deepEqual(JSON.parse(JSON.stringify(t.charts.at(-1).data.datasets.map((d) => d.data))), [[1270000, 10010000]]);
  t.ids['pie-col-select'].value = '2';
  t.ids['pie-col-select'].listeners.change();
  assert.deepEqual(JSON.parse(JSON.stringify(t.charts.at(-1).data.datasets.map((d) => d.data))), [[10832, 23864]]);
  const same = runTable({ columns: ['r', 'x', 'y'], rows: [['A', '1', '2'], ['B', '3', '4']] });
  same.view('bar');
  assert.equal(same.charts.at(-1).data.datasets.length, 2);
});

test('template table: backtick spans become code elements', () => {
  const t = runTable({ columns: ['a', 'b'], rows: [['`x` + `y`', 'plain ` tick']] });
  const [a, b] = t.ids['tbl-body'].children[0].children;
  assert.deepEqual(a.children.map((c) => [c.tag, c.textContent]), [['code', 'x'], ['#text', ' + '], ['code', 'y']]);
  assert.deepEqual(b.children.map((c) => [c.tag, c.textContent]), [['#text', 'plain ` tick']]);
});

test('math rendering leaves price ranges alone', () => {
  assert.equal(R.toPlain('$899-$999'), '$899-$999');
  assert.equal(R.toPlain('US$5/US$10'), 'US$5/US$10');
  assert.equal(R.toPlain('$O(n)$ average, $n > 1{,}000$'), 'O(n) average, n > 1{,}000');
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

test('chart units: only real units in brackets count', () => {
  const units = ['Weight (kg)', 'Battery (Hours)', 'Screen [inches]', 'Sales (2024)', 'Revenue (forecast)', 'Pace (€200k/yr)', 'Plain', 'Height (m)', 'Cost (EUR)'].map(T.unitOfLabel);
  assert.deepEqual(units, ['kg', 'h', 'in', '', '', '', '', 'm', '€']);
});

test('chart units: datasets split only when units really differ', () => {
  const groups = (...labels) => T.groupByUnit(labels.map((label) => ({ label })), T.unitOfLabel);
  assert.deepEqual(groups('Weight (kg)', 'Battery (Hours)', 'Max weight (kg)', 'Score'), [[0, 2], [1], [3]]);
  assert.deepEqual(groups('Monthly Sales (€)', 'Target Pace (€200k/yr)'), [[0, 1]]);
  assert.deepEqual(groups('2023', '2024'), [[0, 1]]);
});

function runChart(spec) {
  const make = (tag) => {
    const el = {
      tag, children: [], style: {}, dataset: {}, listeners: {}, classes: new Set(), parentNode: null,
      classList: { toggle: (c, on) => (on ? el.classes.add(c) : el.classes.delete(c)), remove: (c) => el.classes.delete(c), add: (c) => el.classes.add(c) },
      set textContent(v) { el.text = String(v); el.children = []; },
      get textContent() { return el.text; },
      appendChild(c) { c.parentNode = el; el.children.push(c); return c; },
      insertBefore(c) { return el.appendChild(c); },
      removeChild(c) { el.children = el.children.filter((x) => x !== c); },
      addEventListener(type, fn) { el.listeners[type] = fn; },
      querySelectorAll: () => el.children.filter((c) => c.dataset.chartType)
    };
    return el;
  };
  const ids = {};
  const live = new Set();
  const window = { Chart: function Chart(_, cfg) { live.add(cfg); this.destroy = () => live.delete(cfg); } };
  const ctx = vm.createContext({ window, document: { getElementById: (id) => (ids[id] = ids[id] || make(id)), createElement: make } });
  runnable(T.buildChartHtml(parsed(P.parseChartSpec, spec))).forEach((code) => vm.runInContext(code, ctx));
  const buttons = () => ids['chart-controls'].children.filter((b) => b.dataset.chartType);
  return {
    types: () => buttons().map((b) => b.dataset.chartType),
    labels: () => [...live].map((c) => [...c.data.datasets].map((d) => d.label)),
    data: () => [...live].map((c) => [...c.data.datasets].map((d) => [...d.data])),
    click: (t) => buttons().find((b) => b.dataset.chartType === t).listeners.click()
  };
}

test('template chart: mixed units get one chart each and no pie', () => {
  // Shape of a real reply comparing laptops.
  const t = runChart({ type: 'bar', labels: ['A', 'B'], datasets: [{ label: 'Weight (kg)', data: [1, 2] }, { label: 'Battery (Hours)', data: [18, 9] }] });
  assert.deepEqual(t.labels(), [['Weight (kg)'], ['Battery (Hours)']]);
  assert.deepEqual(t.types(), ['bar', 'line', 'area', 'radar']);
  t.click('radar');
  assert.deepEqual(t.data(), [[[50, 100], [100, 50]]]);
  t.click('line');
  assert.equal(t.labels().length, 2);
});

test('template chart: one unit stays one chart, and pie is kept for one series', () => {
  const two = runChart({ type: 'line', labels: ['A'], datasets: [{ label: 'x', data: [1] }, { label: 'y', data: [2] }] });
  assert.deepEqual(two.labels(), [['x', 'y']]);
  assert.ok(!two.types().includes('pie'));
  const one = runChart({ type: 'bar', labels: ['A', 'B'], datasets: [{ label: 'x', data: [1, 2] }] });
  assert.ok(one.types().includes('pie'));
  const asked = runChart({ type: 'pie', labels: ['A'], datasets: [{ label: 'x', data: [1] }, { label: 'y', data: [2] }] });
  assert.ok(asked.types().includes('pie'));
});

test('content.js treats the loading card as its own UI', () => {
  const src = readFileSync(new URL('../src/content/content.js', import.meta.url), 'utf8');
  for (const name of ['STALE_UI =', 'OWN_UI_SELECTOR =']) {
    assert.match(src.slice(src.indexOf(name)).split(';')[0], /\.giu-loading-card/, name);
  }
});

// ---------- giu kit (standard elements inside html widgets) ----------
const KIT_PAYLOAD = () => {
  require('../tests/test-payloads.js');
  return globalThis.GEMINI_TEST_PAYLOADS.find((p) => /giu kit/.test(p.name)).code;
};
const insert = (html, extra) => html.replace(/<head>/, () => `<head>${extra}`);

function kitDom() {
  const make = (tag) => {
    const el = {
      tag, children: [], style: {}, listeners: {}, text: '', className: '',
      classList: { add: (c) => { el.className += ` ${c}`; } },
      attrs: {}, setAttribute(name, value) { el.attrs[name] = value; },
      set textContent(v) { el.text = String(v); el.children = []; },
      get textContent() { return el.text + el.children.map((c) => c.textContent).join(' '); },
      get lastChild() { return el.children.at(-1); },
      appendChild(c) { el.children.push(c); return c; },
      removeChild(c) { el.children = el.children.filter((x) => x !== c); },
      addEventListener(type, fn) { el.listeners[type] = fn; },
      getBoundingClientRect: () => ({ left: kitDom.left }),
      all(test) { return el.children.flatMap((c) => [...(test(c) ? [c] : []), ...c.all(test)]); }
    };
    return el;
  };
  const body = make('body');
  const live = new Set();
  const updates = [];
  const window = {
    giuText: R,
    Chart: function Chart(_, cfg) { Object.assign(this, cfg, { update: () => updates.push(this), destroy: () => live.delete(this) }); live.add(this); }
  };
  const document = { body, createElement: make, createElementNS: (_, tag) => make(tag), createTextNode: (t) => { const n = make('#text'); n.textContent = t; return n; }, getElementById: () => null, querySelector: () => null };
  const ctx = vm.createContext({ window, document });
  return { body, live, updates, window, run: (code) => { vm.runInContext(code, ctx); if (window.giu) ctx.giu = window.giu; } };
}
const byClass = (name) => (el) => String(el.className).split(' ').includes(name);
const runKit = (code, setup) => {
  const dom = kitDom();
  if (setup) setup(dom);
  inlineScripts(T.addKit(code, insert)).forEach(dom.run);
  return dom;
};

test('giu kit: added only to html that calls it', () => {
  assert.ok(T.usesKit(KIT_PAYLOAD()));
  assert.ok(!T.usesKit('<!DOCTYPE html><p>Plain page about giugno</p>'));
  const full = T.addKit('<!DOCTYPE html><html><head><title>x</title></head><body><script>giu.chart("a",{})</script></body></html>', insert);
  assert.ok(full.indexOf('window.giu =') < full.indexOf('giu.chart("a"'));
  assert.equal(full.match(/<!doctype/gi).length, 1);
});

test('giu kit: a short app draws cards, chart and sliders, and recomputes on input', () => {
  const dom = runKit(KIT_PAYLOAD());
  const cards = () => dom.body.all(byClass('giu-kpi-value')).map((c) => c.textContent);
  assert.equal(cards()[0], '€753');
  assert.equal(dom.live.size, 1);
  const inputs = dom.body.all((el) => el.tag === 'input');
  assert.equal(inputs.length, 6);
  inputs[3].value = '6';
  inputs[3].listeners.input();
  assert.notEqual(cards()[0], '€753');
  assert.equal(dom.live.size, 1, 'the chart is updated, not rebuilt');
  assert.ok(dom.updates.length > 0);
});

test('giu kit: an app keeps a margin even when the page resets its padding', () => {
  const code = '<script>giu.app({kpis:[{label:"x",value:1}]})</script>';
  const padding = (left) => {
    kitDom.left = left;
    return runKit(code).body.all(byClass('giu-app'))[0].style.padding;
  };
  assert.equal(padding(0), '14px');
  assert.equal(padding(14), undefined);
});

// Real reply shape: the app used to be drawn outside <body>, without any margin.
test('giu kit: a doctype followed by just a script is wrapped in a body', () => {
  const html = T.addKit('<!-- gemini-ui -->\n<!doctype html>\n<script>\ngiu.app({kpis:[]});\n</script>', insert);
  assert.equal(html.match(/<!doctype/gi).length, 1);
  assert.ok(html.indexOf('<body>') < html.indexOf('giu.app({kpis'));
});

test('giu kit: an app called from <head> waits for the body', () => {
  const ready = [];
  const document = { body: null, addEventListener: (type, fn) => ready.push([type, fn]) };
  T.giuKit({}, document, T.unitOfLabel, T.groupByUnit).app({ kpis: [] });
  // One for the page's own sliders, one for the app that waits.
  assert.deepEqual(ready.map(([type]) => type), ['input', 'DOMContentLoaded', 'DOMContentLoaded']);
});

test('giu kit: slider positions are restored and saved without losing other progress', () => {
  let saved = null;
  const dom = runKit('<script>giu.app({inputs:[{id:"a",label:"A",min:0,max:10,step:1,value:5,unit:"€"}],compute:(v)=>({kpis:[{label:"x",value:v.a}]})})</script>',
    (d) => { d.window.giuState = { initial: { mine: 1, giuInputs: { a: 99 } }, save: (s) => { saved = s; } }; });
  const input = dom.body.all((el) => el.tag === 'input')[0];
  assert.equal(input.value, 10, 'kept inside the range');
  assert.equal(dom.body.all(byClass('giu-slider-value'))[0].textContent, '€10');
  input.value = '3';
  input.listeners.input();
  assert.deepEqual(JSON.parse(JSON.stringify(saved)), { mine: 1, giuInputs: { a: 3 } });
});

test('giu kit: mixed units get one chart each, like the chart widget', () => {
  const dom = runKit('<script>giu.app({chart:{type:"bar",labels:["a"],datasets:[{label:"W (kg)",data:[1]},{label:"B (h)",data:[9]}]}})</script>');
  assert.equal(dom.live.size, 2);
});

test('giu kit: html snippets that call it render without the gemini-ui comment', () => {
  const S = P.DEFAULT_SETTINGS;
  assert.equal(P.classifyCodeBlock('html', '<div id="a"></div><script>giu.chart("a", {})</script>', S).mode, 'auto-render');
  assert.equal(P.classifyCodeBlock('html', '<p>giu.chart( in text</p>', S).mode, 'manual-button');
});

test('giu kit: the Skill and saved-info prompt teach only calls that exist', () => {
  const skill = readFileSync(new URL('../gemini-skill/SKILL.md', import.meta.url), 'utf8');
  const kit = Object.keys(T.giuKit({}, {}, T.unitOfLabel, T.groupByUnit));
  const calls = [...(skill + P.SAVED_INFO_PROMPT).matchAll(/giu\.(\w+)\(/g)].map((m) => m[1]);
  assert.ok(calls.length > 0);
  calls.forEach((c) => assert.ok(kit.includes(c), c));
  const example = skill.match(/<script>[\s\S]*?<\/script>/)[0];
  assert.equal(runKit(example).body.all(byClass('giu-kpi')).length, 1);
});

test('charts: hovering shows every series at that label, with a line on line charts only', () => {
  assert.deepEqual(T.hoverMode('line'), { mode: 'index', intersect: false });
  assert.equal(T.hoverMode('pie').intersect, true);
  const draw = (type, active) => {
    const lines = [];
    const ctx = { save() {}, restore() {}, beginPath() {}, stroke() {}, moveTo: (x, y) => lines.push([x, y]), lineTo: (x, y) => lines.push([x, y]) };
    T.hoverLine().afterDatasetsDraw({ config: { type }, ctx, chartArea: { top: 5, bottom: 95 }, getActiveElements: () => active });
    return lines;
  };
  assert.deepEqual(draw('line', [{ element: { x: 40 } }]), [[40, 5], [40, 95]]);
  assert.deepEqual(draw('line', []), []);
  assert.deepEqual(draw('bar', [{ element: { x: 40 } }]), []);
  for (const html of [DOCS.chart(), DOCS.table(), T.addKit('<script>giu.app({})</script>', insert)]) {
    assert.match(html, /plugins: \[(?:markerPlugin, )?hoverLine\(\)\]/);
  }
});

test('mermaid gantt: no light colours from the base theme, and room for section names', () => {
  const html = DOCS.mermaid();
  for (const key of ['sectionBkgColor', 'altSectionBkgColor', 'gridColor', 'taskTextDarkColor', 'doneTaskBkgColor']) {
    assert.match(html, new RegExp(`"${key}":"#`), key);
  }
  const short = T.ganttLayout('gantt\n section A\n x :a1, 2026-01-01, 1d', 900);
  const long = T.ganttLayout('gantt\n  section Databases (Exam Day 18)\n  x :a1, 2026-01-01, 1d', 900);
  assert.ok(long.leftPadding >= 160 && long.leftPadding > short.leftPadding);
  assert.equal(long.useWidth, 868);
  // A normal Gemini chat is about 550px wide: no column, text at full size.
  const chat = T.ganttLayout('gantt\n  section Databases (Exam Day 18)\n  x :a1, 2026-01-01, 1d', 530);
  assert.deepEqual([chat.leftPadding, chat.useWidth], [20, 498]);
  // Fullscreen: rows spread over the height, within limits.
  const rowsOf = (n) => `gantt\n title a: b\n dateFormat HH:mm\n %% note: x\n section S\n${' t :a, 2026-01-01, 1d\n'.repeat(n)}`;
  const pitch = (n, w, h) => { const l = T.ganttLayout(rowsOf(n), w, h); return l.barHeight + l.barGap; };
  assert.equal(pitch(13, 1200, 770), 40);
  assert.equal(pitch(2, 1200, 850), 56);
  assert.equal(pitch(40, 1200, 850), 28);
  assert.equal(pitch(10, 530, 850), 38);
  assert.equal(T.ganttLayout(rowsOf(1), 1200, 850).fontSize, chat.fontSize);
  // Fit in fullscreen: the rows take exactly the height there is, whatever their number.
  for (const n of [4, 13, 20, 30]) {
    const l = T.ganttLayout(rowsOf(n), 1200, 620, 1, 480);
    const height = n * (l.barHeight + l.barGap) + 2 * l.topPadding - 26;
    assert.ok(height <= 506, `${n} rows: ${height}`);
    assert.ok(l.fontSize >= 9 && l.barGap >= 3 && l.barHeight > l.fontSize, `${n} rows`);
    assert.equal(l.useWidth, 1168);
  }
  assert.equal(T.ganttLayout(rowsOf(20), 1440, 630, 1, 466).fontSize, 11);
  // - and + change text, bars and rows, never the width.
  for (const [w, h] of [[530, 700], [1200, 620]]) {
    const [small, normal, large] = [0.75, 1, 1.5].map((z) => T.ganttLayout(rowsOf(13), w, h, z));
    assert.ok(small.fontSize < normal.fontSize && normal.fontSize < large.fontSize);
    assert.ok(small.barHeight < normal.barHeight && normal.barHeight < large.barHeight);
    assert.equal(small.useWidth, normal.useWidth);
    assert.equal(large.useWidth, normal.useWidth);
    [small, normal, large].forEach((l) => assert.ok(l.barGap >= 6));
  }
  assert.equal(T.ganttLayout('gantt\n x :a1, 2026-01-01, 1d', 300).useWidth, 480);
});

test('mermaid gantt: labels stay off the section names, and bars stay light in light mode', () => {
  assert.deepEqual(T.ganttLabelSide({ x: 200, width: 60 }, 150, 800, 180), { side: 'right', room: 532 });
  assert.deepEqual(T.ganttLabelSide({ x: 700, width: 60 }, 150, 800, 180), { side: 'left', room: 512 });
  // No room on either side: the roomier one, where the label is shortened.
  assert.deepEqual(T.ganttLabelSide({ x: 200, width: 120 }, 300, 498, 20), { side: 'left', room: 172 });
  assert.deepEqual(T.ganttLabelSide({ x: 100, width: 120 }, 300, 498, 20), { side: 'right', room: 270 });
  require('../src/sandbox/theme.js');
  const brightness = (hex) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
  const html = DOCS.mermaid();
  for (const key of ['taskBkgColor', 'activeTaskBkgColor', 'doneTaskBkgColor', 'critBkgColor']) {
    const dark = html.match(new RegExp(`"${key}":"(#[0-9a-f]{6})"`))[1];
    assert.ok(brightness(globalThis.GeminiInlineTheme.lightColor(dark)) > 480, key);
  }
});

const ganttDate = (text) => new Date(`${text}T00:00:00`);
const ganttTask = (start, end, extra = {}) => ({ task: 'T', section: 'S', startTime: ganttDate(start), endTime: ganttDate(end), ...extra });

test('mermaid gantt: hover details count whole days, with an exclusive end', () => {
  const info = (task, now) => T.ganttInfo(task, new Date(`${now}:00`), 'en-GB');
  const six = ganttTask('2026-12-01', '2026-12-07');
  assert.match(info(six, '2026-11-29T15:00').when, /1 Dec.*6 Dec.*6 days/);
  assert.equal(info(six, '2026-11-29T15:00').status, 'Starts in 2 days');
  assert.equal(info(six, '2026-12-01T09:00').status, '5 days left');
  assert.equal(info(six, '2026-12-06T23:00').status, 'Last day');
  assert.equal(info(six, '2026-12-07T01:00').status, 'Ended 1 day ago');
  assert.equal(info({ ...six, done: true }, '2026-12-02T09:00').status, 'Done');
  assert.match(info(ganttTask('2026-12-01', '2026-12-02'), '2026-12-01T09:00').when, /1 Dec · 1 day$/);
  const exam = ganttTask('2026-12-13', '2026-12-13', { milestone: true });
  assert.equal(info(exam, '2026-12-01T22:00').status, 'In 12 days');
  assert.equal(info(exam, '2026-12-13T22:00').status, 'Today');
  const timed = { ...six, startTime: new Date('2026-12-01T09:00:00'), endTime: new Date('2026-12-01T10:30:00') };
  assert.match(info(timed, '2026-12-01T08:00').when, /09:00 – 10:30/);
});

test('mermaid gantt: days are right across the clock change', () => {
  const t = ganttTask('2026-10-20', '2026-11-03');
  assert.match(T.ganttInfo(t, ganttDate('2026-10-20'), 'en-GB').when, /14 days/);
});

test('mermaid gantt: countdown lists the next milestones, or the end of the plan', () => {
  const now = new Date('2026-12-12T10:00:00');
  const m = (task, day, extra) => ganttTask(day, day, { task, milestone: true, ...extra });
  const tasks = [m('C', '2026-12-26'), m('Past', '2026-12-01'), m('A', '2026-12-13'), m('Now', '2026-12-12'), m('Ticked', '2026-12-20', { done: true })];
  assert.deepEqual(T.ganttCountdowns(tasks, now).map((c) => [c.label, c.text]), [['Now', 'today'], ['A', 'tomorrow'], ['C', 'in 14 days']]);
  assert.deepEqual(T.ganttCountdowns([ganttTask('2026-12-01', '2026-12-16')], now).map((c) => c.text), ['in 3 days']);
  assert.deepEqual(T.ganttCountdowns([ganttTask('2026-01-01', '2026-01-05')], now), []);
  assert.deepEqual(T.ganttCountdowns([m('Past', '2026-12-01')], now), []);
  assert.deepEqual(T.ganttCountdowns([], now), []);
  const many = Array.from({ length: 7 }, (_, i) => m(`E${i}`, `2026-12-2${i}`, { crit: i % 2 === 0 }));
  assert.deepEqual(T.ganttCountdowns(many, now).map((c) => c.crit), [true, false, true, false, true, false, true]);
});

test('mermaid gantt: section colours stay readable in light mode', () => {
  const brightness = (hex) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
  T.ganttColours().forEach(([fill, line]) => {
    assert.ok(brightness(globalThis.GeminiInlineTheme.lightColor(fill)) > 450, fill);
    assert.ok(brightness(globalThis.GeminiInlineTheme.lightColor(line)) < 400, line); // visible outline
  });
});

// Shape of a real reply: Mermaid read "basic theory :2026-12-02" as the date.
test('mermaid gantt: colons inside names are kept, the one before the dates still counts', () => {
  const fix = (line) => T.fixGanttColons(`gantt\n dateFormat YYYY-MM-DD\n${line}`).split('\n')[2];
  assert.equal(fix('  OP: basic theory   :2026-12-02, 10d'), '  OP∶ basic theory   :2026-12-02, 10d');
  assert.equal(fix(' a: b: c :crit, done, t1, 2026-12-02, 2026-12-09'), ' a∶ b∶ c :crit, done, t1, 2026-12-02, 2026-12-09');
  assert.equal(fix(' a: b :milestone, m1, after t1 t2, 0d'), ' a∶ b :milestone, m1, after t1 t2, 0d');
  assert.equal(fix(' section January: exams'), ' section January∶ exams');
  for (const same of [' Plain :2026-12-02, 10d', ' Timed :t1, 09:30, 10:15', ' Timed :09:30, 1.5h', ' title A: b', ' click t1 href "https://x.test"', ' Odd: not a date']) {
    assert.equal(fix(same), same);
  }
  assert.equal(T.fixGanttColons('flowchart LR\n A: b'), 'flowchart LR\n A: b');
});

test('mermaid gantt: a wrong date is reported with its line and a correct example', () => {
  const code = 'gantt\n dateFormat YYYY-MM-DD\n Exam :next friday, 1d';
  assert.equal(
    T.ganttDateError('Invalid date:next friday', code),
    'Can\'t read the date "next friday" in "Exam :next friday, 1d". This plan uses YYYY-MM-DD, so a task looks like: Task name :2026-12-02, 10d'
  );
  assert.equal(T.ganttDateError('Parse error on line 3', code), null);
});

test('mermaid gantt: the author can choose colours in a comment', () => {
  const rules = T.ganttColourRules('gantt\n %% colors: Maths=blue, "Smart Grids" = Violet, Bad=nocolour, =red, Lab=#FF8800\n %% colour: Rest=grey\n %% just a note: x=red\n');
  assert.deepEqual(rules.map((r) => [r.key, r.name, r.tint]), [['Maths', 'blue', false], ['Smart Grids', 'purple', false], ['Lab', '#ff8800', true], ['Rest', 'gray', false]]);
  assert.deepEqual(rules[2].colour, ['#ff8800', '#ff8800']);
  const rule = (task, section) => (T.ganttRuleFor(rules, { task, section }) || {}).key;
  assert.equal(rule('MATHS: exercises', 'January'), 'Maths');
  assert.equal(rule('Exercises', 'Maths term'), 'Maths');
  assert.equal(rule('Rest day', 'Maths term'), 'Rest', 'the task name wins over the section');
  assert.equal(rule('Other', 'January'), undefined);
  assert.deepEqual(T.ganttColourRules('gantt\n A :2026-01-01, 1d'), []);
  // The comment never reaches Mermaid's task parser.
  assert.match(T.fixGanttColons('gantt\n%% colors: A: b=red'), /%% colors: A: b=red/);
  const brightness = (hex) => [1, 3, 5].reduce((n, i) => n + parseInt(hex.slice(i, i + 2), 16), 0);
  const all = T.ganttColourRules(`gantt\n%% colors: ${['purple', 'cyan', 'green', 'yellow', 'pink', 'blue', 'red', 'orange', 'teal', 'gray'].map((c) => `${c}=${c}`).join(', ')}`);
  assert.equal(all.length, 10);
  all.forEach((r) => assert.ok(brightness(globalThis.GeminiInlineTheme.lightColor(r.colour[0])) > 450, r.key));
});

// ---------- Plan views (plan.js) ----------
globalThis.ganttDays = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
const PLAN_CODE = 'gantt\n%% colors: OP=blue, Operational=blue, Grids=yellow, Trip=gray';
const planTasks = () => [
  ganttTask('2026-12-02', '2026-12-12', { task: 'OP: theory' }),
  ganttTask('2026-12-07', '2026-12-10', { task: 'OP exercises' }),
  ganttTask('2026-12-10', '2026-12-14', { task: 'Grids notes' }),
  ganttTask('2026-12-14', '2026-12-16', { task: 'Trip home' }),
  ganttTask('2026-12-18', '2026-12-18', { task: 'Operational Research exam', milestone: true, crit: true }),
  ganttTask('2026-12-16', '2026-12-17', { task: 'Laundry' })
];
const planOf = (code = PLAN_CODE) => T.planModel(planTasks(), T.ganttColourRules(code), T.ganttRuleFor);

test('plan: same colour shares a row, gray is rest, the rest is Other', () => {
  const m = planOf();
  // Nearest deadline first; Other always last.
  assert.deepEqual(m.rows.map((r) => [r.name, r.items.length]), [['Grids', 1], ['OP', 3], ['Other', 1]]);
  assert.deepEqual(m.rest.map((r) => r.task.task), ['Trip home']);
  assert.equal(globalThis.ganttDays(m.start, m.end), 17);
  assert.equal(planOf('gantt\n%% colors: OP=blue, Trip=gray'), null, 'one subject is not a study plan');
  assert.equal(planOf('gantt'), null);
});

test('plan: overlapping tasks of a subject get their own lane', () => {
  const op = planOf().rows.find((r) => r.name === 'OP');
  const lanes = T.planLanes(op.items);
  assert.deepEqual(lanes.map((l) => l.lane), [0, 1, 0]);
  // An exam avoids a task that runs on its day.
  const busy = [{ task: ganttTask('2026-12-01', '2026-12-10') }, { task: ganttTask('2026-12-05', '2026-12-05', { milestone: true }) }];
  assert.deepEqual(T.planLanes(busy).map((l) => l.lane), [0, 1]);
  assert.equal(T.planShort(op.items[0]), 'theory');
  const short = (key, task) => T.planShort({ key, task: { task } });
  assert.equal(short('OP', 'OP'), 'OP');
  assert.equal(short('SmartGrids', 'Smart Grids: oral'), 'oral');
  assert.equal(short('OP', 'Optional oral'), 'Optional oral');
  assert.equal(short('Mobility', 'Smart Mobility basics'), 'Smart Mobility basics');
});

test('plan: the week lists each day, exams first, and honours days off', () => {
  const m = planOf();
  const week = T.planWeek(m, ganttDate('2026-12-07'), ['sunday']);
  assert.equal(week.length, 7);
  assert.deepEqual(week[0].items.map((x) => [x.item.task.task, x.day, x.study, x.studyDays]), [['OP: theory', 6, 5, 9], ['OP exercises', 1, 1, 3]]);
  assert.deepEqual([week[6].off, week[6].items.length], [true, 0]);
  const next = T.planWeek(m, ganttDate('2026-12-14'), []);
  assert.deepEqual(next[0].rest, ['Trip home']);
  assert.deepEqual(next[2].rest, [], 'the end is exclusive');
  assert.equal(next[4].items[0].item.task.task, 'Operational Research exam');
  assert.ok(T.planExcluded(ganttDate('2026-12-12'), ['weekends']) && T.planExcluded(ganttDate('2026-12-25'), ['2026-12-25']));
  assert.ok(!T.planExcluded(ganttDate('2026-12-11'), ['weekends', 'sunday']));
});

test('plan: progress counts study days without days off or exams', () => {
  const row = planOf().rows.find((r) => r.name === 'OP');
  assert.deepEqual(T.planProgress(row, { '0.1': 1, '1.2': 1, '4.1': 1 }, []), { total: 13, ticked: 2 });
  assert.equal(T.planProgress(row, {}, ['sunday']).total, 12);
});

test('plan: axis dates keep their distance and stay inside the plan', () => {
  for (const [end, width] of [['2026-12-09', 900], ['2027-02-19', 480], ['2027-12-01', 480], ['2029-12-01', 480]]) {
    const start = ganttDate('2026-12-02');
    const ticks = T.planTicks(start, ganttDate(end), width);
    const px = (d) => ((d - start) / (ganttDate(end) - start)) * width;
    assert.ok(ticks.length >= 2, end);
    ticks.forEach((d, i) => {
      assert.ok(d >= start && d < ganttDate(end));
      if (i) assert.ok(px(d) - px(ticks[i - 1]) > 55, end);
    });
  }
});

// Shape of a real reply: the colour key as a repeated id, with tags after it. Mermaid crashed
// with "Cannot read properties of undefined (reading 'type')".
test('mermaid gantt: task data is put in the order Mermaid needs', () => {
  const fix = (...lines) => {
    const out = T.fixGanttData(`gantt\n dateFormat YYYY-MM-DD\n${lines.join('\n')}`);
    return { lines: out.code.split('\n').slice(2), groups: out.groups };
  };
  const real = fix(' Trip :Rest, crit, milestone, 2027-01-03, 0d', ' Theory :OP, 2026-12-02, 7d', ' Exam :OP, crit, milestone, 2027-01-15, 0d', ' Plain :2026-12-02, 10d');
  assert.deepEqual(real.lines, [' Trip :crit, milestone, 2027-01-03, 0d', ' Theory :2026-12-02, 7d', ' Exam :crit, milestone, 2027-01-15, 0d', ' Plain :2026-12-02, 10d']);
  assert.deepEqual(real.groups, ['Rest', 'OP', 'OP', '']);
  // Ids other tasks refer to stay, once.
  assert.deepEqual(fix(' A :a1, 2026-12-01, 2d', ' B :a1, 2026-12-05, 2d', ' C :after a1, 3d').lines, [' A :a1, 2026-12-01, 2d', ' B :2026-12-05, 2d', ' C :after a1, 3d']);
  assert.deepEqual(fix(' A :a, 2026-12-01, 2d', ' B :b, 2026-12-01, 2d', ' C :after a, b, 4d').lines[2], ' C :after a b, 4d');
  assert.deepEqual(fix(' A :x, 2026-12-01, 2026-12-05, 4d').lines, [' A :2026-12-01, 2026-12-05']);
  assert.deepEqual(fix(' A :crit, milestone').lines, [' A :crit, milestone'], 'a date is never invented');
  assert.equal(T.fixGanttData('flowchart LR\n A: b, crit').code, 'flowchart LR\n A: b, crit');
  assert.match(T.ganttDateError("Cannot read properties of undefined (reading 'match')", 'gantt\n Ok :2026-12-01, 1d\n Exam :crit, milestone'), /no date: "Exam :crit, milestone"/);
});

test('mermaid gantt: keys match whole words, ids first, and gray hex means rest', () => {
  const has = T.ganttKeyIn;
  assert.ok(has('Smart Grids oral', 'SmartGrids') && has('OP: theory', 'op') && has('Maths term', 'Math') && has('Esame C & D', 'C & D'));
  assert.ok(!has('Orale opzionale', 'OP') && !has('Shop visit', 'OP') && !has('anything', '&'));
  const rules = T.ganttColourRules('gantt\n %% colors: OP=#2563eb, SmartGrids=#d97706, MLNN=#9333ea, Rest=#9ca3af');
  const rule = (task, group) => (T.ganttRuleFor(rules, { task, section: '', group }) || {}).key;
  assert.equal(rule('Operational Research exam', 'OP'), 'OP');
  assert.equal(rule('ML and NN exam', 'mlnn'), 'MLNN');
  assert.equal(rule('Smart Grids project', ''), 'SmartGrids');
  assert.deepEqual([rules[3].name, rules[3].tint, rules[0].name], ['gray', false, '#2563eb']);
});

test('plan: study days left count each day once, from today, without days off', () => {
  const row = planOf().rows.find((r) => r.name === 'OP'); // 2-11 Dec, with 7-9 Dec twice
  assert.equal(T.planStudyLeft(row, ganttDate('2026-11-20'), []), 10);
  assert.equal(T.planStudyLeft(row, ganttDate('2026-11-20'), ['sunday']), 9);
  assert.equal(T.planStudyLeft(row, new Date('2026-12-10T18:00:00'), []), 2);
  assert.equal(T.planStudyLeft(row, ganttDate('2026-12-30'), []), 0);
});

test('plan: rest periods that touch, or are split by a day off, are one', () => {
  const rest = [['A', '2026-12-24', '2026-12-27'], ['B', '2026-12-28', '2026-12-30'], ['C', '2027-01-05', '2027-01-06']]
    .map(([task, from, to]) => ({ task: ganttTask(from, to, { task }) }));
  assert.deepEqual(T.planRest(rest, ['sunday']).map((r) => r.names.join('+')), ['A+B', 'C']);
  assert.deepEqual(T.planRest(rest, []).map((r) => r.names.join('+')), ['A', 'B', 'C']);
});

test('plan: subjects are named the way the plan writes them', () => {
  const tasks = [ganttTask('2026-12-02', '2026-12-04', { task: 'Smart Grids: notes' }), ganttTask('2026-12-05', '2026-12-06', { task: 'OP' })];
  const m = T.planModel(tasks, T.ganttColourRules('gantt\n%% colors: SmartGrids=blue, OP=green'), T.ganttRuleFor);
  assert.deepEqual(m.rows.map((r) => r.name), ['Smart Grids', 'OP']);
});

test('mermaid gantt: with several keys in a name the first word decides', () => {
  const rules = T.ganttColourRules('gantt\n%% colors: Theory=blue, Exercises=purple, Exam=orange');
  const rule = (task) => (T.ganttRuleFor(rules, { task, section: '' }) || {}).key;
  assert.equal(rule('Exercises past exam theory'), 'Exercises');
  assert.equal(rule('Theory exercises'), 'Theory');
  assert.equal(rule('Exam maths'), 'Exam');
});

test('plan: topics written in comments go to their task and are shared over its days', () => {
  const topicsOf = T.ganttTopics('gantt\n%% topics: Maths: limits = Definition; Ratio test;; 5 exercises\n%% Topic: Other = One\n%% topics: no equals');
  assert.deepEqual(topicsOf('maths limits'), ['Definition', 'Ratio test', '5 exercises']);
  assert.deepEqual(topicsOf('Other'), ['One']);
  assert.deepEqual(topicsOf('constructor'), []);
  const abc = ['a', 'b', 'c'];
  assert.deepEqual([1, 2].map((d) => T.planTopics(abc, d, 2)), [['a'], ['b', 'c']]);
  assert.deepEqual([1, 2, 3, 4].map((d) => T.planTopics(['a', 'b'], d, 4).join()), ['a', 'a', 'b', 'b']);
  assert.deepEqual(T.planTopics([], 1, 1), []);
  // One subject is a plan when it has topics.
  const one = [ganttTask('2026-12-02', '2026-12-03', { task: 'Maths limits', topics: ['Definition'] })];
  const model = T.planModel(one, T.ganttColourRules('gantt\n%% colors: Maths=blue'), T.ganttRuleFor);
  assert.equal(model.rows.length, 1);
});

test('plan: short tasks open on the week, and a day off at the end of a task is not a day', () => {
  const model = (n) => ({ rows: [{ items: [1, 2, 3, 4].map(() => ({ task: ganttTask('2026-12-01', `2026-12-0${1 + n}`) })) }] });
  assert.equal(T.planIsFine(model(1)), true);
  assert.equal(T.planIsFine(model(5)), false);
  assert.match(T.ganttInfo({ ...ganttTask('2026-12-04', '2026-12-08'), off: 1 }, ganttDate('2026-12-01'), 'en-GB').when, /3 days/);
  assert.equal(T.planIsFine(planOf()), false);
});

test('plan: a subject is split in parts, in study order', () => {
  const code = 'gantt\n%% colors: OP=blue, Grids=orange';
  const tasks = (...names) => names.map((name) => ganttTask('2026-12-02', '2026-12-03', { task: name.replace('!', ''), milestone: name.endsWith('!') }));
  const parts = (list, extra = '') => {
    const model = T.planModel(tasks(...list, 'Grids Study'), T.ganttColourRules(code), T.ganttRuleFor);
    const found = T.planParts(model.rows.find((r) => r.name === 'OP'), T.planPartNames(code + extra));
    return found && found.map((p) => `${p.name} ${p.items.length}`);
  };
  const real = ['OP Past Exams - Theory & Algorithms', 'OP Theory - Simplex', 'OP Theory & App - Fairness', 'OP Exercises - Models', 'OP Review & Summary', 'OP Mock Exam Simulation', 'OP Exam!', 'OP Oral!'];
  assert.deepEqual(parts(real), ['Theory 2', 'App 1', 'Exercises 1', 'Review 1', 'Past Exams 2', 'Oral 1', 'Exam 1']);
  // The author's names and order win, and "App" goes to "Applications".
  assert.deepEqual(parts(real.slice(0, 4).concat('OP Exam!'), '\n%% parts: OP = Applications; Theory; Exercises; Past Exams; Exam'), ['Applications 1', 'Theory 2', 'Exercises 1', 'Past Exams 1', 'Exam 1']);
  assert.deepEqual(parts(['OP teoria base', 'OP esercizi', 'OP Esame!']), ['Teoria 1', 'Esercizi 1', 'Esame 1']);
  assert.deepEqual(parts(['OP Simplex', 'OP Theory', 'OP Exam!']), ['Theory 1', 'Other 1', 'Exam 1']);
  assert.equal(parts(['OP Theory one', 'OP Theory two', 'OP Theory three']), null, 'one part is no split');
  assert.equal(parts(['OP Theory', 'OP Exam!']), null, 'too little to split');
});

test('plan: tasks tagged done count as studied', () => {
  const items = [{ index: 0, task: ganttTask('2026-12-02', '2026-12-05', { done: true }) }, { index: 1, task: ganttTask('2026-12-07', '2026-12-09') }];
  assert.deepEqual(T.planProgress({ items }, {}, []), { total: 5, ticked: 3 });
  assert.equal(T.planStudyLeft({ items }, ganttDate('2026-12-01'), []), 2);
});

test('the Skill\u2019s gantt example is a plan with the parts and topics it names', () => {
  const skill = readFileSync(new URL('../gemini-skill/SKILL.md', import.meta.url), 'utf8');
  const code = /```diagram\n([\s\S]*?)```/.exec(skill)[1];
  assert.deepEqual(T.ganttTopics(code)('OP Theory - Simplex').length, 3);
  assert.deepEqual(T.planPartNames(code)[0].names, ['Theory', 'Applications', 'Exercises', 'Review', 'Past exams', 'Exam']);
  assert.deepEqual(T.ganttColourRules(code).map((r) => r.key), ['OP', 'Physics', 'Rest']);
  assert.equal(T.fixGanttData(code).groups.includes('Rest'), true);
});

// ---------- Graph layout ----------
const graphBoxes = (n, w = 160, h = 60) => Array.from({ length: n }, (_, i) => ({ id: `n${i}`, w, h }));
const graphLinks = (...pairs) => pairs.map(([a, b, label = '']) => ({ source: `n${a}`, target: `n${b}`, label, lw: label ? 120 : 0, lh: label ? 30 : 0 }));
const overlaps = (boxes) => boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2));

test('graph: labels keep their line breaks and wrap to the box', () => {
  const measure = (t) => t.length * 6;
  assert.deepEqual(T.graphWrap('1. Intro\n(Graph, FIFO vs WFQ)', 72, measure), ['1. Intro', '(Graph, FIFO', 'vs WFQ)']);
  assert.ok(T.graphWrap('Antidisestablishmentarianism', 60, measure).every((l) => measure(l) <= 60));
  assert.deepEqual(T.graphWrap('', 60, measure), ['']);
});

test('graph: layers follow the edges and cycles end', () => {
  const ranks = (n, ...pairs) => [...T.graphRanks(graphBoxes(n), graphLinks(...pairs)).rank.values()];
  assert.deepEqual(ranks(4, [0, 1], [0, 2], [1, 3], [2, 3]), [0, 1, 1, 2]);
  assert.deepEqual(ranks(4, [0, 1], [1, 2], [0, 3], [2, 3]), [0, 1, 2, 3], 'the furthest predecessor decides');
  assert.deepEqual(ranks(3, [0, 1], [1, 0], [1, 2]), [0, 1, 2]);
  assert.deepEqual(ranks(2, [0, 0], [0, 1]), [0, 1]);
  const chain = Array.from({ length: 5000 }, (_, i) => [i, i + 1]);
  assert.equal(ranks(5001, ...chain).at(-1), 5000, 'a long chain does not overflow');
});

test('graph: layered boxes never overlap, and long edges go around them', () => {
  const pairs = [[0, 1, 'a'], [0, 2, 'b'], [0, 3], [1, 4, 'c'], [2, 4], [3, 4], [0, 4, 'skip'], [4, 5], [5, 0, 'back']];
  for (const across of ['x', 'y']) {
    const nodes = graphBoxes(6);
    const links = graphLinks(...pairs);
    const size = T.graphLayers(nodes, links, across);
    assert.deepEqual(overlaps(nodes), []);
    const skip = links.find((l) => l.label === 'skip');
    assert.equal(skip.via.length, 1);
    assert.deepEqual(overlaps(nodes.slice(1, 4).concat(skip.via)), [], 'the bend is clear of the boxes');
    assert.ok(size.width > 0 && size.height > 0);
  }
});

test('graph: boxes are pushed apart and edge labels avoid boxes and each other', () => {
  const nodes = graphBoxes(8).map((n, i) => ({ ...n, x: i * 3, y: i % 2 }));
  for (let i = 0; i < 200 && T.graphSeparate(nodes, 10); i += 1);
  assert.deepEqual(overlaps(nodes), []);
  const spots = [{ x: 0, y: 0 }, { x: 0, y: 50 }, { x: 0, y: 100 }];
  const placed = T.graphPlaceLabels([{ w: 40, h: 20, spots }, { w: 40, h: 20, spots }], [{ x: 0, y: 0, w: 60, h: 30 }]);
  assert.deepEqual(placed.map((p) => p.y), [50, 100]);
});

test('graph: a box on the edge of two others is moved off it', () => {
  const [a, b, n] = graphBoxes(3).map((x, i) => ({ ...x, x: [0, 600, 300][i], y: [0, 0, 4][i] }));
  for (let i = 0; i < 100 && T.graphClearEdges([a, b, n], [[a, b]], 10); i += 1);
  assert.ok(Math.abs(n.y - (a.y + b.y) / 2) >= n.h / 2 + 9);
});

test('graph: edges end on the border of their boxes, shifted ones too', () => {
  const box = { x: 100, y: 50, w: 80, h: 40 };
  assert.deepEqual(T.graphEdgePoint(box, { x: 100, y: 50 }, { x: 400, y: 50 }), { x: 140, y: 50 });
  assert.deepEqual(T.graphEdgePoint(box, { x: 109, y: 50 }, { x: 109, y: -200 }), { x: 109, y: 30 });
});

test('the Skill names every format it should and keeps its few limits', () => {
  const skill = readFileSync(new URL('../gemini-skill/SKILL.md', import.meta.url), 'utf8');
  const native = ['quiz', 'flashcards', 'svg'];
  for (const format of P.SUPPORTED_FORMATS.filter((f) => !native.includes(f))) {
    const label = format === 'mermaid' ? 'diagram' : format; // Gemini draws `mermaid` blocks itself
    assert.ok(skill.includes(`**\`${label}\`**`), format);
  }
  for (const text of [skill, P.SAVED_INFO_PROMPT]) {
    assert.match(text, /Canvas/);
    assert.match(text, /built-in chart\/simulator/);
    assert.match(text, /agree/);
    assert.match(text, /Never generate AI pictures/);
  }
  // Saying only what not to use made Gemini answer "without images or widgets", in ASCII drawings.
  // The mention goes with every message: it stays short and leaves the rules on form to the Skill.
  assert.ok(P.SKILL_MENTION.length < 160);
  assert.doesNotMatch(P.SKILL_MENTION, /do not/i);
  for (const text of [skill, P.SAVED_INFO_PROMPT]) assert.match(text, /ASCII/);
});

test('every widget document gets the formula renderer; KaTeX only for TeX', () => {
  const insert = (html, head) => html.replace('<head>', () => `<head>${head}`);
  const add = (code) => T.addRichText(code, insert, code);
  assert.match(add('<p>hi</p>'), /giuText\.install\(\{ keepTex: false \}\)[\s\S]*<p>hi<\/p>$/);
  assert.match(add('<p>($v_0 = 1\\text{ m/s}$)</p>'), /katex\.min\.js/);
  assert.match(add('<p>$$x^2$$</p>'), /katex\.min\.js/);
  assert.doesNotMatch(add('<p>From $899 to $999, about $5_000</p>'), /katex\.min\.js/);
  assert.match(add('<!doctype html><html><head></head><body>$x^2$</body></html>'), /<head><link[\s\S]*<\/head>/);
  const own = add('<script src="https://x/katex.min.js"></script><p>$x^2$</p>');
  assert.match(own, /keepTex: true/);
  assert.doesNotMatch(own, /cdn\.jsdelivr/);
});

test('plain-text formulas become sub and superscripts; names do not', () => {
  const show = (t) => (T.plainMath(t) || [{ kind: '', text: t }]).map((p) => (p.kind ? `<${p.kind}>${p.text}</${p.kind}>` : p.text)).join('');
  assert.equal(show('+f_d = +μ_d · m · g = +19.62 N'), '+f<sub>d</sub> = +μ<sub>d</sub> · m · g = +19.62 N');
  assert.equal(show('-f_d (frena il carrello)'), '-f<sub>d</sub> (frena il carrello)');
  assert.equal(show('v_p(t*) = v_p,0 + a_p·t* = v_f'), 'v<sub>p</sub>(t*) = v<sub>p,0</sub> + a<sub>p</sub>·t* = v<sub>f</sub>');
  assert.equal(show('P_iniziale = P_finale'), 'P<sub>iniziale</sub> = P<sub>finale</sub>');
  assert.equal(show('E = m c^2, e^{-kt}'), 'E = m c<sup>2</sup>, e<sup>-kt</sup>');
  for (const t of ['file_name', 'my_var = 2', 'x_train is a table', '__init__', 'a_b_c', 'https://x.it/a_b', 'me@a_b', 'no formula']) assert.equal(T.plainMath(t), null, t);
});

// ---------- giu kit: drawings, steps, controls, animation ----------
const sceneTools = { measure: (t, size) => String(t).length * size * 0.56, color: (c) => c, wrap: T.graphWrap, place: T.graphPlaceLabels };
const layoutOf = (spec, extra = {}, bounds) => T.sceneLayout(spec, bounds, { ...sceneTools, ...extra });

test('scene: every shape is drawn, wrong ones are named and skipped', () => {
  const l = layoutOf({ shapes: [
    { box: [0, 0, 200, 60], label: 'Cart' }, { circle: [50, 90, 12] }, { line: [0, 110, 200, 110], dash: true }, { arrow: [210, 30, 300, 30], label: 'v_0' },
    { path: [[0, 0], [10, 20], [30, 5]], closed: true }, { text: [100, 130], label: 'note' }, { ground: 140 }, { spring: [0, 150, 120, 150] }, { arc: [0, 0, 40, 0, 45], label: 'θ' },
    { box: [1, 2] }, { hexagon: [1] }, null, { arrow: [5, 5, 5, 5] }
  ] });
  assert.equal(l.items.length, 8);
  assert.deepEqual(l.problems, ['shape 10 has no valid coordinates', 'shape 11 has no valid coordinates', 'shape 12 has no valid coordinates']);
  assert.ok(l.items.every((i) => !/NaN|undefined/.test(JSON.stringify(i))));
  assert.deepEqual(layoutOf({}).items, []);
});

test('scene: the frame holds every shape and label, in any unit', () => {
  for (const spec of [
    { shapes: [{ box: [130, 65, 120, 125], label: 'K' }, { line: [564, 77, 628, 77], label: 'a label well beyond the last shape' }] },
    { up: true, shapes: [{ ground: 0 }, { circle: [0.4, 1.2, 0.05], label: 'm' }, { arrow: [0.4, 1.2, 0.4, 0.7], label: 'g' }] },
    { shapes: [{ box: [0, 0, 9000, 2000], label: 'huge' }] }
  ]) {
    const { view: [x, y, w, h], labels, items } = layoutOf(spec);
    assert.ok(w > 60 && w < 1200, w);
    labels.filter((l) => l.w).forEach((l) => assert.ok(l.x - l.w / 2 >= x && l.x + l.w / 2 <= x + w && l.y - l.h / 2 >= y && l.y + l.h / 2 <= y + h, l.lines[0]));
    items.filter((i) => i.tag === 'rect').forEach((i) => assert.ok(i.x >= x && i.x + i.w <= x + w));
  }
  const upBall = layoutOf({ up: true, shapes: [{ ground: 0 }, { circle: [0, 10, 1] }] }).items;
  assert.ok(upBall[1].y < Number(/,([\d.]+)H/.exec(upBall[0].d)[1]), 'up means up');
});

test('scene: arrow labels stay off the boxes, and a narrow frame keeps the text size', () => {
  const spec = { shapes: [{ box: [0, 0, 80, 55], label: 'm' }, { arrow: [80, 40, 170, 40], label: '+f_d (speeds up)' }, { box: [0, 60, 300, 34], label: 'Cart' }] };
  const { labels } = layoutOf(spec);
  const free = labels.find((l) => /speeds/.test(l.lines.join(' ')));
  assert.ok(free.x - free.w / 2 >= 80 || free.y + free.h / 2 <= 0 || free.y - free.h / 2 >= 55);
  const wide = { shapes: [{ box: [0, 0, 300, 60], label: 'A' }, { box: [400, 0, 300, 60], label: 'B' }] };
  const fitted = T.sceneFit(wide, null, sceneTools, 520);
  assert.ok(fitted.zoom < 1 && fitted.layout.view[2] <= 530);
  assert.equal(fitted.layout.labels[0].size, 13);
});

test('scene: label text loses TeX marks, scripts stay', () => {
  assert.equal(T.sceneText('$v_0 = \\mu g$'), 'v_0 = μ g');
  assert.equal(T.sceneText('F_{\\text{net}} \\cdot x'), 'F_{net} · x');
  assert.equal(T.sceneText(undefined), '');
});

test('giu kit: steps move with Back and Next and remember where you were', () => {
  let saved = null;
  const code = '<script>giu.app({title:"x",steps:[{title:"One",text:"a **b**\\n\\n- c\\n- d"},{title:"Two",kpis:[{label:"k",value:2}]},{title:"Three",cards:[{title:"t",text:"u"}]}]})</script>';
  const dom = runKit(code, (d) => { d.window.giuState = { initial: { mine: 1, giuStep: 1 }, save: (s) => { saved = s; } }; });
  const on = () => dom.body.all(byClass('on')).map((t) => t.textContent).join();
  assert.match(on(), /Two/);
  const buttons = dom.body.all((el) => el.tag === 'button' && byClass('giu-btn')(el));
  buttons[1].listeners.click();
  assert.match(on(), /Three/);
  assert.equal(buttons[1].disabled, true);
  assert.deepEqual(JSON.parse(JSON.stringify(saved)), { mine: 1, giuStep: 2 });
  buttons[0].listeners.click();
  buttons[0].listeners.click();
  assert.equal(dom.body.all((el) => el.tag === 'li').length, 2);
  assert.equal(dom.body.all((el) => el.tag === 'strong').length, 1);
});

test('giu kit: select, toggle and button inputs recompute', () => {
  const dom = runKit('<script>giu.app({inputs:[{id:"s",type:"select",options:["a",{value:7,label:"b"}],value:7},{id:"t",type:"toggle",value:true},{id:"b",type:"button",label:"Go"}],compute:(v)=>({note:v.s+"|"+v.t+"|"+v.b})})</script>');
  const note = () => dom.body.all(byClass('giu-note'))[0].textContent;
  assert.equal(note(), '7|true|0');
  const select = dom.body.all((el) => el.tag === 'select')[0];
  select.value = '0';
  select.listeners.change();
  const box = dom.body.all((el) => el.type === 'checkbox')[0];
  box.checked = false;
  box.listeners.change();
  dom.body.all(byClass('giu-btn'))[0].listeners.click();
  assert.equal(note(), 'a|false|1');
});

test('giu kit: play moves the time, stops at the end and never starts by itself', () => {
  const frames = [];
  const dom = runKit('<script>giu.app({play:{id:"t",from:0,to:1,unit:"s"},compute:(v)=>({note:String(v.t)})})</script>',
    (d) => { d.window.requestAnimationFrame = (f) => frames.push(f); d.window.performance = { now: () => 0 }; });
  const note = () => Number(dom.body.all(byClass('giu-note'))[0].textContent);
  assert.equal(note(), 0);
  assert.equal(frames.length, 0);
  dom.body.all(byClass('giu-btn'))[0].listeners.click();
  for (let i = 1; i <= 40 && frames.length; i += 1) frames.shift()(i * 50);
  assert.equal(note(), 1);
  assert.equal(frames.length, 0, 'stopped');
});

test('giu kit: a chart marker may fall between numeric labels', () => {
  const at = (labels, v) => T.giuKit({}, {}, T.unitOfLabel, T.groupByUnit).markerPixel(labels, v, (i) => i * 100);
  assert.equal(at([0, 1, 2], 1), 100);
  assert.equal(at([0, 1, 3], 2), 150);
  assert.equal(at([0, 1], 5), null);
  assert.equal(at(['Jan', 'Feb'], 'Feb'), 100);
  assert.equal(at(['Jan', 'Feb'], 'Mar'), null);
});

test('giu kit: custom pages get styles, meters, a loop and their own view inside an app', () => {
  assert.ok(T.usesKit('<svg class="giu-svg"></svg>'));
  assert.ok(!T.usesKit('<div class="giungla"></div>'));
  assert.ok(P.KIT_CALL_RE.test('giu.loop(f)') && P.KIT_CALL_RE.test('giu.meters("a",[])'));
  const dom = runKit('<script>giu.app({inputs:[{id:"a",min:0,max:9,step:1,value:3}],view(el,v){el.textContent="drawn "+v.a}})</script>');
  assert.ok(dom.body.all((el) => el.text === 'drawn 3').length === 1);
  const input = dom.body.all((el) => el.tag === 'input')[0];
  input.value = '5';
  input.listeners.input();
  assert.ok(dom.body.all((el) => el.text === 'drawn 5').length === 1);
  // Meters stay between 0 and 100%.
  const widths = runKit('<script>var box=document.createElement("div");document.body.appendChild(box);giu.meters(box,[{label:"v",value:5,max:2},{label:"q",value:-1,max:2},{label:"w",value:1,max:2}])</script>')
    .body.all((el) => el.tag === 'i').map((el) => el.style.width);
  assert.deepEqual(widths, ['100%', '0%', '50%']);
});

test('giu kit: the loop gives seconds, and stops when told', () => {
  const frames = [];
  const seen = [];
  const states = [];
  const kit = T.giuKit({ requestAnimationFrame: (f) => frames.push(f) }, {}, T.unitOfLabel, T.groupByUnit);
  const run = kit.loop((dt) => { seen.push(dt); return seen.length < 3; }, (on) => states.push(on));
  run.start();
  run.start();
  assert.equal(frames.length, 1, 'started once');
  [1000, 1016, 5000].forEach((t) => frames.shift()(t));
  assert.deepEqual(seen.map((x) => Math.round(x * 1000)), [0, 16, 100], 'a long pause does not jump');
  assert.deepEqual([run.running(), frames.length, states.join()], [false, 0, 'true,false']);
});

test('giu kit: a running model can move its sliders', () => {
  let calls = 0;
  const dom = kitDom();
  const box = dom.body;
  const kit = T.giuKit(dom.window, { createElement: () => kitDom().body, body: dom.body }, T.unitOfLabel, T.groupByUnit);
  const s = kit.sliders(box, [{ id: 'a', min: 0, max: 4, step: 1, value: 1 }], () => { calls += 1; });
  s.set('a', 99);
  s.set('missing', 1);
  assert.equal(s.a, 4);
  assert.equal(calls, 1);
  assert.deepEqual(Object.keys(s), ['a']);
});

test('every format example in the Skill is accepted by its parser', () => {
  const skill = readFileSync(new URL('../gemini-skill/SKILL.md', import.meta.url), 'utf8');
  const parsers = { metrics: P.parseMetricsSpec, chart: P.parseChartSpec, table: P.parseTableSpec, plot: P.parsePlotSpec, trace: P.parseTraceSpec, flow: P.parseFlowSpec, schema: P.parseSchemaSpec, graph: P.parseGraphSpec, travel: P.parseTravelSpec, recipe: P.parseRecipeSpec };
  for (const [format, parse] of Object.entries(parsers)) {
    const line = skill.split('\n').find((l) => l.startsWith(`- **\`${format}\`**`));
    const examples = line.match(/`\{.+?\}`(?=$| or |\.)/g);
    assert.ok(examples && examples.length, format);
    examples.forEach((e) => {
      const code = e.slice(1, -1);
      assert.ok(JSON.parse(code), format);
      const res = parse(code);
      assert.equal(res.ok, true, `${format}: ${res.error}`);
    });
  }
});

test('tidy: labels leave what they cover and stay where they were right', () => {
  const view = [0, 0, 400, 200];
  const t = (x, y, w = 60, h = 12) => ({ x, y, w, h });
  const cover = (a, b) => Math.max(0, (a.w + b.w) / 2 - Math.abs(a.x - b.x)) * Math.max(0, (a.h + b.h) / 2 - Math.abs(a.y - b.y));
  const moved = (texts, boxes = [], points = []) => T.labelMoves(texts, boxes, points, view).map((m, i) => ({ ...texts[i], x: texts[i].x + m.dx, y: texts[i].y + m.dy, dx: m.dx, dy: m.dy }));
  // Free, or inside its own box: untouched.
  const box = { x: 100, y: 100, w: 100, h: 40 };
  assert.deepEqual(moved([t(100, 100), t(300, 50)], [box]).map((m) => [m.dx, m.dy]), [[0, 0], [0, 0]]);
  // Two texts on top of each other.
  const [a, b] = moved([t(200, 100), t(205, 102)]);
  assert.ok(cover(a, b) < 60);
  // On the edge of a shape that isn't its own.
  const [edge] = moved([t(168, 100)], [box]);
  assert.ok(cover(edge, box) < 80);
  // Cut off by the frame.
  const [cut] = moved([t(390, 100)]);
  assert.ok(cut.x + cut.w / 2 <= 401);
  // Struck through by a line.
  const line = Array.from({ length: 50 }, (_, i) => ({ x: i * 8, y: 100 }));
  const [off] = moved([t(200, 100)], [], line);
  assert.ok(Math.abs(off.y - 100) >= 5);
  // A background is not an obstacle, and a moved label goes back when its place is free again.
  assert.deepEqual(moved([t(200, 100)], [{ x: 200, y: 100, w: 400, h: 200 }]).map((m) => [m.dx, m.dy]), [[0, 0]]);
  assert.deepEqual(T.labelMoves([{ ...t(200, 100), dx: 20, dy: 9 }], [], [], view), [{ dx: 0, dy: 0 }]);
});

test('tidy: only pages with drawings get it', () => {
  const insert = (html, head) => html.replace('<head>', () => `<head>${head}`);
  assert.equal(T.addTidy('<p>x</p>', insert), '<p>x</p>');
  assert.match(T.addTidy('<svg></svg>', insert), /^<script>[\s\S]*labelMoves[\s\S]*<svg><\/svg>$/);
  inlineScripts(T.addTidy('<svg></svg>', insert)).forEach((js) => assert.doesNotThrow(() => new vm.Script(js)));
});

test('scene: a label hidden by a later shape moves out of its box', () => {
  const { labels } = layoutOf({ shapes: [{ box: [0, 0, 120, 60], label: 'Bob' }, { box: [40, 20, 30, 120], color: 'cyan' }] });
  const bob = labels.find((l) => l.lines[0] === 'Bob');
  assert.ok(bob.y < 0 || bob.x < 0 || bob.x > 120 || bob.y > 60);
});

test('tidy: a redrawn label is recognised by its words, whatever its numbers', () => {
  assert.deepEqual(T.labelKeys(['v = 1.20 m/s', 'f_d', 'f_d']), T.labelKeys(['v = -0.8 m/s', ' f_d ', 'f_d']));
  assert.equal(new Set(T.labelKeys(['a', 'a', 'b'])).size, 3);
});

test('tidy: of two labels in one box the one in the middle keeps it', () => {
  const box = { x: 100, y: 100, w: 160, h: 30 };
  const texts = [{ x: 100, y: 100, w: 90, h: 12 }, { x: 60, y: 96, w: 60, h: 10 }];
  const moves = T.labelMoves(texts, [box], [], [0, 0, 400, 200]);
  assert.deepEqual(moves[0], { dx: 0, dy: 0 });
  assert.ok(Math.abs(96 + moves[1].dy - 100) >= 15 || Math.abs(60 + moves[1].dx - 100) > 100);
});

test('giu kit: the author’s SVG colours and sizes win over the kit', () => {
  const css = T.addKit('<svg class="giu-svg"></svg>', insert);
  assert.doesNotMatch(css, /\.giu-svg text\s*\{/);
  assert.match(css, /\.giu-svg text:not\(\[fill\]/);
});

test('html pages: formulas still work on a kit page with a drawing', () => {
  const code = '<svg class="giu-svg"><text>f_d = 2</text></svg>';
  const page = T.addTidy(T.addRichText(T.addKit(code, insert), insert, code), insert);
  assert.ok(page.indexOf('window.giuText =') < page.indexOf('window.giu ='), 'before the kit that uses it');
  assert.match(page, /labelMoves/);
});

test('plain-text formulas as Gemini writes them in diagrams', () => {
  const show = (t) => (T.plainMath(t) || [{ kind: '', text: t }]).map((p) => (p.kind ? `<${p.kind}>${p.text}</${p.kind}>` : p.text)).join('');
  assert.equal(show("v_s(x_s) = U'_s(x_s)"), "v<sub>s</sub>(x<sub>s</sub>) = U'<sub>s</sub>(x<sub>s</sub>)");
  assert.equal(show('dx_s/dt = k_s (v_s(x_s) - q_s)'), 'dx<sub>s</sub>/dt = k<sub>s</sub> (v<sub>s</sub>(x<sub>s</sub>) - q<sub>s</sub>)');
  assert.equal(show('1 - exp(-q_s)'), '1 - exp(-q<sub>s</sub>)');
  assert.equal(show('y_l = sum_{k: l in R_k} x_k'), 'y<sub>l</sub> = Σ<sub>k: l ∈ R_k</sub> x<sub>k</sub>');
  assert.equal(show('Total path toll q_s = sum p_l'), 'Total path toll q<sub>s</sub> = Σ p<sub>l</sub>');
  assert.equal(show('v = 1/x_s'), 'v = 1/x<sub>s</sub>');
  assert.equal(show('Σ_{s: l ∈ ℛ_s} x_s'), 'Σ<sub>s: l ∈ ℛ_s</sub> x<sub>s</sub>');
  assert.equal(show('ℛ_s'), 'ℛ<sub>s</sub>');
  for (const t of ['src/a_b', 'the sum in_total', 'id_x', 'add_x = 1']) assert.equal(T.plainMath(t), null, t);
});

test('braces and brackets are always a formula, whatever their length', () => {
  const show = (t) => (T.plainMath(t) || [{ kind: '', text: t }]).map((p) => (p.kind ? `<${p.kind}>${p.text}</${p.kind}>` : p.text)).join('');
  assert.equal(show('w_{v1,v2} (e.g., queue length)'), 'w<sub>v1,v2</sub> (e.g., queue length)');
  assert.equal(show('max Σ X_{v1,v2}'), 'max Σ X<sub>v1,v2</sub>');
  assert.equal(show('max Σ w_{v1,v2} · X_{v1,v2}'), 'max Σ w<sub>v1,v2</sub> · X<sub>v1,v2</sub>');
  assert.equal(show('O(N^(5/2)) in P'), 'O(N<sup>5/2</sup>) in P');
  assert.equal(show('f^(n)(x)'), 'f<sup>(n)</sup>(x)');
  assert.equal(show('x_{i}^2 + e^{-(a+b)}'), 'x<sub>i</sub><sup>2</sup> + e<sup>-(a+b)</sup>');
  for (const t of ['a | ^(x)', 'https://x.it/a_{b}', 'x_{', 'N^()']) assert.equal(T.plainMath(t), null, t);
});

test('canvas text gets real sub- and superscripts, and is measured as drawn', () => {
  const drawn = [];
  function Ctx() { this.font = '12px sans-serif'; this.textAlign = 'center'; this.direction = 'ltr'; }
  Ctx.prototype = {
    fillText(text, x, y) { drawn.push([text, Math.round(x), Math.round(y * 10) / 10, this.font]); },
    strokeText() {},
    measureText(text) { return { width: text.length * parseFloat(this.font) / 2 }; },
    save() {}, restore() {}, translate(x, y) { drawn.push(['translate', x, y]); }, scale() {}
  };
  const win = { CanvasRenderingContext2D: Ctx, document: { readyState: 'loading', addEventListener() {} } };
  new Function('window', `(${R.source()})(window).install({})`)(win);
  const ctx = new Ctx();
  const width = ctx.measureText('w_{ij}').width;
  assert.ok(Math.abs(width - (6 + 2 * 4.32)) < 0.01);
  ctx.fillText('w_{ij}', 100, 50);
  assert.deepEqual(drawn[0], ['translate', 100 - width / 2, 50]);
  assert.deepEqual(drawn.slice(1).map((d) => d.slice(0, 3)), [['w', 0, 0], ['ij', 6, 2.6]]);
  assert.match(drawn[2][3], /^8\.6/);
  drawn.length = 0;
  ctx.fillText('plain', 1, 2);
  assert.deepEqual(drawn, [['plain', 1, 2, '12px sans-serif']]);
});

test('table: formula sheets open as cards, data tables stay tables', () => {
  const f = (n) => `$W(x) = \\sum_{s\\in S} U_s(x_s) - \\sum_{l} B_l(y_l) + ${n}$`;
  const sheet = { columns: ['Step', 'Formula', 'Notes'], rows: [1, 2, 3].map((n) => [`Step ${n}`, f(n), 'short note']) };
  assert.equal(T.tableIsSheet(sheet), true);
  assert.equal(T.tableIsSheet({ columns: ['Laptop', 'Price (€)', 'Weight (kg)'], rows: [['A', '899', '1.2'], ['B', '1099', '1.4']] }), false);
  assert.equal(T.tableIsSheet({ columns: ['Algorithm', 'Time', 'Notes'], rows: [['Merge sort', '$O(n \\log n)$', 'Stable'], ['Quick sort', '$O(n^2)$', 'In place']] }), false);
  assert.equal(T.tableIsSheet({ columns: ['Topic', 'Explanation'], rows: [['A', 'x'.repeat(120)], ['B', 'y'.repeat(100)]] }), true);
  assert.match(T.buildTableHtml(sheet), /var sheet = true;/);
});

test('table: a simplex tableau gets formulas in its headers and no charts', () => {
  const tableau = { columns: ['Basic Var', '$x_1$', '$x_2$', '$s_1$', '$s_2$', 'RHS'], rows: [['$s_1$', 4, 1, 1, 0, 6], ['$s_2$', 3, 2, 0, 1, 4], ['$z$', -5, -1, 0, 0, 0]] };
  assert.equal(T.tableIsMath(tableau), true);
  assert.equal(T.tableIsMath({ columns: ['Laptop', 'Price (€)', 'Weight (kg)'], rows: [['A', 899, 1.2]] }), false);
  assert.equal(T.tableIsSheet(tableau), false, 'still a table');
});

test('formulas as text for canvas and outlines', () => {
  assert.equal(T.texToPlain('\\frac{1}{x_s} \\le \\sqrt{2}'), '1/x_s ≤ √2');
  assert.equal(T.texToPlain('\\sum_{l \\in R_s} f_l\\left(y\\right)'), 'Σ_{l ∈ R_s} f_l(y)');
  assert.equal(T.mathToText('$x_1$ vs $x_2^2$ (Mbps)'), 'x₁ vs x₂² (Mbps)');
  assert.equal(T.mathToText('Price (€)'), 'Price (€)');
  assert.equal(T.mathToText('file_name'), 'file_name');
  assert.equal(T.mathToText('$q_{total}$'), 'qₜₒₜₐₗ');
  assert.equal(T.mathToText('q_{queue}'), 'q_queue', 'no Unicode for every letter: kept readable');
  assert.equal(T.mathToText('w_{v1,v2} N^(5/2) e^{-x}'), 'wᵥ₁,ᵥ₂ N^(5/2) e^(-x)');
  assert.equal(T.mathToText(12), 12);
});

test('template plot: axis values are round and inside the range', () => {
  const text = (...a) => T.niceTicks(...a).map((t) => t.text);
  assert.deepEqual(text(-0.93, 1.15, 5), ['-0.5', '0.0', '0.5', '1.0']);
  assert.deepEqual(text(0, 10, 5), ['0', '2', '4', '6', '8', '10']);
  assert.deepEqual(text(0, 1.5, 5), ['0.00', '0.25', '0.50', '0.75', '1.00', '1.25', '1.50']);
  assert.deepEqual(text(0, 0.004, 4), ['0.000', '0.001', '0.002', '0.003', '0.004']);
  assert.deepEqual(text(-3000, 3000, 5), ['-3000', '-2000', '-1000', '0', '1000', '2000', '3000']);
});

test('template schema: a link goes under a table that stands in between', () => {
  const d = T.schemaDetour(100, 40, 400, 60, 120);
  assert.match(d, /^M 100 40 /);
  assert.match(d, /V 114 /, 'down to the lane');
  assert.match(d, /H 400$/, 'and back up to the other table');
});

test('templates: every widget title is one the toolbar can replace', () => {
  for (const cls of ['oi-title', 'pl-title', 'tr-title', 'sc-title', 'q-title', 'flow-title', 'tv-title', 'rc-title', 'm-title']) {
    assert.match(T.addA11y('<html><head></head><body></body></html>', insert), new RegExp(`\\.giu-embedded :is\\([^)]*\\.${cls}`));
  }
});
