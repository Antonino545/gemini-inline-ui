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
  .m-title { font-size: 15px; font-weight: 600; color: #f4f4f8; margin: 0; overflow-wrap: anywhere; }
  .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
  .kpi-card {
    background: #16161d; border: 1px solid #272734; border-radius: 14px; padding: 14px 16px; min-width: 0;
  }
  .kpi-lbl { font-size: 12px; color: #9ca3af; overflow-wrap: anywhere; }
  .kpi-val { font-size: clamp(18px, 4vw, 24px); font-weight: 700; color: #f4f4f8; margin: 4px 0 2px; letter-spacing: -0.02em; overflow-wrap: anywhere; }
  .kpi-sub { font-size: 11.5px; color: #8b8ca3; overflow-wrap: anywhere; }
  .bars-card {
    background: #16161d; border: 1px solid #272734; border-radius: 14px;
    padding: 14px 16px; display: flex; flex-direction: column; gap: 12px; min-width: 0;
  }
  .bar-row { display: flex; flex-direction: column; gap: 5px; }
  .bar-meta { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 13px; color: #ececf1; }
  .bar-val { font-family: ui-monospace, monospace; font-weight: 600; }
  .bar-track { height: 7px; border-radius: 999px; background: #262634; overflow: hidden; }
  .bar-track.over { position: relative; overflow: visible; }
  .bar-target { position: absolute; top: -3px; bottom: -3px; width: 2px; background: #ececf1; }
  .bar-fill { height: 100%; border-radius: 999px; transition: width 300ms ease; }
  .m-footer { font-size: 11.5px; color: #8b8ca3; padding-top: 2px; }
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
        gray: '#9ca3af',
        grey: '#9ca3af'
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
          if (kc) {
            val.style.color = kc;
            card.style.borderTop = '3px solid ' + kc;
          }
          card.appendChild(lbl);
          card.appendChild(val);
          if (k.sub) {
            var sub = document.createElement('div');
            sub.className = 'kpi-sub';
            sub.textContent = k.sub;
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
