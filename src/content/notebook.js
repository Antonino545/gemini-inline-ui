// Turns a Jupyter notebook (.ipynb, nbformat 4) into something Gemini can actually read:
// a compact Markdown document plus the notebook's figures as real image files.
//
// Uploaded raw, a data-analysis notebook is mostly noise to Gemini: plots are huge base64
// strings it can't see as pictures, DataFrames are bulky HTML, and both eat the context
// window. digestNotebook() keeps the narrative (markdown + code + short outputs), turns
// DataFrame HTML into Markdown tables, and lifts PNG/JPEG outputs out as attachments.
// Pure (no DOM), so it runs in the content script and in Node tests alike.
(function (root) {
  'use strict';

  const DEFAULTS = {
    maxImages: 9, // Gemini takes at most 10 files per prompt: 9 images + the Markdown file
    maxPerSheet: 4, // beyond maxImages figures, combine up to this many per image (2x2 grid)
    maxTextOutputLines: 30,
    maxTextOutputChars: 2500,
    maxCodeLines: 150,
    maxTableRows: 25,
    maxTableCols: 14
  };

  function joinSource(src) {
    return Array.isArray(src) ? src.join('') : String(src || '');
  }

  const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ', apos: "'" };
  function decodeEntities(s) {
    return s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') {
        const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e.toLowerCase()] !== undefined ? ENTITIES[e.toLowerCase()] : m;
    });
  }

  function cellText(html) {
    return decodeEntities(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ''))
      .replace(/\s+/g, ' ')
      .replace(/\|/g, '\\|')
      .trim();
  }

  // pandas DataFrame HTML -> Markdown table. Returns null when there is no <table>.
  function htmlTableToMarkdown(html, opts) {
    const table = String(html).match(/<table[\s\S]*?<\/table>/i);
    if (!table) return null;
    const rows = [];
    const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    let m;
    while ((m = rowRe.exec(table[0]))) {
      const cells = [];
      const cellRe = /<(t[hd])[^>]*>([\s\S]*?)<\/\1>/gi;
      let c;
      while ((c = cellRe.exec(m[1]))) cells.push(cellText(c[2]));
      if (cells.length) rows.push(cells);
    }
    if (rows.length === 0) return null;
    // pandas emits an extra header row for the index name; merge empty-ish header rows.
    let header = rows[0];
    let body = rows.slice(1);
    if (body.length && body[0].every((x, i) => i === 0 ? true : x === '') && body[0][0]) {
      header = header.map((h, i) => (i === 0 && !h ? body[0][0] : h));
      body = body.slice(1);
    }
    const width = Math.min(opts.maxTableCols, Math.max(header.length, ...body.map((r) => r.length)));
    const pad = (r) => Array.from({ length: width }, (_, i) => (r[i] === undefined ? '' : r[i]));
    const shownBody = body.slice(0, opts.maxTableRows);
    const lines = [
      `| ${pad(header).join(' | ')} |`,
      `| ${Array(width).fill('---').join(' | ')} |`,
      ...shownBody.map((r) => `| ${pad(r).join(' | ')} |`)
    ];
    const notes = [];
    if (body.length > shownBody.length) notes.push(`${body.length - shownBody.length} more rows not shown`);
    const fullWidth = Math.max(header.length, ...body.map((r) => r.length));
    if (fullWidth > width) notes.push(`${fullWidth - width} more columns not shown`);
    const shape = String(html).match(/(\d+)\s+rows\s*[×x]\s*(\d+)\s+columns/i);
    if (shape) notes.push(`full shape: ${shape[1]} rows × ${shape[2]} columns`);
    return lines.join('\n') + (notes.length ? `\n\n_(${notes.join('; ')})_` : '');
  }

  function truncateText(text, opts) {
    let t = String(text || '').replace(/\r\n/g, '\n').replace(/\n+$/, '');
    let note = '';
    const lines = t.split('\n');
    if (lines.length > opts.maxTextOutputLines) {
      t = lines.slice(0, opts.maxTextOutputLines).join('\n');
      note = `… (${lines.length - opts.maxTextOutputLines} more lines)`;
    }
    if (t.length > opts.maxTextOutputChars) {
      t = t.slice(0, opts.maxTextOutputChars);
      note = '… (output truncated)';
    }
    return note ? `${t}\n${note}` : t;
  }

  // Strips ANSI colour codes from tracebacks.
  const ANSI_RE = new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g');
  function stripAnsi(s) {
    return String(s).replace(ANSI_RE, '');
  }

  function fence(lang, body) {
    // Use a fence longer than any backtick run inside the body.
    const longest = (String(body).match(/`+/g) || []).reduce((a, b) => Math.max(a, b.length), 0);
    const ticks = '`'.repeat(Math.max(3, longest + 1));
    return `${ticks}${lang}\n${body}\n${ticks}`;
  }

  // Plotly stores arrays either plainly or as {dtype, bdata} (base64 typed arrays, Plotly 6+).
  const DTYPES = { f8: Float64Array, f4: Float32Array, i1: Int8Array, u1: Uint8Array, i2: Int16Array, u2: Uint16Array, i4: Int32Array, u4: Uint32Array };
  function plotlyArray(v) {
    if (Array.isArray(v)) return v;
    if (v && typeof v === 'object' && typeof v.bdata === 'string' && DTYPES[v.dtype]) {
      try {
        const bin = atob(v.bdata);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
        const Ctor = DTYPES[v.dtype];
        return Array.from(new Ctor(bytes.buffer, 0, Math.floor(bytes.length / Ctor.BYTES_PER_ELEMENT)));
      } catch (_) {
        return null;
      }
    }
    return null;
  }

  function fmt(x) {
    if (typeof x !== 'number' || !Number.isFinite(x)) return String(x);
    const a = Math.abs(x);
    return a !== 0 && (a < 0.001 || a >= 1e6) ? x.toExponential(3) : String(Math.round(x * 1000) / 1000);
  }

  function describeValues(vals) {
    if (!vals || !vals.length) return { n: 0, text: '–' };
    const nums = vals.filter((v) => typeof v === 'number' && Number.isFinite(v));
    if (nums.length === vals.length) {
      const min = Math.min(...nums);
      const max = Math.max(...nums);
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      return { n: vals.length, min: fmt(min), max: fmt(max), mean: fmt(mean) };
    }
    const cats = Array.from(new Set(vals.map(String)));
    return { n: vals.length, text: cats.slice(0, 8).join(', ') + (cats.length > 8 ? ` … (${cats.length} distinct)` : '') };
  }

  function plotlyTitle(layout, key) {
    const t = layout && (key ? layout[key] && layout[key].title : layout.title);
    return typeof t === 'string' ? t : t && typeof t.text === 'string' ? t.text : '';
  }

  // Interactive Plotly output has no picture in the notebook, only data: summarise it so
  // Gemini can still reason about what the chart shows.
  function summarizePlotly(fig, k) {
    const layout = fig.layout || {};
    const title = plotlyTitle(layout);
    const traces = Array.isArray(fig.data) ? fig.data : [];
    const lines = [`**Interactive chart ${k}** _(Plotly${title ? `: "${title}"` : ''}; no image in the notebook, data summary below)_`, ''];
    traces.forEach((t, i) => {
      const type = t.type || 'scatter';
      const name = t.name ? ` "${t.name}"` : '';
      if (Array.isArray(t.dimensions)) {
        lines.push(`Trace ${i + 1}: \`${type}\`${name} with ${t.dimensions.length} dimensions`, '');
        lines.push('| dimension | n | min | max | mean / values |', '| --- | --- | --- | --- | --- |');
        t.dimensions.forEach((d) => {
          const s = describeValues(plotlyArray(d.values));
          lines.push(`| ${String(d.label || '').replace(/\|/g, '\\|')} | ${s.n} | ${s.min || ''} | ${s.max || ''} | ${s.mean || s.text || ''} |`);
        });
        const color = t.line && plotlyArray(t.line.color);
        if (color && color.length) {
          const c = describeValues(color);
          lines.push('', `Line colour encodes a value ranging ${c.min} to ${c.max} (mean ${c.mean}).`);
        }
        lines.push('');
        return;
      }
      const x = plotlyArray(t.x);
      const y = plotlyArray(t.y);
      const sx = describeValues(x);
      const sy = describeValues(y);
      const xr = sx.min !== undefined ? `x ${sx.min} … ${sx.max}` : x ? `x: ${sx.text}` : '';
      const yr = sy.min !== undefined ? `y ${sy.min} … ${sy.max} (mean ${sy.mean})` : y ? `y: ${sy.text}` : '';
      lines.push(`Trace ${i + 1}: \`${type}\`${name}, ${Math.max(sx.n, sy.n)} points${xr ? `; ${xr}` : ''}${yr ? `; ${yr}` : ''}`);
    });
    const xa = plotlyTitle(layout, 'xaxis');
    const ya = plotlyTitle(layout, 'yaxis');
    if (xa || ya) lines.push('', `Axes: x = ${xa || '?'}, y = ${ya || '?'}`);
    return lines.join('\n');
  }

  function digestNotebook(notebook, options) {
    const opts = Object.assign({}, DEFAULTS, options || {});
    const nb = typeof notebook === 'string' ? JSON.parse(notebook) : notebook;
    if (!nb || !Array.isArray(nb.cells)) {
      throw new Error('Not a Jupyter notebook (no "cells" array).');
    }
    const lang =
      (nb.metadata && nb.metadata.language_info && nb.metadata.language_info.name) ||
      (nb.metadata && nb.metadata.kernelspec && nb.metadata.kernelspec.language) ||
      'python';
    const title = opts.title || 'Notebook';

    const out = [`# ${title}`, ''];
    const images = [];
    const stats = { cells: nb.cells.length, codeCells: 0, markdownCells: 0, equations: 0, figures: 0, figuresAttached: 0, attachments: 0, sheets: 0, tables: 0, interactiveCharts: 0, widgets: 0, errors: 0 };
    // Figures are numbered in order but only referenced at the end, once we know whether
    // they fit as single images or must be combined into sheets.
    const figures = [];
    const figToken = (n) => `\u0000FIG${n}\u0000`;
    let codeIndex = 0;

    nb.cells.forEach((cell) => {
      const src = joinSource(cell.source).replace(/\s+$/, '');
      if (cell.cell_type === 'markdown') {
        stats.markdownCells += 1;
        const eqMatches = src.match(/\$\$[\s\S]+?\$\$|\$[^\s$\n][^$\n]*?\$/g);
        if (eqMatches) stats.equations += eqMatches.length;
        // Inline attachments (pasted images in markdown) are dropped; keep the text.
        if (src) out.push(src.replace(/!\[[^\]]*\]\(attachment:[^)]+\)/g, '_[image]_'), '');
        return;
      }
      if (cell.cell_type !== 'code') return;
      stats.codeCells += 1;
      codeIndex += 1;
      const label = `In [${cell.execution_count != null ? cell.execution_count : codeIndex}]`;
      let code = src;
      const codeLines = code.split('\n');
      if (codeLines.length > opts.maxCodeLines) {
        code = codeLines.slice(0, opts.maxCodeLines).join('\n') + `\n# … ${codeLines.length - opts.maxCodeLines} more lines`;
      }
      if (code) out.push(`**${label}**`, fence(lang, code), '');

      (cell.outputs || []).forEach((o) => {
        if (o.output_type === 'stream') {
          const t = truncateText(joinSource(o.text), opts);
          if (t) out.push(fence('text', t), '');
          return;
        }
        if (o.output_type === 'error') {
          stats.errors += 1;
          const tb = stripAnsi((o.traceback || []).slice(-3).join('\n'));
          out.push(`**Error: ${o.ename}: ${stripAnsi(o.evalue || '')}**`, fence('text', truncateText(tb, opts)), '');
          return;
        }
        const data = o.data || {};
        const img = ['image/png', 'image/jpeg'].find((t) => data[t]);
        if (img) {
          stats.figures += 1;
          const n = stats.figures;
          // matplotlib's "<Figure size 640x480 with 1 Axes>" says nothing; keep real captions.
          const plain = data['text/plain'] ? joinSource(data['text/plain']).replace(/\s+/g, ' ').trim() : '';
          const caption = plain && !/^<(Figure|Axes|matplotlib)\b/.test(plain) ? ` — ${plain.slice(0, 160)}` : '';
          figures.push({ n, mime: img, base64: joinSource(data[img]).replace(/\s+/g, ''), caption });
          out.push(figToken(n), '');
          return;
        }
        const plotly = data['application/vnd.plotly.v1+json'];
        if (plotly) {
          stats.interactiveCharts += 1;
          out.push(summarizePlotly(plotly, stats.interactiveCharts), '');
          return;
        }
        if (data['application/vnd.jupyter.widget-view+json']) {
          stats.widgets += 1;
          const plain = data['text/plain'] ? joinSource(data['text/plain']).replace(/\s+/g, ' ').trim().slice(0, 200) : '';
          out.push(`_(interactive widget output, not captured${plain ? `: ${plain}` : ''})_`, '');
          return;
        }
        if (data['image/svg+xml']) {
          stats.figures += 1;
          out.push(`**Figure ${stats.figures}** _(SVG figure, not attached)_`, '');
          return;
        }
        if (data['text/html']) {
          const table = htmlTableToMarkdown(joinSource(data['text/html']), opts);
          if (table) {
            stats.tables += 1;
            out.push(`**Table ${stats.tables}** (output of ${label})`, '', table, '');
            return;
          }
        }
        if (data['text/markdown']) {
          out.push(joinSource(data['text/markdown']), '');
          return;
        }
        if (data['text/plain']) {
          const t = truncateText(joinSource(data['text/plain']), opts);
          if (t) out.push(fence('text', t), '');
        }
      });
    });

    // Attach figures: one image each when they fit, otherwise labelled sheets of several.
    const capacity = opts.maxImages * opts.maxPerSheet;
    const attachable = figures.slice(0, capacity);
    const perImage = attachable.length <= opts.maxImages ? 1 : Math.ceil(attachable.length / opts.maxImages);
    const where = new Map();
    for (let i = 0; i < attachable.length; i += perImage) {
      const group = attachable.slice(i, i + perImage);
      if (group.length === 1) {
        const f = group[0];
        const name = `figure-${f.n}.${f.mime === 'image/png' ? 'png' : 'jpg'}`;
        images.push({ name, mime: f.mime, base64: f.base64 });
        where.set(f.n, `attached image \`${name}\``);
      } else {
        const name = `figures-${group[0].n}-${group[group.length - 1].n}.png`;
        images.push({ name, mime: 'image/png', sheet: group.map((f) => ({ label: `Figure ${f.n}`, mime: f.mime, base64: f.base64 })) });
        group.forEach((f, k) => where.set(f.n, `panel ${k + 1} of attached image \`${name}\`, labelled "Figure ${f.n}"`));
        stats.sheets += 1;
      }
    }
    stats.figuresAttached = attachable.length;
    stats.attachments = images.length;
    let markdown = out.join('\n');
    figures.forEach((f) => {
      const ref = where.has(f.n)
        ? `**Figure ${f.n}** (${where.get(f.n)})${f.caption}`
        : `**Figure ${f.n}** _(not attached: more than ${capacity} figures)_${f.caption}`;
      markdown = markdown.replace(figToken(f.n), ref);
    });

    return { markdown: markdown.replace(/\n{3,}/g, '\n\n').trim() + '\n', images, stats, language: lang };
  }

  // The instruction placed in Gemini's message box together with the attachments.
  function notebookPrompt(fileName, stats, mode) {
    const nFig = stats.figuresAttached;
    let figs = ' (it has no figures)';
    if (nFig && stats.sheets) {
      figs = ` plus its ${nFig} figures combined into ${stats.attachments} images (each panel is labelled "Figure N", matching the Markdown)`;
    } else if (nFig) {
      figs = ` plus its ${nFig} figure${nFig === 1 ? '' : 's'} as images (figure-1, figure-2, …)`;
    }
    const base = `I attached my data-analysis notebook "${fileName}" converted to Markdown (code, outputs and ${stats.tables} result table${stats.tables === 1 ? '' : 's'})${figs}. Do NOT generate an image. `;
    if (mode === 'audit') {
      return (
        base +
        'Audit this notebook thoroughly for bugs and methodology issues: ' +
        '1) Output a `metrics` JSON block summarizing code quality / risk checks ({"kpis":[{"label","value","sub"}],"bars":[{"label","value","max","color"}]}). ' +
        '2) Check for data leakage, train/test split mistakes, missing NaN/dtype handling, shape mismatches, silent broadcasting, and misleading plots; cite exact In [n] cells.'
      );
    }
    if (mode === 'quiz') {
      return (
        base +
        'Help me test my understanding of this notebook: ' +
        '1) Output an interactive `quiz` JSON block ([{"type":"mcq|truefalse|short","q":"...","options":[...],"answer":0,"explanation":"..."}]) covering its algorithms, equations, plots, and edge cases. ' +
        '2) Add a short `flashcards` JSON array ([{front,back,tag}]) of the key concepts and formulas used.'
      );
    }
    return (
      `I attached my data-analysis notebook "${fileName}" converted to Markdown (code, outputs and ${stats.tables} result table${stats.tables === 1 ? '' : 's'})${figs}. ` +
      'Help me understand it. Do NOT generate an image. ' +
      '1) Start with a `flow` code block of the analysis pipeline as JSON: {"title":"...","steps":["Load ...",{"title":"Clean","desc":"..."},"..."]}. ' +
      '2) Walk through it section by section in plain language; for each Figure N explain what it shows and what to conclude from it, and for key tables summarize what the numbers mean (when it helps, add a `table` JSON block {"title":"...","columns":[...],"rows":[[...]]} or a `chart` JSON block {"type":"bar|line","title":"...","labels":[...],"datasets":[{"label":"...","data":[...]}]}). ' +
      '3) Point out anything questionable (data leakage, wrong assumptions, misleading plots, errors).'
    );
  }

  const api = { digestNotebook, htmlTableToMarkdown, notebookPrompt, DEFAULTS };
  root.GeminiInlineNotebook = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
