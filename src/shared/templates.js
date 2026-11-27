(function (root) {
  'use strict';

  const BASE_DARK_CSS = `
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #0d0d12;
      color: #ececf1;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      overflow-x: hidden;
      line-height: 1.5;
    }
  `;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildFlashcardsHtml(cards) {
    const serialized = JSON.stringify(cards).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 18px; }
  .deck-shell { max-width: 680px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
  .deck-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 13px; color: #a1a1b5; }
  .stats { display: flex; gap: 10px; align-items: center; }
  .pill { padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; background: #181826; border: 1px solid #2c2c40; }
  .pill.got { color: #34d399; border-color: rgba(52,211,153,0.3); }
  .pill.rev { color: #fbbf24; border-color: rgba(251,191,36,0.3); }
  .progress-track { width: 100%; height: 6px; border-radius: 999px; background: #1c1c2a; overflow: hidden; }
  .progress-fill { height: 100%; background: linear-gradient(90deg, #8b5cf6, #22d3ee); transition: width 200ms ease; }
  .scene { perspective: 1200px; cursor: pointer; }
  .card {
    position: relative; width: 100%; min-height: 220px;
    display: grid;
    transform-style: preserve-3d; transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .card.flipped { transform: rotateY(180deg); }
  .face {
    grid-area: 1 / 1; backface-visibility: hidden;
    background: #161622; border: 1px solid #2b2638; border-radius: 14px;
    padding: 24px; display: flex; flex-direction: column; justify-content: space-between; gap: 14px;
    box-shadow: 0 10px 30px rgba(0,0,0,0.35);
  }
  .face.back { transform: rotateY(180deg); background: #141826; border-color: #2c3852; }
  .face-meta { display: flex; justify-content: space-between; align-items: center; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #8b8ca3; }
  .tag { background: rgba(139,92,246,0.16); color: #c4b5fd; padding: 2px 8px; border-radius: 999px; }
  .face-text { font-size: 18px; font-weight: 600; color: #f4f4f8; text-align: center; margin: auto 0; white-space: pre-wrap; }
  .face.back .face-text { font-size: 16px; font-weight: 400; color: #d9e6ff; }
  .hint { text-align: center; font-size: 11px; color: #71718a; }
  .controls { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .btn-group { display: flex; gap: 8px; }
  button {
    background: #1a1a28; color: #ececf1; border: 1px solid #2f2f45;
    border-radius: 8px; padding: 8px 13px; font-size: 13px; font-weight: 500;
    cursor: pointer; transition: background 140ms ease, border-color 140ms ease;
  }
  button:hover { background: #242436; border-color: #4a4a6a; }
  button.primary { background: rgba(139,92,246,0.2); border-color: rgba(139,92,246,0.5); color: #ddd6fe; }
  button.got-btn { border-color: rgba(52,211,153,0.4); color: #6ee7b7; }
  button.rev-btn { border-color: rgba(251,191,36,0.4); color: #fcd34d; }
</style>
</head>
<body>
  <div class="deck-shell" tabindex="0" id="deck-shell">
    <div class="deck-top">
      <span id="counter">Card 1 / ${cards.length}</span>
      <div class="stats">
        <span class="pill got" id="got-count">Got it: 0</span>
        <span class="pill rev" id="rev-count">Review: 0</span>
      </div>
    </div>
    <div class="progress-track"><div class="progress-fill" id="progress-fill"></div></div>
    <div class="scene" id="scene">
      <div class="card" id="card">
        <div class="face front">
          <div class="face-meta"><span>Question</span><span class="tag" id="front-tag"></span></div>
          <div class="face-text" id="front-text"></div>
          <div class="hint">Click card or press Space to flip</div>
        </div>
        <div class="face back">
          <div class="face-meta"><span>Answer</span><span class="tag" id="back-tag"></span></div>
          <div class="face-text" id="back-text"></div>
          <div class="hint">Use ← / → to navigate</div>
        </div>
      </div>
    </div>
    <div class="controls">
      <div class="btn-group">
        <button id="prev-btn">← Prev</button>
        <button id="flip-btn" class="primary">Flip</button>
        <button id="next-btn">Next →</button>
      </div>
      <div class="btn-group">
        <button id="rev-btn" class="rev-btn">Review again</button>
        <button id="got-btn" class="got-btn">Got it ✓</button>
      </div>
    </div>
  </div>
  <script>
    (function () {
      var cards = ${serialized};
      var idx = 0;
      var flipped = false;
      var status = new Array(cards.length).fill(null);

      var cardEl = document.getElementById('card');
      var counterEl = document.getElementById('counter');
      var fillEl = document.getElementById('progress-fill');
      var frontText = document.getElementById('front-text');
      var backText = document.getElementById('back-text');
      var frontTag = document.getElementById('front-tag');
      var backTag = document.getElementById('back-tag');
      var gotCount = document.getElementById('got-count');
      var revCount = document.getElementById('rev-count');

      function render() {
        var c = cards[idx];
        frontText.textContent = c.front;
        backText.textContent = c.back;
        frontTag.textContent = c.tag || 'Card';
        backTag.textContent = c.tag || 'Card';
        counterEl.textContent = 'Card ' + (idx + 1) + ' / ' + cards.length;
        fillEl.style.width = (((idx + 1) / cards.length) * 100) + '%';
        cardEl.classList.toggle('flipped', flipped);
        var got = status.filter(function (s) { return s === 'got'; }).length;
        var rev = status.filter(function (s) { return s === 'rev'; }).length;
        gotCount.textContent = 'Got it: ' + got;
        revCount.textContent = 'Review: ' + rev;
      }

      function go(delta) {
        idx = (idx + delta + cards.length) % cards.length;
        flipped = false;
        render();
      }

      document.getElementById('scene').addEventListener('click', function () {
        flipped = !flipped;
        render();
      });
      document.getElementById('flip-btn').addEventListener('click', function () {
        flipped = !flipped;
        render();
      });
      document.getElementById('prev-btn').addEventListener('click', function () { go(-1); });
      document.getElementById('next-btn').addEventListener('click', function () { go(1); });
      document.getElementById('got-btn').addEventListener('click', function () {
        status[idx] = 'got';
        go(1);
      });
      document.getElementById('rev-btn').addEventListener('click', function () {
        status[idx] = 'rev';
        go(1);
      });

      window.addEventListener('keydown', function (e) {
        if (e.code === 'Space') {
          e.preventDefault();
          flipped = !flipped;
          render();
        } else if (e.code === 'ArrowRight') {
          go(1);
        } else if (e.code === 'ArrowLeft') {
          go(-1);
        }
      });

      render();
    })();
  </script>
</body>
</html>`;
  }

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
</style>
<script src="https://cdn.jsdelivr.net/npm/d3@7.9.2/dist/d3.min.js" integrity="sha384-LxfWGZyh6PaLjBRPf7NWiEYs9Mn0UQ6ZmqbLLZhxlOBBNWF2a2K0Pfc5efkrNnhQ" crossorigin="anonymous"></script>
<script src="https://cdn.jsdelivr.net/npm/markmap-lib@0.17.2/dist/browser/index.iife.js" integrity="sha384-vf0G3MyT6OuXjVoRy+JdDnO332+s7x3/fEXHv2IRkXPaCbWZ8Wph4Nkin1IzCK6Y" crossorigin="anonymous"></script>
<script src="https://cdn.jsdelivr.net/npm/markmap-view@0.17.2/dist/browser/index.js" integrity="sha384-df0Dv+ZD/ksCtfk9xGZ9AtjPyL7ycTjpadSZnUsQN+thceJ9HVOD2SupclusriBq" crossorigin="anonymous"></script>
</head>
<body>
  <div class="mm-bar">
    <div class="mm-group" id="style-btns">
      <button data-style="cards" type="button">Cards</button>
      <button data-style="tree" type="button">Tree</button>
      <button data-style="radial" type="button">Radial</button>
      <span class="mm-auto-tag" id="auto-tag"></span>
    </div>
    <div class="mm-group" id="tree-controls">
      <button id="fit-btn" type="button">Fit to view</button>
      <button id="expand-btn" type="button">Expand all</button>
      <button id="collapse-btn" type="button">Collapse all</button>
    </div>
  </div>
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

      var stats = { count: 0, totalLen: 0, leaves: 0 };
      (function walk(n) {
        stats.count += 1;
        if (!n.children || n.children.length === 0) {
          stats.leaves += 1;
          stats.totalLen += stripHtml(n.content).length;
        } else {
          n.children.forEach(walk);
        }
      })(root);

      var avgLeafLen = stats.leaves > 0 ? stats.totalLen / stats.leaves : 0;
      var topBranches = (root.children || []).length;
      var bestStyle = (avgLeafLen > 36 || stats.count >= 10)
        ? 'cards'
        : (topBranches >= 4 && avgLeafLen <= 28) ? 'radial' : 'tree';

      document.getElementById('auto-tag').textContent = 'Auto: ' + bestStyle.toUpperCase();

      var cardsEl = document.getElementById('cards-view');
      var treeEl = document.getElementById('mindmap');
      var radialEl = document.getElementById('radial-svg');
      var treeControls = document.getElementById('tree-controls');

      var mmInstance = null;
      var radialRendered = false;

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
          function collectLeaves(node, list) {
            if (!node.children || node.children.length === 0) {
              list.push(node);
            } else {
              if (node !== branch) list.push(node);
              node.children.forEach(function (c) { collectLeaves(c, list); });
            }
          }
          var leafList = [];
          collectLeaves(branch, leafList);
          leafList.forEach(function (lf) {
            var row = document.createElement('div');
            row.className = 'branch-item';
            row.style.borderLeft = '2px solid ' + color;
            row.innerHTML = lf.content || '';
            items.appendChild(row);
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
          mmInstance = Markmap.create('#mindmap', { autoFit: true, colorFreezeLevel: 2 }, root);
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
        svg.call(d3.zoom().scaleExtent([0.4, 3]).on('zoom', function (e) { g.attr('transform', e.transform); }));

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
        cardsEl.style.display = style === 'cards' ? 'flex' : 'none';
        treeEl.style.display = style === 'tree' ? 'block' : 'none';
        radialEl.style.display = style === 'radial' ? 'block' : 'none';
        treeControls.style.display = style === 'tree' ? 'flex' : 'none';

        if (style === 'cards') renderCards();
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

  function buildMermaidHtml(mermaidCode) {
    const serializedCode = JSON.stringify(String(mermaidCode || '')).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 12px; }
  .mermaid-bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; gap: 8px; }
  .mermaid-hint { font-size: 12px; color: #8b8ca3; }
  .mermaid-btns { display: flex; gap: 6px; }
  .mermaid-btns button {
    background: #1a1a28; color: #ececf1; border: 1px solid #2f2f45;
    border-radius: 7px; padding: 5px 10px; font-size: 12px; cursor: pointer;
  }
  .mermaid-btns button:hover { background: #26263b; }
  #viewport {
    width: 100%; height: 420px; overflow: hidden; position: relative;
    background: #11111a; border: 1px solid #26263a; border-radius: 10px; cursor: grab;
  }
  #viewport:active { cursor: grabbing; }
  #stage { transform-origin: 0 0; display: inline-block; padding: 20px; }
</style>
<script src="https://cdn.jsdelivr.net/npm/mermaid@11.17.2/dist/mermaid.min.js" integrity="sha384-EOXBFmc3gx5mb+vn0vPvvGqACToJD24hhacX5Yx+8NUUQrHIle/Qi5Bg9o3zKwW2" crossorigin="anonymous"></script>
</head>
<body>
  <div class="mermaid-bar">
    <span class="mermaid-hint">Scroll to zoom · Drag to pan</span>
    <div class="mermaid-btns">
      <button id="reset-btn">Reset view</button>
      <button id="png-btn">Export PNG</button>
    </div>
  </div>
  <div id="viewport"><div id="stage"></div></div>
  <script>
    (async function () {
      if (!window.mermaid) {
        throw new Error('Failed to load Mermaid v11 from CDN');
      }
      window.mermaid.initialize({
        startOnLoad: false,
        theme: 'dark',
        look: 'handDrawn',
        themeVariables: {
          background: '#11111a',
          primaryColor: '#251e3e',
          primaryBorderColor: '#8b5cf6',
          primaryTextColor: '#ececf1',
          lineColor: '#38bdf8',
          secondaryColor: '#172536',
          tertiaryColor: '#1b1b2b'
        }
      });

      var code = ${serializedCode};
      var stage = document.getElementById('stage');
      var out = await window.mermaid.render('mermaid-svg-' + Date.now(), code);
      stage.innerHTML = out.svg;

      var viewport = document.getElementById('viewport');
      var scale = 1, panX = 0, panY = 0, dragging = false, startX = 0, startY = 0;

      function applyTransform() {
        stage.style.transform = 'translate(' + panX + 'px,' + panY + 'px) scale(' + scale + ')';
      }

      viewport.addEventListener('wheel', function (e) {
        e.preventDefault();
        var delta = e.deltaY < 0 ? 1.1 : 0.9;
        scale = Math.min(4, Math.max(0.3, scale * delta));
        applyTransform();
      }, { passive: false });

      viewport.addEventListener('mousedown', function (e) {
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

      document.getElementById('reset-btn').addEventListener('click', function () {
        scale = 1; panX = 0; panY = 0; applyTransform();
      });

      document.getElementById('png-btn').addEventListener('click', function () {
        var svgEl = stage.querySelector('svg');
        if (!svgEl) return;
        var svgData = new XMLSerializer().serializeToString(svgEl);
        var blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var img = new Image();
        img.onload = function () {
          var canvas = document.createElement('canvas');
          canvas.width = (img.width || 800) * 2;
          canvas.height = (img.height || 600) * 2;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#0d0d12';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(url);
          var a = document.createElement('a');
          a.download = 'gemini-diagram.png';
          a.href = canvas.toDataURL('image/png');
          a.click();
        };
        img.src = url;
      });
    })();
  </script>
</body>
</html>`;
  }

  function buildSvgHtml(svgCode) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { display: flex; align-items: center; justify-content: center; padding: 16px; min-height: 160px; }
  svg { max-width: 100%; height: auto; }
</style>
</head>
<body>${svgCode}</body>
</html>`;
  }

  function buildErrorHtml(message) {
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><style>${BASE_DARK_CSS}</style></head>
<body>
  <div style="padding:16px;color:#fca5a5;font-size:14px;">${escapeHtml(message)}</div>
</body>
</html>`;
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
  .oi-canvas-wrap { position: relative; width: 100%; min-width: 0; height: 300px; }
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

      function showChartView() {
        tableWrap.style.display = 'none';
        canvasWrap.style.display = 'block';
        tblBtn.classList.remove('active');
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
            renderChart();
          });
          controlsEl.insertBefore(btn, tblBtn);
        });
      }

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

        var datasets = spec.datasets.map(function (ds, idx) {
          var baseColor = ds.color || PALETTE[idx % PALETTE.length];
          var bg = (chartJsType === 'pie' || chartJsType === 'doughnut')
            ? ds.data.map(function (_, di) { return PALETTE[di % PALETTE.length]; })
            : isArea
              ? hexToRgba(baseColor, 0.22)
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
            fill: isArea,
            pointRadius: chartJsType === 'scatter' ? 5 : 3,
            pointHoverRadius: 6
          };
        });

        var scales = isRadial ? {} : {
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
                padding: 10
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

  function buildGraphHtml(spec) {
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
    padding: 14px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.38);
  }
  .oi-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 10px;
    flex-wrap: wrap;
  }
  .oi-title { font-size: 15px; font-weight: 600; color: #f4f4f8; margin: 0; }
  .oi-sub { font-size: 12px; color: #8b8ca3; margin: 2px 0 0; }
  .oi-controls { display: flex; align-items: center; gap: 6px; }
  .oi-btn {
    background: #1e1e2e; color: #d4d4e8; border: 1px solid #302c44;
    border-radius: 7px; padding: 4px 9px; font-size: 11px; font-weight: 500;
    cursor: pointer;
  }
  .oi-btn:hover { background: #29293e; border-color: #4f46e5; }
  #graph-svg {
    width: 100%;
    height: 400px;
    display: block;
    background: #0f0f17;
    border: 1px solid #252236;
    border-radius: 10px;
    cursor: grab;
  }
  #graph-svg:active { cursor: grabbing; }
  .oi-info {
    margin-top: 10px;
    padding: 9px 12px;
    background: #11111a;
    border: 1px solid #262338;
    border-radius: 8px;
    font-size: 12px;
    color: #c7c7db;
    min-height: 36px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .oi-group-pill {
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(139, 92, 246, 0.18);
    color: #ddd6fe;
  }
</style>
<script src="https://cdn.jsdelivr.net/npm/d3@7.9.2/dist/d3.min.js" integrity="sha384-LxfWGZyh6PaLjBRPf7NWiEYs9Mn0UQ6ZmqbLLZhxlOBBNWF2a2K0Pfc5efkrNnhQ" crossorigin="anonymous"></script>
</head>
<body>
  <div class="oi-card">
    <div class="oi-head">
      <div>
        <h2 class="oi-title" id="graph-title"></h2>
        <p class="oi-sub" id="graph-sub"></p>
      </div>
      <div class="oi-controls">
        <button class="oi-btn" id="reset-btn" type="button">Reset View</button>
        <button class="oi-btn" id="png-btn" type="button">Export PNG</button>
      </div>
    </div>
    <svg id="graph-svg"></svg>
    <div class="oi-info" id="node-info">
      <span>Drag nodes · Scroll to zoom · Click a node to inspect details</span>
    </div>
  </div>
  <script>
    (function () {
      if (!window.d3) {
        throw new Error('Failed to load D3 v7 from CDN');
      }
      var d3 = window.d3;
      var spec = ${serialized};
      var PALETTE = ['#8b5cf6', '#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#60a5fa'];

      document.getElementById('graph-title').textContent = spec.title || 'Interactive Network Graph';
      var subEl = document.getElementById('graph-sub');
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

      var groups = Array.from(new Set(spec.nodes.map(function (n) { return n.group || 'default'; })));
      function colorForGroup(group) {
        var idx = groups.indexOf(group || 'default');
        return PALETTE[(idx >= 0 ? idx : 0) % PALETTE.length];
      }

      var svg = d3.select('#graph-svg');
      var width = 760;
      var height = 400;
      svg.attr('viewBox', [0, 0, width, height]).attr('preserveAspectRatio', 'xMidYMid meet');

      var defs = svg.append('defs');
      defs.append('marker')
        .attr('id', 'arrow')
        .attr('viewBox', '0 -5 10 10')
        .attr('refX', 22)
        .attr('refY', 0)
        .attr('markerWidth', 6)
        .attr('markerHeight', 6)
        .attr('orient', 'auto')
        .append('path')
        .attr('d', 'M0,-5L10,0L0,5')
        .attr('fill', '#4b5563');

      var g = svg.append('g');
      var zoom = d3.zoom().scaleExtent([0.3, 4]).on('zoom', function (event) {
        g.attr('transform', event.transform);
      });
      svg.call(zoom);

      var nodes = spec.nodes.map(function (n) { return Object.assign({}, n); });
      var links = spec.edges.map(function (e) { return Object.assign({}, e); });

      if (spec.layout === 'dag' || spec.layout === 'tree') {
        var inDeg = {};
        nodes.forEach(function (n) { inDeg[n.id] = 0; });
        links.forEach(function (l) {
          if (inDeg[l.target] !== undefined) inDeg[l.target] += 1;
        });
        var rank = {};
        var queue = nodes.filter(function (n) { return inDeg[n.id] === 0; }).map(function (n) { return n.id; });
        if (queue.length === 0 && nodes.length > 0) queue.push(nodes[0].id);
        queue.forEach(function (id) { rank[id] = 0; });
        while (queue.length > 0) {
          var curr = queue.shift();
          links.forEach(function (l) {
            if (l.source === curr) {
              var nextRank = (rank[curr] || 0) + 1;
              if (rank[l.target] === undefined || nextRank > rank[l.target]) {
                rank[l.target] = nextRank;
                queue.push(l.target);
              }
            }
          });
        }
        var maxRank = Math.max(1, Math.max.apply(null, Object.values(rank).concat([0])));
        var buckets = {};
        nodes.forEach(function (n) {
          var r = rank[n.id] || 0;
          if (!buckets[r]) buckets[r] = [];
          buckets[r].push(n);
        });
        Object.keys(buckets).forEach(function (rKey) {
          var list = buckets[rKey];
          var rNum = Number(rKey);
          var xPos = 80 + (rNum / maxRank) * (width - 160);
          list.forEach(function (n, idx) {
            n.dagX = xPos;
            n.dagY = ((idx + 1) / (list.length + 1)) * height;
            n.x = n.dagX;
            n.y = n.dagY;
          });
        });
      }

      var simulation = d3.forceSimulation(nodes)
        .force('link', d3.forceLink(links).id(function (d) { return d.id; }).distance(120))
        .force('charge', d3.forceManyBody().strength(-340))
        .force('collide', d3.forceCollide(36));

      if (spec.layout === 'dag' || spec.layout === 'tree') {
        simulation
          .force('x', d3.forceX(function (d) { return d.dagX || width / 2; }).strength(0.85))
          .force('y', d3.forceY(function (d) { return d.dagY || height / 2; }).strength(0.45));
      } else {
        simulation.force('center', d3.forceCenter(width / 2, height / 2));
      }

      var link = g.append('g')
        .selectAll('line')
        .data(links)
        .join('line')
        .attr('stroke', '#3b3b54')
        .attr('stroke-width', 1.6)
        .attr('marker-end', 'url(#arrow)');

      var linkLabel = g.append('g')
        .selectAll('text')
        .data(links.filter(function (l) { return Boolean(l.label); }))
        .join('text')
        .text(function (d) { return d.label; })
        .attr('font-size', 10)
        .attr('fill', '#9ca3af')
        .attr('text-anchor', 'middle');

      var node = g.append('g')
        .selectAll('g')
        .data(nodes)
        .join('g')
        .style('cursor', 'pointer')
        .call(d3.drag()
          .on('start', function (event, d) {
            if (!event.active) simulation.alphaTarget(0.3).restart();
            d.fx = d.x;
            d.fy = d.y;
          })
          .on('drag', function (event, d) {
            d.fx = event.x;
            d.fy = event.y;
          })
          .on('end', function (event, d) {
            if (!event.active) simulation.alphaTarget(0);
            d.fx = null;
            d.fy = null;
          }));

      node.append('circle')
        .attr('r', 15)
        .attr('fill', function (d) { return colorForGroup(d.group); })
        .attr('stroke', '#0d0d12')
        .attr('stroke-width', 2.5);

      node.append('text')
        .text(function (d) { return d.label; })
        .attr('x', 20)
        .attr('y', 4)
        .attr('font-size', 12)
        .attr('font-weight', 500)
        .attr('fill', '#ececf1');

      var infoEl = document.getElementById('node-info');
      node.on('click', function (_, d) {
        infoEl.textContent = '';
        var left = document.createElement('span');
        left.textContent = d.label + (d.info ? ': ' + d.info : '');
        var pill = document.createElement('span');
        pill.className = 'oi-group-pill';
        pill.textContent = d.group || 'default';
        infoEl.appendChild(left);
        infoEl.appendChild(pill);
      });

      simulation.on('tick', function () {
        link
          .attr('x1', function (d) { return d.source.x; })
          .attr('y1', function (d) { return d.source.y; })
          .attr('x2', function (d) { return d.target.x; })
          .attr('y2', function (d) { return d.target.y; });

        linkLabel
          .attr('x', function (d) { return (d.source.x + d.target.x) / 2; })
          .attr('y', function (d) { return (d.source.y + d.target.y) / 2 - 4; });

        node.attr('transform', function (d) { return 'translate(' + d.x + ',' + d.y + ')'; });
      });

      document.getElementById('reset-btn').addEventListener('click', function () {
        svg.transition().duration(300).call(zoom.transform, d3.zoomIdentity);
      });

      document.getElementById('png-btn').addEventListener('click', function () {
        var svgNode = document.getElementById('graph-svg');
        var svgData = new XMLSerializer().serializeToString(svgNode);
        var blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var img = new Image();
        img.onload = function () {
          var canvas = document.createElement('canvas');
          canvas.width = width * 2;
          canvas.height = height * 2;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#0f0f17';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(url);
          var a = document.createElement('a');
          a.download = 'gemini-graph.png';
          a.href = canvas.toDataURL('image/png');
          a.click();
        };
        img.src = url;
      });
    })();
  </script>
</body>
</html>`;
  }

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

      function parseNum(val) {
        if (typeof val === 'number') return Number.isFinite(val) ? val : null;
        var s = String(val || '').replace(/,/g, '').trim();
        var m = s.match(/^-?\d+(?:\.\d+)?/);
        return m ? Number(m[0]) : null;
      }

      var numericCols = [];
      for (var ci = 1; ci < spec.columns.length; ci += 1) {
        var validCount = 0;
        for (var ri = 0; ri < spec.rows.length; ri += 1) {
          if (parseNum(spec.rows[ri][ci]) !== null) validCount += 1;
        }
        if (spec.rows.length > 0 && validCount >= Math.ceil(spec.rows.length * 0.5)) {
          numericCols.push(ci);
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
            scales: isRadial ? {} : {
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
</body>
</html>`;
  }

  function buildFlowHtml(spec) {
    const serialized = JSON.stringify(spec).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 14px; }
  .flow-shell {
    background: #141418;
    border: 1px solid #262630;
    border-radius: 14px;
    padding: 16px;
    width: 100%;
    max-width: 680px;
    overflow: hidden;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .flow-title { font-size: 15px; font-weight: 600; color: #f4f4f8; margin: 0; overflow-wrap: anywhere; }
  .flow-sub { font-size: 12px; color: #8b8ca3; margin: 2px 0 6px; overflow-wrap: anywhere; }
  .flow-step {
    background: #1c1c24;
    border: 1px solid #2b2b38;
    border-radius: 10px;
    padding: 11px 14px;
    text-align: center;
  }
  .flow-step-title { font-size: 13.5px; font-weight: 600; color: #f4f4f8; overflow-wrap: anywhere; }
  .flow-step-desc { font-size: 12px; color: #9ca3af; margin-top: 4px; overflow-wrap: anywhere; }
  .flow-arrow { text-align: center; color: #8b8ca3; font-size: 13px; line-height: 1; user-select: none; }
  .flow-loop {
    background: #17171f;
    border: 1px solid #2a2a36;
    border-radius: 12px;
    padding: 12px 14px;
  }
  .loop-badge {
    display: inline-block;
    font-size: 11px;
    font-weight: 600;
    color: #38bdf8;
    background: rgba(56, 189, 248, 0.14);
    border: 1px solid rgba(56, 189, 248, 0.28);
    border-radius: 6px;
    padding: 2px 8px;
    margin-bottom: 10px;
  }
  .loop-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    border-left: 1px solid #2f2f3d;
    margin-left: 8px;
    padding-left: 14px;
  }
  .loop-item { display: flex; align-items: flex-start; gap: 10px; font-size: 13px; color: #e5e7eb; position: relative; }
  .loop-num {
    position: absolute;
    left: -21px;
    background: #17171f;
    color: #9ca3af;
    font-size: 11px;
    font-family: ui-monospace, monospace;
    padding: 1px 4px;
  }
</style>
</head>
<body>
  <div class="flow-shell" id="flow-root"></div>
  <script>
    (function () {
      var spec = ${serialized};
      var root = document.getElementById('flow-root');

      if (spec.title) {
        var h = document.createElement('h2');
        h.className = 'flow-title';
        h.textContent = spec.title;
        root.appendChild(h);
      }
      if (spec.subtitle) {
        var sub = document.createElement('p');
        sub.className = 'flow-sub';
        sub.textContent = spec.subtitle;
        root.appendChild(sub);
      }

      spec.steps.forEach(function (step, idx) {
        if (idx > 0) {
          var arr = document.createElement('div');
          arr.className = 'flow-arrow';
          arr.textContent = '↓';
          root.appendChild(arr);
        }

        if (step.kind === 'loop') {
          var box = document.createElement('div');
          box.className = 'flow-loop';
          var badge = document.createElement('span');
          badge.className = 'loop-badge';
          badge.textContent = step.loop;
          box.appendChild(badge);

          var list = document.createElement('div');
          list.className = 'loop-list';
          step.items.forEach(function (item, ii) {
            var row = document.createElement('div');
            row.className = 'loop-item';
            var num = document.createElement('span');
            num.className = 'loop-num';
            num.textContent = String(ii + 1);
            var txt = document.createElement('span');
            txt.textContent = item;
            row.appendChild(num);
            row.appendChild(txt);
            list.appendChild(row);
          });
          box.appendChild(list);
          root.appendChild(box);
          return;
        }

        var card = document.createElement('div');
        card.className = 'flow-step';
        var title = document.createElement('div');
        title.className = 'flow-step-title';
        title.textContent = step.title;
        card.appendChild(title);
        if (step.desc) {
          var desc = document.createElement('div');
          desc.className = 'flow-step-desc';
          desc.textContent = step.desc;
          card.appendChild(desc);
        }
        root.appendChild(card);
      });
    })();
  </script>
</body>
</html>`;
  }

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
  .bar-fill { height: 100%; border-radius: 999px; transition: width 300ms ease; }
  .m-footer { font-size: 11.5px; color: #8b8ca3; padding-top: 2px; }
</style>
</head>
<body>
  <div class="m-shell" id="m-root"></div>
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
        blue: '#38bdf8'
      };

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
          val.textContent = k.value;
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
          var fillCol = COLOR_MAP[(b.color || '').toLowerCase()] || b.color || (pct >= 70 ? '#10b981' : '#f59e0b');
          var row = document.createElement('div');
          row.className = 'bar-row';
          var meta = document.createElement('div');
          meta.className = 'bar-meta';
          var lbl = document.createElement('span');
          lbl.textContent = b.label;
          var val = document.createElement('span');
          val.className = 'bar-val';
          val.textContent = b.display;
          meta.appendChild(lbl);
          meta.appendChild(val);

          var track = document.createElement('div');
          track.className = 'bar-track';
          var fill = document.createElement('div');
          fill.className = 'bar-fill';
          fill.style.width = pct + '%';
          fill.style.background = fillCol;
          track.appendChild(fill);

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
    })();
  </script>
</body>
</html>`;
  }

  function buildQuizHtml(spec) {
    const serialized = JSON.stringify(spec).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 14px; }
  .q-shell {
    background: #161622; border: 1px solid #2b2638; border-radius: 14px;
    padding: 16px; width: 100%; max-width: 680px; margin: 0 auto; overflow: hidden;
    display: flex; flex-direction: column; gap: 12px;
  }
  .q-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
  .q-title { font-size: 15px; font-weight: 600; color: #f4f4f8; margin: 0; overflow-wrap: anywhere; }
  .q-meta { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #a1a1b5; }
  .q-pill { padding: 2px 9px; border-radius: 999px; font-size: 11px; font-weight: 600; background: #1e1e2e; border: 1px solid #302c44; color: #ddd6fe; }
  .q-pill.score { color: #34d399; border-color: rgba(52,211,153,0.35); }
  .q-track { width: 100%; height: 6px; border-radius: 999px; background: #1f1f2e; overflow: hidden; }
  .q-fill { height: 100%; background: linear-gradient(90deg, #8b5cf6, #22d3ee); transition: width 200ms ease; }
  .q-prompt { font-size: 15px; font-weight: 600; color: #f4f4f8; line-height: 1.45; overflow-wrap: anywhere; }
  .q-opts { display: flex; flex-direction: column; gap: 8px; }
  .q-opt {
    text-align: left; width: 100%; padding: 10px 12px; border-radius: 9px;
    background: #1b1b29; border: 1px solid #302c44; color: #e5e7eb;
    font-size: 13px; cursor: pointer; display: flex; align-items: center; gap: 10px;
    transition: background 120ms ease, border-color 120ms ease; overflow-wrap: anywhere;
  }
  .q-opt:hover:not(:disabled) { background: #242438; border-color: #6366f1; }
  .q-opt.selected { border-color: #8b5cf6; background: rgba(139,92,246,0.16); }
  .q-opt.correct { border-color: #10b981; background: rgba(16,185,129,0.16); color: #d1fae5; }
  .q-opt.wrong { border-color: #ef4444; background: rgba(239,68,68,0.16); color: #fee2e2; }
  .q-input-row { display: flex; gap: 8px; flex-wrap: wrap; }
  .q-input {
    flex: 1; min-width: 180px; background: #0f0f17; color: #ececf1;
    border: 1px solid #302c44; border-radius: 8px; padding: 9px 12px; font-size: 13px; outline: none;
  }
  .q-input:focus { border-color: #8b5cf6; }
  .q-exp {
    padding: 10px 12px; border-radius: 9px; font-size: 12.5px; line-height: 1.45;
    background: #121420; border: 1px solid #2b324a; color: #cbd5e1; overflow-wrap: anywhere;
  }
  .q-actions { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
  .q-btn {
    background: #1e1e2e; color: #ececf1; border: 1px solid #302c44;
    border-radius: 8px; padding: 7px 13px; font-size: 12.5px; font-weight: 500; cursor: pointer;
  }
  .q-btn:hover { background: #2a2a40; }
  .q-btn.primary { background: rgba(139,92,246,0.24); border-color: #8b5cf6; color: #ede9fe; }
  .q-summary { text-align: center; padding: 14px 8px; display: flex; flex-direction: column; gap: 10px; align-items: center; }
  .q-big { font-size: 28px; font-weight: 700; color: #34d399; }
</style>
</head>
<body>
  <div class="q-shell" id="q-root"></div>
  <script>
    (function () {
      var spec = ${serialized};
      var KIND_LABELS = { mcq: 'Multiple Choice', truefalse: 'True / False', multi: 'Multi-Select', short: 'Short Answer' };
      var activeSet = spec.questions.slice();
      var idx = 0;
      var score = 0;
      var wrongList = [];
      var answered = false;
      var multiSel = new Set();

      var root = document.getElementById('q-root');

      function normalizeAns(s) {
        return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
      }

      function render() {
        root.textContent = '';

        var top = document.createElement('div');
        top.className = 'q-top';
        var title = document.createElement('h2');
        title.className = 'q-title';
        title.textContent = spec.title || 'Interactive Quiz';
        var meta = document.createElement('div');
        meta.className = 'q-meta';
        var scorePill = document.createElement('span');
        scorePill.className = 'q-pill score';
        scorePill.textContent = 'Score: ' + score + ' / ' + activeSet.length;
        meta.appendChild(scorePill);
        top.appendChild(title);
        top.appendChild(meta);
        root.appendChild(top);

        var track = document.createElement('div');
        track.className = 'q-track';
        var fill = document.createElement('div');
        fill.className = 'q-fill';
        var pct = activeSet.length ? Math.min(100, ((idx + (idx >= activeSet.length ? 0 : 1)) / activeSet.length) * 100) : 100;
        fill.style.width = (idx >= activeSet.length ? 100 : pct) + '%';
        track.appendChild(fill);
        root.appendChild(track);

        if (idx >= activeSet.length) {
          var sum = document.createElement('div');
          sum.className = 'q-summary';
          var big = document.createElement('div');
          big.className = 'q-big';
          big.textContent = score + ' / ' + activeSet.length;
          var sub = document.createElement('div');
          sub.style.fontSize = '13px';
          sub.style.color = '#a1a1b5';
          sub.textContent = wrongList.length === 0 ? 'Perfect score!' : (wrongList.length + ' question(s) to review.');
          var btns = document.createElement('div');
          btns.style.display = 'flex';
          btns.style.gap = '8px';
          if (wrongList.length > 0) {
            var retryBtn = document.createElement('button');
            retryBtn.className = 'q-btn primary';
            retryBtn.textContent = 'Retry Mistakes (' + wrongList.length + ')';
            retryBtn.addEventListener('click', function () {
              activeSet = wrongList.slice();
              idx = 0; score = 0; wrongList = []; answered = false; multiSel.clear();
              render();
            });
            btns.appendChild(retryBtn);
          }
          var restartBtn = document.createElement('button');
          restartBtn.className = 'q-btn';
          restartBtn.textContent = 'Restart All';
          restartBtn.addEventListener('click', function () {
            activeSet = spec.questions.slice();
            idx = 0; score = 0; wrongList = []; answered = false; multiSel.clear();
            render();
          });
          btns.appendChild(restartBtn);
          sum.appendChild(big);
          sum.appendChild(sub);
          sum.appendChild(btns);
          root.appendChild(sum);
          return;
        }

        var item = activeSet[idx];
        var subMeta = document.createElement('div');
        subMeta.className = 'q-meta';
        var countSpan = document.createElement('span');
        countSpan.textContent = 'Question ' + (idx + 1) + ' of ' + activeSet.length;
        var kindPill = document.createElement('span');
        kindPill.className = 'q-pill';
        kindPill.textContent = KIND_LABELS[item.kind] || 'Quiz';
        subMeta.appendChild(countSpan);
        subMeta.appendChild(kindPill);
        root.appendChild(subMeta);

        var prompt = document.createElement('div');
        prompt.className = 'q-prompt';
        prompt.textContent = item.q;
        root.appendChild(prompt);

        var feedbackBox = document.createElement('div');
        feedbackBox.className = 'q-exp';
        feedbackBox.style.display = 'none';

        var nextBtn = document.createElement('button');
        nextBtn.className = 'q-btn primary';
        nextBtn.textContent = idx + 1 < activeSet.length ? 'Next Question →' : 'See Results';
        nextBtn.style.display = 'none';
        nextBtn.addEventListener('click', function () {
          idx += 1; answered = false; multiSel.clear();
          render();
        });

        function showFeedback(isRight) {
          answered = true;
          if (isRight) { score += 1; } else { wrongList.push(item); }
          scorePill.textContent = 'Score: ' + score + ' / ' + activeSet.length;
          feedbackBox.style.display = 'block';
          feedbackBox.style.borderColor = isRight ? 'rgba(16,185,129,0.45)' : 'rgba(239,68,68,0.45)';
          var prefix = isRight ? '✓ Correct! ' : '✗ Incorrect. ';
          if (!isRight && item.kind === 'short') {
            prefix += 'Answer: ' + item.answer + '. ';
          }
          feedbackBox.textContent = prefix + (item.explanation || '');
          nextBtn.style.display = 'inline-block';
        }

        if (item.kind === 'mcq' || item.kind === 'truefalse') {
          var opts = document.createElement('div');
          opts.className = 'q-opts';
          item.options.forEach(function (optText, oi) {
            var btn = document.createElement('button');
            btn.className = 'q-opt';
            btn.textContent = optText;
            btn.addEventListener('click', function () {
              if (answered) return;
              var isRight = oi === item.answer;
              Array.prototype.forEach.call(opts.children, function (c, ci) {
                c.disabled = true;
                if (ci === item.answer) c.classList.add('correct');
                else if (ci === oi && !isRight) c.classList.add('wrong');
              });
              showFeedback(isRight);
            });
            opts.appendChild(btn);
          });
          root.appendChild(opts);
        } else if (item.kind === 'multi') {
          var mOpts = document.createElement('div');
          mOpts.className = 'q-opts';
          item.options.forEach(function (optText, oi) {
            var btn = document.createElement('button');
            btn.className = 'q-opt';
            btn.textContent = '☐  ' + optText;
            btn.addEventListener('click', function () {
              if (answered) return;
              if (multiSel.has(oi)) {
                multiSel.delete(oi);
                btn.classList.remove('selected');
                btn.textContent = '☐  ' + optText;
              } else {
                multiSel.add(oi);
                btn.classList.add('selected');
                btn.textContent = '☑  ' + optText;
              }
            });
            mOpts.appendChild(btn);
          });
          root.appendChild(mOpts);

          var checkMulti = document.createElement('button');
          checkMulti.className = 'q-btn primary';
          checkMulti.textContent = 'Check Answer';
          checkMulti.addEventListener('click', function () {
            if (answered) return;
            checkMulti.style.display = 'none';
            var expected = new Set(item.answers);
            var isRight = expected.size === multiSel.size && Array.from(expected).every(function (x) { return multiSel.has(x); });
            Array.prototype.forEach.call(mOpts.children, function (c, ci) {
              c.disabled = true;
              if (expected.has(ci)) c.classList.add('correct');
              else if (multiSel.has(ci)) c.classList.add('wrong');
            });
            showFeedback(isRight);
          });
          root.appendChild(checkMulti);
        } else if (item.kind === 'short') {
          var row = document.createElement('div');
          row.className = 'q-input-row';
          var input = document.createElement('input');
          input.className = 'q-input';
          input.type = 'text';
          input.placeholder = item.hint ? ('Hint: ' + item.hint) : 'Type your answer...';
          var submitBtn = document.createElement('button');
          submitBtn.className = 'q-btn primary';
          submitBtn.textContent = 'Check';
          function evaluateShort() {
            if (answered) return;
            var val = normalizeAns(input.value);
            if (!val) return;
            input.disabled = true;
            submitBtn.disabled = true;
            var isRight = item.accept.some(function (a) { return normalizeAns(a) === val; });
            showFeedback(isRight);
          }
          submitBtn.addEventListener('click', evaluateShort);
          input.addEventListener('keydown', function (e) { if (e.key === 'Enter') evaluateShort(); });
          row.appendChild(input);
          row.appendChild(submitBtn);
          root.appendChild(row);
        }

        root.appendChild(feedbackBox);
        var actions = document.createElement('div');
        actions.className = 'q-actions';
        actions.appendChild(document.createElement('span'));
        actions.appendChild(nextBtn);
        root.appendChild(actions);
      }

      render();
    })();
  </script>
</body>
</html>`;
  }

  root.GeminiInlineTemplates = {
    BASE_DARK_CSS,
    buildFlashcardsHtml,
    buildMarkmapHtml,
    buildMermaidHtml,
    buildChartHtml,
    buildGraphHtml,
    buildTableHtml,
    buildFlowHtml,
    buildMetricsHtml,
    buildQuizHtml,
    buildSvgHtml,
    buildErrorHtml
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
