(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS, KATEX_HEAD, KATEX_RENDER_JS } = T;

  // Reads every cell as a number, or null. "1.234" is one thousand or one and a bit depending
  // on the language, so the decimal separator comes from unambiguous cells: first in the same
  // column, then in the whole table ("1.270.000" and "3,5" are Italian style).
  // Runs inside the widget: it is embedded as source, so it must not use anything outside it.
  function readTableNumbers(rows, columnCount) {
    const CELL_RE = /^[~≈<>≤≥±+\s]*([€$£¥]?)\s*([-−]?)\s*([€$£¥]?)\s*(\d(?:[\d.,]|['’\s\u00a0\u202f](?=\d{3}(?!\d)))*)(.*)$/;
    const UNIT_RE = /^\s*(%|°C|°F|kHz|MHz|GHz|Hz|Mbps|Gbps|kbps|bps|ms|us|ns|km|cm|mm|kW|mV|mA|kJ|KB|MB|GB|TB|kg|px|pp|[smgVAWJNBK€$£¥])?\s*$/i;
    // Dates, times, fractions and version numbers are not quantities.
    const NOT_A_NUMBER_RE = /^\s*(\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}(?!\d)|\d+:\d|\d+\/\d)/;

    function token(value) {
      const text = String(value === undefined || value === null ? '' : value);
      if (NOT_A_NUMBER_RE.test(text)) return null;
      const m = text.match(CELL_RE);
      if (!m) return null;
      const digits = m[4].replace(/['’\s\u00a0\u202f]/g, '').replace(/[.,]+$/, '');
      const rest = m[5];
      const seps = digits.replace(/\d/g, '');
      const thousands = /^\d{1,3}([.,])\d{3}(?:\1\d{3})*$/.test(digits);
      let decimal = null; // '.', ',' or 'none' (separators only group thousands)
      let ambiguous = false;
      if (seps === '') {
        decimal = 'none';
      } else if (/[.]/.test(seps) && /,/.test(seps)) {
        decimal = seps.charAt(seps.length - 1);
        const group = decimal === '.' ? ',' : '.';
        const whole = digits.slice(0, digits.lastIndexOf(decimal));
        if (whole.indexOf(decimal) !== -1) return null;
        if (!whole.split(group).slice(1).every(function (g) { return g.length === 3; })) return null;
      } else if (seps.length > 1) {
        if (!thousands) return null;
        decimal = 'none';
      } else if (thousands && digits.charAt(0) !== '0') {
        ambiguous = true;
      } else {
        decimal = seps;
      }
      const unit = rest.match(/^\s*(%|°?[a-zµ€$£¥]+)/i);
      return {
        digits: digits,
        negative: m[2] !== '',
        sep: seps,
        decimal: decimal,
        ambiguous: ambiguous,
        unit: unit ? unit[1].toLowerCase() : '',
        exact: UNIT_RE.test(rest) && !/^\s*[~≈<>≤≥±]/.test(String(value))
      };
    }

    // Which separator the unambiguous cells use for decimals: '.', ',' or '' (can't tell).
    function styleOf(tokens) {
      let dot = false;
      let comma = false;
      tokens.forEach(function (t) {
        if (!t || t.ambiguous || t.sep === '') return;
        if (t.decimal === '.') dot = true;
        else if (t.decimal === ',') comma = true;
        else if (t.sep.charAt(0) === ',') dot = true;
        else comma = true;
      });
      return dot === comma ? '' : dot ? '.' : ',';
    }

    // Plain integers such as "534" next to "1.082": a decimal column would not mix them.
    function looksGrouped(tokens) {
      const plain = tokens.filter(function (t) { return t && t.sep === ''; }).map(function (t) { return Number(t.digits); });
      const dotted = tokens.filter(function (t) { return t && t.sep !== ''; });
      return dotted.length > 0 &&
        dotted.every(function (t) { return t.ambiguous && t.sep === '.'; }) &&
        plain.some(function (n) { return n >= 100; }) &&
        plain.every(function (n) { return n < 1000; });
    }

    const columns = [];
    for (let c = 0; c < columnCount; c += 1) {
      columns.push(rows.map(function (r) { return token(r[c]); }));
    }
    const tableStyle = styleOf([].concat.apply([], columns));

    return columns.map(function (tokens) {
      const style = styleOf(tokens) || (looksGrouped(tokens) ? ',' : '') || tableStyle || '.';
      return tokens.map(function (t) {
        if (!t) return null;
        const decimal = t.ambiguous ? (t.sep === style ? style : 'none') : t.decimal;
        const plain = decimal === 'none'
          ? t.digits.replace(/[.,]/g, '')
          : t.digits.split(decimal === '.' ? ',' : '.').join('').replace(decimal, '.');
        const num = Number(plain);
        if (!Number.isFinite(num)) return null;
        return { num: t.negative ? -num : num, unit: t.unit, exact: t.exact };
      });
    });
  }

  // A table of formulas and explanations, not of values: narrow columns break long formulas, and
  // sorting or charting it means nothing. Such tables open as one card per row.
  function tableIsSheet(spec) {
    const rows = spec.rows || [];
    if (!rows.length || rows.length > 40 || (spec.columns || []).length < 2) return false;
    const cells = [].concat.apply([], rows.map(function (r) { return r.slice(1); })).map(function (c) { return String(c === undefined ? '' : c); });
    const numbers = readTableNumbers(rows, spec.columns.length).slice(1).filter(function (col) {
      return col.filter(function (n) { return n !== null; }).length >= rows.length * 0.7;
    });
    if (numbers.length) return false;
    const longMath = cells.filter(function (c) { return /\$[^$]{30,}\$/.test(c); }).length;
    const average = cells.reduce(function (n, c) { return n + c.length; }, 0) / Math.max(1, cells.length);
    return longMath >= Math.max(1, rows.length * 0.3) || average > 90;
  }

  // Variables as headers or rows ($x_1$, a simplex tableau, a matrix): its numbers are
  // coefficients, and a bar or pie chart of them means nothing.
  function tableIsMath(spec) {
    const MATH = /\$[^$]+\$|\\[a-z]+/i;
    const heads = (spec.columns || []).slice(1);
    const firsts = (spec.rows || []).map(function (r) { return String(r[0] === undefined ? '' : r[0]); });
    const mathHeads = heads.filter(function (h) { return MATH.test(h); }).length;
    return mathHeads >= Math.max(1, heads.length / 2) || firsts.filter(function (c) { return MATH.test(c); }).length > firsts.length / 2;
  }

  function buildTableHtml(spec) {
    const sheet = tableIsSheet(spec);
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
    background: #1b1c1d; border: 1px solid #37393b; border-radius: 12px;
    padding: 14px; max-width: 100%; overflow: hidden; box-shadow: 0 12px 32px rgba(0, 0, 0, 0.38);
  }
  .oi-head {
    display: flex; align-items: center; justify-content: space-between;
    gap: 10px; margin-bottom: 10px; flex-wrap: wrap;
  }
  .oi-head > div { min-width: 0; max-width: 100%; }
  .oi-title { font-size: 16px; font-weight: 600; color: #e3e3e3; margin: 0; overflow-wrap: anywhere; }
  .oi-sub { font-size: 12px; color: #9aa0a6; margin: 2px 0 0; overflow-wrap: anywhere; }
  .oi-tools { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; max-width: 100%; }
  .oi-search {
    background: #131314; color: #e3e3e3; border: 1px solid #37393b;
    border-radius: 8px; padding: 5px 10px; font-size: 12px; outline: none; min-width: 120px; max-width: 100%;
  }
  .oi-search:focus { border-color: #8b5cf6; }
  .oi-btn {
    background: #282a2c; color: #c4c7c5; border: 1px solid #37393b;
    border-radius: 8px; padding: 5px 9px; font-size: 12px; cursor: pointer;
  }
  .oi-btn:hover { background: #37393b; border-color: #4f46e5; }
  .oi-btn.active { background: rgba(139, 92, 246, 0.24); border-color: #8b5cf6; color: #ede9fe; }
  .oi-select {
    background: #131314; color: #e3e3e3; border: 1px solid #37393b;
    border-radius: 8px; padding: 4px 8px; font-size: 12px; outline: none;
  }
  .oi-chart-wrap { position: relative; width: 100%; min-width: 0; height: 290px; display: none; }
  .tbl-outer { position: relative; max-width: 100%; border: 1px solid #37393b; border-radius: 12px; overflow: hidden; }
  .tbl-wrap { overflow-x: auto; max-width: 100%; }
  /* Shown while columns are hidden on the right. */
  .tbl-fade {
    position: absolute; top: 0; right: 0; bottom: 0; width: 36px; pointer-events: none; display: none;
    background: linear-gradient(to right, transparent, #131314);
  }
  .tbl-outer.more .tbl-fade { display: block; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th {
    background: #1b1c1d; color: #9aa0a6; text-align: left; padding: 9px 12px;
    border-bottom: 1px solid #37393b; cursor: pointer; user-select: none; min-width: 90px;
  }
  th:hover { background: #282a2c; }
  th button {
    all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; border-radius: 4px;
  }
  th .arrow { font-size: 12px; opacity: 0; }
  th:hover .arrow, th button:focus-visible .arrow { opacity: 0.5; }
  th[aria-sort="ascending"] .arrow, th[aria-sort="descending"] .arrow { opacity: 1; }
  th.num, td.num { text-align: right; font-variant-numeric: tabular-nums; }
  th.num button { flex-direction: row-reverse; }
  .tbl-empty { text-align: center; color: #9aa0a6; padding: 22px 12px; max-width: none; }
  td { padding: 8px 12px; border-bottom: 1px solid #282a2c; color: #e3e3e3; overflow-wrap: break-word; min-width: 90px; max-width: 300px; }
  th:first-child, td:first-child { position: sticky; left: 0; z-index: 1; max-width: min(300px, 40vw); }
  /* Only needed while other columns slide under it. */
  .tbl-outer.slid td:first-child { background: #131314; }
  td code { background: #282a2c; border-radius: 4px; padding: 1px 4px; font: 11.5px ui-monospace, monospace; overflow-wrap: anywhere; }
  tr:last-child td { border-bottom: 0; }
  tr:hover td { background: rgba(139, 92, 246, 0.08); }
  tr:hover td:first-child { background: #282a2c; }
  .sheet { display: none; flex-direction: column; gap: 10px; }
  .sheet-card { background: #1b1c1d; border: 1px solid #37393b; border-radius: 12px; padding: 12px 14px; }
  .sheet-title { font-size: 14px; font-weight: 600; color: #e3e3e3; margin-bottom: 8px; }
  .sheet-field + .sheet-field { margin-top: 8px; }
  .sheet-label { font-size: 12px; color: #9aa0a6; margin-bottom: 2px; }
  .sheet-value { font-size: 14px; line-height: 1.55; color: #e3e3e3; overflow-wrap: anywhere; }
  .sheet-value .katex-display { margin: 4px 0; overflow-x: auto; overflow-y: hidden; padding: 4px 0; }
</style>
${KATEX_HEAD}
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.6.1/dist/chart.umd.min.js" integrity="sha384-Emf5ZVIUiarAdhkgtqK+5/Z5qIvM6QoVrS+qAVtfyZVuD5lIHrac0me485+Antp0" crossorigin="anonymous"></script>
${T.MORE_VIEWS_JS}
</head>
<body data-giu-fit>
  <div class="oi-card">
    <div class="oi-head">
      <div>
        <h2 class="oi-title" id="tbl-title"></h2>
        <p class="oi-sub" id="tbl-sub"></p>
      </div>
      <div class="oi-tools" id="tbl-tools">
        <div id="view-switch" style="display:flex;gap:4px;"></div>
        <select id="pie-col-select" class="oi-select" aria-label="Column to chart" style="display:none;"></select>
        <input id="tbl-search" class="oi-search" type="search" placeholder="Filter rows..." aria-label="Filter rows" />
        <span id="tbl-count" class="oi-sub" style="margin:0;display:none;"></span>
      </div>
    </div>
    <div class="tbl-outer" id="tbl-outer">
    <div class="tbl-wrap" id="tbl-wrap" tabindex="0" role="region" aria-label="Table">
      <table>
        <thead id="tbl-head"></thead>
        <tbody id="tbl-body"></tbody>
      </table>
    </div>
    <div class="tbl-fade"></div>
    </div>
    <div class="sheet" id="tbl-sheet"></div>
    <div class="oi-chart-wrap" id="tbl-chart-wrap">
      <canvas id="tbl-chart"></canvas>
    </div>
  </div>
  ${KATEX_RENDER_JS}
  <script>
    (function () {
      var spec = ${serialized};
      var PALETTE = ['#8b5cf6', '#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#60a5fa'];
      var countEl = document.getElementById('tbl-count');
      var sortCol = -1;
      var sortAsc = true;
      var query = '';
      var sheet = ${sheet ? 'true' : 'false'};
      var currentView = sheet ? 'cards' : 'table';
      var sheetEl = document.getElementById('tbl-sheet');
      var chartInstance = null;

      document.getElementById('tbl-title').textContent = spec.title || 'Data Table';
      var subEl = document.getElementById('tbl-sub');
      if (spec.subtitle) { subEl.textContent = spec.subtitle; } else { subEl.style.display = 'none'; }

      var headEl = document.getElementById('tbl-head');
      var bodyEl = document.getElementById('tbl-body');
      var tblOuter = document.getElementById('tbl-outer');
      var tblScroll = document.getElementById('tbl-wrap');
      var chartWrap = document.getElementById('tbl-chart-wrap');
      var searchInput = document.getElementById('tbl-search');
      var viewSwitch = document.getElementById('view-switch');
      var pieSelect = document.getElementById('pie-col-select');

      ${readTableNumbers.toString()}
      ${tableIsMath.toString()}
      ${T.hoverLine.toString()}
      ${T.hoverMode.toString()}
      var numbers = readTableNumbers(spec.rows, spec.columns.length);

      // For charts: only cells that are nothing but a number and a unit.
      function chartNum(rowIdx, colIdx) {
        var n = numbers[colIdx][rowIdx];
        return n && n.exact ? n.num : null;
      }

      function columnData(colIdx) {
        return spec.rows.map(function (_, i) { var n = chartNum(i, colIdx); return n === null ? 0 : n; });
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
            var parsed = numbers[ci][ri];
            if (parsed && parsed.exact) {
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

      // Columns of very different size (population and density) can't share one axis.
      var oneColumnAtATime = (function () {
        var maxima = numericCols.map(function (c) {
          return Math.max.apply(null, columnData(c).map(Math.abs));
        }).filter(function (m) { return m > 0; });
        return maxima.length > 1 && Math.max.apply(null, maxima) / Math.min.apply(null, maxima) > 20;
      })();

      function usesColumnSelect(view) {
        return numericCols.length > 1 && (view === 'pie' || (view !== 'table' && oneColumnAtATime));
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
            data: columnData(selectedPieCol),
            backgroundColor: spec.rows.map(function (_, i) { return PALETTE[i % PALETTE.length]; }),
            borderColor: '#1b1c1d',
            borderWidth: 2
          }];
        } else {
          datasets = (oneColumnAtATime ? [selectedPieCol] : numericCols).map(function (colIdx, di) {
            var color = PALETTE[di % PALETTE.length];
            return {
              label: spec.columns[colIdx],
              data: columnData(colIdx),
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
            interaction: hoverMode(chartType),
            plugins: {
              legend: { labels: { color: '#e3e3e3', font: { size: 12 } } }
            },
            scales: chartType === 'radar'
              ? {
                  r: {
                    beginAtZero: true,
                    grid: { color: 'rgba(255,255,255,0.12)' },
                    angleLines: { color: 'rgba(255,255,255,0.12)' },
                    pointLabels: { color: '#c4c7c5', font: { size: 11.5 } },
                    ticks: { showLabelBackdrop: false, color: '#9aa0a6', font: { size: 10.5 } }
                  }
                }
              : isRadial
                ? {}
                : {
                    x: { grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { color: '#9aa0a6' } },
                    y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { color: '#9aa0a6' } }
                  }
          },
          plugins: [hoverLine()]
        });
      }

      // Cards or the plain table: one button each.
      function showSheet(on) {
        currentView = on ? 'cards' : 'table';
        sheetEl.style.display = on ? 'flex' : 'none';
        tblOuter.style.display = on ? 'none' : 'block';
        Array.prototype.forEach.call(viewSwitch.querySelectorAll('button'), function (b) {
          b.classList.toggle('active', b.dataset.view === currentView);
        });
        render();
      }
      if (sheet) {
        [['cards', 'Cards'], ['table', 'Table']].forEach(function (v) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'oi-btn';
          btn.textContent = v[1];
          btn.dataset.view = v[0];
          btn.addEventListener('click', function () { showSheet(v[0] === 'cards'); });
          viewSwitch.appendChild(btn);
        });
        if (spec.rows.length <= 8) searchInput.style.display = 'none';
      }

      if (!sheet && numericCols.length > 0 && !tableIsMath(spec) && window.Chart) {
        numericCols.forEach(function (colIdx) {
          var opt = document.createElement('option');
          opt.value = String(colIdx);
          opt.textContent = spec.columns[colIdx];
          pieSelect.appendChild(opt);
        });
        pieSelect.addEventListener('change', function () {
          if (usesColumnSelect(currentView)) renderChartView(currentView);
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
              tblOuter.style.display = 'block';
              searchInput.style.display = 'inline-block';
            } else {
              tblOuter.style.display = 'none';
              searchInput.style.display = 'none';
              chartWrap.style.display = 'block';
              pieSelect.style.display = usesColumnSelect(v) ? 'inline-block' : 'none';
              renderChartView(v);
            }
          });
          viewSwitch.appendChild(btn);
        });
        var viewBtns = Array.prototype.slice.call(viewSwitch.querySelectorAll('button'));
        if (window.giuMoreViews) window.giuMoreViews(viewBtns, viewBtns.slice(0, 3));
      }

      // A column sorts by number when nearly all its filled cells start with one and they
      // don't mix units ("900 g" and "1 kg").
      function sortsAsNumbers(col) {
        var filled = 0;
        var found = 0;
        var units = {};
        numbers[col].forEach(function (n, i) {
          if (String(spec.rows[i][col] === undefined ? '' : spec.rows[i][col]).trim()) filled += 1;
          if (n) {
            found += 1;
            if (n.unit) units[n.unit] = true;
          }
        });
        return found > 0 && found >= Math.ceil(filled * 0.8) && Object.keys(units).length <= 1;
      }

      // Cells without a number stay at the end in both directions.
      function compareNumbers(a, b, col) {
        var na = numbers[col][a], nb = numbers[col][b];
        if (!na || !nb) return (na ? 0 : 1) - (nb ? 0 : 1);
        return sortAsc ? na.num - nb.num : nb.num - na.num;
      }

      function compareText(a, b, col) {
        var order = String(spec.rows[a][col] || '').localeCompare(String(spec.rows[b][col] || ''), undefined, { numeric: true });
        return sortAsc ? order : -order;
      }

      // Plain text, with \x60code\x60 spans shown as code.
      function fillCell(td, value) {
        String(value).split(/\x60([^\x60]+)\x60/).forEach(function (part, i) {
          if (!part) return;
          var el = i % 2 ? document.createElement('code') : null;
          if (el) el.textContent = part;
          td.appendChild(el || document.createTextNode(part));
        });
      }

      // Columns of numbers line up on the right; the first column names the row.
      var numberCols = spec.columns.map(function (_, i) { return i > 0 && !tableIsMath(spec) && sortsAsNumbers(i); });

      function render() {
        headEl.textContent = '';
        var trHead = document.createElement('tr');
        spec.columns.forEach(function (col, idx) {
          var th = document.createElement('th');
          th.scope = 'col';
          if (numberCols[idx]) th.className = 'num';
          if (sortCol === idx) th.setAttribute('aria-sort', sortAsc ? 'ascending' : 'descending');
          var sortBtn = document.createElement('button');
          sortBtn.type = 'button';
          sortBtn.title = 'Sort by ' + col;
          var name = document.createElement('span');
          fillCell(name, col);
          sortBtn.appendChild(name);
          var arrow = document.createElement('span');
          arrow.className = 'arrow';
          arrow.setAttribute('aria-hidden', 'true');
          arrow.textContent = sortCol === idx && !sortAsc ? '▼' : '▲';
          sortBtn.appendChild(arrow);
          th.appendChild(sortBtn);
          th.addEventListener('click', function () {
            if (sortCol === idx) { sortAsc = !sortAsc; } else { sortCol = idx; sortAsc = true; }
            render();
          });
          trHead.appendChild(th);
        });
        headEl.appendChild(trHead);
        if (window.giuRenderMath) window.giuRenderMath(headEl);

        var filtered = spec.rows.map(function (_, i) { return i; }).filter(function (i) {
          if (!query) return true;
          return spec.rows[i].some(function (cell) { return String(cell).toLowerCase().indexOf(query) !== -1; });
        });

        if (sortCol >= 0) {
          var compare = sortsAsNumbers(sortCol) ? compareNumbers : compareText;
          filtered.sort(function (a, b) { return compare(a, b, sortCol); });
        }

        countEl.style.display = query ? 'inline' : 'none';
        countEl.textContent = query ? filtered.length + ' of ' + spec.rows.length : '';

        if (currentView === 'cards') {
          sheetEl.textContent = '';
          filtered.forEach(function (rowIdx) {
            var row = spec.rows[rowIdx];
            var card = document.createElement('div');
            card.className = 'sheet-card';
            var title = document.createElement('div');
            title.className = 'sheet-title';
            fillCell(title, row[0] !== undefined ? row[0] : '');
            card.appendChild(title);
            spec.columns.slice(1).forEach(function (col, k) {
              var value = row[k + 1];
              if (value === undefined || value === null || String(value).trim() === '') return;
              var field = document.createElement('div');
              field.className = 'sheet-field';
              var label = document.createElement('div');
              label.className = 'sheet-label';
              label.textContent = col;
              var body = document.createElement('div');
              body.className = 'sheet-value';
              // A cell that is one formula gets the whole width, as display maths.
              var text = String(value).trim();
              var only = /^\\$([^$]+)\\$$/.exec(text);
              fillCell(body, only ? '$$' + only[1] + '$$' : text);
              field.appendChild(label);
              field.appendChild(body);
              card.appendChild(field);
            });
            sheetEl.appendChild(card);
          });
          if (window.giuRenderMath) window.giuRenderMath(sheetEl);
          return;
        }
        bodyEl.textContent = '';
        if (!filtered.length) {
          var none = document.createElement('td');
          none.className = 'tbl-empty';
          none.colSpan = spec.columns.length;
          none.textContent = query ? 'No rows match “' + query + '”' : 'This table has no rows';
          bodyEl.appendChild(document.createElement('tr')).appendChild(none);
        }
        filtered.forEach(function (rowIdx) {
          var row = spec.rows[rowIdx];
          var tr = document.createElement('tr');
          spec.columns.forEach(function (_, idx) {
            var td = document.createElement('td');
            if (numberCols[idx]) td.className = 'num';
            fillCell(td, row[idx] !== undefined ? row[idx] : '');
            tr.appendChild(td);
          });
          bodyEl.appendChild(tr);
        });
        if (window.giuRenderMath) window.giuRenderMath(bodyEl);
        updateFade();
      }

      document.getElementById('tbl-search').addEventListener('input', function (e) {
        query = (e.target.value || '').trim().toLowerCase();
        render();
      });

      function updateFade() {
        var hidden = tblScroll.scrollWidth - tblScroll.clientWidth - tblScroll.scrollLeft;
        tblOuter.classList.toggle('more', hidden > 4);
        tblOuter.classList.toggle('slid', tblScroll.scrollLeft > 0);
      }
      tblScroll.addEventListener('scroll', updateFade);
      window.addEventListener('resize', updateFade);
      window.addEventListener('load', updateFade);

      if (sheet) showSheet(true);
      else render();
    })();
  </script>
</body>
</html>`;
  }

  T.readTableNumbers = readTableNumbers;
  T.tableIsSheet = tableIsSheet;
  T.tableIsMath = tableIsMath;
  T.buildTableHtml = buildTableHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
