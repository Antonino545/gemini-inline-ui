(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS } = T;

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
    background: #161622;
    border: 1px solid #2b2638;
    border-radius: 14px;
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
  .oi-title { font-size: 15px; font-weight: 600; color: #f4f4f8; margin: 0; overflow-wrap: anywhere; }
  .oi-sub { font-size: 12px; color: #8b8ca3; margin: 3px 0 0; overflow-wrap: anywhere; }
  .oi-controls { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .oi-btn {
    background: #1e1e2e; color: #d4d4e8; border: 1px solid #302c44;
    border-radius: 7px; padding: 4px 9px; font-size: 11px; font-weight: 500;
    cursor: pointer; transition: background 120ms ease, border-color 120ms ease;
  }
  .oi-btn:hover { background: #29293e; border-color: #4f46e5; }
  .oi-btn.active { background: rgba(139, 92, 246, 0.24); border-color: #8b5cf6; color: #ede9fe; }
  .oi-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin-bottom: 12px; }
  .oi-kpi { padding-left: 10px; border-left: 2px solid #8b5cf6; }
  .oi-kpi-lbl { font-size: 11px; color: #8b8ca3; }
  .oi-kpi-val { font-size: 15px; font-weight: 700; color: #f4f4f8; margin-top: 2px; }
  .oi-footer-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin-top: 12px; padding-top: 10px; border-top: 1px solid #262338; }
  .oi-fk-val { font-size: 16px; font-weight: 700; color: #34d399; margin-top: 2px; }
  .oi-canvas-wrap { position: relative; width: 100%; min-width: 0; height: 340px; }
  .oi-tbl-wrap { overflow-x: auto; border: 1px solid #262338; border-radius: 10px; }
  .oi-tbl { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  .oi-tbl th { background: #12121c; color: #c4b5fd; text-align: left; padding: 8px 12px; border-bottom: 1px solid #2b2638; }
  .oi-tbl td { padding: 7px 12px; border-bottom: 1px solid #222033; color: #e2e2ee; }
  .oi-tbl tr:last-child td { border-bottom: 0; }
</style>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.6.1/dist/chart.umd.min.js" integrity="sha384-Emf5ZVIUiarAdhkgtqK+5/Z5qIvM6QoVrS+qAVtfyZVuD5lIHrac0me485+Antp0" crossorigin="anonymous"></script>
</head>
<body>
  <div class="oi-card">
    <div class="oi-head">
      <div>
        <h2 class="oi-title" id="chart-title"></h2>
        <p class="oi-sub" id="chart-sub"></p>
      </div>
      <div class="oi-controls" id="chart-controls">
        <button class="oi-btn" id="table-toggle-btn" type="button">Table</button>
        <button class="oi-btn" id="png-btn" type="button">Export PNG</button>
      </div>
    </div>
    <div class="oi-kpis" id="chart-kpis" style="display:none;"></div>
    <div class="oi-canvas-wrap" id="chart-canvas-wrap">
      <canvas id="oi-chart"></canvas>
    </div>
    <div class="oi-tbl-wrap" id="chart-table-wrap" style="display:none;">
      <table class="oi-tbl"><thead id="ct-head"></thead><tbody id="ct-body"></tbody></table>
    </div>
    <div class="oi-footer-kpis" id="chart-footer-kpis" style="display:none;"></div>
  </div>
  <script>
    (function () {
      if (!window.Chart) {
        throw new Error('Failed to load Chart.js from CDN');
      }
      var spec = ${serialized};
      var PALETTE = ['#8b5cf6', '#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#60a5fa'];
      var currentType = spec.type || 'bar';
      var radarNormalized = false;
      var chartInstance = null;

      var titleEl = document.getElementById('chart-title');
      var subEl = document.getElementById('chart-sub');
      var controlsEl = document.getElementById('chart-controls');
      titleEl.textContent = spec.title || 'Data Visualization';
      if (spec.subtitle) {
        subEl.textContent = spec.subtitle;
      } else {
        subEl.style.display = 'none';
      }

      if (Array.isArray(spec.kpis) && spec.kpis.length > 0) {
        var kpisEl = document.getElementById('chart-kpis');
        kpisEl.style.display = 'grid';
        spec.kpis.forEach(function (k, idx) {
          var box = document.createElement('div');
          box.className = 'oi-kpi';
          box.style.borderLeftColor = k.color || PALETTE[idx % PALETTE.length];
          var lbl = document.createElement('div');
          lbl.className = 'oi-kpi-lbl';
          lbl.textContent = k.label || '';
          var val = document.createElement('div');
          val.className = 'oi-kpi-val';
          val.textContent = k.value !== undefined ? String(k.value) : '';
          box.appendChild(lbl);
          box.appendChild(val);
          kpisEl.appendChild(box);
        });
      }

      if (Array.isArray(spec.footerKpis) && spec.footerKpis.length > 0) {
        var fkEl = document.getElementById('chart-footer-kpis');
        fkEl.style.display = 'grid';
        spec.footerKpis.forEach(function (k) {
          var box = document.createElement('div');
          var lbl = document.createElement('div');
          lbl.className = 'oi-kpi-lbl';
          lbl.textContent = k.label || '';
          var val = document.createElement('div');
          val.className = 'oi-fk-val';
          if (k.color) val.style.color = k.color;
          val.textContent = k.value !== undefined ? String(k.value) : '';
          box.appendChild(lbl);
          box.appendChild(val);
          fkEl.appendChild(box);
        });
      }

      var switchTypes = currentType === 'scatter'
        ? ['scatter']
        : ['bar', 'line', 'area', 'pie', 'doughnut', 'radar'];

      var pngBtn = document.getElementById('png-btn');
      var tblBtn = document.getElementById('table-toggle-btn');
      var canvasWrap = document.getElementById('chart-canvas-wrap');
      var tableWrap = document.getElementById('chart-table-wrap');

      // Radar-specific: detect if data looks like percentages (all values 0-100, all positive)
      function looksLikePercent(datasets) {
        return datasets.every(function (ds) {
          return ds.data.every(function (v) { return typeof v === 'number' && v >= 0 && v <= 100; });
        });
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
        canvasWrap.style.display = 'block';
        tblBtn.classList.remove('active');
      }

      // Normalize toggle button (only shown on radar)
      var normBtn = null;
      function ensureNormBtn() {
        if (normBtn) return;
        normBtn = document.createElement('button');
        normBtn.type = 'button';
        normBtn.className = 'oi-btn';
        normBtn.title = 'Show each dataset scaled to its own max (100%) to compare shape rather than magnitude';
        normBtn.textContent = 'Normalize';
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
        radarNormalized = false;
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
        if (chartInstance) {
          chartInstance.destroy();
        }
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

        var datasets = activeDatasets.map(function (ds, idx) {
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
            borderColor: (chartJsType === 'pie' || chartJsType === 'doughnut') ? '#161622' : baseColor,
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
                pointLabels: { color: '#d4d4e8', font: { size: 11.5 } },
                ticks: {
                  showLabelBackdrop: false,
                  color: '#9ca3af',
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
                  ticks: { color: '#9ca3af', font: { size: 11 } }
                },
                y: {
                  beginAtZero: true,
                  grid: { color: 'rgba(255,255,255,0.06)' },
                  ticks: { color: '#9ca3af', font: { size: 11 } }
                }
              };

        chartInstance = new window.Chart(document.getElementById('oi-chart'), {
          type: chartJsType,
          data: {
            labels: spec.labels || [],
            datasets: datasets
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: {
                labels: { color: '#e2e2ee', boxWidth: 12, padding: 14, font: { size: 12 } }
              },
              tooltip: {
                backgroundColor: '#1b1b29',
                borderColor: '#8b5cf6',
                borderWidth: 1,
                titleColor: '#f4f4f8',
                bodyColor: '#d4d4e8',
                padding: 10,
                callbacks: isPercent && !radarNormalized
                  ? { label: function (ctx) { return ctx.dataset.label + ': ' + ctx.parsed.r + '%'; } }
                  : {}
              }
            },
            scales: scales
          }
        });
      }

      pngBtn.addEventListener('click', function () {
        var canvas = document.getElementById('oi-chart');
        if (!canvas) return;
        var out = document.createElement('canvas');
        out.width = canvas.width;
        out.height = canvas.height;
        var ctx = out.getContext('2d');
        ctx.fillStyle = '#161622';
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(canvas, 0, 0);
        var a = document.createElement('a');
        a.download = 'gemini-chart.png';
        a.href = out.toDataURL('image/png');
        a.click();
      });

      renderChart();
    })();
  </script>
</body>
</html>`;
  }

  T.buildChartHtml = buildChartHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
