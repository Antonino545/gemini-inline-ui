(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS, KATEX_HEAD, KATEX_RENDER_JS } = T;

  function buildTableHtml(spec) {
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
    background: #161622; border: 1px solid #2b2638; border-radius: 14px;
    padding: 14px; max-width: 100%; overflow: hidden; box-shadow: 0 12px 32px rgba(0, 0, 0, 0.38);
  }
  .oi-head {
    display: flex; align-items: center; justify-content: space-between;
    gap: 10px; margin-bottom: 10px; flex-wrap: wrap;
  }
  .oi-head > div { min-width: 0; max-width: 100%; }
  .oi-title { font-size: 15px; font-weight: 600; color: #f4f4f8; margin: 0; overflow-wrap: anywhere; }
  .oi-sub { font-size: 12px; color: #8b8ca3; margin: 2px 0 0; overflow-wrap: anywhere; }
  .oi-tools { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; max-width: 100%; }
  .oi-search {
    background: #0f0f17; color: #ececf1; border: 1px solid #302c44;
    border-radius: 7px; padding: 5px 10px; font-size: 12px; outline: none; min-width: 120px; max-width: 100%;
  }
  .oi-search:focus { border-color: #8b5cf6; }
  .oi-btn {
    background: #1e1e2e; color: #d4d4e8; border: 1px solid #302c44;
    border-radius: 7px; padding: 5px 9px; font-size: 11px; cursor: pointer;
  }
  .oi-btn:hover { background: #29293e; border-color: #4f46e5; }
  .oi-btn.active { background: rgba(139, 92, 246, 0.24); border-color: #8b5cf6; color: #ede9fe; }
  .oi-select {
    background: #0f0f17; color: #ececf1; border: 1px solid #302c44;
    border-radius: 7px; padding: 4px 8px; font-size: 11px; outline: none;
  }
  .oi-chart-wrap { position: relative; width: 100%; min-width: 0; height: 290px; display: none; }
  .tbl-wrap { overflow-x: auto; max-width: 100%; border: 1px solid #262338; border-radius: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th {
    background: #12121c; color: #c4b5fd; text-align: left; padding: 9px 12px;
    border-bottom: 1px solid #2b2638; cursor: pointer; user-select: none; white-space: nowrap;
  }
  th:hover { background: #1b1b2b; }
  td { padding: 8px 12px; border-bottom: 1px solid #222033; color: #e2e2ee; overflow-wrap: break-word; max-width: 300px; }
  tr:last-child td { border-bottom: 0; }
  tr:hover td { background: rgba(139, 92, 246, 0.08); }
</style>
${KATEX_HEAD}
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.6.1/dist/chart.umd.min.js" integrity="sha384-Emf5ZVIUiarAdhkgtqK+5/Z5qIvM6QoVrS+qAVtfyZVuD5lIHrac0me485+Antp0" crossorigin="anonymous"></script>
</head>
<body>
  <div class="oi-card">
    <div class="oi-head">
      <div>
        <h2 class="oi-title" id="tbl-title"></h2>
        <p class="oi-sub" id="tbl-sub"></p>
      </div>
      <div class="oi-tools" id="tbl-tools">
        <div id="view-switch" style="display:flex;gap:4px;"></div>
        <select id="pie-col-select" class="oi-select" style="display:none;"></select>
        <input id="tbl-search" class="oi-search" type="search" placeholder="Filter rows..." />
        <button id="csv-btn" class="oi-btn" type="button">Export CSV</button>
      </div>
    </div>
    <div class="tbl-wrap" id="tbl-wrap">
      <table>
        <thead id="tbl-head"></thead>
        <tbody id="tbl-body"></tbody>
      </table>
    </div>
    <div class="oi-chart-wrap" id="tbl-chart-wrap">
      <canvas id="tbl-chart"></canvas>
    </div>
  </div>
  <script>
    (function () {
      var spec = ${serialized};
      var PALETTE = ['#8b5cf6', '#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#60a5fa'];
      var sortCol = -1;
      var sortAsc = true;
      var query = '';
      var currentView = 'table';
      var chartInstance = null;

      document.getElementById('tbl-title').textContent = spec.title || 'Data Table';
      var subEl = document.getElementById('tbl-sub');
      if (spec.subtitle) { subEl.textContent = spec.subtitle; } else { subEl.style.display = 'none'; }

      var headEl = document.getElementById('tbl-head');
      var bodyEl = document.getElementById('tbl-body');
      var tblWrap = document.getElementById('tbl-wrap');
      var chartWrap = document.getElementById('tbl-chart-wrap');
      var searchInput = document.getElementById('tbl-search');
      var viewSwitch = document.getElementById('view-switch');
      var pieSelect = document.getElementById('pie-col-select');

      function parseNumWithUnit(val) {
        if (typeof val === 'number') {
          return Number.isFinite(val) ? { num: val, unit: '' } : null;
        }
        var s = String(val || '').replace(/,/g, '').trim();
        if (!s) return null;
        var m = s.match(/^[€$£]?\\s*(-?\\d+(?:\\.\\d+)?)\\s*(%|°C|°F|kHz|MHz|GHz|Hz|Mbps|Gbps|kbps|bps|ms|us|ns|km|cm|mm|kW|mV|mA|kJ|KB|MB|GB|TB|kg|px|pp|[smgVAWJNBK])?$/i);
        if (!m) return null;
        var n = Number(m[1]);
        if (!Number.isFinite(n)) return null;
        return { num: n, unit: (m[2] || '').toLowerCase() };
      }

      function parseNum(val) {
        var r = parseNumWithUnit(val);
        return r ? r.num : null;
      }

      var SKIP_HEADER_RE = /^(id|#|no[.]?|num|anno|year|date|data|port|porta|step|passo|version|versione|codice|code)$/i;
      var numericCols = [];
      if (spec.rows.length >= 2) {
        for (var ci = 1; ci < spec.columns.length; ci += 1) {
          var hdr = String(spec.columns[ci] || '').trim();
          if (SKIP_HEADER_RE.test(hdr)) continue;

          var validCount = 0;
          var distinct = {};
          var units = {};
          for (var ri = 0; ri < spec.rows.length; ri += 1) {
            var parsed = parseNumWithUnit(spec.rows[ri][ci]);
            if (parsed !== null) {
              validCount += 1;
              distinct[String(parsed.num)] = true;
              if (parsed.unit) units[parsed.unit] = true;
            }
          }
          var minNeeded = Math.max(2, Math.ceil(spec.rows.length * 0.8));
          var hasVariation = Object.keys(distinct).length >= 2;
          var consistentUnits = Object.keys(units).length <= 1;
          if (validCount >= minNeeded && hasVariation && consistentUnits) {
            numericCols.push(ci);
          }
        }
      }

      function renderChartView(chartType) {
        if (!window.Chart) return;
        if (chartInstance) chartInstance.destroy();
        var labels = spec.rows.map(function (r, idx) { return r[0] !== undefined ? String(r[0]) : ('#' + (idx + 1)); });
        var isRadial = chartType === 'pie' || chartType === 'doughnut' || chartType === 'radar';
        var selectedPieCol = Number(pieSelect.value || numericCols[0]);

        var datasets;
        if (chartType === 'pie' || chartType === 'doughnut') {
          datasets = [{
            label: spec.columns[selectedPieCol] || 'Value',
            data: spec.rows.map(function (r) { var n = parseNum(r[selectedPieCol]); return n === null ? 0 : n; }),
            backgroundColor: spec.rows.map(function (_, i) { return PALETTE[i % PALETTE.length]; }),
            borderColor: '#161622',
            borderWidth: 2
          }];
        } else {
          datasets = numericCols.map(function (colIdx, di) {
            var color = PALETTE[di % PALETTE.length];
            return {
              label: spec.columns[colIdx],
              data: spec.rows.map(function (r) { var n = parseNum(r[colIdx]); return n === null ? 0 : n; }),
              backgroundColor: chartType === 'bar' ? color + 'cc' : color + '33',
              borderColor: color,
              borderWidth: 2,
              borderRadius: chartType === 'bar' ? 5 : 0,
              tension: 0.3,
              fill: chartType === 'radar'
            };
          });
        }

        chartInstance = new window.Chart(document.getElementById('tbl-chart'), {
          type: chartType,
          data: { labels: labels, datasets: datasets },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { labels: { color: '#e2e2ee', font: { size: 12 } } }
            },
            scales: chartType === 'radar'
              ? {
                  r: {
                    beginAtZero: true,
                    grid: { color: 'rgba(255,255,255,0.12)' },
                    angleLines: { color: 'rgba(255,255,255,0.12)' },
                    pointLabels: { color: '#d4d4e8', font: { size: 11.5 } },
                    ticks: { showLabelBackdrop: false, color: '#9ca3af', font: { size: 10.5 } }
                  }
                }
              : isRadial
                ? {}
                : {
                    x: { grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { color: '#9ca3af' } },
                    y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { color: '#9ca3af' } }
                  }
          }
        });
      }

      if (numericCols.length > 0 && window.Chart) {
        numericCols.forEach(function (colIdx) {
          var opt = document.createElement('option');
          opt.value = String(colIdx);
          opt.textContent = spec.columns[colIdx];
          pieSelect.appendChild(opt);
        });
        pieSelect.addEventListener('change', function () {
          if (currentView === 'pie') renderChartView('pie');
        });

        ['table', 'bar', 'line', 'radar', 'pie'].forEach(function (v) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'oi-btn' + (v === 'table' ? ' active' : '');
          btn.textContent = v.charAt(0).toUpperCase() + v.slice(1);
          btn.dataset.view = v;
          btn.addEventListener('click', function () {
            currentView = v;
            Array.prototype.forEach.call(viewSwitch.querySelectorAll('button'), function (b) {
              b.classList.toggle('active', b.dataset.view === v);
            });
            if (v === 'table') {
              chartWrap.style.display = 'none';
              pieSelect.style.display = 'none';
              tblWrap.style.display = 'block';
              searchInput.style.display = 'inline-block';
            } else {
              tblWrap.style.display = 'none';
              searchInput.style.display = 'none';
              chartWrap.style.display = 'block';
              pieSelect.style.display = (v === 'pie' && numericCols.length > 1) ? 'inline-block' : 'none';
              renderChartView(v);
            }
          });
          viewSwitch.appendChild(btn);
        });
      }

      function render() {
        headEl.textContent = '';
        var trHead = document.createElement('tr');
        spec.columns.forEach(function (col, idx) {
          var th = document.createElement('th');
          var arrow = sortCol === idx ? (sortAsc ? ' ▲' : ' ▼') : '';
          th.textContent = col + arrow;
          th.addEventListener('click', function () {
            if (sortCol === idx) { sortAsc = !sortAsc; } else { sortCol = idx; sortAsc = true; }
            render();
          });
          trHead.appendChild(th);
        });
        headEl.appendChild(trHead);

        var filtered = spec.rows.filter(function (row) {
          if (!query) return true;
          return row.some(function (cell) { return String(cell).toLowerCase().indexOf(query) !== -1; });
        });

        if (sortCol >= 0) {
          filtered = filtered.slice().sort(function (a, b) {
            var va = a[sortCol] || '';
            var vb = b[sortCol] || '';
            var na = Number(va), nb = Number(vb);
            if (!Number.isNaN(na) && !Number.isNaN(nb) && va !== '' && vb !== '') {
              return sortAsc ? na - nb : nb - na;
            }
            return sortAsc ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
          });
        }

        bodyEl.textContent = '';
        filtered.forEach(function (row) {
          var tr = document.createElement('tr');
          spec.columns.forEach(function (_, idx) {
            var td = document.createElement('td');
            td.textContent = row[idx] !== undefined ? row[idx] : '';
            tr.appendChild(td);
          });
          bodyEl.appendChild(tr);
        });
        if (window.giuRenderMath) window.giuRenderMath(bodyEl);
      }

      document.getElementById('tbl-search').addEventListener('input', function (e) {
        query = (e.target.value || '').trim().toLowerCase();
        render();
      });

      document.getElementById('csv-btn').addEventListener('click', function () {
        var lines = [spec.columns].concat(spec.rows).map(function (r) {
          return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
        });
        var blob = new Blob([lines.join('\\n')], { type: 'text/csv;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.download = 'gemini-table.csv';
        a.href = url;
        a.click();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      });

      render();
    })();
  </script>
  ${KATEX_RENDER_JS}
</body>
</html>`;
  }

  T.buildTableHtml = buildTableHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
