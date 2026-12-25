(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS, KATEX_HEAD, KATEX_RENDER_JS } = T;

  function buildMetricsHtml(spec) {
    const serialized = JSON.stringify(spec).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 14px; }
  .m-shell { width: 100%; max-width: 680px; overflow: hidden; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; }
  .m-title { font-size: 16px; font-weight: 600; color: #e3e3e3; margin: 0; overflow-wrap: anywhere; }
  ${T.kpiPanelCss({ box: '.kpi-grid', cell: '.kpi-card', label: '.kpi-lbl', value: '.kpi-val', sub: '.kpi-sub', dot: '.kpi-dot' })}
  .bars-card {
    border: 1px solid #37393b; border-radius: 12px;
    padding: 16px; display: flex; flex-direction: column; gap: 16px; min-width: 0;
  }
  .bar-row { display: flex; flex-direction: column; gap: 8px; }
  .bar-meta { display: flex; justify-content: space-between; gap: 4px 12px; flex-wrap: wrap; font-size: 13px; color: #9aa0a6; }
  .bar-val { font-size: 14px; font-weight: 700; color: #e3e3e3; font-variant-numeric: tabular-nums; }
  .bar-track { height: 8px; border-radius: 999px; background: #282a2c; overflow: hidden; }
  .bar-track.over { position: relative; overflow: visible; }
  .bar-target { position: absolute; top: -3px; bottom: -3px; width: 2px; background: #e3e3e3; }
  .bar-fill { height: 100%; border-radius: 999px; transition: width 300ms ease; }
  .m-footer { font-size: 12px; color: #9aa0a6; padding-top: 12px; border-top: 1px solid #37393b; }
</style>
${KATEX_HEAD}
</head>
<body data-giu-fit>
  <div class="m-shell" id="m-root"></div>
  ${KATEX_RENDER_JS}
  <script>
    (function () {
      var spec = ${serialized};
      var root = document.getElementById('m-root');
      var COLOR_MAP = {
        green: '#10b981',
        emerald: '#10b981',
        amber: '#f59e0b',
        orange: '#f59e0b',
        red: '#ef4444',
        purple: '#8b5cf6',
        cyan: '#22d3ee',
        blue: '#38bdf8',
        yellow: '#facc15',
        pink: '#f472b6',
        teal: '#2dd4bf',
        gray: '#9aa0a6',
        grey: '#9aa0a6'
      };
      // Named colours or #hex / rgb() only; anything else falls back to the default.
      function pickColor(c) {
        c = String(c || '').trim();
        var named = COLOR_MAP[c.toLowerCase()];
        if (named) return named;
        return /^(#[0-9a-f]{3,8}|rgba?\\([\\d\\s.,%]+\\))$/i.test(c) ? c : '';
      }
      function withUnit(text, unit) {
        return unit ? text + (unit === '%' ? '%' : ' ' + unit) : text;
      }

      if (spec.title) {
        var h = document.createElement('h2');
        h.className = 'm-title';
        h.textContent = spec.title;
        root.appendChild(h);
      }

      if (spec.kpis && spec.kpis.length > 0) {
        var grid = document.createElement('div');
        grid.className = 'kpi-grid';
        spec.kpis.forEach(function (k) {
          var card = document.createElement('div');
          card.className = 'kpi-card';
          var lbl = document.createElement('div');
          lbl.className = 'kpi-lbl';
          lbl.textContent = k.label;
          var val = document.createElement('div');
          val.className = 'kpi-val';
          val.textContent = withUnit(k.value, k.unit);
          var kc = pickColor(k.color);
          // The colour goes on the change ("+12% vs last year"), or else on a dot by the label.
          var change = /^\\s*([+\\-−–▲▼↑↓]\\s*[\\d.,]*\\d\\s*%?)([^]*)$/.exec(k.sub || '');
          if (kc && !change) {
            var dot = document.createElement('span');
            dot.className = 'kpi-dot';
            dot.style.background = kc;
            lbl.insertBefore(dot, lbl.firstChild);
          }
          card.appendChild(lbl);
          card.appendChild(val);
          if (k.sub) {
            var sub = document.createElement('div');
            sub.className = 'kpi-sub';
            if (kc && change) {
              var part = document.createElement('b');
              part.style.color = kc;
              part.textContent = change[1];
              sub.appendChild(part);
              sub.appendChild(document.createTextNode(change[2]));
            } else {
              sub.textContent = k.sub;
            }
            card.appendChild(sub);
          }
          grid.appendChild(card);
        });
        root.appendChild(grid);
      }

      if (spec.bars && spec.bars.length > 0) {
        var barsCard = document.createElement('div');
        barsCard.className = 'bars-card';
        spec.bars.forEach(function (b) {
          var pct = Math.max(0, Math.min(100, (b.value / b.max) * 100));
          var fillCol = pickColor(b.color) || (pct >= 70 ? '#10b981' : '#f59e0b');
          var row = document.createElement('div');
          row.className = 'bar-row';
          var meta = document.createElement('div');
          meta.className = 'bar-meta';
          var lbl = document.createElement('span');
          lbl.textContent = b.label;
          var val = document.createElement('span');
          val.className = 'bar-val';
          // Over the goal: the bar is the value and a mark shows where the goal was.
          var over = b.value > b.max;
          var unit = withUnit('', b.unit);
          var shown = b.display === String(b.value) ? b.value.toLocaleString() + unit : b.display;
          val.textContent = over
            ? shown + ' (' + (Math.round((b.value / b.max) * 1000) / 10).toLocaleString() + '% of ' + b.max.toLocaleString() + unit + ')'
            : shown;
          meta.appendChild(lbl);
          meta.appendChild(val);

          var track = document.createElement('div');
          track.className = 'bar-track';
          var fill = document.createElement('div');
          fill.className = 'bar-fill';
          fill.style.width = pct + '%';
          fill.style.background = fillCol;
          track.appendChild(fill);
          if (over) {
            track.className = 'bar-track over';
            var target = document.createElement('div');
            target.className = 'bar-target';
            target.style.left = (b.max / b.value) * 100 + '%';
            track.appendChild(target);
          }

          row.appendChild(meta);
          row.appendChild(track);
          barsCard.appendChild(row);
        });
        if (spec.footer) {
          var foot = document.createElement('div');
          foot.className = 'm-footer';
          foot.textContent = spec.footer;
          barsCard.appendChild(foot);
        }
        root.appendChild(barsCard);
      }
      if (window.giuRenderMath) window.giuRenderMath(root);
    })();
  </script>
</body>
</html>`;
  }

  T.buildMetricsHtml = buildMetricsHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
