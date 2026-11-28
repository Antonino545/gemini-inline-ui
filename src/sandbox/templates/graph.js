(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS } = T;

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
      var width = 820;
      var height = 430;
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
          var xPos = 90 + (rNum / maxRank) * (width - 180);
          list.forEach(function (n, idx) {
            n.dagX = xPos;
            n.dagY = ((idx + 1) / (list.length + 1)) * height;
            n.x = n.dagX;
            n.y = n.dagY;
          });
        });
      }

      var simulation = d3.forceSimulation(nodes)
        .force('link', d3.forceLink(links).id(function (d) { return d.id; }).distance(190))
        .force('charge', d3.forceManyBody().strength(-520))
        .force('collide', d3.forceCollide(64));

      if (spec.layout === 'dag' || spec.layout === 'tree') {
        simulation
          .force('x', d3.forceX(function (d) { return d.dagX || width / 2; }).strength(0.85))
          .force('y', d3.forceY(function (d) { return d.dagY || height / 2; }).strength(0.45));
      } else {
        simulation
          .force('x', d3.forceX(width / 2).strength(0.08))
          .force('y', d3.forceY(height / 2).strength(0.14))
          .force('center', d3.forceCenter(width / 2, height / 2));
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
        .attr('text-anchor', 'middle')
        .style('paint-order', 'stroke')
        .style('stroke', '#0d0d12')
        .style('stroke-width', '4px')
        .style('stroke-linejoin', 'round');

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
        .attr('x', 0)
        .attr('y', 29)
        .attr('text-anchor', 'middle')
        .attr('font-size', 12)
        .attr('font-weight', 500)
        .attr('fill', '#ececf1')
        .style('paint-order', 'stroke')
        .style('stroke', '#0d0d12')
        .style('stroke-width', '4px')
        .style('stroke-linejoin', 'round');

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
        nodes.forEach(function (d) {
          d.x = Math.max(56, Math.min(width - 56, d.x));
          d.y = Math.max(36, Math.min(height - 46, d.y));
        });

        link
          .attr('x1', function (d) { return d.source.x; })
          .attr('y1', function (d) { return d.source.y; })
          .attr('x2', function (d) { return d.target.x; })
          .attr('y2', function (d) { return d.target.y; });

        linkLabel
          .attr('x', function (d) { return (d.source.x + d.target.x) / 2; })
          .attr('y', function (d) { return (d.source.y + d.target.y) / 2 - 10; });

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

  T.buildGraphHtml = buildGraphHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
