// One test for each bug the stress suite (npm run stress) found and that can be checked without a browser.
// What needs one is a case or a flow in tests/stress/.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const P = require('../src/shared/protocol.js');
globalThis.GeminiInlineUIProtocol = P;
for (const name of ['base', 'a11y', 'chart', 'graph', 'media', 'kit-scene', 'kit', 'plan', 'mermaid', 'plot', 'schema', 'table', 'travel', 'flow', 'ui-lang', 'ui-parts', 'ui-blocks', 'ui']) {
  require(`../src/sandbox/templates/${name}.js`);
}
const T = globalThis.GeminiInlineTemplates;
const spec = (parse, value) => {
  const res = parse(JSON.stringify(value));
  assert.ok(res.ok, res.error);
  return res.spec;
};

// ---------- plot ----------

test('plot reads the usual ways to write a function', () => {
  const at = (src, x, vars = {}) => T.compileExpr(src, ['x', ...Object.keys(vars)])({ x, ...vars });
  const near = (a, b, note) => assert.ok(Math.abs(a - b) < 1e-9, `${note}: ${a} is not ${b}`);
  [
    ['-x^2', 3, -9], ['exp(-x^2)', 1, Math.exp(-1)], ['2e^x', 1, 2 * Math.E], ['3exp(x)', 0, 3], ['x²', 4, 16], ['−x', 2, -2], ['|x|', -5, 5],
    ['y = 2x + 1', 3, 7], ['f(x) = x/2', 3, 1.5], ['2^3^2', 0, 512], ['sin^2(x)', 1, Math.sin(1) ** 2], ['2(x+1)', 2, 6], ['√(x)', 9, 3], ['2·x', 4, 8], ['1e3*x', 2, 2000]
  ].forEach(([src, x, want]) => near(at(src, x), want, src));
  near(at('a*x+b', 2, { a: 3, b: 1 }), 7, 'parameters');
});

test('plot says it cannot read a function instead of drawing another', () => {
  for (const bad of ['foo(x) +* 2', 'nope(((', 'x +', '', 'alert(1)', 'x; y', 'constructor']) assert.throws(() => T.compileExpr(bad, ['x']), undefined, bad);
});

test('plot ranges and parameters the wrong way round', () => {
  const s = spec(P.parsePlotSpec, { functions: [{ expr: 'a*x' }], params: [{ name: 'a', min: 5, max: 1, value: 99 }, { name: 'b', min: 0, max: 0 }], xRange: [5, -5] });
  assert.deepEqual(s.xRange, [-5, 5]);
  s.params.forEach((p) => assert.ok(p.min < p.max && p.value >= p.min && p.value <= p.max && p.step > 0 && p.step < p.max - p.min, JSON.stringify(p)));
  assert.deepEqual(spec(P.parsePlotSpec, { functions: [{ expr: 'x' }], xRange: [2, 2] }).xRange, [-6, 6]);
});

// ---------- chart ----------

test('a chart that cannot show its data becomes bars and says why', () => {
  const kind = (type, labels, ...data) => T.chartFallback(type, labels, data.map((d) => ({ data: d })));
  assert.equal(kind('pie', ['A', 'B'], [-3, 5]).type, 'bar');
  assert.match(kind('doughnut', ['A', 'B'], [0, 0]).note, /Every value is 0/);
  assert.equal(kind('radar', ['A', 'B'], [1, 2]).type, 'bar');
  assert.deepEqual(kind('pie', ['A', 'B'], [1, 2]), { type: 'pie', note: '' });
  assert.deepEqual(kind('line', ['A'], [-1]), { type: 'line', note: '' });
});

test('chart: long labels are cut, and values past the last label stay', () => {
  assert.equal(T.shortLabel('short', 22), 'short');
  assert.equal(T.shortLabel('x'.repeat(50), 22).length, 22);
  assert.equal(T.shortLabel(null, 22), '');
  assert.deepEqual(spec(P.parseChartSpec, { type: 'bar', labels: ['A'], datasets: [{ label: 's', data: [1, 2, 3] }] }).labels, ['A', '#2', '#3']);
});

// ---------- data ----------

test('table: {key, label} columns, rows with different keys, null and object cells', () => {
  const named = spec(P.parseTableSpec, { columns: [{ key: 'n', label: 'Name' }, { key: 'p', label: 'Price' }], rows: [{ n: 'A', p: 1 }, { p: 2, n: 'B' }] });
  assert.deepEqual([named.columns, named.rows], [['Name', 'Price'], [['A', '1'], ['B', '2']]]);
  const mixed = spec(P.parseTableSpec, { rows: [{ a: 1 }, null, { a: 2, b: 3 }] });
  assert.deepEqual([mixed.columns, mixed.rows], [['a', 'b'], [['1', ''], ['2', '3']]]);
  const odd = spec(P.parseTableSpec, { columns: ['A', 'B'], rows: [[null, { x: 1 }], ['long', 'row', 'extra']] });
  assert.equal(odd.rows[0][0], '');
  assert.ok(!JSON.stringify(odd).includes('[object Object]'));
  assert.equal(odd.columns.length, 3);
  assert.equal(odd.rows[1][2], 'extra');
});

test('one empty card or step does not take the others away', () => {
  const cards = P.parseFlashcards(JSON.stringify([{ front: 'Q', back: 'A' }, { front: '', back: '' }, { front: 'Only a question' }]));
  assert.ok(cards.ok, cards.error);
  assert.deepEqual(cards.cards.map((c) => c.back), ['A', '(answer missing)']);
  const steps = JSON.stringify(spec(P.parseFlowSpec, { steps: ['One', '', null, {}, { desc: 'Only a description' }, { loop: 'Again', items: ['a', { loop: 'Inner', items: ['b'] }] }] }));
  for (const word of ['One', 'Only a description', 'Again', 'Inner', '"b"']) assert.ok(steps.includes(word), word);
  assert.equal(JSON.parse(steps).steps.length, 3);
});

test('no format shows "null" or "[object Object]" for a value of the wrong type', () => {
  const metrics = spec(P.parseMetricsSpec, { kpis: [{ label: 'A', value: null }, { label: 'B', value: { value: 5 } }], bars: [{ label: 'C', value: 'high' }] });
  assert.equal(metrics.kpis[0].value, '–');
  assert.equal(metrics.kpis.find((k) => k.label === 'C').value, 'high');
  const schema = spec(P.parseSchemaSpec, { tables: [{ id: 'a', name: { x: 1 }, fields: [{ name: 'id', key: null }] }] });
  assert.ok(!/\[object Object\]|"null"/i.test(JSON.stringify([metrics, schema])));
  const trace = spec(P.parseTraceSpec, { code: ['x'], steps: [{ line: 0, array: [null, { a: 1 }], vars: { left: null } }] });
  assert.deepEqual(trace.steps[0].array, ['null', '{"a":1}']);
  assert.equal(trace.steps[0].vars.left, 'null');
});

test('travel: coordinates of the wrong type are no place, and one day is "1 day"', () => {
  const trip = spec(P.parseTravelSpec, { days: [{ day: 1, items: [{ title: 'a', lat: [], lng: true }, { title: 'b', lat: '41.9', lng: 12.5 }] }] });
  assert.equal(trip.duration, '1 day');
  assert.equal(trip.days[0].items[0].lat, undefined);
  assert.equal(trip.days[0].items[1].lat, 41.9);
});

// ---------- diagram ----------

test('labels with brackets in them get the quotes Mermaid needs', () => {
  const q = T.quoteLabels;
  assert.equal(q('flowchart TD\n  A[Call f(x)] --> B{x > 0 (yes)?}'), 'flowchart TD\n  A["Call f(x)"] --> B{"x > 0 (yes)?"}');
  assert.equal(q('graph LR\n  A -->|if (a)| B[arr[0]]'), 'graph LR\n  A -->|"if (a)"| B["arr[0]"]');
  for (const fine of ['flowchart TD\n  A["ok (fine)"] --> B[(db)] --> C[[sub]] --> D{{hex}} --> E[/slanted/]', 'flowchart TD\n  A[a] --> B[b]', 'sequenceDiagram\n  A->>B: f[g(x)]']) assert.equal(q(fine), fine);
});

test('a gantt with no tasks is told apart from one with tasks', () => {
  assert.equal(T.ganttHasTasks('gantt\n  title A: b\n  dateFormat YYYY-MM-DD\n  axisFormat %H:%M\n  section X'), false);
  assert.equal(T.ganttHasTasks('gantt\n  section X\n  Read :2026-01-01, 3d'), true);
});

test('a failed Mermaid render is thrown again by our own script', () => {
  // The browser reports nothing when a promise fails inside a script from another origin.
  const html = T.buildMermaidHtml('flowchart TD\n A --> B');
  assert.match(html, /try \{\s*out = await window\.mermaid\.render\([^\n]+\n\s*\} catch \(err\) \{[^}]*throw new Error\(/);
});

test('reduced motion takes no time at all: Mermaid measures right after drawing', () => {
  const css = readFileSync(new URL('../src/sandbox/templates/a11y.js', import.meta.url), 'utf8');
  const rule = css.slice(css.indexOf('prefers-reduced-motion'));
  assert.match(rule, /transition-duration: 0s !important; transition-delay: 0s !important/);
});

// ---------- ui: which element each node keeps ----------

test('ui: a part that appears or goes away leaves the others in their elements', () => {
  const { match } = T.giuUiLang();
  const node = (key, group) => (group ? { group: true, kids: group.map((k) => ({ key: k })) } : { key });
  const alike = () => true;
  const run = (before, after, held) => match(before, after, alike, held || (() => undefined));
  assert.deepEqual(run([node('a'), node('b'), node('c')], [node('a'), node('c')]), [0, 2]);
  assert.deepEqual(run([node('a'), node('c')], [node('a'), node('b'), node('c')]), [0, -1, 1]);
  // A panel of questions is the one it shares a question with.
  assert.deepEqual(run([node('t'), node(null, ['q1', 'q2'])], [node(null, ['q1', 'q2', 'q3'])]), [1]);
  // Nothing ever moves: the indexes only grow.
  const swapped = run([node('a'), node('b')], [node('b'), node('a')]).filter((i) => i >= 0);
  assert.deepEqual(swapped, [...swapped].sort((a, b) => a - b));
});

test('ui: what is wrong with a widget is said, not hidden', () => {
  const source = T.giuUi.toString();
  for (const said of ['a component without a type', 'components nested too deeply', 'too many components', 'no content']) assert.ok(source.includes(said), said);
});

// ---------- layout ----------

test('a word longer than the widget wraps in every built-in template', () => {
  for (const html of [T.buildTableHtml({ title: '', columns: ['A'], rows: [['b']] }), T.buildMermaidHtml('flowchart TD\n A-->B')]) assert.match(html, /overflow-wrap: break-word/);
});

test('the ⋯ button of an untitled tool sits above it, not over its corner', () => {
  const css = readFileSync(new URL('../src/content/content.css', import.meta.url), 'utf8');
  assert.match(css, /\.giu-pressable[^{]*\.giu-toolbar \{\s*top: -34px;/);
  assert.match(css, /\.giu-pressable[^{]*\{\s*overflow: visible;/);
});

test('ui: a flow stands side by side only where its words and texts have room', () => {
  const { sideWidth } = T.giuUiLang();
  const salmon = [['1. Uova e avannotti', 'Acqua dolce a terra · 10–14 mesi fino a 80–120 g'], ['2. Smoltificazione', 'Luce controllata per preparare i reni al sale'], ['3. Gabbie in mare', 'Reti circolari fino a 160 m di circonferenza · 14–22 mesi'], ['4. Raccolta', 'Peso 4–6 kg · raffreddamento rapido e filettatura']].map(([title, text]) => ({ title, text }));
  const need = sideWidth(salmon, ['trasferimento', 'navi cisterna', '']);
  assert.ok(need > 720 && need <= 1000, String(need));
  assert.ok(sideWidth(['A1', 'A2', 'A3', 'A4'].map((text) => ({ text })), ['', '', '']) <= 300);
  assert.equal(sideWidth([{ text: 'x'.repeat(300) }, { text: 'b' }], ['']), 0);
  // Every width it can ask for is in the stylesheet.
  const html = T.buildUiHtml(spec(P.parseUiSpec, { ui: [{ type: 'flow', direction: 'right', items: ['A', 'B'] }] }));
  for (let w = 200; w <= 1400; w += 50) assert.ok(html.includes(`.ui-flow.side.w${w} {`), String(w));
});
