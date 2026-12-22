import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import protocol from '../src/shared/protocol.js';

const {
  CHANNEL,
  MESSAGE_TYPES,
  DEFAULT_SETTINGS,
  FONT_PRESETS,
  COLOR_PALETTES,
  isAllowedHostOrigin,
  clampHeight,
  createMessage,
  validateMessage,
  classifyCodeBlock,
  parseFlashcards,
  parseChartSpec,
  parseGraphSpec,
  parseTableSpec,
  parseFlowSpec,
  parseMetricsSpec,
  parseQuizSpec,
  parsePlotSpec,
  parseTraceSpec,
  parseTravelSpec,
  parseRecipeSpec,
  looksLikeStreamingInteractiveBlock,
  resolveAutoPromptDirective
} = protocol;

test('classifyCodeBlock: regular html snippet gets manual-button, not auto-render', () => {
  const res = classifyCodeBlock('html', '<div>hello</div>', DEFAULT_SETTINGS);
  assert.deepEqual(res, { format: 'html', mode: 'manual-button' });
});

test('classifyCodeBlock: html with <!-- gemini-ui --> sentinel auto-renders', () => {
  const res = classifyCodeBlock(
    'html',
    '<!-- gemini-ui -->\n<div class="card">Hello</div>',
    DEFAULT_SETTINGS
  );
  assert.deepEqual(res, { format: 'html', mode: 'auto-render' });
});

test('classifyCodeBlock: html with <!DOCTYPE html> in first 5 lines auto-renders', () => {
  const res = classifyCodeBlock(
    'html',
    '<!DOCTYPE html>\n<html><body>Hi</body></html>',
    DEFAULT_SETTINGS
  );
  assert.deepEqual(res, { format: 'html', mode: 'auto-render' });
});

test('classifyCodeBlock: gemini-ui, markmap, flashcards, and mermaid follow settings', () => {
  assert.deepEqual(classifyCodeBlock('gemini-ui', '<div>x</div>', DEFAULT_SETTINGS), {
    format: 'html',
    mode: 'auto-render'
  });
  assert.deepEqual(classifyCodeBlock('markmap', '- Root\n  - Child', DEFAULT_SETTINGS), {
    format: 'markmap',
    mode: 'auto-render'
  });
  assert.deepEqual(classifyCodeBlock('flashcards', '[{"front":"Q","back":"A"}]', DEFAULT_SETTINGS), {
    format: 'flashcards',
    mode: 'auto-render'
  });
  assert.deepEqual(classifyCodeBlock('mermaid', 'graph TD; A-->B;', DEFAULT_SETTINGS), {
    format: 'mermaid',
    mode: 'auto-render'
  });
  assert.deepEqual(
    classifyCodeBlock('mermaid', 'graph TD; A-->B;', {
      ...DEFAULT_SETTINGS,
      autoRenderMermaid: false
    }),
    {
      format: 'mermaid',
      mode: 'manual-button'
    }
  );
  assert.deepEqual(classifyCodeBlock('svg', '<svg></svg>', DEFAULT_SETTINGS), {
    format: 'svg',
    mode: 'manual-button'
  });
  assert.deepEqual(classifyCodeBlock('python', 'print(1)', DEFAULT_SETTINGS), {
    format: null,
    mode: 'ignore'
  });
});

test('parseFlashcards: valid JSON parses cleanly and invalid JSON returns schema error', () => {
  const valid = parseFlashcards(
    JSON.stringify([
      { front: 'What is CSP?', back: 'Content Security Policy', tag: 'Security' },
      { q: 'MV3?', a: 'Manifest V3' }
    ])
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.cards.length, 2);
  assert.deepEqual(valid.cards[0], {
    front: 'What is CSP?',
    back: 'Content Security Policy',
    tag: 'Security'
  });
  assert.deepEqual(valid.cards[1], {
    front: 'MV3?',
    back: 'Manifest V3',
    tag: ''
  });

  const malformed = parseFlashcards('{not valid json');
  assert.equal(malformed.ok, false);
  assert.match(malformed.error, /Invalid flashcards JSON/);

  const emptyArr = parseFlashcards('[]');
  assert.equal(emptyArr.ok, false);

  const missingBack = parseFlashcards('[{"front": "Only front"}]');
  assert.equal(missingBack.ok, false);
  assert.match(missingBack.error, /missing non-empty/);
});

test('validateMessage: rejects missing channel, unknown types, and out-of-range heights', () => {
  assert.equal(
    validateMessage({ type: MESSAGE_TYPES.RESIZE, instanceId: 'abc', height: 300 }).ok,
    false
  );

  assert.equal(
    validateMessage({
      channel: CHANNEL,
      type: 'UNKNOWN_TYPE',
      instanceId: 'abc'
    }).ok,
    false
  );

  for (const badHeight of [Number.NaN, -50, 0, 119, 2401, 999999, '300']) {
    const res = validateMessage({
      channel: CHANNEL,
      type: MESSAGE_TYPES.RESIZE,
      instanceId: 'abc',
      height: badHeight
    });
    assert.equal(res.ok, false, `Expected height ${String(badHeight)} to be rejected`);
  }

  const goodResize = validateMessage(
    createMessage(MESSAGE_TYPES.RESIZE, { instanceId: 'abc', height: 420 }),
    'abc'
  );
  assert.equal(goodResize.ok, true);

  const mismatchId = validateMessage(
    createMessage(MESSAGE_TYPES.RESIZE, { instanceId: 'abc', height: 420 }),
    'xyz'
  );
  assert.equal(mismatchId.ok, false);
});

test('isAllowedHostOrigin: rejects unknown origins and allows gemini.google.com', () => {
  assert.equal(isAllowedHostOrigin('https://gemini.google.com', false), true);
  assert.equal(isAllowedHostOrigin('https://evil.example.com', false), false);
  assert.equal(isAllowedHostOrigin('http://localhost:8080', false), false);
  assert.equal(isAllowedHostOrigin('http://localhost:8080', true), true);
  assert.equal(isAllowedHostOrigin('https://evil.example.com', true), false);
});

test('clampHeight: clamps finite numbers to 120..2400 and rejects non-finite', () => {
  assert.equal(clampHeight(50), 120);
  assert.equal(clampHeight(5000), 2400);
  assert.equal(clampHeight(412.6), 413);
  assert.equal(clampHeight(Number.NaN), null);
});

test('classifyCodeBlock: chart and graph auto-render when autoRender is ON', () => {
  assert.deepEqual(classifyCodeBlock('chart', '{"datasets":[{"data":[1,2]}]}', DEFAULT_SETTINGS), {
    format: 'chart',
    mode: 'auto-render'
  });
  assert.deepEqual(classifyCodeBlock('graph', '{"nodes":[{"id":"a"}]}', DEFAULT_SETTINGS), {
    format: 'graph',
    mode: 'auto-render'
  });
  assert.deepEqual(
    classifyCodeBlock('chart', '{"datasets":[{"data":[1,2]}]}', {
      ...DEFAULT_SETTINGS,
      autoRender: false
    }),
    { format: 'chart', mode: 'manual-button' }
  );
});

test('parseChartSpec: validates compact chart JSON and rejects invalid types/datasets', () => {
  const valid = parseChartSpec(
    JSON.stringify({
      type: 'area',
      title: 'Token Usage',
      labels: ['HTML', 'JSON Spec'],
      datasets: [{ label: 'Tokens', data: [650, 95] }]
    })
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.spec.type, 'area');
  assert.equal(valid.spec.datasets[0].label, 'Tokens');

  const badType = parseChartSpec(JSON.stringify({ type: '3d-donut', datasets: [{ data: [1] }] }));
  assert.equal(badType.ok, false);
  assert.match(badType.error, /Unsupported chart type/);

  const noData = parseChartSpec(JSON.stringify({ type: 'bar', datasets: [] }));
  assert.equal(noData.ok, false);
});

test('parseGraphSpec: validates compact graph JSON and rejects dangling edges', () => {
  const valid = parseGraphSpec(
    JSON.stringify({
      title: 'MV3 Flow',
      layout: 'dag',
      nodes: [
        { id: 'c', label: 'Content', group: 'web', info: 'Isolated World' },
        { id: 'h', label: 'Host', group: 'ext' }
      ],
      edges: [{ source: 'c', target: 'h', label: 'postMessage' }]
    })
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.spec.layout, 'dag');
  assert.equal(valid.spec.edges.length, 1);

  const dangling = parseGraphSpec(
    JSON.stringify({
      nodes: [{ id: 'a' }],
      edges: [{ source: 'a', target: 'missing' }]
    })
  );
  assert.equal(dangling.ok, false);
  assert.match(dangling.error, /unknown node/);
});

test('parseTableSpec: validates compact table JSON and classifies table blocks', () => {
  assert.deepEqual(
    classifyCodeBlock('table', '{"columns":["A"],"rows":[["1"]]}', DEFAULT_SETTINGS),
    { format: 'table', mode: 'auto-render' }
  );

  const valid = parseTableSpec(
    JSON.stringify({
      title: 'Bus Comparison',
      columns: ['Bus', 'Max Speed', 'Wires'],
      rows: [
        ['SPI', '50 MHz', 4],
        ['I2C', '3.4 MHz', 2]
      ]
    })
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.spec.rows[0][2], '4');

  const emptyCols = parseTableSpec(JSON.stringify({ columns: [], rows: [] }));
  assert.equal(emptyCols.ok, false);
});

test('parseFlowSpec: validates vertical flow + loop blocks and classifies flow', () => {
  assert.deepEqual(
    classifyCodeBlock('flow', '{"steps":["Init"]}', DEFAULT_SETTINGS),
    { format: 'flow', mode: 'auto-render' }
  );

  const valid = parseFlowSpec(
    JSON.stringify({
      title: 'Nel nostro notebook',
      steps: [
        '100 simulazioni iniziali LHS',
        { title: '1. Handover', items: ['Trasferimento dati CRM', 'Assegnazione team'] },
        { loop: 'Ripetuto 8 volte', items: ['Addestriamo il surrogate', 'Eseguiamo NSGA-II'] }
      ]
    })
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.spec.steps[0].kind, 'step');
  assert.equal(valid.spec.steps[1].kind, 'group');
  assert.deepEqual(valid.spec.steps[1].items, ['Trasferimento dati CRM', 'Assegnazione team']);
  assert.equal(valid.spec.steps[2].kind, 'loop');
  assert.equal(valid.spec.steps[2].items.length, 2);

  assert.equal(parseFlowSpec(JSON.stringify({ steps: [] })).ok, false);
});

test('parseMetricsSpec: validates KPI cards + progress bars and classifies metrics', () => {
  assert.deepEqual(
    classifyCodeBlock('metrics', '{"kpis":[{"label":"A","value":"1"}]}', DEFAULT_SETTINGS),
    { format: 'metrics', mode: 'auto-render' }
  );

  const valid = parseMetricsSpec(
    JSON.stringify({
      kpis: [{ label: 'Designs', value: 228, sub: '12 params' }],
      bars: [{ label: 'Heating', value: 0.985, max: 1, color: 'green' }],
      footer: 'Reported R2 after adaptive sampling.'
    })
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.spec.kpis[0].value, '228');
  assert.equal(valid.spec.bars[0].value, 0.985);

  const withUnit = parseMetricsSpec(JSON.stringify({ bars: [{ label: 'Match', value: 51, max: 100, unit: '%' }] }));
  assert.equal(withUnit.spec.bars[0].unit, '%');
  const kc = parseMetricsSpec(JSON.stringify({ kpis: [{ label: 'T', value: 267, unit: 'min', color: 'green' }] }));
  assert.equal(kc.spec.kpis[0].unit, 'min');
  assert.equal(kc.spec.kpis[0].color, 'green');
  assert.equal(parseMetricsSpec(JSON.stringify({ bars: [{ label: 'A', value: 1 }] })).spec.bars[0].unit, '');

  assert.equal(parseMetricsSpec(JSON.stringify({})).ok, false);
});

test('classifyCodeBlock: detects metrics/chart/table/flow/flashcards even when Gemini labels block as "Code" or "JSON"', () => {
  const metricsJson = JSON.stringify({
    kpis: [{ label: 'Ampiezza (A)', value: '1 m' }],
    bars: [{ label: 'v_max', value: 2, max: 4 }]
  });
  assert.deepEqual(classifyCodeBlock('Code', metricsJson, DEFAULT_SETTINGS), {
    format: 'metrics',
    mode: 'auto-render'
  });

  const chartJson = JSON.stringify({
    type: 'line',
    labels: ['0', 'T/2', 'T'],
    datasets: [{ label: 'x(t)', data: [1, -1, 1] }]
  });
  assert.deepEqual(classifyCodeBlock('JSON', chartJson, DEFAULT_SETTINGS), {
    format: 'chart',
    mode: 'auto-render'
  });

  const flowJson = JSON.stringify({ steps: ['Step 1', 'Step 2'] });
  assert.deepEqual(classifyCodeBlock('Code', flowJson, DEFAULT_SETTINGS), {
    format: 'flow',
    mode: 'auto-render'
  });

  const tableJson = JSON.stringify({ columns: ['t', 'x'], rows: [['0', '1']] });
  assert.deepEqual(classifyCodeBlock('Code', tableJson, DEFAULT_SETTINGS), {
    format: 'table',
    mode: 'auto-render'
  });

  const cardsJson = JSON.stringify([{ front: 'Q', back: 'A' }]);
  assert.deepEqual(classifyCodeBlock('Code', cardsJson, DEFAULT_SETTINGS), {
    format: 'flashcards',
    mode: 'auto-render'
  });

  const graphJson = JSON.stringify({ layout: 'force', nodes: [{ id: 'a', label: 'A' }], edges: [] });
  assert.equal(classifyCodeBlock('Snippet', graphJson, DEFAULT_SETTINGS).format, 'graph');
  assert.equal(classifyCodeBlock('Plain', graphJson, DEFAULT_SETTINGS).format, 'graph');
  assert.equal(classifyCodeBlock('Codice', graphJson, DEFAULT_SETTINGS).format, 'graph');
  assert.equal(classifyCodeBlock('Roboconf', graphJson, DEFAULT_SETTINGS).format, 'graph');

  const quizJson = JSON.stringify([{ q: '2+2?', options: ['3', '4'], answer: 1 }]);
  assert.deepEqual(classifyCodeBlock('Code', quizJson, DEFAULT_SETTINGS), {
    format: 'quiz',
    mode: 'auto-render'
  });

  const markmapMd = `# gtfs.zip (Static Schedule)
## Network Topology
- **agency.txt** — Operator name
- **routes.txt** — Transit lines
- **stops.txt** — Coordinates`;
  assert.deepEqual(classifyCodeBlock('Code', markmapMd, DEFAULT_SETTINGS), {
    format: 'markmap',
    mode: 'auto-render'
  });
});

test('parseQuizSpec: validates mcq, truefalse, multi, and short question types', () => {
  const valid = parseQuizSpec(
    JSON.stringify({
      title: 'Control Theory Check',
      questions: [
        { type: 'mcq', q: 'Pole slope?', options: ['-20 dB/dec', '-40 dB/dec'], answer: 0, explanation: '1 pole = -20 dB/dec' },
        { type: 'truefalse', q: 'Nyquist requires fs > 2B?', answer: true },
        { type: 'multi', q: 'Select full-duplex buses:', options: ['SPI', 'I2C', 'UART'], answers: [0, 2] },
        { type: 'short', q: 'Unit of capacitance?', answer: 'Farad', accept: ['F', 'Farad'] }
      ]
    })
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.spec.questions.length, 4);
  assert.equal(valid.spec.questions[0].kind, 'mcq');
  assert.equal(valid.spec.questions[1].kind, 'truefalse');
  assert.equal(valid.spec.questions[1].answer, 0);
  assert.equal(valid.spec.questions[2].kind, 'multi');
  assert.equal(valid.spec.questions[3].kind, 'short');

  assert.equal(parseQuizSpec(JSON.stringify([])).ok, false);
  assert.equal(parseQuizSpec(JSON.stringify([{ q: 'Missing opts', type: 'mcq' }])).ok, false);
});

test('looksLikeStreamingInteractiveBlock: detects partial interactive blocks during fast streaming', () => {
  assert.equal(looksLikeStreamingInteractiveBlock('html', '<!-- gemini-ui --><div>loading'), 'html');
  assert.equal(looksLikeStreamingInteractiveBlock('html', '<div>plain snippet'), null);
  const longChartPrefix = `{"title":"${'x'.repeat(900)}","datasets":[{"label":"a","data":[1`;
  assert.equal(looksLikeStreamingInteractiveBlock('json', longChartPrefix), 'chart');
  assert.equal(looksLikeStreamingInteractiveBlock('code', '{"rows":[["a","b"]'), 'table');
  assert.equal(looksLikeStreamingInteractiveBlock('json', '[{"termine":"TCP","definizione":"Protocol'), 'flashcards');
  assert.equal(looksLikeStreamingInteractiveBlock('json', '[{"domanda":"Q1","scelte":["A","B"]'), 'quiz');
});

test('resolveAutoPromptDirective: on by default; inserts only @inline-ui without static intent directives', () => {
  assert.equal(resolveAutoPromptDirective('Mostrami il grafico del moto armonico', DEFAULT_SETTINGS), protocol.SKILL_MENTION);
  assert.equal(resolveAutoPromptDirective("Fammi un'analisi dei mercati globali", DEFAULT_SETTINGS), protocol.SKILL_MENTION);
  assert.equal(resolveAutoPromptDirective('Fammi un quiz sui controlli automatici', DEFAULT_SETTINGS), null);
  assert.equal(resolveAutoPromptDirective("Fammi un'analisi dei mercati globali @inline-ui", DEFAULT_SETTINGS), null);
  assert.equal(resolveAutoPromptDirective("Fammi un'analisi dei mercati. Do not open Canvas.", DEFAULT_SETTINGS), null);
  assert.equal(resolveAutoPromptDirective('Ciao', DEFAULT_SETTINGS), null);
  assert.equal(resolveAutoPromptDirective('What is 2+2?', DEFAULT_SETTINGS), null);
  assert.equal(resolveAutoPromptDirective("Fammi un'analisi dei mercati globali", { ...DEFAULT_SETTINGS, autoUiPrompt: false }), null);
  assert.equal(resolveAutoPromptDirective('Organizza un viaggio di 5 giorni in Giappone', DEFAULT_SETTINGS), protocol.SKILL_MENTION);
  assert.equal(resolveAutoPromptDirective('Dammi la ricetta della pasta alla carbonara', DEFAULT_SETTINGS), protocol.SKILL_MENTION);
});

test('parsePlotSpec: validates function plots and Bode plots', () => {
  const fnRes = parsePlotSpec('{"title":"Wave","functions":[{"expr":"sin(a*x)","label":"y"}],"params":[{"name":"a","min":1,"max":5,"value":2}],"xRange":[-3,3],"derivative":true}');
  assert.equal(fnRes.ok, true);
  assert.equal(fnRes.spec.mode, 'fn');
  assert.equal(fnRes.spec.functions[0].expr, 'sin(a*x)');

  const bodeRes = parsePlotSpec('{"title":"LPF","bode":{"poles":[-10],"gain":10}}');
  assert.equal(bodeRes.ok, true);
  assert.equal(bodeRes.spec.mode, 'bode');
  assert.deepEqual(bodeRes.spec.bode.poles, [-10]);

  assert.equal(parsePlotSpec('{}').ok, false);
});

test('parseTraceSpec: validates algorithm trace steps and classifies trace blocks', () => {
  const tr = parseTraceSpec('{"title":"Two Sum","complexity":"O(n)","code":["for i in nums:"],"steps":[{"line":0,"array":[2,7,11],"pointers":{"i":0},"vars":{"need":7},"note":"check 2"}]}');
  assert.equal(tr.ok, true);
  assert.equal(tr.spec.steps.length, 1);
  assert.equal(classifyCodeBlock('trace', '{"steps":[{"line":0,"note":"x"}]}', DEFAULT_SETTINGS).format, 'trace');
  assert.equal(classifyCodeBlock('code', '{"steps":[{"array":[1,2],"pointers":{"i":0},"note":"x"}]}', DEFAULT_SETTINGS).format, 'trace');
});

test('parseTravelSpec: validates itinerary days and checklist and classifies travel blocks', () => {
  const tr = parseTravelSpec(JSON.stringify({
    title: 'Japan Trip',
    destination: 'Tokyo & Kyoto',
    days: [{ day: 1, title: 'Arrival', items: [{ time: '14:00', title: 'Narita Express', type: 'transport', cost: '¥3,250' }] }],
    checklist: ['Passport', 'Suica']
  }));
  assert.equal(tr.ok, true);
  assert.equal(tr.spec.days.length, 1);
  assert.equal(tr.spec.days[0].items[0].type, 'transport');
  assert.deepEqual(tr.spec.checklist, ['Passport', 'Suica']);
  assert.equal(classifyCodeBlock('travel', '{"days":[{"items":["Walk"]}]}', DEFAULT_SETTINGS).format, 'travel');
  assert.equal(classifyCodeBlock('Code', '{"destination":"Rome","days":[{"items":["Colosseum"]}]}', DEFAULT_SETTINGS).format, 'travel');
  assert.equal(parseTravelSpec('{"days":[{"items":["Walk"]}],"image":"javascript:alert(1)"}').spec.image, '');
  assert.equal(parseTravelSpec('{"days":[{"items":["Walk"]}],"image":"https://example.com/tokyo.jpg"}').spec.image, 'https://example.com/tokyo.jpg');
  assert.equal(parseTravelSpec('{"days":[{"items":["Walk"]}],"image":"data:image/png;base64,AA=="}').spec.image, 'data:image/png;base64,AA==');
  assert.equal(parseTravelSpec('{"days":[]}').ok, false);
});

test('parseRecipeSpec: validates ingredients, steps, auto-timers and classifies recipe blocks', () => {
  const rc = parseRecipeSpec(JSON.stringify({
    title: 'Carbonara',
    servings: 4,
    ingredients: [{ name: 'Rigatoni', amount: 360, unit: 'g' }, '4 egg yolks'],
    steps: [{ text: 'Boil pasta for 10 min' }, { text: 'Crisp guanciale', timerSec: 480 }]
  }));
  assert.equal(rc.ok, true);
  assert.equal(rc.spec.servings, 4);
  assert.equal(rc.spec.steps[0].timerSec, 600);
  assert.equal(rc.spec.steps[1].timerSec, 480);
  assert.equal(classifyCodeBlock('recipe', '{"ingredients":["Eggs"],"steps":["Beat"]}', DEFAULT_SETTINGS).format, 'recipe');
  assert.equal(classifyCodeBlock('Code', '{"ingredients":[{"name":"Flour","amount":200,"unit":"g"}],"steps":["Mix"]}', DEFAULT_SETTINGS).format, 'recipe');
  assert.equal(parseRecipeSpec('{"ingredients":["Eggs"],"steps":["Beat"],"image":"http://insecure.example/a.jpg"}').spec.image, '');
  assert.equal(parseRecipeSpec('{"ingredients":["Eggs"],"steps":["Beat"],"image":"https://example.com/pasta.jpg"}').spec.image, 'https://example.com/pasta.jpg');
  assert.equal(parseRecipeSpec('{"ingredients":["Eggs"],"steps":["Beat"],"image":"data:image/jpeg;base64,AA=="}').spec.image, 'data:image/jpeg;base64,AA==');
  assert.equal(parseRecipeSpec('{"ingredients":[]}').ok, false);
});

test('parseFlowSpec: preserves sanitized step, group, item, and top-level images', () => {
  const res = parseFlowSpec(JSON.stringify({
    title: 'Day Trips',
    image: 'https://example.com/milan.jpg',
    imageCaption: 'Milan',
    steps: [
      { title: 'Overview', desc: 'Pick a route', image: 'javascript:alert(1)' },
      {
        title: 'Option 1: Lake Como',
        items: [
          { text: 'Morning in Varenna', image: 'https://lh3.googleusercontent.com/varenna.jpg', caption: 'Varenna' },
          'Afternoon ferry'
        ]
      },
      {
        loop: 'Repeat stops',
        image: 'data:image/png;base64,AA==',
        items: [{ text: 'Take photo', photo: 'http://insecure.example/x.jpg' }]
      }
    ]
  }));
  assert.equal(res.ok, true);
  assert.equal(res.spec.image, 'https://example.com/milan.jpg');
  assert.equal(res.spec.imageCaption, 'Milan');
  assert.equal(res.spec.steps[0].image, undefined);
  assert.deepEqual(res.spec.steps[1].items[0], {
    text: 'Morning in Varenna',
    image: 'https://lh3.googleusercontent.com/varenna.jpg',
    caption: 'Varenna'
  });
  assert.equal(res.spec.steps[1].items[1], 'Afternoon ferry');
  assert.equal(res.spec.steps[2].image, 'data:image/png;base64,AA==');
  assert.equal(res.spec.steps[2].items[0], 'Take photo');
});

test('autoConvertAll: disabled by default and auto-renders svg, plain html, and mermaid when enabled', () => {
  assert.equal(DEFAULT_SETTINGS.autoConvertAll, false);
  assert.equal(classifyCodeBlock('svg', '<svg><circle/></svg>', DEFAULT_SETTINGS).mode, 'manual-button');
  assert.equal(classifyCodeBlock('html', '<div>snippet</div>', DEFAULT_SETTINGS).mode, 'manual-button');

  const allOn = Object.assign({}, DEFAULT_SETTINGS, { autoRender: false, autoRenderMermaid: false, autoConvertAll: true });
  assert.equal(classifyCodeBlock('svg', '<svg><circle/></svg>', allOn).mode, 'auto-render');
  assert.equal(classifyCodeBlock('html', '<div>snippet</div>', allOn).mode, 'auto-render');
  assert.equal(classifyCodeBlock('mermaid', 'graph TD\nA-->B', allOn).mode, 'auto-render');
  assert.equal(classifyCodeBlock('chart', '{"type":"bar","labels":["a"],"datasets":[{"label":"s","data":[1]}]}', allOn).mode, 'auto-render');
});

test('FONT_PRESETS and COLOR_PALETTES: defaults and RENDER_PAYLOAD validation', () => {
  assert.equal(DEFAULT_SETTINGS.font, 'sans');
  assert.equal(DEFAULT_SETTINGS.palette, 'violet');
  assert.ok(FONT_PRESETS.dyslexic && /OpenDyslexic/.test(FONT_PRESETS.dyslexic.stack));
  assert.ok(FONT_PRESETS.dyslexic.letterSpacing);
  assert.ok(COLOR_PALETTES.emerald && COLOR_PALETTES.emerald.primary === '#10b981');

  const valid = validateMessage(
    createMessage(MESSAGE_TYPES.RENDER_PAYLOAD, {
      instanceId: 'w1',
      format: 'chart',
      code: '{}',
      theme: 'dark',
      palette: 'emerald',
      font: 'dyslexic'
    }),
    'w1'
  );
  assert.equal(valid.ok, true);

  const badPalette = validateMessage(
    createMessage(MESSAGE_TYPES.RENDER_PAYLOAD, {
      instanceId: 'w1',
      format: 'chart',
      code: '{}',
      palette: 123
    }),
    'w1'
  );
  assert.equal(badPalette.ok, false);
});

const P = protocol;

test('buildCsvExport: table, chart (incl. Mermaid source) and flashcards as spreadsheet-safe CSV', () => {
  const table = P.buildCsvExport('table', JSON.stringify({ columns: ['Name', 'Note'], rows: [['Rome', 'capital, "big"'], ['=SUM(A1)', '-5']] }));
  assert.equal(table.filename, 'gemini-table.csv');
  assert.ok(table.csv.startsWith('﻿'), 'BOM for Excel');
  const lines = table.csv.slice(1).trimEnd().split('\r\n');
  assert.deepEqual(lines, ['Name,Note', 'Rome,"capital, ""big"""', "'=SUM(A1),-5"]);

  const chart = P.buildCsvExport('chart', 'xychart-beta\n x-axis [India, China]\n y-axis "Pop" 0 --> 2000\n bar [1428, 1425]');
  assert.deepEqual(chart.csv.slice(1).trimEnd().split('\r\n'), ['Label,Pop', 'India,1428', 'China,1425']);

  const cards = P.buildCsvExport('flashcards', JSON.stringify([{ front: 'Q', back: 'A' }]));
  assert.equal(cards.filename, 'gemini-flashcards-anki.csv');
  assert.deepEqual(cards.csv.slice(1).trimEnd().split('\r\n'), ['Front,Back,Tag', 'Q,A,']);

  assert.equal(P.buildCsvExport('mermaid', 'flowchart LR\n A-->B'), null);
  assert.equal(P.buildCsvExport('table', 'not a table'), null);
});

test('validateMessage: FREEZE_SNAPSHOT and FREEZE_SNAPSHOT_RESULT', () => {
  assert.equal(
    validateMessage(createMessage(MESSAGE_TYPES.FREEZE_SNAPSHOT, { instanceId: 'w1' }), 'w1').ok,
    true
  );
  assert.equal(
    validateMessage(
      createMessage(MESSAGE_TYPES.FREEZE_SNAPSHOT_RESULT, {
        instanceId: 'w1',
        dataUrl: 'data:image/png;base64,iVBORw0KGgo='
      }),
      'w1'
    ).ok,
    true
  );
  assert.equal(
    validateMessage(
      createMessage(MESSAGE_TYPES.FREEZE_SNAPSHOT_RESULT, {
        instanceId: 'w1',
        error: 'offline'
      }),
      'w1'
    ).ok,
    true
  );
  assert.equal(
    validateMessage(
      createMessage(MESSAGE_TYPES.FREEZE_SNAPSHOT_RESULT, {
        instanceId: 'w1',
        dataUrl: 'https://evil.example/a.png'
      }),
      'w1'
    ).ok,
    false
  );
});

test('INSERT_PROMPT carries short texts only, and the request is one line', () => {
  const msg = (extra) => P.validateMessage({ channel: P.CHANNEL, type: 'INSERT_PROMPT', instanceId: 'w1', ...extra }, 'w1').ok;
  assert.equal(msg({ topic: 'Maths', plan: '' }), true);
  assert.equal(msg({ topic: ' ', plan: '' }), false);
  assert.equal(msg({ topic: 'x'.repeat(121), plan: '' }), false);
  assert.equal(msg({ topic: 'Maths' }), false);
  const text = P.planDetailPrompt('Maths\n"1"', 'My plan');
  assert.ok(!/\n/.test(text));
  assert.match(text, /^Go deeper into "Maths 1" of the plan "My plan"/);
});

test('study-plan requests reach the Skill even when they mention exams or trips', () => {
  const ask = (text) => P.resolveAutoPromptDirective(text, { ...P.DEFAULT_SETTINGS, autoUiPrompt: true });
  for (const text of ['Make a study plan for my exam in January', 'Plan my days before the exam', 'Fammi un piano di studio per 3 esami, ho un viaggio a gennaio', P.planDetailPrompt('OP \u2013 Exam', 'My plan')]) {
    assert.equal(ask(text), P.SKILL_MENTION, text);
  }
  assert.equal(ask('Please exam me on the French Revolution'), null);
  assert.equal(ask('Fammi una verifica sul piano cartesiano'), null);
});

test('parseFlowSpec keeps bold labels and sub-points of items', () => {
  const res = parseFlowSpec(JSON.stringify({ steps: [{ title: 'A', items: [{ text: 'rest', lead: 'Start:', sub: ['one', ' ', 'two'] }, 'plain'] }] }));
  assert.equal(res.ok, true);
  assert.deepEqual(res.spec.steps[0].items, [{ text: 'rest', lead: 'Start:', sub: ['one', 'two'] }, 'plain']);
});

test('the Auto-UI mention is about how to show the answer, not what to answer', () => {
  assert.match(protocol.SKILL_MENTION, /^@inline-ui only for how to show the answer/);
  assert.match(protocol.SKILL_MENTION, /personal context/);
  // A question about the user or the extension still gets the mention, which now says what it is for.
  assert.equal(resolveAutoPromptDirective("Cosa sai di me? Fai uno schema con i pezzi mancanti, usa l'estensione solo per il grafico", DEFAULT_SETTINGS), protocol.SKILL_MENTION);
});

test('widgetTitle: the title for the toolbar, and whether the widget draws it too', () => {
  const { widgetTitle } = protocol;
  assert.deepEqual(widgetTitle('chart', '{"title":"Sales  2025","labels":["a"],"datasets":[{"label":"x","data":[1]}]}'), { text: 'Sales 2025', math: false, ownTitle: true });
  assert.deepEqual(widgetTitle('table', '{"title":"Roots of $x^2$","columns":["a"],"rows":[["1"]]}'), { text: '', math: true, ownTitle: false });
  assert.equal(widgetTitle('table', 'not json').text, '');
  assert.equal(widgetTitle('mermaid', 'gantt\n  title Exam plan\n  section A').text, 'Exam plan');
  assert.equal(widgetTitle('mermaid', 'graph TD; A-->B;').text, '');
  assert.deepEqual(widgetTitle('html', "<script>giu.app({ title: 'Free fall' })</script>"), { text: 'Free fall', math: false, ownTitle: true });
  assert.deepEqual(widgetTitle('html', '<title>My app</title><h1>Hi</h1>'), { text: 'My app', math: false, ownTitle: false });
  assert.equal(widgetTitle('html', '<title>Document</title>').text, '');
});

test('Mermaid code labelled `diagram` (so Gemini does not draw it itself) gets our widgets', () => {
  const format = (code) => P.classifyCodeBlock('Diagram', code, P.DEFAULT_SETTINGS).format;
  assert.equal(format('flowchart TD\n  A[Start] --> B[End]'), 'mermaid');
  assert.equal(format('---\ntitle: Flow\n---\nflowchart LR\n  A --> B'), 'mermaid');
  assert.equal(format('%% colors: Maths=blue\ngantt\n  title Plan\n  section A\n  T :a, 2026-01-01, 3d'), 'mermaid');
  assert.equal(format('mindmap\n  root((Ideas))\n    One'), 'mermaid');
  assert.equal(format('pie\n  "A" : 3\n  "B" : 4'), 'chart');
  assert.equal(P.classifyCodeBlock('diagram', '+---+     +---+\n| A | --> | B |\n+---+     +---+', P.DEFAULT_SETTINGS).mode, 'ignore');
  const skill = readFileSync(new URL('../gemini-skill/SKILL.md', import.meta.url), 'utf8');
  assert.doesNotMatch(skill, /```mermaid/);
  assert.match(skill, /never `mermaid`/);
  assert.match(P.SAVED_INFO_PROMPT, /never label the block `mermaid`/);
});
