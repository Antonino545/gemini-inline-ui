(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS } = T;

  function buildMarkmapHtml(markdownText) {
    const serializedMd = JSON.stringify(String(markdownText || '')).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 12px; }
  .mm-bar { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
  .mm-group { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .mm-bar button {
    background: #1a1a28; color: #d4d4e8; border: 1px solid #2f2f45;
    border-radius: 7px; padding: 5px 10px; font-size: 12px; cursor: pointer;
  }
  .mm-bar button:hover { background: #26263b; border-color: #4f46e5; }
  .mm-bar button.active { background: rgba(139, 92, 246, 0.24); border-color: #8b5cf6; color: #ede9fe; font-weight: 600; }
  .mm-auto-tag { font-size: 11px; color: #34d399; padding: 2px 7px; border-radius: 999px; background: rgba(16,185,129,0.12); border: 1px solid rgba(16,185,129,0.3); }
  #mindmap, #radial-svg { width: 100%; height: 440px; display: block; background: #11111a; border-radius: 10px; border: 1px solid #26263a; }
  .markmap-node text { fill: #ececf1 !important; font-family: Inter, system-ui, sans-serif !important; }
  .markmap-foreign { color: #ececf1 !important; }
  .markmap-foreign code { background: #1f1f33 !important; color: #c4b5fd !important; padding: 1px 5px; border-radius: 4px; border: 1px solid #32324d; font-size: 0.9em; }
  .cards-wrap { display: flex; flex-direction: column; gap: 12px; }
  .cards-root {
    background: linear-gradient(135deg, rgba(139,92,246,0.18), rgba(34,211,238,0.10));
    border: 1px solid rgba(139,92,246,0.4); border-radius: 12px; padding: 12px 16px;
    font-size: 15px; font-weight: 700; color: #f4f4f8; text-align: center;
  }
  .cards-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 10px; }
  .branch-card {
    background: #161622; border: 1px solid #2b2638; border-radius: 12px;
    padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; min-width: 0;
  }
  .branch-head {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    font-size: 13.5px; font-weight: 600; color: #f4f4f8; padding-bottom: 6px;
    border-bottom: 1px solid #252236; cursor: pointer;
  }
  .branch-dot { width: 8px; height: 8px; border-radius: 999px; flex-shrink: 0; }
  .branch-items { display: flex; flex-direction: column; gap: 6px; }
  .branch-item {
    font-size: 12.5px; color: #d4d4e8; line-height: 1.45; padding: 6px 8px;
    background: #11111a; border: 1px solid #232033; border-radius: 8px; overflow-wrap: anywhere;
  }
  .branch-item code { background: #1f1f33; color: #c4b5fd; padding: 1px 5px; border-radius: 4px; font-size: 11.5px; }
  .branch-item strong { color: #f4f4f8; }
  .sub-group { display: flex; flex-direction: column; gap: 4px; padding: 6px 8px; background: #11111a; border: 1px solid #232033; border-radius: 8px; }
  .sub-head { font-size: 12.5px; font-weight: 600; color: #f4f4f8; cursor: pointer; display: flex; justify-content: space-between; align-items: center; gap: 6px; overflow-wrap: anywhere; }
  .sub-head code, .exp-label code, .col-item code { background: #1f1f33; color: #c4b5fd; padding: 1px 5px; border-radius: 4px; font-size: 11.5px; }
  .sub-children { display: flex; flex-direction: column; gap: 4px; padding-left: 10px; margin-top: 3px; border-left: 1px solid #2e2a42; }
  .sub-leaf { font-size: 12px; color: #cbd5e1; line-height: 1.4; overflow-wrap: anywhere; }
  .exp-wrap { display: flex; flex-direction: column; gap: 8px; }
  .exp-toolbar { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .exp-search { flex: 1; min-width: 160px; background: #11111a; color: #ececf1; border: 1px solid #2f2f45; border-radius: 7px; padding: 6px 10px; font-size: 12px; outline: none; }
  .exp-search:focus { border-color: #8b5cf6; }
  .exp-tree { background: #11111a; border: 1px solid #26263a; border-radius: 10px; padding: 10px 12px; max-height: 420px; overflow: auto; }
  .exp-node { display: flex; flex-direction: column; }
  .exp-row { display: flex; align-items: center; gap: 6px; padding: 4px 6px; border-radius: 6px; cursor: pointer; font-size: 12.5px; color: #e2e8f0; }
  .exp-row:hover { background: rgba(139,92,246,0.12); }
  .exp-chev { width: 14px; font-size: 10px; color: #8b8ca3; text-align: center; flex-shrink: 0; }
  .exp-label { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .exp-count { font-size: 10.5px; color: #8b8ca3; background: #1a1a28; border: 1px solid #2b2638; border-radius: 999px; padding: 0 6px; flex-shrink: 0; }
  .exp-children { margin-left: 13px; padding-left: 10px; border-left: 1px solid #272438; display: flex; flex-direction: column; }
  .exp-match { background: rgba(251,191,36,0.16); border-radius: 4px; }
  .cols-wrap { display: flex; flex-direction: column; gap: 8px; }
  .cols-crumb { font-size: 12px; color: #a1a1b5; background: #11111a; border: 1px solid #26263a; border-radius: 8px; padding: 6px 10px; overflow-wrap: anywhere; }
  .cols-crumb span { color: #ede9fe; font-weight: 600; }
  .cols-track { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; }
  .col-pane { min-width: 215px; max-width: 280px; flex: 1 0 215px; background: #11111a; border: 1px solid #26263a; border-radius: 10px; max-height: 360px; overflow-y: auto; padding: 6px; display: flex; flex-direction: column; gap: 4px; }
  .col-item { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 9px; border-radius: 7px; font-size: 12px; color: #d4d4e8; cursor: pointer; text-align: left; background: transparent; border: 1px solid transparent; }
  .col-item:hover { background: #1a1a28; }
  .col-item.active { background: rgba(139,92,246,0.2); border-color: rgba(139,92,246,0.5); color: #f4f4f8; }
  .col-arrow { font-size: 11px; color: #8b8ca3; flex-shrink: 0; }
</style>
<script src="https://cdn.jsdelivr.net/npm/d3@7.9.2/dist/d3.min.js" integrity="sha384-LxfWGZyh6PaLjBRPf7NWiEYs9Mn0UQ6ZmqbLLZhxlOBBNWF2a2K0Pfc5efkrNnhQ" crossorigin="anonymous"></script>
<script src="https://cdn.jsdelivr.net/npm/markmap-lib@0.17.2/dist/browser/index.iife.js" integrity="sha384-vf0G3MyT6OuXjVoRy+JdDnO332+s7x3/fEXHv2IRkXPaCbWZ8Wph4Nkin1IzCK6Y" crossorigin="anonymous"></script>
<script src="https://cdn.jsdelivr.net/npm/markmap-view@0.17.2/dist/browser/index.js" integrity="sha384-df0Dv+ZD/ksCtfk9xGZ9AtjPyL7ycTjpadSZnUsQN+thceJ9HVOD2SupclusriBq" crossorigin="anonymous"></script>
  ${T.WHEEL_ZOOM_JS}
</head>
<body>
  <div class="mm-bar">
    <div class="mm-group" id="style-btns">
      <button data-style="explorer" type="button">Explorer</button>
      <button data-style="columns" type="button">Columns</button>
      <button data-style="cards" type="button">Cards</button>
      <button data-style="tree" type="button">Tree</button>
      <button data-style="radial" id="radial-btn" type="button">Radial</button>
      <span class="mm-auto-tag" id="auto-tag"></span>
    </div>
    <div class="mm-group" id="tree-controls">
      <button id="fit-btn" type="button">Fit to view</button>
      <button id="expand-btn" type="button">Expand all</button>
      <button id="collapse-btn" type="button">Collapse all</button>
    </div>
  </div>
  <div id="explorer-view" class="exp-wrap" style="display:none;"></div>
  <div id="columns-view" class="cols-wrap" style="display:none;"></div>
  <div id="cards-view" class="cards-wrap" style="display:none;"></div>
  <svg id="mindmap" style="display:none;"></svg>
  <svg id="radial-svg" style="display:none;"></svg>
  <script>
    (function () {
      var md = ${serializedMd};
      if (!window.markmap || !window.markmap.Transformer || !window.markmap.Markmap || !window.d3) {
        throw new Error('Failed to load Markmap/D3 library from CDN');
      }
      var PALETTE = ['#8b5cf6', '#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#60a5fa'];
      var Transformer = window.markmap.Transformer;
      var Markmap = window.markmap.Markmap;
      var transformer = new Transformer();
      var transformed = transformer.transform(md);
      var root = transformed.root;

      function stripHtml(html) {
        var tmp = document.createElement('div');
        tmp.innerHTML = html || '';
        return (tmp.textContent || '').trim();
      }

      var stats = { count: 0, totalLen: 0, leaves: 0, maxDepth: 0 };
      (function walk(n, depth) {
        stats.count += 1;
        if (depth > stats.maxDepth) stats.maxDepth = depth;
        if (!n.children || n.children.length === 0) {
          stats.leaves += 1;
          stats.totalLen += stripHtml(n.content).length;
        } else {
          n.children.forEach(function (c) { walk(c, depth + 1); });
        }
      })(root, 1);

      var avgLeafLen = stats.leaves > 0 ? stats.totalLen / stats.leaves : 0;
      var topBranches = (root.children || []).length;
      var showRadial = stats.count <= 16;
      document.getElementById('radial-btn').style.display = showRadial ? 'inline-block' : 'none';

      var bestStyle = (stats.count >= 45 || stats.maxDepth >= 5)
        ? 'explorer'
        : (avgLeafLen > 24 || stats.count >= 9)
          ? 'cards'
          : (topBranches >= 4 && avgLeafLen <= 28 && showRadial) ? 'radial' : 'tree';

      document.getElementById('auto-tag').textContent = 'Auto: ' + bestStyle.toUpperCase();

      var explorerEl = document.getElementById('explorer-view');
      var columnsEl = document.getElementById('columns-view');
      var cardsEl = document.getElementById('cards-view');
      var treeEl = document.getElementById('mindmap');
      var radialEl = document.getElementById('radial-svg');
      var treeControls = document.getElementById('tree-controls');

      var mmInstance = null;
      var radialRendered = false;
      var explorerQuery = '';
      var expState = new WeakMap();

      function renderExplorer() {
        explorerEl.textContent = '';

        var bar = document.createElement('div');
        bar.className = 'exp-toolbar';
        var search = document.createElement('input');
        search.type = 'search';
        search.className = 'exp-search';
        search.placeholder = 'Filter items...';
        search.value = explorerQuery;

        var expAllBtn = document.createElement('button');
        expAllBtn.type = 'button';
        expAllBtn.className = 'q-btn';
        expAllBtn.style.cssText = 'background:#1a1a28;color:#d4d4e8;border:1px solid #2f2f45;border-radius:7px;padding:5px 9px;font-size:11.5px;cursor:pointer;';
        expAllBtn.textContent = 'Expand All';
        expAllBtn.addEventListener('click', function () {
          (function setRec(n) { expState.set(n, true); (n.children || []).forEach(setRec); })(root);
          drawExpTree();
        });

        var l1Btn = document.createElement('button');
        l1Btn.type = 'button';
        l1Btn.style.cssText = expAllBtn.style.cssText;
        l1Btn.textContent = 'L1';
        l1Btn.addEventListener('click', function () {
          (function setRec(n, d) { expState.set(n, d < 2); (n.children || []).forEach(function (c) { setRec(c, d + 1); }); })(root, 1);
          drawExpTree();
        });

        var l2Btn = document.createElement('button');
        l2Btn.type = 'button';
        l2Btn.style.cssText = expAllBtn.style.cssText;
        l2Btn.textContent = 'L2';
        l2Btn.addEventListener('click', function () {
          (function setRec(n, d) { expState.set(n, d < 3); (n.children || []).forEach(function (c) { setRec(c, d + 1); }); })(root, 1);
          drawExpTree();
        });

        bar.appendChild(search);
        bar.appendChild(l1Btn);
        bar.appendChild(l2Btn);
        bar.appendChild(expAllBtn);
        explorerEl.appendChild(bar);

        var treeBox = document.createElement('div');
        treeBox.className = 'exp-tree';
        explorerEl.appendChild(treeBox);

        function matches(node, q) {
          if (!q) return true;
          if (stripHtml(node.content).toLowerCase().indexOf(q) !== -1) return true;
          return (node.children || []).some(function (c) { return matches(c, q); });
        }

        function buildNode(node, depth, color) {
          var q = explorerQuery.trim().toLowerCase();
          if (q && !matches(node, q)) return null;

          var wrap = document.createElement('div');
          wrap.className = 'exp-node';

          var hasChildren = node.children && node.children.length > 0;
          var isOpen = q ? true : (expState.has(node) ? expState.get(node) : depth <= 2);

          var row = document.createElement('div');
          row.className = 'exp-row';
          var chev = document.createElement('span');
          chev.className = 'exp-chev';
          chev.textContent = hasChildren ? (isOpen ? '▾' : '▸') : '•';
          if (depth === 2) chev.style.color = color;

          var lbl = document.createElement('span');
          lbl.className = 'exp-label';
          if (q && stripHtml(node.content).toLowerCase().indexOf(q) !== -1) {
            lbl.classList.add('exp-match');
          }
          lbl.innerHTML = node.content || '';
          row.appendChild(chev);
          row.appendChild(lbl);

          if (hasChildren) {
            var cnt = document.createElement('span');
            cnt.className = 'exp-count';
            cnt.textContent = String(node.children.length);
            row.appendChild(cnt);
            row.addEventListener('click', function () {
              expState.set(node, !isOpen);
              drawExpTree();
            });
          }
          wrap.appendChild(row);

          if (hasChildren && isOpen) {
            var chBox = document.createElement('div');
            chBox.className = 'exp-children';
            node.children.forEach(function (c, ci) {
              var sub = buildNode(c, depth + 1, depth === 1 ? PALETTE[ci % PALETTE.length] : color);
              if (sub) chBox.appendChild(sub);
            });
            wrap.appendChild(chBox);
          }
          return wrap;
        }

        function drawExpTree() {
          treeBox.textContent = '';
          var built = buildNode(root, 1, PALETTE[0]);
          if (built) {
            treeBox.appendChild(built);
          } else {
            var empty = document.createElement('div');
            empty.style.cssText = 'font-size:12px;color:#8b8ca3;padding:8px;';
            empty.textContent = 'No matching nodes.';
            treeBox.appendChild(empty);
          }
        }

        search.addEventListener('input', function (e) {
          explorerQuery = e.target.value || '';
          drawExpTree();
        });

        drawExpTree();
      }

      var colPath = [root];
      if (root.children && root.children.length > 0) colPath.push(root.children[0]);

      function renderColumns() {
        columnsEl.textContent = '';
        var crumb = document.createElement('div');
        crumb.className = 'cols-crumb';
        crumb.textContent = '';
        colPath.forEach(function (n, idx) {
          if (idx > 0) crumb.appendChild(document.createTextNode('  ›  '));
          var sp = document.createElement('span');
          sp.textContent = stripHtml(n.content);
          crumb.appendChild(sp);
        });
        columnsEl.appendChild(crumb);

        var track = document.createElement('div');
        track.className = 'cols-track';

        for (var level = 0; level < colPath.length; level += 1) {
          var parentNode = colPath[level];
          var list = parentNode.children || [];
          if (list.length === 0) break;

          (function (lvl, items) {
            var pane = document.createElement('div');
            pane.className = 'col-pane';
            items.forEach(function (item) {
              var btn = document.createElement('button');
              btn.type = 'button';
              btn.className = 'col-item' + (colPath[lvl + 1] === item ? ' active' : '');
              var lbl = document.createElement('span');
              lbl.innerHTML = item.content || '';
              btn.appendChild(lbl);
              if (item.children && item.children.length > 0) {
                var arr = document.createElement('span');
                arr.className = 'col-arrow';
                arr.textContent = '› ' + item.children.length;
                btn.appendChild(arr);
              }
              btn.addEventListener('click', function () {
                colPath = colPath.slice(0, lvl + 1);
                colPath.push(item);
                renderColumns();
              });
              pane.appendChild(btn);
            });
            track.appendChild(pane);
          })(level, list);
        }
        columnsEl.appendChild(track);
      }

      function renderCards() {
        cardsEl.textContent = '';
        var rootBanner = document.createElement('div');
        rootBanner.className = 'cards-root';
        rootBanner.textContent = stripHtml(root.content) || 'Mind Map';
        cardsEl.appendChild(rootBanner);

        var grid = document.createElement('div');
        grid.className = 'cards-grid';
        (root.children || []).forEach(function (branch, bi) {
          var color = PALETTE[bi % PALETTE.length];
          var card = document.createElement('div');
          card.className = 'branch-card';

          var head = document.createElement('div');
          head.className = 'branch-head';
          var left = document.createElement('span');
          left.textContent = stripHtml(branch.content);
          var dot = document.createElement('span');
          dot.className = 'branch-dot';
          dot.style.background = color;
          head.appendChild(left);
          head.appendChild(dot);

          var items = document.createElement('div');
          items.className = 'branch-items';
          (branch.children || []).forEach(function (child) {
            if (child.children && child.children.length > 0) {
              var sg = document.createElement('div');
              sg.className = 'sub-group';
              sg.style.borderLeft = '2px solid ' + color;
              var sh = document.createElement('div');
              sh.className = 'sub-head';
              var shTxt = document.createElement('span');
              shTxt.innerHTML = child.content || '';
              var shCnt = document.createElement('span');
              shCnt.className = 'exp-count';
              shCnt.textContent = String(child.children.length);
              sh.appendChild(shTxt);
              sh.appendChild(shCnt);

              var sc = document.createElement('div');
              sc.className = 'sub-children';
              (function appendDescendants(node) {
                (node.children || []).forEach(function (d) {
                  var lf = document.createElement('div');
                  lf.className = 'sub-leaf';
                  lf.innerHTML = d.content || '';
                  sc.appendChild(lf);
                  if (d.children && d.children.length > 0) appendDescendants(d);
                });
              })(child);

              sh.addEventListener('click', function () {
                sc.style.display = sc.style.display === 'none' ? 'flex' : 'none';
              });
              sg.appendChild(sh);
              sg.appendChild(sc);
              items.appendChild(sg);
            } else {
              var row = document.createElement('div');
              row.className = 'branch-item';
              row.style.borderLeft = '2px solid ' + color;
              row.innerHTML = child.content || '';
              items.appendChild(row);
            }
          });

          head.addEventListener('click', function () {
            items.style.display = items.style.display === 'none' ? 'flex' : 'none';
          });

          card.appendChild(head);
          card.appendChild(items);
          grid.appendChild(card);
        });
        cardsEl.appendChild(grid);
      }

      function renderTree() {
        if (!mmInstance) {
          mmInstance = Markmap.create('#mindmap', { autoFit: true, colorFreezeLevel: 2, scrollForPan: false, pan: false }, root);
          // pan:false only drops markmap's wheel-to-pan handler (it blocks page scrolling);
          // dragging still pans through the d3 zoom behaviour.
          window.giuGuardD3Zoom(mmInstance.zoom, mmInstance.svg);
        } else {
          mmInstance.fit();
        }
      }

      function renderRadial() {
        if (radialRendered) return;
        radialRendered = true;
        var d3 = window.d3;
        var svg = d3.select('#radial-svg');
        var width = 760, height = 440, radius = 175;
        svg.attr('viewBox', [-width / 2, -height / 2, width, height]);
        var g = svg.append('g');
        var radialZoom = d3.zoom().scaleExtent([0.4, 3]).on('zoom', function (e) { g.attr('transform', e.transform); });
        svg.call(radialZoom);
        window.giuGuardD3Zoom(radialZoom, svg);

        var hier = d3.hierarchy(root);
        d3.tree().size([2 * Math.PI, radius]).separation(function (a, b) {
          return (a.parent === b.parent ? 1 : 2) / (a.depth || 1);
        })(hier);

        g.append('g')
          .attr('fill', 'none')
          .attr('stroke', '#3b3b54')
          .attr('stroke-width', 1.5)
          .selectAll('path')
          .data(hier.links())
          .join('path')
          .attr('d', d3.linkRadial().angle(function (d) { return d.x; }).radius(function (d) { return d.y; }));

        var node = g.append('g')
          .selectAll('g')
          .data(hier.descendants())
          .join('g')
          .attr('transform', function (d) {
            return 'rotate(' + ((d.x * 180) / Math.PI - 90) + ') translate(' + d.y + ',0)';
          });

        node.append('circle')
          .attr('r', function (d) { return d.depth === 0 ? 7 : 4.5; })
          .attr('fill', function (d) { return PALETTE[d.depth % PALETTE.length]; });

        node.append('text')
          .attr('dy', '0.31em')
          .attr('x', function (d) { return d.x < Math.PI === !d.children ? 8 : -8; })
          .attr('text-anchor', function (d) { return d.x < Math.PI === !d.children ? 'start' : 'end'; })
          .attr('transform', function (d) { return d.x >= Math.PI ? 'rotate(180)' : null; })
          .attr('font-size', 11)
          .attr('fill', '#ececf1')
          .text(function (d) {
            var t = stripHtml(d.data.content);
            return t.length > 26 ? t.slice(0, 24) + '…' : t;
          });
      }

      function setStyle(style) {
        Array.prototype.forEach.call(document.querySelectorAll('#style-btns button'), function (b) {
          b.classList.toggle('active', b.dataset.style === style);
        });
        explorerEl.style.display = style === 'explorer' ? 'flex' : 'none';
        columnsEl.style.display = style === 'columns' ? 'flex' : 'none';
        cardsEl.style.display = style === 'cards' ? 'flex' : 'none';
        treeEl.style.display = style === 'tree' ? 'block' : 'none';
        radialEl.style.display = style === 'radial' ? 'block' : 'none';
        treeControls.style.display = style === 'tree' ? 'flex' : 'none';

        if (style === 'explorer') renderExplorer();
        else if (style === 'columns') renderColumns();
        else if (style === 'cards') renderCards();
        else if (style === 'tree') renderTree();
        else if (style === 'radial') renderRadial();
      }

      Array.prototype.forEach.call(document.querySelectorAll('#style-btns button'), function (b) {
        b.addEventListener('click', function () { setStyle(b.dataset.style); });
      });

      function toggleAll(node, fold) {
        if (node.children && node.children.length) {
          node.payload = Object.assign({}, node.payload, { fold: fold ? 1 : 0 });
          node.children.forEach(function (child) { toggleAll(child, fold); });
        }
      }

      document.getElementById('fit-btn').addEventListener('click', function () { if (mmInstance) mmInstance.fit(); });
      document.getElementById('expand-btn').addEventListener('click', function () {
        if (!mmInstance) return;
        toggleAll(root, false);
        mmInstance.setData(root);
        mmInstance.fit();
      });
      document.getElementById('collapse-btn').addEventListener('click', function () {
        if (!mmInstance) return;
        if (root.children) root.children.forEach(function (c) { toggleAll(c, true); });
        mmInstance.setData(root);
        mmInstance.fit();
      });

      setStyle(bestStyle);
    })();
  </script>
</body>
</html>`;
  }

  T.buildMarkmapHtml = buildMarkmapHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
