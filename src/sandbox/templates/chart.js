(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS } = T;

  // The unit in a label such as "Weight (kg)", or '' when the brackets hold anything else
  // ("Sales (2024)", "Revenue (forecast)"). Embedded in the widget as source.
  function unitOfLabel(label) {
    const m = String(label || '').match(/[([]\s*([^()[\]]+?)\s*[)\]]\s*$/);
    if (!m) return '';
    const raw = m[1];
    const unit = raw.toLowerCase().replace(/\.$/, '');
    const groups = [
      ['%', 'percent', 'pct'], ['€', 'eur', 'euro', 'euros'], ['$', 'usd'], ['£', 'gbp'], ['¥', 'jpy'],
      ['kg'], ['g', 'grams'], ['lb', 'lbs'], ['t', 'tons', 'tonnes'],
      ['h', 'hr', 'hrs', 'hour', 'hours', 'ore'], ['min', 'mins', 'minutes', 'minuti'], ['s', 'sec', 'seconds', 'secondi'], ['ms'],
      ['days', 'day', 'giorni'], ['years', 'yrs', 'anni'],
      ['in', 'inch', 'inches', '"', 'pollici'], ['mm'], ['cm'], ['km'], ['km²', 'km2'], ['m²', 'm2'],
      ['°c'], ['°f'], ['w'], ['kw'], ['kwh'], ['wh'], ['mah'], ['kcal', 'cal'], ['l', 'liters', 'litres', 'litri'], ['ml'],
      ['kb'], ['mb'], ['gb'], ['tb'], ['hz'], ['mhz'], ['ghz'], ['mbps'], ['nits']
    ];
    if (raw === 'm') return 'm';
    const hit = groups.find(function (g) { return g.indexOf(unit) !== -1; });
    return hit ? hit[0] : '';
  }

  // Datasets grouped by unit, or one group with all of them when at most one unit is known.
  function groupByUnit(datasets, unitOf) {
    const units = datasets.map(function (d) { return unitOf(d.label); });
    const known = units.filter(function (u, i) { return u && units.indexOf(u) === i; });
    if (known.length < 2) return [datasets.map(function (_, i) { return i; })];
    const order = units.filter(function (u, i) { return units.indexOf(u) === i; });
    return order.map(function (u) {
      return units.map(function (x, i) { return x === u ? i : -1; }).filter(function (i) { return i !== -1; });
    });
  }

  // Chart.js plugin: on line charts, a vertical line follows the pointer and the tooltip lists
  // every series there. Embedded in the chart, table and kit widgets as source.
  function hoverLine() {
    return {
      id: 'giuHoverLine',
      afterDatasetsDraw: function (chart) {
        const active = chart.config.type === 'line' && chart.getActiveElements ? chart.getActiveElements() : [];
        if (!active.length) return;
        const ctx = chart.ctx;
        const x = active[0].element.x;
        ctx.save();
        ctx.strokeStyle = '#9aa0a6';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, chart.chartArea.top);
        ctx.lineTo(x, chart.chartArea.bottom);
        ctx.stroke();
        ctx.restore();
      }
    };
  }

  // Hovering anywhere over a bar or line chart picks the nearest label, not just its points.
  function hoverMode(chartJsType) {
    return chartJsType === 'line' || chartJsType === 'bar' ? { mode: 'index', intersect: false } : { mode: 'nearest', intersect: true };
  }

  // A long name on an axis or in the legend leaves no room for the chart: the tooltip and the table
  // have it whole. Embedded in the chart and kit widgets as source.
  function shortLabel(text, max) {
    const s = String(text === undefined || text === null ? '' : text);
    return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;
  }

  // Why a chart can't be of the type asked for, and which one shows the data: {type, note}.
  function chartFallback(type, labels, datasets) {
    const all = datasets.reduce(function (list, d) { return list.concat(d.data); }, []);
    const pie = type === 'pie' || type === 'doughnut';
    if (pie && all.some(function (v) { return typeof v === 'number' && v < 0; })) return { type: 'bar', note: 'Shown as bars: a negative value can\'t be a slice.' };
    if (pie && !all.some(function (v) { return typeof v === 'number' && v > 0; })) return { type: 'bar', note: 'Every value is 0, so there are no slices to show.' };
    if (type === 'radar' && Math.max.apply(null, [labels.length].concat(datasets.map(function (d) { return d.data.length; }))) < 3) return { type: 'bar', note: 'Shown as bars: a radar needs at least three axes.' };
    return { type: type, note: '' };
  }

  function buildChartHtml(spec) {
    const serialized = JSON.stringify(spec).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 14px; }
  .oi-card {
    background: #1b1c1d;
    border: 1px solid #37393b;
    border-radius: 12px;
    padding: 16px;
    max-width: 100%;
    overflow: hidden;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.38);
  }
  .oi-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 12px;
    flex-wrap: wrap;
  }
  .oi-head > div { min-width: 0; max-width: 100%; }
  .oi-title { font-size: 16px; font-weight: 600; color: #e3e3e3; margin: 0; overflow-wrap: anywhere; }
  .oi-sub { font-size: 12px; color: #9aa0a6; margin: 3px 0 0; overflow-wrap: anywhere; }
  .oi-controls { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .oi-btn {
    background: #282a2c; color: #c4c7c5; border: 1px solid #37393b;
    border-radius: 8px; padding: 4px 9px; font-size: 12px; font-weight: 500;
    cursor: pointer; transition: background 120ms ease, border-color 120ms ease;
  }
  .oi-btn:hover { background: #37393b; border-color: #4f46e5; }
  .oi-btn.active { background: rgba(139, 92, 246, 0.24); border-color: #8b5cf6; color: #ede9fe; }
  ${T.kpiPanelCss({ box: '.oi-kpis', cell: '.oi-kpi', label: '.oi-kpi-lbl', value: '.oi-kpi-val', sub: '.oi-kpi-sub', dot: '.oi-kpi-dot' })}
  .oi-head + .oi-kpis { margin-bottom: 14px; }
  .oi-footer-kpis { margin-top: 14px; }
  .oi-canvas-wrap { position: relative; width: 100%; min-width: 0; height: 340px; }
  .oi-canvas-wrap.split { height: auto; display: grid; gap: 14px; }
  .oi-panel { position: relative; width: 100%; min-width: 0; height: 100%; }
  .oi-canvas-wrap.split .oi-panel { height: 200px; }
  .oi-tbl-wrap { overflow-x: auto; border: 1px solid #37393b; border-radius: 12px; }
  .oi-tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
  .oi-tbl th { background: #1b1c1d; color: #9aa0a6; text-align: left; padding: 8px 12px; border-bottom: 1px solid #37393b; }
  .oi-tbl td { padding: 7px 12px; border-bottom: 1px solid #282a2c; color: #e3e3e3; }
  .oi-tbl tr:last-child td { border-bottom: 0; }
</style>
${T.MORE_VIEWS_JS}
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.6.1/dist/chart.umd.min.js" integrity="sha384-Emf5ZVIUiarAdhkgtqK+5/Z5qIvM6QoVrS+qAVtfyZVuD5lIHrac0me485+Antp0" crossorigin="anonymous"></script>
</head>
<body data-giu-fit>
  <div class="oi-card">
    <div class="oi-head">
      <div>
        <h2 class="oi-title" id="chart-title"></h2>
        <p class="oi-sub" id="chart-sub"></p>
      </div>
      <div class="oi-controls" id="chart-controls">
        <button class="oi-btn" id="table-toggle-btn" type="button">Table</button>
      </div>
    </div>
    <div class="oi-kpis" id="chart-kpis" style="display:none;"></div>
    <div class="oi-canvas-wrap" id="chart-canvas-wrap"></div>
    <p class="oi-sub" id="chart-note" hidden></p>
    <div class="oi-tbl-wrap" id="chart-table-wrap" style="display:none;">
      <table class="oi-tbl"><thead id="ct-head"></thead><tbody id="ct-body"></tbody></table>
    </div>
    <div class="oi-kpis oi-footer-kpis" id="chart-footer-kpis" style="display:none;"></div>
  </div>
  <script>
    (function () {
      if (!window.Chart) {
        throw new Error('Failed to load Chart.js from CDN');
      }
      var spec = ${serialized};
      var PALETTE = ['#8b5cf6', '#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#60a5fa'];
      var currentType = spec.type || 'bar';
      ${shortLabel.toString()}
      ${chartFallback.toString()}
      var fallback = chartFallback(currentType, spec.labels || [], spec.datasets);
      currentType = fallback.type;
      var chartInstances = [];

      ${unitOfLabel.toString()}
      ${groupByUnit.toString()}
      ${hoverLine.toString()}
      ${hoverMode.toString()}
      // Values in different units can't share an axis: each unit gets its own small chart.
      var unitGroups = spec.type === 'scatter' ? [spec.datasets.map(function (_, i) { return i; })] : groupByUnit(spec.datasets, unitOfLabel);
      var mixedUnits = unitGroups.length > 1;
      var radarNormalized = mixedUnits;

      var titleEl = document.getElementById('chart-title');
      var subEl = document.getElementById('chart-sub');
      var controlsEl = document.getElementById('chart-controls');
      titleEl.textContent = spec.title || 'Data Visualization';
      if (spec.subtitle) {
        subEl.textContent = spec.subtitle;
      } else {
        subEl.style.display = 'none';
      }

      if (fallback.note) {
        var noteEl = document.getElementById('chart-note');
        noteEl.textContent = fallback.note;
        noteEl.hidden = false;
      }

      function drawKpis(id, list) {
        if (!Array.isArray(list) || !list.length) return;
        var el = document.getElementById(id);
        el.style.display = 'grid';
        list.forEach(function (k) {
          var box = document.createElement('div');
          box.className = 'oi-kpi';
          var lbl = document.createElement('div');
          lbl.className = 'oi-kpi-lbl';
          if (k.color) {
            var dot = document.createElement('span');
            dot.className = 'oi-kpi-dot';
            dot.style.background = k.color;
            lbl.appendChild(dot);
          }
          lbl.appendChild(document.createTextNode(k.label || ''));
          var val = document.createElement('div');
          val.className = 'oi-kpi-val';
          val.textContent = k.value !== undefined ? String(k.value) : '';
          box.appendChild(lbl);
          box.appendChild(val);
          el.appendChild(box);
        });
      }
      drawKpis('chart-kpis', spec.kpis);
      drawKpis('chart-footer-kpis', spec.footerKpis);

      // Years, months, dates or numbers in order: a line makes sense.
      function isSequence(labels) {
        return (labels || []).length > 2 && labels.every(function (l) {
          return /\\d/.test(String(l)) || /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun|gen|mag|giu|lug|ago|set|ott|dic|lun|gio|ven|sab|dom)/i.test(String(l));
        });
      }

      var switchTypes = currentType === 'scatter'
        ? ['scatter']
        : ['bar', 'line', 'area', 'pie', 'doughnut', 'radar'];
      // Slices only make sense as parts of one whole.
      var fitsPie = spec.datasets.length === 1 && spec.datasets[0].data.every(function (v) { return typeof v !== 'number' || v >= 0; });
      if (!fitsPie) {
        switchTypes = switchTypes.filter(function (t) { return t === currentType || (t !== 'pie' && t !== 'doughnut'); });
      }

      var tblBtn = document.getElementById('table-toggle-btn');
      var canvasWrap = document.getElementById('chart-canvas-wrap');
      var tableWrap = document.getElementById('chart-table-wrap');

      // Percentages only when the names say so: marks out of 10 are not.
      function looksLikePercent(datasets) {
        return datasets.every(function (ds) { return unitOfLabel(ds.label) === '%'; });
      }

      // Normalize each dataset so its max = 100 (for radar with dominant values)
      function normalizeDatasets(datasets) {
        return datasets.map(function (ds) {
          var max = Math.max.apply(null, ds.data.map(function (v) { return Math.abs(v); }));
          return Object.assign({}, ds, {
            data: max > 0 ? ds.data.map(function (v) { return Math.round((v / max) * 100 * 10) / 10; }) : ds.data
          });
        });
      }

      function showChartView() {
        tableWrap.style.display = 'none';
        canvasWrap.style.display = '';
        tblBtn.classList.remove('active');
      }

      // Normalize toggle button (only shown on radar)
      var normBtn = null;
      function ensureNormBtn() {
        if (normBtn) return;
        normBtn = document.createElement('button');
        normBtn.type = 'button';
        normBtn.className = 'oi-btn' + (radarNormalized ? ' active' : '');
        normBtn.title = 'Show each dataset scaled to its own max (100%) to compare shape rather than magnitude';
        normBtn.textContent = radarNormalized ? 'Actual values' : 'Normalize';
        normBtn.addEventListener('click', function () {
          radarNormalized = !radarNormalized;
          normBtn.classList.toggle('active', radarNormalized);
          normBtn.textContent = radarNormalized ? 'Actual values' : 'Normalize';
          renderChart();
        });
        controlsEl.insertBefore(normBtn, tblBtn);
      }
      function removeNormBtn() {
        if (normBtn && normBtn.parentNode) { normBtn.parentNode.removeChild(normBtn); }
        normBtn = null;
        radarNormalized = mixedUnits;
      }

      if (switchTypes.length > 1) {
        switchTypes.forEach(function (t) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'oi-btn' + (t === currentType ? ' active' : '');
          btn.textContent = t.charAt(0).toUpperCase() + t.slice(1);
          btn.dataset.chartType = t;
          btn.addEventListener('click', function () {
            currentType = t;
            showChartView();
            Array.prototype.forEach.call(controlsEl.querySelectorAll('[data-chart-type]'), function (b) {
              b.classList.toggle('active', b.dataset.chartType === currentType);
            });
            if (currentType === 'radar') { ensureNormBtn(); } else { removeNormBtn(); }
            renderChart();
          });
          controlsEl.insertBefore(btn, tblBtn);
        });
      }

      // The two or three views that suit the data stay in sight; "More" has the others.
      var typeBtns = Array.prototype.slice.call(controlsEl.querySelectorAll('[data-chart-type]'));
      var second = isSequence(spec.labels) ? 'line' : fitsPie && (spec.labels || []).length <= 6 ? 'pie' : 'line';
      if (window.giuMoreViews) window.giuMoreViews(typeBtns, typeBtns.filter(function (b) {
        return b.dataset.chartType === currentType || b.dataset.chartType === 'bar' || b.dataset.chartType === second;
      }), tblBtn);

      // Show normalize button immediately if starting on radar
      if (currentType === 'radar') { ensureNormBtn(); }

      tblBtn.addEventListener('click', function () {
        var showingTbl = tableWrap.style.display === 'block';
        if (showingTbl) {
          showChartView();
          return;
        }
        Array.prototype.forEach.call(controlsEl.querySelectorAll('[data-chart-type]'), function (b) {
          b.classList.remove('active');
        });
        tblBtn.classList.add('active');
        canvasWrap.style.display = 'none';
        tableWrap.style.display = 'block';

        var ctHead = document.getElementById('ct-head');
        var ctBody = document.getElementById('ct-body');
        ctHead.textContent = '';
        ctBody.textContent = '';
        var trh = document.createElement('tr');
        ['Label'].concat(spec.datasets.map(function (d) { return d.label; })).forEach(function (h) {
          var th = document.createElement('th');
          th.textContent = h;
          trh.appendChild(th);
        });
        ctHead.appendChild(trh);

        var rowCount = Math.max(
          (spec.labels || []).length,
          Math.max.apply(null, spec.datasets.map(function (d) { return d.data.length; }).concat([0]))
        );
        for (var ri = 0; ri < rowCount; ri += 1) {
          var tr = document.createElement('tr');
          var tdLbl = document.createElement('td');
          tdLbl.textContent = (spec.labels && spec.labels[ri] !== undefined) ? String(spec.labels[ri]) : ('#' + (ri + 1));
          tr.appendChild(tdLbl);
          spec.datasets.forEach(function (d) {
            var td = document.createElement('td');
            var v = d.data[ri];
            td.textContent = (v && typeof v === 'object') ? ('(' + v.x + ', ' + v.y + ')') : (v !== undefined ? String(v) : '');
            tr.appendChild(td);
          });
          ctBody.appendChild(tr);
        }
      });

      function hexToRgba(hex, alpha) {
        var clean = hex.replace('#', '');
        if (clean.length !== 6) return 'rgba(139, 92, 246, ' + alpha + ')';
        var r = parseInt(clean.slice(0, 2), 16);
        var g = parseInt(clean.slice(2, 4), 16);
        var b = parseInt(clean.slice(4, 6), 16);
        return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
      }

      function renderChart() {
        chartInstances.forEach(function (c) { c.destroy(); });
        chartInstances = [];
        canvasWrap.textContent = '';
        var split = mixedUnits && (currentType === 'bar' || currentType === 'line' || currentType === 'area');
        canvasWrap.classList.toggle('split', split);
        var groups = split ? unitGroups : [spec.datasets.map(function (_, i) { return i; })];
        groups.forEach(function (indexes) {
          var panel = document.createElement('div');
          panel.className = 'oi-panel';
          var canvas = document.createElement('canvas');
          panel.appendChild(canvas);
          canvasWrap.appendChild(panel);
          drawChart(canvas, indexes);
        });
      }

      function drawChart(canvas, indexes) {
        var isArea = currentType === 'area';
        var chartJsType = isArea ? 'line' : currentType;
        var isRadial = chartJsType === 'pie' || chartJsType === 'doughnut' || chartJsType === 'radar';
        var isRadar = chartJsType === 'radar';

        // For radar: optionally normalize, detect % suffix
        var activeDatasets = spec.datasets;
        var isPercent = isRadar && looksLikePercent(spec.datasets);
        if (isRadar && radarNormalized) {
          activeDatasets = normalizeDatasets(spec.datasets);
          isPercent = true; // normalized values are always 0-100
        }

        var datasets = indexes.map(function (idx) {
          var ds = activeDatasets[idx];
          var baseColor = ds.color || PALETTE[idx % PALETTE.length];
          var bg = (chartJsType === 'pie' || chartJsType === 'doughnut')
            ? ds.data.map(function (_, di) { return PALETTE[di % PALETTE.length]; })
            : (isArea || isRadar)
              ? hexToRgba(baseColor, 0.24)
              : chartJsType === 'bar'
                ? hexToRgba(baseColor, 0.82)
                : baseColor;

          return {
            label: ds.label,
            data: ds.data,
            backgroundColor: bg,
            borderColor: (chartJsType === 'pie' || chartJsType === 'doughnut') ? '#1b1c1d' : baseColor,
            borderWidth: (chartJsType === 'pie' || chartJsType === 'doughnut') ? 2 : 2.2,
            borderRadius: chartJsType === 'bar' ? 6 : 0,
            tension: 0.32,
            fill: isArea || isRadar,
            pointRadius: chartJsType === 'scatter' ? 5 : 3,
            pointHoverRadius: 6
          };
        });

        var radarMax = isRadar && radarNormalized ? 100 : undefined;
        var scales = isRadar
          ? {
              r: {
                beginAtZero: true,
                max: radarMax,
                grid: { color: 'rgba(255,255,255,0.12)' },
                angleLines: { color: 'rgba(255,255,255,0.12)' },
                pointLabels: { color: '#c4c7c5', font: { size: 11.5 }, callback: function (l) { return shortLabel(l, 22); } },
                ticks: {
                  showLabelBackdrop: false,
                  color: '#9aa0a6',
                  font: { size: 10.5 },
                  callback: isPercent ? function (v) { return v + '%'; } : undefined
                }
              }
            }
          : isRadial
            ? {}
            : {
                x: {
                  grid: { color: 'rgba(255,255,255,0.06)' },
                  ticks: Object.assign({ color: '#9aa0a6', font: { size: 11 } }, chartJsType === 'scatter' ? {} : { callback: function (v) { return shortLabel(this.getLabelForValue(v), 22); } })
                },
                y: {
                  beginAtZero: true,
                  grid: { color: 'rgba(255,255,255,0.06)' },
                  ticks: { color: '#9aa0a6', font: { size: 11 } }
                }
              };

        chartInstances.push(new window.Chart(canvas, {
          type: chartJsType,
          data: {
            labels: spec.labels || [],
            datasets: datasets
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: hoverMode(chartJsType),
            plugins: {
              legend: {
                labels: {
                  color: '#e3e3e3', boxWidth: 12, padding: 14, font: { size: 12 },
                  generateLabels: function (chart) {
                    var own = window.Chart.overrides[chartJsType];
                    var make = (own && own.plugins && own.plugins.legend && own.plugins.legend.labels && own.plugins.legend.labels.generateLabels) || window.Chart.defaults.plugins.legend.labels.generateLabels;
                    return make(chart).map(function (l) {
                      l.text = shortLabel(l.text, 40);
                      return l;
                    });
                  }
                }
              },
              tooltip: {
                backgroundColor: '#282a2c',
                borderColor: '#8b5cf6',
                borderWidth: 1,
                titleColor: '#e3e3e3',
                bodyColor: '#c4c7c5',
                padding: 10,
                callbacks: isPercent && !radarNormalized
                  ? { label: function (ctx) { return ctx.dataset.label + ': ' + ctx.parsed.r + '%'; } }
                  : {}
              }
            },
            scales: scales
          },
          plugins: [hoverLine()]
        }));
      }

      renderChart();
    })();
  </script>
</body>
</html>`;
  }

  T.unitOfLabel = unitOfLabel;
  T.groupByUnit = groupByUnit;
  T.hoverLine = hoverLine;
  T.hoverMode = hoverMode;
  T.shortLabel = shortLabel;
  T.chartFallback = chartFallback;
  T.buildChartHtml = buildChartHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
