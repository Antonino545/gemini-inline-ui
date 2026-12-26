// Ready-made panels for `ui` widgets (ui.js): the layers of a system, label-and-value rows, a total
// split into parts and options side by side. `giuUiBlocks(api)` returns { components, aliases }.
(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }

  const UI_BLOCKS_CSS = `
  .ui-block { border: 1px solid #37393b; border-radius: 12px; padding: 16px; min-width: 0; width: 100%; container-type: inline-size; }
  /* Inside a panel they are a part of it, without a box of their own. */
  :is(.ui-card, .ui-form, .ui-block) .ui-block { border: 0; border-radius: 0; padding: 0; }
  .ui-block-title { font-size: 16px; font-weight: 600; color: #e3e3e3; margin: 0; overflow-wrap: anywhere; }
  .ui-titled { display: flex; flex-direction: column; gap: 10px; min-width: 0; width: 100%; }

  /* Plain filled blocks on one axis, joined by a line: no frame around them, no tinted bands. */
  .ui-layers { border: 0; border-radius: 0; padding: 0; }
  .ui-layer { border-radius: 12px; min-width: 0; overflow: hidden; background: #1b1c1d; }
  .ui-layer.open { border-radius: 0; overflow: visible; background: transparent; }
  .ui-layer-face { display: flex; flex-direction: column; justify-content: center; position: relative; width: 100%; margin: 0; border: 0; border-radius: 12px; padding: 14px 16px; background: transparent; color: #e3e3e3; font: inherit; text-align: center; overflow-wrap: anywhere; }
  .ui-layer-face b { display: block; min-width: 0; font-size: 14px; font-weight: 600; line-height: 1.45; }
  .ui-layer-face b .ui-icon { margin-right: 8px; color: #9aa0a6; }
  .ui-layer-face span.say { display: block; min-width: 0; font-size: 13px; line-height: 1.5; color: #c4c7c5; margin-top: 2px; }
  button.ui-layer-face { cursor: pointer; padding-left: 32px; padding-right: 32px; outline-offset: -3px; }
  button.ui-layer-face:hover { background: rgba(127, 127, 127, 0.1); }
  button.ui-layer-face::after { content: ''; position: absolute; right: 14px; top: 50%; width: 6px; height: 6px; margin-top: -5px; border: solid #9aa0a6; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); }
  button.ui-layer-face[aria-expanded="true"]::after { margin-top: -1px; transform: rotate(225deg); }
  .ui-layer-more { font-size: 14px; line-height: 1.55; color: #c4c7c5; padding: 12px 16px 14px; overflow-wrap: anywhere; }
  .ui-layer-more p { margin: 0 0 6px; font-size: inherit; color: inherit; }
  .ui-layer-more > :last-child { margin-bottom: 0; }
  .ui-layer-more > strong { display: block; color: #e3e3e3; font-weight: 600; margin-bottom: 4px; }
  .ui-layer > .ui-layer-more { border-top: 1px solid #37393b; }
  .ui-layer-name { text-align: center; font-size: 13px; color: #9aa0a6; padding: 6px 12px 8px; }
  .ui-layer-grid { display: grid; gap: 8px; grid-auto-flow: dense; grid-template-columns: repeat(var(--tracks, 3), minmax(0, 1fr)); }
  .ui-layer-item { grid-column: auto / span var(--span, 1); display: flex; min-width: 0; }
  .ui-layer-grid > * { border-radius: 12px; background: #1b1c1d; }
  .ui-layer-grid > .ui-layer-more { grid-column: 1 / -1; }
  .ui-layer-grid.boxed > * { background: transparent; border: 1px solid #37393b; }
  /* The line touches both layers and stays in the middle, with or without words beside it. */
  .ui-layer-link { display: grid; grid-template-columns: minmax(0, 1fr) 9px minmax(0, 1fr); align-items: center; column-gap: 8px; min-height: 28px; }
  .ui-layer-way { grid-column: 2; align-self: stretch; position: relative; background: linear-gradient(#9aa0a6, #9aa0a6) center / 1px 100% no-repeat; }
  .ui-layer-way::before, .ui-layer-way::after { position: absolute; left: 1px; width: 6px; height: 6px; border: solid #9aa0a6; }
  .ui-layer-way:is(.down, .both)::after { content: ''; bottom: 2px; border-width: 0 1px 1px 0; transform: rotate(45deg); }
  .ui-layer-way:is(.up, .both)::before { content: ''; top: 2px; border-width: 1px 0 0 1px; transform: rotate(45deg); }
  /* Several parts above or below: a line for each, joined by a bar. */
  .ui-layer-fan { position: relative; height: 14px; }
  .ui-layer-fan.split { height: 18px; }
  .ui-layer-fan > .ui-layer-way { position: absolute; top: 0; bottom: 0; width: 9px; margin-left: -4.5px; }
  .ui-layer-fan > .bar { position: absolute; height: 1px; background: #9aa0a6; }
  .ui-layer-fan.merge > .bar { bottom: 0; }
  .ui-layer-fan.split > .bar { top: 0; }
  .ui-layer-fan + .ui-layer-link, .ui-layer-link.forks { min-height: 14px; }
  .ui-layer-join.slim { display: none; }
  .ui-layer-link small { font-size: 12px; line-height: 1.3; padding: 6px 0; color: #9aa0a6; overflow-wrap: anywhere; }
  .ui-layer-line { border: 0; border-top: 1px solid #37393b; margin: 16px 0; }
  @container (max-width: 460px) {
    .ui-layer-join.wide { display: none; }
    .ui-layer-join.slim { display: block; }
    .ui-layer-grid { --tracks: 2 !important; }
    .ui-layer-grid > .ui-layer-item { grid-column: auto / span 1; }
    .ui-layer-grid > .ui-layer-item.odd { grid-column: 1 / -1; }
  }

  .ui-rows-list { margin: 0; }
  .ui-block-title + .ui-rows-list { margin-top: 4px; }
  .ui-rows-row { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; padding: 12px 0; font-size: 14px; }
  .ui-rows-row + .ui-rows-row { border-top: 1px solid #37393b; }
  .ui-rows-list:first-child > .ui-rows-row:first-child { padding-top: 0; }
  .ui-rows-list:last-child > .ui-rows-row:last-child { padding-bottom: 0; }
  .ui-rows-row dt { color: #c4c7c5; min-width: 0; overflow-wrap: anywhere; }
  .ui-rows-row dt .ui-icon { color: #9aa0a6; margin-right: 10px; }
  .ui-rows-row dt small { display: block; font-size: 12px; color: #9aa0a6; margin-top: 2px; }
  .ui-rows-row dd { margin: 0; flex: 0 1 auto; max-width: 65%; text-align: right; font-weight: 600; color: #e3e3e3; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .ui-rows-row.total dt { color: #e3e3e3; font-weight: 600; }
  .ui-rows-row.total dd { font-size: 16px; font-weight: 700; }
  .ui-rows-row.total { border-top-color: #4a4d50; }
  .ui-rows-copy { margin-top: 14px; min-height: 36px; background: transparent; border-radius: 999px; padding: 7px 16px; }

  .ui-split-label { font-size: 13px; color: #c4c7c5; }
  .ui-split-value { font-size: 20px; font-weight: 700; line-height: 1.35; color: #e3e3e3; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .ui-split-text { font-size: 13px; color: #9aa0a6; }
  .ui-split-text p { margin: 0; font-size: inherit; color: inherit; }
  .ui-split-bar { display: flex; gap: 3px; height: 14px; border-radius: 4px; overflow: hidden; }
  .ui-split-bar.empty { background: #37393b; }
  .ui-split-bar > i { display: block; flex: 1 1 0; min-width: 3px; }
  * + .ui-split-bar { margin-top: 12px; }
  .ui-split-parts { list-style: none; margin: 10px 0 0; padding: 0; display: grid; grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr)); gap: 12px 16px; }
  .ui-split-parts.two { display: flex; justify-content: space-between; }
  .ui-split-parts > li { min-width: 0; font-size: 13px; color: #c4c7c5; overflow-wrap: anywhere; }
  .ui-split-parts.two > li + li { text-align: right; }
  .ui-split-parts > li > i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 7px; }
  .ui-split-parts b { display: block; font-size: 16px; font-weight: 600; color: #e3e3e3; margin-top: 2px; font-variant-numeric: tabular-nums; }
  .ui-split-parts b small { font-size: 12px; font-weight: 400; color: #9aa0a6; margin-left: 6px; }

  @container (max-width: 460px) { .ui-split-parts { --cols: 2 !important; } }

  .ui-compare { padding: 0; overflow: hidden; }
  .ui-compare-grid { display: grid; grid-template-columns: repeat(var(--cols, 2), minmax(0, 1fr)); margin: -1px 0 0 -1px; }
  .ui-option { display: grid; grid-row: span 6; grid-template-rows: subgrid; row-gap: 0; min-width: 0; padding: 16px; border: solid #37393b; border-width: 1px 0 0 1px; font-size: 14px; color: #c4c7c5; }
  .ui-option.best { background: rgba(52, 211, 153, 0.07); }
  .ui-option > div { min-width: 0; overflow-wrap: anywhere; }
  .ui-option-photo:not(:empty) { padding-bottom: 12px; }
  .ui-option-head .giu-pill { margin-top: 6px; }
  .ui-option-text { font-size: 13px; line-height: 1.5; padding-top: 6px; }
  .ui-option-text:empty { padding: 0; }
  .ui-option-text p { margin: 0 0 6px; font-size: inherit; color: inherit; }
  .ui-option-text p:last-child { margin-bottom: 0; }
  .ui-option-lists ul { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; font-size: 13px; line-height: 1.45; }
  .ui-option-lists li { display: flex; gap: 8px; }
  .ui-option-lists li > i { font-style: normal; font-weight: 700; flex: 0 0 13px; text-align: center; color: #9aa0a6; }
  .ui-option-lists .pro > i { color: #34d399; }
  .ui-option-lists .con > i { color: #f87171; }
  .ui-option-lists > .ui-block { margin-top: 12px; }
  .ui-option-lists > .ui-block .ui-rows-row { padding: 8px 0; font-size: 13px; }
  .ui-option-value:not(:empty) { align-self: end; margin-top: 14px; padding-top: 12px; border-top: 1px solid #37393b; }
  .ui-option-value small { display: block; font-size: 12px; color: #9aa0a6; }
  .ui-option-value b { font-size: 16px; font-weight: 700; color: #e3e3e3; font-variant-numeric: tabular-nums; }
  @container (max-width: 600px) { .ui-compare-grid.many { --cols: 2 !important; } }
  @container (max-width: 460px) { .ui-compare-grid, .ui-compare-grid.many { --cols: 1 !important; } }`;

  // Runs inside the widget: embedded as source, so it uses only its argument and globals.
  function giuUiBlocks(api) {
    const h = api.h;
    const val = api.val;
    const show = api.show;
    const rich = api.rich;
    const color = api.color;
    const local = api.local;
    const isObj = function (v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); };
    const set = function (v) { return v !== undefined && v !== null && v !== ''; };
    // The first of these props that is there: Gemini names the same thing in several ways.
    const pick = function (n, names) {
      const k = names.find(function (x) { return set(n[x]); });
      return k === undefined ? undefined : n[k];
    };
    const TITLE = ['title', 'label', 'name', 'heading'];
    const WORDS = ['text', 'description', 'subtitle', 'note', 'sub', 'caption'];
    const TEXT = WORDS.concat('value');
    const ITEMS = ['items', 'children', 'services', 'components', 'blocks', 'nodes', 'content'];
    const icon = function (n, scope) { return set(n.icon) ? api.icon(val(n.icon, scope)) : null; };
    const words = function (v, scope) { return rich(Array.isArray(v) ? v.map(function (x) { return show(val(x, scope)); }).join(' · ') : val(v, scope)); };
    const long = function (v, scope) {
      if (isObj(v)) return api.kids({ items: [v] }, scope, 'detail');
      return api.blocks(Array.isArray(v) ? v.map(function (x) { return '- ' + show(val(x, scope)); }).join('\n') : val(v, scope));
    };
    // The nodes of a list, a name of one in the state, or an object of {label: value}.
    function nodes(src, scope, path) {
      const ready = typeof src === 'string';
      let list = ready ? api.data(src, scope) : src;
      if (!set(list)) return [];
      if (isObj(list) && !list.each && !set(pick(list, TITLE))) {
        const map = list;
        list = Object.keys(map).map(function (k) { return isObj(map[k]) ? Object.assign({ label: k }, map[k]) : { label: k, value: map[k] }; });
      }
      return api.spread(list, scope, path).map(function (s) { return { node: s.node, scope: s.scope, path: s.path, ready: ready }; });
    }
    function title(n, scope) {
      return set(n.title) ? h('h3', { class: 'ui-block-title' }, rich(val(n.title, scope))) : null;
    }
    // Cents always have two digits: €32.50.
    const money = function (v) { return isFinite(v) && Math.round(v * 100) % 100 ? v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: v >= 10000 }) : show(v); };
    // A label and its value, from any of the shapes: {label, value}, [label, value], "label: value".
    function pair(s) {
      let n = s.node;
      if (typeof n === 'number') n = { value: n };
      else if (Array.isArray(n)) n = { label: n[0], value: n[1], note: n[2] };
      else if (!isObj(n)) {
        const m = /^([^:{}]+):\s+([\s\S]+)$/.exec(show(n));
        n = m ? { label: m[1], value: m[2] } : { label: n };
      }
      const label = pick(n, TITLE.concat(['key', 'text']));
      const NOTE = ['note', 'sub', 'description', 'hint', 'detail'];
      let raw = pick(n, ['value', 'amount', 'quantity', 'qty', 'number', 'percent'].concat(label === n.text ? [] : ['text']));
      // A label with only a description: that is its value.
      const alone = !set(raw) && !set(n.show);
      if (alone) raw = pick(n, NOTE);
      const value = s.ready ? raw : api.data(raw, s.scope);
      const unit = set(n.unit) ? show(val(n.unit, s.scope)) : '';
      let text = set(n.show) ? show(val(n.show, s.scope)) : show(value);
      if (!set(n.show) && unit && typeof value === 'number') text = /^[€$£¥]$/.test(unit) ? (value < 0 ? '-' : '') + unit + money(Math.abs(value)) : text + (/^[%°]$/.test(unit) ? '' : ' ') + unit;
      return { node: n, scope: s.scope, label: show(val(label, s.scope)), value: value, text: text, note: alone ? undefined : pick(n, NOTE), color: color(val(n.color, s.scope)) };
    }

    // How large a part is: a number, or one written as text ("$1,200", "2.5M"). Never negative.
    function sizeOf(v) {
      let x;
      if (typeof v === 'string') {
        const m = /-?\d[\d.,]*/.exec(v);
        if (!m) return 0;
        const digits = /^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(m[0]) ? m[0].replace(/,/g, '') : /^-?\d{1,3}(?:\.\d{3})+,\d+$/.test(m[0]) ? m[0].replace(/\./g, '').replace(',', '.') : m[0].replace(',', '.');
        const scale = /^\s*(k|M|million|bn|B|billion)\b/.exec(v.slice(m.index + m[0].length));
        x = parseFloat(digits) * (!scale ? 1 : scale[1] === 'k' ? 1e3 : /^[Mm]/.test(scale[1]) ? 1e6 : 1e9);
      } else x = api.num(v);
      return isFinite(x) && x > 0 ? x : 0;
    }

    // ---------- layers ----------

    const WAYS = { down: 'down', up: 'up', both: 'both', '↓': 'down', '↑': 'up', '↕': 'both', '->': 'down', '→': 'down', '<->': 'both', '↔': 'both' };
    const LAYER = /^(?:|layers?|band|tier|level|section|group|box|block|card|panel|row|grid|col|column|columns|item|service)$/;
    const typeOf = function (n) { return String((isObj(n) && (n.type || n.component)) || '').toLowerCase().replace(/[-_\s]/g, ''); };
    const dotOf = function (n, scope) {
      const tone = color(val(n.color, scope));
      return tone ? h('span', { class: 'ui-dot', 'aria-hidden': 'true', style: { background: tone } }) : null;
    };
    // Title and text, centred; a button when there is a longer text to open.
    function face(n, scope, open, id, toggle, text) {
      const name = pick(n, TITLE);
      const inside = [
        set(name) ? h('b', {}, [dotOf(n, scope), icon(n, scope), words(name, scope)]) : set(text) ? null : h('b', {}, 'Details'),
        set(text) ? h('span', { class: 'say' }, words(text, scope)) : null
      ];
      if (!set(n.detail)) return h('div', { class: 'ui-layer-face' }, inside);
      return h('button', { type: 'button', class: 'ui-layer-face', 'aria-expanded': String(open), 'aria-controls': id, on: { click: toggle } }, inside);
    }

    // The way from `above` parts to `below` parts: the lines meet, go down together and part again.
    function join(above, below, way, via, size) {
      const line = function (heads, at) { return h('span', { class: 'ui-layer-way ' + heads, style: at ? { left: at } : {} }); };
      // The middle of part i of k, with the 8px gaps of the grid.
      const mid = function (i, k) { return 'calc((100% + 8px) * ' + (i + 0.5) / k + ' - 4px)'; };
      const up = way === 'up' || way === 'both';
      const down = way !== 'up';
      const fan = function (k, kind, heads) {
        if (k < 2) return null;
        const edge = 'calc((100% + 8px) * ' + 0.5 / k + ' - 4.5px)';
        const lines = [];
        for (let i = 0; i < k; i++) lines.push(line(heads, mid(i, k)));
        return h('div', { class: 'ui-layer-fan ' + kind, 'aria-hidden': 'true' }, [h('span', { class: 'bar', style: { left: edge, right: edge } })].concat(lines));
      };
      const ends = up && above < 2 ? (down && below < 2 ? 'both' : 'up') : down && below < 2 ? 'down' : '';
      return h('div', { class: 'ui-layer-join ' + size }, [
        fan(above, 'merge', up ? 'up' : ''),
        h('div', { class: 'ui-layer-link' + (below > 1 ? ' forks' : '') }, [h('span', { class: 'ui-layer-way ' + ends, 'aria-hidden': 'true' }), via]),
        fan(below, 'split', down ? 'down' : '')
      ]);
    }

    // ---------- components ----------

    const components = {
      // The architecture of a system: bands and groups of parts, one above the other.
      layers: function (n, scope, path) {
        const list = nodes(pick(n, ['layers', 'items', 'children', 'rows', 'tiers', 'levels', 'content']), scope, path);
        if (!list.length) return null;
        // One detail is open at a time: its path, '' when the user closed it.
        function openable(x, inner, at, text) {
          const id = 'ui-more-' + at.replace(/[^\w-]/g, '-');
          const now = isOpen(at);
          return {
            face: face(x, inner, now, id, function () { local[path] = now ? '' : at; api.changed(); }, text),
            // Always in the page, so that opening one doesn't move the others in the tree.
            more: function (named) {
              return set(x.detail) ? h('div', { class: 'ui-layer-more', id: id, hidden: !now }, [named ? h('strong', {}, words(pick(x, TITLE), inner)) : null, long(x.detail, inner)]) : null;
            }
          };
        }
        const first = (function () {
          let found = '';
          const look = function (x, at) { if (!found && isObj(x) && x.open === true && set(x.detail)) found = at; };
          list.forEach(function (s) {
            look(s.node, s.path);
            if (isObj(s.node) && Array.isArray(pick(s.node, ITEMS))) nodes(pick(s.node, ITEMS), s.scope, s.path).forEach(function (c) { look(c.node, c.path); });
          });
          return found;
        })();
        function isOpen(at) { return (Object.prototype.hasOwnProperty.call(local, path) ? local[path] : first) === at; }

        // How many parts the layer just built has in its first and last row: [wide, narrow].
        const ONE = { first: [1, 1], last: [1, 1] };
        let shape = ONE;
        function layer(s) {
          const x = isObj(s.node) ? s.node : { title: s.node };
          const src = pick(x, ITEMS);
          let cells = set(src) ? nodes(src, s.scope, s.path) : [];
          let text = pick(x, TEXT);
          const boxed = x.boxed === undefined ? Boolean(n.boxed) : Boolean(x.boxed);
          // A named layer that only lists words is a band: "TV · Phone · Browser".
          if (set(pick(x, TITLE)) && !boxed && cells.length && cells.every(function (c) { return typeof c.node === 'string' || typeof c.node === 'number'; })) {
            const names = cells.map(function (c) { return show(val(c.node, c.scope)); }).join(' · ');
            text = set(text) ? show(val(text, s.scope)) + '\n' + names : names;
            cells = [];
          }
          if (!cells.length) {
            const band = openable(x, s.scope, s.path, text);
            return h('div', { class: 'ui-layer' }, [band.face, band.more(false)]);
          }
          const many = cells.length;
          const cols = Math.max(1, Math.min(4, many, Math.round(api.num(val(x.columns || x.cols, s.scope))) || (many === 4 ? 2 : many > 6 ? 4 : 3)));
          // Enough tracks for a shorter last row to fill the width too.
          const over = many % cols || 1;
          const grid = cells.map(function (c, i) {
            const y = isObj(c.node) ? c.node : { title: c.node };
            const style = { '--span': String(many % cols && i >= many - over ? cols : over) };
            const it = openable(y, c.scope, c.path, pick(y, TEXT));
            return [h('div', { class: 'ui-layer-item' + (many % 2 && i === many - 1 ? ' odd' : ''), style: style }, it.face), it.more(true)];
          });
          const name = pick(x, TITLE);
          shape = {
            first: set(name) || set(x.detail) || set(text) ? [1, 1] : [Math.min(cols, many), Math.min(2, many)],
            last: [many % cols || cols, many % 2 ? 1 : 2]
          };
          const head = set(x.detail) || set(text) ? openable(x, s.scope, s.path, text) : null;
          return h('div', { class: 'ui-layer open' }, [
            head ? [head.face, head.more(false)] : set(name) ? h('div', { class: 'ui-layer-name' }, [dotOf(x, s.scope), icon(x, s.scope), set(x.icon) ? ' ' : '', words(name, s.scope)]) : null,
            h('div', { class: 'ui-layer-grid' + (boxed ? ' boxed' : ''), style: { '--tracks': String(cols * over) } }, grid)
          ]);
        }

        const out = [];
        let above = ONE;
        let link = null; // an arrow or a line of its own between two layers
        list.forEach(function (s) {
          const type = typeOf(s.node);
          if (/^(?:divider|separator|hr|line)$/.test(type) || (isObj(s.node) && s.node.divider === true && !set(pick(s.node, TITLE)))) {
            link = { arrow: false };
            return;
          }
          if (/^(?:arrow|link|connector)$/.test(type)) {
            link = { arrow: s.node.direction || true, via: pick(s.node, TEXT.concat(TITLE)) };
            return;
          }
          const x = isObj(s.node) ? s.node : {};
          const known = type && !LAYER.test(type) && Object.prototype.hasOwnProperty.call(api.components, type);
          shape = ONE;
          const built = known ? h('div', { class: 'ui-layer open' }, api.kids({ items: [x] }, s.scope, s.path)) : layer(s);
          if (out.length) {
            const arrow = link ? link.arrow : x.arrow !== undefined ? x.arrow : x.divider ? false : n.arrow !== undefined ? n.arrow : n.arrows;
            const word = typeof arrow === 'string' && !WAYS[arrow] ? arrow : undefined;
            const via = link && set(link.via) ? link.via : set(x.via) ? x.via : word;
            if (arrow === false && !set(via)) out.push(h('hr', { class: 'ui-layer-line' }));
            else {
              const way = WAYS[arrow] || WAYS[n.direction] || 'down';
              const to = shape.first;
              out.push(h('div', {}, ['wide', 'slim'].map(function (size, i) {
                return join(above.last[i], to[i], way, set(via) ? h('small', {}, words(via, s.scope)) : null, size);
              })));
            }
          }
          link = null;
          above = shape;
          out.push(built);
        });
        const panel = h('div', { class: 'ui-block ui-layers ui-wide' }, out);
        return set(n.title) ? h('div', { class: 'ui-titled ui-wide' }, [title(n, scope), panel]) : panel;
      },

      // Label on the left, value on the right, a thin line between two.
      rows: function (n, scope, path) {
        const list = nodes(pick(n, ['items', 'rows', 'data', 'facts', 'values', 'children', 'content']), scope, path).map(pair);
        const total = set(n.total) ? pair({ node: isObj(n.total) ? Object.assign({ label: 'Total' }, n.total) : { label: 'Total', value: n.total }, scope: scope }) : null;
        if (!list.length && !total) return null;
        const row = function (p, last) {
          return h('div', { class: 'ui-rows-row' + (last ? ' total' : '') }, [
            h('dt', {}, [icon(p.node, p.scope), rich(p.label), set(p.note) ? h('small', {}, words(p.note, p.scope)) : null]),
            h('dd', { style: p.color ? { color: p.color } : {} }, rich(p.text))
          ]);
        };
        const copied = function () {
          return list.concat(total ? [total] : []).map(function (p) { return (p.label + (p.text ? ': ' + p.text : '')).replace(/\*\*|`/g, ''); }).join('\n');
        };
        return h('div', { class: 'ui-block ui-wide' }, [
          title(n, scope),
          h('dl', { class: 'ui-rows-list' }, [list.map(function (p) { return row(p, false); }), total ? row(total, true) : null]),
          n.copy ? h('button', { type: 'button', class: 'ui-btn ui-rows-copy', on: { click: function () { api.copy(copied()); } } }, n.copy === true ? 'Copy' : show(val(n.copy, scope))) : null
        ]);
      },

      // One total as a bar cut in its parts, with what each part is under it.
      split: function (n, scope, path) {
        const auto = ['blue', 'green', 'amber', 'purple', 'cyan', 'pink', 'orange', 'gray'];
        const list = nodes(pick(n, ['items', 'parts', 'segments', 'data', 'children', 'content']), scope, path).map(function (s, i) {
          const p = pair(s);
          p.size = sizeOf(p.value);
          p.color = p.color || color(auto[i % auto.length]);
          if (!set(p.node.show) && !set(p.node.unit) && set(n.unit)) p.text = pair({ node: { value: p.value, unit: n.unit }, scope: scope, ready: true }).text;
          return p;
        });
        if (!list.length) return null;
        const sum = list.reduce(function (t, p) { return t + p.size; }, 0);
        const part = function (p) { return sum ? Math.round((p.size / sum) * 100) + '%' : '0%'; };
        const label = pick(n, ['label', 'title', 'name']);
        const big = set(n.value) || set(n.total) ? pair({ node: { value: set(n.value) ? n.value : n.total, show: n.show, unit: n.unit }, scope: scope }).text : '';
        const text = pick(n, WORDS);
        const tone = color(val(n.color, scope));
        const said = [show(val(label, scope)), big].filter(Boolean).join(' ');
        return h('div', { class: 'ui-block ui-wide' }, [
          set(label) ? h('div', { class: 'ui-split-label' }, rich(val(label, scope))) : null,
          big ? h('div', { class: 'ui-split-value', style: tone ? { color: tone } : {} }, rich(big)) : null,
          set(text) ? h('div', { class: 'ui-split-text' }, api.blocks(val(text, scope))) : null,
          h('div', { class: 'ui-split-bar' + (sum ? '' : ' empty'), role: 'img', 'aria-label': (said ? said + '. ' : '') + list.map(function (p) { return p.label + ' ' + p.text + ' (' + part(p) + ')'; }).join(', ') },
            list.map(function (p) { return h('i', { style: { background: p.color, 'flex-grow': sum ? String(p.size / sum) : '0', display: p.size ? undefined : 'none' } }); })),
          h('ul', { class: 'ui-split-parts' + (list.length < 3 ? ' two' : ''), style: { '--cols': list.length === 4 || list.length > 6 ? '4' : '3' } }, list.map(function (p) {
            return h('li', {}, [
              h('i', { style: { background: p.color } }), rich(p.label),
              h('b', {}, [rich(p.text), n.percent ? h('small', {}, part(p)) : null])
            ]);
          }))
        ]);
      },

      // Options side by side: what each one is, for and against, and its price or result.
      compare: function (n, scope, path) {
        const list = nodes(pick(n, ['options', 'items', 'columns', 'children', 'content']), scope, path).slice(0, 8);
        if (!list.length) return null;
        const lines = function (v, inner, kind, mark, name) {
          const src = typeof v === 'string' && /[\n;]/.test(v) ? v.split(/\s*[\n;]\s*/).filter(Boolean) : typeof v === 'string' ? api.data(v, inner) : v;
          const all = api.spread(Array.isArray(src) ? src : set(src) ? [src] : [], inner, path);
          return all.length ? h('ul', { 'aria-label': name }, all.map(function (s) {
            const x = isObj(s.node) ? pick(s.node, ['text'].concat(TITLE)) : s.node;
            return h('li', { class: kind }, [h('i', { 'aria-hidden': 'true' }, mark), h('span', {}, words(x, s.scope))]);
          })) : null;
        };
        const cells = list.map(function (s) {
          const x = isObj(s.node) ? s.node : { title: s.node };
          const inner = s.scope;
          const pro = pick(x, ['best', 'recommended', 'winner']);
          const best = set(pro) && (typeof pro === 'string' && !/^(?:true|false)$/.test(pro) && pro.indexOf('{') === -1 ? true : api.test(pro, inner));
          const badge = set(x.badge) ? x.badge : best ? (typeof pro === 'string' && /\s|^[A-Z]/.test(pro) && pro.indexOf('{') === -1 ? pro : '★') : undefined;
          const end = pick(x, ['value', 'price', 'cost', 'total', 'result']);
          const last = isObj(end) ? end : { value: end, label: set(x.valueLabel) ? x.valueLabel : n.valueLabel };
          const facts = pick(x, ['rows', 'specs', 'facts']);
          // Always six parts, which line up from one option to the next.
          return h('div', { class: 'ui-option' + (best ? ' best' : ''), role: 'group', 'aria-label': show(val(pick(x, TITLE), inner)) || undefined }, [
            h('div', { class: 'ui-option-photo' }, set(x.photo) ? api.components.photo(isObj(x.photo) ? x.photo : { query: x.photo, alt: pick(x, TITLE) }, inner) : null),
            h('div', { class: 'ui-option-head' }, [
              h('h4', { class: 'ui-block-title' }, [icon(x, inner), set(x.icon) ? ' ' : '', words(pick(x, TITLE), inner)]),
              set(badge) ? api.components.badge({ text: badge, color: x.badgeColor || (best ? 'green' : 'gray') }, inner) : null
            ]),
            h('div', { class: 'ui-option-text' }, set(pick(x, WORDS)) ? api.blocks(val(pick(x, WORDS), inner)) : null),
            h('div', { class: 'ui-option-lists' }, [
              facts && facts !== true ? components.rows({ items: facts }, inner, s.path) : null,
              lines(pick(x, ['points', 'items', 'features']), inner, 'point', '•', 'Points'),
              lines(pick(x, ['pros', 'for', 'advantages']), inner, 'pro', '✓', 'Pros')
            ]),
            h('div', { class: 'ui-option-lists' }, lines(pick(x, ['cons', 'against', 'disadvantages']), inner, 'con', '–', 'Cons')),
            h('div', { class: 'ui-option-value' }, set(last.value) ? [set(last.label) ? h('small', {}, words(last.label, inner)) : null, h('b', {}, rich(pair({ node: last, scope: inner }).text))] : null)
          ]);
        });
        const cols = Math.max(1, cells.length > 4 ? 3 : cells.length);
        const panel = h('div', { class: 'ui-block ui-compare ui-wide' }, h('div', { class: 'ui-compare-grid' + (cols > 3 ? ' many' : ''), style: { '--cols': String(cols) } }, cells));
        return set(n.title) ? h('div', { class: 'ui-titled ui-wide' }, [title(n, scope), panel]) : panel;
      }
    };

    const aliases = {
      architecture: 'layers', layerstack: 'layers', techstack: 'layers', layereddiagram: 'layers',
      keyvalue: 'rows', datalist: 'rows', specs: 'rows', facts: 'rows', summarylist: 'rows', quantities: 'rows',
      splitbar: 'split', stackedbar: 'split', composition: 'split', breakdown: 'split',
      comparison: 'compare', versus: 'compare', options: 'compare', sidebyside: 'compare'
    };
    return { components: components, aliases: aliases };
  }

  Object.assign(T, { UI_BLOCKS_CSS, giuUiBlocks });
})(typeof globalThis !== 'undefined' ? globalThis : this);
