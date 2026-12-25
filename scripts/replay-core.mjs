// Runs captured Gemini replies (dev-extension/) through the current classifier, parsers and
// templates. Pure apart from loading the engine, so tests/capture.test.mjs can use it.
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);

export function loadEngine() {
  const P = require('../src/shared/protocol.js');
  globalThis.GeminiInlineUIProtocol = P;
  // Same load order as sandbox.html: base.js first, then every format file.
  const dir = new URL('../src/sandbox/templates/', import.meta.url);
  const load = (name) => require(fileURLToPath(new URL(name, dir)));
  load('base.js');
  readdirSync(dir).filter((n) => n.endsWith('.js') && n !== 'base.js').forEach(load);
  require('../src/vendor/chess.js');
  return { P, T: globalThis.GeminiInlineTemplates };
}

// Mirrors BUILDERS in sandbox.js, which only runs in a browser.
export function buildersFor({ P, T }) {
  const raw = (build) => (code) => ({ ok: true, html: build(code) });
  const spec = (parse, build, key = 'spec') => (code) => {
    const res = parse(code);
    return res.ok ? { ok: true, html: build(res[key]) } : { ok: false, error: res.error };
  };
  return {
    html: raw((code) => code),
    svg: raw(T.buildSvgHtml),
    mermaid: raw(T.buildMermaidHtml),
    markmap: raw(T.buildMarkmapHtml),
    flashcards: spec(P.parseFlashcards, T.buildFlashcardsHtml, 'cards'),
    chart: spec(P.parseChartSpec, T.buildChartHtml),
    plot: spec(P.parsePlotSpec, T.buildPlotHtml),
    trace: spec(P.parseTraceSpec, T.buildTraceHtml),
    graph: spec(P.parseGraphSpec, T.buildGraphHtml),
    table: spec(P.parseTableSpec, T.buildTableHtml),
    flow: spec(P.parseFlowSpec, T.buildFlowHtml),
    metrics: spec(P.parseMetricsSpec, T.buildMetricsHtml),
    quiz: spec(P.parseQuizSpec, T.buildQuizHtml),
    schema: spec(P.parseSchemaSpec, T.buildSchemaHtml),
    travel: spec(P.parseTravelSpec, T.buildTravelHtml),
    recipe: spec(P.parseRecipeSpec, T.buildRecipeHtml),
    ui: spec(P.parseUiSpec, T.buildUiHtml)
  };
}

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isWidget = (w) =>
  isObject(w) && typeof w.badge === 'string' && ['ok', 'error', 'loading'].includes(w.status) && typeof w.error === 'string';

// Returns an error message, or null when the report can be replayed.
export function validateReport(r) {
  if (!isObject(r)) return 'not an object';
  if (r.schema !== 1) return `unsupported schema ${JSON.stringify(r.schema)}`;
  if (typeof r.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(r.id)) return 'bad id';
  if (typeof r.capturedAt !== 'string') return 'bad capturedAt';
  if (typeof r.prompt !== 'string' || typeof r.text !== 'string') return 'bad prompt or text';
  const uiOk = (x) => x.widget === null || isWidget(x.widget);
  if (!Array.isArray(r.blocks) || !r.blocks.every((b) => isObject(b) && typeof b.label === 'string' && typeof b.text === 'string' && uiOk(b))) {
    return 'bad blocks';
  }
  if (!Array.isArray(r.tables) || !r.tables.every((t) => isObject(t) && Array.isArray(t.rows) && uiOk(t))) return 'bad tables';
  if (!Array.isArray(r.otherWidgets) || !r.otherWidgets.every(isWidget)) return 'bad otherWidgets';
  if (!Number.isInteger(r.stuckCards)) return 'bad stuckCards';
  return null;
}

// promptEntry: the entry of tests/live/prompts.json, or undefined for a manual ID.
// expect: null = explore only; [] = no widget; ["a|b", "c"] = (a or b) and c.
export function replayReport(report, promptEntry, engine) {
  const builders = buildersFor(engine);
  const issues = [];
  const add = (level, kind, detail) => issues.push({ level, kind, detail });

  const blocks = report.blocks.map((b, i) => {
    const where = `block ${i + 1}`;
    const { format, mode } = engine.P.classifyCodeBlock(b.label, b.text, engine.P.DEFAULT_SETTINGS);
    const detected = mode !== 'ignore';
    let replay = { ok: true, error: '' };
    if (detected) {
      try {
        const res = builders[format](b.text);
        replay = { ok: res.ok, error: res.ok ? '' : String(res.error) };
      } catch (err) {
        replay = { ok: false, error: `exception: ${err.message}` };
      }
      if (!replay.ok) add('fail', 'parse-failure', `${where} (${format}): ${replay.error}`);
    }
    if (b.widget && b.widget.status === 'error') {
      add('fail', 'live-error', `${where}: ${b.widget.error}${replay.ok ? ' (not reproduced by the replay: check it in replay.html)' : ''}`);
    }
    if (b.widget && b.widget.status === 'loading') {
      add('warn', 'still-loading', `${where}: normal if it was off screen when saved`);
    }
    if (b.widget && !detected) add('warn', 'code-changed', `${where}: was a widget live, ignored by the current code`);
    if (!b.widget && mode === 'auto-render') add('warn', 'not-rendered-live', `${where} (${format}): detected by the replay but no widget was on the page`);
    return { label: b.label, text: b.text, widget: b.widget, format: detected ? format : null, mode, replay };
  });

  [...report.tables.map((t) => t.widget), ...report.otherWidgets]
    .filter((w) => w && w.status === 'error')
    .forEach((w) => add('fail', 'live-error', `${w.badge}: ${w.error}`));
  if (report.stuckCards > 0) add('fail', 'stuck-card', `${report.stuckCards} loading card(s) left after the reply ended`);

  // Older captures don't have it.
  const native = isObject(report.native) ? report.native : null;
  if (native && native.iframes > 0) add('warn', 'native-frame', `${native.iframes} embedded frame(s) of Gemini's own: Canvas or a built-in simulator?`);

  const detected = blocks.map((b) => b.format).filter(Boolean);
  const expect = promptEntry ? promptEntry.expect : null;
  if (expect && expect.length === 0) {
    detected.forEach((f) => add('fail', 'false-positive', `unexpected ${f} widget`));
    const extra = report.otherWidgets.length + report.tables.filter((t) => t.widget).length;
    if (extra) add('fail', 'false-positive', `${extra} widget(s) built from plain text`);
  } else if (expect) {
    expect.forEach((alt) => {
      if (alt.split('|').some((f) => detected.includes(f))) return;
      const note = report.tables.length && alt.split('|').includes('table') ? ' (Gemini wrote a plain Markdown table)' : '';
      add('fail', 'wrong-format', `expected ${alt}, got ${detected.join(', ') || 'none'}${note}`);
    });
  }

  return {
    id: report.id,
    capturedAt: report.capturedAt,
    prompt: report.prompt,
    expect,
    check: promptEntry ? promptEntry.check : '',
    detected,
    blocks,
    text: report.text,
    tables: report.tables,
    otherWidgets: report.otherWidgets,
    native,
    issues,
    failed: issues.some((x) => x.level === 'fail')
  };
}

const cell = (s) => String(s).replace(/\s+/g, ' ').replace(/([\\|`<>*_[\]])/g, '\\$1');

export function renderMarkdown(results, skipped) {
  const expected = (e) => (e === null ? 'explore' : e.length ? e.join(' + ') : 'no widget');
  const live = (r) =>
    [...r.blocks, ...r.tables].map((x) => x.widget).concat(r.otherWidgets).filter(Boolean).map((w) => w.status).join(', ') || '-';
  const replay = (r) => r.blocks.filter((b) => b.format).map((b) => (b.replay.ok ? 'ok' : 'error')).join(', ') || '-';
  const lines = [
    '# Replay report',
    '',
    `${results.length} replayed, ${results.filter((r) => r.failed).length} failed, ${skipped.length} skipped.`,
    '',
    '| ID | Saved | Expected | Detected | Images | Live | Replay | Result | Issues |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...results.map((r) =>
      [r.id, r.capturedAt, expected(r.expect), r.detected.join(', ') || 'none', r.native ? String(r.native.images) : '-', live(r), replay(r), r.failed ? 'FAIL' : 'ok',
        r.issues.map((x) => `${x.level} ${x.kind}: ${x.detail}`).join('; ') || '-']
        .map(cell).join(' | ')
    ).map((row) => `| ${row} |`)
  ];
  if (skipped.length) lines.push('', '## Skipped files', '', ...skipped.map((s) => `- ${cell(s.file)}: ${cell(s.reason)}`));
  return `${lines.join('\n')}\n`;
}
