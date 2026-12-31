import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const P = require('../src/shared/protocol.js');
globalThis.GeminiInlineUIProtocol = P;
require('../src/content/selectors.js');
require('../src/content/progress-store.js');
require('../src/sandbox/runtime-shim.js');
require('../src/sandbox/templates/base.js');

// Minimal DOM implementation sufficient to exercise detector.js, ui-mount.js,
// and runtime-shim.js without external dependencies.
function createMockDom() {
  class ClassList {
    constructor(el) {
      this.el = el;
      this.set = new Set();
    }
    _sync() {
      this.el._className = Array.from(this.set).join(' ');
    }
    add(...names) {
      names.filter(Boolean).forEach((n) => this.set.add(n));
      this._sync();
    }
    remove(...names) {
      names.filter(Boolean).forEach((n) => this.set.delete(n));
      this._sync();
    }
    toggle(name, force) {
      const has = this.set.has(name);
      const next = force === undefined ? !has : Boolean(force);
      if (next) this.set.add(name);
      else this.set.delete(name);
      this._sync();
      return next;
    }
    contains(name) {
      return this.set.has(name);
    }
  }

  function splitSelector(sel) {
    return sel.split(',').map((s) => s.trim()).filter(Boolean);
  }

  function matchesSimple(el, sel) {
    if (!el || el.nodeType !== 1) return false;
    if (sel === '*') return true;
    // Strip :not(...) for simple tests
    const notMatch = sel.match(/^(.*):not\(([^)]+)\)$/);
    if (notMatch) {
      if (matchesSimple(el, notMatch[2])) return false;
      return matchesSimple(el, notMatch[1]);
    }
    if (sel.startsWith('.')) {
      return el.classList.contains(sel.slice(1));
    }
    const attrIdx = sel.indexOf('[');
    if (attrIdx > 0 && sel.endsWith(']')) {
      const base = sel.slice(0, attrIdx);
      const attrPart = sel.slice(attrIdx);
      return matchesSimple(el, base) && matchesSimple(el, attrPart);
    }
    if (sel.startsWith('[')) {
      const m = sel.match(/^\[([^\]=]+)(?:="([^"]*)")?\]$/);
      if (!m) return false;
      if (!el.hasAttribute(m[1])) return false;
      return m[2] === undefined ? true : el.getAttribute(m[1]) === m[2];
    }
    const parts = sel.split('.');
    const tag = parts[0];
    if (tag && el.tagName !== tag.toUpperCase()) return false;
    for (let i = 1; i < parts.length; i += 1) {
      if (!el.classList.contains(parts[i])) return false;
    }
    return true;
  }

  function matchesSelector(el, selector) {
    return splitSelector(selector).some((part) => {
      const tokens = part.replace(/\s*>\s*/g, ' > ').split(/\s+/).filter(Boolean);
      if (tokens.length === 1) return matchesSimple(el, tokens[0]);
      if (!matchesSimple(el, tokens[tokens.length - 1])) return false;
      let cur = el.parentNode;
      for (let i = tokens.length - 2; i >= 0; i -= 1) {
        if (tokens[i] === '>') {
          const parentSel = tokens[i - 1];
          if (!cur || !matchesSimple(cur, parentSel)) return false;
          cur = cur.parentNode;
          i -= 1;
          continue;
        }
        while (cur && !matchesSimple(cur, tokens[i])) {
          cur = cur.parentNode;
        }
        if (!cur) return false;
        cur = cur.parentNode;
      }
      return true;
    });
  }

  class MockNode {
    constructor(nodeType, tagName = '') {
      this.nodeType = nodeType;
      this.tagName = tagName.toUpperCase();
      this.children = [];
      this.parentNode = null;
      this.attributes = new Map();
      this.listeners = new Map();
      this.style = {
        props: {},
        setProperty: (k, v) => { this.style.props[k] = v; },
        getPropertyValue: (k) => (this.style.props[k] === undefined ? '' : String(this.style.props[k])),
        cssText: ''
      };
      this.classList = new ClassList(this);
      this._className = '';
      this._text = '';
      this.value = '';
      this.disabled = false;
      this.dataset = new Proxy({}, {
        get: (_, prop) => {
          const attr = 'data-' + String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
          return this.attributes.get(attr);
        },
        set: (_, prop, val) => {
          const attr = 'data-' + String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
          this.attributes.set(attr, String(val));
          return true;
        },
        deleteProperty: (_, prop) => {
          const attr = 'data-' + String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
          this.attributes.delete(attr);
          return true;
        }
      });
    }
    get parentElement() {
      return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
    }
    get className() {
      return this._className;
    }
    set className(val) {
      this.classList.set = new Set(String(val || '').split(/\s+/).filter(Boolean));
      this.classList._sync();
    }
    get textContent() {
      if (this.nodeType === 3) return this._text;
      if (this.children.length === 0) return this._text;
      return this.children.map((c) => c.textContent).join('');
    }
    set textContent(val) {
      this._text = String(val ?? '');
      if (this.nodeType === 1) this.children = [];
    }
    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.children.indexOf(this);
      return idx >= 0 && idx + 1 < this.parentNode.children.length ? this.parentNode.children[idx + 1] : null;
    }
    get previousElementSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.children.indexOf(this);
      for (let i = idx - 1; i >= 0; i -= 1) {
        if (this.parentNode.children[i].nodeType === 1) return this.parentNode.children[i];
      }
      return null;
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement || cur === doc) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    setAttribute(k, v) {
      const val = String(v);
      this.attributes.set(k, val);
      if (k === 'class') this.className = val;
    }
    getAttribute(k) {
      return this.attributes.has(k) ? this.attributes.get(k) : null;
    }
    hasAttribute(k) {
      return this.attributes.has(k);
    }
    removeAttribute(k) {
      this.attributes.delete(k);
      if (k === 'class') this.className = '';
    }
    appendChild(child) {
      if (child.nodeType === 11) {
        child.children.slice().forEach((c) => this.appendChild(c));
        child.children = [];
        return child;
      }
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    insertBefore(newNode, refNode) {
      if (!refNode) return this.appendChild(newNode);
      if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
      const idx = this.children.indexOf(refNode);
      if (idx === -1) return this.appendChild(newNode);
      newNode.parentNode = this;
      this.children.splice(idx, 0, newNode);
      return newNode;
    }
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx !== -1) {
        this.children.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    dispatchEvent(evt) {
      const list = this.listeners.get(evt.type) || [];
      list.forEach((fn) => fn(evt));
      return true;
    }
    focus() {}
    click() {
      this.dispatchEvent({ type: 'click', target: this, stopPropagation() {} });
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (ch.nodeType === 1 && matchesSelector(ch, sel)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
    closest(sel) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (matchesSelector(cur, sel)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    contains(target) {
      let cur = target;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    attachShadow() {
      const shadow = new MockNode(1, 'SHADOW-ROOT');
      shadow.parentNode = doc; // shadow children remain connected while host is handled in ui-mount
      this._shadow = shadow;
      return shadow;
    }
    getBoundingClientRect() {
      return { width: 640, height: 120, top: 0, bottom: 120, left: 0, right: 640 };
    }
  }

  const doc = {
    nodeType: 9,
    hidden: false,
    documentElement: new MockNode(1, 'html'),
    body: null,
    listeners: new Map(),
    createElementNS(ns, tag) {
      return new MockNode(1, tag);
    },
    createElement(tag) {
      const el = new MockNode(1, tag);
      if (tag.toLowerCase() === 'iframe') {
        el.contentWindow = {
          posted: [],
          postMessage(msg) {
            this.posted.push(msg);
          }
        };
      }
      return el;
    },
    createTextNode(txt) {
      const n = new MockNode(3);
      n.textContent = txt;
      return n;
    },
    createDocumentFragment() {
      return new MockNode(11, '#fragment');
    },
    querySelector(sel) {
      return doc.documentElement.querySelector(sel);
    },
    querySelectorAll(sel) {
      return doc.documentElement.querySelectorAll(sel);
    },
    getElementById(id) {
      return Array.from(doc.documentElement.querySelectorAll('*')).find((n) => n.id === id) || null;
    },
    contains(target) {
      return doc.documentElement.contains(target);
    },
    addEventListener(type, fn) {
      if (!doc.listeners.has(type)) doc.listeners.set(type, []);
      doc.listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      doc.listeners.set(type, (doc.listeners.get(type) || []).filter((f) => f !== fn));
    }
  };
  doc.body = doc.createElement('body');
  doc.documentElement.appendChild(doc.body);

  const winListeners = new Map();
  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = winListeners.get(type);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx !== -1) arr.splice(idx, 1);
    },
    dispatchMessage(data, source) {
      (winListeners.get('message') || []).forEach((fn) => fn({ data, source }));
    },
    dispatchKeydown(key) {
      (winListeners.get('keydown') || []).slice().forEach((fn) => fn({ key, preventDefault() {}, stopPropagation() {} }));
    }
  };

  return { doc, win };
}

test('detector.js: collects blocks, extracts language labels, debounces stream, scans tables and flows', async (t) => {
  const { doc, win } = createMockDom();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  globalThis.document = doc;
  globalThis.window = win;
  t.mock.timers.enable({ apis: ['setTimeout'] });

  try {
    delete require.cache[require.resolve('../src/content/detector.js')];
    require('../src/content/detector.js');
    const { createDetector } = globalThis.GeminiInlineUIDetector;

    // 1. Custom <code-block> with chart JSON and language header
    const resp = doc.createElement('model-response');
    const cb = doc.createElement('code-block');
    const deco = doc.createElement('div');
    deco.className = 'code-block-decoration';
    const langSpan = doc.createElement('span');
    langSpan.textContent = 'chart';
    deco.appendChild(langSpan);
    const pre = doc.createElement('pre');
    const code = doc.createElement('code');
    code.textContent = '{"type":"bar","labels":["A","B"],"datasets":[{"label":"S","data":[1,2]}]}';
    pre.appendChild(code);
    cb.appendChild(deco);
    cb.appendChild(pre);
    resp.appendChild(cb);

    // 2. Fallback <pre><code class="language-metrics">
    const pre2 = doc.createElement('pre');
    const code2 = doc.createElement('code');
    code2.className = 'language-metrics';
    code2.textContent = '{"kpis":[{"label":"Score","value":"99%"}]}';
    pre2.appendChild(code2);
    resp.appendChild(pre2);

    // 3. Plain markdown table inside model-response
    const tbl = doc.createElement('table');
    const r1 = doc.createElement('tr');
    const th1 = doc.createElement('th'); th1.textContent = 'Model';
    const th2 = doc.createElement('th'); th2.textContent = 'Latency';
    r1.appendChild(th1); r1.appendChild(th2);
    const r2 = doc.createElement('tr');
    const td1 = doc.createElement('td'); td1.textContent = 'Fast';
    const td2 = doc.createElement('td'); td2.textContent = '12';
    r2.appendChild(td1); r2.appendChild(td2);
    tbl.appendChild(r1); tbl.appendChild(r2);
    resp.appendChild(tbl);

    // 4. Structured markdown flow in a separate response without code blocks
    const flowResp = doc.createElement('model-response');
    const md = doc.createElement('div');
    md.className = 'markdown';
    ['1. Ingest', '2. Validate', '3. Publish'].forEach((h) => {
      const h3 = doc.createElement('h3');
      h3.textContent = h;
      const p = doc.createElement('p');
      p.textContent = `Details for ${h}`;
      md.appendChild(h3);
      md.appendChild(p);
    });
    flowResp.appendChild(md);

    doc.body.appendChild(resp);
    doc.body.appendChild(flowResp);

    const readyBlocks = [];
    const readyTables = [];
    const readyFlows = [];
    const streamingEvents = [];
    let uiAlive = true;

    const detector = createDetector({
      getSettings: () => P.DEFAULT_SETTINGS,
      isUiAlive: () => uiAlive,
      onStreamingState: (blockRoot, active, fmt) => streamingEvents.push({ blockRoot, active, fmt }),
      onBlockReady: (info) => readyBlocks.push(info),
      onTableReady: (info) => readyTables.push(info),
      onFlowReady: (info) => readyFlows.push(info)
    });

    // While response is streaming, streaming state fires; complete JSON still finalizes after debounce
    resp.setAttribute('aria-busy', 'true');
    detector.scan();
    assert.equal(readyTables.length, 0, 'tables wait until streaming ends');
    assert.equal(readyFlows.length, 1, 'non-streaming response flow button attaches');
    assert.equal(streamingEvents.some((e) => e.active && e.fmt === 'chart'), true);

    resp.removeAttribute('aria-busy');
    t.mock.timers.tick(500);
    assert.equal(readyBlocks.length, 2);
    assert.equal(readyBlocks[0].format, 'chart');
    assert.equal(readyBlocks[1].format, 'metrics');
    assert.equal(cb.dataset.giuDone, '1');

    // Scan again after generation finished -> table triggers once, done blocks skipped
    detector.scan();
    assert.equal(readyTables.length, 1);
    assert.deepEqual(readyTables[0].spec.columns, ['Model', 'Latency']);
    assert.equal(detector.collectCodeBlocks(doc, () => true).length, 0);

    // If UI disappears (hasLiveUi = false), collectCodeBlocks + scan re-processes the block
    uiAlive = false;
    assert.equal(detector.collectCodeBlocks(doc, () => false).length, 2);
    detector.scan();
    t.mock.timers.tick(500);
    assert.equal(readyBlocks.length, 4);
  } finally {
    t.mock.timers.reset();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }
});

test('ui-mount.js: mounts widget, relays bridge messages, heals iframes, toggles theme & modal', async (t) => {
  const { doc, win } = createMockDom();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevNode = globalThis.Node;
  const prevGetComputedStyle = globalThis.getComputedStyle;
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.Node = { ELEMENT_NODE: 1 };
  globalThis.getComputedStyle = () => ({ marginLeft: '0px', marginRight: '0px' });
  t.mock.timers.enable({ apis: ['setTimeout'] });

  try {
    delete require.cache[require.resolve('../src/content/ui-mount.js')];
    require('../src/content/ui-mount.js');
    const M = globalThis.GeminiInlineUIMount;

    const container = doc.createElement('div');
    const blockRoot = doc.createElement('code-block');
    container.appendChild(blockRoot);
    doc.body.appendChild(container);

    // Manual button flow
    const manualBlock = doc.createElement('code-block');
    container.appendChild(manualBlock);
    let manualTriggered = false;
    M.attachManualButton(manualBlock, () => { manualTriggered = true; });
    assert.equal(M.hasLiveUi(manualBlock), true);
    container.querySelector('.giu-manual-render-btn').click();
    assert.equal(manualTriggered, true);

    // Streaming badge lifecycle
    M.setStreamingBadge(blockRoot, true, 'chart');
    const card = container.querySelector('.giu-loading-card');
    assert.ok(card);
    assert.equal(card.querySelector('.giu-status-text').textContent, 'Writing\u2026');
    const initialSkel = card.querySelector('.giu-skeleton');
    M.setStreamingBadge(blockRoot, true, 'chart');
    assert.equal(card.querySelector('.giu-skeleton'), initialSkel);
    M.setStreamingBadge(blockRoot, true, 'plot');
    assert.equal(container.querySelector('.giu-loading-card .giu-badge').textContent, 'Math & Bode Plot');
    assert.notEqual(card.querySelector('.giu-skeleton'), initialSkel);
    M.setStreamingBadge(blockRoot, false, 'plot');
    assert.equal(container.querySelector('.giu-loading-card'), null);

    // Mount widget
    const rec = M.mountWidget({
      blockRoot,
      format: 'chart',
      code: '{"type":"bar","labels":["a"],"datasets":[{"label":"x","data":[1]}]}',
      buildBridgeUrl: (id) => `https://example.test/host.html?instanceId=${id}`
    });
    assert.ok(rec);
    assert.equal(blockRoot.classList.contains('giu-hidden-code'), true);
    assert.equal(M.hasLiveUi(blockRoot), true);

    // Handshake: BRIDGE_READY -> sends RENDER_PAYLOAD
    win.dispatchMessage(
      P.createMessage(P.MESSAGE_TYPES.BRIDGE_READY, { instanceId: rec.instanceId }),
      rec.iframe.contentWindow
    );
    await Promise.resolve();
    assert.equal(rec.iframe.contentWindow.posted.length, 1);
    assert.equal(rec.iframe.contentWindow.posted[0].type, P.MESSAGE_TYPES.RENDER_PAYLOAD);
    assert.equal(rec.iframe.contentWindow.posted[0].theme, 'dark');

    // RESIZE + RENDER_OK
    win.dispatchMessage(
      P.createMessage(P.MESSAGE_TYPES.RESIZE, { instanceId: rec.instanceId, height: 420 }),
      rec.iframe.contentWindow
    );
    assert.equal(rec.iframe.style.height, '420px');

    win.dispatchMessage(
      P.createMessage(P.MESSAGE_TYPES.RENDER_OK, { instanceId: rec.instanceId, renderMs: 12 }),
      rec.iframe.contentWindow
    );
    assert.equal(rec.iframe.classList.contains('giu-ready'), true);

    // Theme switch triggers re-render in light mode
    M.setTheme('light');
    await Promise.resolve();
    assert.equal(doc.documentElement.classList.contains('giu-theme-light'), true);
    assert.equal(rec.iframe.contentWindow.posted.at(-1).theme, 'light');

    // Palette & font switch triggers re-render with updated appearance
    M.setAppearance({ theme: 'light', palette: 'emerald', font: 'dyslexic' });
    await Promise.resolve();
    assert.equal(rec.iframe.contentWindow.posted.at(-1).palette, 'emerald');
    assert.equal(rec.iframe.contentWindow.posted.at(-1).font, 'dyslexic');

    // RENDER_ERROR shows error banner (the line is one of our own document's, so it is not shown)
    win.dispatchMessage(
      P.createMessage(P.MESSAGE_TYPES.RENDER_ERROR, { instanceId: rec.instanceId, message: 'Bad JSON', line: 3 }),
      rec.iframe.contentWindow
    );
    const errBanner = rec.wrapper.querySelector('.giu-error-banner');
    assert.equal(errBanner.classList.contains('giu-hidden'), false);
    assert.match(rec.wrapper.querySelector('.giu-error-text').textContent, /^Bad JSON$/);
    // A failed render shows Gemini's original code instead of leaving an empty box...
    assert.equal(blockRoot.classList.contains('giu-hidden-code'), false, 'code shown on error');
    assert.equal(rec.wrapper.querySelector('.giu-viewport').classList.contains('giu-hidden'), true);
    // ...and a slow render that succeeds afterwards brings the widget back.
    win.dispatchMessage(
      P.createMessage(P.MESSAGE_TYPES.RENDER_OK, { instanceId: rec.instanceId, renderMs: 40 }),
      rec.iframe.contentWindow
    );
    assert.equal(errBanner.classList.contains('giu-hidden'), true);
    assert.equal(blockRoot.classList.contains('giu-hidden-code'), true, 'code hidden again');
    assert.equal(rec.wrapper.querySelector('.giu-viewport').classList.contains('giu-hidden'), false);

    // STATE_SAVE forwards to progress store
    win.dispatchMessage(
      P.createMessage(P.MESSAGE_TYPES.STATE_SAVE, { instanceId: rec.instanceId, state: { idx: 1 } }),
      rec.iframe.contentWindow
    );

    // Toolbar layout: Fullscreen, the ⋯ menu with the rest, and an arrow shown while collapsed.
    // Icons only, so each needs a name.
    const btns = rec.wrapper.querySelectorAll('.giu-toolbar-right .giu-btn');
    assert.deepEqual(btns.map((b) => b.getAttribute('aria-label')), ['Fullscreen', 'More actions', 'Collapse widget']);
    const [fullscreenBtn, moreBtn, collapseBtn] = btns;
    assert.equal(rec.wrapper.dataset.giuState, 'ok');
    assert.equal(rec.wrapper.querySelector('.giu-status-text').textContent, '', 'quiet while all is well');
    assert.equal(M.widgetStats().ok, 1);
    assert.equal(moreBtn.getAttribute('aria-expanded'), 'false');
    moreBtn.click();
    assert.equal(moreBtn.getAttribute('aria-expanded'), 'true');
    const menuItems = doc.body.querySelectorAll('.giu-menu:not(.giu-hidden) .giu-menu-item').filter((b) => !b.classList.contains('giu-hidden'));
    assert.deepEqual(menuItems.map((b) => b.textContent), ['Save as PNG', 'Download .html', 'Download .csv', 'Show code', 'Edit code', 'Copy code', 'Reload', 'Collapse']);
    const [, , , toggleBtn, editBtn, , reloadBtn, collapseItem] = menuItems;

    // Edit -> Apply sends updated payload
    editBtn.click();
    rec.wrapper.querySelector('.giu-editor-input').value = '{"type":"pie","labels":["a"],"datasets":[{"label":"x","data":[2]}]}';
    rec.wrapper.querySelector('.giu-btn-primary').click();
    await Promise.resolve();
    assert.match(rec.iframe.contentWindow.posted.at(-1).code, /"pie"/);

    // Reload re-sends payload
    reloadBtn.click();
    await Promise.resolve();
    assert.equal(rec.iframe.contentWindow.posted.at(-1).type, P.MESSAGE_TYPES.RENDER_PAYLOAD);

    // Collapsing hides the open editor and expanding brings it back with its unsaved text.
    const editor = rec.wrapper.querySelector('.giu-editor');
    editBtn.click();
    rec.wrapper.querySelector('.giu-editor-input').value = 'unsaved';
    collapseBtn.click();
    assert.equal(editor.classList.contains('giu-hidden'), true);
    collapseBtn.click();
    assert.equal(editor.classList.contains('giu-hidden'), false);
    assert.equal(rec.wrapper.querySelector('.giu-editor-input').value, 'unsaved');
    editBtn.click();

    // Fullscreen modal open & Escape close
    collapseItem.click();
    assert.equal(rec.wrapper.classList.contains('giu-collapsed'), true);
    assert.equal(collapseBtn.getAttribute('aria-label'), 'Expand widget');
    toggleBtn.click();
    assert.equal(blockRoot.classList.contains('giu-hidden-code'), false);
    collapseBtn.click();
    assert.equal(blockRoot.classList.contains('giu-hidden-code'), true, 'collapsing hides the code too');
    collapseBtn.click();
    assert.equal(blockRoot.classList.contains('giu-hidden-code'), false);
    const fromFrame = (type, extra) => win.dispatchMessage(
      P.createMessage(type, Object.assign({ instanceId: rec.instanceId }, extra)), rec.iframe.contentWindow
    );
    fullscreenBtn.click();
    assert.ok(doc.body.querySelector('.giu-modal-overlay'));
    assert.equal(doc.body.querySelectorAll('.giu-badge').length, 1, 'one title, in the widget toolbar');
    assert.equal(fullscreenBtn.getAttribute('aria-label'), 'Exit fullscreen');
    const chatHeight = rec.iframe.style.height;
    fromFrame(P.MESSAGE_TYPES.RESIZE, { height: 1200 });
    assert.equal(rec.iframe.style.height, chatHeight, 'the fullscreen height is not kept for the chat');
    // An open menu takes the first Escape, the window the next one.
    moreBtn.click();
    win.dispatchKeydown('Escape');
    assert.ok(doc.body.querySelector('.giu-modal-overlay'));
    (doc.listeners.get('keydown') || []).forEach((fn) => fn({ key: 'Escape', preventDefault() {}, stopPropagation() {} }));
    assert.equal(moreBtn.getAttribute('aria-expanded'), 'false');
    win.dispatchKeydown('Escape');
    assert.equal(doc.body.querySelector('.giu-modal-overlay'), null);
    assert.equal(fullscreenBtn.getAttribute('aria-label'), 'Fullscreen');
    // Pressed inside the widget's frame, Escape arrives as a message.
    fullscreenBtn.click();
    fromFrame(P.MESSAGE_TYPES.ESCAPE_PRESSED);
    assert.equal(doc.body.querySelector('.giu-modal-overlay'), null);

    // Table & Flow enhancer buttons
    const tbl = doc.createElement('table');
    container.appendChild(tbl);
    let tblClicked = false;
    M.attachTableEnhancer(tbl, () => { tblClicked = true; });
    container.querySelector('.giu-manual-render-btn').click();
    assert.equal(tblClicked, true);

    const flowTarget = doc.createElement('div');
    container.appendChild(flowTarget);
    let flowClicked = false;
    M.attachFlowEnhancer(flowTarget, () => { flowClicked = true; });
    container.querySelector('.giu-manual-render-btn').click();
    assert.equal(flowClicked, true);

    // Detach iframe (simulate page stripping frame) & healWidgets
    rec.iframe.remove();
    assert.equal(M.hasLiveUi(blockRoot), true, 'widget can heal within budget');
    M.healWidgets(true);
    assert.ok(rec.iframe.parentNode, 'iframe restored into shadow root');

    // Removed again and again (another extension controls the tab): it waits, but never gives up.
    const frameRoot = rec.iframe.parentNode;
    for (let i = 0; i < 5; i += 1) {
      rec.iframe.remove();
      M.healWidgets();
      assert.match(frameRoot.children.at(-1).className, /giu-away/, 'says why it is empty');
      assert.equal(M.hasLiveUi(blockRoot), true, 'not mounted a second time');
      t.mock.timers.tick(20000);
      assert.equal(rec.iframe.parentNode, frameRoot, `frame back after removal ${i + 1}`);
      assert.ok(!frameRoot.children.some((c) => /giu-away/.test(c.className)), 'message gone');
    }

    // Detach wrapper -> hasLiveUi becomes false, mounting again resets stale flags and prunes old widget
    rec.wrapper.remove();
    assert.equal(M.hasLiveUi(blockRoot), false);
    M.pruneDetachedWidgets(Date.now());
    const remaining = M.pruneDetachedWidgets(Date.now() + 65000);
    assert.equal(remaining, 0);
    const rec2 = M.mountWidget({
      blockRoot,
      format: 'chart',
      code: '{"type":"bar","labels":["b"],"datasets":[{"label":"y","data":[3]}]}',
      buildBridgeUrl: (id) => `https://example.test/host.html?instanceId=${id}`
    });
    assert.ok(rec2);
    assert.notEqual(rec2.instanceId, rec.instanceId);
    // A per-widget document listener would keep every disposed widget alive in memory.
    assert.equal((doc.listeners.get('click') || []).length, 1, 'one shared menu-closing listener, not one per widget');
  } finally {
    t.mock.timers.reset();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.Node = prevNode;
    globalThis.getComputedStyle = prevGetComputedStyle;
  }
});

test('ui-mount.js: a late script error keeps an html widget, but not a built-in one that failed to draw', async (t) => {
  const { doc, win } = createMockDom();
  const prev = { document: globalThis.document, window: globalThis.window, Node: globalThis.Node, getComputedStyle: globalThis.getComputedStyle };
  Object.assign(globalThis, { document: doc, window: win, Node: { ELEMENT_NODE: 1 }, getComputedStyle: () => ({ marginLeft: '0px', marginRight: '0px' }) });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    delete require.cache[require.resolve('../src/content/ui-mount.js')];
    require('../src/content/ui-mount.js');
    const M = globalThis.GeminiInlineUIMount;
    const run = async (format) => {
      const blockRoot = doc.createElement('code-block');
      doc.body.appendChild(blockRoot);
      const rec = M.mountWidget({ blockRoot, format, code: '<p>x</p>', buildBridgeUrl: (id) => `https://example.test/?${id}` });
      const send = (type, extra) => win.dispatchMessage(P.createMessage(type, Object.assign({ instanceId: rec.instanceId }, extra)), rec.iframe.contentWindow);
      send(P.MESSAGE_TYPES.BRIDGE_READY);
      await Promise.resolve();
      send(P.MESSAGE_TYPES.RENDER_OK, { renderMs: 1 });
      send(P.MESSAGE_TYPES.RENDER_ERROR, { message: 'Uncaught Error: oops', line: 385 });
      return { rec, codeHidden: blockRoot.classList.contains('giu-hidden-code'), text: rec.wrapper.querySelector('.giu-error-text').textContent };
    };
    const html = await run('html');
    assert.equal(html.codeHidden, true, 'the widget stays');
    assert.equal(html.rec.wrapper.dataset.giuState, 'ok');
    assert.equal(html.text, 'Something in this widget failed: oops');
    const diagram = await run('mermaid');
    assert.equal(diagram.codeHidden, false, 'the code is shown');
    assert.equal(diagram.rec.wrapper.dataset.giuState, 'error');
    assert.match(M.buildFixRequest('html', '<p>', 'oops', true), /has a script error: oops/);
  } finally {
    t.mock.timers.reset();
    Object.assign(globalThis, prev);
  }
});

test('detector.js: a table whose widget vanished is shown and offered again', () => {
  const { doc, win } = createMockDom();
  const prev = { document: globalThis.document, window: globalThis.window };
  Object.assign(globalThis, { document: doc, window: win });
  try {
    delete require.cache[require.resolve('../src/content/detector.js')];
    require('../src/content/detector.js');
    const resp = doc.createElement('model-response');
    const tbl = doc.createElement('table');
    [['th', 'Plan', 'Price'], ['td', 'Free', '0']].forEach(([tag, ...cells]) => {
      const tr = doc.createElement('tr');
      cells.forEach((text) => {
        const cell = doc.createElement(tag);
        cell.textContent = text;
        tr.appendChild(cell);
      });
      tbl.appendChild(tr);
    });
    resp.appendChild(tbl);
    doc.body.appendChild(resp);
    let alive = true;
    let offers = 0;
    const detector = globalThis.GeminiInlineUIDetector.createDetector({
      getSettings: () => P.DEFAULT_SETTINGS,
      isUiAlive: () => alive,
      onTableReady: ({ tableEl }) => { offers += 1; tableEl.dataset.giuTableAttached = '1'; }
    });
    detector.scan();
    tbl.dataset.giuMounted = '1'; // the user opened the widget, which hides the table
    tbl.classList.add('giu-hidden-code');
    detector.scan();
    assert.equal(offers, 1, 'left alone while its widget is there');
    alive = false;
    detector.scan();
    assert.equal(tbl.classList.contains('giu-hidden-code'), false, 'the table is readable again');
    assert.equal(offers, 2);
  } finally {
    Object.assign(globalThis, prev);
  }
});

test('runtime-shim.js: a skipped ResizeObserver notification is not an error', () => {
  const shim = globalThis.GeminiInlineRuntimeShim.getShimScript('i');
  const handler = shim.slice(shim.indexOf("addEventListener('error'"), shim.indexOf("addEventListener('unhandledrejection'"));
  assert.ok(handler.indexOf('ResizeObserver loop') < handler.indexOf('hasError = true'));
  assert.match(shim, /ESCAPE_PRESSED/);
});

test('runtime-shim.js: generated shim reports state, resize, render ok, errors and PNG export', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { getShimScript } = globalThis.GeminiInlineRuntimeShim;
    const scriptHtml = getShimScript('w-test', { tab: 'day-1' });
    const code = scriptHtml.replace(/^<script>/, '').replace(/<\/script>$/, '');

    const posted = [];
    const winListeners = {};
    const docListeners = {};
    const bodyChildren = [{ getBoundingClientRect: () => ({ bottom: 350 }) }];
    const mockCanvas = {
      tagName: 'CANVAS',
      width: 100,
      height: 50,
      className: '',
      style: { cssText: '', display: 'block' },
      parentNode: { insertBefore() {} },
      getBoundingClientRect: () => ({ width: 100, height: 50 }),
      toDataURL: () => 'data:image/png;base64,AA=='
    };
    const mockContext = {
      performance: { now: () => 125 },
      setTimeout,
      clearTimeout,
      Promise,
      Object,
      Array,
      Number,
      String,
      JSON,
      Math,
      ResizeObserver: class { observe() {} },
      MutationObserver: class { observe() {} },
      getComputedStyle: () => ({ display: 'block', backgroundColor: '#0d0d12', fill: '', stroke: 'none' }),
      document: {
        readyState: 'loading',
        documentElement: { scrollHeight: 300, offsetHeight: 300, classList: { contains: () => false, add() {}, remove() {} } },
        body: {
          scrollHeight: 340,
          offsetHeight: 340,
          children: bodyChildren,
          querySelectorAll: () => [],
          getBoundingClientRect: () => ({ width: 500, height: 340 })
        },
        head: { appendChild() {} },
        addEventListener: (k, fn) => { docListeners[k] = fn; },
        querySelector: () => null,
        querySelectorAll: (sel) => (sel === 'canvas' ? [mockCanvas] : []),
        createElement: (tag) => (tag === 'canvas'
          ? { width: 0, height: 0, getContext: () => ({ fillStyle: '', fillRect() {}, drawImage() {} }), toDataURL: () => 'data:image/png;base64,BB==' }
          : { style: {}, remove() {} })
      },
      window: null
    };
    const win = {
      parent: { postMessage: (msg) => posted.push(msg) },
      htmlToImage: { toPng: async () => 'data:image/png;base64,CC==' },
      addEventListener: (k, fn) => { (winListeners[k] ||= []).push(fn); }
    };
    mockContext.window = win;

    vm.runInNewContext(code, mockContext);

    assert.equal(win.giuState.initial.tab, 'day-1');
    win.giuState.save({ tab: 'day-2' });
    t.mock.timers.tick(350);
    assert.equal(posted.some((m) => m.type === 'STATE_SAVE' && m.state.tab === 'day-2'), true);

    // The kit's values and the page's own never erase each other, in either order.
    win.giuState.keep({ giuStep: 2 });
    win.giuState.save({ done: true });
    win.giuState.keep({ giuInputs: { a: 3 } });
    t.mock.timers.tick(350);
    const last = posted.filter((m) => m.type === 'STATE_SAVE').pop().state;
    assert.deepEqual(JSON.parse(JSON.stringify(last)), { done: true, giuStep: 2, giuInputs: { a: 3 } });

    // Load -> RENDER_OK + RESIZE
    winListeners.load.forEach((fn) => fn());
    t.mock.timers.tick(900);
    assert.equal(posted.some((m) => m.type === 'RENDER_OK'), true);
    assert.equal(posted.some((m) => m.type === 'RESIZE' && m.height === 366), true);

    // Error & rejection -> RENDER_ERROR
    winListeners.error.forEach((fn) => fn({ message: 'boom', lineno: 7 }));
    winListeners.unhandledrejection.forEach((fn) => fn({ reason: new Error('rej') }));
    const errors = posted.filter((m) => m.type === 'RENDER_ERROR');
    assert.equal(errors.length, 2);
    assert.equal(errors[0].line, 7);
    assert.equal(errors[1].message, 'rej');

    // EXPORT_PNG
    winListeners.message.forEach((fn) => fn({
      source: win.parent,
      data: { channel: P.CHANNEL, instanceId: 'w-test', type: 'EXPORT_PNG' }
    }));
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(posted.some((m) => m.type === 'EXPORT_RESULT' && m.dataUrl === 'data:image/png;base64,CC=='), true);

    // FREEZE_SNAPSHOT
    winListeners.message.forEach((fn) => fn({
      source: win.parent,
      data: { channel: P.CHANNEL, instanceId: 'w-test', type: 'FREEZE_SNAPSHOT' }
    }));
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(posted.some((m) => m.type === 'FREEZE_SNAPSHOT_RESULT' && m.dataUrl === 'data:image/png;base64,CC=='), true);
  } finally {
    t.mock.timers.reset();
  }
});

test('base.js PHOTO_BANNER_JS: gates https images behind click and loads data:image directly', () => {
  const { doc } = createMockDom();
  const { PHOTO_BANNER_JS } = globalThis.GeminiInlineTemplates;
  const code = PHOTO_BANNER_JS.replace(/^<script>/, '').replace(/<\/script>$/, '');
  const win = {};
  vm.runInNewContext(code, { window: win, document: doc, URL });

  const host = doc.createElement('div');
  win.giuRenderBannerPhoto(host, 'https://images.example.org/kyoto.jpg', 'Kyoto');
  assert.equal(host.querySelector('img'), null, 'no automatic img element for https URL');
  const texts = (el) => el.children.flatMap((c) => [c.textContent, ...texts(c)]);
  assert.ok(texts(host).includes('Image from images.example.org'));
  assert.ok(texts(host).includes('Nothing odd in the address'));
  const odd = doc.createElement('div');
  win.giuRenderBannerPhoto(odd, 'https://evil.example/x.png?chat=secret', 'Kyoto');
  assert.ok(texts(odd).some((t) => /^Be careful: it sends extra data/.test(t)));
  assert.ok(texts(odd).includes('https://evil.example/x.png?chat=secret'), 'the whole address is shown');
  assert.equal(odd.querySelector('.giu-photo-btn').textContent, 'Load anyway');
  host.querySelector('.giu-photo-btn').click();
  const loaded = host.querySelector('img');
  assert.ok(loaded);
  assert.equal(loaded.src, 'https://images.example.org/kyoto.jpg');
  assert.equal(loaded.referrerPolicy, 'no-referrer');

  const dataHost = doc.createElement('div');
  win.giuRenderBannerPhoto(dataHost, 'data:image/png;base64,AA==', 'Inline');
  assert.ok(dataHost.querySelector('img'));
});

test('base.js PHOTO_BANNER_JS: with autoImages, photo sites load by themselves and other addresses still ask', () => {
  const { doc } = createMockDom();
  const { PHOTO_BANNER_JS } = globalThis.GeminiInlineTemplates;
  const win = {};
  vm.runInNewContext(PHOTO_BANNER_JS.replace(/^<script>/, '').replace(/<\/script>$/, ''), { window: win, document: doc, URL });
  const loads = (url) => {
    const host = doc.createElement('div');
    win.giuRenderBannerPhoto(host, url, 'Kyoto');
    return Boolean(host.querySelector('img'));
  };
  const photo = 'https://upload.wikimedia.org/wikipedia/commons/a/a1/Kyoto.jpg';
  assert.equal(loads(photo), false, 'setting off: asks');
  doc.documentElement.classList.add('giu-auto-images');
  try {
    assert.equal(loads(photo), true);
    assert.equal(loads('https://images.unsplash.com/photo-1?w=800'), true);
    for (const url of [
      'https://evil.example/x.png?chat=secret',
      'https://upload.wikimedia.org.evil.example/a.png',
      'https://evil.example/upload.wikimedia.org/a.png',
      'https://upload.wikimedia.org@evil.example/a.png',
      'https://evilwikimedia.org/a.png'
    ]) assert.equal(loads(url), false, url);
  } finally {
    doc.documentElement.classList.remove('giu-auto-images');
  }
});

test('base.js PHOTO_BANNER_JS: a Wikipedia photo takes the place of an image from an unknown site', async () => {
  const { doc } = createMockDom();
  const { PHOTO_BANNER_JS } = globalThis.GeminiInlineTemplates;
  const asked = [];
  let answer = null;
  const win = { giuLookup: (kind, query) => { asked.push([kind, query]); return Promise.resolve(answer); } };
  vm.runInNewContext(PHOTO_BANNER_JS.replace(/^<script>/, '').replace(/<\/script>$/, ''), { window: win, document: doc, URL });
  const show = async (url, name) => {
    const host = doc.createElement('div');
    win.giuRenderBannerPhoto(host, url, name);
    await Promise.resolve();
    await Promise.resolve();
    return host;
  };
  const unknown = 'https://example.com/soup.jpg';
  const found = { url: 'data:image/jpeg;base64,AA==', title: 'Tomato soup', page: 'https://en.wikipedia.org/wiki/Tomato_soup', source: 'Wikipedia' };

  answer = found;
  await show(unknown, 'Tomato soup');
  assert.deepEqual(asked, [], 'setting off: nothing is looked up');

  doc.documentElement.classList.add('giu-auto-images');
  try {
    let host = await show(unknown, 'Tomato soup');
    assert.deepEqual(asked, [['photo', 'Tomato soup']]);
    assert.equal(host.querySelector('img').src, found.url);
    assert.equal(host.querySelector('a').href, found.page, 'says where the photo is from');
    assert.equal(host.querySelector('.giu-photo-btn'), null);

    answer = { ...found, title: 'Door' };
    host = await show(unknown, 'Tomato soup');
    assert.equal(host.querySelector('img'), null, 'a photo of something else is refused');
    assert.equal(host.querySelector('.giu-photo-btn').textContent, 'Load image');

    answer = { ...found, url: 'https://evil.example/a.png' };
    host = await show(unknown, 'Tomato soup');
    assert.equal(host.querySelector('img'), null, 'only a picture the bridge fetched');

    answer = null;
    host = await show('https://evil.example/x.png?d=secret', 'Tomato soup');
    assert.equal(host.querySelector('.giu-photo-btn').textContent, 'Load anyway', 'none found: the warning is back');

    asked.length = 0;
    await show(unknown, 'Now cook the onions slowly until golden and then pour the white wine');
    await show('https://upload.wikimedia.org/a.jpg', 'Tomato soup');
    assert.deepEqual(asked, [], 'a sentence is not a name, and a known site needs no search');
  } finally {
    doc.documentElement.classList.remove('giu-auto-images');
  }
});

test('base.js PHOTO_BANNER_JS: a recipe without an image, or with one that does not load, gets a Wikipedia photo', async () => {
  const { doc } = createMockDom();
  const { PHOTO_BANNER_JS } = globalThis.GeminiInlineTemplates;
  const asked = [];
  const found = { url: 'data:image/jpeg;base64,AA==', title: 'Carbonara', page: 'https://it.wikipedia.org/wiki/Carbonara', source: 'Wikipedia' };
  let answer = found;
  const win = { giuLookup: (kind, query) => { asked.push([kind, query]); return Promise.resolve(answer); } };
  vm.runInNewContext(PHOTO_BANNER_JS.replace(/^<script>/, '').replace(/<\/script>$/, ''), { window: win, document: doc, URL });
  const settle = async () => { await Promise.resolve(); await Promise.resolve(); };
  const find = async (name) => {
    const host = doc.createElement('div');
    win.giuFindBannerPhoto(host, name);
    await settle();
    return host;
  };
  assert.equal((await find('Pasta alla Carbonara')).children.length, 0);
  assert.deepEqual(asked, [], 'setting off: nothing is looked up');

  doc.documentElement.classList.add('giu-auto-images');
  try {
    let host = await find('Pasta alla Carbonara');
    assert.deepEqual(asked, [['photo', 'Pasta alla Carbonara']]);
    assert.equal(host.querySelector('img').src, found.url);
    assert.equal(host.querySelector('a').href, found.page, 'says where the photo is from');

    answer = null;
    assert.equal((await find('Pasta alla Carbonara')).children.length, 0, 'none found: no empty box');
    answer = { ...found, title: 'Door' };
    assert.equal((await find('Pasta alla Carbonara')).children.length, 0, 'a photo of something else is refused');
    asked.length = 0;
    assert.equal((await find('')).children.length, 0);
    assert.deepEqual(asked, [], 'no title, no search');

    answer = found;
    host = doc.createElement('div');
    win.giuRenderBannerPhoto(host, 'https://upload.wikimedia.org/invented.jpg', 'Pasta alla Carbonara');
    host.querySelector('img').dispatchEvent({ type: 'error' });
    await settle();
    assert.equal(host.querySelector('img').src, found.url, 'an address that does not exist');

    asked.length = 0;
    host.querySelector('img').dispatchEvent({ type: 'error' });
    await settle();
    assert.equal(host.querySelector('img'), null);
    assert.deepEqual(asked, [], 'it does not search again and again');
  } finally {
    doc.documentElement.classList.remove('giu-auto-images');
  }
});

test('photos: half of the words that matter must agree, and recipes may look up photos only', () => {
  const { photoFits } = globalThis.GeminiInlineTemplates;
  assert.ok(photoFits('Carbonara', 'Spaghetti alla carbonara'));
  assert.ok(photoFits('Colosseum', 'The Colosseum'));
  assert.ok(photoFits('Tiramisù', 'Tiramisu'));
  assert.ok(!photoFits('Door', 'Open the front door slowly'));
  assert.ok(!photoFits('Anything', 'a la'));
  assert.ok(P.mayLookUp('recipe', 'photo') && P.mayLookUp('flow', 'photo') && P.mayLookUp('travel', 'route'));
  assert.ok(!P.mayLookUp('recipe', 'route') && !P.mayLookUp('html', 'photo') && !P.mayLookUp('table', 'photo'));
});

test('base.js checkImageAddress: known sites load, clean addresses ask, odd ones say why', () => {
  const { checkImageAddress } = globalThis.GeminiInlineTemplates;
  const auto = [
    'https://upload.wikimedia.org/wikipedia/commons/thumb/8/89/Tomato_je.jpg/330px-Tomato_je.jpg',
    'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?ixid=MnwxMjA3fDB8MHxzZWFyY2h8Mnw&w=800',
    'https://www.giallozafferano.it/images/ricette/carbonara.jpg?w=800',
    'https://images.nasa.gov/mars.png'
  ];
  for (const url of auto) assert.deepEqual([checkImageAddress(url).auto, checkImageAddress(url).warn], [true, ''], url);

  // Nothing wrong, but nobody vouches for the site, or a known site's address isn't an image.
  for (const url of [
    'https://example.com/soup.jpg',
    'https://cdn.myblog.net/2024/05/20240512-tomato-soup.webp?w=1200&h=800',
    'https://pineapple.com/fruit.jpg',
    'https://www.apple.com/redirect'
  ]) assert.deepEqual([checkImageAddress(url).auto, checkImageAddress(url).warn], [false, ''], url);

  for (const [url, why] of [
    ['https://evil.example/x.png?d=mario-rossi-diagnosis', /extra data to the site \("d"\)/],
    ['https://evil.example/x.png?w=mario-rossi-diagnosis', /extra data/],
    ['https://evil.example/x.png?bWFyaW8', /extra data/],
    ['https://evil.example/bWFyaW8gcm9zc2kgZGlhZ25vc2lzIHNlY3JldA.png', /long code/],
    ['https://bwfyaw8gcm9zc2kgzglhz25vc2lzihnly3j.evil.example/a.png', /long code/],
    ['https://evil.example/mario@rossi.it/a.png', /email address/],
    ['https://evil.example/mario%40rossi.it/a.png', /email address/],
    ['https://evil.example/3331234567.png', /long number/],
    ['https://evil.example/my-name-is-mario-and-i-live-in-turin-and-my-doctor-told-me-that-i-have-a.png', /unusually long/],
    ['https://upload.wikimedia.org.evil.example/a.png', /imitates wikimedia\.org/],
    ['https://evilwikimedia.org/a.png', /imitates wikimedia\.org/],
    ['https://upload.wikimedia.org@evil.example/a.png', /hides its real site/],
    ['https://xn--wikipeda-g2a.example/a.png', /imitate another site/],
    ['https://203.0.113.7/a.png', /only a number/],
    ['https://www.apple.com/go?url=https://evil.example/a.png', /extra data/],
    ['https://%', /not valid/]
  ]) {
    const got = checkImageAddress(url);
    assert.equal(got.auto, false, url);
    assert.match(got.warn, why, url);
  }
});

test('detector.js: restores KaTeX / math-inline formulas cleanly in structured flows and tables', () => {
  const { doc } = createMockDom();
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    delete require.cache[require.resolve('../src/content/detector.js')];
    require('../src/content/detector.js');
    const { createDetector } = globalThis.GeminiInlineUIDetector;

    function makeKatex(tex, { useDataMath = true, display = false } = {}) {
      const wrap = doc.createElement(display ? 'math-block' : 'math-inline');
      if (useDataMath) wrap.setAttribute('data-math', tex);
      const katex = doc.createElement('span');
      katex.className = display ? 'katex-display' : 'katex';
      const mathml = doc.createElement('span');
      mathml.className = 'katex-mathml';
      const math = doc.createElement('math');
      const ann = doc.createElement('annotation');
      ann.setAttribute('encoding', 'application/x-tex');
      ann.textContent = tex;
      math.appendChild(doc.createTextNode('rendered-mathml'));
      math.appendChild(ann);
      mathml.appendChild(math);
      const html = doc.createElement('span');
      html.className = 'katex-html';
      html.textContent = 'rendered-html';
      katex.appendChild(mathml);
      katex.appendChild(html);
      wrap.appendChild(katex);
      return wrap;
    }

    const resp = doc.createElement('model-response');
    const md = doc.createElement('div');
    md.className = 'markdown';

    const sections = [
      { h: '1. Fiumicino (FCO)', liTex: 't + t_{\\text{volo}} + h(\\text{Londra} \\rightarrow \\text{Roma})' },
      { h: '2. Roma Termini', liTex: '\\Delta t > 0' },
      { h: '3. Filtri WBS 4.2', liTex: 'v \\neq \\text{Roma Termini}', useDataMath: false }
    ];
    sections.forEach((s) => {
      const h3 = doc.createElement('h3');
      h3.textContent = s.h;
      const p = doc.createElement('p');
      p.appendChild(doc.createTextNode('Valore '));
      p.appendChild(makeKatex('h(u)', { useDataMath: s.useDataMath !== false }));
      p.appendChild(doc.createTextNode(' calcolato.'));
      const ul = doc.createElement('ul');
      const li = doc.createElement('li');
      li.appendChild(doc.createTextNode('Formula: '));
      li.appendChild(makeKatex(s.liTex, { useDataMath: s.useDataMath !== false }));
      ul.appendChild(li);
      md.appendChild(h3);
      md.appendChild(p);
      md.appendChild(ul);
    });
    resp.appendChild(md);

    // Table with KaTeX formula in cell
    const tbl = doc.createElement('table');
    const tr1 = doc.createElement('tr');
    const th1 = doc.createElement('th'); th1.textContent = 'Filter';
    const th2 = doc.createElement('th'); th2.textContent = 'Condition';
    tr1.appendChild(th1); tr1.appendChild(th2);
    const tr2 = doc.createElement('tr');
    const td1 = doc.createElement('td'); td1.textContent = 'Target Pruning';
    const td2 = doc.createElement('td');
    td2.appendChild(makeKatex('t + h(v) \\le t_{\\text{best}}'));
    tr2.appendChild(td1); tr2.appendChild(td2);
    tbl.appendChild(tr1); tbl.appendChild(tr2);
    resp.appendChild(tbl);

    doc.body.appendChild(resp);

    const readyFlows = [];
    const readyTables = [];
    const detector = createDetector({
      getSettings: () => P.DEFAULT_SETTINGS,
      onFlowReady: (info) => readyFlows.push(info),
      onTableReady: (info) => readyTables.push(info)
    });
    detector.scan();

    assert.equal(readyFlows.length, 1);
    const { spec } = readyFlows[0];
    assert.equal(spec.steps[0].desc, 'Valore $h(u)$ calcolato.');
    assert.equal(spec.steps[0].items[0], 'Formula: $t + t_{\\text{volo}} + h(\\text{Londra} \\rightarrow \\text{Roma})$');
    assert.equal(spec.steps[1].items[0], 'Formula: $\\Delta t > 0$');
    assert.equal(spec.steps[2].items[0], 'Formula: $v \\neq \\text{Roma Termini}$');
    assert.ok(!JSON.stringify(spec).includes('rendered-mathml'));
    assert.ok(!JSON.stringify(spec).includes('rendered-html'));

    assert.equal(readyTables.length, 1);
    assert.equal(readyTables[0].spec.rows[0][1], '$t + h(v) \\le t_{\\text{best}}$');
  } finally {
    globalThis.document = prevDoc;
  }
});

test('detector.js: structured flow extracts rich-list-card & figure images while ignoring Google Maps chrome & hidden map tables', () => {
  const { doc } = createMockDom();
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    delete require.cache[require.resolve('../src/content/detector.js')];
    require('../src/content/detector.js');
    const { createDetector } = globalThis.GeminiInlineUIDetector;

    const resp = doc.createElement('model-response');
    const md = doc.createElement('div');
    md.className = 'markdown markdown-main-panel';

    // 1. Google Maps attachment with map tiles, tool logo, pins, and hidden shortcuts table
    const mapAttach = doc.createElement('div');
    mapAttach.className = 'attachment-container';
    const mapRespEl = doc.createElement('response-element');
    const mapsEl = doc.createElement('maps');
    const attr = doc.createElement('attribution-container');
    const logo = doc.createElement('img');
    logo.className = 'tool-logo';
    logo.setAttribute('src', 'https://www.gstatic.com/images/branding/productlogos/maps_2025/logo.png');
    attr.appendChild(logo);
    const gmStyle = doc.createElement('div');
    gmStyle.className = 'gm-style';
    const tile = doc.createElement('img');
    tile.setAttribute('src', 'https://maps.googleapis.com/maps/vt?pb=123');
    const pin = doc.createElement('img');
    pin.setAttribute('src', 'https://maps.gstatic.com/mapfiles/api-3/images/spotlight-poi3_hdpi.png');
    gmStyle.appendChild(tile);
    gmStyle.appendChild(pin);
    const mapShortcuts = doc.createElement('div');
    mapShortcuts.className = 'LGLeeN-keyboard-shortcuts-view';
    const mapTbl = doc.createElement('table');
    const mtr1 = doc.createElement('tr');
    const mth1 = doc.createElement('th'); mth1.textContent = 'Keystroke';
    const mth2 = doc.createElement('th'); mth2.textContent = 'Action';
    mtr1.appendChild(mth1); mtr1.appendChild(mth2);
    const mtr2 = doc.createElement('tr');
    const mtd1 = doc.createElement('td'); mtd1.textContent = '←';
    const mtd2 = doc.createElement('td'); mtd2.textContent = 'Move left';
    mtr2.appendChild(mtd1); mtr2.appendChild(mtd2);
    mapTbl.appendChild(mtr1); mapTbl.appendChild(mtr2);
    mapShortcuts.appendChild(mapTbl);
    mapsEl.appendChild(attr);
    mapsEl.appendChild(gmStyle);
    mapsEl.appendChild(mapShortcuts);
    mapRespEl.appendChild(mapsEl);
    mapAttach.appendChild(mapRespEl);
    md.appendChild(mapAttach);

    const intro = doc.createElement('p');
    intro.textContent = 'Three distinct day-trip options leaving from Milan.';
    md.appendChild(intro);

    function makePlaceCard(titleText, thumbUrl) {
      const wrap = doc.createElement('div');
      wrap.className = 'attachment-container';
      const re = doc.createElement('response-element');
      const card = doc.createElement('rich-list-card');
      const tw = doc.createElement('div');
      tw.className = 'thumbnail-wrapper';
      const img = doc.createElement('img');
      img.className = 'thumbnail';
      img.setAttribute('src', thumbUrl);
      tw.appendChild(img);
      const details = doc.createElement('div');
      details.className = 'details';
      const titleDiv = doc.createElement('div');
      titleDiv.className = 'title';
      titleDiv.textContent = titleText;
      const star = doc.createElement('img');
      star.className = 'row-icon';
      star.setAttribute('src', 'https://www.gstatic.com/gemini/maps/star.png');
      details.appendChild(titleDiv);
      details.appendChild(star);
      card.appendChild(tw);
      card.appendChild(details);
      re.appendChild(card);
      wrap.appendChild(re);
      return wrap;
    }

    // Option 1 with 2 place cards paired to list items
    const h1 = doc.createElement('h3');
    h1.textContent = 'Option 1: Lake Como';
    const p1 = doc.createElement('p');
    p1.textContent = 'Scenic lakeside drive and ferry.';
    md.appendChild(h1);
    md.appendChild(p1);
    md.appendChild(makePlaceCard('Varenna', 'https://lh3.googleusercontent.com/varenna'));
    const ul1 = doc.createElement('ul');
    const li1 = doc.createElement('li'); li1.textContent = 'Morning: Drive north to Varenna';
    ul1.appendChild(li1);
    md.appendChild(ul1);
    md.appendChild(makePlaceCard('Bellagio', 'https://lh3.googleusercontent.com/bellagio'));
    const ul2 = doc.createElement('ul');
    const li2 = doc.createElement('li'); li2.textContent = 'Midday: Ferry to Bellagio';
    ul2.appendChild(li2);
    md.appendChild(ul2);

    // Option 2 with standalone figure image
    const h2 = doc.createElement('h3');
    h2.textContent = 'Option 2: Bergamo Alta';
    const fig = doc.createElement('figure');
    const figImg = doc.createElement('img');
    figImg.setAttribute('src', 'https://lh3.googleusercontent.com/bergamo');
    const figCap = doc.createElement('figcaption');
    figCap.textContent = 'Mura Veneziane';
    fig.appendChild(figImg);
    fig.appendChild(figCap);
    const ul3 = doc.createElement('ul');
    const li3 = doc.createElement('li'); li3.textContent = 'Walk along the Venetian walls';
    ul3.appendChild(li3);
    md.appendChild(h2);
    md.appendChild(fig);
    md.appendChild(ul3);

    // Option 3 text-only
    const h3 = doc.createElement('h3');
    h3.textContent = 'Option 3: Franciacorta';
    const p3 = doc.createElement('p');
    p3.textContent = 'Vineyards and Lake Iseo.';
    md.appendChild(h3);
    md.appendChild(p3);

    resp.appendChild(md);
    doc.body.appendChild(resp);

    const readyFlows = [];
    const readyTables = [];
    const detector = createDetector({
      getSettings: () => P.DEFAULT_SETTINGS,
      onFlowReady: (info) => readyFlows.push(info),
      onTableReady: (info) => readyTables.push(info)
    });
    detector.scan();

    assert.equal(readyTables.length, 0, 'tables inside <maps> must be ignored');
    assert.equal(readyFlows.length, 1);
    const { spec } = readyFlows[0];
    assert.equal(spec.image, undefined, 'maps chrome images must not become hero image');
    assert.equal(spec.steps.length, 3);
    assert.deepEqual(spec.steps[0].items, [
      { text: 'Morning: Drive north to Varenna', image: 'https://lh3.googleusercontent.com/varenna', caption: 'Varenna' },
      { text: 'Midday: Ferry to Bellagio', image: 'https://lh3.googleusercontent.com/bellagio', caption: 'Bellagio' }
    ]);
    assert.deepEqual(spec.steps[1].items, [
      { text: 'Walk along the Venetian walls', image: 'https://lh3.googleusercontent.com/bergamo', caption: 'Mura Veneziane' }
    ]);
    const json = JSON.stringify(spec);
    assert.ok(!json.includes('star.png'));
    assert.ok(!json.includes('maps.googleapis.com/maps/vt'));
    assert.ok(!json.includes('spotlight-poi3'));
  } finally {
    globalThis.document = prevDoc;
  }
});

test('content.js: autoConvertAll mounts tables and manual blocks, while text flows stay a button', () => {
  const { doc, win } = createMockDom();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevNode = globalThis.Node;
  const prevChrome = globalThis.chrome;
  const prevMO = globalThis.MutationObserver;
  const prevStarted = globalThis.__giuContentStarted;
  const prevGetComputedStyle = globalThis.getComputedStyle;

  let stored = Object.assign({}, P.DEFAULT_SETTINGS);
  let onChangedListener = null;
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.Node = { ELEMENT_NODE: 1 };
  globalThis.getComputedStyle = () => ({ backgroundColor: 'rgb(13, 13, 18)', marginLeft: '0px', marginRight: '0px' });
  globalThis.MutationObserver = class { observe() {} disconnect() {} };
  globalThis.__giuContentStarted = false;
  globalThis.chrome = {
    runtime: { id: 'ext-test', getURL: (p) => `chrome-extension://ext-test/${p}` },
    storage: {
      local: {
        get: (defaults, cb) => cb(Object.assign({}, defaults, stored)),
        set: () => Promise.resolve()
      },
      onChanged: {
        addListener: (fn) => { onChangedListener = fn; }
      }
    }
  };

  try {
    // 1. Response with a table and a separate response with a structured flow while autoConvertAll = false
    const respTable = doc.createElement('model-response');
    const tbl = doc.createElement('table');
    const r1 = doc.createElement('tr');
    const th1 = doc.createElement('th'); th1.textContent = 'A';
    const th2 = doc.createElement('th'); th2.textContent = 'B';
    r1.appendChild(th1); r1.appendChild(th2);
    const r2 = doc.createElement('tr');
    const td1 = doc.createElement('td'); td1.textContent = '1';
    const td2 = doc.createElement('td'); td2.textContent = '2';
    r2.appendChild(td1); r2.appendChild(td2);
    tbl.appendChild(r1); tbl.appendChild(r2);
    respTable.appendChild(tbl);
    doc.body.appendChild(respTable);

    const respFlow = doc.createElement('model-response');
    const md = doc.createElement('div');
    md.className = 'markdown';
    ['1. First', '2. Second', '3. Third'].forEach((h) => {
      const h3 = doc.createElement('h3'); h3.textContent = h;
      const p = doc.createElement('p'); p.textContent = `Step ${h}`;
      md.appendChild(h3); md.appendChild(p);
    });
    respFlow.appendChild(md);
    doc.body.appendChild(respFlow);

    delete require.cache[require.resolve('../src/content/detector.js')];
    delete require.cache[require.resolve('../src/content/ui-mount.js')];
    delete require.cache[require.resolve('../src/content/content.js')];
    require('../src/content/detector.js');
    require('../src/content/ui-mount.js');
    const imageSettings = [];
    globalThis.GeminiInlineUIMount.setAutoImages = (on) => imageSettings.push(on);
    require('../src/content/content.js');
    assert.equal(imageSettings.at(-1), true, 'photos load by themselves by default');
    onChangedListener({ autoImages: { oldValue: true, newValue: false } }, 'local');
    assert.equal(imageSettings.at(-1), false, 'the popup switch reaches the widgets');

    // Default (autoConvertAll: false): manual enhancer buttons appear, no widgets mounted yet.
    assert.equal(doc.querySelectorAll('.giu-manual-render-btn').length, 2);
    assert.equal(doc.querySelectorAll('.giu-widget').length, 0);

    // Toggling autoConvertAll ON upgrades the table; a flow made from text is only ever offered.
    stored.autoConvertAll = true;
    onChangedListener({ autoConvertAll: { oldValue: false, newValue: true } }, 'local');
    assert.equal(doc.querySelectorAll('.giu-manual-render-btn').length, 1);
    assert.equal(doc.querySelectorAll('.giu-widget').length, 1);

    const respFlow2 = doc.createElement('model-response');
    const md2 = doc.createElement('div');
    md2.className = 'markdown';
    ['1. Alpha', '2. Beta', '3. Gamma'].forEach((h) => {
      const h3 = doc.createElement('h3'); h3.textContent = h;
      const p = doc.createElement('p'); p.textContent = `Body ${h}`;
      md2.appendChild(h3); md2.appendChild(p);
    });
    respFlow2.appendChild(md2);
    doc.body.appendChild(respFlow2);

    onChangedListener({ widerChat: { oldValue: false, newValue: true } }, 'local');
    assert.equal(doc.querySelectorAll('.giu-manual-render-btn').length, 2);
    assert.equal(doc.querySelectorAll('.giu-widget').length, 1);
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.Node = prevNode;
    globalThis.chrome = prevChrome;
    globalThis.MutationObserver = prevMO;
    globalThis.__giuContentStarted = prevStarted;
    globalThis.getComputedStyle = prevGetComputedStyle;
  }
});

test('prompt-chips.js: rebuilding the chips bar leaves no stale menus or extra listeners', () => {
  const { doc, win } = createMockDom();
  const prev = { document: globalThis.document, window: globalThis.window };
  globalThis.document = doc;
  globalThis.window = win;
  try {
    const composer = doc.createElement('rich-textarea');
    composer.appendChild(doc.createElement('textarea'));
    const holder = doc.createElement('div');
    holder.appendChild(composer);
    doc.body.appendChild(holder);

    // The menus are opened by ui-mount.js, which also closes them on an outside click.
    delete require.cache[require.resolve('../src/content/ui-mount.js')];
    require('../src/content/ui-mount.js');
    delete require.cache[require.resolve('../src/content/prompt-chips.js')];
    require('../src/content/prompt-chips.js');
    const C = globalThis.GeminiInlineUIChips;

    const chipsMenus = () => doc.querySelectorAll('[data-giu-chips-menu]').length;
    const openInsertMenu = () => doc.querySelectorAll('.giu-chip').find((b) => /Insert/.test(b.textContent)).click();

    C.syncPromptChips(true, true, () => {});
    openInsertMenu();
    assert.equal(chipsMenus(), 1, 'the open menu lives in <body>');

    // Gemini re-renders its composer and throws our bar away; the next sync rebuilds it.
    doc.getElementById('giu-prompt-chips-bar').remove();
    C.syncPromptChips(true, true, () => {});
    assert.ok(doc.getElementById('giu-prompt-chips-bar'));
    assert.equal(chipsMenus(), 0, 'the old bar menu was removed');

    openInsertMenu();
    assert.equal(chipsMenus(), 1);

    C.syncPromptChips(false, true, () => {});
    assert.equal(chipsMenus(), 0, 'turning chips off removes their menus too');
    assert.equal((doc.listeners.get('click') || []).length, 1, 'one shared outside-click listener');
  } finally {
    globalThis.document = prev.document;
    globalThis.window = prev.window;
  }
});

test('ui-mount.js: freezes offscreen widgets into static images and reactivates them when visible', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { doc, win } = createMockDom();
  const prev = {
    document: globalThis.document,
    window: globalThis.window,
    Node: globalThis.Node,
    getComputedStyle: globalThis.getComputedStyle,
    IntersectionObserver: globalThis.IntersectionObserver
  };

  let observerCallback = null;
  globalThis.IntersectionObserver = class {
    constructor(cb) { observerCallback = cb; }
    observe() {}
    unobserve() {}
  };
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.Node = { ELEMENT_NODE: 1 };
  globalThis.getComputedStyle = () => ({ maxWidth: 'none', marginLeft: '0px', marginRight: '0px' });

  try {
    delete require.cache[require.resolve('../src/content/ui-mount.js')];
    require('../src/content/ui-mount.js');
    const M = globalThis.GeminiInlineUIMount;

    const container = doc.createElement('div');
    const blockRoot = doc.createElement('pre');
    container.appendChild(blockRoot);
    doc.body.appendChild(container);

    const rec = M.mountWidget({
      blockRoot,
      format: 'chart',
      code: '{"type":"bar","labels":["a"],"datasets":[{"label":"x","data":[1]}]}',
      buildBridgeUrl: (id) => `https://example.test/host.html?instanceId=${id}`
    });

    const frameWin = rec.iframe.contentWindow;

    // Boot widget to RENDER_OK
    win.dispatchMessage(
      P.createMessage(P.MESSAGE_TYPES.BRIDGE_READY, { instanceId: rec.instanceId }),
      frameWin
    );
    await Promise.resolve();
    win.dispatchMessage(
      P.createMessage(P.MESSAGE_TYPES.RESIZE, { instanceId: rec.instanceId, height: 300 }),
      frameWin
    );
    win.dispatchMessage(
      P.createMessage(P.MESSAGE_TYPES.RENDER_OK, { instanceId: rec.instanceId, renderMs: 12 }),
      frameWin
    );

    // Scroll offscreen -> wait cooldown -> FREEZE_SNAPSHOT sent
    observerCallback([{ target: rec.wrapper, isIntersecting: false }]);
    t.mock.timers.tick(4100);
    assert.equal(frameWin.posted.some((m) => m.type === P.MESSAGE_TYPES.FREEZE_SNAPSHOT), true);

    // Snapshot returns -> iframe removed, static image mounted, hasLiveUi stays true, healWidgets leaves it frozen
    win.dispatchMessage(
      P.createMessage(P.MESSAGE_TYPES.FREEZE_SNAPSHOT_RESULT, {
        instanceId: rec.instanceId,
        dataUrl: 'data:image/png;base64,iVBORw0KGgo='
      }),
      frameWin
    );
    assert.equal(rec.iframe.parentNode, null, 'iframe torn down while frozen');
    const frozenImg = rec.wrapper.querySelector('.giu-viewport')._shadow.querySelector('.giu-frozen-img');
    assert.ok(frozenImg, 'static image rendered in shadow root');
    assert.equal(M.hasLiveUi(blockRoot), true, 'frozen widget still counts as live UI');
    M.healWidgets(true);
    assert.equal(rec.iframe.parentNode, null, 'healWidgets does not unfreeze');

    // Scroll back into view -> iframe re-attached, overlay stays until RENDER_OK
    observerCallback([{ target: rec.wrapper, isIntersecting: true }]);
    assert.ok(rec.iframe.parentNode, 'iframe restored on reactivation');
    assert.equal(frozenImg.classList.contains('giu-frozen-overlay'), true);

    win.dispatchMessage(
      P.createMessage(P.MESSAGE_TYPES.BRIDGE_READY, { instanceId: rec.instanceId }),
      frameWin
    );
    await Promise.resolve();
    win.dispatchMessage(
      P.createMessage(P.MESSAGE_TYPES.RENDER_OK, { instanceId: rec.instanceId, renderMs: 8 }),
      frameWin
    );
    assert.equal(frozenImg.parentNode, null, 'frozen image removed after RENDER_OK');
  } finally {
    t.mock.timers.reset();
    globalThis.document = prev.document;
    globalThis.window = prev.window;
    globalThis.Node = prev.Node;
    globalThis.getComputedStyle = prev.getComputedStyle;
    globalThis.IntersectionObserver = prev.IntersectionObserver;
  }
});

test('setStreamingBadge transitions status phases and slow animation class for long generations', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { doc, win } = createMockDom();
  const prev = {
    document: globalThis.document,
    window: globalThis.window,
    Node: globalThis.Node
  };
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.Node = { ELEMENT_NODE: 1 };

  try {
    delete require.cache[require.resolve('../src/content/ui-mount.js')];
    require('../src/content/ui-mount.js');
    const M = globalThis.GeminiInlineUIMount;

    const container = doc.createElement('div');
    doc.body.appendChild(container);
    const blockRoot = doc.createElement('code-block');
    container.appendChild(blockRoot);

    M.setStreamingBadge(blockRoot, true, 'html', 400);
    const card = container.querySelector('.giu-loading-card');
    assert.ok(card);
    assert.equal(card.querySelector('.giu-status-text').textContent, 'Writing\u2026');
    assert.equal(card.classList.contains('giu-loading-slow'), false);

    t.mock.timers.tick(5000);
    assert.equal(card.querySelector('.giu-status-text').textContent, 'Taking a moment\u2026 \u00b7 ~100 tokens');
    assert.equal(card.classList.contains('giu-loading-slow'), true);

    M.setStreamingBadge(blockRoot, true, 'html', 1200);
    assert.equal(card.querySelector('.giu-status-text').textContent, 'Taking a moment\u2026 \u00b7 ~300 tokens');

    t.mock.timers.tick(10000);
    assert.equal(card.querySelector('.giu-status-text').textContent, 'Large block \u2014 still writing\u2026 \u00b7 ~300 tokens');
    assert.equal(card.classList.contains('giu-loading-slow'), true);

    M.setStreamingBadge(blockRoot, false, 'html');
    assert.equal(container.querySelector('.giu-loading-card'), null);
  } finally {
    t.mock.timers.reset();
    globalThis.document = prev.document;
    globalThis.window = prev.window;
    globalThis.Node = prev.Node;
  }
});

test('prompt-chips.js: the Widgets button is a plain on/off switch', () => {
  const { doc, win } = createMockDom();
  const prev = { document: globalThis.document, window: globalThis.window };
  globalThis.document = doc;
  globalThis.window = win;
  try {
    const composer = doc.createElement('rich-textarea');
    composer.appendChild(doc.createElement('textarea'));
    const holder = doc.createElement('div');
    holder.appendChild(composer);
    doc.body.appendChild(holder);
    delete require.cache[require.resolve('../src/content/prompt-chips.js')];
    require('../src/content/prompt-chips.js');
    const C = globalThis.GeminiInlineUIChips;
    let on = true;
    const sync = () => C.syncPromptChips(true, on, () => { on = !on; sync(); });
    sync();

    const chip = doc.querySelectorAll('.giu-auto-chip')[0];
    const shown = () => [chip.textContent, chip.classList.contains('giu-chip-active'), chip.getAttribute('aria-pressed')];
    assert.deepEqual(shown(), ['Widgets on', true, 'true']);
    chip.click();
    assert.deepEqual(shown(), ['Widgets off', false, 'false']);
    chip.click();
    assert.deepEqual(shown(), ['Widgets on', true, 'true']);
  } finally {
    globalThis.document = prev.document;
    globalThis.window = prev.window;
  }
});

test('prompt-chips.js: askGemini sends a widget question only after a real click and in an empty box', async () => {
  const { doc, win } = createMockDom();
  const prev = { document: globalThis.document, window: globalThis.window };
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const activation = { isActive: true };
  globalThis.document = doc;
  globalThis.window = win;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userActivation: activation } });
  try {
    const area = doc.createElement('input-area-v2');
    const holder = doc.createElement('div');
    const composer = doc.createElement('rich-textarea');
    const box = doc.createElement('textarea');
    composer.appendChild(box);
    holder.appendChild(composer);
    area.appendChild(holder);
    doc.body.appendChild(area);
    const sent = [];
    const send = doc.createElement('button');
    send.addEventListener('click', () => { sent.push(box.value); box.value = ''; });
    let streaming = false;
    const S = globalThis.GeminiInlineUISelectors;
    box.closest = (sel) => (sel === S.COMPOSER_AREA ? area : sel === S.COMPOSER_ANCHOR ? composer : null);
    area.querySelector = (sel) => (sel === S.STOP_BUTTON ? (streaming ? {} : null) : sel === S.SEND_BUTTON && box.value ? send : null);

    delete require.cache[require.resolve('../src/content/prompt-chips.js')];
    require('../src/content/prompt-chips.js');
    const C = globalThis.GeminiInlineUIChips;
    const settings = { ...P.DEFAULT_SETTINGS };
    C.installAutoRouter(() => settings);

    // A double click asks once; with Auto-UI on the mention goes with it.
    assert.deepEqual(await Promise.all([C.askGemini('Give me 3 ideas'), C.askGemini('Give me 3 ideas')]), [true, true]);
    assert.deepEqual(sent, [`Give me 3 ideas\n\n${P.SKILL_MENTION}`]);
    settings.autoUiPrompt = false;
    assert.equal(await C.askGemini('More'), true);
    assert.equal(sent[1], 'More');

    // Written, but left to the user.
    activation.isActive = false;
    assert.equal(await C.askGemini('Sneaky'), false, 'no click');
    assert.equal(box.value, 'Sneaky');
    activation.isActive = true;
    box.value = 'my draft';
    assert.equal(await C.askGemini('More'), false, 'the user is writing');
    assert.equal(box.value, 'my draft\n\nMore');
    box.value = '';
    streaming = true;
    assert.equal(await C.askGemini('More'), false, 'an answer is being written');
    assert.equal(box.value, 'More');
    assert.equal(sent.length, 2);
  } finally {
    globalThis.document = prev.document;
    globalThis.window = prev.window;
    if (nav) Object.defineProperty(globalThis, 'navigator', nav); else delete globalThis.navigator;
  }
});

// Seen on gemini.google.com: after the first widget in a chat, Auto-UI stopped adding its
// mention because the widget's own editor textarea was taken for Gemini's message box.
for (const kind of ['contenteditable', 'textarea']) {
  test(`prompt-chips.js: finds Gemini's ${kind} message box in a chat that already has widgets`, () => {
    const { doc, win } = createMockDom();
    const prev = { document: globalThis.document, window: globalThis.window, InputEvent: globalThis.InputEvent };
    globalThis.document = doc;
    globalThis.window = win;
    globalThis.InputEvent = class { constructor(type) { this.type = type; } };
    try {
      const widget = doc.createElement('div');
      widget.className = 'giu-widget';
      const editor = doc.createElement('textarea');
      widget.appendChild(editor);
      doc.body.appendChild(widget);

      const composer = doc.createElement('rich-textarea');
      const box = doc.createElement(kind === 'textarea' ? 'textarea' : 'div');
      if (kind === 'contenteditable') box.setAttribute('contenteditable', 'true');
      box.focus = () => {};
      editor.focus = () => {};
      composer.appendChild(box);
      doc.body.appendChild(composer);
      const read = () => (kind === 'textarea' ? box.value : box.textContent) || '';
      if (kind === 'textarea') box.value = 'Compare three laptops for me';
      else box.textContent = 'Compare three laptops for me';

      delete require.cache[require.resolve('../src/content/prompt-chips.js')];
      require('../src/content/prompt-chips.js');
      globalThis.GeminiInlineUIChips.installAutoRouter(() => P.DEFAULT_SETTINGS);
      (doc.listeners.get('keydown') || []).forEach((fn) => (fn.handler || fn)({ key: 'Enter', target: box }));

      assert.ok(read().includes(P.SKILL_MENTION), 'the mention is added on send');
      assert.ok(!(editor.value || ''), 'the widget editor is left alone');
    } finally {
      Object.assign(globalThis, prev);
    }
  });
}

test('prompt-chips.js: an @inline-ui mention that Gemini turned into a chip is still read as one', () => {
  const { getComposerText } = globalThis.GeminiInlineUIChips;
  const chip = { textContent: '\uFEFFinline-ui\uFEFF' };
  const line = (text, chips = []) => ({ textContent: text, querySelectorAll: () => chips });
  const text = getComposerText({ children: [line('Explain routing'), line(`${chip.textContent} Answer with a diagram.`, [chip])] });
  assert.equal(text, 'Explain routing\n@inline-ui Answer with a diagram.');
  assert.equal(P.resolveAutoPromptDirective(text, P.DEFAULT_SETTINGS), null, 'Auto-UI adds no second line');
});

test('prompt-chips.js: each Insert choice is a clear request that Auto-UI leaves alone', () => {
  const C = globalThis.GeminiInlineUIChips;
  const P = globalThis.GeminiInlineUIProtocol;
  assert.equal(new Set(C.CHIPS.map((c) => c.label)).size, C.CHIPS.length);
  for (const chip of C.CHIPS) {
    const text = C.chipDirective(chip);
    assert.match(text, /^@inline-ui /);
    assert.match(text, /instead of a generated image, Canvas/);
    assert.ok(text.length < 1000, chip.label);
    assert.equal(P.resolveAutoPromptDirective(`Explain friction. ${text}`, P.DEFAULT_SETTINGS), null, chip.label);
  }
  const app = C.chipDirective(C.CHIPS[0]);
  assert.match(app, /Build a visual interactive app/);
  assert.match(app, /<!-- gemini-ui -->/);
});
