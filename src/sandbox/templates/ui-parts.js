// More components for `ui` widgets (ui.js): icons, free drawings, checklists, photo mosaics, drawings
// to explore part by part, forms, small pages, videos and chess. `giuUiParts(api)` returns
// { components, functions, aliases, icon, check }.
// Chess rules and the engine are in src/vendor/chess.js.
(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }

  const UI_PARTS_CSS = `
  .ui-icon { display: inline-flex; vertical-align: -0.15em; }
  .ui-icon svg { width: 1em; height: 1em; }
  .ui-btn .ui-icon, .giu-pill .ui-icon { margin-right: 6px; }
  .ui-btn .ui-icon:only-child { margin: 0; }
  .ui-svg { width: 100%; height: auto; display: block; }
  .ui-net svg { max-width: 640px; margin: 0 auto; }
  .ui-net-say { min-height: 62px; }
  .ui-net-bar { display: flex; align-items: center; gap: 12px; margin-top: 10px; padding-top: 12px; border-top: 1px solid #37393b; }
  .ui-net-bar input { flex: 1; min-width: 0; }
  .ui-net-bar .ui-btn { width: 36px; height: 36px; padding: 0; border-radius: 999px; font-size: 16px; line-height: 1; flex-shrink: 0; }
  .ui-net-bar span { color: #9aa0a6; font-size: 13px; font-variant-numeric: tabular-nums; }
  .ui-pop { display: inline-block; max-width: 100%; }
  .ui-pop > button { background: transparent; border: 0; border-bottom: 1px dashed #9aa0a6; border-radius: 0; color: #e3e3e3; padding: 2px 0; font: inherit; font-size: 14px; text-align: left; cursor: pointer; }
  .ui-pop > button:hover, .ui-pop > button[aria-expanded="true"] { border-bottom-style: solid; }
  .ui-pop-panel { margin-top: 8px; background: #1b1c1d; border: 1px solid #37393b; border-radius: 12px; padding: 12px 16px; max-width: 420px; display: flex; flex-direction: column; gap: 8px; }
  .ui-error { font-size: 12px; color: #f87171; }
  .ui-required { color: #f87171; }
  /* The button is beside the code, which scrolls. */
  .ui-codebox { display: flex; align-items: flex-start; min-width: 0; background: #282a2c; border-radius: 8px; }
  .ui-codebox > .ui-code { flex: 1; min-width: 0; background: transparent; }
  .ui-codebox > .ui-btn { flex: none; min-height: 0; margin: 6px; padding: 2px 8px; font-size: 12px; }
  .ui-html { width: 100%; border: 0; display: block; border-radius: 12px; background: transparent; }
  .ui-video { display: flex; gap: 14px; align-items: center; border: 1px solid #37393b; border-radius: 12px; padding: 12px; overflow: hidden; }
  .ui-video-pic { position: relative; display: flex; align-items: center; justify-content: center; width: 148px; aspect-ratio: 16 / 9; flex-shrink: 0; padding: 0; border: 0; border-radius: 8px; background: #282a2c; color: #c4c7c5; font: inherit; font-size: 12px; text-decoration: none; overflow: hidden; cursor: pointer; }
  .ui-video-pic:hover { color: #e3e3e3; }
  .ui-video-pic img { width: 100%; height: 100%; object-fit: cover; }
  .ui-video-pic i { position: absolute; width: 32px; height: 32px; border-radius: 50%; background: rgba(0, 0, 0, 0.6); color: #ffffff; font-size: 12px; font-style: normal; line-height: 32px; text-align: center; }
  .ui-video-pic i.bare { position: static; background: #37393b; color: #e3e3e3; }
  .ui-video-text { flex: 1; min-width: 0; color: inherit; text-decoration: none; overflow-wrap: anywhere; }
  .ui-video-text:hover b { text-decoration: underline; }
  .ui-video b { display: block; font-size: 14px; font-weight: 600; color: #e3e3e3; }
  .ui-video small { display: block; margin-top: 2px; font-size: 12px; color: #9aa0a6; }
  @media (max-width: 460px) { .ui-video-pic { width: 104px; } }
  /* The outline and the wide button of a form are in ui.js. */
  .ui-form { gap: 16px; }
  .ui-form > .ui-btn[type="submit"] { font-size: 14px; }
  .ui-todo { border: 1px solid #37393b; border-radius: 12px; padding: 0 16px; min-width: 0; }
  :is(.ui-card, .ui-box, .ui-pop-panel, form) .ui-todo { border: 0; padding: 0; }
  :is(.ui-card, .ui-box, .ui-pop-panel, form) .ui-todo-head { padding-top: 2px; }
  .ui-todo-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 14px 0; }
  .ui-todo-head > span { margin-left: auto; white-space: nowrap; font-size: 13px; color: #9aa0a6; font-variant-numeric: tabular-nums; }
  .ui-todo-head > span:only-child { margin-bottom: -4px; margin-top: -4px; }
  .ui-todo ul { list-style: none; margin: 0; padding: 0; }
  .ui-todo li { border-top: 1px solid #37393b; }
  .ui-todo li.part { padding: 14px 0 10px; font-size: 13px; color: #9aa0a6; }
  .ui-todo label { display: flex; align-items: flex-start; gap: 12px; padding: 12px 0; min-height: 46px; box-sizing: border-box; cursor: pointer; }
  .ui-todo-mark { position: relative; flex: none; width: 22px; height: 22px; box-sizing: border-box; border-radius: 50%; border: 1px solid #4a4d50; background: #282a2c; }
  .ui-todo label:hover .ui-todo-mark { border-color: #9aa0a6; }
  .ui-todo-mark input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
  .ui-todo-mark:has(input:focus-visible) { outline: 2px solid #a78bfa; outline-offset: 2px; }
  .ui-todo-mark svg { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; pointer-events: none; }
  .ui-todo .done .ui-todo-mark { background: #e3e3e3; border-color: #e3e3e3; }
  .ui-todo .done .ui-todo-mark svg { opacity: 1; }
  .ui-todo-body { flex: 1; min-width: 0; font-size: 14px; line-height: 22px; color: #e3e3e3; overflow-wrap: anywhere; }
  .ui-todo-body > strong { display: block; font-weight: 600; }
  .ui-todo-body small { display: block; font-size: 13px; color: #9aa0a6; font-variant-numeric: tabular-nums; }
  .ui-todo-body .ui-text { margin-top: 2px; line-height: 1.5; }
  .ui-todo .done .ui-todo-body, .ui-todo .done .ui-todo-body * { color: #9aa0a6; text-decoration: line-through; }
  .ui-tags { display: flex; flex-wrap: wrap; gap: 8px; }
  .ui-tag { max-width: 100%; overflow-wrap: anywhere; padding: 4px 11px; border-radius: 999px; background: #282a2c; color: #c4c7c5; font-size: 13px; }
  .ui-explore { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .ui-explore-canvas { background: #1b1c1d; border: 1px solid #37393b; border-radius: 12px; overflow: hidden; }
  .ui-explore-canvas svg { display: block; width: 100%; height: auto; max-height: 380px; cursor: pointer; }
  .ui-explore-canvas g[data-part] { transition: opacity 0.2s; }
  .ui-explore > input[type="range"] { width: 100%; margin: 0; }
  .ui-explore .ui-tag { min-height: 32px; padding: 4px 14px; border: 1px solid transparent; font: inherit; font-size: 13px; cursor: pointer; }
  .ui-explore .ui-tag:hover { border-color: #4a4d50; }
  .ui-explore .ui-tag[aria-pressed="true"] { background: #c4c7c5; color: #131314; }
  .ui-explore-say { min-height: 48px; }
  .ui-explore-say > strong { display: block; margin-bottom: 4px; font-size: 16px; font-weight: 600; color: #e3e3e3; }
  .ui-marks { list-style: none; padding-left: 0; }
  .ui-marks > li { display: flex; gap: 8px; align-items: flex-start; }
  .ui-marks .ui-icon { color: #a78bfa; margin-top: 3px; }
  .ch-wrap { width: 100%; max-width: 440px; }
  .ch-board { position: relative; display: grid; grid-template: repeat(8, minmax(0, 1fr)) / repeat(8, minmax(0, 1fr)); width: 100%; aspect-ratio: 1; border-radius: 8px; overflow: hidden; container-type: inline-size; user-select: none; touch-action: none; }
  .ch-board .ch-sq { position: relative; border: 0; border-radius: 0; padding: 0; margin: 0; min-width: 0; min-height: 0; display: flex; align-items: center; justify-content: center; font-family: serif; font-size: 10cqw; line-height: 1; }
  .ch-sq.light { background: hsl(256 17% 74%); }
  .ch-sq.dark { background: hsl(256 14% 46%); }
  .ch-sq.last::before, .ch-sq.marked::before, .ch-sq.sel::before, .ch-sq.check::before { content: ''; position: absolute; inset: 0; background: #fbbf24; opacity: 0.4; }
  .ch-sq.marked::before { background: #34d399; opacity: 0.5; }
  .ch-sq.sel::before { background: #60a5fa; opacity: 0.6; }
  .ch-sq.check::before { background: #ef4444; opacity: 0.6; }
  .ch-sq.goal::after { content: ''; position: absolute; width: 26%; height: 26%; border-radius: 50%; background: #1f2937; opacity: 0.45; }
  .ch-piece { position: relative; }
  .ch-piece.w { color: white; text-shadow: 0 0 2px black, 0 0 2px black, 0 1px 1px black; }
  .ch-piece.b { color: black; text-shadow: 0 0 1px white; }
  .ch-arrows { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .ch-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 8px; font-size: 13px; color: #c4c7c5; }
  .ch-bar span { flex: 1; min-width: 110px; }
  .ch-moves { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 13px; color: #c4c7c5; font-variant-numeric: tabular-nums; }
  .ch-moves i { font-style: normal; color: #9aa0a6; margin-right: 4px; }
  .ch-moves b { color: #a78bfa; }
  .ch-eval { height: 12px; border-radius: 999px; background: black; border: 1px solid #4a4d50; overflow: hidden; }
  .ch-eval i { display: block; height: 100%; background: white; }
  .ui-checks { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: #c4c7c5; }
  .ui-checks li { display: flex; gap: 8px; }
  .ui-checks b { min-width: 104px; color: #e3e3e3; font-weight: 600; }
  .ui-checks .ok { color: #34d399; }
  .ui-checks .no { color: #fbbf24; }`;

  // Runs inside the widget: embedded as source, so it uses only its argument and globals.
  function giuUiParts(api) {
    const window = api.window;
    const document = api.document;
    const h = api.h;
    const part = api.part;
    const val = api.val;
    const data = api.data;
    const show = api.show;
    const rich = api.rich;
    const color = api.color;
    const isObj = function (v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); };
    const listOf = function (v) { return Array.isArray(v) ? v : v === null || v === undefined ? [] : [v]; };
    const names = function (v) { return typeof v === 'string' ? v.split(/\s*,\s*/) : listOf(v).map(show); };

    // ---------- icons ----------

    const ICONS = {
      check: 'Check', close: 'X', warning: 'TriangleAlert', info: 'Info', add: 'Plus', delete: 'Trash2', edit: 'Pencil', time: 'Clock', date: 'Calendar', place: 'MapPin', location: 'MapPin',
      money: 'Wallet', person: 'User', people: 'Users', food: 'Utensils', home: 'House', idea: 'Lightbulb', phone: 'Phone', email: 'Mail', search: 'Search', settings: 'Settings', train: 'TrainFront',
      water: 'Droplet', hot: 'Flame', cold: 'Snowflake', plant: 'Sprout', music: 'Music', chart: 'ChartColumn', book: 'BookOpen', stay: 'Bed'
    };
    // A lucide name ("map-pin"), or a plain word for a common one; null when there is none.
    function icon(name) {
      const all = window.lucide && window.lucide.icons;
      const key = String(name || '').trim();
      if (!all || !key) return null;
      const pascal = key.split(/[-_\s]+/).map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join('');
      const shape = Object.prototype.hasOwnProperty.call(all, pascal) ? all[pascal] : all[ICONS[key.toLowerCase()]];
      if (!shape) return null;
      return h('span', { class: 'ui-icon', 'aria-hidden': 'true' }, svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
        shape.map(function (s) { return svg(s[0], s[1]); })));
    }
    function svg(tag, props, kids) {
      const v = h(tag, props, kids || []);
      v.svg = true;
      return v;
    }

    // ---------- free drawing ----------

    const SHAPES = {
      rect: ['x', 'y', 'width', 'height', 'rx'], circle: ['cx', 'cy', 'r'], ellipse: ['cx', 'cy', 'rx', 'ry'], line: ['x1', 'y1', 'x2', 'y2'],
      path: ['d'], polygon: ['points'], polyline: ['points'], text: ['x', 'y'], g: []
    };
    const PAINT = ['opacity', 'transform', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'font-size', 'font-weight', 'text-anchor'];
    // Colours that are not in the palette but are common in drawings.
    const TONES = { white: '#e3e3e3', currentcolor: '#e3e3e3', black: '#131314' };
    // `line`: the colour of the strokes of a line drawing, where shapes are not filled by default.
    function drawing(list, scope, path, line) {
      return api.spread(list, scope, path).map(function (s) {
        if (!isObj(s.node)) return null;
        const type = String(s.node.type || '').toLowerCase().replace(/^svg/, '').replace('group', 'g');
        const allowed = SHAPES[type];
        if (!allowed) return null;
        const n = Object.assign({}, s.node);
        delete n.items;
        delete n.shapes;
        delete n.children;
        delete n.do;
        const v = val(n, s.scope);
        if (type === 'circle' || type === 'ellipse') {
          if (v.cx === undefined) v.cx = v.x;
          if (v.cy === undefined) v.cy = v.y;
        }
        if (type === 'rect') {
          if (v.width === undefined) v.width = v.w;
          if (v.height === undefined) v.height = v.h;
        }
        const props = {};
        allowed.forEach(function (k) {
          const x = Array.isArray(v[k]) ? v[k].join(' ') : v[k];
          if (x === undefined || x === null) return;
          if (k === 'd' || k === 'points') {
            const s = show(x).slice(0, 20000);
            if (k === 'points' ? /\d/.test(s) && !/[a-z]/i.test(s.replace(/e[-+]?\d/gi, '')) : /^\s*M/i.test(s)) props[k] = s;
          } else {
            const at = api.num(x);
            // The browser rejects a size below zero and what isn't a number.
            if (isFinite(at)) props[k] = /^(?:r|rx|ry|width|height)$/.test(k) ? Math.max(0, at) : at;
          }
        });
        PAINT.forEach(function (k) {
          const x = v[k] === undefined ? v[k.replace(/-(\w)/g, function (_, c) { return c.toUpperCase(); })] : v[k];
          if (x !== undefined && x !== null) props[k] = show(x);
        });
        const outline = type === 'line' || type === 'path' || type === 'polyline';
        const paint = function (x) { return x === 'none' || x === 'transparent' ? 'none' : color(x) || TONES[String(x).toLowerCase()] || ''; };
        const drawn = outline || (line && type !== 'text' && !paint(v.fill));
        // A group only passes on what it was given: each shape inside has its own colours.
        if (type !== 'g' || !line) props.fill = paint(v.fill) || (drawn || (v.stroke && type !== 'text') ? 'none' : paint(v.color) || '#e3e3e3');
        const stroke = paint(v.stroke) || (drawn && type !== 'g' ? paint(v.color) || line || '#e3e3e3' : '');
        if (stroke) props.stroke = stroke;
        if (stroke && !props['stroke-width']) props['stroke-width'] = 2;
        if (line && stroke && !props['stroke-linecap']) props['stroke-linecap'] = 'round';
        if (line && stroke) props['stroke-linejoin'] = 'round';
        if (type === 'text') {
          props['text-anchor'] = { center: 'middle', middle: 'middle', end: 'end', right: 'end' }[v.anchor || v['text-anchor']] || 'start';
          if (!props['font-size']) props['font-size'] = v.size ? show(v.size) : 14;
        }
        if (s.node.do) {
          props.on = { click: function () { api.run(s.node.do, s.scope); } };
          props.style = { cursor: 'pointer' };
          props.role = 'button';
        }
        return svg(type, props, type === 'text' ? show(v.text) : type === 'g' ? drawing(listOf(s.node.items || s.node.shapes || s.node.children), s.scope, s.path, line) : []);
      });
    }

    // ---------- small helpers ----------

    // The first key that holds a value, resolved. `ready`: the data comes from the state as it is.
    function pick(o, keys, scope, ready) {
      const k = keys.find(function (x) { return o[x] !== undefined && o[x] !== null && o[x] !== ''; });
      return k === undefined ? undefined : ready ? o[k] : val(o[k], scope);
    }
    // The entries of a list written in place, or of one in the state ("items": "tasks").
    function entries(src, scope, path) {
      if (Array.isArray(src)) return api.spread(src, scope, path);
      const v = data(src, scope);
      return (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split(/\s*[,\n]\s*/) : isObj(v) ? [v] : []).slice(0, 500).map(function (x, i) { return { node: x, scope: scope, path: path + '.' + i, ready: true, at: i }; });
    }
    function tags(list) {
      return list.length ? h('div', { class: 'ui-tags' }, list.map(function (t) { return h('span', { class: 'ui-tag' }, rich(t)); })) : null;
    }

    // ---------- a drawing explored part by part ----------

    // How far a part goes when the drawing is pulled apart: [x, y], {x, y} or "x, y".
    function shift(v) {
      const p = isObj(v) ? [v.x === undefined ? v.dx : v.x, v.y === undefined ? v.dy : v.y] : typeof v === 'string' ? v.split(/[\s,]+/) : listOf(v);
      return [Number(p[0]) || 0, Number(p[1]) || 0];
    }
    // Shows the whole drawing, together and apart, whatever size Gemini wrote.
    function fitDrawing(el, d) {
      const picture = el.parentNode && el.parentNode.querySelector('svg');
      if (!picture) return;
      let box = null;
      picture.querySelectorAll('g[data-part]').forEach(function (g, i) {
        const b = g.getBBox();
        if (!b.width && !b.height) return;
        const by = d.moves[i] || [0, 0];
        const mine = [Math.min(b.x, b.x + by[0]), Math.min(b.y, b.y + by[1]), Math.max(b.x, b.x + by[0]) + b.width, Math.max(b.y, b.y + by[1]) + b.height];
        box = box ? [Math.min(box[0], mine[0]), Math.min(box[1], mine[1]), Math.max(box[2], mine[2]), Math.max(box[3], mine[3])] : mine;
      });
      if (!box) return;
      const pad = Math.max(box[2] - box[0], box[3] - box[1]) * 0.06 + 2;
      picture.setAttribute('viewBox', [box[0] - pad, box[1] - pad, box[2] - box[0] + 2 * pad, box[3] - box[1] + 2 * pad].map(function (x) { return Math.round(x * 100) / 100; }).join(' '));
    }
    // The part under the pointer, or a few pixels from it: lines are thin.
    function partAt(e) {
      for (let r = 0; r <= 12; r += 4) {
        for (let k = 0; k < (r ? 8 : 1); k += 1) {
          const t = document.elementFromPoint(e.clientX + r * Math.cos(k * Math.PI / 4), e.clientY + r * Math.sin(k * Math.PI / 4));
          const g = t && t.closest && t.closest('g[data-part]');
          if (g && e.currentTarget.contains(g)) return Number(g.getAttribute('data-part'));
        }
      }
      return -1;
    }

    // ---------- a small page of Gemini's own ----------

    // It runs in a frame inside this one: no network, no access to the widget. It receives `data`
    // as message events and may send one value back with send(value).
    function page(el, d) {
      if (el.giuCode !== d.code) {
        if (el.giuStop) el.giuStop();
        el.giuCode = d.code;
        el.textContent = '';
        const mine = document.querySelector('script[nonce]');
        const nonce = mine ? mine.nonce || mine.getAttribute('nonce') : '';
        const open = '<script' + (nonce ? ' nonce="' + nonce + '"' : '') + '>';
        const close = '</' + 'script>';
        const helper = open + 'window.data=' + JSON.stringify(d.data || {}).replace(/</g, '\\u003c') + ';window.send=function(v){parent.postMessage({giuSend:v},"*")};' +
          'addEventListener("message",function(e){if(e.source===parent&&e.data&&e.data.giuData){window.data=e.data.giuData;dispatchEvent(new CustomEvent("data",{detail:window.data}))}});' +
          'addEventListener("load",function(){var f=function(){var b=document.body;if(b)parent.postMessage({giuHeight:Math.ceil(b.getBoundingClientRect().height)},"*")};f();if(window.ResizeObserver)new ResizeObserver(f).observe(document.body)});' + close;
        // The same colour scheme, or the browser paints the frame white.
        const scheme = window.getComputedStyle(document.documentElement).colorScheme;
        const style = '<style>html{color-scheme:' + (scheme === 'light' || scheme === 'dark' ? scheme : 'normal') + '}body{margin:0;font:14px system-ui,sans-serif;color:#e3e3e3;background:transparent}canvas{max-width:100%}button{font:inherit;font-weight:600;color:#e3e3e3;background:#282a2c;border:1px solid #4a4d50;border-radius:8px;padding:6px 12px;cursor:pointer}</style>';
        const code = String(d.code).replace(/<script\b(?![^>]*\bsrc=)([^>]*)>/gi, function (_, rest) { return open.slice(0, -1) + rest.replace(/\snonce=("[^"]*"|'[^']*'|\S+)/gi, '') + '>'; });
        const frame = document.createElement('iframe');
        frame.className = 'ui-html';
        frame.title = d.title || 'Interactive part';
        frame.setAttribute('sandbox', 'allow-scripts');
        frame.style.height = (d.height || 260) + 'px';
        frame.srcdoc = '<!doctype html><html><head><meta charset="utf-8">' + style + helper + '</head><body>' + code + '</body></html>';
        const hear = function (e) {
          if (e.source !== frame.contentWindow || !e.data) return;
          if (e.data.giuHeight > 20 && !d.height) frame.style.height = Math.min(1600, e.data.giuHeight) + 'px';
          if (Object.prototype.hasOwnProperty.call(e.data, 'giuSend') && el.giuSend) el.giuSend(e.data.giuSend);
        };
        window.addEventListener('message', hear);
        el.giuStop = function () { window.removeEventListener('message', hear); };
        el.giuFrame = frame;
        el.appendChild(frame);
      } else if (el.giuFrame && el.giuFrame.contentWindow) {
        el.giuFrame.contentWindow.postMessage({ giuData: d.data || {} }, '*');
      }
    }

    // ---------- forms ----------

    let form = null; // the one being drawn: { tried, errors }
    function check(n, scope, value) {
      if (!form) return '';
      const empty = value === null || value === undefined || value === '' || value === false || (Array.isArray(value) && !value.length);
      let error = '';
      if (empty) error = n.required && (n.required === true || api.test(n.required, scope)) ? 'Required' : '';
      else if (typeof value === 'number' && n.min !== undefined && value < api.num(val(n.min, scope))) error = 'At least ' + show(val(n.min, scope));
      else if (typeof value === 'number' && n.max !== undefined && value > api.num(val(n.max, scope))) error = 'At most ' + show(val(n.max, scope));
      else if ((n.kind === 'email' || n.format === 'email') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value))) error = 'Not an email address';
      else if (n.minLength && String(value).length < n.minLength) error = 'At least ' + n.minLength + ' characters';
      else if (n.valid !== undefined && !api.test(n.valid, scope)) error = show(val(n.error, scope)) || 'Not valid';
      if (error) form.errors += 1;
      return form.tried ? error : '';
    }

    // ---------- chess ----------

    const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟\uFE0E' };
    const PIECE = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
    const LEVEL = { easy: [1, 150], medium: [2, 40], hard: [2, 0] };
    const chess = function () { return window.giuChess; };
    const movesOf = function (v) {
      return typeof v === 'string' ? v.replace(/\d+\.+/g, ' ').split(/[\s,]+/).filter(Boolean) : listOf(v).map(function (x) { return isObj(x) && x.from ? x.from + x.to : show(x); });
    };
    function board(el, d) {
      const X = chess();
      const doc = document;
      const at = X.replay(d.moves, d.fen);
      const game = at.game;
      const mine = d.side === 'black' ? 'b' : 'w';
      const turn = game.turn();
      const over = game.isGameOver();
      const line = d.mode === 'line' ? X.lineProgress(at.san, d.line, d.fen) : null;
      const canMove = !over && d.mode !== 'view' && (d.mode === 'free' || turn === mine) && !(line && (line.done || !line.onLine));
      let picked = null;
      let hint = false;
      let message = '';
      if (el.giuStop) el.giuStop();
      const put = function (san) { el.giuPlay(at.san.concat([san])); };

      // The other side answers: the engine, or the next move of the line.
      const reply = !over && turn !== mine && (d.mode === 'computer' ? function () { return X.bestMove(at.san, d.fen, (LEVEL[d.level] || LEVEL.medium)[0], (LEVEL[d.level] || LEVEL.medium)[1]); }
        : line && line.onLine && line.next ? function () { return line.next; } : null);
      const wait = reply && setTimeout(function () {
        const san = reply();
        if (san) put(san);
      }, 400);
      el.giuStop = function () { clearTimeout(wait); };

      const files = 'abcdefgh'.split('');
      const ranks = [8, 7, 6, 5, 4, 3, 2, 1];
      if (mine === 'b') {
        files.reverse();
        ranks.reverse();
      }
      const centre = function (sq) { return [files.indexOf(sq[0]) + 0.5, ranks.indexOf(Number(sq[1])) + 0.5]; };
      function tap(sq) {
        if (!canMove) return;
        const move = picked && game.moves({ square: picked, verbose: true }).find(function (m) { return m.to === sq && (!m.promotion || m.promotion === 'q'); });
        if (move) {
          picked = null;
          if (line && line.next && move.san !== line.next) {
            message = 'Not that one, try again';
            draw();
            return;
          }
          put(move.san);
          return;
        }
        const p = game.get(sq);
        picked = p && p.color === turn && picked !== sq ? sq : null;
        message = '';
        draw();
      }
      function draw() {
        const focus = doc.activeElement && el.contains(doc.activeElement) ? doc.activeElement.getAttribute('data-sq') : '';
        el.textContent = '';
        const wrap = doc.createElement('div');
        wrap.className = 'ch-wrap';
        const grid = doc.createElement('div');
        grid.className = 'ch-board';
        const goals = picked ? game.moves({ square: picked, verbose: true }).map(function (m) { return m.to; }) : [];
        const last = at.played[at.played.length - 1];
        ranks.forEach(function (r) {
          files.forEach(function (f) {
            const sq = f + r;
            const p = game.get(sq);
            const b = doc.createElement('button');
            b.type = 'button';
            b.setAttribute('data-sq', sq);
            b.setAttribute('aria-label', sq + (p ? ' ' + (p.color === 'w' ? 'white ' : 'black ') + PIECE[p.type] : ''));
            b.className = 'ch-sq ' + (('abcdefgh'.indexOf(f) + r) % 2 ? 'dark' : 'light') + (last && (last.from === sq || last.to === sq) ? ' last' : '') +
              (d.highlights.indexOf(sq) !== -1 ? ' marked' : '') + (picked === sq ? ' sel' : '') + (goals.indexOf(sq) !== -1 ? ' goal' : '') +
              (p && p.type === 'k' && p.color === turn && game.inCheck() ? ' check' : '');
            b.style.cursor = canMove ? 'pointer' : 'default';
            if (p) {
              const s = doc.createElement('span');
              s.className = 'ch-piece ' + p.color;
              s.textContent = GLYPH[p.type];
              b.appendChild(s);
            }
            grid.appendChild(b);
          });
        });
        // A click, or a drag from one square to another.
        let from = null;
        const under = function (e) {
          const t = doc.elementFromPoint(e.clientX, e.clientY);
          const b = t && t.closest && t.closest('[data-sq]');
          return b ? b.getAttribute('data-sq') : null;
        };
        grid.addEventListener('pointerdown', function (e) { from = under(e); });
        grid.addEventListener('pointerup', function (e) {
          const to = under(e);
          if (from && to && from !== to) {
            if (picked !== from) picked = from;
            tap(to);
          }
        });
        grid.addEventListener('click', function (e) {
          const b = e.target.closest('[data-sq]');
          if (b) tap(b.getAttribute('data-sq'));
        });
        const arrows = d.arrows.concat(hint && line && line.next ? [line.next] : []).map(function (a) {
          const m = /^([a-h][1-8])\W*([a-h][1-8])$/i.exec(a);
          if (m) return [m[1].toLowerCase(), m[2].toLowerCase()];
          const move = X.tryMove(X.newGame(game.fen()), a);
          return move ? [move.from, move.to] : null;
        }).filter(Boolean);
        if (arrows.length) {
          const NS = 'http://www.w3.org/2000/svg';
          const s = doc.createElementNS(NS, 'svg');
          s.setAttribute('viewBox', '0 0 8 8');
          s.setAttribute('class', 'ch-arrows');
          arrows.forEach(function (a) {
            const p = centre(a[0]);
            const q = centre(a[1]);
            const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
            const ux = (q[0] - p[0]) / len;
            const uy = (q[1] - p[1]) / len;
            const e = [q[0] - ux * 0.45, q[1] - uy * 0.45];
            const g = doc.createElementNS(NS, 'path');
            g.setAttribute('d', 'M' + (p[0] - uy * 0.07) + ' ' + (p[1] + ux * 0.07) + 'L' + (e[0] - uy * 0.07) + ' ' + (e[1] + ux * 0.07) + 'L' + (e[0] - uy * 0.22) + ' ' + (e[1] + ux * 0.22) +
              'L' + (q[0] - ux * 0.05) + ' ' + (q[1] - uy * 0.05) + 'L' + (e[0] + uy * 0.22) + ' ' + (e[1] - ux * 0.22) + 'L' + (e[0] + uy * 0.07) + ' ' + (e[1] - ux * 0.07) + 'L' + (p[0] + uy * 0.07) + ' ' + (p[1] - ux * 0.07) + 'Z');
            g.setAttribute('fill', '#f59e0b');
            g.setAttribute('opacity', '0.85');
            s.appendChild(g);
          });
          grid.appendChild(s);
        }
        wrap.appendChild(grid);
        const bar = doc.createElement('div');
        bar.className = 'ch-bar';
        const text = doc.createElement('span');
        text.setAttribute('role', 'status');
        text.textContent = over ? X.positionInfo(at.san, d.fen).status : message || (line && line.done ? 'Line complete' : line && !line.onLine ? 'Off the line' : reply ? 'Thinking…'
          : d.mode === 'view' ? '' : (game.inCheck() ? 'Check! ' : '') + (turn === 'w' ? 'White' : 'Black') + ' to move');
        bar.appendChild(text);
        const button = function (label, off, fn) {
          const b = doc.createElement('button');
          b.type = 'button';
          b.className = 'ui-btn';
          b.textContent = label;
          b.disabled = off;
          b.addEventListener('click', fn);
          bar.appendChild(b);
        };
        if (d.mode !== 'view') {
          if (line && line.next && turn === mine) button('Hint', false, function () { hint = true; draw(); });
          button('Undo', !at.san.length, function () {
            // Against the computer, take back its answer too.
            const start = X.newGame(d.fen).turn();
            let n = at.san.length - 1;
            if (d.mode !== 'free') while (n > 0 && (n % 2 ? (start === 'w' ? 'b' : 'w') : start) !== mine) n -= 1;
            el.giuPlay(at.san.slice(0, Math.max(0, n)));
          });
          button('Reset', !at.san.length, function () { el.giuPlay([]); });
        }
        if (at.bad) text.textContent = 'Stopped at ' + at.bad + ': not a legal move here';
        if (text.textContent || d.mode !== 'view') wrap.appendChild(bar);
        el.appendChild(wrap);
        const again = focus && el.querySelector('[data-sq="' + focus + '"]');
        if (again) again.focus({ preventScroll: true });
      }
      draw();
    }

    function checks(list) {
      return h('ul', { class: 'ui-checks' }, list.map(function (c) {
        return h('li', {}, [h('span', { class: c.ok ? 'ok' : 'no' }, c.ok ? '✓' : '!'), h('b', {}, c.label), h('span', {}, c.detail)]);
      }));
    }

    // ---------- a network explained step by step ----------
    // Places for the nodes: the ones given, or columns by distance from the first node.
    function netPlaces(nodes, edges, wide) {
      const at = {};
      if (nodes.every(function (n) { return isFinite(parseFloat(n.x)) && isFinite(parseFloat(n.y)); })) {
        const span = function (k) {
          const all = nodes.map(function (n) { return Number(n[k]); });
          const lo = Math.min.apply(null, all);
          return { lo: lo, size: Math.max.apply(null, all) - lo };
        };
        const X = span('x');
        const Y = span('y');
        const tall = X.size ? Math.min(260, Math.max(110, wide * Y.size / X.size)) : 220;
        nodes.forEach(function (n) { at[n.id] = { x: X.size ? 40 + wide * (n.x - X.lo) / X.size : 40 + wide / 2, y: 46 + (Y.size ? tall * (n.y - Y.lo) / Y.size : 0) }; });
        // Nodes on top of each other can't be read: then the places given are left out.
        const hidden = nodes.some(function (a, i) { return nodes.slice(0, i).some(function (b) { return Math.hypot(at[a.id].x - at[b.id].x, at[a.id].y - at[b.id].y) < 20; }); });
        if (!hidden) return { at: at, height: 46 + (Y.size ? tall : 0) + 58 };
      }
      const depth = {};
      nodes.forEach(function (n) {
        if (depth[n.id] !== undefined) return;
        depth[n.id] = 0;
        const queue = [n.id];
        while (queue.length) {
          const a = queue.shift();
          edges.forEach(function (e) {
            const b = e.from === a ? e.to : e.to === a ? e.from : null;
            if (b !== null && depth[b] === undefined) { depth[b] = depth[a] + 1; queue.push(b); }
          });
        }
      });
      const cols = [];
      nodes.forEach(function (n) { (cols[depth[n.id]] = cols[depth[n.id]] || []).push(n.id); });
      const most = Math.max.apply(null, cols.map(function (c) { return c.length; }));
      cols.forEach(function (c, i) {
        // Every other column a little lower, so an edge that skips a column misses its node.
        c.forEach(function (id, k) { at[id] = { x: cols.length > 1 ? 40 + wide * i / (cols.length - 1) : 40 + wide / 2, y: 46 + 92 * (k + (most - c.length) / 2) + (c.length === 1 && cols.length > 2 && i % 2 ? 24 : 0) }; });
      });
      return { at: at, height: 46 + 92 * (most - 1) + 72 };
    }
    // Where an edge's label goes: beside the line, away from nodes and other labels.
    function netLabel(a, b, taken) {
      if (a.x === b.x && a.y === b.y) return { x: a.x, y: a.y - 32 }; // from a node to itself
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = -(b.y - a.y) / d;
      const ny = (b.x - a.x) / d;
      let best = null;
      [0.5, 0.36, 0.64, 0.28, 0.72].forEach(function (t, i) {
        [-1, 1].forEach(function (side) {
          const p = { x: a.x + (b.x - a.x) * t + nx * 12 * side, y: a.y + (b.y - a.y) * t + ny * 12 * side };
          const room = Math.min.apply(null, taken.map(function (q) { return Math.hypot(q.x - p.x, q.y - p.y); }).concat([60]));
          const score = Math.min(room, 30) - i - (side * ny > 0 ? 0.5 : 0);
          if (!best || score > best.score) best = { x: p.x, y: p.y, score: score };
        });
      });
      return best;
    }

    const components = {
      // {nodes: [{id, label, x, y}], edges: [["A", "B", 4]], steps: [{title, text, active, done, path, values}]}
      network: function (n, scope, path) {
        const edges = listOf(val(n.edges || n.links, scope)).filter(function (e) { return e && typeof e === 'object'; }).map(function (e) {
          const l = Array.isArray(e) ? { from: e[0], to: e[1], label: e[2] } : { from: e.from === undefined ? e.source : e.from, to: e.to === undefined ? e.target : e.to, label: [e.label, e.weight, e.cost].find(function (x) { return x !== undefined; }) };
          return { from: show(l.from), to: show(l.to), label: l.label === undefined || l.label === null ? '' : show(l.label) };
        }).filter(function (e) { return e.from && e.to; });
        const nodes = listOf(val(n.nodes, scope)).filter(function (x) { return x !== null && x !== undefined && x !== ''; }).map(function (x) {
          return x && typeof x === 'object' ? Object.assign({}, x, { id: show(x.id === undefined ? x.label : x.id), label: show(x.label === undefined ? x.id : x.label) }) : { id: show(x), label: show(x) };
        }).filter(function (x, i, all) { return x.id && all.findIndex(function (y) { return y.id === x.id; }) === i; });
        edges.forEach(function (e) {
          [e.from, e.to].forEach(function (id) { if (!nodes.some(function (x) { return x.id === id; })) nodes.push({ id: id, label: id }); });
        });
        if (!nodes.length) return null;
        const steps = listOf(val(n.steps, scope)).map(function (s) { return s && typeof s === 'object' ? s : { text: s }; });
        const i = Math.min(Number(api.local[path]) || 0, Math.max(0, steps.length - 1));
        const step = steps[i] || n;
        const active = names(step.active);
        const done = names(step.done || step.visited);
        // A path is a list of nodes, or of edges as pairs.
        const pairs = listOf(step.path).some(Array.isArray);
        const way = pairs ? [] : names(step.path);
        const hops = pairs ? listOf(step.path).map(function (p) { return listOf(p).map(show); }) : way.slice(1).map(function (id, k) { return [way[k], id]; });
        const values = step.values || step.distances || {};
        const onWay = function (e) { return hops.some(function (p) { return (p[0] === e.from && p[1] === e.to) || (!n.directed && p[0] === e.to && p[1] === e.from); }); };
        // Drawn for the room there is, so the text keeps its size.
        const wide = document.documentElement.clientWidth < 480 ? 280 : 440;
        const lay = netPlaces(nodes, edges, wide);
        const taken = nodes.map(function (x) { return lay.at[x.id]; });
        const lines = [];
        const labels = [];
        edges.forEach(function (e) {
          const a = lay.at[e.from];
          const b = lay.at[e.to];
          const on = onWay(e);
          const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const ux = (b.x - a.x) / d;
          const uy = (b.y - a.y) / d;
          const tone = on ? '#34d399' : '#9aa0a6';
          const end = { x: b.x - ux * 19, y: b.y - uy * 19 };
          lines.push(svg('line', { x1: a.x + ux * 19, y1: a.y + uy * 19, x2: end.x, y2: end.y, stroke: tone, 'stroke-width': on ? 3.5 : 1.5 }));
          if (n.directed) lines.push(svg('path', { d: 'M' + end.x + ' ' + end.y + 'L' + (end.x - ux * 9 - uy * 5) + ' ' + (end.y - uy * 9 + ux * 5) + 'L' + (end.x - ux * 9 + uy * 5) + ' ' + (end.y - uy * 9 - ux * 5) + 'Z', fill: tone }));
          if (!e.label) return;
          const p = netLabel(a, b, taken);
          taken.push(p);
          labels.push(svg('text', { x: p.x, y: p.y + 4.5, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': on ? 700 : 500, fill: on ? '#34d399' : '#c4c7c5' }, e.label));
        });
        const dots = nodes.map(function (x) {
          const p = lay.at[x.id];
          const now = active.indexOf(x.id) !== -1;
          const old = done.indexOf(x.id) !== -1 || way.indexOf(x.id) !== -1;
          const long = x.label.length > 3;
          const value = values[x.id];
          // A long text stays inside the drawing.
          const textX = function (t) { const half = Math.min(show(t).length * 4 + 2, wide / 2); return Math.max(half, Math.min(wide + 80 - half, p.x)); };
          const inside = long && value !== undefined && show(value).length < 5;
          // Outside the drawing, where no edge passes.
          const under = p.y > lay.height / 2 - 12 ? p.y + 34 : p.y - 25;
          return svg('g', {}, [
            svg('circle', { cx: p.x, cy: p.y, r: 18, fill: now ? '#fbbf24' : old ? '#34d399' : '#282a2c', stroke: now ? '#fbbf24' : old ? '#34d399' : '#9aa0a6', 'stroke-width': 1.5 }),
            long ? null : svg('text', { x: p.x, y: p.y + 5, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, style: { fill: now || old ? 'black' : 'currentColor' } }, x.label),
            long ? svg('text', { x: textX(x.label), y: under, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 600, fill: '#e3e3e3' }, x.label) : null,
            value === undefined ? null : svg('text', { x: textX(value), y: inside ? p.y + 4.5 : long ? (under > p.y ? under + 16 : under - 15) : under, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 600, style: inside && (now || old) ? { fill: 'black' } : {}, fill: '#c4c7c5' }, show(value))
          ]);
        });
        const go = function (k) { api.local[path] = Math.max(0, Math.min(steps.length - 1, k)); api.changed(); };
        return h('div', { class: 'ui-net ui-wide' }, [
          svg('svg', { class: 'ui-svg', viewBox: '0 0 ' + (wide + 80) + ' ' + lay.height, role: 'img', 'aria-label': (show(val(n.title || n.label, scope)) || 'Network') + ': ' + nodes.map(function (x) { return x.label; }).join(', ') }, [lines, labels, dots]),
          steps.length ? h('div', { class: 'ui-net-say', 'aria-live': 'polite' }, [step.title ? h('strong', {}, rich(step.title)) : null, step.text ? h('div', { class: 'ui-text' }, api.blocks(step.text)) : null]) : null,
          steps.length > 1 ? h('div', { class: 'ui-net-bar' }, [
            h('button', { type: 'button', class: 'ui-btn', 'aria-label': 'Previous step', disabled: i === 0, on: { click: function () { go(i - 1); } } }, '‹'),
            h('input', { type: 'range', min: 0, max: steps.length - 1, step: 1, value: i, 'aria-label': 'Step', on: { input: function (e) { go(Number(e.target.value)); } } }),
            h('button', { type: 'button', class: 'ui-btn', 'aria-label': 'Next step', disabled: i === steps.length - 1, on: { click: function () { go(i + 1); } } }, '›'),
            h('span', {}, (i + 1) + '/' + steps.length)
          ]) : null
        ]);
      },
      icon: function (n, scope) {
        const v = icon(val(n.name || n.icon, scope));
        if (v) v.props.style = { color: color(val(n.color, scope)) || undefined, 'font-size': (Number(n.size) || 20) + 'px' };
        return v;
      },
      svg: function (n, scope, path) {
        const w = Math.abs(Number(val(n.width, scope))) || 400;
        const t = Math.abs(Number(val(n.height, scope))) || 200;
        const box = /^[-\d.\s,]+$/.test(String(n.viewBox || '')) ? n.viewBox : '0 0 ' + w + ' ' + t;
        return svg('svg', { class: 'ui-svg ui-wide', viewBox: box, role: 'img', 'aria-label': show(val(n.label || n.title, scope)) || 'Drawing', style: { 'max-width': Math.max(w, 260) * 1.6 + 'px' } }, drawing(listOf(n.shapes || n.items || n.children), scope, path));
      },
      // {title, items: [{time, title, text, done}], bind}: rows to tick off, with a count.
      checklist: function (n, scope, path) {
        const src = [n.items, n.tasks, n.steps, n.rows, n.children, n.groups, n.sections, n.data].find(function (x) { return x !== undefined && x !== null; });
        const own = n.bind ? api.binding({ bind: n.bind, do: n.do || n.onChange }, scope, path) : null;
        const chosen = own ? listOf(own.get()) : [];
        // Positions instead of titles, also once the list is empty again.
        if (own && chosen.some(function (x) { return typeof x === 'number'; })) api.local[path + '.n'] = true;
        const byPlace = Boolean(api.local[path + '.n']);
        const from = typeof src === 'string' ? src.replace(/^\s*\{?\s*|\s*\}?\s*$/g, '') : '';
        let total = 0;
        let ticked = 0;
        const row = function (s) {
          const x = isObj(s.node) ? s.node : { title: s.node };
          const get = function (keys) { return pick(x, keys, s.scope, s.ready); };
          const inside = [x.items, x.tasks, x.children].find(Array.isArray);
          if (inside) {
            // A group: its name, then its rows.
            const name = get(['title', 'label', 'name', 'time', 'text']);
            return [name === undefined ? null : h('li', { class: 'part' }, rich(name)), api.spread(inside, s.scope, s.path).map(function (k) { return row(Object.assign({ ready: s.ready }, k)); })];
          }
          const time = get(['time', 'when', 'date', 'day']);
          const head = get(['title', 'label', 'name', 'task', 'item']);
          const more = get(['text', 'description', 'note', 'detail', 'details']);
          const title = head === undefined ? more : head;
          if (title === undefined || typeof title === 'object') return null;
          const place = total;
          total += 1;
          const mine = byPlace ? place : x.value !== undefined ? get(['value']) : show(title);
          const equal = function (y) { return String(y) === String(mine); };
          const state = ['done', 'checked'].find(function (k) { return typeof x[k] === 'boolean'; });
          const key = s.ready ? path + '.' + show(title) : s.path;
          // Each row may have its own place in the state: "bind": "item.done", or items kept there.
          const at = own ? null
            : x.bind ? api.binding({ bind: x.bind, do: x.do || n.do }, s.scope, s.path)
              : s.ready && state && /^[A-Za-z_][\w.]*$/.test(from) && s.at !== undefined ? api.binding({ bind: from + '[' + s.at + '].' + state, do: n.do }, scope, path)
                : api.binding({ do: x.do || n.do || n.onChange }, s.scope, key, false);
          const first = pick(x, ['done', 'checked'], s.scope, s.ready);
          const on = own ? chosen.some(equal) : !x.bind && !(key in api.local) && first !== undefined ? api.test(first, s.scope) : Boolean(at.get());
          if (on) ticked += 1;
          const tick = function (e) {
            const now = e.target.checked;
            if (own) own.set(now ? chosen.concat([mine]) : chosen.filter(function (y) { return !equal(y); }));
            else at.set(now);
          };
          const plain = time === undefined && (head === undefined || more === undefined);
          return h('li', { class: on ? 'done' : '' }, h('label', {}, [
            h('span', { class: 'ui-todo-mark' }, [
              h('input', { type: 'checkbox', checked: on, on: { change: tick } }),
              svg('svg', { viewBox: '0 0 22 22', fill: 'none', stroke: '#131314', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: 'M6.5 11.5l3 3 6-6.5' }))
            ]),
            h('span', { class: 'ui-todo-body' }, [
              time === undefined ? null : h('small', {}, rich(time)),
              plain ? h('span', {}, rich(title)) : h('strong', {}, rich(title)),
              head !== undefined && more !== undefined ? h('div', { class: 'ui-text' }, api.blocks(more)) : null
            ])
          ]));
        };
        const rows = entries(src, scope, path).map(row);
        const title = pick(n, ['title', 'label', 'name'], scope);
        if (!total && title === undefined) return null;
        return h('section', { class: 'ui-todo ui-wide', 'aria-label': title === undefined ? undefined : show(title) }, [
          h('div', { class: 'ui-todo-head' }, [title === undefined ? null : h('h3', { class: 'ui-h' }, rich(title)), h('span', {}, ticked + ' / ' + total)]),
          h('ul', {}, rows)
        ]);
      },
      // {photos: ["Cannon Beach", …], tags: ["10 days"]}: real photos, found by name, in one frame.
      mosaic: function (n, scope, path) {
        const src = [n.photos, n.images, n.items, n.places, n.queries, n.children, n.query].find(function (x) { return x !== undefined && x !== null; });
        const photos = entries(src, scope, path).map(function (s) {
          const x = isObj(s.node) ? s.node : { query: s.node };
          const query = pick(x, ['query', 'photo', 'name', 'title', 'place', 'label', 'alt', 'caption'], s.scope, s.ready);
          const alt = pick(x, ['alt', 'caption', 'title', 'label', 'name'], s.scope, s.ready);
          const url = String(pick(x, ['url', 'src'], s.scope, s.ready) || '');
          return { query: /^https?:/.test(show(query)) ? show(alt) : show(query), alt: show(alt === undefined ? query : alt), url: /^data:image\//.test(url) ? url : undefined };
        }).filter(function (p) { return p.query || p.url; }).slice(0, 9);
        const words = entries(n.tags || n.pills || n.badges || [], scope, path + '.t').map(function (s) { return isObj(s.node) ? pick(s.node, ['text', 'label', 'title', 'name'], s.scope, s.ready) : s.ready ? s.node : val(s.node, s.scope); }).filter(function (t) { return t !== undefined && t !== ''; });
        const text = pick(n, ['text', 'description'], scope);
        if (!photos.length && !words.length && text === undefined && !n.title) return null;
        return h('div', { class: 'ui-col ui-wide' }, [
          api.heading(n, scope), photos.length ? part('mosaic', { photos: photos }, api.media.mosaic) : null, tags(words),
          text === undefined ? null : h('div', { class: 'ui-text' }, api.blocks(text))
        ]);
      },
      // {title, parts: [{name, text, shapes, move: [x, y]}], text, all}: a drawing, one part at a time.
      explore: function (n, scope, path) {
        const w = Math.abs(Number(val(n.width, scope))) || 400;
        const t = Math.abs(Number(val(n.height, scope))) || 200;
        const parts = entries(n.parts || n.items || n.children || [], scope, path).filter(function (s) { return isObj(s.node); }).map(function (s, i) {
          const x = s.node;
          const list = [x.shapes, x.paths, x.items, x.children, x.shape].find(function (y) { return y && typeof y === 'object'; }) || (x.d ? [{ type: 'path', d: x.d }] : typeof x.path === 'string' ? [x.path] : []);
          const by = [x.move, x.offset, x.explode].find(function (y) { return y !== undefined && y !== null; });
          return {
            name: show(pick(x, ['name', 'title', 'label'], s.scope, s.ready)) || String(i + 1), text: pick(x, ['text', 'description', 'note'], s.scope, s.ready), scope: s.scope, path: s.path,
            shapes: listOf(list).map(function (y) { return typeof y === 'string' ? { type: 'path', d: y } : y; }), move: shift(by === undefined ? null : val(by, s.scope)), color: color(val(x.color, s.scope))
          };
        });
        if (!parts.length) return null;
        const at = api.binding({ bind: n.bind, do: n.do || n.onChange }, scope, path + '.part', null);
        const now = parts.findIndex(function (p) { return p.name === show(at.get()); });
        const choose = function (i) { at.set(i < 0 || i === now ? null : parts[i].name); };
        const moves = parts.some(function (p) { return p.move[0] || p.move[1]; });
        const key = path + '.apart';
        const apart = moves ? Math.max(0, Math.min(1, Number(key in api.local ? api.local[key] : val(n.apart, scope)) || 0)) : 0;
        const title = pick(n, ['title', 'label'], scope);
        const about = now >= 0 ? parts[now].text : pick(n, ['text', 'description'], scope);
        const pill = function (label, i) { return h('button', { type: 'button', class: 'ui-tag', 'aria-pressed': String(i === now), on: { click: function () { if (i !== now) choose(i); } } }, rich(label)); };
        const fit = part('fit', { moves: parts.map(function (p) { return p.move; }), shapes: parts.map(function (p) { return p.shapes; }) }, fitDrawing);
        fit.props = { hidden: true };
        return h('div', { class: 'ui-explore ui-wide' }, [
          title === undefined ? null : h('h3', { class: 'ui-h' }, rich(title)),
          h('div', { class: 'ui-explore-canvas' }, [
            svg('svg', { viewBox: '0 0 ' + w + ' ' + t, role: 'img', 'aria-label': (title === undefined ? '' : show(title) + ': ') + parts.map(function (p) { return p.name; }).join(', '), on: { click: function (e) { choose(partAt(e)); } } }, parts.map(function (p, i) {
              return svg('g', { 'data-part': i, opacity: now < 0 || now === i ? 1 : 0.25, transform: 'translate(' + p.move[0] * apart + ' ' + p.move[1] * apart + ')' }, drawing(p.shapes, p.scope, p.path, p.color || '#c4c7c5'));
            })),
            fit
          ]),
          moves ? h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: apart, 'aria-label': show(val(n.slider, scope)) || 'Pull the parts apart', on: { input: function (e) { api.local[key] = Number(e.target.value); api.changed(); } } }) : null,
          h('div', { class: 'ui-tags' }, [pill(show(val(n.all, scope)) || 'All', -1), parts.map(function (p, i) { return pill(p.name, i); })]),
          h('div', { class: 'ui-explore-say', 'aria-live': 'polite' }, [now >= 0 ? h('strong', {}, rich(parts[now].name)) : null, about === undefined ? null : h('div', { class: 'ui-text' }, api.blocks(about))])
        ]);
      },
      popover: function (n, scope, path) {
        const on = Boolean(api.local[path]);
        return h('span', { class: 'ui-pop' }, [
          h('button', { type: 'button', 'aria-expanded': String(on), on: { click: function () { api.local[path] = !on; api.changed(); } } }, rich(val(n.label || n.trigger || n.title || 'More', scope))),
          on ? h('div', { class: 'ui-pop-panel' }, [n.text ? h('div', { class: 'ui-text' }, api.blocks(val(n.text, scope))) : null, api.kids(n, scope, path)]) : null
        ]);
      },
      html: function (n, scope, path) {
        const at = n.bind ? api.binding(n, scope, path) : null;
        const v = part('html', { code: String(n.code || n.html || ''), data: val(n.data, scope) || {}, height: Math.min(1600, Number(n.height) || 0), title: show(val(n.label || n.title, scope)) }, page);
        v.ready = function (el) { el.giuSend = at ? function (x) { at.set(x); } : null; };
        return v;
      },
      form: function (n, scope, path) {
        const before = form;
        const mine = (form = { tried: Boolean(api.local[path + '.tried']), errors: 0 });
        let kids;
        try { kids = api.kids(n, scope, path); } finally { form = before; }
        return h('form', {
          class: 'ui-col ui-form ui-wide', novalidate: true,
          on: {
            submit: function (e) {
              e.preventDefault();
              if (mine.errors) {
                api.local[path + '.tried'] = true;
                api.changed();
                return;
              }
              delete api.local[path + '.tried'];
              api.run(n.do || n.onSubmit, scope);
            }
          }
        }, [api.heading(n, scope), n.text ? h('div', { class: 'ui-text' }, api.blocks(val(n.text, scope))) : null, kids, h('button', { type: 'submit', class: 'ui-btn main' }, show(val(typeof n.submit === 'string' ? n.submit : 'Done', scope)))]);
      },
      code: function (n) {
        const src = n.code !== undefined ? n.code : n.text;
        const text = src && typeof src === 'object' ? JSON.stringify(src, null, 2) : src === null || src === undefined ? '' : String(src);
        return h('div', { class: 'ui-codebox ui-wide' }, [h('pre', { class: 'ui-code' }, text), h('button', { type: 'button', class: 'ui-btn', on: { click: function () { api.copy(text); } } }, 'Copy')]);
      },
      video: function (n, scope) {
        const url = String(val(n.url || n.id, scope) || '');
        const id = (/^[\w-]{11}$/.exec(url) || [])[0] || (/^https:\/\/(?:www\.|m\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/.exec(url) || [])[1] || '';
        const title = show(val(n.title || n.query, scope)) || 'Video';
        return part('video', { id: id, title: title }, function (el, d) {
          const search = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(d.title);
          const link = function (className, href) {
            const a = document.createElement('a');
            a.className = className;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.href = href;
            return a;
          };
          const write = function (found) {
            el.textContent = '';
            // Gemini often invents video addresses: only one YouTube confirms is linked.
            const url = found ? 'https://www.youtube.com/watch?v=' + d.id : search;
            const card = document.createElement('div');
            card.className = 'ui-video';
            const ask = !found && d.id && api.media.online && !api.media.allowed();
            const pic = ask ? document.createElement('button') : link('', url);
            pic.className = 'ui-video-pic';
            if (ask) {
              pic.type = 'button';
              pic.textContent = 'Load preview';
              pic.title = 'Load preview from YouTube';
              pic.addEventListener('click', api.media.allow);
            } else {
              // The title beside it is the same link.
              pic.tabIndex = -1;
              pic.setAttribute('aria-hidden', 'true');
              if (found) {
                const img = document.createElement('img');
                img.src = found.url;
                img.alt = '';
                pic.appendChild(img);
              }
              const play = document.createElement('i');
              if (!found) play.className = 'bare';
              play.textContent = '▶\uFE0E';
              pic.appendChild(play);
            }
            card.appendChild(pic);
            const text = link('ui-video-text', url);
            const b = document.createElement('b');
            b.textContent = found ? found.title : d.title;
            const small = document.createElement('small');
            small.textContent = found ? found.author + ' · opens on YouTube' : 'Search on YouTube';
            text.appendChild(b);
            text.appendChild(small);
            card.appendChild(text);
            el.appendChild(card);
          };
          write(null);
          if (d.id) {
            api.media.whenAllowed(function () {
              window.giuLookup('video', d.id).then(function (got) {
                if (got && String(got.url).indexOf('data:image/') === 0 && el.giuKey === JSON.stringify(d)) write(got);
              });
            });
          }
        });
      },

      chess: function (n, scope, path) {
        const at = api.binding(Object.assign({}, n, { bind: n.bind || (typeof n.moves === 'string' && /^\w+$/.test(n.moves) ? n.moves : '') }), scope, path, n.moves || []);
        const mode = ['view', 'free', 'computer', 'line'].indexOf(val(n.mode, scope));
        const fen = val(n.fen, scope);
        const v = part('chess', {
          moves: movesOf(at.get()), fen: fen ? String(fen) : null, mode: ['view', 'free', 'computer', 'line'][Math.max(0, mode)], side: val(n.side, scope), level: val(n.level, scope),
          line: movesOf(data(n.line, scope)), arrows: movesOf(data(n.arrows, scope)), highlights: names(data(n.highlights, scope)).map(function (x) { return x.toLowerCase(); })
        }, board);
        v.ready = function (el) { el.giuPlay = function (moves) { at.set(moves); }; };
        return v;
      },
      movelist: function (n, scope) {
        const at = chess().replay(movesOf(data(n.moves, scope)), val(n.fen, scope));
        const skip = chess().newGame(val(n.fen, scope)).turn() === 'b' ? 1 : 0;
        const cells = (skip ? ['…'] : []).concat(at.san);
        const rows = [];
        for (let i = 0; i < cells.length; i += 2) rows.push(h('span', {}, [h('i', {}, i / 2 + 1 + '.'), i === cells.length - 1 ? h('b', {}, cells[i]) : cells[i], ' ', cells[i + 1] ? (i + 1 === cells.length - 1 ? h('b', {}, cells[i + 1]) : cells[i + 1]) : '']));
        return h('div', { class: 'ch-moves ui-wide' }, rows.length ? rows : 'No moves yet');
      },
      evalbar: function (n, scope) {
        const v = n.value !== undefined ? api.num(data(n.value, scope)) || 0 : functions.score(data(n.moves, scope), val(n.fen, scope));
        const mate = Math.abs(v) >= 99;
        const text = mate ? (v > 0 ? 'White mates' : 'Black mates') : (v > 0 ? '+' : '') + v.toFixed(1);
        return h('div', { class: 'ui-wide', role: 'img', 'aria-label': 'Evaluation ' + text }, [
          h('div', { class: 'ui-field-top ui-text muted' }, [h('span', {}, show(val(n.label, scope)) || 'Evaluation'), h('b', {}, text)]),
          h('div', { class: 'ch-eval' }, h('i', { style: { width: (mate ? (v > 0 ? 100 : 0) : 50 + 50 * Math.tanh(v / 4)) + '%' } }))
        ]);
      },
      chesssummary: function (n, scope) {
        const X = chess();
        const at = X.replay(movesOf(data(n.moves, scope)), val(n.fen, scope));
        const info = X.positionInfo(at.san, val(n.fen, scope));
        const o = X.openingChecks(at.game, at.played, n.side === 'black' ? 'b' : 'w');
        const diff = info.material.diff;
        return h('div', { class: 'ui-card' }, [
          h('div', { class: 'ui-text' }, [h('strong', {}, info.status), ' · ', diff ? (diff > 0 ? 'White' : 'Black') + ' +' + Math.abs(diff) : 'material even']),
          checks([
            { ok: o.developed >= 3 || o.moves < 4, label: 'Development', detail: o.developed + ' of 4 minor pieces out' },
            { ok: o.castled || (o.moves < 8 && o.canCastle), label: 'King safety', detail: o.castled ? 'Castled' : o.canCastle ? 'Can still castle' : 'Lost castling rights' },
            { ok: o.centerPawns.length > 0 || o.moves < 2, label: 'Center', detail: o.centerPawns.length ? 'Pawns on ' + o.centerPawns.join(', ') : 'No center pawns' },
            { ok: o.earlyQueenMoves < 2, label: 'Queen', detail: o.earlyQueenMoves < 2 ? 'Not overused' : 'Moved ' + o.earlyQueenMoves + ' times early' }
          ])
        ]);
      },
      chesspiece: function (n, scope) {
        const p = chess().parsePiece(show(val(n.piece || n.name, scope)));
        return p ? h('span', { class: 'ch-piece ' + p.color, style: { 'font-size': '26px' }, role: 'img', 'aria-label': PIECE[p.type] }, GLYPH[p.type]) : null;
      }
    };

    // ---------- functions for expressions ----------

    const memo = new Map();
    const once = function (key, make) {
      if (!memo.has(key)) {
        if (memo.size > 200) memo.clear();
        memo.set(key, make());
      }
      return memo.get(key);
    };
    const functions = {};
    if (chess()) {
      Object.assign(functions, {
        bestmove: function (moves, fen) { return once('b' + JSON.stringify([moves, fen]), function () { return chess().bestMove(movesOf(moves), fen); }); },
        score: function (moves, fen) { return once('s' + JSON.stringify([moves, fen]), function () { return chess().score(movesOf(moves), fen); }); },
        position: function (moves, fen) { return chess().positionInfo(movesOf(moves), fen); },
        fen: function (moves, fen) { return chess().replay(movesOf(moves), fen).game.fen(); },
        legalmoves: function (moves, square) { return chess().replay(movesOf(moves)).game.moves(square ? { square: String(square) } : {}); },
        playmove: function (moves, move) {
          const at = chess().replay(movesOf(moves));
          const m = chess().tryMove(at.game, String(move));
          return m ? at.san.concat([m.san]) : at.san;
        }
      });
    }
    const aliases = {
      todo: 'checklist', todos: 'checklist', todolist: 'checklist', tasks: 'checklist', tasklist: 'checklist', checks: 'checklist', cookingtimeline: 'checklist',
      gallery: 'mosaic', hero: 'mosaic', photos: 'mosaic', collage: 'mosaic', photogrid: 'mosaic',
      exploded: 'explore', explodedview: 'explore', anatomy: 'explore', partsexplorer: 'explore', explorer: 'explore'
    };
    return { components: components, functions: functions, aliases: aliases, icon: icon, check: check };
  }

  Object.assign(T, { UI_PARTS_CSS, giuUiParts });
})(typeof globalThis !== 'undefined' ? globalThis : this);
