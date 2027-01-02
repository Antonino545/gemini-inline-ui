// What the stress suite puts on the page. A case is { id, lang, code, … }:
//   expect  'ok' (default) a widget is drawn; 'error' a clear error with the code under it;
//           'handled' either of the two; 'ignore' it stays Gemini's own code block
//   shows   texts that must be on screen         lacks   texts that must not
//   allow   kinds of issue (see audit.mjs) that are the point of the case, or known and accepted
//   net     what the outside world answers: 'fail' (default), 'slow' or 'ok'
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../test-payloads.js');

const LONG = 'A very long sentence that keeps going, with commas, clauses and details nobody asked for, until it no longer fits on any line of any screen, '.repeat(4).trim();
const WORD = 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft'.repeat(2);
const URL_ = `https://example.com/${'a-very-long-path/'.repeat(12)}index.html?query=1`;
const MIXED = '日本語のとても長い見出し · العربية من اليمين إلى اليسار · עברית · Ελληνικά · 🎉👩‍👩‍👧‍👦🇮🇹 · e\u0301';
const NASTY = '</script><script>window.pwned=1</script><img src=x onerror="window.pwned=1"> & "quotes" \'single\' `tick` {braces} \\back ${dollar}';
const MD = '# Heading\n\n**bold** and *it* with `code`\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n> quote\n\n```js\nlet x = 1;\n```';
const nums = (n, f) => Array.from({ length: n }, (_, i) => f(i));

const cases = [];
const add = (group, id, lang, code, more) => cases.push(Object.assign({ id: `${group}/${id}`, group, lang, code: typeof code === 'string' ? code : JSON.stringify(code), expect: 'ok' }, more));
const ui = (id, spec, more) => add('ui', id, 'ui', Array.isArray(spec) ? { ui: spec } : spec, more);

// ---------- the samples, as they are ----------
globalThis.GEMINI_TEST_PAYLOADS.forEach((p) => add('sample', p.name.slice(0, 60), p.lang, p.code, /Broken JS/.test(p.name) ? { expect: 'error', allow: ['blank'] } : /Tailwind/.test(p.name) ? { allow: ['contrast'] } : {}));

// ---------- chart ----------
const chart = (id, spec, more) => add('chart', id, 'chart', spec, more);
const set = (...data) => [{ label: 'S', data }];
chart('one point', { type: 'line', labels: ['A'], datasets: set(5) });
chart('empty', { type: 'bar', labels: [], datasets: [] }, { expect: 'handled' });
chart('all zero', { type: 'bar', labels: ['A', 'B'], datasets: set(0, 0) });
chart('pie of zeros', { type: 'pie', labels: ['A', 'B'], datasets: set(0, 0) }, { shows: ['Every value is 0'] });
chart('negative pie', { type: 'pie', labels: ['A', 'B', 'C'], datasets: set(-3, 5, 2) }, { shows: ['negative value'] });
chart('nulls and text', { type: 'line', labels: ['A', 'B', 'C', 'D'], datasets: set(1, null, 'n/a', '12%') });
chart('huge and tiny', { type: 'bar', labels: ['A', 'B', 'C'], datasets: set(1e15, 1e-9, -4e12) });
chart('1000 points', { type: 'line', labels: nums(1000, (i) => `Day ${i}`), datasets: [{ label: 'V', data: nums(1000, (i) => Math.sin(i / 20) * 100) }] });
chart('60 bars', { type: 'bar', labels: nums(60, (i) => `Category number ${i}`), datasets: [{ label: 'V', data: nums(60, (i) => i * 7 % 31) }] });
chart('40 slices', { type: 'doughnut', labels: nums(40, (i) => `Slice ${i}`), datasets: [{ label: 'V', data: nums(40, (i) => i + 1) }] });
chart('12 series', { type: 'line', labels: ['Q1', 'Q2', 'Q3'], datasets: nums(12, (i) => ({ label: `Series with a long name ${i}`, data: [i, i * 2, 5] })) });
chart('long labels', { type: 'bar', title: LONG, labels: [LONG, WORD, 'B'], datasets: [{ label: LONG, data: [1, 2, 3] }] });
chart('more data than labels', { type: 'bar', labels: ['A'], datasets: set(1, 2, 3) });
chart('more labels than data', { type: 'bar', labels: ['A', 'B', 'C', 'D'], datasets: set(1) });
chart('unknown type', { type: 'heatmap3d', labels: ['A', 'B'], datasets: set(1, 2) }, { expect: 'handled' });
chart('scatter with labels', { type: 'scatter', datasets: [{ label: 'P', data: [{ x: 1, y: 2 }, { x: '3', y: '4' }, { x: null, y: 1 }] }] });
chart('radar with two axes', { type: 'radar', labels: ['A', 'B'], datasets: set(1, 2) }, { shows: ['three axes'] });
chart('nasty text', { type: 'bar', title: NASTY, labels: [NASTY, MIXED], datasets: [{ label: NASTY, data: [1, 2] }] });
chart('data as object', { type: 'bar', title: 'T', data: { Rome: 3, Paris: 5 } }, { expect: 'handled' });
chart('two units', { type: 'bar', labels: ['A', 'B'], datasets: [{ label: 'Price (€)', data: [1000, 2000] }, { label: 'Rate (%)', data: [1, 2] }] });

// ---------- formulas written as plain text, in every format that draws HTML ----------
const F = 'Σ_{s: l ∈ ℛ_s} x_s';
const formulas = (id, lang, spec) => add('formulas', id, lang, spec, { lacks: ['x_s', 'y_l', 'ℛ_s', '_{', 'N^('] });
add('formulas', 'gantt', 'diagram', 'gantt\n  title Queue w_{v1,v2}\n  dateFormat YYYY-MM-DD\n  section Load y_l\n  Study x_s :a1, 2026-01-01, 5d\n  Review N^(5/2) :after a1, 3d', { allow: ['clipped'], lacks: ['x_s', 'y_l', '_{'] });
formulas('matching table', 'table', { columns: ['Feature', 'MSM', 'MWM'], rows: [['Edge weight', '1 for every queue', 'w_{v1,v2} (e.g., queue length)'], ['Objective', 'max Σ X_{v1,v2}', 'max Σ w_{v1,v2} · X_{v1,v2}'], ['Core property', 'O(N^(5/2)) in P', 'weights ∝ lengths']] });
formulas('chart braces', 'chart', { type: 'bar', title: 'O(N^(5/2))', labels: ['w_{v1,v2}', 'q_{total}'], datasets: [{ label: 'X_{v1,v2}', data: [1, 2] }] });
formulas('graph', 'graph', { layout: 'dag', nodes: [{ id: 'a', label: 'queue w_{v1,v2}' }, { id: 'b', label: 'O(N^(5/2))' }], edges: [{ from: 'a', to: 'b', label: 'X_{v1,v2}' }] });
formulas('table', 'table', { title: 'Link load y_l', columns: ['Symbol x_s', 'Meaning'], rows: [['U_s(x_s)', 'Utility at rate x_s'], ['ℛ_s', 'Route'], [F, 'Load y_l'], ['B_l(·)', '$B_l(y_l)$']] });
formulas('metrics', 'metrics', { title: 'Rates', kpis: [{ label: 'Rate x_s', value: 3, sub: F }], bars: [{ label: 'Load y_l', value: 5, max: 10 }] });
formulas('flow', 'flow', { title: 'Steps for x_s', steps: [{ title: 'Load y_l', desc: F }, 'Rate x_s'] });
formulas('quiz', 'quiz', { questions: [{ q: 'What is x_s?', options: ['A rate x_s', 'A load y_l'], answer: 0 }] });
formulas('flashcards', 'flashcards', [{ front: 'x_s', back: F }]);
formulas('schema', 'schema', { title: 'x_s', tables: [{ id: 'a', name: 'links', fields: [{ name: 'user_id', key: 'PK' }] }], links: [] });
add('formulas', 'trace', 'trace', { title: 'Rate x_s', code: ['x_s = 1'], steps: [{ line: 0, note: F, array: [1] }] }, { lacks: ['ℛ_s'], shows: ['x_s = 1'] }); // code stays as written
formulas('travel', 'travel', { title: 'Trip x_s', days: [{ title: 'Day y_l', stops: [{ name: 'Rome', note: F }] }] });
formulas('recipe', 'recipe', { title: 'Dough x_s', ingredients: [{ name: 'Flour y_l', amount: 100, unit: 'g' }], steps: [F] });
formulas('chart', 'chart', { type: 'bar', title: 'Rate x_s', labels: ['x_s', 'y_l'], datasets: [{ label: 'x_s', data: [1, 2] }] });

// ---------- table ----------
const table = (id, spec, more) => add('table', id, 'table', spec, more);
table('no rows', { columns: ['A', 'B'], rows: [] }, { expect: 'handled' });
table('one cell', { columns: ['A'], rows: [['x']] });
table('25 columns', { columns: nums(25, (i) => `Column ${i}`), rows: nums(4, (r) => nums(25, (i) => `cell ${r}-${i}`)) });
table('600 rows', { columns: ['Name', 'Value'], rows: nums(600, (i) => [`Row ${i}`, i]) });
table('uneven rows', { columns: ['A', 'B', 'C'], rows: [['1'], ['1', '2', '3', '4', '5'], []] });
table('null cells', { columns: ['A', 'B'], rows: [[null, undefined], [0, false], ['', 'x']] });
table('nested cells', { columns: ['A', 'B'], rows: [[{ value: 3 }, ['x', 'y']], [{ a: 1, b: 2 }, 'z']] });
table('long text', { title: LONG, columns: [WORD, LONG], rows: [[WORD, LONG], [URL_, 'x']] });
table('nasty text', { title: NASTY, columns: [NASTY, 'B'], rows: [[NASTY, MIXED], [MD, '**b**']] });
table('rows as objects', { rows: [{ name: 'A', price: 1 }, { name: 'B', extra: 2 }] });
table('duplicate columns', { columns: ['Value', 'Value', ''], rows: [[1, 2, 3], [4, 5, 6]] });
table('formulas', { columns: ['Rule', 'Formula'], rows: [['Sum', '$$\\int_a^b (f+g)\\,dx = \\int_a^b f\\,dx + \\int_a^b g\\,dx$$'], ['Broken', '$$\\frac{1}{$$']] });
table('mixed numbers', { columns: ['Name', 'Price (€)'], rows: [['A', '1,234.50'], ['B', 'n/a'], ['C', -3], ['D', '1e3'], ['E', '€ 5']] });

// ---------- metrics ----------
add('metrics', 'empty', 'metrics', { kpis: [], bars: [] }, { expect: 'handled' });
add('metrics', '12 kpis', 'metrics', { kpis: nums(12, (i) => ({ label: `Label ${i}`, value: 1234567 * i })) });
add('metrics', 'long values', 'metrics', { title: LONG, kpis: [{ label: LONG, value: WORD, unit: LONG, sub: LONG }, { label: 'B', value: 'A sentence as a value, which is wrong but common' }], bars: [{ label: LONG, value: 5, max: 10 }] });
add('metrics', 'odd bars', 'metrics', { kpis: [{ label: 'A', value: null }, { label: 'B' }, { value: 3 }], bars: [{ label: 'over', value: 300, max: 100 }, { label: 'neg', value: -5, max: 100 }, { label: 'zero', value: 5, max: 0 }, { label: 'text', value: 'high', max: 'top' }] }, { expect: 'handled' });
add('metrics', 'nasty', 'metrics', { kpis: [{ label: NASTY, value: NASTY, color: 'url(javascript:1)' }, { label: MIXED, value: 1, color: '#zzz' }] });

// ---------- flow, graph, schema, trace, plot, travel, recipe, markmap ----------
add('flow', 'empty', 'flow', { steps: [] }, { expect: 'handled' });
add('flow', '60 steps', 'flow', { title: 'T', steps: nums(60, (i) => `Step ${i}`) });
add('flow', 'long and nasty', 'flow', { title: LONG, steps: [LONG, WORD, { title: NASTY, desc: MD }, { loop: LONG, items: [WORD, { title: 'x', desc: LONG }] }, { title: '' }, null] });
add('flow', 'nested loops', 'flow', { steps: [{ loop: 'a', items: [{ loop: 'b', items: [{ loop: 'c', items: ['d'] }] }] }] });
add('graph', 'empty', 'graph', { nodes: [], edges: [] }, { expect: 'handled' });
add('graph', 'one node', 'graph', { nodes: [{ id: 'a' }], edges: [] });
add('graph', 'unknown ends', 'graph', { layout: 'dag', nodes: [{ id: 'a', label: 'A' }], edges: [{ from: 'a', to: 'ghost' }, { from: 'x', to: 'y' }, { from: 'a' }] }, { expect: 'error' });
add('graph', 'self loop and cycle', 'graph', { layout: 'dag', nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ from: 'a', to: 'a', label: 'self' }, { from: 'a', to: 'b' }, { from: 'b', to: 'a' }] });
add('graph', 'duplicate ids', 'graph', { layout: 'force', nodes: [{ id: 'a', label: 'First' }, { id: 'a', label: 'Second' }, { id: 'b' }], edges: [{ from: 'a', to: 'b' }] });
add('graph', '80 nodes', 'graph', { layout: 'force', nodes: nums(80, (i) => ({ id: `n${i}`, label: `Node ${i}` })), edges: nums(120, (i) => ({ from: `n${i % 80}`, to: `n${(i * 7 + 3) % 80}` })) }, { allow: ['overlap'] });
add('graph', 'numeric ids', 'graph', { layout: 'tree', nodes: [{ id: 1, label: 'One' }, { id: 2, label: 'Two' }], edges: [{ from: 1, to: 2 }] });
add('graph', 'long labels', 'graph', { layout: 'dag', title: LONG, nodes: [{ id: 'a', label: LONG }, { id: 'b', label: WORD }, { id: 'c', label: NASTY }], edges: [{ from: 'a', to: 'b', label: LONG }, { from: 'b', to: 'c', label: MIXED }] });
add('schema', 'broken links', 'schema', { tables: [{ id: 'a', name: 'a', fields: [] }, { id: 'b', name: WORD, fields: [{ name: WORD, key: 'PK' }, 'plain', null] }], links: [{ from: 'a.x', to: 'ghost.y' }, { from: 'b', to: 'a' }, null] });
add('schema', '15 tables', 'schema', { tables: nums(15, (i) => ({ id: `t${i}`, name: `table_${i}`, fields: nums(12, (k) => ({ name: `field_${k}`, type: 'varchar(255)', key: k ? '' : 'PK' })) })), links: nums(14, (i) => ({ from: `t${i}.field_0`, to: `t${i + 1}.field_1`, label: '1:N' })) });
add('trace', 'odd steps', 'trace', { title: LONG, code: ['a', LONG], steps: [{ line: 99, array: [], note: LONG }, { array: nums(40, (i) => i * 1000), highlights: [100], pointers: { i: -1, j: 50 }, vars: { a: null, b: { x: 1 }, c: [1, 2], long: LONG } }, {}] });
add('trace', 'no steps', 'trace', { code: ['x'], steps: [] }, { expect: 'handled' });
add('trace', '2d and text arrays', 'trace', { steps: [{ array: [[1, 2], [3, 4]] }, { array: ['alpha beta gamma', WORD, 'c'], pointers: { left: 0, right: 0, mid: 0 } }] });
add('plot', 'bad expression', 'plot', { functions: [{ expr: 'foo(x) +* 2' }] }, { expect: 'error' });
add('plot', 'some bad', 'plot', { functions: [{ expr: 'sin(x)' }, { expr: 'nope(((' }], xRange: [0, 5] }, { shows: ['Not drawn'] });
add('plot', 'poles and gaps', 'plot', { functions: [{ expr: '1/x', label: '1/x' }, { expr: 'tan(x)' }, { expr: 'log(x)' }, { expr: 'sqrt(x)' }], xRange: [-5, 5] });
add('plot', 'range reversed', 'plot', { functions: [{ expr: 'x^2' }], xRange: [5, -5] }, { expect: 'handled' });
add('plot', 'range empty', 'plot', { functions: [{ expr: 'x^2' }], xRange: [2, 2] }, { expect: 'handled' });
add('plot', 'param odd', 'plot', { functions: [{ expr: 'a*x+b' }], params: [{ name: 'a', min: 5, max: 1, value: 99 }, { name: 'b', min: 0, max: 0 }, { name: 'e' }], xRange: [0, 5] }, { expect: 'handled' });
add('plot', 'bode empty', 'plot', { bode: { zeros: [], poles: [], gain: 0, wRange: [0, 0] } }, { expect: 'handled' });
add('plot', 'constant', 'plot', { functions: [{ expr: '5' }], xRange: [0, 1] });
add('plot', 'huge', 'plot', { functions: [{ expr: 'exp(x)' }], xRange: [0, 800] });
add('travel', 'bare', 'travel', { days: [{ day: 1, items: [] }, { items: [{ title: 'x' }] }] }, { expect: 'handled' });
add('travel', 'long and nasty', 'travel', { title: LONG, destination: WORD, duration: LONG, budget: LONG, days: [{ day: 1, title: LONG, items: [{ time: 'after lunch, more or less', title: LONG, type: 'nonsense', location: WORD, cost: LONG, note: NASTY, lat: 999, lng: 'x', photo: 'Nowhere' }] }], checklist: [LONG, null, 3, { text: 'obj' }] });
add('travel', '30 days', 'travel', { title: 'T', destination: 'D', days: nums(30, (i) => ({ day: i + 1, title: `Day ${i}`, items: nums(5, (k) => ({ time: `${8 + k}:00`, title: `Thing ${k}`, type: 'sight' })) })) });
add('recipe', 'odd amounts', 'recipe', { title: LONG, servings: 0, ingredients: [{ name: 'A', amount: 'a pinch' }, { name: 'B', amount: null, unit: 'g' }, { name: WORD, amount: 0.3333333 }, 'plain', null, { amount: '1/2', unit: 'cup', name: 'C' }], steps: [{ text: LONG, timerSec: -5 }, 'plain', { timerSec: 1e9, text: 'x' }, {}], tips: [LONG] });
add('recipe', 'no ingredients', 'recipe', { title: 'T', steps: ['Do it'] }, { expect: 'handled' });
add('markmap', 'one line', 'markmap', '# Only');
add('markmap', 'long and deep', 'markmap', `# ${LONG}\n${nums(9, (i) => `${'  '.repeat(i)}- level ${i} ${i % 3 ? '' : WORD}`).join('\n')}\n- ${NASTY}\n- ${MIXED}`);
add('markmap', '200 leaves', 'markmap', `# Root\n${nums(20, (i) => `## Branch ${i}\n${nums(10, (k) => `- leaf ${k}`).join('\n')}`).join('\n')}`);
add('markmap', 'empty', 'markmap', '   ', { expect: 'handled' });

// ---------- diagram ----------
const diagram = (id, code, more) => add('diagram', id, 'diagram', code, more);
diagram('syntax error', 'flowchart TD\n  A[Start --> B{', { expect: 'error' });
diagram('unquoted parentheses', 'flowchart TD\n  A[Call f(x)] --> B["ok (fine)"]', { shows: ['Call f(x)'] });
diagram('long labels', `flowchart LR\n  A["${LONG}"] --> B["${WORD}"]\n  B -->|"${LONG.slice(0, 120)}"| C`);
diagram('40 nodes', `flowchart LR\n${nums(40, (i) => `  N${i}[Node ${i}] --> N${i + 1}[Node ${i + 1}]`).join('\n')}`);
diagram('sequence', `sequenceDiagram\n  participant A as ${LONG.slice(0, 70)}\n  A->>B: ${LONG.slice(0, 120)}\n  B-->>A: ok\n  Note over A,B: 日本語 🎉`);
diagram('gantt', 'gantt\n  title Plan\n  dateFormat YYYY-MM-DD\n  section A\n  First: with colon :a1, 2026-01-01, 5d\n  Second :after a1, 3d\n  Milestone :milestone, 2026-01-12, 0d', { allow: ['clipped'] }); // wider than the frame: it is dragged
diagram('gantt bad date', 'gantt\n  title Plan\n  dateFormat YYYY-MM-DD\n  section A\n  First :a1, 2026-13-45, 5d', { expect: 'error', allow: ['blank'] });
diagram('gantt no tasks', 'gantt\n  title Plan\n  dateFormat YYYY-MM-DD', { expect: 'error' });
diagram('state', 'stateDiagram-v2\n  [*] --> Idle\n  Idle --> Busy: start\n  Busy --> [*]');
diagram('class', 'classDiagram\n  Animal <|-- Duck\n  Animal : +int age\n  class Duck{ +swim() }');
diagram('nasty', 'flowchart TD\n  A["<img src=x onerror=window.pwned=1>"] --> B["<script>window.pwned=1</script>"]\n  click A "javascript:window.pwned=1"');

// ---------- quiz, flashcards, svg ----------
add('quiz', 'answer missing', 'quiz', [{ q: 'A?', options: ['x', 'y'] }, { q: 'B?', options: ['x', 'y'], answer: 9 }, { q: LONG, options: [LONG, WORD], answer: 0 }], { expect: 'handled' });
add('quiz', 'duplicate options', 'quiz', [{ q: 'Pick', options: ['same', 'same', 'other'], answer: 'same' }]);
add('flashcards', 'long and empty', 'flashcards', [{ front: LONG + LONG, back: MD }, { front: '', back: '' }, { front: WORD, back: MIXED, tag: LONG }]);
add('svg', 'no size', 'svg', '<svg xmlns="http://www.w3.org/2000/svg"><rect width="100" height="50" fill="red"/></svg>');
add('svg', 'unclosed', 'svg', '<svg viewBox="0 0 100 50"><rect width="100" height="50" fill="red"><text x="5" y="20">Hi', { expect: 'handled' });
add('svg', 'handlers', 'svg', '<svg viewBox="0 0 100 50" onload="window.pwned=1"><rect width="100" height="50" fill="teal" onclick="window.pwned=1"/><text x="5" y="20" fill="white">Hi</text></svg>', { quiet: true });

// ---------- html ----------
const html = (id, body, more) => add('html', id, 'html', `<!-- gemini-ui -->\n${body}`, more);
html('empty', '', { expect: 'handled', allow: ['blank'] });
html('late error', '<button id="b">Go</button><script>document.getElementById("b").onclick=()=>{ nope(); }</script>');
html('early error', '<p>Text stays</p><script>nope();</script>', { expect: 'error' });
html('missing element', '<p>Text</p><script>document.getElementById("ghost").textContent="x";</script>', { expect: 'error' });
html('storage', '<p id="p">start</p><script>try{localStorage.setItem("a","1")}catch(e){}; document.getElementById("p").textContent="done"</script>', { shows: ['done'] });
html('wide fixed content', '<div style="width:1400px;background:#333;color:#fff">wide</div>', { allow: ['page-overflow', 'outside'] });
html('unclosed tags', '<div style="padding:8px"><b>Bold <i>both<div>next<table><tr><td>cell', { shows: ['cell'] });
html('viewport height', '<div style="height:100vh;background:#223;color:#fff">full</div>', { allow: ['cut-bottom'] });
html('kit bad inputs', '<script>giu.app({title:"T", inputs:[{id:"a"},{label:"no id",min:5,max:1},{id:"s",type:"select"},{id:"t",type:"zzz"}], compute(v){ return {kpis:[{label:"A",value:v.a},{label:"N",value:v.a/0},{label:"M"}], cards:[{},{title:"x"}], chart:{labels:["a"],datasets:[]}, table:{}, note:null}; }});</script>');
html('kit compute throws', '<script>giu.app({title:"T", inputs:[{id:"a",min:0,max:5,value:1}], compute(v){ return v.x.y; }});</script>', { expect: 'handled' });
html('kit scene odd', '<script>giu.app({title:"S", inputs:[{id:"a",min:0,max:5,value:1}], compute(v){ return {scene:{shapes:[{circle:[0,0]},{box:[1,2,3]},{text:[NaN,1],label:"n"},{arrow:[0,0,0,0]},{path:[]},{unknown:1},null,{circle:[1,1,0.5],label:"ok"}]}}; }});</script>');
html('kit steps', `<script>giu.app({title:"Steps", steps:[{short:"1",title:${JSON.stringify(LONG)},text:${JSON.stringify(LONG)}},{},{title:"x",kpis:[{label:"a",value:1}]}]});</script>`);
html('kit no arguments', '<div id="x"></div><script>giu.chart("x"); giu.table("x"); giu.kpis("x"); giu.cards("ghost",[{title:"a"}]); giu.app();</script>', { expect: 'handled' });

// ---------- ui: every component, bare and overloaded ----------
const BARE = ['col', 'row', 'grid', 'card', 'carousel', 'tabs', 'more', 'popover', 'divider', 'title', 'text', 'note', 'badge', 'icon', 'list', 'quote', 'code', 'kpis', 'kpi', 'meter', 'meters', 'chart', 'table', 'scene', 'flip', 'timer', 'video', 'celebrate',
  'slider', 'stepper', 'input', 'textarea', 'select', 'segmented', 'toggle', 'date', 'button', 'form', 'map', 'photo', 'svg', 'html', 'chess', 'movelist', 'evalbar', 'chesssummary', 'chesspiece', 'box', 'flow', 'lanes', 'steps', 'network', 'result', 'layers', 'rows', 'split',
  'compare', 'checklist', 'mosaic', 'explore', 'math', 'link', 'spacer', 'arrow'];
export const COMPONENTS = BARE;
BARE.forEach((type) => {
  // With nothing but its type; a text beside it must survive.
  ui(`bare ${type}`, [{ type: 'text', text: 'Neighbour' }, { type }], { shows: ['Neighbour'], allow: ['unnamed-control'] });
  // Every list and value null, then of the wrong type.
  const wrong = (v) => ({ type, title: v, label: v, text: v, items: v, value: v, options: v, rows: v, columns: v, steps: v, nodes: v, edges: v, shapes: v, parts: v, markers: v, photos: v, tabs: v, layers: v, datasets: v, labels: v, data: v, moves: v, min: v, max: v, kind: v, code: v, query: v });
  ui(`null ${type}`, [{ type: 'text', text: 'Neighbour' }, wrong(null)], { shows: ['Neighbour'], allow: ['unnamed-control'] });
  ui(`number ${type}`, [{ type: 'text', text: 'Neighbour' }, wrong(7)], { shows: ['Neighbour'] });
  ui(`object ${type}`, [{ type: 'text', text: 'Neighbour' }, wrong({ a: { b: 1 } })], { shows: ['Neighbour'], allow: ['unnamed-control'] });
  ui(`list of junk ${type}`, [{ type: 'text', text: 'Neighbour' }, Object.assign(wrong([null, 1, 'two', [3], { x: 4 }, true]), { title: 'T', label: 'L', text: 'X' })], { shows: ['Neighbour'] });
  // Long words everywhere.
  ui(`long ${type}`, [Object.assign({ type }, { title: LONG, label: LONG, text: LONG, note: LONG, badge: LONG, unit: LONG.slice(0, 40), value: WORD, name: 'x', placeholder: LONG, by: LONG, items: [{ title: LONG, label: WORD, text: LONG, value: WORD, badge: WORD }, { title: WORD, text: WORD }, LONG], options: [LONG, WORD], columns: undefined })], /^(?:celebrate|chesspiece|divider|spacer|network)$/.test(type) ? { allow: ['blank'] } : {});
});

// Text
ui('markdown in text', [{ type: 'text', text: MD }], { shows: ['Heading', 'bold', 'let x = 1;', 'quote'], lacks: ['**', '|---|'] });
ui('nasty text', { title: NASTY, ui: [{ type: 'text', text: NASTY }, { type: 'card', title: NASTY, badge: NASTY, items: [{ type: 'button', label: NASTY }] }] });
ui('languages', { title: MIXED, ui: [{ type: 'text', text: MIXED }, { type: 'segmented', label: MIXED, options: ['日本語', 'العربية', '한국어', 'ไทย'] }, { type: 'kpis', items: [{ label: MIXED, value: '١٢٣' }] }] });
ui('text false and zero', [{ type: 'text', text: 0 }, { type: 'text', text: false }, { type: 'kpi', label: 'Zero', value: 0 }, { type: 'text', text: '' }], { shows: ['Zero'] });
ui('plain strings', ['Just a string', 42, null, true, ['nested', ['deeper']]], { shows: ['Just a string', 'deeper'] });
ui('formulas', [{ type: 'text', text: 'Area $\\pi r^2$ costs $5 or $10' }, { type: 'math', tex: '\\frac{1}{' }, { type: 'math', tex: '\\sum_{i=0}^n i' }], { shows: ['costs'] });
ui('long url', [{ type: 'text', text: URL_ }, { type: 'link', text: URL_, url: URL_ }, { type: 'link', text: 'bad', url: 'javascript:alert(1)' }]);

// State and expressions
ui('missing binding', { state: {}, ui: [{ type: 'text', text: 'Total {total} of {cart.items.length}' }, { type: 'kpi', label: 'K', value: '{nope * 2}' }] }, { shows: ['unknown'], lacks: ['undefined', 'NaN'] });
ui('division by zero', { state: { a: 1, b: 0 }, computed: { r: 'a / b', n: 'b / b' }, ui: [{ type: 'kpis', items: [{ label: 'R', value: '{r}' }, { label: 'N', value: '{n}' }, { label: 'Money', value: '{format(r, "€")}' }] }, { type: 'text', text: 'Share {round(n)}%' }, { type: 'chart', labels: ['a', 'b'], values: ['{r}', '{n}'] }, { type: 'meter', label: 'M', value: '{r}', max: '{n}' }] });
ui('circular computed', { state: { x: 1 }, computed: { a: 'b + 1', b: 'a + 1', c: 'x + 1' }, ui: [{ type: 'text', text: 'a {a} c {c}' }] }, { shows: ['c 2'] });
ui('syntax errors', { state: { x: 1 }, computed: { a: 'x +', b: '((x' }, ui: [{ type: 'text', text: 'Value {x +} and {a} and {' }, { type: 'text', text: 'after' }, { type: 'button', label: 'Go', do: 'x = = 2' }] }, { shows: ['after'] });
ui('state of wrong types', { state: { n: '5', list: 'not a list', flag: 'false', obj: null }, ui: [{ type: 'slider', label: 'N', bind: 'n', min: 0, max: 10 }, { type: 'text', text: 'Double {n * 2}, sum {sum(list)}, {obj.name}' }, { each: 'list', as: 'x', type: 'text', text: 'row {x}' }, { each: 'obj', as: 'x', type: 'text', text: 'row {x}' }] }, { shows: ['Double 10'] });
ui('infinite each', { ui: [{ each: 'range(1, 100000)', as: 'x', type: 'text', text: '{x}' }] });
ui('state missing for inputs', [{ type: 'slider', label: 'S', bind: 'auto', min: 2, max: 9 }, { type: 'text', text: 'Now {auto}' }], { shows: ['Now 2'] });
ui('bind to a path that is not there', { state: { user: {} }, ui: [{ type: 'input', label: 'Name', bind: 'user.address.city' }, { type: 'text', text: 'City {user.address.city}' }] });
ui('duplicate binds', { state: { a: 3 }, ui: [{ type: 'slider', label: 'One', bind: 'a', min: 0, max: 10 }, { type: 'slider', label: 'Two', bind: 'a', min: 0, max: 5 }, { type: 'stepper', label: 'Three', bind: 'a' }] });
ui('prototype names', { state: { constructor: 1, toString: 'x', __proto__x: 2 }, computed: { hasOwnProperty: '1' }, ui: [{ type: 'constructor', items: ['in'] }, { type: '__proto__', text: 'p' }, { type: 'text', text: '{constructor} {toString} {valueOf}' }] }, { allow: ['leak'] });

// Unsupported things
ui('unknown component', [{ type: 'hologram', items: [{ type: 'text', text: 'Inside' }] }, { type: 'text', text: 'After' }], { shows: ['Inside', 'After', 'unknown component'] });
ui('unknown props', [{ type: 'button', label: 'B', colour: 'x', onclick: 'alert(1)', style: { color: 'red' }, size: {} }, { type: 'text', text: 'After', style: 'color:red' }], { shows: ['After'] });
ui('children at the wrong place', [{ type: 'text', items: [{ type: 'kpi', label: 'Lost', value: 1 }], text: 'T' }, { type: 'button', label: 'B', items: [{ type: 'text', text: 'in' }] }, { type: 'kpis', items: [{ type: 'button', label: 'In kpis' }, 'text'] }, { type: 'tabs', items: ['a', 'b'] }, { type: 'list', items: { a: 1 } }]);
ui('ui as object', { ui: { type: 'card', title: 'One card', items: { type: 'text', text: 'Only child' } } }, { shows: ['One card', 'Only child'] });
ui('elements instead of ui', { title: 'T', components: [{ type: 'text', text: 'Hello' }] }, { expect: 'handled' });
ui('no ui', { title: 'T', state: {} }, { expect: 'error', allow: ['blank'] });
ui('nothing at all', [{ type: 'tabs' }, { type: 'network' }, {}], { shows: ['no content', 'without a type'] });
ui('type of the wrong type', [{ type: { a: 1 }, text: 'Still here' }, { type: ['card'], title: 'Me too' }], { shows: ['Still here', 'Me too'] });
ui('network with broken edges', [{ type: 'network', nodes: ['A', 'B', null], edges: [['A', 'B', 2], null, 'x', { from: 'A' }] }], { shows: ['A', 'B'], lacks: ['could not be shown'] });
ui('a bare list', [{ type: 'text', text: 'List root' }], { shows: ['List root'] });
add('ui', 'cut off json', 'ui', '{"title":"Cut","ui":[{"type":"text","text":"Kept"},{"type":"card","title":"Half","items":[{"type":"text","text":"in', { expect: 'handled' });
add('ui', 'comments and commas', 'ui', "{'title':'Loose', // note\n ui:[{type:'text',text:'Fine',},],}", { shows: ['Fine'] });
add('ui', 'two objects', 'ui', '{"ui":[{"type":"text","text":"First"}]}\n{"ui":[{"type":"text","text":"Second"}]}', { expect: 'handled' });
add('ui', 'prose around', 'ui', 'Here it is:\n{"ui":[{"type":"text","text":"Found"}]}\nHope it helps!', { shows: ['Found'] });

// Layout
let deep = { type: 'text', text: 'Bottom' };
for (let i = 0; i < 14; i += 1) deep = { type: ['card', 'col', 'row', 'grid'][i % 4], title: i % 4 ? undefined : `Level ${i}`, items: [deep] };
ui('14 levels deep', [deep], { shows: ['Bottom'] });
let abyss = { type: 'text', text: 'Bottom' };
for (let i = 0; i < 200; i += 1) abyss = { type: 'col', items: [abyss] };
ui('200 levels deep', [{ type: 'text', text: 'Top' }, abyss], { shows: ['Top'] });
ui('row of everything', [{ type: 'row', items: [{ type: 'title', text: 'Head' }, { type: 'badge', text: 'New' }, { type: 'button', label: 'Go' }, { type: 'slider', label: 'S', min: 0, max: 9 }, { type: 'kpi', label: 'K', value: 12 }, { type: 'chart', labels: ['a', 'b'], values: [1, 2] }, { type: 'table', columns: ['A', 'B'], rows: [[1, 2]] }] }]);
ui('grid 6 columns', [{ type: 'grid', columns: 6, items: nums(12, (i) => ({ type: 'card', title: `Card ${i}`, text: 'Some text here', value: 1234 })) }]);
ui('charts in a grid', [{ type: 'grid', columns: 2, items: ['bar', 'line', 'pie', 'radar'].map((kind) => ({ type: 'card', title: kind, items: [{ type: 'chart', kind, labels: ['One', 'Two', 'Three'], values: [3, 1, 2] }] })) }]);
ui('wide table in a card in a grid', [{ type: 'grid', columns: 3, items: [{ type: 'card', title: 'T', items: [{ type: 'table', columns: nums(8, (i) => `Col ${i}`), rows: [nums(8, (i) => `value ${i}`)] }] }, { type: 'card', title: 'B', text: LONG }, { type: 'card', title: 'C' }] }]);
ui('table cells hold components', [{ type: 'table', columns: ['Name', 'Do', 'Chart', { label: 'Obj', key: 'o' }], rows: [['A', { type: 'button', label: 'Go' }, { type: 'chart', labels: ['a'], values: [1] }, { x: 1 }], [{ type: 'slider', label: 'S', bind: 'z' }, { type: 'badge', text: 'x' }, null, [1, 2]]] }]);
ui('all panels in a card', [{ type: 'card', title: 'Outer', items: [{ type: 'layers', layers: ['A', 'B'] }, { type: 'rows', items: [{ label: 'a', value: 1 }] }, { type: 'split', items: [{ label: 'a', value: 1 }, { label: 'b', value: 2 }] }, { type: 'compare', options: [{ title: 'A' }, { title: 'B' }] }, { type: 'checklist', items: ['x'] }] }]);
ui('tabs with everything', [{ type: 'tabs', tabs: nums(14, (i) => ({ label: `Tab number ${i}`, items: [{ type: 'chart', labels: ['a'], values: [i] }] })) }]);
ui('300 components', [{ type: 'grid', columns: 4, items: nums(300, (i) => ({ type: 'card', title: `N ${i}`, items: [{ type: 'toggle', label: 'On', value: false }] })) }]);
ui('20 charts', nums(20, (i) => ({ type: 'chart', kind: ['bar', 'line', 'pie'][i % 3], title: `Chart ${i}`, labels: ['a', 'b'], values: [i, 2] })));
ui('mixed answer', { title: 'Report', state: { p: 2 }, ui: [{ type: 'text', text: MD }, { type: 'row', items: [{ type: 'photo', query: 'Colosseum' }, { type: 'col', items: [{ type: 'title', text: 'Colosseum' }, { type: 'text', text: LONG }] }] }, { type: 'kpis', items: [{ label: 'People', value: '{p}' }] }, { type: 'stepper', label: 'People', bind: 'p' }, { type: 'quote', text: 'Q', by: 'Someone' }, { type: 'code', code: `const x = "${LONG}";` }] });

// Controls
ui('slider odd ranges', [{ type: 'slider', label: 'Reversed', min: 10, max: 1, value: 5 }, { type: 'slider', label: 'Same', min: 3, max: 3 }, { type: 'slider', label: 'Text', min: 'a', max: 'b' }, { type: 'slider', label: 'Outside', min: 0, max: 5, value: 99 }, { type: 'slider', label: 'Zero step', min: 0, max: 5, step: 0 }, { type: 'slider', label: 'Tiny', min: 0, max: 0.001 }, { type: 'slider', label: 'Huge', min: 0, max: 1e12, unit: '€' }]);
ui('slider out of its range', { state: { v: 500 }, ui: [{ type: 'slider', label: 'V', bind: 'v', min: 0, max: 100, unit: '%' }] });
ui('stepper odd', [{ type: 'stepper', label: 'Text', min: 'x', value: 'two' }, { type: 'stepper', label: 'Reversed', min: 9, max: 1 }, { type: 'stepper', min: 0 }, { type: 'stepper', label: LONG, unit: LONG }]);
ui('select with no options', [{ type: 'select', label: 'S' }, { type: 'segmented', label: 'G', options: [] }, { type: 'select', label: 'Null options', options: [null, undefined, { label: 'x' }, {}, 0] }, { type: 'segmented', label: 'Null options', options: [null, { label: 'x' }, {}, 0] }]);
ui('value not in the options', { state: { c: 'purple' }, ui: [{ type: 'select', label: 'C', bind: 'c', options: ['red', 'blue'] }, { type: 'segmented', label: 'C', bind: 'c', options: ['red', 'blue'] }] });
ui('100 options', { state: { c: 'o1' }, ui: [{ type: 'segmented', label: 'C', bind: 'c', options: nums(100, (i) => `o${i}`) }, { type: 'select', label: 'C', bind: 'c', options: nums(100, (i) => `o${i}`) }] });
ui('duplicate options', { state: { c: 'a' }, ui: [{ type: 'segmented', label: 'C', bind: 'c', options: ['a', 'a', 'b'] }] });
ui('form', { state: { mail: '', n: 0 }, ui: [{ type: 'form', title: LONG, items: [{ type: 'input', kind: 'email', label: 'Mail', bind: 'mail', required: true }, { type: 'input', kind: 'number', label: 'N', bind: 'n', min: 3 }, { type: 'date', label: 'When' }, { type: 'textarea', label: 'Notes' }], submit: 'Send', do: 'n = n + 1' }] });
ui('date odd', { state: { d: 'tomorrow' }, ui: [{ type: 'date', label: 'D', bind: 'd' }, { type: 'text', text: '{formatDate(d)} {daysBetween(d, "x")} {addDays(d, 3)}' }] });

// Pictures, maps, drawings
ui('photos not found', [{ type: 'photo', query: 'Nothing like this' }, { type: 'mosaic', photos: ['A', 'B', 'C'], tags: [LONG] }, { type: 'photo', url: 'https://bad.example/x.png' }, { type: 'photo', url: 'http://x' }, { type: 'card', title: 'With photo', photo: 'Nope', text: 'Text' }], { shows: ['With photo'] });
ui('photos slow', [{ type: 'photo', query: 'Colosseum' }, { type: 'mosaic', photos: ['A place', 'B place'] }, { type: 'text', text: 'Shown at once' }], { net: 'slow', shows: ['Shown at once'] });
ui('photos found', [{ type: 'photo', query: 'Colosseum' }, { type: 'mosaic', photos: ['Roman Forum', 'Pantheon'] }, { type: 'compare', options: [{ title: 'A', photo: 'Colosseum' }, { title: 'B' }] }, { type: 'list', items: [{ title: 'With', photo: 'Pantheon', text: LONG }, { title: 'Without' }] }], { net: 'ok' });
ui('photos off', [{ type: 'photo', query: 'Colosseum' }, { type: 'map', markers: [{ label: 'A', lat: 41.9, lng: 12.5 }] }], { autoImages: false });
ui('map odd', [{ type: 'map', markers: [{ label: 'No place' }, { label: 'Text', lat: 'x', lng: 'y' }, { label: 'Far', lat: 999, lng: -999 }, null, 'Rome', { label: LONG, lat: 41.9, lng: 12.5, note: LONG }, { label: 'Same', lat: 41.9, lng: 12.5 }], route: 'fly' }], { allow: ['overlap'] });
ui('map across the world', [{ type: 'map', markers: [{ label: 'Fiji', lat: -17.7, lng: 178 }, { label: 'Samoa', lat: -13.8, lng: -172 }, { label: 'Pole', lat: 89.9, lng: 0 }], route: 'drive' }]);
ui('map with 80 places', [{ type: 'map', markers: nums(80, (i) => ({ label: `Place ${i}`, lat: 41 + (i % 9) / 50, lng: 12 + i / 100 })) }], { allow: ['overlap'] });
ui('svg odd', [{ type: 'svg', shapes: [{ type: 'rect', x: 'a' }, { type: 'blob' }, null, { type: 'path', d: 'M0 0 L nope' }, { type: 'circle', cx: 50, cy: 50, r: -5 }, { type: 'text', x: 10, y: 20, text: NASTY }, { type: 'g', items: [{ type: 'text', x: 1, y: 40, text: 'in g' }] }, { type: 'script', text: 'window.pwned=1' }] }], { quiet: true, allow: ['outside', 'clipped'] });
ui('inner html fails', [{ type: 'text', text: 'Beside' }, { type: 'html', code: '<p>Game</p><script>nope();</script>' }, { type: 'html', code: '<script>parent.document.body.remove(); top.location="https://x"</script>' }], { shows: ['Beside'], quiet: true });
ui('scene odd', [{ type: 'scene', shapes: [{ box: [0, 0] }, { circle: 'x' }, null, 5, { text: [0, 0], label: LONG }] }]);
ui('chess illegal', { state: { m: ['e4', 'e4', 'Zz9'] }, ui: [{ type: 'chess', bind: 'm', mode: 'free' }, { type: 'movelist', moves: '{m}' }, { type: 'evalbar', moves: '{m}' }, { type: 'chesssummary', moves: '{m}' }] });
ui('chess bad fen', [{ type: 'text', text: 'Beside' }, { type: 'chess', fen: 'not a fen', moves: [] }, { type: 'movelist', fen: 'bad', moves: ['e4'] }], { shows: ['Beside'], allow: ['part-failed'] });
ui('icons unknown', [{ type: 'icon', name: 'no-such-icon' }, { type: 'button', icon: 'nope' }, { type: 'button', icon: 'trash' }, { type: 'card', icon: 'constructor', title: 'C' }]);

// Figures and panels
ui('network odd', [{ type: 'network', nodes: [{ id: 'A', x: 0, y: 0 }, { id: 'A', x: 50, y: 50 }, { label: 'No id' }, 'Str', null], edges: [['A', 'A', 1], ['A'], ['Ghost', 'A', 3], null, { from: 'A' }], steps: [{ active: 'A', values: null }, null, 'text step', { path: ['A', 'Nowhere'], values: { A: null } }] }]);
ui('network same place', [{ type: 'network', nodes: [{ id: 'A', x: 10, y: 10 }, { id: 'B', x: 10, y: 10 }], edges: [['A', 'B', 1]] }], { shows: ['A', 'B'] });
ui('network 40 nodes', [{ type: 'network', nodes: nums(40, (i) => `N${i}`), edges: nums(39, (i) => [`N${i}`, `N${i + 1}`, i]) }], { allow: ['overlap'] });
ui('flow side with 7', [{ type: 'flow', direction: 'right', items: nums(7, (i) => ({ title: `Stage ${i}`, text: 'Words words', via: 'then' })) }]);
ui('flow side with long words', [{ type: 'flow', direction: 'right', items: [
  { title: '1. Uova e avannotti', text: 'Acqua dolce a terra · 10–14 mesi fino a 80–120 g', color: 'blue' },
  { title: '2. Smoltificazione', text: 'Luce controllata per preparare i reni al sale', color: 'cyan', via: 'trasferimento' },
  { title: '3. Gabbie in mare', text: 'Reti circolari fino a 160 m di circonferenza · 14–22 mesi', color: 'teal', via: 'navi cisterna' },
  { title: '4. Raccolta', text: 'Peso 4–6 kg · raffreddamento rapido e filettatura', color: 'green' }
] }]);
ui('plain formulas', [
  { type: 'grid', columns: 2, items: [{ type: 'box', title: 'Marginal Utility v_s(x_s)', value: "U'_s(x_s)", text: 'Extra satisfaction from 1 more unit of bandwidth (local to source s).', color: 'blue' }, { type: 'box', title: 'Path Price q_s', value: '∑ f_l(y_l)', text: 'Total congestion toll summed over every link l on route R_s.', color: 'amber' }] },
  { type: 'flow', direction: 'right', items: [{ title: 'Hard Constraint', text: '∑ x_s ≤ α·c_l (needs global coordinator)', color: 'red' }, { title: 'Penalty Function', text: 'B_l(y) rises sharply near capacity', color: 'amber', via: 'relax' }, { title: 'Concave Objective', text: 'W(x) = Utility − Congestion Cost', color: 'green', via: 'unique x*' }] },
  { type: 'flow', direction: 'right', items: [{ title: '1. Source s', text: 'Sends at rate x_s(t) along R_s', color: 'blue' }, { title: '2. Links l', text: 'Measure load y_l, apply price p_l = f_l(y_l)', color: 'amber', via: 'data' }, { title: '3. Path Feedback', text: 'Aggregates q_s = ∑ p_l via ACKs/ECN', color: 'red', via: 'marks' }, { title: '4. Update Rule', text: 'dx_s/dt = k_s (v_s − q_s)', color: 'green', via: 'q_s' }] },
  { type: 'row', items: [{ type: 'badge', text: 'x_s', color: 'blue' }, { type: 'button', label: 'Raise x_s', do: 'reset()' }, { type: 'text', text: '**x_s^2** in `x_s` and file_name' }] },
  { type: 'flow', direction: 'right', items: [{ title: '1. Relax Objective', text: 'W(x) = ΣU_s − ΣB_l', color: 'blue' }, { title: '2. Equilibrium', text: 'v_s(x*) = q_s(x*)', color: 'amber', via: '∇W = 0' }, { title: '3. Control Loop', text: 'ẋ_s = k_s(v_s − q_s)', color: 'green', via: 'primal ascent' }, { title: '4. Stability', text: 'V̇(x) < 0', color: 'purple', via: 'Lyapunov' }] },
  { type: 'text', text: 'x_{ij}^2 · e^{-kt} · ∫_0^1 f(x) dx · ∑_{l∈R_s} p_l · max_x U_s · y_l/c_l · *italic* · a*b*c' }
], { lacks: ['ẋ_', 'x_{', '∑_', 'v_s', "U'_s", 'f_l', 'R_s', 'c_l', 'B_l', 'q_s', 'dx_s'], shows: ['file_name', '(x*)', 'a*b*c'] });
ui('flow signs', [
  { type: 'flow', direction: 'right', items: [{ title: 'Σ U_s(x_s)', text: 'Quanto guadagnano gli utenti andando veloci', color: 'green' }, { title: '−', text: 'sottrai', color: 'gray' }, { title: 'Σ B_l(carico)', text: 'Quanto soffrono i link per il traffico', color: 'red' }, { title: 'W(x)', text: 'Più è alto, meglio funziona la rete', color: 'blue', via: 'risultato' }] },
  { type: 'flow', direction: 'right', items: ['a', { text: 'b', sign: '+' }, { text: 'c', sign: '=' }] },
  { type: 'flow', direction: 'right', sign: 'vs', items: ['Treno', 'Aereo'] },
  { type: 'flow', sign: '⇒', items: ['Su', 'Giù'] },
  { type: 'flow', direction: 'right', items: ['+', 'x', '-', '-', 'y', { type: 'arrow', text: 'poi' }, 'z', '='] }
], { shows: ['sottrai', 'risultato', 'vs', 'poi'] });
ui('flow side short', [{ type: 'flow', direction: 'right', items: [{ title: 'Uova', text: 'Acqua dolce' }, { title: 'Gabbie', text: 'In mare', via: 'navi' }, { title: 'Raccolta', text: '4–6 kg' }] }, { type: 'flow', direction: 'left', items: ['A1', 'A2', 'A3', 'A4'] }, { type: 'flow', direction: 'right', items: ['x', WORD] }]);
ui('lanes odd', [{ type: 'lanes', rows: [{ label: LONG, items: nums(16, (i) => `C${i}`) }, { label: 'B', items: [{ text: 'wide', span: 99 }] }, { items: [] }, null, { label: 'C', items: ['', { span: 3 }, 'x'] }] }]);
ui('compare 7', [{ type: 'compare', title: 'T', options: nums(7, (i) => ({ title: `Option ${i} ${i % 2 ? WORD : ''}`, best: i < 3, pros: [LONG, 'b'], cons: 'one; two', value: 1000 * i })) }]);
ui('split odd', [{ type: 'split', label: 'Zero', items: [{ label: 'a', value: 0 }, { label: 'b', value: 0 }] }, { type: 'split', label: 'Neg', items: [{ label: 'a', value: -5 }, { label: 'b', value: 10 }, { label: 'c', value: 'lots' }] }, { type: 'split', label: 'Many', items: nums(20, (i) => ({ label: `Part ${i}`, value: i })) }]);
ui('layers flight search', [{ type: 'layers', layers: [
  { title: 'Utente', text: 'Cerca rotta e date', color: 'blue' },
  { title: 'Motore Skyscanner', text: 'Aggrega, deduplica e ordina i prezzi', via: 'Richiesta HTTPS' },
  { items: [{ title: 'API dirette compagnie', text: 'Vettori low-cost e standard NDC' }, { title: 'GDS', text: 'Amadeus, Sabre, Travelport' }, { title: 'OTA', text: 'Expedia, Lastminute, eDreams' }] },
  { boxed: true, items: [{ title: 'Browse Cache', text: 'Dati da ricerche recenti' }, { title: 'Live Polling', text: 'Chiamate parallele in tempo reale' }] }
] }]);
ui('layers odd', [{ type: 'layers', layers: [null, 'Text', { items: [null, { detail: 'only detail' }, 'x'] }, { type: 'arrow' }, { type: 'divider' }, {}, { title: LONG, detail: LONG }, { items: nums(11, (i) => ({ title: `Service ${i} ${i === 4 ? WORD : ''}` })) }] }]);
ui('explore odd', [{ type: 'explore', parts: [{ name: 'Empty' }, { shapes: [{ type: 'path', d: 'bad' }] }, { name: LONG, move: 'x', shapes: [{ type: 'circle', cx: 9, cy: 9, r: 4 }] }] }], { quiet: true });

// ---------- a formula in every text ----------
// Every case above written as JSON runs again with a formula after each human text: none may stay
// as typed, in any format or component. A new format is covered as soon as it has a case.
const CANARY = ' Z_{k1,k2} N^(5/2)';
const TEXT_KEY = /^(?:title|subtitle|label|labels|desc|description|text|note|notes|explanation|question|q|options|front|back|columns|rows|items|steps|ingredients|tips|info|sub|caption|unit|placeholder|badge|value)$/;
const withCanary = (v, key) => {
  if (typeof v === 'string') return TEXT_KEY.test(key) && /^[^{}$<>=]*[A-Za-z]{3}[^{}$<>=]*$/.test(v) && v.includes(' ') ? v + CANARY : v;
  if (Array.isArray(v)) return v.map((x) => withCanary(x, key));
  if (v && v.type === 'code') return v; // code stays as written
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /^(?:state|computed|do|code|array|vars|pointers)$/.test(k) ? x : withCanary(x, k)]));
  return v;
};
cases.filter((c) => c.expect === 'ok' && !c.shows).forEach((c) => {
  let spec;
  try { spec = JSON.parse(c.code); } catch { return; }
  const code = JSON.stringify(withCanary(spec, ''));
  if (code.includes(CANARY)) cases.push(Object.assign({}, c, { id: `canary/${c.id}`, group: 'canary', code, lacks: ['Z_{', 'N^('] }));
});

export { cases, LONG, WORD, NASTY };
