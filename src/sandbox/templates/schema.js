(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS } = T;

  // Path from one table edge to another along a lane at height "lane", with rounded corners.
  function schemaDetour(x1, y1, x2, y2, lane) {
    var dir = x2 >= x1 ? 1 : -1, gap = 13 * dir, r = 6, k = r * dir;
    var a = x1 + gap, b = x2 - gap;
    return 'M ' + x1 + ' ' + y1 + ' H ' + (a - k) + ' Q ' + a + ' ' + y1 + ' ' + a + ' ' + (y1 + r) +
      ' V ' + (lane - r) + ' Q ' + a + ' ' + lane + ' ' + (a + k) + ' ' + lane +
      ' H ' + (b - k) + ' Q ' + b + ' ' + lane + ' ' + b + ' ' + (lane - r) +
      ' V ' + (y2 + r) + ' Q ' + b + ' ' + y2 + ' ' + (b + k) + ' ' + y2 + ' H ' + x2;
  }

  function buildSchemaHtml(spec) {
    const serialized = JSON.stringify(spec).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 14px; }
  .sc-shell {
    background: #1b1c1d; border: 1px solid #37393b; border-radius: 12px;
    padding: 16px; width: 100%; max-width: 100%; overflow: hidden;
    display: flex; flex-direction: column; gap: 12px;
  }
  .sc-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
  .sc-title { font-size: 16px; font-weight: 700; color: #e3e3e3; margin: 0; }
  .sc-sub { font-size: 12px; color: #9aa0a6; margin: 3px 0 0; }
  .sc-legend { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; font-size: 12px; color: #c4c7c5; }
  .sc-badge { flex: 0 1 auto; max-width: 60%; padding: 1px 6px; border-radius: 4px; font-size: 12px; font-weight: 700; font-family: ui-monospace, monospace; }
  .sc-pk { background: rgba(245,158,11,0.18); color: #fbbf24; border: 1px solid rgba(245,158,11,0.35); }
  .sc-fk { background: rgba(56,189,248,0.18); color: #38bdf8; border: 1px solid rgba(56,189,248,0.35); }
  .sc-req { background: rgba(16,185,129,0.16); color: #6ee7b7; border: 1px solid rgba(16,185,129,0.3); }
  .sc-opt { background: rgba(148,163,184,0.14); color: #9aa0a6; border: 1px solid rgba(148,163,184,0.28); }
  .sc-tools { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .sc-search {
    flex: 1; min-width: 160px; background: #131314; color: #e3e3e3;
    border: 1px solid #37393b; border-radius: 8px; padding: 6px 10px; font-size: 12px; outline: none;
  }
  .sc-search:focus { border-color: #8b5cf6; }
  .sc-btn {
    background: #282a2c; color: #c4c7c5; border: 1px solid #37393b;
    border-radius: 8px; padding: 6px 11px; font-size: 12px; font-weight: 500; cursor: pointer;
  }
  .sc-btn:hover { background: #37393b; border-color: #8b5cf6; }
  .sc-btn.active { background: rgba(139,92,246,0.24); border-color: #8b5cf6; color: #ede9fe; }
  .sc-focus-bar {
    padding: 8px 11px; border-radius: 8px; background: #1b1c1d; border: 1px solid #37393b;
    font-size: 12px; color: #c4c7c5; line-height: 1.45; max-height: 82px; overflow-y: auto;
    display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
  }
  .sc-link-pill {
    padding: 2px 7px; border-radius: 8px; background: #282a2c; border: 1px solid #37393b;
    font-family: ui-monospace, monospace; font-size: 12px; color: #e3e3e3; white-space: nowrap;
  }
  .sc-stage {
    position: relative; width: 100%; overflow: hidden;
    background: radial-gradient(circle, rgba(255,255,255,0.06) 1px, transparent 1px);
    background-size: 18px 18px;
    border: 1px solid #37393b; border-radius: 12px; padding: 14px;
    cursor: grab;
  }
  .sc-stage:active { cursor: grabbing; }
  .sc-world {
    position: relative; width: 100%; transform-origin: 0 0; padding-bottom: 22px;
  }
  .sc-svg {
    position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; z-index: 1;
  }
  .sc-grid {
    position: relative; z-index: 2;
    display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 18px 34px; align-items: start;
  }
  .sc-card {
    background: #1b1c1d; border: 1px solid #37393b; border-radius: 12px;
    overflow: hidden; transition: opacity 150ms ease, border-color 150ms ease, box-shadow 150ms ease;
  }
  .sc-card.dim { opacity: 0.35; }
  .sc-card.focused { border-color: #8b5cf6; box-shadow: 0 0 0 1px rgba(139,92,246,0.4); }
  .sc-card-head {
    padding: 7px 10px; background: #282a2c; border-bottom: 1px solid #37393b;
    display: flex; justify-content: space-between; align-items: center; gap: 6px; cursor: pointer;
  }
  .sc-card-name { font-size: 12px; font-weight: 700; color: #e3e3e3; font-family: ui-monospace, monospace; overflow-wrap: anywhere; }
  .sc-fields { display: flex; flex-direction: column; }
  .sc-field {
    padding: 4px 10px; border-bottom: 1px solid #282a2c; font-size: 12px;
    display: flex; align-items: center; justify-content: space-between; gap: 6px;
    cursor: pointer; font-family: ui-monospace, monospace; color: #c4c7c5;
  }
  .sc-field > span:first-child { min-width: 0; overflow-wrap: anywhere; }
  .sc-field:last-child { border-bottom: 0; }
  .sc-field:hover { background: rgba(139,92,246,0.12); }
  .sc-field.active { background: rgba(139,92,246,0.22); color: #fff; }
</style>
</head>
<body data-giu-fit>
  <div class="sc-shell">
    <div class="sc-head">
      <div>
        <h2 class="sc-title" id="sc-title"></h2>
        <p class="sc-sub" id="sc-sub"></p>
      </div>
      <div class="sc-legend">
        <span><span class="sc-badge sc-pk">PK</span> Primary Key</span>
        <span><span class="sc-badge sc-fk">FK</span> Foreign Key</span>
        <span><span class="sc-badge sc-req">REQ</span> Required</span>
        <span><span class="sc-badge sc-opt">OPT</span> Optional</span>
      </div>
    </div>

    <div class="sc-tools">
      <input id="sc-search" class="sc-search" type="search" placeholder="Find a table or field" />
      <button id="sc-zout" class="sc-btn" type="button" title="Zoom out">−</button>
      <button id="sc-zreset" class="sc-btn" type="button" title="Reset zoom">100%</button>
      <button id="sc-zin" class="sc-btn" type="button" title="Zoom in">+</button>
      <button id="sc-all-btn" class="sc-btn active" type="button">All links</button>
    </div>

    <div class="sc-focus-bar" id="sc-focus">
      Click a table or a key to see its links.
    </div>

    <div class="sc-stage" id="sc-stage">
      <div class="sc-world" id="sc-world">
        <svg class="sc-svg" id="sc-svg"></svg>
        <div class="sc-grid" id="sc-grid"></div>
      </div>
    </div>
  </div>

  <script>
    (function () {
      var spec = ${serialized};
      var PALETTE = ['#8b5cf6', '#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#60a5fa'];

      document.getElementById('sc-title').textContent = spec.title || 'Relational Schema & Connections';
      var subEl = document.getElementById('sc-sub');
      if (spec.subtitle) { subEl.textContent = spec.subtitle; } else { subEl.style.display = 'none'; }

      var stageEl = document.getElementById('sc-stage');
      var worldEl = document.getElementById('sc-world');
      var gridEl = document.getElementById('sc-grid');
      var svgEl = document.getElementById('sc-svg');
      var focusBar = document.getElementById('sc-focus');
      var allBtn = document.getElementById('sc-all-btn');
      var searchInput = document.getElementById('sc-search');
      var zOutBtn = document.getElementById('sc-zout');
      var zResetBtn = document.getElementById('sc-zreset');
      var zInBtn = document.getElementById('sc-zin');

      var scale = 1, panX = 0, panY = 0, dragging = false, startX = 0, startY = 0;

      function applyTransform() {
        worldEl.style.transform = 'translate(' + panX + 'px,' + panY + 'px) scale(' + scale + ')';
        zResetBtn.textContent = Math.round(scale * 100) + '%';
      }

      stageEl.addEventListener('wheel', function (e) {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          var factor = e.deltaY < 0 ? 1.08 : 0.92;
          scale = Math.min(2.5, Math.max(0.45, scale * factor));
          applyTransform();
        }
      }, { passive: false });

      stageEl.addEventListener('mousedown', function (e) {
        if (e.target.closest('.sc-card')) return;
        dragging = true;
        startX = e.clientX - panX;
        startY = e.clientY - panY;
      });
      window.addEventListener('mousemove', function (e) {
        if (!dragging) return;
        panX = e.clientX - startX;
        panY = e.clientY - startY;
        applyTransform();
      });
      window.addEventListener('mouseup', function () { dragging = false; });

      zOutBtn.addEventListener('click', function () { scale = Math.max(0.4, scale - 0.15); applyTransform(); });
      zInBtn.addEventListener('click', function () { scale = Math.min(2.5, scale + 0.15); applyTransform(); });
      zResetBtn.addEventListener('click', function () { scale = 1; panX = 0; panY = 0; applyTransform(); });

      var selectedTarget = spec.focus || null;
      var query = '';
      var tableEls = {};
      var fieldEls = {};

      function splitRef(ref) {
        var s = String(ref || '').trim();
        var dot = s.indexOf('.');
        if (dot === -1) return { table: s, field: '' };
        return { table: s.slice(0, dot), field: s.slice(dot + 1) };
      }

      function renderCards() {
        gridEl.textContent = '';
        tableEls = {};
        fieldEls = {};
        var q = query.trim().toLowerCase();

        spec.tables.forEach(function (tbl) {
          var matchesTbl = !q || tbl.name.toLowerCase().indexOf(q) !== -1 ||
            tbl.fields.some(function (f) { return f.name.toLowerCase().indexOf(q) !== -1; });
          if (!matchesTbl) return;

          var card = document.createElement('div');
          card.className = 'sc-card';
          tableEls[tbl.id] = card;

          var head = document.createElement('div');
          head.className = 'sc-card-head';
          var name = document.createElement('span');
          name.className = 'sc-card-name';
          name.textContent = tbl.name;
          head.appendChild(name);

          if (tbl.tag) {
            var b = document.createElement('span');
            b.className = 'sc-badge ' + (tbl.tag.toUpperCase() === 'OPT' ? 'sc-opt' : 'sc-req');
            b.textContent = tbl.tag.toUpperCase();
            head.appendChild(b);
          }

          head.addEventListener('click', function () {
            selectedTarget = (selectedTarget === tbl.id) ? null : tbl.id;
            updateHighlightAndLinks();
          });
          card.appendChild(head);

          var fieldsBox = document.createElement('div');
          fieldsBox.className = 'sc-fields';
          tbl.fields.forEach(function (f) {
            var rowKey = tbl.id + '.' + f.name;
            var row = document.createElement('div');
            row.className = 'sc-field';
            fieldEls[rowKey] = row;

            var fn = document.createElement('span');
            fn.textContent = f.name;
            row.appendChild(fn);

            if (f.key) {
              var kb = document.createElement('span');
              kb.className = 'sc-badge ' + (f.key.toUpperCase() === 'PK' ? 'sc-pk' : 'sc-fk');
              kb.textContent = f.key.toUpperCase();
              row.appendChild(kb);
            }

            row.addEventListener('click', function (e) {
              e.stopPropagation();
              selectedTarget = (selectedTarget === rowKey) ? null : rowKey;
              updateHighlightAndLinks();
            });
            fieldsBox.appendChild(row);
          });

          card.appendChild(fieldsBox);
          gridEl.appendChild(card);
        });
      }

      ${schemaDetour.toString()}

      function linkMatchesSelection(link) {
        if (!selectedTarget) return true;
        var f = splitRef(link.from);
        var t = splitRef(link.to);
        return link.from === selectedTarget || link.to === selectedTarget ||
          f.table === selectedTarget || t.table === selectedTarget ||
          f.field === selectedTarget || t.field === selectedTarget;
      }

      function updateHighlightAndLinks() {
        allBtn.classList.toggle('active', !selectedTarget);

        var activeLinks = spec.links.filter(linkMatchesSelection);
        var activeTables = {};
        if (selectedTarget) {
          var selRef = splitRef(selectedTarget);
          activeTables[selRef.table] = true;
          activeLinks.forEach(function (l) {
            activeTables[splitRef(l.from).table] = true;
            activeTables[splitRef(l.to).table] = true;
          });
        }

        Object.keys(tableEls).forEach(function (tid) {
          var el = tableEls[tid];
          if (!selectedTarget) {
            el.classList.remove('dim', 'focused');
          } else {
            el.classList.toggle('dim', !activeTables[tid]);
            el.classList.toggle('focused', tid === selectedTarget || splitRef(selectedTarget).table === tid);
          }
        });

        Object.keys(fieldEls).forEach(function (rk) {
          fieldEls[rk].classList.toggle('active', rk === selectedTarget);
        });

        focusBar.textContent = '';
        if (!selectedTarget) {
          var hint = document.createElement('span');
          hint.textContent = 'Showing all ' + spec.links.length + ' relationships across ' + spec.tables.length + ' tables (Ctrl/Pinch + wheel to zoom, drag background to pan).';
          focusBar.appendChild(hint);
        } else if (activeLinks.length === 0) {
          var empty = document.createElement('span');
          empty.textContent = 'Selected "' + selectedTarget + '" — no direct links found.';
          focusBar.appendChild(empty);
        } else {
          var lbl = document.createElement('strong');
          lbl.textContent = selectedTarget + ':';
          focusBar.appendChild(lbl);
          activeLinks.forEach(function (l) {
            var pill = document.createElement('span');
            pill.className = 'sc-link-pill';
            pill.textContent = l.from + ' → ' + l.to + (l.label ? ' (' + l.label + ')' : '');
            focusBar.appendChild(pill);
          });
        }

        drawSvgLinks(activeLinks);
      }

      function getAnchorEl(ref) {
        if (fieldEls[ref]) return fieldEls[ref];
        var parts = splitRef(ref);
        if (fieldEls[parts.table + '.' + parts.field]) return fieldEls[parts.table + '.' + parts.field];
        return tableEls[parts.table] || null;
      }

      function drawSvgLinks(links) {
        svgEl.textContent = '';
        var worldRect = worldEl.getBoundingClientRect();
        var w = worldEl.offsetWidth || (worldRect.width / (scale || 1));
        var h = worldEl.offsetHeight || (worldRect.height / (scale || 1));
        if (!w || !h) return;

        svgEl.setAttribute('viewBox', '0 0 ' + w + ' ' + h);

        var defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        PALETTE.forEach(function (col, idx) {
          var m = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
          m.setAttribute('id', 'sc-arr-' + idx);
          m.setAttribute('viewBox', '0 -4 8 8');
          m.setAttribute('refX', '7');
          m.setAttribute('refY', '0');
          m.setAttribute('markerWidth', '6');
          m.setAttribute('markerHeight', '6');
          m.setAttribute('orient', 'auto');
          var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          p.setAttribute('d', 'M0,-4L8,0L0,4');
          p.setAttribute('fill', col);
          m.appendChild(p);
          defs.appendChild(m);
        });
        svgEl.appendChild(defs);

        links.forEach(function (l, li) {
          var elA = getAnchorEl(l.from);
          var elB = getAnchorEl(l.to);
          if (!elA || !elB) return;

          var rA = elA.getBoundingClientRect();
          var rB = elB.getBoundingClientRect();
          var inv = 1 / (scale || 1);
          var sameRow = Math.abs((rA.top + rA.height / 2) - (rB.top + rB.height / 2)) < 24 * scale;
          var aLeft = (rA.left + rA.width / 2) <= (rB.left + rB.width / 2);

          var x1 = ((aLeft ? rA.right : rA.left) - worldRect.left) * inv;
          var y1 = ((rA.top + rA.height / 2) - worldRect.top) * inv;
          var x2 = ((aLeft ? rB.left : rB.right) - worldRect.left) * inv;
          var y2 = ((rB.top + rB.height / 2) - worldRect.top) * inv;

          if (Math.abs(rA.left - rB.left) < 40 * scale) {
            x1 = (rA.right - worldRect.left) * inv;
            x2 = (rB.right - worldRect.left) * inv;
          }

          var dx = Math.max(36, Math.abs(x2 - x1) * 0.45);
          var c1x = (Math.abs(rA.left - rB.left) < 40) ? x1 + 36 : (aLeft ? x1 + dx : x1 - dx);
          var c2x = (Math.abs(rA.left - rB.left) < 40) ? x2 + 36 : (aLeft ? x2 - dx : x2 + dx);
          var cyOffset = sameRow && Math.abs(x2 - x1) > 250 ? -24 : 0;

          var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          var d = 'M ' + x1 + ' ' + y1 + ' C ' + c1x + ' ' + (y1 + cyOffset) + ', ' + c2x + ' ' + (y2 + cyOffset) + ', ' + x2 + ' ' + y2;
          // A table in between would look connected: go under it instead of behind it.
          var under = 0;
          Object.keys(tableEls).forEach(function (id) {
            if (id === splitRef(l.from).table || id === splitRef(l.to).table) return;
            var r = tableEls[id].getBoundingClientRect();
            var left = (r.left - worldRect.left) * inv, right = (r.right - worldRect.left) * inv;
            var top = (r.top - worldRect.top) * inv, bottom = (r.bottom - worldRect.top) * inv;
            if (left < Math.max(x1, x2) && right > Math.min(x1, x2) && top < Math.max(y1, y2) && bottom > Math.min(y1, y2)) {
              under = Math.max(under, bottom);
            }
          });
          if (under) d = schemaDetour(x1, y1, x2, y2, under + 9 + (li % 3) * 4);
          var colorIdx = li % PALETTE.length;
          path.setAttribute('d', d);
          path.setAttribute('fill', 'none');
          path.setAttribute('stroke', PALETTE[colorIdx]);
          path.setAttribute('stroke-width', selectedTarget ? '2.2' : '1.6');
          path.setAttribute('opacity', selectedTarget ? '0.92' : '0.68');
          path.setAttribute('marker-end', 'url(#sc-arr-' + colorIdx + ')');
          svgEl.appendChild(path);
        });
      }

      allBtn.addEventListener('click', function () {
        selectedTarget = null;
        updateHighlightAndLinks();
      });

      searchInput.addEventListener('input', function (e) {
        query = e.target.value || '';
        renderCards();
        updateHighlightAndLinks();
      });

      window.addEventListener('resize', function () {
        drawSvgLinks(spec.links.filter(linkMatchesSelection));
      });

      if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(function () {
          drawSvgLinks(spec.links.filter(linkMatchesSelection));
        }).observe(gridEl);
      }

      renderCards();
      requestAnimationFrame(updateHighlightAndLinks);
    })();
  </script>
</body>
</html>`;
  }

  T.schemaDetour = schemaDetour;
  T.buildSchemaHtml = buildSchemaHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
