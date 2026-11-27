import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { digestNotebook, htmlTableToMarkdown, notebookPrompt } = require('../src/content/notebook.js');
const fixture = readFileSync(new URL('./fixtures/analysis.ipynb', import.meta.url), 'utf8');

test('notebook: keeps markdown and code, labels cells In [n]', () => {
  const { markdown, stats } = digestNotebook(fixture, { title: 'analysis.ipynb' });
  assert.match(markdown, /^# analysis\.ipynb/);
  assert.match(markdown, /# Penguins EDA/);
  assert.match(markdown, /\*\*In \[1\]\*\*\n```python\nimport pandas as pd/);
  assert.equal(stats.codeCells, 4);
  assert.equal(stats.markdownCells, 1);
});

test('notebook: DataFrame HTML becomes a Markdown table with shape note, entities decoded', () => {
  const { markdown, stats } = digestNotebook(fixture);
  assert.equal(stats.tables, 1);
  assert.match(markdown, /\| id \| species \| bill_length_mm \| body_mass_g \|/);
  assert.match(markdown, /\| 1 \| Adelie & co \| 39\.5 \| 3800\.0 \|/);
  assert.match(markdown, /full shape: 344 rows × 3 columns/);
  assert.ok(!markdown.includes('<table'), 'no raw HTML left');
});

test('notebook: figures are extracted as attachments, not left as base64 in the text', () => {
  const { markdown, images, stats } = digestNotebook(fixture);
  assert.equal(stats.figures, 1);
  assert.equal(images.length, 1);
  assert.equal(images[0].name, 'figure-1.png');
  assert.equal(images[0].mime, 'image/png');
  assert.ok(!/\s/.test(images[0].base64), 'base64 newlines removed');
  assert.ok(Buffer.from(images[0].base64, 'base64').subarray(1, 4).toString() === 'PNG');
  assert.match(markdown, /\*\*Figure 1\*\* \(attached image `figure-1\.png`\)/);
  assert.match(markdown, /`figure-1\.png`\)\n/, 'no empty caption for matplotlib figures');
  assert.ok(!markdown.includes('iVBOR'), 'no base64 in the markdown');
});

test('notebook: long outputs are truncated and errors are summarised without ANSI codes', () => {
  const { markdown, stats } = digestNotebook(fixture);
  assert.match(markdown, /more lines\)/);
  assert.equal(stats.errors, 1);
  assert.match(markdown, /\*\*Error: KeyError: 'missing_col'\*\*/);
  assert.ok(!markdown.includes('\u001b['));
});

test('notebook: more figures than the limit are combined into labelled sheets, never silently dropped', () => {
  const nb = JSON.parse(fixture);
  const fig = nb.cells[3].outputs[1];
  nb.cells[3].outputs = [fig, fig, fig];
  const { images, stats, markdown } = digestNotebook(nb, { maxImages: 2 });
  assert.equal(stats.figuresAttached, 3);
  assert.equal(images.length, 2);
  assert.equal(images[0].name, 'figures-1-2.png');
  assert.deepEqual(images[0].sheet.map((p) => p.label), ['Figure 1', 'Figure 2']);
  assert.equal(images[1].name, 'figure-3.png');
  assert.match(markdown, /\*\*Figure 2\*\* \(panel 2 of attached image `figures-1-2\.png`, labelled "Figure 2"\)/);
  assert.match(notebookPrompt('x.ipynb', stats), /combined into 2 images/);
});

test('notebook: beyond images × panels the extra figures are reported, not lost silently', () => {
  const nb = JSON.parse(fixture);
  const fig = nb.cells[3].outputs[1];
  nb.cells[3].outputs = [fig, fig, fig];
  const { images, stats, markdown } = digestNotebook(nb, { maxImages: 1, maxPerSheet: 2 });
  assert.equal(images.length, 1);
  assert.equal(stats.figuresAttached, 2);
  assert.match(markdown, /\*\*Figure 3\*\* _\(not attached: more than 2 figures\)_/);
});

test('notebook: Plotly output (incl. base64 typed arrays) becomes a data summary; widgets get a note', () => {
  const f8 = (arr) => ({ dtype: 'f8', bdata: Buffer.from(new Float64Array(arr).buffer).toString('base64') });
  const nb = JSON.parse(fixture);
  nb.cells.push({ cell_type: 'code', execution_count: 9, metadata: {}, source: 'px.parallel_coordinates(df)', outputs: [
    { output_type: 'display_data', metadata: {}, data: { 'application/vnd.plotly.v1+json': {
      data: [{ type: 'parcoords', dimensions: [{ label: 'Wall thickness', values: f8([0.1, 0.2, 0.3]) }, { label: 'Window', values: { dtype: 'u1', bdata: Buffer.from([0, 1, 2]).toString('base64') } }], line: { color: f8([10, 20, 30]) } },
        { type: 'scatter', name: 'fit', x: [1, 2, 3], y: [2, 4, 9] }],
      layout: { title: { text: 'Design space' }, xaxis: { title: { text: 'iter' } } } } } },
    { output_type: 'execute_result', metadata: {}, data: { 'application/vnd.jupyter.widget-view+json': { model_id: 'x' }, 'text/plain': 'VBox(children=(FloatSlider(value=0.1),))' } }
  ] });
  const { markdown, stats } = digestNotebook(nb);
  assert.equal(stats.interactiveCharts, 1);
  assert.equal(stats.widgets, 1);
  assert.match(markdown, /\*\*Interactive chart 1\*\* _\(Plotly: "Design space"/);
  assert.match(markdown, /\| Wall thickness \| 3 \| 0\.1 \| 0\.3 \| 0\.2 \|/);
  assert.match(markdown, /\| Window \| 3 \| 0 \| 2 \| 1 \|/);
  assert.match(markdown, /Line colour encodes a value ranging 10 to 30/);
  assert.match(markdown, /Trace 2: `scatter` "fit", 3 points; x 1 … 3; y 2 … 9/);
  assert.match(markdown, /interactive widget output, not captured: VBox/);
});

test('notebook: rejects non-notebook JSON, prompt mentions figures, asks for a flow and no quiz', () => {
  assert.throws(() => digestNotebook('{"a":1}'), /Not a Jupyter notebook/);
  const p = notebookPrompt('eda.ipynb', { figuresAttached: 2, tables: 1 });
  assert.match(p, /"eda\.ipynb"/);
  assert.match(p, /2 figures/);
  assert.match(p, /`flow`/);
  assert.doesNotMatch(p, /quiz/i);
  assert.equal(htmlTableToMarkdown('<p>no table</p>', { maxTableRows: 5, maxTableCols: 5 }), null);
});

test('notebook: supports audit and quiz prompt modes', () => {
  const audit = notebookPrompt('eda.ipynb', { figuresAttached: 1, tables: 0 }, 'audit');
  assert.match(audit, /`metrics` JSON/);
  assert.match(audit, /data leakage/i);
  const quiz = notebookPrompt('eda.ipynb', { figuresAttached: 0, tables: 1 }, 'quiz');
  assert.match(quiz, /`quiz` JSON/);
  assert.match(quiz, /`flashcards`/);
});

test('auto-UI: mentioning a notebook routes to the notebook explanation directive', () => {
  const P = require('../src/shared/protocol.js');
  assert.match(P.detectIntentDirective('can you explain my jupyter notebook?'), /`flow`/);
  assert.doesNotMatch(P.detectIntentDirective('can you explain my jupyter notebook?'), /quiz/i);
  assert.match(P.detectIntentDirective('spiegami questo notebook jupyter'), /data-analysis notebook/);
  assert.equal(P.detectIntentDirective(notebookPrompt('x.ipynb', { figuresAttached: 1, tables: 0 })), null, 'chip prompt is not double-routed');
});

// Optional: check real notebooks without committing them, e.g.
//   NOTEBOOK_SAMPLES="$HOME/Downloads/a.ipynb:$HOME/Downloads/b.ipynb" npm test
const samples = (process.env.NOTEBOOK_SAMPLES || '').split(':').filter(Boolean);
for (const path of samples) {
  test(`real notebook ${path.split('/').pop()}: converts cleanly`, () => {
    const { markdown, images, stats } = digestNotebook(readFileSync(path, 'utf8'), { title: path.split('/').pop() });
    assert.ok(!/<(table|div|style|script)\b/i.test(markdown), 'no raw HTML left');
    assert.ok(!/[A-Za-z0-9+/]{300,}/.test(markdown), 'no base64 left in the text');
    assert.ok(images.length <= 9, 'within Gemini attachment limit');
    assert.equal(stats.figuresAttached + (markdown.match(/not attached: more than/g) || []).length, stats.figures, 'every figure attached or reported');
    assert.ok(markdown.length < 400 * 1024, 'markdown stays compact');
  });
}
