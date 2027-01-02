// The `giu` kit: standard elements for LLM-written `html` widgets, so they only have to write
// what is unique to them. Injected only when the code calls it (see usesKit).
//   giu.app({title, inputs, play, steps, compute})  everything below in one call, recomputed on input
//   giu.sliders / giu.kpis / giu.chart / giu.table / giu.cards / giu.scene / giu.steps (el, spec)
//   single elements; call again to update. Drawings (giu.scene) are in kit-scene.js.
(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }

  const CHART_JS =
    '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.6.1/dist/chart.umd.min.js" integrity="sha384-Emf5ZVIUiarAdhkgtqK+5/Z5qIvM6QoVrS+qAVtfyZVuD5lIHrac0me485+Antp0" crossorigin="anonymous"></script>';

  const KIT_CSS = `
  /* Plain elements look right without CSS; :where() lets any rule of the page win. */
  :where(button) { background: #282a2c; color: #e3e3e3; border: 1px solid #4a4d50; border-radius: 8px; padding: 7px 12px; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
  :where(button:hover:not(:disabled)) { border-color: #8b5cf6; }
  :where(button:disabled) { opacity: 0.4; cursor: default; }
  :where(button.main) { background: #8b5cf6; border-color: #8b5cf6; color: #ffffff; }
  :where(input[type='range']) { width: 100%; accent-color: #8b5cf6; }
  .giu-embedded .giu-app-title { display: none; }
  .giu-embedded .giu-app > div:has(> .giu-app-title:only-child) { display: none; }
  :where(input[type='number'], input[type='text'], select, textarea) { background: #1b1c1d; color: #e3e3e3; border: 1px solid #37393b; border-radius: 8px; padding: 6px 8px; font: inherit; }
  :where(h1, h2, h3) { font-size: 16px; font-weight: 600; color: #e3e3e3; margin: 0 0 8px; }
  :where(p) { margin: 0 0 8px; font-size: 13px; line-height: 1.5; color: #c4c7c5; }
  .giu-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .giu-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; }
  .giu-stack { display: flex; flex-direction: column; gap: 12px; }
  .giu-muted { font-size: 12px; color: #9aa0a6; }
  .giu-pill { display: inline-block; max-width: 100%; overflow-wrap: anywhere; font-size: 12px; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: #251e3e; color: #c4b5fd; }
  .giu-pill.good { background: #143d30; color: #34d399; }
  .giu-pill.bad { background: #4a1f28; color: #f87171; }
  .giu-pill.warn { background: #4a3812; color: #fbbf24; }
  .giu-pill.info { background: #1f3350; color: #93c5fd; }
  .giu-meter { margin-bottom: 14px; font-size: 13px; color: #9aa0a6; }
  .giu-meter:last-child { margin-bottom: 0; }
  .giu-meter > div { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 6px; }
  .giu-meter > div > * { min-width: 0; overflow-wrap: anywhere; }
  .giu-meter > div b { flex-shrink: 0; max-width: 60%; text-align: right; font-size: 14px; color: #e3e3e3; font-variant-numeric: tabular-nums; }
  .giu-meter > span { display: block; height: 8px; border-radius: 999px; background: #282a2c; overflow: hidden; }
  .giu-meter i { display: block; height: 100%; border-radius: 999px; background: #8b5cf6; }
  .giu-svg { display: block; width: 100%; height: auto; background: #1b1c1d; border: 1px solid #37393b; border-radius: 12px; }
  /* Only what the author left open: a CSS rule would beat fill="..." and font-size="...". */
  .giu-svg:not([font-size]) { font-size: 12px; }
  .giu-svg text:not([fill], [fill] *) { fill: #e3e3e3; }
  .giu-flow:not([fill]) { fill: none; }
  .giu-flow:not([stroke-dasharray]) { stroke-dasharray: 8 8; }
  .giu-flow { animation: giu-flow var(--speed, 0.8s) linear infinite; }
  @keyframes giu-flow { to { stroke-dashoffset: -16; } }
  @media (prefers-reduced-motion: reduce) { .giu-flow { animation: none; } }
  .giu-app { display: flex; flex-direction: column; gap: 18px; }
  .giu-title { font-size: 16px; font-weight: 600; color: #e3e3e3; margin: 0; }
  .giu-sub, .giu-note { font-size: 12px; color: #9aa0a6; margin: 3px 0 0; }
  .giu-card, .giu-kpi { background: transparent; border: 1px solid #37393b; border-radius: 12px; padding: 12px 16px; min-width: 0; }
  ${T.kpiPanelCss({ box: '.giu-kpis', cell: '.giu-kpi', label: '.giu-kpi-label', value: '.giu-kpi-value', sub: '.giu-kpi-sub', dot: '.giu-dot' })}
  .giu-inputs { border-top: 1px solid #37393b; padding-top: 16px; }
  /* Two columns at most; one left over takes the whole row. */
  .giu-sliders { display: grid; grid-template-columns: repeat(auto-fit, minmax(max(210px, 50% - 12px), 1fr)); gap: 16px 24px; align-items: center; }
  .giu-sliders > :last-child:nth-child(odd) { grid-column: 1 / -1; }
  .giu-slider { display: block; font-size: 13px; color: #c4c7c5; }
  .giu-slider-top { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
  .giu-slider-value { font-size: 14px; font-weight: 700; color: #e3e3e3; font-variant-numeric: tabular-nums; }
  .giu-slider input { width: 100%; margin: 6px 0 0; accent-color: #8b5cf6; }
  .giu-slider select { width: 100%; margin-top: 6px; background: #1b1c1d; color: #e3e3e3; border: 1px solid #37393b; border-radius: 8px; padding: 6px 8px; font: inherit; }
  .giu-toggle { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #c4c7c5; cursor: pointer; }
  .giu-toggle input { accent-color: #8b5cf6; margin: 0; }
  .giu-btn { background: #282a2c; color: #e3e3e3; border: 1px solid #4a4d50; border-radius: 8px; padding: 6px 12px; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
  .giu-btn:hover:not(:disabled) { border-color: #8b5cf6; }
  .giu-btn:disabled { opacity: 0.4; cursor: default; }
  .giu-btn.main { background: #8b5cf6; border-color: #8b5cf6; color: #ffffff; }
  .giu-play { display: flex; align-items: center; gap: 8px; }
  .giu-play input { flex: 1; min-width: 60px; accent-color: #8b5cf6; }
  .giu-play span { font-size: 14px; font-weight: 700; color: #e3e3e3; font-variant-numeric: tabular-nums; min-width: 60px; text-align: right; }
  ${T.splitPanelCss('.giu-cards', '.giu-card', { max: 3, two: 400, three: 500 })}
  .giu-card-title { font-size: 14px; font-weight: 600; color: #e3e3e3; margin-bottom: 4px; overflow-wrap: anywhere; }
  .giu-text { font-size: 13px; line-height: 1.5; color: #c4c7c5; overflow-wrap: anywhere; }
  .giu-text p { margin: 0 0 8px; }
  .giu-text p:last-child { margin-bottom: 0; }
  .giu-text ul { margin: 0 0 8px; padding-left: 18px; }
  .giu-text ul:last-child { margin-bottom: 0; }
  .giu-tabs { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 6px; }
  .giu-tab { display: flex; flex-direction: column; justify-content: flex-start; background: #1b1c1d; border: 1px solid #37393b; border-radius: 8px; min-height: 36px; padding: 8px 12px; text-align: left; cursor: pointer; font: inherit; min-width: 0; color: #9aa0a6; font-size: 12px; font-weight: 600; overflow-wrap: anywhere; }
  .giu-tab b { display: block; font-size: 12px; color: #9aa0a6; }
  .giu-tab.on { background: #251e3e; border-color: #8b5cf6; color: #e3e3e3; }
  .giu-tab.on b { color: #c4b5fd; }
  .giu-steps { display: flex; flex-direction: column; gap: 12px; }
  .giu-steps-nav { display: flex; justify-content: space-between; gap: 8px; }
  @media (max-width: 520px) { .giu-tab span { display: none; } .giu-tab { text-align: center; } }
  .giu-charts { display: flex; flex-direction: column; gap: 14px; }
  .giu-chart-title { font-size: 13px; font-weight: 600; color: #e3e3e3; margin: 0 0 8px; }
  .giu-chart-box { position: relative; width: 100%; min-width: 0; height: 280px; }
  .giu-chart-box.split { height: 190px; }
  .giu-table-wrap { overflow-x: auto; border: 1px solid #37393b; border-radius: 12px; }
  .giu-table { width: 100%; border-collapse: collapse; font-size: 13px; }
  .giu-table th { color: #9aa0a6; font-weight: 600; text-align: left; padding: 8px 12px; border-bottom: 1px solid #37393b; }
  .giu-table td { padding: 7px 12px; border-bottom: 1px solid #282a2c; color: #e3e3e3; }
  .giu-table tr:last-child td { border-bottom: 0; }`;

  // Runs inside the widget: embedded as source, so it uses only its arguments and globals.
  function giuKit(window, document, unitOfLabel, groupByUnit, hoverLine, hoverMode, draw) {
    const PALETTE = ['#8b5cf6', '#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#60a5fa'];
    // Colours the used part of a slider (--giu-fill, see RANGE_CSS in a11y.js), the page's own too.
    function fillRange(el) {
      const min = Number(el.min || 0);
      const max = Number(el.max || 100);
      if (el.style.setProperty) el.style.setProperty('--giu-fill', (max > min ? ((el.value - min) / (max - min)) * 100 : 0) + '%');
    }
    if (document.addEventListener) {
      document.addEventListener('input', function (e) { if (e.target.type === 'range') fillRange(e.target); }, true);
      document.addEventListener('DOMContentLoaded', function () { Array.prototype.forEach.call(document.querySelectorAll('input[type="range"]'), fillRange); });
    }
    const COLORS = { green: '#34d399', red: '#f87171', amber: '#fbbf24', yellow: '#fbbf24', blue: '#60a5fa', purple: '#8b5cf6', violet: '#8b5cf6', cyan: '#22d3ee', pink: '#f472b6', orange: '#fb923c', teal: '#2dd4bf', gray: '#9aa0a6', grey: '#9aa0a6', white: '#e3e3e3' };
    const charts = new WeakMap();

    function node(tag, className, text) {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (text !== undefined && text !== null && text !== '') el.textContent = String(text);
      return el;
    }

    // Accepts an element, a selector or a bare id.
    function target(el) {
      if (el && typeof el === 'object') return el;
      const name = String(el || '');
      const found = document.getElementById(name.replace(/^#/, '')) || (/^[#.[a-z]/i.test(name) ? document.querySelector(name) : null);
      if (!found) throw new Error('giu: no element matches "' + name + '"');
      return found;
    }

    function color(value) {
      return COLORS[String(value || '').toLowerCase()] || value || '';
    }

    function show(value) {
      return typeof value === 'number' && Number.isFinite(value)
        ? value.toLocaleString(undefined, { maximumFractionDigits: 2 })
        : value === undefined || value === null ? '' : typeof value === 'number' ? '–' : typeof value === 'object' ? JSON.stringify(value) : String(value);
    }

    // One store for what the widget remembers: a part never overwrites another's.
    let stored = null;
    function remember(patch) {
      const state = window.giuState;
      if (!state || !state.save) return;
      if (state.keep) return state.keep(patch);
      stored = Object.assign({}, stored || state.initial, patch);
      state.save(stored);
    }
    function remembered(name) {
      const state = window.giuState;
      return state && state.initial ? state.initial[name] : undefined;
    }

    // Paragraphs, "- " lists and **bold**, as text: never markup.
    function text(box, value) {
      box.textContent = '';
      box.classList.add('giu-text');
      const inline = function (el, line) {
        String(line).split(/\*\*(.+?)\*\*/).forEach(function (part, i) {
          if (part) el.appendChild(i % 2 ? node('strong', '', part) : document.createTextNode(part));
        });
        return el;
      };
      String(value || '').split(/\n\s*\n/).forEach(function (block) {
        const lines = block.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
        if (!lines.length) return;
        if (lines.every(function (l) { return /^[-•]\s/.test(l); })) {
          const list = node('ul');
          lines.forEach(function (l) { list.appendChild(inline(node('li'), l.replace(/^[-•]\s+/, ''))); });
          box.appendChild(list);
        } else {
          const p = node('p');
          lines.forEach(function (l, i) {
            if (i) p.appendChild(node('br'));
            inline(p, l);
          });
          box.appendChild(p);
        }
      });
    }

    // The given colour is a small dot before the text, never a stripe on the card.
    function dotted(el, value) {
      if (!value) return el;
      const dot = node('span', 'giu-dot');
      dot.style.background = color(value);
      const words = el.textContent;
      el.textContent = '';
      el.appendChild(dot);
      el.appendChild(document.createTextNode(words));
      return el;
    }

    // [{title, text, color}]
    function cards(el, list) {
      const box = target(el);
      box.textContent = '';
      box.classList.add('giu-cards');
      (list || []).forEach(function (c) {
        const card = node('div', 'giu-card');
        if (c.title || c.color) card.appendChild(dotted(node('div', 'giu-card-title', c.title), c.color));
        const body = node('div');
        text(body, c.text);
        card.appendChild(body);
        box.appendChild(card);
      });
    }

    const scenes = [];
    if (window.addEventListener) {
      let timer = null;
      window.addEventListener('resize', function () {
        clearTimeout(timer);
        timer = setTimeout(function () { scenes.forEach(function (box) { if (box.clientWidth) box.giuAgain(); }); }, 120);
      });
    }

    // [{label, value, max, color, show}]: thin bars to compare quantities.
    function meters(el, list) {
      const box = target(el);
      box.textContent = '';
      (list || []).forEach(function (m) {
        const row = node('div', 'giu-meter');
        const top = node('div');
        top.appendChild(node('span', '', m.label));
        top.appendChild(node('b', '', m.show === undefined ? show(m.value) : m.show));
        const track = node('span');
        const bar = node('i');
        bar.style.width = Math.max(0, Math.min(100, (Number(m.value) / (Number(m.max) || 1)) * 100)) + '%';
        if (m.color) bar.style.background = color(m.color);
        track.appendChild(bar);
        row.appendChild(top);
        row.appendChild(track);
        box.appendChild(row);
      });
    }

    // Runs step(dt in seconds) on every frame; stops by itself in a hidden tab, or when step
    // returns false.
    function loop(step, onChange) {
      let on = false;
      let before = 0;
      const set = function (next) {
        if (next === on) return;
        on = next;
        if (on) {
          before = 0;
          window.requestAnimationFrame(frame);
        }
        if (onChange) onChange(on);
      };
      const frame = function (now) {
        if (!on) return;
        const dt = before ? Math.min(0.1, (now - before) / 1000) : 0;
        before = now;
        if (step(dt) === false) {
          set(false);
          return;
        }
        window.requestAnimationFrame(frame);
      };
      if (document.addEventListener) {
        document.addEventListener('visibilitychange', function () { if (document.hidden) set(false); });
      }
      return {
        start: function () { set(true); },
        stop: function () { set(false); },
        toggle: function () { set(!on); },
        running: function () { return on; }
      };
    }

    // marker-end="url(#giu-arrow)" in the page's own SVG: an arrowhead in the line's colour.
    function arrowhead() {
      if (!document.createElementNS || !document.body || !document.body.insertBefore) return;
      const NS = 'http://www.w3.org/2000/svg';
      const make = function (tag, attrs, parent) {
        const el = document.createElementNS(NS, tag);
        Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
        parent.appendChild(el);
        return el;
      };
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('width', '0');
      svg.setAttribute('height', '0');
      svg.setAttribute('aria-hidden', 'true');
      svg.style.position = 'absolute';
      const marker = make('marker', { id: 'giu-arrow', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 12, markerHeight: 12, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' }, svg);
      make('path', { d: 'M0,0L10,5L0,10z', fill: 'context-stroke' }, marker);
      document.body.insertBefore(svg, document.body.firstChild);
    }
    if (document.body) arrowhead();
    else if (document.addEventListener && document.createElementNS) document.addEventListener('DOMContentLoaded', arrowhead);

    let pen = null;
    function measure(value, size) {
      if (!pen) {
        const canvas = document.createElement('canvas');
        pen = canvas.getContext ? canvas.getContext('2d') : {};
      }
      if (!pen.measureText) return String(value).length * size * 0.56;
      pen.font = '600 ' + size + 'px Inter, -apple-system, "Segoe UI", Roboto, sans-serif';
      return pen.measureText(value).width;
    }

    // A drawing: {shapes: [...], up}. `options` is for animations: still (no gliding) and bounds.
    function scene(el, spec, options) {
      const box = target(el);
      const full = Array.isArray(spec) ? { shapes: spec } : spec || {};
      const bounds = options && options.bounds;
      const tools = { measure: measure, color: color, wrap: draw.wrap, place: draw.place };
      const room = (box.clientWidth || 0) - 22;
      const last = box.giuFrame;
      let layout;
      if (bounds && last && last.bounds === bounds && Math.abs(last.room - room) < 24) {
        // Same animation: same scale, and a frame that only grows, or everything would shake.
        layout = draw.layout(full, bounds, Object.assign({ zoom: last.zoom }, tools));
        const v = layout.view;
        const x0 = Math.min(v[0], last.view[0]);
        const y0 = Math.min(v[1], last.view[1]);
        layout.view = [x0, y0, Math.max(v[0] + v[2], last.view[0] + last.view[2]) - x0, Math.max(v[1] + v[3], last.view[1] + last.view[3]) - y0];
        last.view = layout.view;
      } else {
        const fitted = draw.fit(full, bounds, tools, room);
        layout = fitted.layout;
        box.giuFrame = { bounds: bounds, room: room, zoom: fitted.zoom, view: layout.view };
      }
      draw.draw(document, box, layout, draw.plainMath, options);
      box.giuAgain = function () {
        if (Math.abs((box.clientWidth || 0) - 22 - box.giuFrame.room) >= 24) scene(box, full, options);
      };
      if (scenes.indexOf(box) === -1) scenes.push(box);
    }

    function kpis(el, list) {
      const box = target(el);
      box.textContent = '';
      box.classList.add('giu-kpis');
      (list || []).forEach(function (k) {
        const card = node('div', 'giu-kpi');
        // A `sub` that is only a unit belongs to the number.
        const unit = k.unit || (typeof k.value === 'number' && /^(?:[%°€$£]|°C|[mckµμnMG]?(?:m|g|s|W|V|A|J|N|Hz|Pa|bps|B)|kWh|km\/h|m\/s²?|min|h|L|ms|rad)$/.test(k.sub) ? k.sub : '');
        card.appendChild(dotted(node('div', 'giu-kpi-label', k.label), k.color));
        card.appendChild(node('div', 'giu-kpi-value', show(k.value) + (unit ? (/^[%°]$/.test(unit) ? '' : ' ') + unit : '')));
        if (k.sub && k.sub !== unit) card.appendChild(node('div', 'giu-kpi-sub', k.sub));
        box.appendChild(card);
      });
    }

    function table(el, spec) {
      const box = target(el);
      box.textContent = '';
      box.classList.add('giu-table-wrap');
      const tbl = node('table', 'giu-table');
      const head = node('tr');
      (spec.columns || []).forEach(function (c) { head.appendChild(node('th', '', c)); });
      const thead = node('thead');
      thead.appendChild(head);
      tbl.appendChild(thead);
      const body = node('tbody');
      (spec.rows || []).forEach(function (r) {
        const tr = node('tr');
        r.forEach(function (c) { tr.appendChild(node('td', '', show(c))); });
        body.appendChild(tr);
      });
      tbl.appendChild(body);
      box.appendChild(tbl);
    }

    // Draws the sliders once and calls onChange(values) now and on every change. Positions are
    // remembered with the widget's progress.
    function sliders(el, inputs, onChange) {
      const box = target(el);
      box.textContent = '';
      box.classList.add('giu-sliders');
      const saved = remembered('giuInputs') || {};
      const values = {};
      // sliders(...).set(id, value) moves a slider without calling onChange: for a running model.
      const setters = {};
      Object.defineProperty(values, 'set', { value: function (id, value) { if (setters[id]) setters[id](value); } });
      const changed = function () {
        remember({ giuInputs: Object.assign({}, values) });
        if (onChange) onChange(Object.assign({}, values));
      };
      (inputs || []).forEach(function (i) {
        if (i.type === 'toggle' || i.type === 'checkbox') {
          values[i.id] = Boolean(saved[i.id] === undefined ? i.value : saved[i.id]);
          const label = node('label', 'giu-toggle');
          const input = node('input');
          input.type = 'checkbox';
          input.checked = values[i.id];
          input.addEventListener('change', function () {
            values[i.id] = Boolean(input.checked);
            changed();
          });
          label.appendChild(input);
          label.appendChild(node('span', '', i.label || i.id));
          box.appendChild(label);
          return;
        }
        if (i.type === 'button') {
          values[i.id] = 0; // how many times it was pressed
          const button = node('button', 'giu-btn', i.label || i.id);
          button.type = 'button';
          button.addEventListener('click', function () {
            values[i.id] += 1;
            changed();
          });
          box.appendChild(button);
          return;
        }
        if (i.type === 'select' && Array.isArray(i.options) && i.options.length) {
          const options = i.options.map(function (o) { return o && typeof o === 'object' ? o : { value: o, label: o }; });
          const at = function (value) { return options.findIndex(function (o) { return o.value === value; }); };
          const picked = [saved[i.id], i.value].map(at).find(function (n) { return n !== -1; }) || 0;
          values[i.id] = options[picked].value;
          const label = node('label', 'giu-slider');
          label.appendChild(node('span', '', i.label || i.id));
          const select = node('select');
          options.forEach(function (o, n) {
            const option = node('option', '', o.label === undefined ? o.value : o.label);
            option.value = String(n);
            option.selected = n === picked;
            select.appendChild(option);
          });
          select.addEventListener('change', function () {
            values[i.id] = options[Number(select.value)].value;
            changed();
          });
          label.appendChild(select);
          box.appendChild(label);
          return;
        }
        const min = Number(i.min === undefined ? 0 : i.min);
        const max = Number(i.max === undefined ? 100 : i.max);
        const step = Number(i.step) > 0 ? Number(i.step) : (max - min) / 100 || 1;
        const start = typeof saved[i.id] === 'number' ? saved[i.id] : Number(i.value === undefined ? min : i.value);
        values[i.id] = Math.min(max, Math.max(min, start));

        const label = node('label', 'giu-slider');
        const top = node('span', 'giu-slider-top');
        top.appendChild(node('span', '', i.label || i.id));
        const out = node('span', 'giu-slider-value');
        top.appendChild(out);
        const input = node('input');
        input.type = 'range';
        input.min = min;
        input.max = max;
        input.step = step;
        input.value = values[i.id];
        const print = function () {
          fillRange(input);
          const unit = i.unit || '';
          const before = /^[€$£¥]$/.test(unit);
          out.textContent = (before ? unit : '') + show(values[i.id]) + (before || !unit ? '' : (unit === '%' ? '' : ' ') + unit);
        };
        setters[i.id] = function (value) {
          values[i.id] = Math.min(max, Math.max(min, Number(value)));
          input.value = values[i.id];
          print();
        };
        input.addEventListener('input', function () {
          values[i.id] = Number(input.value);
          print();
          changed();
        });
        print();
        label.appendChild(top);
        label.appendChild(input);
        box.appendChild(label);
      });
      if (onChange) onChange(Object.assign({}, values));
      return values;
    }

    function alpha(hex, a) {
      const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
      return m ? 'rgba(' + parseInt(m[1], 16) + ',' + parseInt(m[2], 16) + ',' + parseInt(m[3], 16) + ',' + a + ')' : hex;
    }

    // Between two numeric labels a marker falls in proportion: a moving time needs no exact label.
    function markerPixel(labels, at, pixel) {
      const index = labels.map(String).indexOf(String(at));
      if (index !== -1) return pixel(index);
      const value = Number(at);
      const numbers = labels.map(Number);
      for (let i = 1; i < numbers.length; i += 1) {
        const a = numbers[i - 1];
        const b = numbers[i];
        if (a < b && value >= a && value <= b) return pixel(i - 1) + ((value - a) / (b - a)) * (pixel(i) - pixel(i - 1));
      }
      return null;
    }

    // A dashed vertical line at one of the labels (spec.marker).
    const markerPlugin = {
      id: 'giuMarker',
      afterDatasetsDraw: function (chart) {
        const at = chart.giuMarker;
        const x = chart.scales && chart.scales.x;
        if (at === undefined || at === null || !x) return;
        const px = markerPixel(chart.data.labels, at, function (i) { return x.getPixelForValue(i); });
        if (px === null) return;
        const ctx = chart.ctx;
        ctx.save();
        ctx.strokeStyle = '#fbbf24';
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(px, chart.chartArea.top);
        ctx.lineTo(px, chart.chartArea.bottom);
        ctx.stroke();
        ctx.restore();
      }
    };

    // Same look and rules as the `chart` widget: one small chart per unit.
    function chart(el, spec) {
      const box = target(el);
      if (!window.Chart) {
        box.textContent = 'Chart unavailable (Chart.js did not load).';
        return;
      }
      const type = spec.type || 'line';
      const jsType = type === 'area' ? 'line' : type;
      const round = jsType === 'pie' || jsType === 'doughnut';
      const datasets = spec.datasets || [];
      const all = datasets.map(function (_, i) { return i; });
      const groups = jsType === 'bar' || jsType === 'line' ? groupByUnit(datasets, unitOfLabel) : [all];
      const styled = datasets.map(function (d, i) {
        // Chart.js names are what Gemini knows best.
        const given = d.color || d.borderColor;
        const c = color(typeof given === 'string' ? given : '') || PALETTE[i % PALETTE.length];
        return {
          label: draw && draw.text ? draw.text(d.label) : d.label,
          data: d.data,
          borderColor: round ? '#1b1c1d' : c,
          borderWidth: 2,
          backgroundColor: round
            ? d.data.map(function (_, k) { return PALETTE[k % PALETTE.length]; })
            : jsType === 'bar' ? alpha(c, 0.82) : alpha(c, 0.24),
          borderRadius: jsType === 'bar' ? 5 : 0,
          fill: type === 'area' || jsType === 'radar',
          tension: 0.3,
          pointRadius: (d.data || []).length > 24 ? 0 : 3
        };
      });

      const key = JSON.stringify([jsType, groups]);
      const old = charts.get(box);
      if (old && old.key === key) {
        old.title.textContent = spec.title || '';
        old.list.forEach(function (c, g) {
          c.data.labels = (spec.labels || []).map(function (l) { return draw && draw.text ? draw.text(l) : l; });
          c.data.datasets = groups[g].map(function (i) { return styled[i]; });
          c.giuMarker = spec.marker;
          c.update('none');
        });
        return;
      }
      if (old) old.list.forEach(function (c) { c.destroy(); });

      box.textContent = '';
      const title = node('div', 'giu-chart-title', draw && draw.text ? draw.text(spec.title) : spec.title);
      box.appendChild(title);
      const axis = { grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { color: '#9aa0a6', font: { size: 11 } } };
      // Long names are cut on the drawing; the box under the pointer has them whole.
      const short = function (text, max) { return draw && draw.short ? draw.short(text, max) : text; };
      const names = Object.assign({}, axis, { ticks: Object.assign({}, axis.ticks, { callback: function (v) { return short(this.getLabelForValue ? this.getLabelForValue(v) : v, 22); } }) });
      const list = groups.map(function (group) {
        const holder = node('div', 'giu-chart-box' + (groups.length > 1 ? ' split' : ''));
        const canvas = node('canvas');
        holder.appendChild(canvas);
        box.appendChild(holder);
        const c = new window.Chart(canvas, {
          type: jsType,
          data: { labels: (spec.labels || []).map(function (l) { return draw && draw.text ? draw.text(l) : l; }), datasets: group.map(function (i) { return styled[i]; }) },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            interaction: hoverMode(jsType),
            plugins: {
              legend: { display: round || styled.some(function (d) { return d.label; }), labels: { color: '#e3e3e3', boxWidth: 12, font: { size: 12 }, filter: function (item) { item.text = short(item.text, 40); return true; } } },
              tooltip: { backgroundColor: '#282a2c', borderColor: '#8b5cf6', borderWidth: 1, titleColor: '#e3e3e3', bodyColor: '#c4c7c5' }
            },
            scales: round ? {} : jsType === 'radar'
              ? { r: { grid: { color: 'rgba(255,255,255,0.12)' }, angleLines: { color: 'rgba(255,255,255,0.12)' }, pointLabels: { color: '#c4c7c5', callback: function (l) { return short(l, 22); } }, ticks: { color: '#9aa0a6', showLabelBackdrop: false } } }
              : { x: jsType === 'scatter' || jsType === 'bubble' ? axis : names, y: Object.assign({ beginAtZero: jsType === 'bar' }, axis) }
          },
          plugins: [markerPlugin, hoverLine()]
        });
        c.giuMarker = spec.marker;
        return c;
      });
      charts.set(box, { key: key, list: list, title: title });
      if (spec.marker !== undefined) list.forEach(function (c) { c.update('none'); });
    }

    const PARTS = ['kpis', 'view', 'scene', 'play', 'steps', 'cards', 'charts', 'inputs', 'table', 'note'];
    // The place of each part is fixed; it is shown only while there is something for it.
    function partsIn(wrap, names) {
      const parts = {};
      names.forEach(function (name) {
        const outer = node('div', { charts: 'giu-charts', inputs: 'giu-inputs', note: 'giu-note' }[name] || '');
        wrap.appendChild(outer);
        parts[name] = outer;
      });
      return parts;
    }
    function fill(parts, out, sceneOptions) {
      const list = out.charts || (out.chart ? [out.chart] : []);
      const showIf = function (name, on) { if (parts[name]) parts[name].style.display = on ? '' : 'none'; };
      showIf('kpis', out.kpis && out.kpis.length);
      if (out.kpis) kpis(parts.kpis, out.kpis);
      showIf('scene', out.scene);
      if (out.scene) scene(parts.scene, out.scene, sceneOptions);
      showIf('cards', out.cards && out.cards.length);
      if (out.cards) cards(parts.cards, out.cards);
      while (parts.charts.children.length > list.length) parts.charts.removeChild(parts.charts.lastChild);
      list.forEach(function (spec, i) {
        if (!parts.charts.children[i]) parts.charts.appendChild(node('div'));
        chart(parts.charts.children[i], spec);
      });
      showIf('charts', list.length);
      showIf('table', out.table);
      if (out.table) table(parts.table, out.table);
      if (parts.note) parts.note.textContent = out.note || '';
      if (parts.text) {
        showIf('text', out.text);
        text(parts.text, out.text);
      }
    }

    // A step bar with Back and Next. Each step: {title, text, scene, kpis, cards, chart, table}.
    function steps(el, list) {
      const box = target(el);
      let state = box.giuSteps;
      if (!state) {
        box.textContent = '';
        box.classList.add('giu-steps');
        state = { at: Number(remembered('giuStep')) || 0, bar: node('div', 'giu-tabs'), body: node('div', 'giu-steps'), nav: node('div', 'giu-steps-nav') };
        state.back = node('button', 'giu-btn', '←');
        state.next = node('button', 'giu-btn main', '→');
        state.back.title = 'Back';
        state.next.title = 'Next';
        const go = function (by) {
          state.at += by;
          remember({ giuStep: state.at });
          state.show();
        };
        [state.back, state.next].forEach(function (b, i) {
          b.type = 'button';
          b.addEventListener('click', function () { go(i ? 1 : -1); });
          state.nav.appendChild(b);
        });
        [state.bar, state.body, state.nav].forEach(function (part) { box.appendChild(part); });
        // Each step keeps its own place, so a chart or a drawing is never reused for another.
        state.panels = [];
        box.giuSteps = state;
      }
      state.list = list || [];
      state.show = function () {
        const last = state.list.length - 1;
        state.at = Math.max(0, Math.min(last, state.at));
        state.bar.textContent = '';
        state.list.forEach(function (s, i) {
          const tab = node('button', 'giu-tab' + (i === state.at ? ' on' : ''));
          tab.type = 'button';
          tab.title = s.title || '';
          tab.appendChild(node('b', '', i + 1));
          tab.appendChild(node('span', '', s.short || s.title));
          tab.addEventListener('click', function () {
            state.at = i;
            remember({ giuStep: i });
            state.show();
          });
          state.bar.appendChild(tab);
        });
        state.list.forEach(function (s, i) {
          if (!state.panels[i]) {
            const panel = node('div', 'giu-steps');
            state.body.appendChild(panel);
            const head = node('h3', 'giu-title');
            panel.appendChild(head);
            state.panels[i] = { panel: panel, head: head, parts: partsIn(panel, ['scene', 'kpis', 'cards', 'charts', 'table', 'text']) };
          }
        });
        state.panels.forEach(function (p, i) { p.panel.style.display = i === state.at ? '' : 'none'; });
        const step = state.list[state.at];
        if (step) {
          state.panels[state.at].head.textContent = step.title || '';
          fill(state.panels[state.at].parts, step);
        }
        state.back.disabled = state.at <= 0;
        state.next.disabled = state.at >= last;
      };
      state.show();
    }

    // Play, pause, restart and a time slider; onTime(t, running) on every change.
    function player(box, spec, onTime) {
      const from = Number(spec.from) || 0;
      const to = Number(spec.to) > from ? Number(spec.to) : from + 5;
      const speed = Number(spec.speed) > 0 ? Number(spec.speed) : 1;
      let t = from;
      let running = false;
      let before = 0;
      box.classList.add('giu-play');
      const toggle = node('button', 'giu-btn main', '▶');
      const again = node('button', 'giu-btn', '↺');
      const range = node('input');
      const out = node('span');
      toggle.type = again.type = 'button';
      toggle.title = 'Play / pause';
      again.title = 'Restart';
      range.type = 'range';
      range.setAttribute('aria-label', spec.label || spec.id || 'Time');
      range.min = from;
      range.max = to;
      range.step = (to - from) / 400;
      const tell = function () {
        range.value = t;
        fillRange(range);
        toggle.textContent = running ? '❚❚' : '▶';
        out.textContent = (Math.round(t * 100) / 100).toFixed(2) + (spec.unit ? ' ' + spec.unit : '');
        onTime(t, running);
      };
      const frame = function (now) {
        if (!running) return;
        // A long pause between frames (a hidden tab) doesn't jump ahead.
        t += Math.min(0.1, (now - before) / 1000) * speed;
        before = now;
        if (t >= to) {
          t = spec.loop ? from + ((t - from) % (to - from)) : to;
          running = Boolean(spec.loop);
        }
        tell();
        window.requestAnimationFrame(frame);
      };
      const run = function (on) {
        if (on && t >= to) t = from;
        if (on === running) return;
        running = on;
        if (on) {
          before = window.performance ? window.performance.now() : 0;
          window.requestAnimationFrame(frame);
        }
        tell();
      };
      toggle.addEventListener('click', function () { run(!running); });
      again.addEventListener('click', function () {
        run(false);
        t = from;
        tell();
      });
      range.addEventListener('input', function () {
        running = false;
        t = Number(range.value);
        tell();
      });
      if (document.addEventListener) {
        document.addEventListener('visibilitychange', function () { if (document.hidden) run(false); });
      }
      [toggle, again, range, out].forEach(function (el) { box.appendChild(el); });
      tell();
      const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (spec.auto && !calm) run(true);
      return { from: from, to: to };
    }

    // compute(values) returns any of { kpis, scene, steps, cards, chart, charts, table, note }.
    function app(options) {
      // Called from <head>: the body isn't there yet.
      if (!document.body) {
        document.addEventListener('DOMContentLoaded', function () { app(options); });
        return;
      }
      const host = options.target ? target(options.target) : document.body;
      const wrap = node('div', 'giu-app');
      if (options.title) {
        const head = node('div');
        head.appendChild(node('h2', 'giu-title giu-app-title', options.title));
        if (options.subtitle) head.appendChild(node('p', 'giu-sub', options.subtitle));
        wrap.appendChild(head);
      }
      const parts = partsIn(wrap, PARTS);
      host.appendChild(wrap);
      // The page's own CSS may reset the body padding: never touch the widget's edge.
      if (wrap.getBoundingClientRect().left < 10) wrap.style.padding = '14px';

      const play = options.play && typeof options.play === 'object' ? options.play : null;
      const time = play ? play.id || 't' : '';
      let values = {};
      let running = false;
      let frame = null; // what the drawing covers over the whole animation
      const result = function (v) { return options.compute ? options.compute(v) || {} : options; };

      function cover() {
        frame = null;
        if (!play || !draw) return;
        const from = Number(play.from) || 0;
        const to = Number(play.to) > from ? Number(play.to) : from + 5;
        for (let i = 0; i <= 24; i += 1) {
          const moment = {};
          moment[time] = from + ((to - from) * i) / 24;
          const out = result(Object.assign({}, values, moment)).scene;
          if (out) frame = draw.bounds(Array.isArray(out) ? { shapes: out } : out, frame);
        }
      }
      function redraw() {
        const out = result(Object.assign({}, values));
        // The page's own drawing, with the kit's controls around it.
        parts.view.style.display = options.view ? '' : 'none';
        if (options.view) options.view(parts.view, Object.assign({}, values));
        fill(parts, out, { still: running, bounds: frame });
        const list = out.steps || options.steps;
        parts.steps.style.display = list ? '' : 'none';
        if (list) steps(parts.steps, typeof list === 'function' ? list(values) : list);
      }

      if (options.inputs && options.inputs.length) {
        const grid = node('div');
        parts.inputs.appendChild(grid);
        let ready = !play;
        sliders(grid, options.inputs, function (v) {
          values = Object.assign({}, values, v);
          if (!ready) return; // the player draws first
          cover();
          redraw();
        });
        ready = true;
      } else {
        parts.inputs.style.display = 'none';
      }
      if (play) {
        values[time] = Number(play.from) || 0;
        cover();
        player(parts.play, play, function (t, on) {
          values[time] = t;
          running = on;
          redraw();
        });
      } else {
        parts.play.style.display = 'none';
        if (!(options.inputs && options.inputs.length)) redraw();
      }
    }

    return { markerPixel: markerPixel, app: app, cards: cards, chart: chart, kpis: kpis, loop: loop, meters: meters, scene: scene, sliders: sliders, steps: steps, table: table };
  }

  function usesKit(code) {
    const P = root.GeminiInlineUIProtocol;
    // A page of its own that only borrows the classes gets them too.
    return Boolean(P && P.KIT_CALL_RE.test(String(code || ''))) || /class=["'][^"']*\bgiu-[a-z]/.test(String(code || ''));
  }

  // `options.chart: false` leaves out Chart.js, for our own pages that have no chart.
  function kitHead(options) {
    return `<style>${T.BASE_DARK_CSS} body { padding: 14px; } ${KIT_CSS} ${T.RANGE_CSS} ${T.SCENE_CSS}</style>
${options && options.chart === false ? '' : CHART_JS}
<script>
(function () {
${T.sceneSource()}
var plainMath = window.giuText.pieces, texToPlain = window.giuText.untex, mathToText = window.giuText.toPlain;
window.giu = (${giuKit.toString()})(window, document, ${T.unitOfLabel.toString()}, ${T.groupByUnit.toString()}, ${T.hoverLine.toString()}, ${T.hoverMode.toString()}, {
  text: mathToText, short: ${T.shortLabel.toString()}, layout: sceneLayout, fit: sceneFit, draw: sceneDraw, bounds: sceneBounds, wrap: graphWrap, place: graphPlaceLabels, plainMath: plainMath
});
})();
</script>`;
  }

  // Adds the kit to an LLM-written page. `insert` is runtimeShim.insertIntoFullDocument.
  function addKit(code, insert) {
    let html = String(code || '').trim();
    // Gemini often writes a doctype followed by just a script: that is still a fragment.
    if (/<(?:html|head|body)[\s>]/i.test(html)) {
      return insert(html, kitHead());
    }
    html = html.replace(/<!doctype[^>]*>/i, '').trim();
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${kitHead()}
</head>
<body${/position:\s*(?:absolute|fixed)|\d(?:vh|dvh)\b/i.test(html) ? '' : ' data-giu-fit'}>
${html}
</body>
</html>`;
  }

  T.giuKit = giuKit;
  T.usesKit = usesKit;
  T.addKit = addKit;
  T.kitHead = kitHead;
})(typeof globalThis !== 'undefined' ? globalThis : this);
