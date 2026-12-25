// Keyboard and screen-reader support shared by every built-in widget, plus the few looks they all
// share. sandbox.js adds it to the finished template, so templates only draw: anything clickable
// that isn't a button is made one here, `.active` buttons are announced as pressed, charts get a
// text description, and changing text (answers, steps, details) is read out.
(function (root) {
  'use strict';

  const T = (root.GeminiInlineTemplates = root.GeminiInlineTemplates || {});

  // Elements with a click handler that are not buttons.
  const CLICKABLE = '.sc-card-head, .sc-field, .exp-row, .sub-head, .branch-head, #graph-svg [data-node]';
  const TOGGLES = '[data-chart-type], [data-view], [data-style], #table-toggle-btn, .pl-btn, .tv-tab, .plan-tabs button, #sketch-btn, #filter-btn, #sc-all-btn, .q-opt';
  const LIVE = '#node-info, #tr-note, #sc-focus, #counter, #tbl-count, .q-exp';

  // The text a screen reader gets for a Chart.js chart: what it is and its values.
  function describeChart(title, type, labels, datasets) {
    const one = (v) => (v && typeof v === 'object' ? (v.x !== undefined ? v.x + ', ' + v.y : v.y) : v);
    const series = (datasets || []).slice(0, 6).map(function (d) {
      const data = (d.data || []).slice(0, 12).map(function (v, i) {
        const name = labels && labels[i] !== undefined ? String(labels[i]) + ' ' : '';
        return name + one(v);
      });
      const more = (d.data || []).length - data.length;
      return (d.label ? d.label + ': ' : '') + data.join('; ') + (more > 0 ? '; and ' + more + ' more' : '');
    });
    return ((title ? title + '. ' : '') + (type ? type + ' chart. ' : '') + series.join('. ')).slice(0, 900);
  }

  // Runs inside the widget, so it may use only its arguments and page globals.
  function giuA11y(CLICKABLE, TOGGLES, LIVE, describeChart) {
    const all = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
    const set = function (el, name, value) {
      if (el.getAttribute(name) !== value) el.setAttribute(name, value);
    };
    const heading = function () {
      const h = document.querySelector('h1, h2');
      return h ? h.textContent.trim() : '';
    };
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced && window.Chart && window.Chart.defaults) window.Chart.defaults.animation = false;

    const fillRange = function (el) {
      const min = Number(el.min || 0);
      const max = Number(el.max || 100);
      const at = max > min ? ((Number(el.value) - min) / (max - min)) * 100 : 0;
      el.style.setProperty('--giu-fill', at + '%');
    };
    document.addEventListener('input', function (e) { if (e.target.type === 'range') fillRange(e.target); }, true);

    function refresh() {
      all('input[type="range"]').forEach(fillRange);
      all(CLICKABLE).forEach(function (el) {
        set(el, 'role', 'button');
        set(el, 'tabindex', '0');
      });
      all(TOGGLES).forEach(function (el) {
        const on = el.classList.contains('active') || el.classList.contains('selected');
        // Single-answer quiz options are plain buttons, not switches.
        if (el.classList.contains('q-opt') && !/^[\u2610\u2611]/.test(el.textContent)) return;
        set(el, 'aria-pressed', String(on));
      });
      all(LIVE).forEach(function (el) { set(el, 'aria-live', 'polite'); });
      all('canvas').forEach(function (el) {
        const chart = window.Chart && window.Chart.getChart ? window.Chart.getChart(el) : null;
        set(el, 'role', 'img');
        const text = chart
          ? describeChart(heading(), chart.config.type, chart.data.labels, chart.data.datasets)
          : (heading() || 'Plot') + '. ' + all('#pl-legend > *').map(function (i) { return i.textContent.trim(); }).join(', ');
        set(el, 'aria-label', text);
      });
      all('#stage > svg, #mindmap, #radial-svg').forEach(function (el) {
        if (el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby')) return;
        set(el, 'role', 'img');
        const texts = Array.prototype.map.call(el.querySelectorAll('text, foreignObject'), function (t) { return t.textContent.trim(); }).filter(Boolean);
        if (texts.length) set(el, 'aria-label', 'Diagram: ' + texts.slice(0, 40).join(', ').slice(0, 600));
      });
      all('input, select, textarea').forEach(function (el) {
        if (el.hasAttribute('aria-label') || (el.labels && el.labels.length)) return;
        const near = el.parentElement ? el.parentElement.textContent.trim().slice(0, 80) : '';
        set(el, 'aria-label', el.getAttribute('placeholder') || el.title || near || 'Value');
      });
    }

    // Enter and Space work on what we turned into a button.
    document.addEventListener('keydown', function (e) {
      if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.closest) return;
      const el = e.target.closest(CLICKABLE);
      if (!el || el !== e.target) return;
      e.preventDefault();
      e.stopPropagation();
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    }, true);

    // Many widgets redraw on a click, which drops the keyboard focus. Put it back in its place.
    const FOCUSABLE = 'button, input, select, a[href], [tabindex="0"]';
    document.addEventListener('click', function (e) {
      const el = document.activeElement;
      if (e.detail !== 0 || !el || el === document.body) return;
      const at = all(FOCUSABLE).indexOf(el);
      setTimeout(function () {
        if (document.contains(el) && document.activeElement === el) return;
        if (document.activeElement && document.activeElement !== document.body) return;
        refresh();
        const list = all(FOCUSABLE);
        const next = document.contains(el) ? el : list[Math.min(at, list.length - 1)];
        if (next) next.focus({ preventScroll: true });
      }, 0);
    }, true);

    let timer = null;
    const later = function () {
      if (timer) return;
      timer = setTimeout(function () { timer = null; refresh(); }, 80);
    };
    const start = function () {
      refresh();
      new MutationObserver(later).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  }

  // One surface instead of a card inside the widget's own frame.
  const SHELLS = ['.oi-card', '.pl-card', '.tr-shell', '.sc-shell', '.q-shell', '.flow-shell', '.tv-shell', '.rc-shell'];
  // The areas drawings are made on: no box around them in the chat (giu-bare, sandbox.js).
  const CANVASES = ['#viewport', '#graph-svg', '#mindmap', '#radial-svg', '.pl-canvas-wrap', '.exp-tree'];
  // Inside the extension the toolbar shows the title (sandbox.js adds the class); a downloaded page
  // and a saved picture keep it.
  const TITLES = ['.oi-title', '.pl-title', '.tr-title', '.sc-title', '.q-title', '.flow-title', '.tv-title', '.rc-title', '.m-title', '.gantt-title', '.ui-title'];
  // Kit pages use it too (kit.js).
  const RANGE_CSS = `
  input[type="range"] {
    appearance: none; -webkit-appearance: none; height: 24px; background: transparent; border-radius: 999px; cursor: pointer;
  }
  input[type="range"]:focus-visible { outline: 2px solid #a78bfa; outline-offset: 2px; }
  input[type="range"]::-webkit-slider-runnable-track {
    height: 14px; border-radius: 999px;
    background: linear-gradient(to right, #4a4d50 var(--giu-fill, 0%), #282a2c var(--giu-fill, 0%));
  }
  input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none; width: 18px; height: 18px; margin-top: -2px; border-radius: 50%; background: #ffffff; border: 0;
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.22), 0 1px 3px rgba(0, 0, 0, 0.35);
  }`;
  const A11Y_CSS = `
  html { color-scheme: dark; }
  ${SHELLS.map((s) => `body > ${s}`).join(', ')} { background: transparent; border: 0; box-shadow: none; padding: 2px; border-radius: 0; }
  ${SHELLS.map((s) => `html:has(> body > ${s}), body:has(> ${s})`).join(', ')} { background: #131314; }
  button:focus-visible, a:focus-visible, input:focus-visible, select:focus-visible, [tabindex]:focus-visible {
    outline: 2px solid #a78bfa !important; outline-offset: 2px;
  }
  .giu-embedded :is(${TITLES.join(', ')}) { display: none; }
  .giu-bare :is(${CANVASES.join(', ')}) { background: transparent; border-color: transparent; }
  .giu-embedded .ui-head:has(> .ui-title:only-child) { display: none; }
  .giu-embedded .flow-head-row:has(> .flow-title:only-child) { display: none; }
  /* The browser's own dark slider has a white track. --giu-fill is set by the script below. */
  ${RANGE_CSS}
  [hidden] { display: none !important; }
  .giu-more {
    background: #282a2c; color: #c4c7c5; border: 1px solid #37393b; border-radius: 8px; padding: 4px 8px;
    font: inherit; font-size: 12px; cursor: pointer; max-width: 110px;
  }
  .giu-more.active { background: rgba(139, 92, 246, 0.24); border-color: #8b5cf6; color: #ede9fe; }
  [role="button"] { cursor: pointer; }
  button { transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease; }
  @media (prefers-reduced-motion: reduce) {
    /* 0s, not a tiny time: every element has "transition: all 0s", so any other duration would start
       a transition on each change, and Mermaid would measure the sizes of before. */
    *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0s !important; transition-delay: 0s !important; }
  }`;

  T.RANGE_CSS = RANGE_CSS;

  function addA11y(html, insert) {
    const args = [CLICKABLE, TOGGLES, LIVE].map((s) => JSON.stringify(s)).join(', ');
    const script = `<script>(${giuA11y.toString()})(${args}, ${describeChart.toString()});</script>`;
    // Styles go last in <head> so they win over the template's; the script waits for the body.
    const style = `<style id="giu-a11y">${A11Y_CSS}</style>`;
    const text = String(html);
    const at = text.search(/<\/head>/i);
    if (at === -1) return insert(text, `${style}\n${script}`);
    return `${text.slice(0, at)}${style}\n${script}\n${text.slice(at)}`;
  }

  Object.assign(T, { addA11y, describeChart });
})(typeof globalThis !== 'undefined' ? globalThis : this);
