// Regression tests built from real Gemini output (all labelled "Code snippet").
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const P = require('../src/shared/protocol.js');
const S = P.DEFAULT_SETTINGS;

test('Mermaid flowchart in a "Code snippet" block is detected', () => {
  const code = 'flowchart LR\n    subgraph Light["Light reactions"]\n        H2O --> O2\n    end';
  assert.deepEqual(P.classifyCodeBlock('Code', code, S), { format: 'mermaid', mode: 'auto-render' });
  assert.equal(P.classifyCodeBlock('Code', 'sequenceDiagram\n  A->>B: hi', S).format, 'mermaid');
  assert.equal(P.classifyCodeBlock('Code', 'graph is a word in this sentence', S).mode, 'ignore');
});

test('Markdown pipe table in a "Code snippet" block becomes a table widget', () => {
  const md = '| Pathway | Enzyme | Loss (%) |\n| :--- | :--- | :--- |\n| **C3** | RuBisCO | 25 |\n| **C4** | PEP carboxylase | 2 |';
  assert.deepEqual(P.classifyCodeBlock('Code', md, S), { format: 'table', mode: 'auto-render' });
  const res = P.parseTableSpec(md);
  assert.ok(res.ok);
  assert.deepEqual(res.spec.columns, ['Pathway', 'Enzyme', 'Loss (%)']);
  assert.deepEqual(res.spec.rows[0], ['C3', 'RuBisCO', '25']);
});

test('quiz: index-based true/false and short answers given as options + index', () => {
  const quiz = [
    { type: 'mcq', q: 'Where?', options: ['Stroma', 'Thylakoid'], answer: 1 },
    { type: 'truefalse', q: 'Is it?', answer: 1, options: ['True', 'False'] },
    { type: 'short', q: 'Enzyme?', answer: 0, options: ['RuBisCO', 'rubisco'] }
  ];
  const res = P.parseQuizSpec(JSON.stringify(quiz));
  assert.ok(res.ok, res.error);
  assert.equal(res.spec.questions[1].answer, 1); // "False"
  assert.equal(res.spec.questions[2].answer, 'RuBisCO');
  assert.ok(res.spec.questions[2].accept.includes('rubisco'));
  assert.ok(!res.spec.questions[2].accept.includes('0'));
});

test('quiz: string true/false, MCQ answer as option text, and type aliases', () => {
  const quiz = [
    { type: 'true_false', q: 'A?', answer: 'False' },
    { type: 'multiple-choice', q: 'B?', options: ['x', 'y'], answer: 'y' }
  ];
  const res = P.parseQuizSpec(JSON.stringify(quiz));
  assert.ok(res.ok, res.error);
  assert.equal(res.spec.questions[0].answer, 1);
  assert.equal(res.spec.questions[1].answer, 1);
});

// ---- Lenient JSON + key aliases ----
const L = require('../src/shared/lenient-json.js');

test('loose JSON: fences, trailing commas, comments, smart/single quotes, bare keys, Python literals', () => {
  const messy = "```json\n{\n  // a comment\n  type: 'bar',\n  “title”: “Sales”,\n  ok: True,\n  none: None,\n  datasets: [{label: 'A', data: [1, 2,],},],\n}\n```";
  const v = L.parseLooseJson(messy);
  assert.equal(v.type, 'bar');
  assert.equal(v.title, 'Sales');
  assert.equal(v.ok, true);
  assert.equal(v.none, null);
  assert.deepEqual(v.datasets[0].data, [1, 2]);
});

test('loose JSON: prose around the payload and a leading language line', () => {
  assert.deepEqual(L.parseLooseJson('Here is the quiz:\n[{"q":"x","answer":true}]\nGood luck!'), [{ q: 'x', answer: true }]);
  assert.deepEqual(L.parseLooseJson('json\n{"a": 1}'), { a: 1 });
  assert.equal(L.parseLooseJson("{'it\\'s': 'fine'}")["it's"], 'fine');
});

test('quiz aliases: question/choices/correctAnswer, letter answers, option objects, wrapper key', () => {
  const quiz = { quiz: { questions: [
    { question: 'Pick B', choices: ['a', 'b', 'c'], correctAnswer: 'B', rationale: 'because' },
    { prompt: 'Which?', options: [{ text: 'x' }, { text: 'y', correct: true }] },
    { Question: 'Sky is blue', type: 'True/False', correct: 'True' },
    { question: 'Both', choices: ['p', 'q', 'r'], correct: [0, 2] }
  ] } };
  const res = P.parseQuizSpec(JSON.stringify(quiz));
  assert.ok(res.ok, res.error);
  const [a, b, c, d] = res.spec.questions;
  assert.equal(a.answer, 1);
  assert.equal(a.explanation, 'because');
  assert.deepEqual(b.options, ['x', 'y']);
  assert.equal(b.answer, 1);
  assert.equal(c.kind, 'truefalse');
  assert.equal(c.answer, 0);
  assert.equal(d.kind, 'multi');
  assert.deepEqual(d.answers, [0, 2]);
});

test('flashcards aliases: term/definition, {term: definition} map, [front, back] pairs', () => {
  assert.equal(P.parseFlashcards(JSON.stringify([{ term: 'ATP', definition: 'energy' }])).cards[0].back, 'energy');
  assert.equal(P.parseFlashcards(JSON.stringify({ ATP: 'energy', NADPH: 'reducer' })).cards.length, 2);
  assert.equal(P.parseFlashcards(JSON.stringify({ cards: [['Q1', 'A1']] })).cards[0].front, 'Q1');
});

test('chart aliases: series/values, flat data, [{label, value}] points, {A: n} map, type aliases, "45%" numbers', () => {
  const series = P.parseChartSpec(JSON.stringify({ type: 'column', categories: ['a', 'b'], series: [{ name: 'S', values: ['45%', '1,200'] }] }));
  assert.ok(series.ok, series.error);
  assert.equal(series.spec.type, 'bar');
  assert.deepEqual(series.spec.datasets[0].data, [45, 1200]);
  assert.deepEqual(series.spec.labels, ['a', 'b']);
  const points = P.parseChartSpec(JSON.stringify({ type: 'donut', data: [{ label: 'x', value: 3 }, { label: 'y', value: 5 }] }));
  assert.ok(points.ok, points.error);
  assert.equal(points.spec.type, 'doughnut');
  assert.deepEqual(points.spec.labels, ['x', 'y']);
  const map = P.parseChartSpec(JSON.stringify({ type: 'pie', data: { A: 10, B: 20 } }));
  assert.ok(map.ok, map.error);
  assert.deepEqual(map.spec.datasets[0].data, [10, 20]);
});

test('table aliases: headers + row objects, header row inside rows', () => {
  const objs = P.parseTableSpec(JSON.stringify({ title: 't', rows: [{ Plant: 'C3', Loss: 25 }, { Plant: 'C4', Loss: 2 }] }));
  assert.ok(objs.ok, objs.error);
  assert.deepEqual(objs.spec.columns, ['Plant', 'Loss']);
  assert.deepEqual(objs.spec.rows[1], ['C4', '2']);
  const hdr = P.parseTableSpec(JSON.stringify({ headers: [{ label: 'A' }, { label: 'B' }], data: [[1, 2]] }));
  assert.deepEqual(hdr.spec.columns, ['A', 'B']);
});

test('flow, metrics and graph aliases', () => {
  const flow = P.parseFlowSpec(JSON.stringify({ stages: [{ name: 'Start', description: 'go' }, { repeat: 'x3', substeps: ['a', 'b'] }] }));
  assert.ok(flow.ok, flow.error);
  assert.equal(flow.spec.steps[0].title, 'Start');
  assert.equal(flow.spec.steps[1].kind, 'loop');
  const metrics = P.parseMetricsSpec(JSON.stringify({ stats: [{ name: 'Yield', value: 42 }], progress: [{ name: 'Done', percent: '72%' }] }));
  assert.ok(metrics.ok, metrics.error);
  assert.equal(metrics.spec.kpis[0].label, 'Yield');
  assert.equal(metrics.spec.bars[0].value, 72);
  assert.equal(metrics.spec.bars[0].max, 100, 'percent-like values without max scale to 100');
  const graph = P.parseGraphSpec(JSON.stringify({ nodes: ['A', 'B'], links: [{ from: 'A', to: 'B' }] }));
  assert.ok(graph.ok, graph.error);
  assert.equal(graph.spec.edges[0].source, 'A');
});

test('classifier recognises aliased near-JSON in "Code snippet" blocks', () => {
  const cases = {
    quiz: "[{question: 'x?', choices: ['a','b'], correctAnswer: 'A'},]",
    flashcards: '[{"term":"ATP","definition":"energy"}]',
    chart: '{"type":"line","series":[{"name":"s","values":[1,2]}]}',
    table: '{"headers":["a","b"],"rows":[[1,2]]}',
    metrics: '{"stats":[{"name":"k","value":1}]}',
    graph: '{"nodes":["A","B"],"links":[["A","B"]]}'
  };
  for (const [format, code] of Object.entries(cases)) {
    assert.equal(P.classifyCodeBlock('Code', code, S).format, format, code);
  }
  assert.equal(P.classifyCodeBlock('Code', 'const x = { a: 1 };', S).mode, 'ignore');
});

// ---- Plain-text fallbacks (real Gemini output from the notebook test) ----
const GEMINI_FLOW = 'load (campaigns.csv, 200 rows)\n  -> clean (none performed; negative visits/sales left intact)\n  -> transform (none performed; no grouping/encoding/scaling)\n  -> model/plots (summary stats, Pearson corr, scatter plot, regional mean bar chart)\n  -> results (naive recommendation to double ad spend)\n';
const GEMINI_QUIZ = 'Q1: Why is "ad spend correlates strongly with sales (r = 0.908), so we should double the budget" a risky conclusion?\nA) Correlation does not prove causation.\nB) A correlation of 0.908 means zero relationship.\nC) Pearson correlation cannot be computed on 200 rows.\nAnswer: A\n\nQ2: What data-quality anomaly appears in both tables?\nA) Missing values in every column.\nB) Negative values in visits and sales.\nAnswer: B\nExplanation: min visits is -64.\n\nQ3: Correlation proves causation.\nAnswer: False';

test('text pipeline with arrows becomes a flow widget', () => {
  assert.equal(P.classifyCodeBlock('Code', GEMINI_FLOW, S).format, 'flow');
  const res = P.parseFlowSpec(GEMINI_FLOW);
  assert.ok(res.ok, res.error);
  assert.equal(res.spec.steps.length, 5);
  assert.deepEqual(res.spec.steps[0], { kind: 'step', title: 'Load', desc: 'campaigns.csv, 200 rows' });
  assert.equal(P.parseFlowSpec('a → b → c').spec.steps.length, 3);
});

test('code with -> is not mistaken for a pipeline', () => {
  assert.equal(P.classifyCodeBlock('Code', 'auto x = p->next;\nwhile (x) { x = x->next; }\nreturn x->val;', S).mode, 'ignore');
  assert.equal(P.classifyCodeBlock('Code', 'fn main() -> i32 {\n    0\n}', S).mode, 'ignore');
});

test('text quiz (Q1 / A) / Answer:) becomes an interactive quiz', () => {
  assert.equal(P.classifyCodeBlock('Code', GEMINI_QUIZ, S).format, 'quiz');
  const res = P.parseQuizSpec(GEMINI_QUIZ);
  assert.ok(res.ok, res.error);
  const [q1, q2, q3] = res.spec.questions;
  assert.equal(q1.kind, 'mcq');
  assert.equal(q1.answer, 0);
  assert.equal(q1.options.length, 3);
  assert.equal(q2.answer, 1);
  assert.equal(q2.explanation, 'min visits is -64.');
  assert.equal(q3.kind, 'truefalse');
  assert.equal(q3.answer, 1);
});

test('numbered lists without answers are not quizzes', () => {
  assert.equal(P.classifyCodeBlock('Code', '1. Install deps\n2. Run the tests\n3. Deploy', S).mode, 'ignore');
});

// ---- Cases collected from real chats (GTFS / Torino notebook pages) ----

test('flow JSON steps written as "1. Title: description" are split into title + description', () => {
  const flow = JSON.stringify({ title: 'GTFS Data Lifecycle', steps: [
    '1. Agency Export: Transit operator compiles static timetables, stops, and fares into a gtfs.zip archive',
    '2. Ingestion & Validation: Consumer parses CSVs, checks relational IDs',
    'Step 3 — Publication — feed is published to trip planners',
    'Load libraries, configure paths, and set constants (Rome timezone, 7–20h daytime window)',
    'Plain step without description'
  ] });
  const res = P.parseFlowSpec(flow);
  assert.ok(res.ok, res.error);
  const [a, b, c, d, e] = res.spec.steps;
  assert.deepEqual(a, { kind: 'step', title: 'Agency Export', desc: 'Transit operator compiles static timetables, stops, and fares into a gtfs.zip archive' });
  assert.equal(b.title, 'Ingestion & Validation');
  assert.equal(c.title, 'Publication');
  assert.equal(d.title, 'Load libraries, configure paths, and set constants');
  assert.equal(d.desc, 'Rome timezone, 7–20h daytime window');
  assert.equal(e.title, 'Plain step without description');
});

test('mermaid gantt in a "Code snippet" block is detected', () => {
  const g = 'gantt\n  dateFormat YYYY-MM-DD\n  section Design\n  Spec :a1, 2026-01-01, 10d';
  assert.equal(P.classifyCodeBlock('Code', g, S).format, 'mermaid');
});

test('travel and recipe aliases in Italian/English are normalized', () => {
  const travel = P.parseTravelSpec(JSON.stringify({
    viaggio: {
      destinazione: 'Giappone',
      giorni: [{ giorno: 1, tema: 'Arrivo', tappe: [{ ora: '15:00', attivita: 'Check-in', tipo: 'stay', zona: 'Shinjuku' }] }],
      bagaglio: ['Passaporto']
    }
  }));
  assert.ok(travel.ok, travel.error);
  assert.equal(travel.spec.destination, 'Giappone');
  assert.equal(travel.spec.days[0].items[0].location, 'Shinjuku');
  assert.deepEqual(travel.spec.checklist, ['Passaporto']);

  const recipe = P.parseRecipeSpec(JSON.stringify({
    ricetta: {
      titolo: 'Tiramisu',
      porzioni: 6,
      ingredienti: [{ nome: 'Mascarpone', quantita: 500, unita: 'g' }],
      procedimento: [{ descrizione: 'Monta i tuorli', minuti: 5 }]
    }
  }));
  assert.ok(recipe.ok, recipe.error);
  assert.equal(recipe.spec.title, 'Tiramisu');
  assert.equal(recipe.spec.servings, 6);
  assert.equal(recipe.spec.steps[0].timerSec, 300);
});

test('Mermaid xychart-beta and pie become chart widgets, not Mermaid diagrams', () => {
  const xy = [
    'xychart-beta',
    '    title "Population of the 5 Most Populous Countries (2023)"',
    '    x-axis ["India", "China", "United States", "Indonesia", "Pakistan"]',
    '    y-axis "Population (Millions)" 0 --> 1500',
    '    bar [1428, 1425, 340, 277, 240]'
  ].join('\n');
  for (const lang of ['mermaid', 'Code', 'Roboconf']) {
    assert.deepEqual(P.classifyCodeBlock(lang, xy, S), { format: 'chart', mode: 'auto-render' }, lang);
  }
  assert.equal(P.looksLikeStreamingInteractiveBlock('mermaid', xy), 'chart');
  const res = P.parseChartSpec(xy);
  assert.ok(res.ok, res.error);
  assert.equal(res.spec.type, 'bar');
  assert.equal(res.spec.title, 'Population of the 5 Most Populous Countries (2023)');
  assert.deepEqual(res.spec.labels, ['India', 'China', 'United States', 'Indonesia', 'Pakistan']);
  assert.deepEqual(res.spec.datasets, [{ label: 'Population (Millions)', data: [1428, 1425, 340, 277, 240], color: '' }]);

  const mixed = P.parseChartSpec('xychart-beta\n x-axis [Q1, "Q2, late", Q3]\n y-axis "EUR" 0 --> 9\n bar [1, 2, 3]\n line [2, 3, 4]');
  assert.ok(mixed.ok, mixed.error);
  assert.deepEqual(mixed.spec.labels, ['Q1', 'Q2, late', 'Q3']);
  assert.equal(mixed.spec.datasets.length, 2);
  assert.equal(mixed.spec.subtitle, 'EUR');
  assert.equal(P.parseChartSpec('xychart-beta\n line [3, 1, 2]').spec.type, 'line');

  const pie = 'pie title Energy mix\n    "Solar" : 42.5\n    "Wind" : 30\n    Hydro : 27.5';
  assert.equal(P.classifyCodeBlock('mermaid', pie, S).format, 'chart');
  const pieRes = P.parseChartSpec(pie);
  assert.ok(pieRes.ok, pieRes.error);
  assert.equal(pieRes.spec.type, 'pie');
  assert.deepEqual(pieRes.spec.labels, ['Solar', 'Wind', 'Hydro']);
  assert.deepEqual(pieRes.spec.datasets[0].data, [42.5, 30, 27.5]);

  // Other Mermaid diagrams are unchanged.
  assert.equal(P.classifyCodeBlock('mermaid', 'flowchart LR\n A --> B', S).format, 'mermaid');
  assert.equal(P.classifyCodeBlock('mermaid', 'gantt\n title Plan', S).format, 'mermaid');
});

test('ASCII art drawn with "|" (a floor plan) is not guessed as a table while it streams', () => {
  const floorPlan = [
    '+-----------------------------------+-----------------------------------+',
    '|         BALCONY (Street)          |        BALCONY (Courtyard)        |',
    '+----------------[ ]----------------+----------------[ ]----------------+',
    '|                                   |                 |   Kitchenette   |',
    '|            BEDROOM 1              |  Dining Table   |  (Sink / Stove) |',
    '|                                   |                 |   Closet        |',
    '|                                   |           HALLWAY                 |'
  ].join('\n');
  for (const lang of ['text', 'plaintext', '', 'Code snippet']) {
    assert.equal(P.looksLikeStreamingInteractiveBlock(lang, floorPlan), null, lang);
    assert.equal(P.classifyCodeBlock(lang, floorPlan, S).mode, 'ignore', lang);
  }
  // Without the "+---+" border lines it is still not a Markdown table (no |---| separator).
  const boxes = floorPlan.split('\n').filter((l) => l.startsWith('|')).join('\n');
  assert.equal(P.looksLikeStreamingInteractiveBlock('text', boxes), null);
  // A real Markdown table is still recognised as soon as its separator row arrives.
  assert.equal(P.looksLikeStreamingInteractiveBlock('text', '| City | Pop |\n| --- | :---: |\n| Rome'), 'table');
});

test('Markdown table with <br> and blank lines inside cells is reconstructed', () => {
  const broken = [
    '| Materia / Prova | Finestra di studio | Giorni sul Gantt | Note operative |',
    '| --- | --- | --- | --- |',
    '| **Operational Research (`01QWTWY`)**<br>',
    '',
    '<br>*(Esame `15/01/2027`)* | `02/12–15/12` | **25 giorni** | Avvio a dicembre |',
    '| **Smart Grids (`01QWVWY`)**<br>',
    '',
    '<br>*(Esame `29/01/2027`)* | `21/01–28/01` | **8 giorni** | Recupero post-orale |'
  ].join('\n');

  assert.equal(P.classifyCodeBlock('markdown', broken, S).format, 'table');
  const parsed = P.parseTableSpec(broken);
  assert.ok(parsed.ok, parsed.error);
  assert.deepEqual(parsed.spec.columns, ['Materia / Prova', 'Finestra di studio', 'Giorni sul Gantt', 'Note operative']);
  assert.equal(parsed.spec.rows.length, 2);
  assert.equal(parsed.spec.rows[0][0], 'Operational Research (01QWTWY) (Esame 15/01/2027)');
  assert.equal(parsed.spec.rows[1][2], '8 giorni');
});

test('ui block with strings added together, as in JavaScript, is still read', () => {
  const res = P.parseUiSpec('{"title":"Bill","state":{"tip":10},"ui":[{"type":"kpis","items":[{"label":"Tip (" + "{tip}%)","value":"{tip}"},{"label":"a + b","value":1}]}]}');
  assert.ok(res.ok, res.error);
  assert.deepEqual(res.spec.ui[0].items.map((x) => x.label), ['Tip ({tip}%)', 'a + b']);
});

test('a number with both a change and a note keeps the two', () => {
  const res = P.parseMetricsSpec('{"kpis":[{"label":"Sales","value":12,"change":"+8%","sub":"vs May"},{"label":"Cost","value":3,"note":"per unit"}]}');
  assert.ok(res.ok, res.error);
  assert.deepEqual(res.spec.kpis.map((k) => k.sub), ['+8% · vs May', 'per unit']);
});

test('brackets Gemini forgot or added in a deep list are repaired', () => {
  // Seen in a real reply: the last "]}" is missing.
  const cut = '{"ui":[{"type":"layers","layers":[{"title":"Search (the heart)","text":"it\'s 1,102 lines"},{"boxed":true,"items":[{"title":"Config"},{"title":"External"}]}]}';
  const whole = JSON.parse(`${cut}]}`);
  assert.deepEqual(L.parseLooseJson(cut), whole);
  assert.equal(P.classifyCodeBlock('ui', cut, S).format, 'ui');
  assert.equal(P.parseUiSpec(cut).spec.ui[0].layers.length, 2);
  // Forgotten in the middle, or one too many.
  assert.deepEqual(L.parseLooseJson('{"ui":[{"type":"list","items":["a","b"}],"title":"T"}'), { ui: [{ type: 'list', items: ['a', 'b'] }], title: 'T' });
  assert.deepEqual(L.parseLooseJson('{"ui":[{"type":"text"}},{"type":"divider"}]}'), { ui: [{ type: 'text' }, { type: 'divider' }] });
  assert.equal(L.isWholeJson(cut), false);
  assert.equal(L.isWholeJson(`${cut}]}`), true);
});

test('a styled piece of page without the gemini-ui line is still a widget', () => {
  // Seen in a real reply: a profile preview, all inline styles, no <!-- gemini-ui --> and no doctype.
  const code = '<div style="max-width: 800px; padding: 20px; background: #0d1117;">\n  <div style="display: flex;">\n    <span style="color: #58a6ff;">Preview</span>\n  </div>\n  <!-- Dark -->\n  <div style="display: grid;"><img src="id-1-image.jpg" alt="Avatar"></div>\n</div>';
  for (const lang of ['html', 'Code snippet', 'Snippet di codice', 'Roboconf', '']) {
    assert.deepEqual(P.classifyCodeBlock(lang, code, S), { format: 'html', mode: 'auto-render' }, lang);
  }
  assert.equal(P.classifyCodeBlock('html', code, { ...S, autoRender: false }).mode, 'manual-button');
  // Code to copy stays code: another language, a template, a small example.
  assert.equal(P.classifyCodeBlock('vue', code, S).mode, 'ignore');
  assert.equal(P.classifyCodeBlock('html', code.replace('Preview', '{{ name }}'), S).mode, 'manual-button');
  assert.equal(P.classifyCodeBlock('html', '<div style="color:red">hello</div>', S).mode, 'manual-button');
});

test('quotes left bare inside a string are read as text', () => {
  // Seen in a real reply: "verifica che compaia `"Connected to GitHub as [username]"` e incolla".
  const code = '{"ui":[{"type":"steps","items":[{"title":"Install","badge":"Step 1","text":"Open `github.com/apps`, then allow it."},{"title":"Import","badge":"Step 2","text":"Check that `"Connected to GitHub as [username]"` appears and paste the link."}]}]}';
  for (const lang of ['ui', 'Code snippet', 'json']) {
    assert.deepEqual(P.classifyCodeBlock(lang, code, S), { format: 'ui', mode: 'auto-render' }, lang);
  }
  const { items } = P.parseUiSpec(code).spec.ui[0];
  assert.equal(items.length, 2);
  assert.equal(items[1].text, 'Check that `"Connected to GitHub as [username]"` appears and paste the link.');
  // While it streams, no part of it counts as whole.
  for (let i = 1; i < code.length; i += 1) assert.equal(L.isWholeJson(code.slice(0, i)), false, code.slice(0, i));
  // Before a comma, a colon, a bracket, at either end, in an expression, with other mistakes.
  const same = (text, value) => assert.deepEqual(L.parseLooseJson(text), value, text);
  same('{"a":"say "hi", then go","b":1}', { a: 'say "hi", then go', b: 1 });
  same('{"a":"the "title": a word"}', { a: 'the "title": a word' });
  same('{"a":""Yes" or "no"","b":["x "y" z"]}', { a: '"Yes" or "no"', b: ['x "y" z'] });
  same('{"a":"{p["name"]} and {format(t, "€")}"}', { a: '{p["name"]} and {format(t, "€")}' });
  same('{"a":"press “OK” now",}', { a: 'press "OK" now' });
  same('{"ui":[{"text":"press "OK" now"}]', { ui: [{ text: 'press "OK" now' }] });
});
