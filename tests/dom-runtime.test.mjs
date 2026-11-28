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
    contains(target) {
      return doc.documentElement.contains(target);
    },
    addEventListener(type, fn) {
      if (!doc.listeners.has(type)) doc.listeners.set(type, []);
      doc.listeners.get(type).push(fn);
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
      (winListeners.get('keydown') || []).forEach((fn) => fn({ key }));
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
    assert.ok(container.querySelector('.giu-loading-card'));
    M.setStreamingBadge(blockRoot, true, 'plot');
    assert.equal(container.querySelector('.giu-loading-card .giu-badge').textContent, 'Math & Bode Plot');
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

    // RENDER_ERROR shows error banner
    win.dispatchMessage(
      P.createMessage(P.MESSAGE_TYPES.RENDER_ERROR, { instanceId: rec.instanceId, message: 'Bad JSON', line: 3 }),
      rec.iframe.contentWindow
    );
    const errBanner = rec.wrapper.querySelector('.giu-error-banner');
    assert.equal(errBanner.classList.contains('giu-hidden'), false);
    assert.match(rec.wrapper.querySelector('.giu-error-text').textContent, /Bad JSON \(line 3\)/);

    // STATE_SAVE forwards to progress store
    win.dispatchMessage(
      P.createMessage(P.MESSAGE_TYPES.STATE_SAVE, { instanceId: rec.instanceId, state: { idx: 1 } }),
      rec.iframe.contentWindow
    );

    // Toolbar layout: Collapse, Fullscreen, Export, and ⋯ menu (Code, Edit, Copy, Reload)
    const btns = rec.wrapper.querySelectorAll('.giu-toolbar-right .giu-btn');
    assert.deepEqual(btns.map((b) => b.textContent), ['▾', 'Fullscreen', 'Export ▾', '⋯']);
    const [collapseBtn, fullscreenBtn, , moreBtn] = btns;
    moreBtn.click();
    const menuItems = doc.body.querySelectorAll('.giu-menu:not(.giu-hidden) .giu-menu-item');
    assert.deepEqual(menuItems.map((b) => b.textContent), ['Code', 'Edit', 'Copy', 'Reload']);
    const [toggleBtn, editBtn, , reloadBtn] = menuItems;

    // Edit -> Apply & Re-render sends updated payload
    editBtn.click();
    rec.wrapper.querySelector('.giu-editor-input').value = '{"type":"pie","labels":["a"],"datasets":[{"label":"x","data":[2]}]}';
    rec.wrapper.querySelector('.giu-btn-primary').click();
    await Promise.resolve();
    assert.match(rec.iframe.contentWindow.posted.at(-1).code, /"pie"/);

    // Reload re-sends payload
    reloadBtn.click();
    await Promise.resolve();
    assert.equal(rec.iframe.contentWindow.posted.at(-1).type, P.MESSAGE_TYPES.RENDER_PAYLOAD);

    // Fullscreen modal open & Escape close
    collapseBtn.click();
    assert.equal(rec.wrapper.classList.contains('giu-collapsed'), true);
    toggleBtn.click();
    assert.equal(blockRoot.classList.contains('giu-hidden-code'), false);
    fullscreenBtn.click();
    assert.ok(doc.body.querySelector('.giu-modal-overlay'));
    win.dispatchKeydown('Escape');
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
  } finally {
    t.mock.timers.reset();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.Node = prevNode;
    globalThis.getComputedStyle = prevGetComputedStyle;
  }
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
        documentElement: { scrollHeight: 300, offsetHeight: 300 },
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
  assert.match(host.querySelector('.giu-photo-gate-label').textContent, /images\.example\.org/);
  host.querySelector('.giu-photo-btn').click();
  const loaded = host.querySelector('img');
  assert.ok(loaded);
  assert.equal(loaded.src, 'https://images.example.org/kyoto.jpg');
  assert.equal(loaded.referrerPolicy, 'no-referrer');

  const dataHost = doc.createElement('div');
  win.giuRenderBannerPhoto(dataHost, 'data:image/png;base64,AA==', 'Inline');
  assert.ok(dataHost.querySelector('img'));
});
