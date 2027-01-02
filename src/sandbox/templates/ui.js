// `ui`: widgets that Gemini composes from components, as data. The spec is
//   { title, state: {…}, computed: { name: "expression" }, ui: [ { type, …props } ] }
// Any text may hold {expressions}; inputs `bind` to the state; buttons `do` actions. Every change
// redraws the tree and patches only what differs, so focus, sliders and charts stay in place.
// The expressions are in ui-lang.js, maps and photos in media.js, charts and scenes in kit.js, and
// icons, forms, drawings, small pages and chess in ui-parts.js. While Gemini is still writing,
// `window.giuUpdate(spec, done)` hands over the longer spec and keeps what the user changed.
(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }

  // A flow side by side, from the width its class asks for (the steps of sideWidth in ui-lang.js).
  const SIDE_CSS = Array.from({ length: 25 }, (_, i) => 200 + i * 50).map((w) => `  @container (min-width: ${w}px) {
    .ui-flow.side.w${w} { flex-direction: row; align-items: stretch; gap: 8px; }
    .ui-flow.side.w${w} > :not(.ui-arrow) { flex: 1 1 0; }
    .ui-flow.side.w${w} > .ui-box { min-width: min-content; }
    .ui-flow.side.w${w} > .ui-box, .ui-flow.side.w${w} > .ui-box > .ui-text { overflow-wrap: break-word; }
    .ui-flow.side.w${w} > .ui-arrow { display: flex; flex-direction: column-reverse; align-items: center; gap: 4px; max-width: 96px; }
    .ui-flow.side.w${w} > .ui-arrow > i { transform: none; }
    .ui-flow.side.w${w} > .ui-arrow > small { margin: 0; line-height: 1.3; }
  }`).join('\n');

  const UI_CSS = `
  .ui-col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .ui-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; min-width: 0; }
  .ui-row > * { min-width: 0; }
  .ui-row:has(> .ui-field) { align-items: flex-end; }
  .ui-row > .ui-field, .ui-row > .ui-col, .ui-row > .ui-card, .ui-row > .ui-wide, .ui-row > .giu-kpi { flex: 1 1 150px; }
  .ui-row > .ui-between { flex: 1 1 auto; }
  .ui-grid { display: grid; gap: 12px; min-width: 0; }
  .ui-grid > * { min-width: 0; }
  .ui-card { border: 1px solid #37393b; border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .ui-card .ui-card:not(.press) { border: 0; border-radius: 0; padding: 0; }
  .ui-card :is(.ui-col, .ui-card) > .ui-card:not(.press) + .ui-card:not(.press), .ui-card > .ui-card:not(.press) + .ui-card:not(.press) { border-top: 1px solid #37393b; padding-top: 12px; }
  .ui-card.press { cursor: pointer; text-align: left; font: inherit; color: inherit; width: 100%; }
  .ui-card.press:hover { background: #1b1c1d; border-color: #4a4d50; }
  .ui-card.on, .ui-card.on:hover { border-color: #8b5cf6; }
  .ui-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 8px; vertical-align: 0.08em; }
  /* Questions one after the other: one panel, a thin line between each two. */
  .ui-ask { display: flex; flex-direction: column; width: 100%; min-width: 0; }
  .ui-ask:not(.one) { border: 1px solid #37393b; border-radius: 12px; padding: 0 16px; }
  .ui-ask:not(.one) > * { padding: 14px 0; }
  .ui-ask > * + * { border-top: 1px solid #37393b; }
  .ui-ask > .ui-ask-end { border-top: 0; padding: 2px 0 16px; display: flex; flex-wrap: wrap; gap: 8px; }
  .ui-ask-end > .ui-btn { flex: 1 1 130px; }
  form.ui-col { border: 1px solid #37393b; border-radius: 12px; padding: 16px; }
  :is(.ui-card, .ui-box, .ui-pop-panel, form) :is(.ui-ask, form.ui-col) { border: 0; border-radius: 0; padding: 0; }
  :is(.ui-card, .ui-box, .ui-pop-panel, form) .ui-ask:not(.one) > :first-child { padding-top: 2px; }
  :is(.ui-card, .ui-box, .ui-pop-panel, form) .ui-ask:not(.one) > :last-child { padding-bottom: 2px; }
  .ui-card > [class]:not(.ui-h, .ui-divider) + .ui-ask:not(.one), .ui-card > .ui-ask:is(:not(.one), :has(.ui-stepper)) + [class]:not(.ui-btn, .ui-divider) { border-top: 1px solid #37393b; padding-top: 12px; }
  .ui-h { font-size: 16px; font-weight: 600; margin: 0; color: #e3e3e3; overflow-wrap: anywhere; }
  .ui-h.small { font-size: 14px; }
  .ui-sub { font-size: 13px; color: #9aa0a6; margin: 2px 0 0; }
  .ui-text { font-size: 14px; color: #c4c7c5; overflow-wrap: anywhere; min-width: 0; }
  .ui-script { font-size: 0.72em; line-height: 0; }
  .ui-text.muted { font-size: 12px; color: #9aa0a6; }
  .ui-text.big { font-size: 20px; font-weight: 700; color: #e3e3e3; }
  .ui-text.muted + .ui-text.big, .ui-text.big + .ui-text.muted { margin-top: -8px; }
  .ui-text p { margin: 0 0 6px; font-size: inherit; color: inherit; }
  .ui-text p:last-child, .ui-text ul:last-child { margin-bottom: 0; }
  .ui-text ul, .ui-list { margin: 0 0 6px; padding-left: 20px; font-size: 14px; color: #c4c7c5; }
  .ui-list li + li { margin-top: 4px; }
  .ui-list .ui-list { list-style: disc; }
  .ui-list.pics { list-style: none; padding: 0; margin: 0; }
  .ui-list.pics > li { display: flex; gap: 14px; align-items: flex-start; padding: 12px 0; }
  .ui-list.pics > li + li { margin: 0; border-top: 1px solid #37393b; }
  .ui-list.pics > li > div:last-child { flex: 1; min-width: 0; }
  .ui-list .giu-pill, .ui-card > .giu-pill, .ui-box > .giu-pill { align-self: flex-start; display: inline-flex; margin-top: 4px; }
  .ui-box:not(.left) > .giu-pill { align-self: center; }
  .ui-thumb { flex: 0 0 116px; width: 116px; }
  .ui-thumb .giu-photo-frame { aspect-ratio: 1; text-align: center; }
  .ui-thumb .giu-photo-credit { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ui-result { display: flex; gap: 8px; align-items: baseline; font-size: 14px; font-weight: 600; color: #34d399; }
  .ui-text a, .ui-link { color: #a78bfa; }
  .ui-text code, .ui-code { font-family: ui-monospace, monospace; font-size: 13px; background: #282a2c; border-radius: 8px; padding: 1px 5px; }
  .ui-code { display: block; padding: 10px 12px; margin: 0; overflow-x: auto; white-space: pre; color: #e3e3e3; }
  .katex-display { max-width: 100%; overflow-x: auto; overflow-y: hidden; }
  .ui-quote { margin: 0; border-left: 3px solid #8b5cf6; padding: 2px 0 2px 12px; }
  .ui-divider { border: 0; border-top: 1px solid #37393b; margin: 2px 0; width: 100%; }
  .ui-field { display: flex; flex-direction: column; gap: 8px; font-size: 14px; color: #c4c7c5; min-width: 0; }
  .ui-field input:not([type="range"]), .ui-field select, .ui-field textarea { width: 100%; min-width: 0; min-height: 40px; font-size: 14px; }
  .ui-field input:is([type="date"], [type="email"], [type="tel"], [type="url"]) { background: #1b1c1d; color: #e3e3e3; border: 1px solid #37393b; border-radius: 8px; padding: 7px 10px; font-family: inherit; }
  .ui-field textarea { min-height: 72px; resize: vertical; }
  .ui-field-top { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
  .ui-field-top > * { min-width: 0; overflow-wrap: anywhere; }
  .ui-field-top b { flex-shrink: 0; max-width: 70%; text-align: right; font-weight: 600; color: #e3e3e3; font-variant-numeric: tabular-nums; }
  .ui-slide .ui-field-top b { font-size: 16px; }
  .ui-ends { display: flex; justify-content: space-between; gap: 12px; margin-top: -4px; font-size: 12px; color: #9aa0a6; font-variant-numeric: tabular-nums; }
  .ui-field input[type="range"] { width: 100%; margin: 0; }
  .ui-check { display: flex; align-items: flex-start; gap: 8px; font-size: 14px; color: #e3e3e3; cursor: pointer; min-width: 0; }
  .ui-check input { accent-color: #8b5cf6; margin: 2px 0 0; width: 16px; height: 16px; flex-shrink: 0; }
  .ui-ask:not(.one) > .ui-check { gap: 12px; padding: 12px 0; }
  .ui-check.done { color: #9aa0a6; text-decoration: line-through; }
  .ui-row > .ui-check { flex: 1 1 auto; }
  .ui-seg { display: grid; gap: 8px; }
  .ui-seg button { display: flex; align-items: center; justify-content: center; gap: 8px; min-width: 0; min-height: 40px; background: transparent; color: #c4c7c5; border: 1px solid #37393b; border-radius: 8px; padding: 6px 8px; font: inherit; font-size: 14px; line-height: 1.3; text-align: center; overflow-wrap: anywhere; cursor: pointer; }
  .ui-seg button:hover { border-color: #4a4d50; color: #e3e3e3; }
  .ui-seg button.active { background: rgba(139, 92, 246, 0.24); border-color: #8b5cf6; color: #ede9fe; font-weight: 600; }
  .ui-seg.track { gap: 4px; background: #282a2c; border-radius: 12px; padding: 4px; }
  .ui-seg.track button { min-height: 36px; padding: 6px 4px; border-color: transparent; }
  .ui-seg.track button.active { border-color: transparent; }
  .ui-seg.marks:not(.rows) button { justify-content: flex-start; text-align: left; padding: 8px 12px; gap: 10px; }
  .ui-seg.rows { gap: 0; }
  .ui-seg.rows button { justify-content: flex-start; align-items: flex-start; gap: 12px; text-align: left; border: 0; border-radius: 0; padding: 12px 0; color: #e3e3e3; }
  .ui-seg.rows button:first-child { padding-top: 6px; }
  .ui-seg.rows button:last-child { padding-bottom: 4px; }
  .ui-seg.rows button + button { border-top: 1px solid #37393b; }
  .ui-seg.rows button.active { background: transparent; color: #e3e3e3; }
  .ui-seg small { display: block; font-size: 13px; font-weight: 400; color: #9aa0a6; margin-top: 2px; }
  .ui-mark { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border: 1.5px solid #9aa0a6; border-radius: 50%; }
  .ui-mark.box { border-radius: 4px; }
  .active > .ui-mark { border-color: #8b5cf6; background: #8b5cf6; }
  .active > .ui-mark::after { content: ''; width: 6px; height: 6px; border-radius: 50%; background: white; }
  .active > .ui-mark.box::after { width: 4px; height: 8px; border: solid white; border-width: 0 2px 2px 0; border-radius: 0; background: transparent; transform: translateY(-1px) rotate(45deg); }
  .ui-tabs { display: flex; flex-wrap: wrap; gap: 8px; }
  .ui-tabs button { max-width: 100%; overflow-wrap: anywhere; min-height: 36px; background: #1b1c1d; color: #c4c7c5; border: 1px solid transparent; border-radius: 999px; padding: 6px 16px; font: inherit; font-size: 14px; cursor: pointer; }
  .ui-tabs button:hover { background: #282a2c; }
  .ui-tabs button.active { background: #4a4d50; color: #e3e3e3; font-weight: 600; }
  .ui-stepper { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .ui-stepper button { flex: none; width: 40px; height: 40px; border-radius: 50%; border: 1px solid #4a4d50; background: transparent; color: #e3e3e3; font: inherit; font-size: 20px; line-height: 1; padding: 0; cursor: pointer; touch-action: manipulation; }
  .ui-stepper button:hover { background: #282a2c; }
  .ui-stepper button[aria-disabled="true"] { opacity: 0.4; cursor: default; background: transparent; }
  .ui-stepper > div { min-width: 0; text-align: center; font-size: 13px; color: #9aa0a6; overflow-wrap: anywhere; }
  .ui-stepper b { display: block; font-size: 20px; line-height: 1.3; font-weight: 700; color: #e3e3e3; font-variant-numeric: tabular-nums; }
  .ui-btn { max-width: 100%; overflow-wrap: anywhere; background: #282a2c; color: #e3e3e3; border: 1px solid #4a4d50; border-radius: 8px; min-height: 36px; padding: 7px 14px; font: inherit; font-size: 14px; font-weight: 600; text-align: center; cursor: pointer; }
  .ui-col > .ui-btn, .ui-card > .ui-btn { align-self: flex-start; }
  .ui-card > .ui-btn:last-child { margin-top: auto; }
  .ui-card > :not(.ui-btn) + .ui-btn.main:last-child, form.ui-col > .ui-btn.main:last-child { align-self: stretch; }
  /* Cards side by side close alike, also when only one of the buttons is the main one. */
  :is(.ui-grid, .ui-row, .ui-carousel) > .ui-card > :not(.ui-btn) + .ui-btn:last-child:not(.plain) { align-self: stretch; min-height: 40px; }
  .ui-ask-end > .ui-btn, .ui-card > :not(.ui-btn) + .ui-btn.main:last-child, form.ui-col > .ui-btn.main:last-child { min-height: 40px; }
  .ui-btn:hover:not(:disabled) { border-color: #8b5cf6; }
  .ui-btn:disabled { opacity: 0.4; cursor: default; }
  .ui-btn.main { background: #8b5cf6; border-color: #8b5cf6; color: #ffffff; }
  .ui-btn.plain { background: transparent; border-color: transparent; color: #a78bfa; padding-left: 6px; padding-right: 6px; }
  .ui-btn.danger { color: #f87171; }
  .ui-carousel { display: flex; gap: 12px; overflow-x: auto; scroll-snap-type: x proximity; padding-bottom: 6px; }
  .ui-carousel > * { flex: 0 0 min(240px, 80%); scroll-snap-align: start; }
  .ui-steps { list-style: none; margin: 0; padding: 0 0 0 16px; border-left: 2px solid #37393b; display: flex; flex-direction: column; gap: 12px; }
  .ui-steps > li { position: relative; }
  .ui-steps > li::before { content: ''; position: absolute; left: -22px; top: 6px; width: 10px; height: 10px; border-radius: 50%; background: #8b5cf6; }
  .ui-steps.num { counter-reset: s; padding-left: 0; border: 0; gap: 0; }
  .ui-steps.num > li { counter-increment: s; padding: 0 0 14px 34px; }
  .ui-steps.num > li:last-child { padding-bottom: 0; }
  .ui-steps.num > li::before { content: counter(s); left: 0; top: 0; width: 22px; height: 22px; background: #282a2c; color: #c4c7c5; font-size: 12px; font-weight: 600; line-height: 22px; text-align: center; }
  .ui-steps.num > li:not(:last-child)::after { content: ''; position: absolute; left: 10px; top: 26px; bottom: 4px; width: 2px; background: #37393b; }
  .ui-steps .giu-pill { margin: 4px 0; display: inline-flex; }
  .ui-box { background: #282a2c; border: 1px solid transparent; border-radius: 8px; padding: 9px 12px; display: flex; flex-direction: column; justify-content: center; gap: 3px; min-width: 0; font-size: 14px; color: #e3e3e3; text-align: center; overflow-wrap: anywhere; }
  .ui-box.left { text-align: left; }
  .ui-box > strong { font-weight: 600; }
  .ui-box > .ui-text { color: #c4c7c5; font-size: 13px; }
  .ui-box > b { font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .ui-row > .ui-box { flex: 1 1 110px; }
  .ui-box code { background: rgba(127, 127, 127, 0.24); border-radius: 4px; padding: 1px 5px; font-family: ui-monospace, monospace; font-size: 13px; }
  .ui-flow { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .ui-flow > * { min-width: 0; }
  .ui-arrow { color: #9aa0a6; font-size: 16px; line-height: 1; text-align: center; flex: none; align-self: center; }
  .ui-arrow small { font-size: 12px; margin-left: 6px; }
  /* Side by side only where its blocks have room (sideWidth in ui-lang.js), else one under the other. */
  .ui-flow-fit { container-type: inline-size; min-width: 0; }
  .ui-flow > .ui-arrow.turn > i { display: inline-block; transform: rotate(90deg); }
  .ui-arrow.sign > i { font-size: 20px; font-weight: 600; color: #c4c7c5; vertical-align: middle; }
${SIDE_CSS}
  .ui-arrow > i { font-style: normal; }
  .ui-lanes { display: grid; gap: 6px 8px; align-items: stretch; min-width: 0; overflow-x: auto; }
  .ui-lanes > .ui-lane { align-self: center; justify-self: start; grid-column: 1; font-size: 13px; }
  .ui-list strong + .ui-text { margin-top: 2px; font-size: 13px; }
  .ui-more > summary { cursor: pointer; font-size: 14px; font-weight: 600; color: #e3e3e3; }
  .ui-more[open] > summary { margin-bottom: 10px; }
  .ui-flip { min-height: 130px; width: 100%; background: #1b1c1d; border: 1px solid #37393b; border-radius: 12px; padding: 16px; font: inherit; font-size: 14px; color: #e3e3e3; cursor: pointer; text-align: center; }
  .ui-flip.on { border-color: #8b5cf6; }
  .ui-timer { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #c4c7c5; }
  .ui-timer b { font-size: 20px; color: #e3e3e3; font-variant-numeric: tabular-nums; }
  .ui-timer.over b { color: #34d399; }
  .ui-table td, .ui-table th { vertical-align: middle; }
  .ui-table .num { text-align: right; font-variant-numeric: tabular-nums; }
  .ui-toast { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); background: #37393b; color: #e3e3e3; border-radius: 999px; padding: 6px 14px; font-size: 13px; z-index: 50; }
  .ui-bad { font-size: 12px; color: #f87171; }
  .giu-kpi { min-width: 0; }
  .giu-kpis:empty { display: none; }
  /* Numbers inside a card use its outline: only the lines, from edge to edge. */
  .ui-card .giu-kpi { border: 0; }
  .ui-card > .giu-kpis { width: auto; margin: 0 -16px; border-width: 1px 0; border-radius: 0; }
  .ui-card > .giu-kpis:first-child { margin-top: -16px; border-top: 0; }
  .ui-card > .giu-kpis:last-child { margin-bottom: -16px; border-bottom: 0; }`;

  // Runs inside the widget: embedded as source, so it uses only its arguments and globals.
  function giuUi(window, document, spec, L, giu, media, more, moreBlocks, streaming) {
    const saved = (window.giuState && window.giuState.initial) || {};
    const copy = function (v) { return JSON.parse(JSON.stringify(v === undefined ? null : v)); };
    const isObj = function (v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); };
    const has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };

    const TYPES = {
      column: 'col', stack: 'col', vstack: 'col', callout: 'box', conclusion: 'result', verdict: 'result', takeaway: 'result', stepgraph: 'network', graph: 'network', alert: 'box', block: 'box', tile: 'box', pipeline: 'flow', chain: 'flow', arrows: 'arrow', lane: 'lanes', swimlanes: 'lanes', tracks: 'lanes', container: 'col', section: 'col', group: 'col', view: 'col', formcontrol: 'col', pressable: 'card', tooltip: 'popover', glyph: 'icon', htmlview: 'html', page: 'html', chessboard: 'chess', chessmoves: 'movelist', positionsummary: 'chesssummary',
      hstack: 'row', columns: 'grid', panel: 'card', slider: 'slider', range: 'slider', heading: 'title', header: 'title', h1: 'title', h2: 'title', h3: 'title',
      paragraph: 'text', markdown: 'text', caption: 'note', muted: 'note', label: 'text', pill: 'badge', tag: 'badge', chip: 'badge',
      number: 'input', textinput: 'input', textfield: 'input', dropdown: 'select', choice: 'select', switch: 'toggle', checkbox: 'toggle', check: 'toggle',
      counter: 'stepper', quantity: 'stepper', numberstepper: 'stepper', segmentedcontrol: 'segmented', radio: 'segmented', radiogroup: 'segmented', datepicker: 'date', countdown: 'timer',
      metric: 'kpi', stat: 'kpi', stats: 'kpis', metrics: 'kpis', progress: 'meter', bar: 'meter', bars: 'meters', drawing: 'scene',
      image: 'photo', picture: 'photo', searchimage: 'photo', flashcard: 'flip', details: 'more', accordion: 'more', collapse: 'more', timeline: 'steps',
      celebration: 'celebrate', confetti: 'celebrate', separator: 'divider', hr: 'divider', formula: 'math', youtube: 'video', iconbutton: 'button', anchor: 'link'
    };
    const typeOf = function (n) {
      const own = n.type || n.component;
      const t = (typeof own === 'string' ? own : '').toLowerCase().replace(/[-_\s]/g, '');
      return has(TYPES, t) ? TYPES[t] : t;
    };
    const COLORS = { green: '#34d399', red: '#f87171', amber: '#fbbf24', yellow: '#fbbf24', blue: '#60a5fa', purple: '#a78bfa', violet: '#a78bfa', cyan: '#22d3ee', pink: '#f472b6', orange: '#fb923c', teal: '#2dd4bf', gray: '#9aa0a6', grey: '#9aa0a6', good: '#34d399', bad: '#f87171', warn: '#fbbf24', info: '#60a5fa', success: '#34d399', danger: '#f87171', warning: '#fbbf24' };
    const color = function (c) { return COLORS[String(c || '').toLowerCase()] || (/^#[0-9a-f]{3,8}$/i.test(String(c)) ? c : ''); };
    const kidsOf = function (n) {
      const list = [n.items, n.children, n.content, n.ui, n.item].find(function (x) { return Array.isArray(x) || isObj(x) || typeof x === 'string'; });
      return list === undefined ? [] : Array.isArray(list) ? list : [list];
    };

    // ---------- state ----------

    const INPUTS = { input: '', textarea: '', select: null, slider: 0, toggle: false, segmented: null, stepper: 0, date: '' };
    function initial(spec) {
    const first = copy(spec.state) || {};
    // An input bound to a name that `state` doesn't list starts from its own value.
    (function declare(list, inLoop, depth) {
      if (depth > 30) return;
      (list || []).forEach(function (n) {
        if (!isObj(n)) return;
        const type = typeOf(n);
        const loop = inLoop || Boolean(n.each);
        const name = n.bind || (has(INPUTS, type) ? n.id || n.name : '');
        if (has(INPUTS, type) && name && !loop && /^[A-Za-z_]\w*$/.test(name) && !has(first, name) && !has(spec.computed, name)) {
          const options = n.options;
          const o = Array.isArray(options) && options.length ? options[0] : null;
          first[name] = n.value !== undefined ? copy(n.value) : n.checked !== undefined ? copy(n.checked) : type === 'slider' || type === 'stepper' ? Number(n.min) || 0 : String(n.type) === 'number' || n.kind === 'number' ? 0 : o !== null ? copy(isObj(o) ? o.value : o) : INPUTS[type];
        }
        Object.keys(n).forEach(function (k) {
          if (Array.isArray(n[k])) declare(n[k], loop, depth + 1);
          else if (isObj(n[k])) declare([n[k]], loop, depth + 1);
        });
      });
    })(spec.ui, false, 0);
    return first;
    }
    const first = initial(spec);
    const computed = copy(spec.computed) || {};
    const state = copy(first);
    if (isObj(saved.state)) Object.keys(saved.state).forEach(function (k) { if (has(state, k)) state[k] = saved.state[k]; });
    const local = isObj(saved.local) ? saved.local : {};

    const E = L.create(state, computed, {
      ask: function (text) {
        if (window.giuInsert && text) {
          window.giuInsert(L.show(text));
          toast('Asking Gemini…');
        }
      },
      copy: function (text) { copyText(L.show(text)); },
      open: function (url) { if (/^https:\/\//i.test(String(url))) window.open(String(url), '_blank', 'noopener'); },
      reset: function (name) {
        Object.keys(first).forEach(function (k) { if (!name || k === name) state[k] = copy(first[k]); });
      }
    });

    let toastTimer = null;
    function toast(text) {
      let box = document.querySelector('.ui-toast');
      if (!box) {
        box = document.createElement('div');
        box.className = 'ui-toast';
        box.setAttribute('role', 'status');
        document.body.appendChild(box);
      }
      box.textContent = text;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 1800);
    }
    function copyText(text) {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.cssText = 'position:fixed;left:0;top:0;opacity:0';
      document.body.appendChild(area);
      area.select();
      let ok;
      try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
      document.body.removeChild(area);
      toast(ok ? 'Copied' : 'Copy failed');
    }

    function save() {
      if (window.giuState && window.giuState.save) window.giuState.save({ state: state, local: local });
    }
    let queued = false;
    function changed() {
      save();
      if (queued) return;
      queued = true;
      Promise.resolve().then(function () {
        queued = false;
        draw();
      });
    }
    function run(code, scope) {
      if (!code) return;
      try {
        E.act(code, scope);
      } catch (err) {
        toast('This button does not work: ' + err.message);
      }
      changed();
    }

    // ---------- page: a small tree of {tag, props, kids} patched into the document ----------

    // Every element of a composed tool is made here, so here its text gets its formulas: the shared
    // pass then finds nothing to change in nodes that `patch` keeps.
    const AS_WRITTEN = /^(?:code|pre|textarea|option)$/;
    function h(tag, props, kids) {
      const list = flat(kids);
      return { tag: tag, props: props || {}, kids: AS_WRITTEN.test(tag) ? list : list.map(function (k) { return k.text === undefined ? k : scripts(k.text) || k; }) };
    }
    // x_s, B_l(y), w_{v1,v2} as elements, or null. One element, so that in a flex row the pieces stay
    // together.
    function scripts(text) {
      const parts = L.plainMath && /[_^]/.test(text) ? L.plainMath(text) : null;
      if (!parts) return null;
      return { tag: 'span', props: {}, kids: parts.map(function (p) { return p.kind ? h(p.kind, { class: 'ui-script' }, p.text) : { text: p.text }; }) };
    }
    function flat(list) {
      const out = [];
      (Array.isArray(list) ? list : [list]).forEach(function (k) {
        if (Array.isArray(k)) Array.prototype.push.apply(out, flat(k));
        else if (k !== null && k !== undefined && k !== false && k !== '') out.push(typeof k === 'object' ? k : { text: String(k) });
      });
      return out;
    }
    // Which component a node is, so that the next drawing finds it again (see `match` in ui-lang.js).
    function keyed(path, v) {
      if (v && !Array.isArray(v) && v.key === undefined) v.key = path;
      return v;
    }
    function group(v) {
      v.group = true;
      return v;
    }
    // A part that draws itself (chart, map…): `draw(el, data)` runs only when its data changed.
    function part(kind, data, render, className) {
      return { tag: 'div', props: { class: className || 'ui-wide' }, kids: null, kind: kind, data: data, render: render };
    }

    function make(v) {
      if (v.text !== undefined) return document.createTextNode(v.text);
      const e = v.svg ? document.createElementNS('http://www.w3.org/2000/svg', v.tag) : document.createElement(v.tag);
      e.giuOn = {};
      return e;
    }
    function setProps(e, old, next) {
      Object.keys(Object.assign({}, old, next)).forEach(function (k) {
        const v = next[k];
        if (k === 'on') {
          Object.keys(v || {}).forEach(function (type) {
            // One listener per event, which calls the latest handler.
            if (!e.giuOn[type]) e.addEventListener(type, function (ev) { if (e.giuOn[type]) e.giuOn[type](ev); });
          });
          e.giuOn = Object.assign({}, v);
        } else if (k === 'style') {
          const s = v || {};
          Object.keys(Object.assign({}, old.style, s)).forEach(function (p) { if (!old.style || old.style[p] !== s[p]) e.style.setProperty(p, s[p] === undefined ? '' : String(s[p])); });
        } else if (k === 'value') {
          return; // after the children: a select needs its options
        } else if (k === 'checked' || k === 'disabled' || k === 'selected') {
          if (e[k] !== Boolean(v)) e[k] = Boolean(v);
        } else if (old[k] !== v) {
          if (v === undefined || v === null || v === false) e.removeAttribute(k);
          else e.setAttribute(k, v === true ? '' : String(v));
        }
      });
    }
    const alike = function (o, v) {
      return o.tag === v.tag && o.kind === v.kind && (o.text === undefined) === (v.text === undefined) && (o.props === undefined) === (v.props === undefined) &&
        (!v.props || o.props.type === v.props.type);
    };
    // The question of a group the user is typing in.
    const held = function (g) {
      const now = document.activeElement;
      const k = now && (g.kids || []).find(function (x) { return x.key !== undefined && x.el && x.el.contains(now); });
      return k ? k.key : undefined;
    };
    function patch(parent, before, after) {
      const from = L.match(before, after, alike, held);
      const kept = new Set(from);
      before.forEach(function (o, i) {
        if (kept.has(i)) return;
        drop(o);
        parent.removeChild(o.el);
      });
      // What is left is in order already: new nodes go in between.
      let at = parent.firstChild;
      after.forEach(function (v, i) {
        const o = from[i] === -1 ? null : before[from[i]];
        const e = o ? o.el : make(v);
        v.el = e;
        if (o) at = e.nextSibling;
        else parent.insertBefore(e, at);
        if (v.text !== undefined) {
          if (o && o.text !== v.text) e.nodeValue = v.text;
          return;
        }
        setProps(e, o ? o.props : {}, v.props);
        if (v.kids) patch(e, o && o.kids ? o.kids : [], v.kids);
        if (has(v.props, 'value')) {
          const text = v.props.value === null || v.props.value === undefined ? '' : String(v.props.value);
          // While the user types "1." the number is still 1: leave the text alone.
          const typing = document.activeElement === e && v.props.type === 'number' && Number(e.value) === Number(text) && e.value !== '';
          if (e.value !== text && !typing) e.value = text;
          if (v.props.type === 'range') {
            const lo = Number(e.min || 0);
            const hi = Number(e.max || 100);
            e.style.setProperty('--giu-fill', (hi > lo ? ((Number(e.value) - lo) / (hi - lo)) * 100 : 0) + '%');
          }
        }
      });
    }
    function drop(v) {
      if (v.el && v.el.giuStop) v.el.giuStop();
      (v.kids || []).forEach(drop);
    }
    // Parts are drawn once the tree is in the page, where they can measure themselves.
    function drawParts(list) {
      list.forEach(function (v) {
        if (v.kind) {
          // Handlers of the latest drawing, also when the picture stays.
          if (v.ready) v.ready(v.el);
          const key = JSON.stringify(v.data);
          if (v.el.giuKey !== key) {
            v.el.giuKey = key;
            try {
              v.render(v.el, v.data);
            } catch (_) {
              v.el.textContent = 'This part could not be drawn.';
            }
          }
        } else if (v.kids) drawParts(v.kids);
      });
    }

    // ---------- text ----------

    const MATH = /(\$\$[\s\S]+?\$\$|\$(?:[^\s$][^$\n]*?[^\s$]|[^\s$])\$(?!\d))/;
    // The star of x* or a*b is no italic mark.
    const INLINE = /(\*\*[^*]+\*\*|(?<![\p{L}\p{N}*)\]}])\*[^*\s](?:[^*]*[^*\s])?\*(?![\p{L}\p{N}*])|`[^`]+`|\[[^\]]+\]\(https:\/\/[^)\s]+\))/u;
    function anchor(text, url, className) {
      return h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: className }, text);
    }
    function tex(source) {
      const v = part('tex', source, function (el, s) {
        el.textContent = s;
        if (window.giuRenderMath) window.giuRenderMath(el);
      });
      v.tag = 'span';
      v.props = {};
      return v;
    }
    // **bold**, *italic*, `code` and [links](https://…) as elements: never markup.
    function rich(value) {
      const text = L.show(value);
      return text.split(MATH).map(function (piece, i) {
        if (i % 2) return window.giuRenderMath ? tex(piece) : piece;
        return piece.split(INLINE).map(function (s, j) {
          if (j % 2 === 0) return s;
          if (s[0] === '`') return h('code', {}, s.slice(1, -1));
          if (s[0] === '[') {
            const m = /^\[([^\]]+)\]\((.+)\)$/.exec(s);
            return anchor(m[1], m[2]);
          }
          return s.startsWith('**') ? h('strong', {}, s.slice(2, -2)) : h('em', {}, s.slice(1, -1));
        });
      });
    }
    const cellsOf = function (l) { return l.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); }); };
    function blocks(value) {
      return L.show(value).split(/(```[\s\S]*?```)|\n\s*\n/).filter(function (b) { return b && b.trim(); }).map(function (b) {
        const code = /^```\w*\n?([\s\S]*?)```$/.exec(b);
        if (code) return h('pre', { class: 'ui-code' }, code[1].replace(/\n$/, ''));
        const lines = b.split('\n').filter(function (l) { return l.trim(); });
        const head = /^#{1,4}\s+(.+)$/.exec(lines[0]);
        if (head) return [h('h3', { class: 'ui-h small' }, rich(head[1])), lines.length > 1 ? blocks(lines.slice(1).join('\n')) : null];
        if (lines.every(function (l) { return /^\s*>/.test(l); })) return h('blockquote', { class: 'ui-quote' }, blocks(lines.map(function (l) { return l.replace(/^\s*>\s?/, ''); }).join('\n')));
        if (lines.length > 1 && lines[0].indexOf('|') !== -1 && /^[\s|:-]*-[\s|:-]*$/.test(lines[1])) {
          return h('div', { class: 'giu-table-wrap' }, h('table', { class: 'giu-table ui-table' }, [
            h('thead', {}, h('tr', {}, cellsOf(lines[0]).map(function (c) { return h('th', {}, rich(c)); }))),
            h('tbody', {}, lines.slice(2).map(function (l) { return h('tr', {}, cellsOf(l).map(function (c) { return h('td', {}, rich(c)); })); }))
          ]));
        }
        if (lines.every(function (l) { return /^\s*\d+[.)]\s/.test(l); })) {
          return h('ol', { class: 'ui-list', start: parseInt(lines[0], 10) }, lines.map(function (l) { return h('li', {}, rich(l.replace(/^\s*\d+[.)]\s+/, ''))); }));
        }
        if (lines.every(function (l) { return /^\s*[-•*]\s/.test(l); })) {
          return h('ul', {}, lines.map(function (l) { return h('li', {}, rich(l.replace(/^\s*[-•*]\s+/, ''))); }));
        }
        return h('p', {}, lines.map(function (l, i) { return [i ? h('br') : null, rich(l)]; }));
      });
    }

    // ---------- components ----------

    const val = function (v, scope) { return E.resolve(v, scope); };
    // Props that hold data may name it without braces: "value": "total".
    const data = function (v, scope) {
      if (typeof v === 'string' && /^[A-Za-z_$][\w$.]*$/.test(v) && E.knows(v.replace(/^\$/, '').split('.')[0], scope)) return E.resolve(v, scope, true);
      if (typeof v === 'string' && v.indexOf('{') === -1 && /^[A-Za-z_]\w*\s*\(.*\)$/.test(v)) return E.resolve(v, scope, true);
      return E.resolve(v, scope);
    };
    const test = function (v, scope) {
      return E.truth(typeof v === 'string' && v.trim()[0] !== '{' ? E.resolve(v, scope, true) : E.resolve(v, scope));
    };
    const unitText = function (v, unit) {
      if (typeof v !== 'number' || !unit) return L.show(v);
      if (typeof unit === 'object') return L.show(v) + ' ' + L.show(unit);
      return /^[€$£¥]$/.test(unit) ? unit + L.show(v) : L.show(v) + (unit === '%' || unit === '°' ? '' : ' ') + unit;
    };
    const optionsOf = function (n, scope) {
      const list = data(n.options === undefined ? n.values : n.options, scope);
      return (Array.isArray(list) ? list : []).filter(function (o) { return o !== null && o !== undefined; }).map(function (o) { return isObj(o) ? { icon: o.icon, note: o.description || o.note || o.sub, value: o.value === undefined ? o.id === undefined ? o.label : o.id : o.value, label: o.label === undefined ? o.name === undefined ? L.show(o.value) : o.name : o.label } : { value: o, label: L.show(o) }; });
    };

    // Reads and writes what an input is bound to; without `bind` it keeps its own value.
    function binding(n, scope, path, start) {
      const bind = n.bind || (/^[A-Za-z_]\w*$/.test(String(n.id || n.name || '')) && E.knows(n.id || n.name, scope) ? n.id || n.name : '');
      return {
        get: function () {
          if (bind) return E.resolve(String(bind), scope, true);
          return has(local, path) ? local[path] : data(start, scope);
        },
        set: function (v) {
          if (bind) E.assign(bind, v, scope);
          else local[path] = v;
          const then = n.do || n.onChange;
          if (then) run(then, scope);
          else changed();
        }
      };
    }
    const same = function (a, b) { return a === b || (a !== null && b !== null && a !== undefined && b !== undefined && typeof a !== 'object' && String(a) === String(b)); };
    function field(n, scope, control, extra, value, below) {
      const label = val(n.label, scope);
      const error = P.check(n, scope, value);
      if (error) control.props['aria-invalid'] = 'true';
      return h('label', { class: 'ui-field' + (below ? ' ui-slide' : '') }, [label || extra ? h('span', { class: 'ui-field-top' }, [h('span', {}, [rich(label || ''), n.required ? h('span', { class: 'ui-required', title: 'Required' }, ' *') : null]), extra ? h('b', {}, extra) : null]) : null, control, below || null, error ? h('span', { class: 'ui-error', role: 'alert' }, error) : null]);
    }

    // How to lay out the options of a question: few and short in one track, others in a grid of equal
    // columns, long ones or with notes as rows. The columns halve, then stack, when the frame is narrow.
    function choices(list, many) {
      const size = function (s) { return s.replace(/[\u1100-\uffdc]/g, 'xx').length; };
      const count = list.length;
      const icon = list.some(function (o) { return o.icon; }) ? 24 : 0;
      let long = 1;
      let word = 1;
      list.forEach(function (o) {
        const text = L.show(o.label);
        long = Math.max(long, size(text));
        text.split(/[\s/-]+/).forEach(function (w) { word = Math.max(word, size(w)); });
      });
      const columns = function (n, need, gap) {
        const at = function (k) { return 'calc((100% - ' + (k - 1) * gap + 'px) / ' + k + ')'; };
        const from = function (k) { return '(' + Math.ceil(need * k + (k - 1) * gap) + 'px - 100%) * 999'; };
        const half = n > 3 ? Math.ceil(n / 2) : n === 3 && count > 3 ? 2 : 0;
        const sizes = [at(n)];
        if (half) sizes.push('min(' + at(half) + ', ' + from(n) + ')');
        if (n > 1) sizes.push('min(100%, ' + from(half || n) + ')');
        return 'repeat(auto-fill, minmax(max(' + sizes.join(', ') + '), 1fr))';
      };
      const wide = 560;
      const full = long * 7 + 18 + icon;
      const noted = list.some(function (o) { return o.note; });
      if (!many && !noted && count > 1 && (count < 5 || (long < 4 && count < 12)) && full * count <= wide) {
        return { name: ' track', columns: columns(count, Math.max(word * 8.6, Math.ceil(long / 2) * 7) + 12 + icon, 4) };
      }
      const need = full + 10 + (many ? 28 : 0);
      let n = Math.max(1, Math.min(4, count, Math.floor((wide + 8) / (need + 8))));
      if (n === 4 && count % 4 && count % 3 === 0) n = 3;
      if (n > 2 && count % n === 1) n -= 1;
      if (noted || (n === 1 && count > 1)) return { name: ' rows marks', marks: true };
      return { name: many ? ' marks' : '', marks: many, columns: columns(n, need, 8) };
    }

    const numbers = {}; // the inputs that have held a number
    const C = {
      col: function (n, scope, path) { return h('div', { class: 'ui-col', style: gap(n) }, [heading(n, scope), kids(n, scope, path)]); },
      row: function (n, scope, path) {
        if (onlyKpis(n, scope, path)) return C.kpis({ items: kidsOf(n) }, scope, path);
        const align = { top: 'flex-start', start: 'flex-start', bottom: 'flex-end', end: 'flex-end', center: 'center', stretch: 'stretch' }[n.align];
        const justify = { between: 'space-between', center: 'center', end: 'flex-end', right: 'flex-end', 'space-between': 'space-between' }[n.justify];
        return h('div', { class: 'ui-row' + (justify === 'space-between' ? ' ui-between' : ''), style: Object.assign(gap(n), { 'align-items': align, 'justify-content': justify }) }, loose(n, scope, path));
      },
      grid: function (n, scope, path) {
        if (onlyKpis(n, scope, path)) return C.kpis({ items: kidsOf(n) }, scope, path);
        const cols = Number(n.columns || n.cols);
        // As many columns as asked, fewer when they would be too narrow.
        const min = cols > 0 ? 'max(' + (cols > 3 ? 90 : 130) + 'px, calc((100% - ' + (cols - 1) * 12 + 'px) / ' + cols + '))' : (Number(n.min) || 180) + 'px';
        return h('div', { class: 'ui-grid', style: Object.assign(gap(n), { 'grid-template-columns': 'repeat(auto-fill, minmax(min(100%, ' + min + '), 1fr))' }) }, loose(n, scope, path));
      },
      card: function (n, scope, path) {
        const tone = color(val(n.color, scope));
        const on = n.selected !== undefined && test(n.selected, scope);
        const inner = [n.photo ? C.photo({ query: n.photo, alt: n.title }, scope) : null, heading(n, scope, tone), pill(n, scope), n.value !== undefined ? h('div', { class: 'ui-text big', style: { color: tone || undefined } }, rich(val(n.value, scope))) : null, n.text ? h('div', { class: 'ui-text' }, blocks(val(n.text, scope))) : null, kids(n, scope, path)];
        if (!n.do) return h('div', { class: 'ui-card' + (on ? ' on' : '') }, inner);
        const act = function (e) {
          // A button or an input inside the card does its own job only.
          const own = e.target.closest && e.target.closest('button, input, select, textarea, a, label');
          if (own && own !== e.currentTarget && e.currentTarget.contains(own)) return;
          if (e.type === 'keydown') {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
          }
          run(n.do, scope);
        };
        return h('div', { class: 'ui-card press' + (on ? ' on' : ''), role: 'button', tabindex: '0', 'aria-pressed': n.selected !== undefined ? String(on) : undefined, on: { click: act, keydown: act } }, inner);
      },
      // A tinted block: one thing in a small figure. Without a colour or a text it only groups.
      box: function (n, scope, path) {
        const tone = color(val(n.color, scope));
        const title = val(n.title === undefined ? n.label : n.title, scope);
        const inside = kids(n, scope, path);
        const own = n.text !== undefined && !inside.length ? n.text : undefined;
        if (!tone && title === undefined && n.value === undefined && own === undefined) return C.col(n, scope, path);
        // A short text alone is the block's name.
        const alone = title === undefined && n.value === undefined && !inside.length;
        return h('div', { class: 'ui-box' + (n.align === 'left' ? ' left' : ''), style: tone ? { background: tone + '26', 'border-color': tone + '59' } : {} }, [
          title !== undefined ? h('strong', {}, rich(title)) : null,
          pill(n, scope),
          n.value !== undefined ? h('b', { style: tone ? { color: tone } : {} }, rich(val(n.value, scope))) : null,
          own !== undefined ? (alone && !/\n/.test(L.show(own)) ? h('span', {}, rich(val(own, scope))) : h('div', { class: 'ui-text' }, blocks(val(own, scope)))) : null,
          n.note !== undefined ? h('div', { class: 'ui-text' }, rich(val(n.note, scope))) : null,
          inside
        ]);
      },
      arrow: function (n, scope) {
        const way = { left: '←', right: '→', up: '↑', down: '↓', both: '↔' }[n.direction || n.to] || '↓';
        const label = textOf(n);
        const own = L.show(val(n.sign, scope)).trim();
        const sign = L.operator(own) || own.slice(0, 12);
        // One that points sideways turns when the blocks are one under the other.
        return h('div', { class: 'ui-arrow' + (sign ? ' sign' : '') + (/^[←→↔⇐⇒⇔⟵⟶⟷]$/.test(sign || way) ? ' turn' : '') }, [h('i', {}, sign || way), label ? h('small', {}, rich(val(label, scope))) : null]);
      },
      // Blocks with an arrow between each two: down, or side by side ("right"/"left"). `sign` puts another symbol there.
      flow: function (n, scope, path) {
        const src = kidsOf(n).length ? kidsOf(n) : n.steps;
        const way = /^(?:right|left|horizontal|row)$/.test(n.direction) ? (n.direction === 'left' ? 'left' : 'right') : n.direction === 'up' ? 'up' : 'down';
        const out = [];
        const blocks = [];
        const labels = [];
        const list = spread(typeof src === 'string' ? data(src, scope) : src, scope, path);
        let between = null; // an item that is only a sign, waiting for the next block
        list.forEach(function (s, i) {
          const x = isObj(s.node) ? s.node : { text: s.node };
          const read = function (v) { return v === undefined || v === null || typeof v === 'object' ? '' : L.show(val(v, s.scope)); };
          const arrow = typeOf(x) === 'arrow';
          if (blocks.length && !between && i < list.length - 1 && (arrow || !kidsOf(x).length)) {
            const names = [x.title === undefined ? x.label : x.title, x.value, x.text, x.note].map(read).filter(Boolean);
            const sign = arrow ? read(x.sign) : L.operator(names[0]);
            if (arrow || sign) {
              between = { sign: sign, text: (arrow ? names : names.slice(1)).join(' ') };
              return;
            }
          }
          if (blocks.length) {
            const sign = read(x.sign) || (between && between.sign) || read(n.sign);
            const label = read(x.via) || (between ? between.text : '');
            labels.push(sign.length > label.length ? sign : label);
            out.push(C.arrow({ direction: way, sign: sign, text: label }, s.scope));
          }
          between = null;
          blocks.push({ title: read(x.title === undefined ? x.label : x.title), value: read(x.value), text: [x.text, x.note].map(read).join(' ').trim(), rich: Boolean(kidsOf(x).length || (x.type || x.component || 'box') !== 'box') });
          out.push(isObj(s.node) && (s.node.type || s.node.component) ? node(s.node, s.scope, s.path) : C.box(isObj(s.node) ? s.node : { text: s.node }, s.scope, s.path));
        });
        if (way !== 'left' && way !== 'right') return h('div', { class: 'ui-flow ui-wide' }, out);
        return h('div', { class: 'ui-flow-fit ui-wide' }, h('div', { class: 'ui-flow side w' + L.sideWidth(blocks, labels) }, out));
      },
      // Rows of blocks after a label, in columns that line up: what belongs to what, before/after.
      lanes: function (n, scope, path) {
        const rows = spread(n.rows || n.lanes || kidsOf(n), scope, path).filter(function (s) { return isObj(s.node); });
        const cellsOf = rows.map(function (s, i) {
          const src = s.node.items || s.node.cells || s.node.values || [];
          return spread(typeof src === 'string' ? data(src, s.scope) : src, s.scope, path + '.' + i);
        });
        const size = function (c) { return isObj(c.node) ? Math.max(1, Math.min(24, Number(c.node.span) || 1)) : 1; };
        const wide = Math.max.apply(null, [1].concat(cellsOf.map(function (cells) { return cells.reduce(function (t, c) { return t + size(c); }, 0); })));
        const out = [];
        rows.forEach(function (s, i) {
          const label = s.node.label === undefined ? s.node.title : s.node.label;
          const cell = h('span', { class: 'ui-lane', style: { 'grid-row': String(i + 1) } }, label === undefined ? null : s.node.color ? C.badge({ text: label, color: s.node.color }, s.scope) : rich(val(label, s.scope)));
          out.push(cell);
          let at = 2;
          cellsOf[i].forEach(function (c) {
            const x = isObj(c.node) ? c.node : { text: c.node };
            const span = size(c);
            if (c.node !== '' && !x.empty) out.push(h('div', { style: { display: 'grid', 'grid-row': String(i + 1), 'grid-column': at + ' / span ' + span } }, C.box(Object.assign({ color: s.node.color }, x, { type: 'box' }), c.scope, c.path)));
            at += span;
          });
        });
        return h('div', { class: 'ui-lanes ui-wide', style: { 'grid-template-columns': 'max-content repeat(' + Math.min(wide, 24) + ', minmax(' + (wide > 8 ? 34 : 44) + 'px, 1fr))' } }, out);
      },
      carousel: function (n, scope, path) { return h('div', { class: 'ui-carousel ui-wide', tabindex: '0', role: 'group', 'aria-label': val(n.label || n.title, scope) || 'Carousel' }, loose(n, scope, path)); },
      tabs: function (n, scope, path) {
        const list = (Array.isArray(n.tabs) ? n.tabs : kidsOf(n)).filter(isObj);
        if (!list.length) return null;
        const at = binding(n, scope, path, 0);
        const names = list.map(function (t) { return L.show(val(t.label === undefined ? t.title : t.label, scope)); }).map(function (x, k) { return x.trim() ? x : String(k + 1); });
        const now = at.get();
        let i = names.findIndex(function (x, k) { return same(now, list[k].value !== undefined ? list[k].value : x); });
        if (i === -1) i = Math.max(0, Math.min(list.length - 1, Number(now) || 0));
        const open = list[i];
        return h('div', { class: 'ui-col ui-wide' }, [
          h('div', { class: 'ui-tabs' }, names.map(function (name, k) {
            return h('button', { type: 'button', class: k === i ? 'active' : '', 'aria-pressed': String(k === i), on: { click: function () { at.set(list[k].value !== undefined ? list[k].value : n.bind ? name : k); } } }, name);
          })),
          open ? h('div', { class: 'ui-col' }, open.type && !kidsOf(open).length ? node(open, scope, path + '.' + i) : kids(open, scope, path + '.' + i)) : null
        ]);
      },
      more: function (n, scope, path) {
        const open = has(local, path) ? local[path] : Boolean(n.open);
        return h('details', { class: 'ui-more ui-wide', open: open, on: { toggle: function (e) { if (Boolean(local[path]) !== e.target.open) { local[path] = e.target.open; save(); } } } }, [
          h('summary', {}, rich(val(n.title || n.label || 'More', scope))), h('div', { class: 'ui-col' }, [n.text ? h('div', { class: 'ui-text' }, blocks(val(n.text, scope))) : null, kids(n, scope, path)])
        ]);
      },
      divider: function () { return h('hr', { class: 'ui-divider' }); },
      spacer: function (n) { return h('div', { style: { height: Math.min(80, Number(n.size) || 8) + 'px', flex: '1' } }); },

      title: function (n, scope) { return h('h3', { class: 'ui-h' + (n.size === 'small' || n.type === 'h3' ? ' small' : '') }, rich(val(textOf(n), scope))); },
      text: function (n, scope) {
        const tone = color(val(n.color, scope));
        const size = n.size === 'big' || n.size === 'large' || n.size === 'xl' ? ' big' : n.muted || n.size === 'small' ? ' muted' : '';
        return h('div', { class: 'ui-text' + size, style: { color: tone || undefined, 'text-align': /^(?:center|right)$/.test(n.align) ? n.align : undefined } }, blocks(val(textOf(n), scope)));
      },
      // The line that closes a figure: what it shows, in one sentence.
      result: function (n, scope) {
        const tone = color(val(n.color, scope));
        return h('div', { class: 'ui-result', style: tone ? { color: tone } : {} }, [P.icon(val(n.icon, scope)) || '✓', h('span', {}, rich(val(textOf(n), scope)))]);
      },
      note: function (n, scope) { return h('div', { class: 'ui-text muted' }, blocks(val(textOf(n), scope))); },
      quote: function (n, scope) { return h('blockquote', { class: 'ui-quote ui-text' }, [blocks(val(textOf(n), scope)), n.by ? h('div', { class: 'ui-text muted' }, val(n.by, scope)) : null]); },
      math: function (n, scope) {
        const s = L.show(n.tex || textOf(n)).replace(/^\$+|\$+$/g, '');
        return tex('$$' + s + '$$');
      },
      badge: function (n, scope) {
        const tone = color(val(n.color, scope));
        return h('span', { class: 'giu-pill', style: tone ? { color: 'color-mix(in srgb, ' + tone + ' 70%, #e3e3e3)', background: tone + '26' } : {} }, [P.icon(val(n.icon, scope)), L.show(val(textOf(n), scope))]);
      },
      link: function (n, scope) {
        const url = String(val(n.url || n.href, scope) || '');
        return /^https:\/\//i.test(url) ? anchor(L.show(val(textOf(n), scope)) || url, url, 'ui-link') : h('span', {}, L.show(val(textOf(n), scope)));
      },
      list: function (n, scope, path) {
        const src = n.items === undefined ? data(n.data, scope) : n.items;
        const list = typeof src === 'string' ? data(src, scope) : src;
        const mark = n.icon || (Array.isArray(list) && list.some(function (x) { return isObj(x) && x.icon && !x.type; }));
        const pics = Array.isArray(list) && list.some(function (x) { return isObj(x) && x.photo && !x.type; });
        return h(n.ordered || n.numbered ? 'ol' : 'ul', { class: 'ui-list' + (pics ? ' pics' : mark ? ' ui-marks' : '') }, (Array.isArray(list) ? list : []).map(function (x, i) {
          if (isObj(x) && (x.type || x.each)) return repeat(x, scope, path + '.' + i).map(function (v) { return h('li', {}, mark ? [P.icon(val(x.icon || n.icon, scope)), v] : v); });
          if (isObj(x) && x.title && (x.text || x.photo || x.badge || kidsOf(x).length)) {
            return h('li', {}, [
              x.photo ? h('div', { class: 'ui-thumb' }, C.photo({ query: x.photo, alt: x.title }, scope)) : P.icon(val(x.icon || n.icon, scope)),
              h('div', {}, [h('strong', {}, rich(val(x.title, scope))), x.text ? h('div', { class: 'ui-text' }, blocks(val(x.text, scope))) : null, kidsOf(x).length ? C.list({ items: kidsOf(x) }, scope, path + '.' + i) : null, pill(x, scope)])
            ]);
          }
          if (isObj(x)) return h('li', {}, [P.icon(val(x.icon || n.icon, scope)), h('span', {}, [rich(val(textOf(x), scope)), x.note ? h('small', { class: 'ui-sub' }, [' ', rich(val(x.note, scope))]) : null])]);
          return h('li', {}, mark ? [P.icon(val(n.icon, scope)), h('span', {}, rich(val(x, scope)))] : rich(val(x, scope)));
        }));
      },
      steps: function (n, scope, path) {
        const list = spread(kidsOf(n).length ? kidsOf(n) : n.steps, scope, path);
        // Numbers, unless the steps are dated.
        const timed = /^timeline$/i.test(n.type) || list.some(function (s) { return isObj(s.node) && s.node.time; });
        return h('ol', { class: 'ui-steps ui-wide' + ((n.numbered === undefined ? !timed : n.numbered) ? ' num' : '') }, list.map(function (s) {
          const x = isObj(s.node) ? s.node : { text: s.node };
          return keyed(s.path, h('li', {}, [
            x.time ? h('div', { class: 'ui-text muted' }, rich(val(x.time, s.scope))) : null,
            x.type ? node(x, s.scope, s.path) : [heading(x, s.scope), x.badge !== undefined ? C.badge({ text: x.badge, color: x.color || 'blue' }, s.scope) : null, x.text ? h('div', { class: 'ui-text' }, blocks(val(x.text, s.scope))) : null, kids(x, s.scope, s.path)]
          ]));
        }));
      },

      button: function (n, scope) {
        const kind = { primary: ' main', main: ' main', solid: ' main', ghost: ' plain', plain: ' plain', text: ' plain', danger: ' danger' }[n.style || n.variant || (n.primary ? 'main' : '')] || '';
        const pic = P.icon(val(n.icon, scope));
        const label = L.show(val(n.label === undefined ? (pic ? n.text : textOf(n)) : n.label, scope)) || (pic ? '' : '…');
        return h('button', {
          type: 'button', class: 'ui-btn' + kind, title: n.title ? L.show(val(n.title, scope)) : undefined, 'aria-label': label ? undefined : L.show(val(n.title || n.icon, scope)), disabled: n.disabled !== undefined && test(n.disabled, scope),
          on: { click: function () { run(n.do || n.action || n.onClick, scope); } }
        }, [pic, label]);
      },
      input: function (n, scope, path) {
        const at = binding(n, scope, path, n.value);
        const now = at.get();
        // Emptied, a number is null: the input stays one for numbers.
        if (typeof now === 'number' || (has(first, n.bind) && typeof first[n.bind] === 'number')) numbers[path] = true;
        const numeric = n.type === 'number' || n.kind === 'number' || typeof now === 'number' || ((now === null || now === undefined) && has(numbers, path));
        const enter = n.submit || n.onEnter;
        return field(n, scope, h('input', {
          type: numeric ? 'number' : /^(?:email|tel|url|password)$/.test(n.kind) && n.kind !== 'password' ? n.kind : 'text', value: at.get(), min: val(n.min, scope), max: val(n.max, scope), step: numeric ? val(n.step, scope) || 'any' : undefined,
          placeholder: val(n.placeholder, scope), maxlength: numeric ? undefined : 500, 'aria-label': n.label ? undefined : val(n.placeholder, scope) || n.bind,
          on: {
            input: function (e) { at.set(numeric ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value); },
            keydown: function (e) { if (e.key === 'Enter' && enter && !e.isComposing) run(enter, scope); }
          }
        }), n.unit && numeric ? val(n.unit, scope) : '', at.get());
      },
      textarea: function (n, scope, path) {
        const at = binding(n, scope, path, n.value);
        return field(n, scope, h('textarea', { value: at.get(), placeholder: val(n.placeholder, scope), maxlength: 4000, on: { input: function (e) { at.set(e.target.value); } } }), '', at.get());
      },
      date: function (n, scope, path) {
        const at = binding(n, scope, path, n.value);
        return field(n, scope, h('input', { type: 'date', value: at.get(), min: val(n.min, scope), max: val(n.max, scope), on: { input: function (e) { at.set(e.target.value); } } }), '', at.get());
      },
      slider: function (n, scope, path) {
        const at = binding(n, scope, path, n.value === undefined ? n.min : n.value);
        const lo = Number(val(n.min, scope)) || 0;
        const hi = n.max === undefined ? 100 : Number(val(n.max, scope));
        const now = Number(at.get()) || 0;
        const unit = val(n.unit, scope);
        // Under the track only the short units, which read as part of the number.
        const end = function (v) { return h('span', {}, unitText(v, /^[€$£¥%°]$/.test(unit) ? unit : '')); };
        return field(n, scope, h('input', { type: 'range', min: lo, max: hi, step: Number(val(n.step, scope)) || (Number.isInteger(lo) && Number.isInteger(hi) && hi - lo >= 5 ? 1 : (hi - lo) / 100 || 1), value: now, on: { input: function (e) { at.set(Number(e.target.value)); } } }), unitText(now, unit), undefined, h('span', { class: 'ui-ends', 'aria-hidden': 'true' }, [end(lo), end(hi)]));
      },
      select: function (n, scope, path) {
        const list = optionsOf(n, scope);
        const at = binding(n, scope, path, n.value === undefined && list.length ? list[0].value : n.value);
        const i = list.findIndex(function (o) { return same(o.value, at.get()); });
        return field(n, scope, h('select', { value: i === -1 ? '' : i, on: { change: function (e) { if (list[Number(e.target.value)]) at.set(list[Number(e.target.value)].value); } } }, [
          i === -1 ? h('option', { value: '' }, val(n.placeholder, scope) || '—') : null,
          list.map(function (o, k) { return h('option', { value: k }, L.show(o.label)); })
        ]), '', at.get());
      },
      // − number +: for a few people, portions, nights.
      stepper: function (n, scope, path) {
        const at = binding(n, scope, path, n.value === undefined ? n.min || 0 : n.value);
        const now = L.num(at.get()) || 0;
        // Amounts start from 0 unless the spec says otherwise.
        const lo = n.min === undefined ? (now < 0 ? -Infinity : 0) : L.num(val(n.min, scope));
        const hi = n.max === undefined ? Infinity : L.num(val(n.max, scope));
        const step = Math.abs(Number(val(n.step, scope))) || 1;
        const label = val(n.label === undefined ? n.title : n.label, scope);
        const unit = val(n.unit, scope);
        const name = L.show(label || unit || '');
        const move = function (sign, text, word) {
          const next = Math.max(lo, Math.min(hi, Math.round((now + sign * step) * 1e6) / 1e6));
          // Not `disabled`: the button would lose the keyboard focus at the end of the range.
          return h('button', { type: 'button', 'aria-label': (word + ' ' + name).trim(), 'aria-disabled': next === now ? 'true' : undefined, on: { click: function () { if (next !== now) at.set(next); } } }, text);
        };
        const error = P.check(n, scope, now);
        return h('div', { class: 'ui-field', role: 'group', 'aria-label': name || undefined }, [
          label && unit ? h('span', {}, rich(label)) : null,
          h('div', { class: 'ui-stepper' }, [
            move(-1, '−', 'Decrease'),
            h('div', { 'aria-live': 'polite' }, [h('b', {}, /^[€$£¥%°]$/.test(unit) ? unitText(now, unit) : L.show(now)), unit && !/^[€$£¥%°]$/.test(unit) ? rich(unit) : label && !unit ? rich(label) : null]),
            move(1, '+', 'Increase')
          ]),
          error ? h('span', { class: 'ui-error', role: 'alert' }, error) : null
        ]);
      },
      segmented: function (n, scope, path) {
        const list = optionsOf(n, scope);
        const at = binding(n, scope, path, n.value === undefined && list.length ? list[0].value : n.value);
        const now = at.get();
        // Bound to a list, several can be chosen.
        const many = Array.isArray(now);
        const look = choices(list, many);
        const label = val(n.label, scope);
        return h('div', { class: 'ui-field', role: 'group', 'aria-label': label ? L.show(label) : undefined }, [
          label ? h('span', {}, rich(label)) : null,
          h('div', { class: 'ui-seg' + look.name, style: look.columns ? { 'grid-template-columns': look.columns } : {} }, list.map(function (o) {
            const on = many ? now.some(function (x) { return same(x, o.value); }) : same(now, o.value);
            return h('button', { type: 'button', class: on ? 'active' : '', 'aria-pressed': String(on), on: { click: function () { at.set(!many ? o.value : on ? now.filter(function (x) { return !same(x, o.value); }) : now.concat([o.value])); } } }, [
              look.marks ? h('span', { class: 'ui-mark' + (many ? ' box' : ''), 'aria-hidden': 'true' }) : null, P.icon(o.icon), h('span', {}, [L.show(o.label) || '–', o.note ? h('small', {}, L.show(o.note)) : null])
            ]);
          })),
          (function (e) { return e ? h('span', { class: 'ui-error', role: 'alert' }, e) : null; })(P.check(n, scope, now))
        ]);
      },
      toggle: function (n, scope, path) {
        const at = binding(n, scope, path, n.value === undefined ? n.checked : n.value);
        const now = at.get();
        // Bound to a list with a `value`: ticking adds the value to the list.
        const many = Array.isArray(now) && n.value !== undefined;
        const mine = many ? val(n.value, scope) : null;
        const on = many ? now.some(function (x) { return same(x, mine); }) : Boolean(now);
        return h('label', { class: 'ui-check' + (on && n.strike ? ' done' : '') }, [
          h('input', { type: 'checkbox', checked: on, on: { change: function (e) { at.set(!many ? e.target.checked : e.target.checked ? now.concat([mine]) : now.filter(function (x) { return !same(x, mine); })); } } }),
          h('span', {}, [rich(val(textOf(n), scope)), n.required ? h('span', { class: 'ui-required' }, ' *') : null, (function (e) { return e ? h('span', { class: 'ui-error', role: 'alert' }, ' ' + e) : null; })(P.check(n, scope, on))])
        ]);
      },
      timer: function (n, scope, path) {
        const at = n.bind ? binding({ bind: n.bind }, scope, path) : null;
        const seconds = Math.max(1, Math.min(86400, Number(val(n.seconds, scope)) || Number(val(n.minutes, scope)) * 60 || 60));
        const v = part('timer', { seconds: seconds, label: L.show(val(textOf(n), scope)) }, function (el, d) { startTimer(el, d); }, 'ui-timer');
        v.ready = function (el) {
          el.giuEnd = function () { run(n.do, scope); };
          el.giuTick = at ? function (left) { if (at.get() !== left) at.set(left); } : null;
        };
        return v;
      },

      kpi: function (n, scope) {
        const tone = color(val(n.color, scope));
        return h('div', { class: 'giu-kpi' }, [
          h('div', { class: 'giu-kpi-label' }, [mark(n, scope, tone), rich(val(n.label === undefined ? n.title : n.label, scope))]),
          h('div', { class: 'giu-kpi-value' }, unitText((function (v) { return typeof v === 'string' && /^-?\d+(?:\.\d+)?$/.test(v) ? Number(v) : v; })(data(n.value, scope)), val(n.unit, scope))),
          n.sub ? h('div', { class: 'giu-kpi-sub' }, rich(val(n.sub, scope))) : null
        ]);
      },
      kpis: function (n, scope, path) {
        return h('div', { class: 'giu-kpis ui-wide' }, spread(n.kpis || kidsOf(n), scope, path).map(function (s) { return isObj(s.node) ? guard(C.kpi, s.node, s.scope, s.path) : null; }));
      },
      meter: function (n, scope) {
        const now = L.num(data(n.value, scope));
        const max = n.max === undefined ? 100 : L.num(data(n.max, scope));
        const at = Math.max(0, Math.min(100, max ? (now / max) * 100 : 0)) || 0;
        const right = n.show !== undefined ? L.show(val(n.show, scope)) : unitText(now, val(n.unit, scope) || (n.max === undefined ? '%' : '')) + (n.max !== undefined && !n.unit ? ' / ' + L.show(max) : '');
        return h('div', { class: 'giu-meter ui-wide', role: 'img', 'aria-label': L.show(val(n.label, scope)) + ' ' + right }, [
          h('div', {}, [h('span', {}, rich(val(n.label, scope) || '')), h('b', {}, right)]),
          h('span', {}, h('i', { style: { width: at + '%', background: color(val(n.color, scope)) || undefined } }))
        ]);
      },
      meters: function (n, scope, path) {
        return h('div', { class: 'ui-wide' }, spread(n.meters || n.bars || kidsOf(n), scope, path).map(function (s) { return isObj(s.node) ? guard(C.meter, s.node, s.scope, s.path) : null; }));
      },
      chart: function (n, scope) {
        const kind = String(val(n.kind || n.chart || n.chartType, scope) || 'bar').toLowerCase();
        const rows = data(n.data, scope);
        let labels = data(n.labels, scope);
        let sets = data(n.datasets || n.series, scope);
        // Rows of objects: "data": "{sales}", "x": "month", "y": ["income", "costs"].
        if (Array.isArray(rows) && rows.length && isObj(rows[0]) && n.y) {
          const ys = Array.isArray(n.y) ? n.y : [n.y];
          labels = labels || rows.map(function (r) { return L.show(r[n.x || 'label']); });
          sets = ys.map(function (y) { return isObj(y) ? { label: y.label || y.key, color: y.color, data: rows.map(function (r) { return L.num(r[y.key]); }) } : { label: y, data: rows.map(function (r) { return L.num(r[y]); }) }; });
        }
        if (!Array.isArray(sets)) sets = [{ label: L.show(val(n.label || n.title, scope)), data: Array.isArray(rows) ? rows : data(n.values, scope) }];
        const unit = val(n.unit, scope);
        return part('chart', {
          type: { donut: 'doughnut', column: 'bar' }[kind] || (/^(?:bar|line|area|pie|doughnut|radar|scatter)$/.test(kind) ? kind : 'bar'),
          title: L.show(val(n.title, scope)), labels: Array.isArray(labels) ? labels.map(L.show) : [], marker: n.marker === undefined ? undefined : val(n.marker, scope),
          datasets: sets.filter(isObj).map(function (d) {
            const list = d.data || d.values;
            return { label: L.show(d.label || d.name) + (unit && String(d.label || d.name).indexOf('(') === -1 ? ' (' + unit + ')' : ''), color: color(d.color) || undefined, data: (Array.isArray(list) ? list : []).slice(0, 1000).map(function (x) { return isObj(x) && x.x !== undefined ? { x: L.num(x.x), y: L.num(x.y) } : x === null ? null : L.num(x); }) };
          })
        }, function (el, d) { giu.chart(el, d); });
      },
      table: function (n, scope, path) {
        const cols = data(n.columns, scope);
        const columns = (Array.isArray(cols) ? cols : []).map(function (c) { return isObj(c) ? c : { label: c, key: c }; });
        const src = [n.rows, n.data, n.items].find(function (x) { return x !== undefined && x !== null; });
        const list = Array.isArray(src) ? spread(src, scope, path) : (function (v) { return Array.isArray(v) ? v.slice(0, 500).map(function (r, i) { return { node: r, scope: scope, path: path + '.' + i, ready: true }; }) : []; })(data(src, scope));
        const cell = function (x, s, i) {
          if (isObj(x) && (x.type || x.component)) return h('td', {}, node(x, s.scope, s.path + '.' + i));
          const v = s.ready ? x : val(x, s.scope);
          return h('td', { class: typeof v === 'number' ? 'num' : undefined }, unitText(v, '') === '' ? '' : rich(unitText(v, columns[i] && columns[i].unit)));
        };
        const rows = list.map(function (s) {
          let r = s.node;
          if (isObj(r) && (r.row || r.cells)) r = r.row || r.cells;
          return keyed(s.path, h('tr', {}, Array.isArray(r) ? r.map(function (x, i) { return cell(x, s, i); }) : columns.map(function (c, i) { return cell(isObj(r) ? r[c.key] : null, s, i); })));
        });
        return h('div', { class: 'giu-table-wrap ui-wide' }, h('table', { class: 'giu-table ui-table' }, [
          columns.length ? h('thead', {}, h('tr', {}, columns.map(function (c) { return h('th', {}, rich(c.label)); }))) : null, h('tbody', {}, rows)
        ]));
      },
      scene: function (n, scope) {
        const shapes = data(n.shapes, scope);
        return part('scene', { shapes: Array.isArray(shapes) ? shapes : [], up: n.up }, function (el, d) { giu.scene(el, d); });
      },
      map: function (n, scope, path) {
        const src = n.markers || n.places || n.stops;
        const list = Array.isArray(src)
          ? spread(src, scope, path).map(function (s) { return val(s.node, s.scope); })
          : data(src, scope);
        return part('map', { markers: Array.isArray(list) ? list.map(function (m) { return isObj(m) ? Object.assign({}, m, { color: color(m.color) || undefined }) : m; }) : [], route: /^(?:walk|drive)$/.test(n.route) ? n.route : n.route !== undefined && test(n.route, scope), height: n.height }, media.map);
      },
      photo: function (n, scope) {
        const url = String(val(n.url || n.src, scope) || '');
        const alt = L.show(val(n.alt || n.caption || n.query || n.label, scope));
        if (/^(?:https:\/\/|data:image\/)/.test(url)) {
          return part('image', { url: url, alt: alt }, function (el, d) {
            el.textContent = '';
            window.giuRenderBannerPhoto(el, d.url, d.alt);
          });
        }
        return part('photo', { query: L.show(val(n.query || n.alt, scope)), alt: alt, ratio: n.ratio }, media.photo);
      },
      flip: function (n, scope, path) {
        const on = Boolean(local[path]);
        const side = function (names) { return names.map(function (k) { return n[k]; }).find(function (x) { return x !== undefined && x !== null && x !== ''; }) || '…'; };
        return h('button', { type: 'button', class: 'ui-flip' + (on ? ' on' : ''), 'aria-pressed': String(on), 'aria-live': 'polite', on: { click: function () { local[path] = !on; changed(); } } }, rich(val(side(on ? ['back', 'answer', 'definition', 'value'] : ['front', 'question', 'term', 'title', 'label', 'text']), scope)));
      },
      celebrate: function (n, scope, path) { return { tag: 'span', props: {}, kids: null, kind: 'celebrate', data: path, render: function () { if (drawn) confetti(); } }; }
    };

    const api = {
      window: window, document: document, h: h, part: part, val: val, data: data, test: test, show: L.show, num: L.num, rich: rich, blocks: blocks, color: color, spread: spread,
      kids: kids, heading: heading, binding: binding, local: local, changed: changed, run: run, copy: copyText, media: media, components: C
    };
    const P = more(api);
    api.icon = P.icon;
    const B = moreBlocks(api);
    Object.assign(C, P.components, B.components);
    Object.assign(TYPES, P.aliases, B.aliases);
    E.add(P.functions);

    function textOf(n) {
      return [n.text, n.label, n.title, n.value, n.content, n.name].find(function (x) { return x !== undefined && x !== null && typeof x !== 'object'; });
    }
    function pill(n, scope) {
      return n.badge === undefined ? null : C.badge({ text: n.badge, color: n.badgeColor || n.color || 'blue' }, scope);
    }
    // The colour of a card or a number is a dot before its title, or on the icon.
    function mark(n, scope, tone) {
      const pic = P.icon(val(n.icon, scope));
      if (pic) return [tone ? h('span', { style: { color: tone } }, pic) : pic, ' '];
      return tone ? h('span', { class: 'ui-dot', 'aria-hidden': 'true', style: { background: tone } }) : null;
    }
    function heading(n, scope, tone) {
      if (!n.title && !n.subtitle) return null;
      return h('div', {}, [n.title ? h('h3', { class: 'ui-h small' }, [mark(n, scope, tone), rich(val(n.title, scope))]) : null, n.subtitle ? h('p', { class: 'ui-sub' }, rich(val(n.subtitle, scope))) : null]);
    }
    function gap(n) {
      const g = Number(n.gap);
      return g >= 0 && g <= 40 && n.gap !== undefined ? { gap: g + 'px' } : {};
    }

    // Applies `if` and `each` to a list: [{node, scope, path}].
    function spread(list, scope, path) {
      const out = [];
      (Array.isArray(list) ? list : [list]).forEach(function (n, i) {
        const at = path + '.' + i;
        if (n === null || n === undefined) return;
        if (!isObj(n) || !(n.each || n.if !== undefined || n.show_if !== undefined)) {
          out.push({ node: n, scope: scope, path: at });
          return;
        }
        const when = n.if !== undefined ? n.if : n.show_if;
        if (!n.each) {
          if (test(when, scope)) out.push({ node: n, scope: scope, path: at });
          return;
        }
        const from = typeof n.each === 'string' ? E.resolve(n.each, scope, true) : E.resolve(n.each, scope);
        const items = typeof from === 'number' ? Array.from({ length: Math.max(0, Math.min(500, from)) }, function (_, k) { return k + 1; }) : Array.isArray(from) ? from.slice(0, 500) : [];
        const name = n.as || 'item';
        const only = n.type || n.component || n.row || n.cells ? n : n.item || n.template || (kidsOf(n).length === 1 ? kidsOf(n)[0] : n);
        items.forEach(function (x, k) {
          const vars = { i: k, index: k };
          const refs = {};
          vars[name] = x;
          refs[name] = { list: from, at: k };
          const inner = { vars: vars, refs: refs, up: scope };
          if (when === undefined || test(when, inner)) out.push({ node: only, scope: inner, path: at + ':' + k });
        });
      });
      return out;
    }
    function repeat(n, scope, path) {
      return spread([n], scope, path).map(function (s) { return node(s.node, s.scope, s.path); });
    }
    function loose(n, scope, path) {
      return spread(kidsOf(n), scope, path).map(function (s) { return node(s.node, s.scope, s.path); });
    }
    const kindOf = function (s) { return s && isObj(s.node) ? typeOf(s.node) : ''; };
    function onlyKpis(n, scope, path) {
      const list = spread(kidsOf(n), scope, path);
      return list.length > 0 && list.every(function (s) { return kindOf(s) === 'kpi'; });
    }
    // Questions that follow each other become one panel, with the buttons right after them, and
    // numbers that follow each other one group. Paths stay those of the spec. A question alone has
    // the same wrapper, so it keeps its element when a second one streams in.
    function kids(n, scope, path) {
      const list = spread(kidsOf(n), scope, path);
      const draw = function (s) { return node(s.node, s.scope, s.path); };
      const asks = function (k) { return has(INPUTS, kindOf(list[k])); };
      const out = [];
      let i = 0;
      while (i < list.length) {
        const run = [];
        if (asks(i)) {
          // A line between two questions is there already.
          while (asks(i) || (kindOf(list[i]) === 'divider' && asks(i + 1))) {
            if (asks(i)) run.push(draw(list[i]));
            i += 1;
          }
          const one = run.length === 1;
          const ends = [];
          while (!one && kindOf(list[i]) === 'button') {
            ends.push(draw(list[i]));
            i += 1;
          }
          out.push(group(h('div', { class: 'ui-ask' + (one ? ' one' : '') }, [run, ends.length ? h('div', { class: 'ui-ask-end' }, ends) : null])));
        } else if (kindOf(list[i]) === 'kpi') {
          while (kindOf(list[i]) === 'kpi') {
            run.push(draw(list[i]));
            i += 1;
          }
          out.push(group(h('div', { class: 'giu-kpis ui-wide' }, run)));
        } else {
          out.push(draw(list[i]));
          i += 1;
        }
      }
      return out;
    }

    let unknown = [];
    let faults = [];
    let depth = 0;
    let parts = 0;
    function guard(make, n, scope, path) {
      parts += 1;
      if (depth > 40 || parts > 5000) {
        faults.push(depth > 40 ? 'components nested too deeply' : 'too many components');
        return null;
      }
      depth += 1;
      try {
        return keyed(path, make(n, scope, path));
      } catch (_) {
        return keyed(path, h('div', { class: 'ui-bad' }, 'This part could not be shown.'));
      } finally {
        depth -= 1;
      }
    }
    function node(n, scope, path) {
      if (Array.isArray(n)) return h('div', { class: 'ui-col' }, kids({ items: n }, scope, path));
      if (!isObj(n)) return h('div', { class: 'ui-text' }, blocks(val(n, scope)));
      const type = typeOf(n);
      // Unknown component: show what it holds.
      if (!has(C, type) && type) unknown.push('component "' + (n.type || n.component) + '"');
      const make = has(C, type) ? C[type] : kidsOf(n).length ? C.col : textOf(n) !== undefined ? C.text : null;
      if (!make) faults.push('a component without a type');
      return make ? guard(make, n, scope, path) : null;
    }

    function startTimer(el, d) {
      if (el.giuStop) el.giuStop();
      let left = d.seconds;
      let ends = 0;
      let tick = null;
      el.textContent = '';
      const time = document.createElement('b');
      const go = document.createElement('button');
      const again = document.createElement('button');
      go.type = again.type = 'button';
      go.className = 'ui-btn main';
      again.className = 'ui-btn';
      again.textContent = '↺';
      again.title = 'Restart';
      const show = function () {
        const s = Math.ceil(left);
        time.textContent = (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
        go.textContent = tick ? 'Pause' : 'Start';
        go.disabled = left <= 0;
        el.classList.toggle('over', left <= 0);
        if (el.giuTick && (tick || left !== d.seconds)) el.giuTick(s);
      };
      const stop = function () {
        clearInterval(tick);
        tick = null;
      };
      go.addEventListener('click', function () {
        if (tick) {
          stop();
        } else {
          ends = Date.now() + left * 1000;
          tick = setInterval(function () {
            left = Math.max(0, (ends - Date.now()) / 1000);
            if (left <= 0) {
              stop();
              if (el.giuEnd) el.giuEnd();
            }
            show();
          }, 250);
        }
        show();
      });
      again.addEventListener('click', function () {
        stop();
        left = d.seconds;
        show();
      });
      el.giuStop = stop;
      if (d.label) el.appendChild(document.createTextNode(d.label));
      [time, go, again].forEach(function (x) { el.appendChild(x); });
      show();
    }

    function confetti() {
      if (!document.body.animate || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
      const tones = ['#8b5cf6', '#22d3ee', '#34d399', '#fbbf24', '#f472b6'];
      for (let i = 0; i < 40; i += 1) {
        const bit = document.createElement('i');
        bit.setAttribute('aria-hidden', 'true');
        bit.style.cssText = 'position:fixed;top:-10px;width:8px;height:8px;z-index:60;pointer-events:none;left:' + Math.random() * 100 + '%;background:' + tones[i % tones.length];
        document.body.appendChild(bit);
        bit.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + (Math.random() * 120 - 60) + 'px,' + (window.innerHeight * 0.8) + 'px) rotate(' + Math.random() * 720 + 'deg)', opacity: 0 }], { duration: 1200 + Math.random() * 900, easing: 'ease-in' })
          .onfinish = function () { bit.remove(); };
      }
    }

    const host = document.getElementById('ui-root');
    let tree = [];
    let drawn = false;
    function draw() {
      E.begin();
      parts = 0;
      unknown = [];
      faults = [];
      const next = flat([
        spec.title || spec.subtitle ? h('div', { class: 'ui-head' }, [spec.title ? h('h2', { class: 'ui-h ui-title' }, rich(val(spec.title, null))) : null, spec.subtitle ? h('p', { class: 'ui-sub' }, rich(val(spec.subtitle, null))) : null]) : null,
        kids({ items: spec.ui }, null, 'r')
      ]);
      if (!next.slice(spec.title || spec.subtitle ? 1 : 0).some(filled)) faults.push('no content');
      if (!streaming) next.push.apply(next, flat(problems()));
      patch(host, tree, next);
      tree = next;
      drawParts(tree);
      drawn = true;
    }
    // Whether there is anything to see: a text, a picture, something to press.
    function filled(v) {
      if (v.text !== undefined) return Boolean(v.text.trim());
      return Boolean(v.kind) || /^(?:input|select|textarea|button|svg|img|hr)$/.test(v.tag) || (v.kids || []).some(filled);
    }
    // Gemini's mistakes, with a way to have them corrected.
    function problems() {
      const text = JSON.stringify(spec);
      const list = unknown.concat(E.problems().filter(function (p) {
        // A name that a button sets later is not a mistake.
        return !p.name || !(new RegExp('\\b' + p.name + '\\s*(?:=[^=]|\\+=|-=)|"bind":\\s*"' + p.name + '\\b')).test(text);
      }).map(function (p) { return p.name ? 'name "' + p.name + '"' : 'function ' + p.fn + '()'; }));
      const once = function (all) { return all.filter(function (x, i) { return all.indexOf(x) === i; }).slice(0, 5); };
      const some = (list.length ? ['unknown ' + once(list).join(', ')] : []).concat(once(faults));
      if (!some.length) return null;
      return h('div', { class: 'ui-row ui-fix' }, [
        h('span', { class: 'ui-text muted' }, 'Part of this widget may not work: ' + some.join('; ') + '.'),
        window.giuInsert ? h('button', { type: 'button', class: 'ui-btn plain', on: { click: function () {
          window.giuInsert('The `ui` block' + (spec.title ? ' "' + spec.title + '"' : '') + ' has mistakes: ' + some.join('; ') + '. Use only what the inline-ui skill documents and send the whole corrected block.');
          toast('Asking Gemini…');
        } } }, 'Ask Gemini to fix it') : null
      ]);
    }

    // Gemini wrote more: new components appear, and what the user changed stays.
    function update(next, done) {
      streaming = !done;
      const start = initial(next);
      const alike = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };
      Object.keys(start).forEach(function (k) {
        if (has(first, k) && alike(first[k], start[k])) return;
        if (!has(state, k) || !has(first, k) || alike(state[k], first[k])) state[k] = copy(start[k]);
        first[k] = start[k];
      });
      Object.keys(computed).forEach(function (k) { delete computed[k]; });
      Object.assign(computed, copy(next.computed));
      spec = next;
      draw();
    }
    draw();
    return { state: state, local: local, draw: draw, update: update };
  }

  const LUCIDE_TAG = '<script src="https://cdn.jsdelivr.net/npm/lucide@0.562.0/dist/umd/lucide.min.js" integrity="sha384-FmRlymRnpgjuKyAnwH4DftRjl+RqHOlfcw9k4xcpPyovclg/2RZRrvw7qe1koVCP" crossorigin="anonymous"></script>';

  // Whether a spec needs the chess code; sandbox.js mounts the widget again when that changes mid-stream.
  function uiNeedsChess(json) {
    return /"(?:chess\w*|movelist|evalbar|positionsummary)"|\b(?:bestMove|legalMoves|playMove)\(/i.test(json);
  }

  function buildUiHtml(spec, options) {
    const json = JSON.stringify(spec);
    // What comes later in the stream may need any of the libraries.
    const streaming = Boolean(options && options.streaming);
    const icons = streaming || /"icon"|"glyph"/i.test(json);
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${T.kitHead({ chart: streaming || /"chart"/i.test(json) })}
<style>${T.PHOTO_BANNER_CSS} ${T.MEDIA_CSS} ${UI_CSS} ${T.UI_PARTS_CSS} ${T.UI_BLOCKS_CSS}</style>
${icons ? LUCIDE_TAG : ''}
</head>
<body data-giu-fit>
  <div id="ui-root" class="ui-col"></div>
  ${T.PHOTO_BANNER_JS}
  ${T.MEDIA_JS}
  ${uiNeedsChess(json) ? `<script>${T.CHESS_JS}</script>` : ''}
  <script>
    (function () {
      var spec = ${json.replace(/</g, '\\u003c')};
      var saved = (window.giuState && window.giuState.initial) || {};
      var ui = null;
      var media = window.giuStartMedia(saved.local && saved.local.media, function () {
        ui.local.media = true;
        if (window.giuState) window.giuState.save({ state: ui.state, local: ui.local });
      });
      ui = (${giuUi.toString()})(window, document, spec, Object.assign((${T.giuUiLang.toString()})(), { plainMath: window.giuText && window.giuText.pieces }), window.giu, media, ${T.giuUiParts.toString()}, ${T.giuUiBlocks.toString()}, ${streaming});
      window.giuUpdate = ui.update;
    })();
  </script>
</body>
</html>`;
  }

  Object.assign(T, { giuUi, buildUiHtml, uiNeedsChess });
})(typeof globalThis !== 'undefined' ? globalThis : this);
