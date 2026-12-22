(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS } = T;


  // Everything below up to buildGraphHtml runs inside the widget, embedded as source: these
  // functions may use only their arguments, each other and (not here) d3.

  // Lines of at most `max` px. The author's line breaks stay; a word longer than a line is cut.
  function graphWrap(text, max, measure) {
    const lines = [];
    String(text || '').split(/\r?\n|\\n|<br\s*\/?>/i).forEach(function (part) {
      let line = '';
      part.trim().split(/\s+/).filter(Boolean).forEach(function (word) {
        const joined = line ? line + ' ' + word : word;
        if (measure(joined) <= max) {
          line = joined;
          return;
        }
        if (line) lines.push(line);
        line = word;
        while (measure(line) > max && line.length > 1) {
          let n = line.length - 1;
          while (n > 1 && measure(line.slice(0, n)) > max) n -= 1;
          lines.push(line.slice(0, n));
          line = line.slice(n);
        }
      });
      if (line) lines.push(line);
    });
    return lines.length ? lines : [''];
  }

  // Layer of each node: one more than its furthest predecessor. Edges that close a cycle
  // don't count, or the layers would never end.
  function graphRanks(nodes, links) {
    const out = new Map(nodes.map(function (n) { return [n.id, []]; }));
    links.forEach(function (l) { if (l.source !== l.target) out.get(l.source).push(l); });
    const state = new Map();
    const order = [];
    const back = new Set();
    const visit = function (id) {
      // No recursion: a long chain would overflow the stack.
      const stack = [{ id: id, next: 0 }];
      state.set(id, 1);
      while (stack.length) {
        const top = stack[stack.length - 1];
        const link = out.get(top.id)[top.next];
        top.next += 1;
        if (!link) {
          state.set(top.id, 2);
          order.unshift(top.id);
          stack.pop();
        } else if (state.get(link.target) === 1) {
          back.add(link);
        } else if (!state.get(link.target)) {
          state.set(link.target, 1);
          stack.push({ id: link.target, next: 0 });
        }
      }
    };
    const entered = new Set(links.filter(function (l) { return l.source !== l.target; }).map(function (l) { return l.target; }));
    nodes.filter(function (n) { return !entered.has(n.id); }).concat(nodes).forEach(function (n) { if (!state.get(n.id)) visit(n.id); });
    const rank = new Map(nodes.map(function (n) { return [n.id, 0]; }));
    order.forEach(function (id) {
      out.get(id).forEach(function (l) {
        if (!back.has(l)) rank.set(l.target, Math.max(rank.get(l.target), rank.get(id) + 1));
      });
    });
    return { rank: rank, back: back };
  }

  // Layered drawing. `across` is the direction of the layers: 'x' left to right, 'y' top to
  // bottom. Sets x, y (centres) on nodes and `via` (bends that keep long edges off the boxes)
  // on links, and returns the size.
  function graphLayers(nodes, links, across) {
    const horizontal = across === 'x';
    const depth = function (n) { return horizontal ? n.w : n.h; };
    const breadth = function (n) { return horizontal ? n.h : n.w; };
    const ranks = graphRanks(nodes, links);
    const layers = [];
    const put = function (item, r) {
      while (layers.length <= r) layers.push([]);
      layers[r].push(item);
    };
    nodes.forEach(function (n) {
      n.near = [];
      put(n, ranks.rank.get(n.id));
    });
    const byId = new Map(nodes.map(function (n) { return [n.id, n]; }));
    const gaps = [];
    links.forEach(function (l) {
      l.via = [];
      if (l.source === l.target) return;
      const forward = ranks.rank.get(l.source) <= ranks.rank.get(l.target);
      const a = byId.get(forward ? l.source : l.target);
      const b = byId.get(forward ? l.target : l.source);
      const from = ranks.rank.get(a.id);
      const to = ranks.rank.get(b.id);
      let last = a;
      for (let r = from + 1; r < to; r += 1) {
        const bend = { w: 6, h: 6, near: [last], bend: true };
        last.near.push(bend);
        put(bend, r);
        l.via.push(bend);
        last = bend;
      }
      last.near.push(b);
      b.near.push(last);
      if (!forward) l.via.reverse();
      if (l.label && from < to) {
        // The label goes between two layers, which must leave room for it.
        const at = Math.min(to - 1, from + Math.floor((to - from) / 2));
        const gap = gaps[at] || (gaps[at] = { size: 0, count: 0 });
        gap.size = Math.max(gap.size, horizontal ? l.lw : l.lh);
        gap.count += 1;
      }
    });

    // Neighbours close to each other: fewer crossings.
    const place = function () { layers.forEach(function (layer) { layer.forEach(function (n, i) { n.order = i - (layer.length - 1) / 2; }); }); };
    place();
    for (let sweep = 0; sweep < 12; sweep += 1) {
      (sweep % 2 ? layers.slice().reverse() : layers).forEach(function (layer) {
        layer.forEach(function (n) {
          n.want = n.near.length ? n.near.reduce(function (sum, m) { return sum + m.order; }, 0) / n.near.length : n.order;
        });
        layer.sort(function (a, b) { return a.want - b.want || a.order - b.order; });
        layer.forEach(function (n, i) { n.order = i - (layer.length - 1) / 2; });
      });
    }

    const SPACE = 28;
    let at = 0;
    layers.forEach(function (layer, r) {
      const size = Math.max.apply(null, layer.map(depth));
      layer.forEach(function (n) { n.d = at + size / 2; });
      const gap = gaps[r];
      const room = gap ? (horizontal ? gap.size + 44 : gap.size * Math.min(3, gap.count) + 44) : 0;
      at += size + Math.max(horizontal ? 56 : 48, room);
      let b = 0;
      layer.forEach(function (n) {
        n.b = b + breadth(n) / 2;
        b += breadth(n) + SPACE;
      });
      layer.forEach(function (n) { n.b -= (b - SPACE) / 2; });
    });
    // Each node moves towards its neighbours as far as its own neighbours in the layer allow.
    for (let sweep = 0; sweep < 8; sweep += 1) {
      layers.forEach(function (layer) {
        layer.forEach(function (n, i) {
          if (!n.near.length) return;
          const want = n.near.reduce(function (sum, m) { return sum + m.b; }, 0) / n.near.length;
          const prev = layer[i - 1];
          const next = layer[i + 1];
          const min = prev ? prev.b + breadth(prev) / 2 + SPACE + breadth(n) / 2 : -Infinity;
          const max = next ? next.b - breadth(next) / 2 - SPACE - breadth(n) / 2 : Infinity;
          n.b = Math.max(min, Math.min(max, want));
        });
      });
    }
    let low = Infinity;
    let high = -Infinity;
    let end = 0;
    layers.forEach(function (layer) {
      layer.forEach(function (n) {
        n.x = horizontal ? n.d : n.b;
        n.y = horizontal ? n.b : n.d;
        low = Math.min(low, n.b - breadth(n) / 2);
        high = Math.max(high, n.b + breadth(n) / 2);
        end = Math.max(end, n.d + depth(n) / 2);
      });
    });
    return horizontal ? { width: end, height: high - low } : { width: high - low, height: end };
  }

  // Pushes overlapping boxes apart along the shorter way. Returns whether any overlapped.
  function graphSeparate(nodes, pad) {
    let moved = false;
    for (let i = 0; i < nodes.length; i += 1) {
      for (let k = i + 1; k < nodes.length; k += 1) {
        const a = nodes[i];
        const b = nodes[k];
        const ox = (a.w + b.w) / 2 + pad - Math.abs(b.x - a.x);
        const oy = (a.h + b.h) / 2 + pad - Math.abs(b.y - a.y);
        if (ox <= 0.01 || oy <= 0.01) continue;
        moved = true;
        if (ox < oy) {
          const way = b.x >= a.x ? 1 : -1;
          a.x -= (way * ox) / 2;
          b.x += (way * ox) / 2;
        } else {
          const way = b.y >= a.y ? 1 : -1;
          a.y -= (way * oy) / 2;
          b.y += (way * oy) / 2;
        }
      }
    }
    return moved;
  }

  // Pushes boxes off straight edges that aren't theirs. Returns whether any was in the way.
  function graphClearEdges(nodes, pairs, pad) {
    let moved = false;
    pairs.forEach(function (pair) {
      const a = pair[0];
      const b = pair[1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (!len) return;
      const nx = -dy / len;
      const ny = dx / len;
      nodes.forEach(function (n) {
        if (n === a || n === b) return;
        const along = ((n.x - a.x) * dx + (n.y - a.y) * dy) / (len * len);
        if (along <= 0 || along >= 1) return;
        const off = (n.x - a.x) * nx + (n.y - a.y) * ny;
        // Half the box as seen across the edge.
        const need = (Math.abs(nx) * n.w + Math.abs(ny) * n.h) / 2 + pad;
        if (Math.abs(off) >= need - 0.01) return;
        moved = true;
        const step = ((off >= 0 ? 1 : -1) * (need - Math.abs(off))) / 2;
        n.x += nx * step;
        n.y += ny * step;
        a.x -= (nx * step) / 2;
        a.y -= (ny * step) / 2;
        b.x -= (nx * step) / 2;
        b.y -= (ny * step) / 2;
      });
    });
    return moved;
  }

  // For each label ({w, h, spots: points along its edge, best first}) the first spot clear of
  // boxes and of labels already placed, or the one that overlaps least.
  function graphPlaceLabels(labels, boxes) {
    const taken = boxes.slice();
    return labels.map(function (label) {
      let best = null;
      let least = Infinity;
      for (let i = 0; i < label.spots.length && least > 0; i += 1) {
        const p = label.spots[i];
        let cover = 0;
        taken.forEach(function (t) {
          const ox = (label.w + t.w) / 2 + 3 - Math.abs(t.x - p.x);
          const oy = (label.h + t.h) / 2 + 3 - Math.abs(t.y - p.y);
          if (ox > 0 && oy > 0) cover += ox * oy;
        });
        if (cover < least) {
          least = cover;
          best = p;
        }
      }
      taken.push({ x: best.x, y: best.y, w: label.w, h: label.h });
      return best;
    });
  }

  // Where the line from a point inside a box to another point leaves the box.
  function graphEdgePoint(box, from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const reach = function (d, at, centre, half) { return d ? (centre + (d > 0 ? half : -half) - at) / d : Infinity; };
    const k = Math.max(0, Math.min(reach(dx, from.x, box.x, box.w / 2), reach(dy, from.y, box.y, box.h / 2), 1));
    return { x: from.x + dx * k, y: from.y + dy * k };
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
  #graph-svg [data-node]:focus-visible rect { stroke-width: 4px; }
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
  ${T.WHEEL_ZOOM_JS}
</head>
<body data-giu-fit>
  <div class="oi-card">
    <div class="oi-head">
      <div>
        <h2 class="oi-title" id="graph-title"></h2>
        <p class="oi-sub" id="graph-sub"></p>
      </div>
      <div class="oi-controls">
        <button class="oi-btn" id="reset-btn" type="button">Reset View</button>
      </div>
    </div>
    <svg id="graph-svg"></svg>
    <div class="oi-info" id="node-info">
      <span>Drag nodes · Ctrl/⌘ + scroll to zoom · Click a node to inspect details</span>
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

      var groups = Array.from(new Set(spec.nodes.map(function (n) { return n.group || 'default'; })));
      function colorForGroup(group) {
        var idx = groups.indexOf(group || 'default');
        return PALETTE[(idx >= 0 ? idx : 0) % PALETTE.length];
      }

      ${T.plainMath.toString()}
      ${T.renderPlainMath.toString()}
      ${graphWrap.toString()}
      ${graphRanks.toString()}
      ${graphLayers.toString()}
      ${graphSeparate.toString()}
      ${graphPlaceLabels.toString()}
      ${graphClearEdges.toString()}
      ${graphEdgePoint.toString()}

      var FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      var pen = document.createElement('canvas').getContext('2d');
      function measurer(font) {
        return function (text) {
          pen.font = font + ' ' + FONT;
          return pen.measureText(text).width;
        };
      }
      var titleSize = measurer('600 13px');
      var noteSize = measurer('400 11.5px');
      var edgeSize = measurer('400 11px');

      var nodes = spec.nodes.map(function (n) {
        var parts = String(n.label).split(/\\r?\\n|\\\\n|<br\\s*\\/?>/i);
        var lines = graphWrap(parts[0], 150, titleSize).map(function (t) { return { text: t, size: 13, weight: 600, fill: '#ececf1', w: titleSize(t) }; });
        if (parts.length > 1) {
          graphWrap(parts.slice(1).join('\\n'), 150, noteSize).forEach(function (t) {
            if (t) lines.push({ text: t, size: 11.5, weight: 400, fill: '#9ca3af', w: noteSize(t) });
          });
        }
        return Object.assign({}, n, {
          lines: lines,
          w: Math.max(56, Math.ceil(Math.max.apply(null, lines.map(function (l) { return l.w; }))) + 24),
          h: lines.length * 17 + 16
        });
      });
      var byId = new Map(nodes.map(function (n) { return [n.id, n]; }));
      var links = spec.edges.map(function (e) {
        var lines = e.label ? graphWrap(e.label, 120, edgeSize) : [];
        return {
          source: e.source, target: e.target, label: e.label, lines: lines, via: [],
          lw: lines.length ? Math.ceil(Math.max.apply(null, lines.map(edgeSize))) + 10 : 0,
          lh: lines.length * 14 + 4
        };
      });

      var svg = d3.select('#graph-svg');
      var g = svg.append('g');
      svg.append('defs').append('marker')
        .attr('id', 'arrow')
        .attr('viewBox', '0 -5 10 10')
        .attr('refX', 9)
        .attr('refY', 0)
        .attr('markerWidth', 9)
        .attr('markerHeight', 9)
        .attr('markerUnits', 'userSpaceOnUse')
        .attr('orient', 'auto')
        .append('path')
        .attr('d', 'M0,-4.5L10,0L0,4.5')
        .attr('fill', '#8b8ca3');
      var zoom = d3.zoom().scaleExtent([0.3, 4]).on('zoom', function (event) {
        g.attr('transform', event.transform);
      });
      svg.call(zoom);
      window.giuGuardD3Zoom(zoom, svg);

      var layered = spec.layout === 'dag' || spec.layout === 'tree';
      var across = null; // 'x' or 'y' in a layered drawing
      var drawnWidth = 0;

      function layout(room) {
        if (layered) {
          // Left to right when it fits, else top to bottom, else the one that shrinks less.
          var lr = graphLayers(nodes, links, 'x');
          across = 'x';
          if (lr.width > room) {
            var tb = graphLayers(nodes, links, 'y');
            across = 'y';
            if (tb.width > room && tb.width >= lr.width) {
              graphLayers(nodes, links, 'x');
              across = 'x';
            }
          }
          return;
        }
        across = null;
        nodes.forEach(function (n) {
          delete n.x;
          delete n.y;
          delete n.vx;
          delete n.vy;
        });
        // Narrow frames get a taller drawing.
        var tall = room < 700;
        d3.forceSimulation(nodes)
          .force('link', d3.forceLink(links.map(function (l) { return { source: l.source, target: l.target, gap: Math.max(l.lw, 40) }; }))
            .id(function (d) { return d.id; })
            .distance(function (l) { return 130 + l.gap; }))
          .force('charge', d3.forceManyBody().strength(-1100))
          .force('x', d3.forceX(0).strength(tall ? 0.09 : 0.03))
          .force('y', d3.forceY(0).strength(tall ? 0.03 : 0.09))
          .stop()
          .tick(400);
        var pairs = links.filter(function (l) { return l.source !== l.target; }).map(function (l) { return [byId.get(l.source), byId.get(l.target)]; });
        // Untangle first, then make room: boxes off each other and off the edges of others.
        for (var i = 0; i < 150; i += 1) {
          var tight = graphSeparate(nodes, 34);
          if (!graphClearEdges(nodes, pairs, 10) && !tight) break;
        }
        for (var k = 0; k < 200 && graphSeparate(nodes, 24); k += 1);
      }

      // Ends of an edge on its two boxes. In layers they leave and enter by facing sides, spread
      // along the side so that edges of one box don't share a point.
      function route() {
        links.forEach(function (l) {
          var a = byId.get(l.source);
          var b = byId.get(l.target);
          if (a === b) {
            l.path = 'M' + (a.x + a.w / 2 - 14) + ',' + (a.y - a.h / 2) + 'c0,-34 44,-20 14,' + (a.h / 2 - 4);
            return;
          }
          if (!across) {
            // Two edges between the same boxes, one each way, run side by side.
            var twin = links.some(function (o) { return o !== l && o.source === l.target && o.target === l.source; });
            var len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
            var nx = twin ? (-(b.y - a.y) / len) * 9 : 0;
            var ny = twin ? ((b.x - a.x) / len) * 9 : 0;
            var p = { x: a.x + nx, y: a.y + ny };
            var q = { x: b.x + nx, y: b.y + ny };
            var from = graphEdgePoint(a, p, q);
            var to = graphEdgePoint(b, q, p);
            l.path = 'M' + from.x + ',' + from.y + 'L' + to.x + ',' + to.y;
            return;
          }
          var pos = across;
          l.forward = b[pos] >= a[pos];
        });
        if (!across) return;
        var side = across === 'x' ? 'y' : 'x';
        var long = across === 'x' ? 'w' : 'h';
        var wide = across === 'x' ? 'h' : 'w';
        nodes.forEach(function (n) {
          [1, -1].forEach(function (way) {
            var ends = [];
            links.forEach(function (l) {
              if (l.source === l.target) return;
              var out = l.source === n.id;
              if (!out && l.target !== n.id) return;
              var other = out ? l.via[0] || byId.get(l.target) : l.via[l.via.length - 1] || byId.get(l.source);
              var leaves = out === l.forward ? 1 : -1;
              if (leaves === way) ends.push({ link: l, out: out, at: other[side] });
            });
            ends.sort(function (p, q) { return p.at - q.at; });
            var step = Math.min(18, (n[wide] - 20) / Math.max(1, ends.length));
            ends.forEach(function (end, i) {
              var p = {};
              p[across] = n[across] + (way * n[long]) / 2;
              p[side] = n[side] + (i - (ends.length - 1) / 2) * step;
              end.link[end.out ? 'start' : 'end'] = p;
            });
          });
        });
        var curve = d3.line().x(function (p) { return p.x; }).y(function (p) { return p.y; }).curve(across === 'x' ? d3.curveBumpX : d3.curveBumpY);
        links.forEach(function (l) {
          if (l.source !== l.target) l.path = curve([l.start].concat(l.via, [l.end]));
        });
      }

      var linkLayer = g.append('g');
      var nodeLayer = g.append('g');
      var labelLayer = g.append('g');
      var line = linkLayer.selectAll('path').data(links).join('path')
        .attr('fill', 'none')
        .attr('stroke', '#5b5b78')
        .attr('stroke-width', 1.6)
        .attr('marker-end', 'url(#arrow)');
      var node = nodeLayer.selectAll('g').data(nodes).join('g').style('cursor', 'pointer')
        .attr('data-node', function (d) { return d.id; })
        .attr('aria-label', function (d) { return d.label + (d.info ? ': ' + d.info : ''); });
      node.append('rect')
        .attr('x', function (d) { return -d.w / 2; })
        .attr('y', function (d) { return -d.h / 2; })
        .attr('width', function (d) { return d.w; })
        .attr('height', function (d) { return d.h; })
        .attr('rx', 10)
        .attr('fill', '#1b1b29')
        .attr('stroke', function (d) { return colorForGroup(d.group); })
        .attr('stroke-width', 2);
      node.each(function (d) {
        var el = d3.select(this);
        d.lines.forEach(function (l, i) {
          el.append('text')
            .text(l.text)
            .attr('text-anchor', 'middle')
            .attr('y', -d.h / 2 + 8 + 17 * i + 13)
            .attr('font-size', l.size)
            .attr('font-weight', l.weight)
            .attr('fill', l.fill);
        });
      });
      var labelled = links.filter(function (l) { return l.lines.length; });
      var label = labelLayer.selectAll('g').data(labelled).join('g').style('pointer-events', 'none');
      label.append('rect')
        .attr('x', function (d) { return -d.lw / 2; })
        .attr('y', function (d) { return -d.lh / 2; })
        .attr('width', function (d) { return d.lw; })
        .attr('height', function (d) { return d.lh; })
        .attr('rx', 4)
        .attr('fill', '#0f0f17');
      label.each(function (d) {
        var el = d3.select(this);
        d.lines.forEach(function (text, i) {
          el.append('text').text(text)
            .attr('text-anchor', 'middle')
            .attr('y', -d.lh / 2 + 2 + 14 * i + 10.5)
            .attr('font-size', 11)
            .attr('fill', '#b4b4c8');
        });
      });

      renderPlainMath(document.getElementById('graph-svg'));

      function update() {
        route();
        line.attr('d', function (l) { return l.path; });
        node.attr('transform', function (d) { return 'translate(' + d.x + ',' + d.y + ')'; });
        var spots = [];
        line.each(function (l) {
          if (!l.lines.length) return;
          var path = this;
          var total = path.getTotalLength();
          spots.push({
            w: l.lw, h: l.lh,
            spots: [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82].map(function (t) { return path.getPointAtLength(total * t); })
          });
        });
        var placed = graphPlaceLabels(spots, nodes);
        label.attr('transform', function (d, i) { return 'translate(' + placed[i].x + ',' + placed[i].y + ')'; });
        labelled.forEach(function (l, i) { l.at = placed[i]; });
      }

      function draw() {
        var el = document.getElementById('graph-svg');
        drawnWidth = el.clientWidth || 520;
        layout(drawnWidth - 32);
        update();
        var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        nodes.forEach(function (n) {
          x0 = Math.min(x0, n.x - n.w / 2 - 4);
          x1 = Math.max(x1, n.x + n.w / 2 + 4);
          y0 = Math.min(y0, n.y - n.h / 2 - 4);
          y1 = Math.max(y1, n.y + n.h / 2 + 4);
        });
        labelled.forEach(function (l) {
          x0 = Math.min(x0, l.at.x - l.lw / 2);
          x1 = Math.max(x1, l.at.x + l.lw / 2);
        });
        links.forEach(function (l) {
          if (l.source === l.target) {
            y0 = Math.min(y0, byId.get(l.source).y - byId.get(l.source).h / 2 - 28);
            x1 = Math.max(x1, byId.get(l.source).x + byId.get(l.source).w / 2 + 32);
          }
        });
        var pad = 14;
        var w = x1 - x0 + pad * 2;
        var h = y1 - y0 + pad * 2;
        // Fullscreen: larger, but all of it on the screen.
        var roomy = drawnWidth >= 960;
        var scale = Math.min(roomy ? 1.5 : 1, drawnWidth / w);
        if (roomy) scale = Math.min(scale, Math.max(0.5, (window.innerHeight - 180) / h));
        var tall = Math.max(160, Math.min(1400, Math.round(h * scale)));
        el.style.height = tall + 'px';
        // The box is as wide as the frame, so the drawing keeps its scale in the middle.
        var k = Math.min(scale, tall / h);
        svg.attr('viewBox', [x0 - pad - (drawnWidth / k - w) / 2, y0 - pad - (tall / k - h) / 2, drawnWidth / k, tall / k].join(' '));
      }

      node.call(d3.drag()
        .on('drag', function (event, d) {
          d.x = event.x;
          d.y = event.y;
          update();
        }));

      var infoEl = document.getElementById('node-info');
      node.on('click', function (_, d) {
        infoEl.textContent = '';
        var left = document.createElement('span');
        left.textContent = d.label.replace(/\\s*(?:\\r?\\n|\\\\n|<br\\s*\\/?>)\\s*/gi, ' ') + (d.info ? ': ' + d.info : '');
        infoEl.appendChild(left);
        if (d.group && d.group !== 'default') {
          var pill = document.createElement('span');
          pill.className = 'oi-group-pill';
          pill.textContent = d.group;
          infoEl.appendChild(pill);
        }
      });

      document.getElementById('reset-btn').addEventListener('click', function () {
        draw();
        svg.transition().duration(300).call(zoom.transform, d3.zoomIdentity);
      });
      var resizeTimer = null;
      window.addEventListener('resize', function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
          var now = document.getElementById('graph-svg').clientWidth;
          if (now && Math.abs(now - drawnWidth) > 24) draw();
        }, 120);
      });
      draw();
    })();
  </script>
</body>
</html>`;
  }

  Object.assign(T, { graphWrap, graphRanks, graphLayers, graphSeparate, graphClearEdges, graphEdgePoint, graphPlaceLabels });
  T.buildGraphHtml = buildGraphHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
