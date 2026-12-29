/* global texToPlain */
// Drawings for the `giu` kit: giu.scene(el, {shapes: [...]}) turns a short list of shapes into
// an SVG that is styled, sized to its content and labelled without overlaps. See kit.js.
// The functions here are embedded in html widgets as source: they use only their arguments,
// each other and document.
(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }

  const SCENE_CSS = `
  .giu-scene { background: #1b1c1d; border: 1px solid #37393b; border-radius: 12px; padding: 10px; }
  .giu-scene svg { display: block; width: 100%; height: auto; margin: 0 auto; }
  .giu-scene svg.giu-smooth :is(rect, circle, path) { transition: x 0.25s, y 0.25s, width 0.25s, height 0.25s, cx 0.25s, cy 0.25s, r 0.25s, d 0.25s; }
  .giu-problem { font-size: 12px; color: #fbbf24; margin-top: 6px; }
  @media (prefers-reduced-motion: reduce) { .giu-scene svg.giu-smooth :is(rect, circle, path) { transition: none; } }`;

  // "$v_0$", "\mu", "\cdot" as people write them in labels: plain symbols. Scripts (v_0) stay for
  // plainMath.
  function sceneText(value) {
    // texToPlain is a global inside the widget, and on the templates in Node.
    const toPlain = typeof texToPlain === 'function' ? texToPlain : root.GeminiInlineTemplates.texToPlain;
    if (/\\[A-Za-z]/.test(String(value))) return toPlain(String(value).replace(/\$([^$\n]+)\$/g, '$1'));
    const GREEK = {
      alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ',
      sigma: 'σ', tau: 'τ', phi: 'φ', omega: 'ω', Delta: 'Δ', Sigma: 'Σ', Omega: 'Ω', Phi: 'Φ', cdot: '·', times: '×', approx: '≈', le: '≤', ge: '≥'
    };
    return String(value === undefined || value === null ? '' : value)
      .replace(/\$([^$\n]+)\$/g, '$1')
      .replace(/\\(?:text|mathrm|vec)\{([^{}]*)\}/g, '$1')
      .replace(/\\([A-Za-z]+)/g, function (all, name) { return GREEK[name] || name; });
  }

  // The numbers of one shape as points, or null when they are missing or wrong.
  function scenePoints(shape) {
    const ok = function (list, n) {
      return Array.isArray(list) && list.length >= n && list.slice(0, n).every(function (x) { return Number.isFinite(Number(x)); })
        ? list.slice(0, n).map(Number) : null;
    };
    const kinds = { box: 4, circle: 3, line: 4, arrow: 4, spring: 4, arc: 5, text: 2 };
    const kind = Object.keys(kinds).concat('path', 'ground').find(function (k) { return shape && shape[k] !== undefined; });
    if (!kind) return null;
    if (kind === 'ground') return Number.isFinite(Number(shape.ground)) ? { kind: kind, n: [Number(shape.ground)] } : null;
    if (kind === 'path') {
      const points = Array.isArray(shape.path) ? shape.path.map(function (p) { return ok(p, 2); }) : [];
      return points.length > 1 && points.every(Boolean) ? { kind: kind, n: points } : null;
    }
    const n = ok(shape[kind], kinds[kind]);
    return n ? { kind: kind, n: n } : null;
  }

  // What the shapes (and the area `more`) cover in their own units: [x0, y0, x1, y1], or null.
  function sceneBounds(spec, more) {
    let b = null;
    const add = function (x, y) {
      b = b ? [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)] : [x, y, x, y];
    };
    const grounds = [];
    ((spec && spec.shapes) || []).forEach(function (shape) {
      const s = scenePoints(shape);
      if (!s) return;
      const n = s.n;
      if (s.kind === 'ground') {
        grounds.push(n[0]);
      } else if (s.kind === 'path') {
        n.forEach(function (p) { add(p[0], p[1]); });
      } else if (s.kind === 'box') {
        const turn = (Number(shape.rotate) || 0) * Math.PI / 180;
        const cx = n[0] + n[2] / 2;
        const cy = n[1] + n[3] / 2;
        const w = (Math.abs(n[2] * Math.cos(turn)) + Math.abs(n[3] * Math.sin(turn))) / 2;
        const h = (Math.abs(n[2] * Math.sin(turn)) + Math.abs(n[3] * Math.cos(turn))) / 2;
        add(cx - w, cy - h);
        add(cx + w, cy + h);
      } else if (s.kind === 'circle' || s.kind === 'arc') {
        add(n[0] - n[2], n[1] - n[2]);
        add(n[0] + n[2], n[1] + n[2]);
      } else if (s.kind === 'text') {
        add(n[0], n[1]);
      } else {
        add(n[0], n[1]);
        add(n[2], n[3]);
      }
    });
    if (b) grounds.forEach(function (y) { add(b[0], y); });
    if (Array.isArray(more)) {
      add(more[0], more[1]);
      add(more[2], more[3]);
    }
    return b;
  }

  // Everything to draw, in pixels: {view, items, labels, problems}. `bounds` keeps the scale and
  // the frame still while things move (an animation passes what all its moments cover).
  function sceneLayout(spec, bounds, tools) {
    const problems = [];
    const items = [];
    const labels = [];
    const area = sceneBounds(spec, bounds) || [0, 0, 100, 60];
    // Coordinates in metres or percent are as good as pixels.
    const span = Math.max(area[2] - area[0], area[3] - area[1]) || 1;
    const k = (tools.zoom || 1) * (span < 160 || span > 1400 ? 600 / span : 1);
    const up = Boolean(spec && spec.up);
    const X = function (x) { return (x - area[0]) * k; };
    const Y = function (y) { return (up ? area[3] - y : y - area[1]) * k; };
    const obstacles = [];
    let floor = 0;
    const free = []; // labels that look for a place
    const held = []; // labels inside their own shape
    const round = function (v) { return Math.round(v * 100) / 100; };
    const colorOf = function (shape, fallback) { return tools.color(shape.color) || fallback; };

    const lines = function (text, max, size) {
      return tools.wrap(sceneText(text), max, function (t) { return tools.measure(t.replace(/[_^{}]/g, ''), size); });
    };
    const sizeOf = function (list, size) {
      return {
        w: Math.max.apply(null, list.map(function (t) { return tools.measure(t.replace(/[_^{}]/g, ''), size); })),
        h: list.length * size * 1.25
      };
    };
    const inside = function (shape, x, y, w, h) {
      if (shape.label === undefined || shape.label === '') return;
      const list = lines(shape.label, Math.max(30, w - 12), 13);
      const size = sizeOf(list, 13);
      if (size.w <= w - 6 && size.h <= h) {
        // Kept aside: another shape drawn over it later would hide it.
        held.push({ shape: shape, x: x, y: y, w: w, h: h, tw: size.w, th: size.h, label: { x: x, y: y, lines: list, size: 13, color: '#e3e3e3', bold: true } });
        return;
      }
      outside(shape, [[x, y - h / 2, 0, -1], [x, y + h / 2, 0, 1], [x + w / 2, y, 1, 0], [x - w / 2, y, -1, 0]], 240);
    };
    const outside = function (shape, spots, max) {
      if (shape.label === undefined || shape.label === '') return;
      const list = lines(shape.label, max || 200, 12.5);
      const size = sizeOf(list, 12.5);
      free.push({
        w: size.w + 4, h: size.h, lines: list, color: colorOf(shape, '#c4c7c5'),
        spots: spots.map(function (p) {
          // A spot beside something is where the label's near edge goes.
          const dx = p[2] || 0;
          const dy = p[3] || 0;
          return { x: p[0] + dx * (size.w / 2 + 10), y: p[1] + dy * (size.h / 2 + 8) };
        })
      });
    };
    const along = function (x1, y1, x2, y2) {
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = -(y2 - y1) / len;
      const ny = (x2 - x1) / len;
      for (let d = 0; d <= len; d += 12) {
        obstacles.push({ x: x1 + ((x2 - x1) * d) / len, y: y1 + ((y2 - y1) * d) / len, w: 6, h: 6 });
      }
      const spots = [];
      [0.5, 0.8, 0.25].forEach(function (t) {
        // Above first, or left of a vertical line.
        const way = ny > 0.01 || (Math.abs(ny) <= 0.01 && nx > 0) ? -1 : 1;
        [way, -way].forEach(function (w) {
          spots.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, nx * w, ny * w]);
        });
      });
      // Beyond the tip, then beside it starting from either end.
      const ux = (x2 - x1) / len;
      const uy = (y2 - y1) / len;
      spots.push([x2, y2, ux, uy]);
      [-1, 1].forEach(function (w) {
        spots.push([x1, y1, ux + nx * w, uy + ny * w], [x2, y2, ux + nx * w, uy + ny * w]);
      });
      return spots;
    };

    ((spec && spec.shapes) || []).forEach(function (shape, i) {
      const s = scenePoints(shape);
      if (!s) {
        problems.push('shape ' + (i + 1) + ' has no valid coordinates');
        return;
      }
      const n = s.n;
      const color = colorOf(shape, { ground: '#9aa0a6', line: '#9aa0a6', text: '#c4c7c5' }[s.kind] || '#8b5cf6');
      const item = { color: color, dash: Boolean(shape.dash), note: shape.note ? sceneText(shape.note) : '', width: Number(shape.width) || 2.5 };
      if (s.kind === 'ground') {
        const y = Y(n[0]);
        // At least a short piece of floor under something narrow.
        const extra = Math.max(0, (170 - X(area[2])) / 2);
        const x1 = -extra;
        const x2 = X(area[2]) + extra;
        floor = Math.max(floor, extra);
        let d = 'M' + round(x1) + ',' + round(y) + 'H' + round(x2);
        for (let x = x1 + 8; x < x2; x += 18) d += 'M' + round(x) + ',' + round(y) + 'l-8,8';
        items.push(Object.assign(item, { tag: 'path', d: d, width: 1.6 }));
        obstacles.push({ x: (x1 + x2) / 2, y: y + 4, w: x2 - x1, h: 12 });
        outside(shape, [[(x1 + x2) / 2, y + 10, 0, 1]]);
      } else if (s.kind === 'box') {
        const w = Math.abs(n[2]) * k;
        const h = Math.abs(n[3]) * k;
        const cx = X(n[0] + n[2] / 2);
        const cy = Y(n[1] + n[3] / 2);
        const turn = (Number(shape.rotate) || 0) * (up ? -1 : 1);
        items.push(Object.assign(item, { tag: 'rect', x: round(cx - w / 2), y: round(cy - h / 2), w: round(w), h: round(h), fill: true, turn: turn ? [turn, round(cx), round(cy)] : null }));
        obstacles.push({ x: cx, y: cy, w: w, h: h });
        inside(shape, cx, cy, w, h);
      } else if (s.kind === 'circle') {
        const r = Math.abs(n[2]) * k;
        items.push(Object.assign(item, { tag: 'circle', x: round(X(n[0])), y: round(Y(n[1])), r: round(Math.max(2, r)), fill: true }));
        obstacles.push({ x: X(n[0]), y: Y(n[1]), w: r * 2, h: r * 2 });
        inside(shape, X(n[0]), Y(n[1]), r * 1.6, r * 1.4);
      } else if (s.kind === 'arc') {
        const r = n[2] * k;
        const at = function (deg, far) {
          const a = (deg * Math.PI) / 180;
          return [X(n[0]) + Math.cos(a) * (r + (far || 0)), Y(n[1]) + (up ? -1 : 1) * Math.sin(a) * (r + (far || 0))];
        };
        const steps = Math.max(2, Math.ceil(Math.abs(n[4] - n[3]) / 6));
        let d = '';
        for (let q = 0; q <= steps; q += 1) d += (q ? 'L' : 'M') + at(n[3] + ((n[4] - n[3]) * q) / steps).map(round).join(',');
        items.push(Object.assign(item, { tag: 'path', d: d }));
        const mid = at((n[3] + n[4]) / 2, 16);
        outside(shape, [[mid[0], mid[1]], [mid[0], mid[1], 0.6, 0], [mid[0], mid[1], 0, -0.6]]);
      } else if (s.kind === 'path') {
        const points = n.map(function (p) { return [round(X(p[0])), round(Y(p[1]))]; });
        items.push(Object.assign(item, { tag: 'path', d: 'M' + points.join('L') + (shape.closed ? 'Z' : ''), fill: Boolean(shape.closed) }));
        points.slice(1).forEach(function (p, q) { along(points[q][0], points[q][1], p[0], p[1]); });
        const end = points[points.length - 1];
        const mid = points[Math.floor(points.length / 2)];
        if (shape.closed) {
          const c = points.reduce(function (sum, p) { return [sum[0] + p[0] / points.length, sum[1] + p[1] / points.length]; }, [0, 0]);
          outside(shape, [[c[0], c[1]]]);
        } else {
          outside(shape, [[mid[0], mid[1], 0, -1], [mid[0], mid[1], 0, 1], [end[0], end[1], 1, 0], [end[0], end[1], 0, -1]]);
        }
      } else if (s.kind === 'text') {
        const size = Number(shape.size) || 13;
        const list = lines(shape.label, 320, size);
        const box = sizeOf(list, size);
        labels.push({ x: X(n[0]), y: Y(n[1]), lines: list, size: size, color: color, bold: Boolean(shape.bold), w: box.w, h: box.h });
        obstacles.push({ x: X(n[0]), y: Y(n[1]), w: box.w, h: box.h });
      } else {
        const x1 = X(n[0]);
        const y1 = Y(n[1]);
        const x2 = X(n[2]);
        const y2 = Y(n[3]);
        const len = Math.hypot(x2 - x1, y2 - y1);
        let d = 'M' + round(x1) + ',' + round(y1) + 'L' + round(x2) + ',' + round(y2);
        if (s.kind === 'arrow' && len < 3) return; // a force of zero has no arrow
        if (s.kind === 'spring' && len > 4) {
          const ux = (x2 - x1) / len;
          const uy = (y2 - y1) / len;
          const lead = Math.min(12, len / 6);
          d = 'M' + round(x1) + ',' + round(y1);
          for (let q = 0; q <= 12; q += 1) {
            const t = lead + ((len - 2 * lead) * q) / 12;
            const off = q === 0 || q === 12 ? 0 : q % 2 ? 8 : -8;
            d += 'L' + round(x1 + ux * t - uy * off) + ',' + round(y1 + uy * t + ux * off);
          }
          d += 'L' + round(x2) + ',' + round(y2);
        }
        items.push(Object.assign(item, { tag: 'path', d: d, arrow: s.kind === 'arrow' }));
        outside(shape, along(x1, y1, x2, y2));
      }
    });

    held.forEach(function (one) {
      const hidden = obstacles.some(function (o) {
        const own = Math.abs(o.x - one.x) < 1 && Math.abs(o.y - one.y) < 1;
        const around = o.w >= one.w && o.h >= one.h; // a bigger shape behind it
        return !own && !around && o.w > 8 && o.h > 8 &&
          Math.abs(o.x - one.x) < (o.w + one.tw) / 2 && Math.abs(o.y - one.y) < (o.h + one.th) / 2;
      });
      if (!hidden) {
        labels.push(one.label);
        return;
      }
      outside(one.shape, [[one.x, one.y - one.h / 2, 0, -1], [one.x - one.w / 2, one.y, -1, 0], [one.x + one.w / 2, one.y, 1, 0], [one.x, one.y + one.h / 2, 0, 1]], 240);
    });

    tools.place(free, obstacles).forEach(function (p, i) {
      labels.push({ x: p.x, y: p.y, lines: free[i].lines, size: 12.5, color: free[i].color, bold: true, w: free[i].w, h: free[i].h });
    });

    // The frame holds the shapes and every label.
    let x0 = -floor;
    let y0 = 0;
    let x1 = X(area[2]) + floor;
    let y1 = up ? Y(area[1]) : Y(area[3]);
    if (((spec && spec.shapes) || []).some(function (s) { return s && s.ground !== undefined; })) y1 += 10;
    labels.forEach(function (l) {
      if (!l.w) return;
      x0 = Math.min(x0, l.x - l.w / 2);
      x1 = Math.max(x1, l.x + l.w / 2);
      y0 = Math.min(y0, l.y - l.h / 2);
      y1 = Math.max(y1, l.y + l.h / 2);
    });
    const pad = 12;
    return {
      view: [round(x0 - pad), round(y0 - pad), round(x1 - x0 + pad * 2), round(y1 - y0 + pad * 2)],
      items: items,
      labels: labels,
      problems: problems
    };
  }

  // Fits the drawing to the room it has by moving things closer, so that text keeps its size.
  function sceneFit(spec, bounds, tools, room) {
    let zoom = 1;
    let layout = sceneLayout(spec, bounds, Object.assign({}, tools, { zoom: zoom }));
    for (let i = 0; i < 5; i += 1) {
      const wide = room > 100 ? (room - 20) / layout.view[2] : 1;
      const tall = 360 / layout.view[3];
      const tooWide = wide < 1 && layout.view[2] > room + 4 && zoom > 0.62;
      const tooTall = tall < 0.95 && zoom > 0.3;
      if (!tooWide && !tooTall) break;
      // Labels don't shrink: aim a little lower each time.
      const next = zoom * Math.min(0.97, tooWide ? wide : 1, tooTall ? tall : 1);
      zoom = Math.max(tooTall ? 0.3 : 0.62, next);
      layout = sceneLayout(spec, bounds, Object.assign({}, tools, { zoom: zoom }));
    }
    return { layout: layout, zoom: zoom };
  }

  // Draws a layout in a box, reusing the elements of the last drawing so that changes glide.
  function sceneDraw(document, box, layout, plainMath, options) {
    const NS = 'http://www.w3.org/2000/svg';
    const make = function (tag, parent, attrs) {
      const el = document.createElementNS(NS, tag);
      Object.keys(attrs || {}).forEach(function (name) { el.setAttribute(name, attrs[name]); });
      if (parent) parent.appendChild(el);
      return el;
    };
    const kinds = layout.items.map(function (i) { return i.tag + (i.arrow ? '>' : '') + i.color; }).join(' ');
    let state = box.giuScene;
    if (!state || state.kinds !== kinds) {
      box.textContent = '';
      box.classList.add('giu-scene');
      const svg = make('svg', box, { role: 'img' });
      const defs = make('defs', svg);
      const heads = {};
      const shapes = layout.items.map(function (item) {
        const el = make(item.tag, svg, {});
        if (item.arrow && !heads[item.color]) {
          const id = 'giu-head-' + (sceneDraw.count = (sceneDraw.count || 0) + 1);
          heads[item.color] = id;
          const marker = make('marker', defs, { id: id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 13, markerHeight: 13, markerUnits: 'userSpaceOnUse', orient: 'auto' });
          make('path', marker, { d: 'M0,0L10,5L0,10z', fill: item.color });
        }
        if (item.arrow) el.setAttribute('marker-end', 'url(#' + heads[item.color] + ')');
        return el;
      });
      state = { kinds: kinds, svg: svg, shapes: shapes, text: make('g', svg), problem: document.createElement('div') };
      state.problem.className = 'giu-problem';
      box.appendChild(state.problem);
      box.giuScene = state;
    }
    const svg = state.svg;
    svg.setAttribute('viewBox', layout.view.join(' '));
    svg.setAttribute('class', options && options.still ? '' : 'giu-smooth');
    // Small drawings aren't blown up, tall ones stay on the screen.
    svg.style.maxWidth = Math.round(Math.min(layout.view[2] * 1.5, (layout.view[2] / layout.view[3]) * 380)) + 'px';
    layout.items.forEach(function (item, i) {
      const el = state.shapes[i];
      const set = function (attrs) { Object.keys(attrs).forEach(function (name) { el.setAttribute(name, attrs[name]); }); };
      if (item.tag === 'rect') set({ x: item.x, y: item.y, width: item.w, height: item.h, rx: Math.min(6, item.w / 4, item.h / 4) });
      else if (item.tag === 'circle') set({ cx: item.x, cy: item.y, r: item.r });
      else set({ d: item.d });
      set({
        stroke: item.color, 'stroke-width': item.width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        fill: item.fill ? item.color : 'none', 'fill-opacity': 0.22,
        'stroke-dasharray': item.dash ? '6 5' : 'none',
        transform: item.turn ? 'rotate(' + item.turn.join(' ') + ')' : ''
      });
      if (item.note) {
        el.textContent = '';
        make('title', el).textContent = item.note;
      }
    });
    state.text.textContent = '';
    layout.labels.forEach(function (l) {
      const step = l.size * 1.25;
      l.lines.forEach(function (text, i) {
        const el = make('text', state.text, {
          x: l.x, y: l.y + (i - (l.lines.length - 1) / 2) * step + l.size * 0.35,
          'text-anchor': 'middle', 'font-size': l.size, 'font-weight': l.bold ? 600 : 400, fill: l.color,
          stroke: '#1b1c1d', 'stroke-width': l.w ? 3 : 0, 'paint-order': 'stroke', 'stroke-linejoin': 'round'
        });
        let back = 0;
        (plainMath(text) || [{ kind: '', text: text }]).forEach(function (piece) {
          const dy = piece.kind === 'sub' ? 0.24 : piece.kind === 'sup' ? -0.36 : 0;
          const span = make('tspan', el, piece.kind ? { 'font-size': '0.75em', dy: (back + dy) / 0.75 + 'em' } : back ? { dy: back + 'em' } : {});
          span.textContent = piece.text;
          back = -dy;
        });
      });
    });
    state.problem.textContent = layout.problems.length ? 'Not drawn: ' + layout.problems.join('; ') : '';
    state.problem.style.display = layout.problems.length ? '' : 'none';
  }

  const FUNCTIONS = [sceneText, scenePoints, sceneBounds, sceneLayout, sceneFit, sceneDraw];

  T.SCENE_CSS = SCENE_CSS;
  T.sceneSource = function () {
    return [T.graphWrap, T.graphPlaceLabels, T.plainMath, T.texToPlain].concat(FUNCTIONS).map(function (f) { return f.toString(); }).join('\n');
  };
  Object.assign(T, { sceneText, sceneBounds, sceneLayout, sceneFit, sceneDraw });
})(typeof globalThis !== 'undefined' ? globalThis : this);
