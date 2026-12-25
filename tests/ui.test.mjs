// The composed tools (`ui`): expressions, spec, network look-ups and the map.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const P = require('../src/shared/protocol.js');
globalThis.GeminiInlineUIProtocol = P;
for (const name of ['base', 'media', 'chart', 'graph', 'kit-scene', 'kit', 'ui-lang', 'ui-parts', 'ui-blocks', 'ui']) require(`../src/sandbox/templates/${name}.js`);
const T = globalThis.GeminiInlineTemplates;
require('../src/vendor/chess.js');
const { create: createLookup, matches } = require('../src/bridge/lookup.js');
const { decode, blockSource } = require('../src/bridge/basemap.js');

const engine = (state, computed, effects) => {
  const E = T.giuUiLang().create(state, computed || {}, effects || {});
  return { ...E, get: (text) => { E.begin(); return E.resolve(text, null); } };
};

test('ui expressions compute from the state', () => {
  const E = engine({ n: 4, people: [{ name: 'Anna', paid: 42 }, { name: 'Luca', paid: 0 }] }, { total: 'sum(people, p => p.paid)' });
  assert.equal(E.get('{total / 2}'), 21);
  assert.equal(E.get('{people.filter(p => p.paid > 0).length} paid'), '1 paid');
  assert.equal(E.get("{n > 3 ? 'many' : 'few'}"), 'many');
  assert.equal(E.get('${n}'), '$4');
  assert.equal(E.get('$x_{n}$ stays'), '$x_{n}$ stays');
  assert.ok(Math.abs(E.get('{payment(20000, 4, 60)}') - 368.33) < 0.01);
});

test('ui expressions never reach JavaScript itself', () => {
  const E = engine({ a: [1], s: 'x' });
  for (const code of ['a.constructor', "s['constructor']", 'a.__proto__', 'window', 'globalThis', 'document', "''.constructor.constructor('return 1')()"]) {
    const got = E.get(`{${code}}`);
    // What can't be read stays as the text it was.
    assert.ok(got === null || got === undefined || got === '' || got === `{${code}}`, `${code} -> ${String(got)}`);
  }
  assert.equal(E.get('{a = 5}'), null);
  assert.equal(E.get('{range(0, 1000).map(x => range(0, 1000).map(y => range(0, 1000)))}'), null);
});

test('ui actions change the state and call effects', () => {
  const state = { list: [1], name: 'b' };
  const asked = [];
  const E = engine(state, {}, { ask: (t) => asked.push(t) });
  E.begin();
  E.act("list = append(list, 2); name = ''; ask('Is ' + count(list) + ' ok?')", null);
  assert.deepEqual(state, { list: [1, 2], name: '' });
  assert.deepEqual(asked, ['Is 2 ok?']);
});

test('ui blocks are recognised and parsed, also when labelled as code', () => {
  const code = '{"title":"T","state":{"n":1},"ui":[{"type":"slider","bind":"n"}]}';
  assert.equal(P.classifyCodeBlock('ui', code, P.DEFAULT_SETTINGS).format, 'ui');
  assert.equal(P.classifyCodeBlock('Code snippet', code, P.DEFAULT_SETTINGS).format, 'ui');
  assert.deepEqual(P.parseUiSpec(code).spec.state, { n: 1 });
  assert.equal(P.parseUiSpec('{"title":"T"}').ok, false);
});

test('look-ups accept only checked queries', () => {
  const V = P.validLookup;
  assert.equal(V('photo', 'Colosseum'), true);
  assert.equal(V('photo', 'x'.repeat(121)), false);
  assert.equal(V('tile', { z: 3, x: 7, y: 0 }), true);
  assert.equal(V('tile', { z: 3, x: 8, y: 0 }), false);
  assert.equal(V('route', { points: [[41, 12], [42, 12]] }), true);
  assert.equal(V('route', { points: [['../x', 12], [42, 12]] }), false);
  assert.equal(V('page', 'https://example.com'), false);
  assert.ok(!P.LOOKUP_FORMATS.includes('html'));
});

test('a photo must be of the thing asked for, and arrives as data', async () => {
  assert.equal(matches('Colosseum', 'Colosseum, Rome'), true);
  assert.equal(matches('Rome Metro', 'Colosseum'), false);
  const asked = [];
  const reply = (body, type) => ({ ok: true, headers: { get: () => type }, json: async () => body, arrayBuffer: async () => new Uint8Array([1, 2]).buffer });
  const fake = async (url) => {
    asked.push(url);
    if (url.includes('wikipedia.org')) {
      return reply({ query: { pages: [
        { index: 1, title: 'Rome Metro', thumbnail: { source: 'https://upload.wikimedia.org/a.jpg' } },
        { index: 2, title: 'Colosseum', fullurl: 'https://en.wikipedia.org/wiki/Colosseum', thumbnail: { source: 'https://thumb.wikimedia.org/b.jpg' } }
      ] } });
    }
    return reply(null, 'image/jpeg');
  };
  const got = await createLookup(fake, 'en').find('photo', 'Colosseum');
  assert.deepEqual(got, { url: 'data:image/jpeg;base64,AQI=', title: 'Colosseum', page: 'https://en.wikipedia.org/wiki/Colosseum', source: 'Wikipedia' });
  assert.ok(asked.includes('https://thumb.wikimedia.org/b.jpg'));
});

test('a failed look-up gives null and is tried again', async () => {
  let calls = 0;
  const L = createLookup(async () => { calls += 1; throw new Error('offline'); }, 'en');
  const query = { points: [[41, 12], [42, 12]] };
  assert.equal(await L.find('route', query), null);
  assert.equal(await L.find('route', query), null);
  assert.equal(calls, 2);
});

test('basemap: vector tiles are decoded', () => {
  const field = (n, body) => [n * 8 + 2, body.length, ...body];
  const text = (s) => [...Buffer.from(s)];
  // A line from (1,1) to (3,0) with class=primary.
  const feature = [...field(2, [0, 0]), 3 * 8, 2, ...field(4, [9, 2, 2, 10, 4, 1])];
  const layer = [...field(1, text('transportation')), ...field(2, feature), ...field(3, text('class')), ...field(4, field(1, text('primary'))), 5 * 8, 0x80, 0x20];
  const layers = decode(new Uint8Array(field(3, layer)), ['transportation']);
  assert.deepEqual(layers.transportation, { extent: 4096, features: [{ type: 2, props: { class: 'primary' }, lines: [[[1, 1], [3, 0]]] }] });
  assert.throws(() => decode(new Uint8Array([26, 50, 1])));
});

test('basemap: past the last data zoom a block is a part of its tile', () => {
  assert.deepEqual(blockSource(14, 9, 7), { z: 13, x: 4, y: 3, parts: 1, left: 0, top: 0, block: [4, 3] });
  assert.deepEqual(blockSource(17, 13, 6), { z: 14, x: 1, y: 0, parts: 4, left: 2, top: 3, block: [6, 3] });
});

test('map: every place fits in the frame', () => {
  const places = [{ lat: 41.89, lng: 12.49 }, { lat: 45.46, lng: 9.19 }];
  const v = T.mapFit(places, 500, 300);
  for (const p of places) {
    const [x, y] = T.mapProject(p.lat, p.lng, v.zoom);
    assert.ok(Math.abs(x - v.x) < 250 && Math.abs(y - v.y) < 150);
  }
});

const NOT_PARTS = new Set(['items', 'name', 'submit', 'label', 'width', 'height', 'shapes', 'each', 'do', 'code', 'data', 'bind', 'min', 'max', 'url', 'selected', 'disabled', 'title', 'send', 'onclick', 'moves']);

test('the Skill documents only components and functions that exist', () => {
  const skill = readFileSync(new URL('../gemini-skill/SKILL.md', import.meta.url), 'utf8');
  const part = skill.split('## Composed Tools')[1].split('\n## ')[0];
  const source = ['ui', 'ui-parts', 'ui-blocks'].map((f) => readFileSync(new URL(`../src/sandbox/templates/${f}.js`, import.meta.url), 'utf8')).join('');
  const listed = (start) => part.split('\n').find((l) => l.startsWith(`- ${start}`)).replace(/\([^)]*\)/g, '').match(/`([a-z]+)`/g).map((x) => x.slice(1, -1));
  for (const name of [...listed('Layout'), ...listed('Content'), ...listed('Controls'), ...listed('Drawing'), 'chess', 'movelist', 'evalbar', 'chesssummary'].filter((n) => !NOT_PARTS.has(n))) {
    assert.match(source, new RegExp(`\\n      ${name}: function`), name);
  }
  const known = new Set([...T.giuUiLang().create({}, {}, {}).functions]);
  const names = part.match(/with functions: `([^`]+)`/)[1].replace(/\([^)]*\)/g, '').split(' ');
  for (const name of names) assert.ok(known.has(name.toLowerCase()), name);
  const example = P.parseUiSpec(part.match(/```ui\n([\s\S]*?)```/)[1]);
  assert.ok(example.ok);
  const E = engine(example.spec.state, example.spec.computed);
  assert.equal(E.get('{round(interest)}'), 2100);
});

test('the panels of the Skill are valid specs of components that exist', () => {
  const skill = readFileSync(new URL('../gemini-skill/SKILL.md', import.meta.url), 'utf8');
  const found = [...skill.matchAll(/^ {2}- `(\w+)`,.*?: `(\{"type".*?\})`(?=[.;])/gm)];
  assert.deepEqual(found.map((m) => m[1]), ['layers', 'rows', 'split', 'compare', 'checklist', 'mosaic', 'explore']);
  const source = ['ui-parts', 'ui-blocks'].map((f) => readFileSync(new URL(`../src/sandbox/templates/${f}.js`, import.meta.url), 'utf8')).join('');
  for (const [, name, json] of found) {
    assert.equal(JSON.parse(json).type, name);
    assert.match(source, new RegExp(`\\n      ${name}: function`), name);
  }
});

test('a panel with something to press is not a still figure', () => {
  assert.equal(P.isFigure('ui', '{"ui":[{"type":"layers","layers":[{"title":"Web"}]}]}'), true);
  assert.equal(P.isFigure('ui', '{"ui":[{"type":"layers","layers":[{"title":"Web","detail":"more"}]}]}'), false);
  assert.equal(P.isFigure('ui', '{"ui":[{"type":"checklist","items":["a"]}]}'), false);
  assert.equal(P.isFigure('ui', '{"ui":[{"type":"stepper","label":"People"}]}'), false);
});

test('a ui block can be drawn while Gemini is still writing it', () => {
  const full = '{"title":"T \\"x\\"","state":{"a":[1,2]},"ui":[{"type":"text","text":"one ] }"},{"type":"card","items":[{"type":"text","text":"in"},{"type":"grid","columns":2}]},{"type":"note","text":"end"}]}';
  const seen = new Set();
  for (let i = 1; i <= full.length; i += 1) {
    const code = P.partialUiCode(full.slice(0, i));
    if (code === null) continue;
    assert.ok(P.parseUiSpec(code).ok, code);
    seen.add(code);
  }
  assert.ok(seen.size >= 4);
  assert.equal(P.partialUiCode(full), full);
  assert.equal(P.partialUiCode('{"title":"T","state":{"a":[{"b":1}'), null);
});

test('ui reports the names and functions Gemini made up', () => {
  const E = engine({ a: 1 }, {}, { ask() {} });
  E.get('{a + missing + madeUp(a)}');
  assert.deepEqual(E.problems().map((p) => p.name || p.fn).sort(), ['madeUp', 'missing']);
  E.get("{ask('x') || upper('a')}");
  assert.deepEqual(E.problems(), []);
  assert.deepEqual(E.get("{pick({b: 1, c: 2}, 'b')}"), { b: 1 });
  assert.equal(E.get('{lerp(10, 20, 0.5)} {pad(7)} {take([1, 2, 3], 2)} {prepend([2], 1)}').slice(0, 5), '15 07');
});

test('ui settles a shared bill', () => {
  const E = engine({ people: [{ name: 'Anna', paid: 42 }, { name: 'Luca', paid: 0 }, { name: 'Sara', paid: 18 }] }, { share: 'sum(people, p => p.paid) / 3' });
  assert.deepEqual(E.get('{settle(people, p => p.paid - share)}'), [{ from: 'Luca', to: 'Anna', amount: 20 }, { from: 'Sara', to: 'Anna', amount: 2 }]);
});

test('ui widgets carry the chess code only when they use it', () => {
  const build = (ui, options) => T.buildUiHtml({ title: '', state: {}, computed: {}, ui }, options);
  assert.ok(!build([{ type: 'text', text: 'hi' }]).includes('giuChess='));
  assert.ok(build([{ type: 'chess', bind: 'moves' }]).includes('giuChess='));
  assert.ok(build([{ type: 'text', text: 'hi' }], { streaming: true }).includes('lucide.min.js'));
});

test('chess functions compute', () => {
  const chess = new Function(`${T.CHESS_JS};return giuChess`)();
  const noop = () => null;
  const parts = new Function('api', `return (${T.giuUiParts.toString()})(api)`)({ window: { giuChess: chess }, show: String, num: Number, h: noop });
  const E = T.giuUiLang().create({ moves: ['f3', 'e5', 'g4'] }, {}, {});
  E.add(parts.functions);
  E.begin();
  assert.equal(E.resolve('{bestMove(moves)}', null), 'Qh4#');
});

test('only a real YouTube video ID can be looked up', () => {
  assert.ok(P.validLookup('video', 'aircAruvnKk'));
  assert.ok(!P.validLookup('video', 'https://evil.example/x'));
});

test('only ui blocks with nothing to press count as figures', () => {
  const P = globalThis.GeminiInlineUIProtocol;
  assert.equal(P.isFigure('ui', '{"ui":[{"type":"flow","items":["A","B"]}]}'), true);
  assert.equal(P.isFigure('ui', '{"state":{"a":1},"ui":[{"type":"text","text":"{a}"}]}'), false);
  assert.equal(P.isFigure('ui', '{"ui":[{"type":"button","label":"Ask","do":"ask(1)"}]}'), false);
  assert.equal(P.isFigure('ui', '{"ui":[{"type":"network","edges":[["A","B"]],"steps":[]}]}'), true);
  assert.equal(P.isFigure('ui', '{"ui":[{"type":"list","items":[{"title":"A","photo":"Piston"}]}]}'), true);
  assert.equal(P.isFigure('chart', '{}'), false);
});
