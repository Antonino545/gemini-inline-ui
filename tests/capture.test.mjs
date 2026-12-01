// Developer-only capture extension (dev-extension/) and replay (scripts/replay-core.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildersFor, loadEngine, renderMarkdown, replayReport, validateReport } from '../scripts/replay-core.mjs';

const require = createRequire(import.meta.url);
const engine = loadEngine();
require('../dev-extension/capture.js');
const C = globalThis.GeminiInlineCapture;
const root = fileURLToPath(new URL('..', import.meta.url));
const pack = JSON.parse(readFileSync(join(root, 'tests/live/prompts.json'), 'utf8'));

const TABLE = '{"columns":["a","b"],"rows":[["1","2"]]}';
const widget = (status, error = '') => ({ badge: 'Table', status, error });
function report(over = {}) {
  return {
    schema: 1, id: 'P01', capturedAt: '2026-01-01T00:00:00.000Z', builtFrom: { version: '1', commit: 'x' },
    prompt: 'q', text: 'a', tables: [], otherWidgets: [], stuckCards: 0,
    blocks: [{ label: 'table', text: TABLE, widget: widget('ok'), manualButton: false }],
    ...over
  };
}
const kinds = (r) => r.issues.map((i) => i.kind);

test('prompt matching ignores layout and Auto-UI suffixes old and new, with or without the mention', () => {
  const { prompt, id } = pack[0];
  const old = [
    '@inline-ui Use whatever form explains this best. Do not open Canvas or use a built-in chart or simulator widget.',
    '@inline-ui Do NOT generate an image, open Canvas or use a built-in chart or simulator widget.',
    '@inline-ui Do NOT open Canvas or use a built-in widget; you may generate 1 photo of the dish or destination alongside the widget.'
  ];
  for (const suffix of ['', engine.P.SKILL_MENTION, ...old]) {
    assert.equal(C.matchPromptId(`  ${prompt.replace(/ /g, '\n ')}\n\n${suffix}`, pack), id);
    assert.equal(C.matchPromptId(`${prompt} ${suffix.replace('@inline-ui', '')}`, pack), id);
  }
  assert.equal(C.matchPromptId(`${prompt} please`, pack), null);
  assert.equal(C.matchPromptId('', pack), null);
});

test('capture file names are safe and sortable', () => {
  const date = new Date(2026, 11, 1, 9, 5, 7);
  assert.equal(C.captureFileName('P01', date), 'P01_20261201-090507');
  assert.equal(C.captureFileName('../../x y', date), 'x-y_20261201-090507');
  assert.equal(C.captureFileName('///', date), 'unknown_20261201-090507');
});

test('buildReport produces a report the replay accepts, without page details', () => {
  const turn = { ...report(), rect: { left: 0 }, url: 'https://example.test' };
  const built = C.buildReport('P01', turn, { version: '1', commit: 'x' }, new Date());
  assert.equal(validateReport(built), null);
  assert.ok(!('url' in built) && !('rect' in built));
});

test('prompt pack: unique IDs, distinguishable prompts, known formats', () => {
  assert.equal(new Set(pack.map((p) => p.id)).size, pack.length);
  assert.equal(new Set(pack.map((p) => C.normalizePrompt(p.prompt))).size, pack.length);
  for (const p of pack) {
    assert.equal(C.cleanId(p.id), p.id);
    assert.ok(['normal', 'no-widget', 'difficult', 'new-use'].includes(p.category), p.id);
    (p.expect || []).flatMap((e) => e.split('|')).forEach((f) => assert.ok(engine.P.SUPPORTED_FORMATS.includes(f), f));
  }
});

test('replay knows every supported format', () => {
  assert.deepEqual(Object.keys(buildersFor(engine)).sort(), [...engine.P.SUPPORTED_FORMATS].sort());
});

test('validateReport rejects malformed files', () => {
  assert.equal(validateReport(report()), null);
  for (const bad of [null, [], {}, report({ schema: 2 }), report({ id: '../x' }), report({ blocks: [{ label: 1 }] }),
    report({ tables: [null] }), report({ otherWidgets: [{}] }), report({ stuckCards: '1' })]) {
    assert.ok(validateReport(bad), JSON.stringify(bad));
  }
});

test('replay: ok, wrong format, false positive and parse failure', () => {
  const ok = replayReport(report(), { expect: ['chart|table'], check: '' }, engine);
  assert.deepEqual([ok.failed, ok.detected], [false, ['table']]);

  assert.deepEqual(kinds(replayReport(report(), { expect: ['flow'], check: '' }, engine)), ['wrong-format']);
  assert.deepEqual(kinds(replayReport(report(), { expect: [], check: '' }, engine)), ['false-positive']);
  assert.equal(replayReport(report(), undefined, engine).failed, false);

  const broken = report({ blocks: [{ label: 'table', text: '{"columns":[', widget: widget('error', 'bad'), manualButton: false }] });
  const res = replayReport(broken, { expect: null, check: '' }, engine);
  assert.ok(res.failed);
  assert.ok(kinds(res).includes('live-error'));
});

test('replay: live problems are reported', () => {
  const block = report().blocks[0];
  const run = (over) => kinds(replayReport(report(over), { expect: null, check: '' }, engine));
  assert.deepEqual(run({ blocks: [{ ...block, widget: widget('error', 'timeout') }] }), ['live-error']);
  assert.deepEqual(run({ blocks: [{ ...block, widget: widget('loading') }] }), ['still-loading']);
  assert.deepEqual(run({ blocks: [{ ...block, widget: null }] }), ['not-rendered-live']);
  assert.deepEqual(run({ stuckCards: 1 }), ['stuck-card']);
});

test('replay report escapes captured text', () => {
  const res = replayReport(report({ stuckCards: 0, otherWidgets: [widget('error', 'a | <b>')] }), undefined, engine);
  assert.match(renderMarkdown([res], []), /a \\\| \\<b\\>/);
});

test('npm run replay reports a broken file and still replays the rest', () => {
  const dir = mkdtempSync(join(tmpdir(), 'giu-replay-'));
  try {
    writeFileSync(join(dir, 'P01_1.json'), JSON.stringify(report()));
    writeFileSync(join(dir, 'P02_1.json'), '{broken');
    const out = spawnSync(process.execPath, [join(root, 'scripts/replay.mjs'), dir, join(dir, 'out')], { encoding: 'utf8' });
    assert.equal(out.status, 1);
    assert.match(out.stdout, /1 replayed, 0 failed, 1 skipped/);
    assert.match(out.stdout, /P02\\_1\.json: not valid JSON/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the dev extension never ships in the product zip', () => {
  const zip = readFileSync(join(root, 'scripts/zip.mjs'), 'utf8');
  assert.match(zip, /extOut, 'manifest\.json', 'src', '-x'/);
  assert.ok(!readFileSync(join(root, 'manifest.json'), 'utf8').includes('dev-extension'));
});

test('replay: Gemini\u2019s own pictures and frames are reported, and older captures still work', () => {
  const run = (native) => replayReport(report({ native }), undefined, engine);
  assert.deepEqual(kinds(run({ images: 1, iframes: 0, elements: [] })), []);
  assert.deepEqual(kinds(run({ images: 0, iframes: 2, elements: ['x-y'] })), ['native-frame']);
  assert.equal(replayReport(report({}), undefined, engine).native, null);
  assert.match(renderMarkdown([run({ images: 3, iframes: 0, elements: [] })].map((r) => ({ ...r, file: 'f' })), []), /\| 3 \|/);
});
