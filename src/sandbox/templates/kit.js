// The `giu` kit: standard elements for LLM-written `html` widgets, so they only have to write
// what is unique to them. Injected only when the code calls it (see usesKit).
//   giu.app({title, inputs, compute})  sliders + KPI cards + charts + table, recomputed on input
//   giu.sliders / giu.kpis / giu.chart / giu.table (el, spec)  single elements; call again to update
(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }

  const CHART_JS =
    '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.6.1/dist/chart.umd.min.js" integrity="sha384-Emf5ZVIUiarAdhkgtqK+5/Z5qIvM6QoVrS+qAVtfyZVuD5lIHrac0me485+Antp0" crossorigin="anonymous"></script>';

  const KIT_CSS = `
  .giu-app { display: flex; flex-direction: column; gap: 18px; }
  .giu-title { font-size: 16px; font-weight: 600; color: #f4f4f8; margin: 0; }
  .giu-sub, .giu-note { font-size: 12px; color: #8b8ca3; margin: 3px 0 0; }
  .giu-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; }
  .giu-card { background: #161622; border: 1px solid #2b2638; border-radius: 12px; padding: 12px 14px; min-width: 0; }
  .giu-kpi { background: #161622; border-radius: 10px; padding: 10px 14px; min-width: 0; }
  .giu-inputs { border-top: 1px solid #262338; padding-top: 16px; }
  .giu-kpi-label { font-size: 11.5px; color: #8b8ca3; }
  .giu-kpi-value { font-size: 20px; font-weight: 700; color: #f4f4f8; margin-top: 2px; overflow-wrap: anywhere; }
  .giu-kpi-sub { font-size: 11.5px; color: #8b8ca3; margin-top: 2px; }
  .giu-sliders { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px 18px; }
  .giu-slider { display: block; font-size: 12.5px; color: #d4d4e8; }
  .giu-slider-top { display: flex; justify-content: space-between; gap: 8px; }
  .giu-slider-value { font-weight: 600; color: #ddd6fe; font-variant-numeric: tabular-nums; }
  .giu-slider input { width: 100%; margin: 6px 0 0; accent-color: #8b5cf6; }
  .giu-charts { display: flex; flex-direction: column; gap: 14px; }
  .giu-chart-title { font-size: 13px; font-weight: 600; color: #f4f4f8; margin: 0 0 8px; }
  .giu-chart-box { position: relative; width: 100%; min-width: 0; height: 280px; }
  .giu-chart-box.split { height: 190px; }
  .giu-table-wrap { overflow-x: auto; border: 1px solid #262338; border-radius: 10px; }
  .giu-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  .giu-table th { background: #12121c; color: #c4b5fd; text-align: left; padding: 8px 12px; border-bottom: 1px solid #2b2638; }
  .giu-table td { padding: 7px 12px; border-bottom: 1px solid #222033; color: #e2e2ee; }
  .giu-table tr:last-child td { border-bottom: 0; }`;

  // Runs inside the widget: embedded as source, so it uses only its arguments and globals.
  function giuKit(window, document, unitOfLabel, groupByUnit, hoverLine, hoverMode) {
    const PALETTE = ['#8b5cf6', '#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#60a5fa'];
    const COLORS = { green: '#34d399', red: '#f87171', amber: '#fbbf24', yellow: '#fbbf24', blue: '#60a5fa', purple: '#8b5cf6', violet: '#8b5cf6', cyan: '#22d3ee', pink: '#f472b6' };
    const charts = new WeakMap();

    function node(tag, className, text) {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (text !== undefined && text !== null && text !== '') el.textContent = String(text);
      return el;
    }

    // Accepts an element, a selector or a bare id.
    function target(el) {
      if (el && typeof el === 'object') return el;
      const name = String(el || '');
      const found = document.getElementById(name.replace(/^#/, '')) || (/^[#.[a-z]/i.test(name) ? document.querySelector(name) : null);
      if (!found) throw new Error('giu: no element matches "' + name + '"');
      return found;
    }

    function color(value) {
      return COLORS[String(value || '').toLowerCase()] || value || '';
    }

    function show(value) {
      return typeof value === 'number' && Number.isFinite(value)
        ? value.toLocaleString(undefined, { maximumFractionDigits: 2 })
        : value === undefined || value === null ? '' : String(value);
    }

    function kpis(el, list) {
      const box = target(el);
      box.textContent = '';
      box.classList.add('giu-kpis');
      (list || []).forEach(function (k) {
        const card = node('div', 'giu-kpi');
        card.appendChild(node('div', 'giu-kpi-label', k.label));
        const value = node('div', 'giu-kpi-value', show(k.value));
        if (k.color) value.style.color = color(k.color);
        card.appendChild(value);
        if (k.sub) card.appendChild(node('div', 'giu-kpi-sub', k.sub));
        box.appendChild(card);
      });
    }

    function table(el, spec) {
      const box = target(el);
      box.textContent = '';
      box.classList.add('giu-table-wrap');
      const tbl = node('table', 'giu-table');
      const head = node('tr');
      (spec.columns || []).forEach(function (c) { head.appendChild(node('th', '', c)); });
      const thead = node('thead');
      thead.appendChild(head);
      tbl.appendChild(thead);
      const body = node('tbody');
      (spec.rows || []).forEach(function (r) {
        const tr = node('tr');
        r.forEach(function (c) { tr.appendChild(node('td', '', show(c))); });
        body.appendChild(tr);
      });
      tbl.appendChild(body);
      box.appendChild(tbl);
    }

    // Draws the sliders once and calls onChange(values) now and on every change. Positions are
    // remembered with the widget's progress.
    function sliders(el, inputs, onChange) {
      const box = target(el);
      box.textContent = '';
      box.classList.add('giu-sliders');
      const state = window.giuState;
      const saved = (state && state.initial && state.initial.giuInputs) || {};
      const values = {};
      (inputs || []).forEach(function (i) {
        const min = Number(i.min === undefined ? 0 : i.min);
        const max = Number(i.max === undefined ? 100 : i.max);
        const step = Number(i.step) > 0 ? Number(i.step) : (max - min) / 100 || 1;
        const start = typeof saved[i.id] === 'number' ? saved[i.id] : Number(i.value === undefined ? min : i.value);
        values[i.id] = Math.min(max, Math.max(min, start));

        const label = node('label', 'giu-slider');
        const top = node('span', 'giu-slider-top');
        top.appendChild(node('span', '', i.label || i.id));
        const out = node('span', 'giu-slider-value');
        top.appendChild(out);
        const input = node('input');
        input.type = 'range';
        input.min = min;
        input.max = max;
        input.step = step;
        input.value = values[i.id];
        const print = function () {
          const unit = i.unit || '';
          const before = /^[€$£¥]$/.test(unit);
          out.textContent = (before ? unit : '') + show(values[i.id]) + (before || !unit ? '' : (unit === '%' ? '' : ' ') + unit);
        };
        input.addEventListener('input', function () {
          values[i.id] = Number(input.value);
          print();
          if (state && state.save) state.save(Object.assign({}, state.initial, { giuInputs: values }));
          if (onChange) onChange(Object.assign({}, values));
        });
        print();
        label.appendChild(top);
        label.appendChild(input);
        box.appendChild(label);
      });
      if (onChange) onChange(Object.assign({}, values));
      return values;
    }

    function alpha(hex, a) {
      const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
      return m ? 'rgba(' + parseInt(m[1], 16) + ',' + parseInt(m[2], 16) + ',' + parseInt(m[3], 16) + ',' + a + ')' : hex;
    }

    // A dashed vertical line at one of the labels (spec.marker).
    const markerPlugin = {
      id: 'giuMarker',
      afterDatasetsDraw: function (chart) {
        const at = chart.giuMarker;
        const x = chart.scales && chart.scales.x;
        if (at === undefined || at === null || !x) return;
        const index = chart.data.labels.map(String).indexOf(String(at));
        if (index === -1) return;
        const ctx = chart.ctx;
        const px = x.getPixelForValue(index);
        ctx.save();
        ctx.strokeStyle = '#fbbf24';
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(px, chart.chartArea.top);
        ctx.lineTo(px, chart.chartArea.bottom);
        ctx.stroke();
        ctx.restore();
      }
    };

    // Same look and rules as the `chart` widget: one small chart per unit.
    function chart(el, spec) {
      const box = target(el);
      if (!window.Chart) {
        box.textContent = 'Chart unavailable (Chart.js did not load).';
        return;
      }
      const type = spec.type || 'line';
      const jsType = type === 'area' ? 'line' : type;
      const round = jsType === 'pie' || jsType === 'doughnut';
      const datasets = spec.datasets || [];
      const all = datasets.map(function (_, i) { return i; });
      const groups = jsType === 'bar' || jsType === 'line' ? groupByUnit(datasets, unitOfLabel) : [all];
      const styled = datasets.map(function (d, i) {
        const c = color(d.color) || PALETTE[i % PALETTE.length];
        return {
          label: d.label,
          data: d.data,
          borderColor: round ? '#161622' : c,
          borderWidth: 2,
          backgroundColor: round
            ? d.data.map(function (_, k) { return PALETTE[k % PALETTE.length]; })
            : jsType === 'bar' ? alpha(c, 0.82) : alpha(c, 0.24),
          borderRadius: jsType === 'bar' ? 5 : 0,
          fill: type === 'area' || jsType === 'radar',
          tension: 0.3,
          pointRadius: (d.data || []).length > 24 ? 0 : 3
        };
      });

      const key = JSON.stringify([jsType, groups]);
      const old = charts.get(box);
      if (old && old.key === key) {
        old.title.textContent = spec.title || '';
        old.list.forEach(function (c, g) {
          c.data.labels = spec.labels || [];
          c.data.datasets = groups[g].map(function (i) { return styled[i]; });
          c.giuMarker = spec.marker;
          c.update('none');
        });
        return;
      }
      if (old) old.list.forEach(function (c) { c.destroy(); });

      box.textContent = '';
      const title = node('div', 'giu-chart-title', spec.title);
      box.appendChild(title);
      const axis = { grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { color: '#9ca3af', font: { size: 11 } } };
      const list = groups.map(function (group) {
        const holder = node('div', 'giu-chart-box' + (groups.length > 1 ? ' split' : ''));
        const canvas = node('canvas');
        holder.appendChild(canvas);
        box.appendChild(holder);
        const c = new window.Chart(canvas, {
          type: jsType,
          data: { labels: spec.labels || [], datasets: group.map(function (i) { return styled[i]; }) },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            interaction: hoverMode(jsType),
            plugins: {
              legend: { labels: { color: '#e2e2ee', boxWidth: 12, font: { size: 12 } } },
              tooltip: { backgroundColor: '#1b1b29', borderColor: '#8b5cf6', borderWidth: 1, titleColor: '#f4f4f8', bodyColor: '#d4d4e8' }
            },
            scales: round ? {} : jsType === 'radar'
              ? { r: { grid: { color: 'rgba(255,255,255,0.12)' }, angleLines: { color: 'rgba(255,255,255,0.12)' }, pointLabels: { color: '#d4d4e8' }, ticks: { color: '#9ca3af', showLabelBackdrop: false } } }
              : { x: axis, y: Object.assign({ beginAtZero: jsType === 'bar' }, axis) }
          },
          plugins: [markerPlugin, hoverLine()]
        });
        c.giuMarker = spec.marker;
        return c;
      });
      charts.set(box, { key: key, list: list, title: title });
      if (spec.marker !== undefined) list.forEach(function (c) { c.update('none'); });
    }

    // compute(values) returns any of { kpis, chart, charts, table, note }.
    function app(options) {
      // Called from <head>: the body isn't there yet.
      if (!document.body) {
        document.addEventListener('DOMContentLoaded', function () { app(options); });
        return;
      }
      const host = options.target ? target(options.target) : document.body;
      const wrap = node('div', 'giu-app');
      if (options.title) {
        const head = node('div');
        head.appendChild(node('h2', 'giu-title', options.title));
        if (options.subtitle) head.appendChild(node('p', 'giu-sub', options.subtitle));
        wrap.appendChild(head);
      }
      const parts = {};
      // The place of each part is fixed; it is shown only while compute returns it.
      ['kpis', 'charts', 'inputs', 'table', 'note'].forEach(function (name) {
        const outer = node('div', name === 'charts' ? 'giu-charts' : name === 'inputs' ? 'giu-inputs' : name === 'note' ? 'giu-note' : '');
        wrap.appendChild(outer);
        parts[name] = outer;
      });
      host.appendChild(wrap);
      // The page's own CSS may reset the body padding: never touch the widget's edge.
      if (wrap.getBoundingClientRect().left < 10) wrap.style.padding = '14px';

      function draw(values) {
        const out = options.compute ? options.compute(values) || {} : options;
        const list = out.charts || (out.chart ? [out.chart] : []);
        parts.kpis.style.display = out.kpis && out.kpis.length ? '' : 'none';
        if (out.kpis) kpis(parts.kpis, out.kpis);
        while (parts.charts.children.length > list.length) parts.charts.removeChild(parts.charts.lastChild);
        list.forEach(function (spec, i) {
          if (!parts.charts.children[i]) parts.charts.appendChild(node('div'));
          chart(parts.charts.children[i], spec);
        });
        parts.charts.style.display = list.length ? '' : 'none';
        parts.table.style.display = out.table ? '' : 'none';
        if (out.table) table(parts.table, out.table);
        parts.note.textContent = out.note || '';
      }

      if (options.inputs && options.inputs.length) {
        const grid = node('div');
        parts.inputs.appendChild(grid);
        sliders(grid, options.inputs, draw);
      } else {
        parts.inputs.style.display = 'none';
        draw({});
      }
    }

    return { app: app, chart: chart, kpis: kpis, sliders: sliders, table: table };
  }

  function usesKit(code) {
    const P = root.GeminiInlineUIProtocol;
    return Boolean(P && P.KIT_CALL_RE.test(String(code || '')));
  }

  function kitHead() {
    return `<style>${T.BASE_DARK_CSS} body { padding: 14px; } ${KIT_CSS}</style>
${CHART_JS}
<script>
window.giu = (${giuKit.toString()})(window, document, ${T.unitOfLabel.toString()}, ${T.groupByUnit.toString()}, ${T.hoverLine.toString()}, ${T.hoverMode.toString()});
</script>`;
  }

  // Adds the kit to an LLM-written page. `insert` is runtimeShim.insertIntoFullDocument.
  function addKit(code, insert) {
    let html = String(code || '').trim();
    // Gemini often writes a doctype followed by just a script: that is still a fragment.
    if (/<(?:html|head|body)[\s>]/i.test(html)) {
      return insert(html, kitHead());
    }
    html = html.replace(/<!doctype[^>]*>/i, '').trim();
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${kitHead()}
</head>
<body>
${html}
</body>
</html>`;
  }

  T.giuKit = giuKit;
  T.usesKit = usesKit;
  T.addKit = addKit;
})(typeof globalThis !== 'undefined' ? globalThis : this);
