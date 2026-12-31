(function (root) {
  'use strict';

  // JSON that is safe to place inside an inline <script> (no "</script>" breakout).
  function scriptSafeJson(value) {
    return JSON.stringify(value === undefined ? null : value)
      .replace(/</g, '\\u003c')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
  }

  // Loaded on demand inside the widget when the user exports a PNG. The bundled copy is used
  // (vendorBase); the pinned CDN address is what scripts/vendor.mjs downloads and checks.
  const HTML_TO_IMAGE_URL = 'https://cdn.jsdelivr.net/npm/html-to-image@1.11.13/dist/html-to-image.js';
  const HTML_TO_IMAGE_SRI = 'sha384-Tha/42qsYmpYmQ07pX+nJzkKumO0BzKJxK/uzVc7xyBQxVCUgQBhQIG8L7vXK+9C';

  function getShimScript(instanceId, savedState, vendorBase) {
    const exporterUrl = vendorBase ? `${vendorBase}html-to-image.js` : HTML_TO_IMAGE_URL;
    const safeId = JSON.stringify(String(instanceId || ''));
    const safeState = scriptSafeJson(savedState || null);
    return `<script>
(function () {
  var INSTANCE_ID = ${safeId};
  var CHANNEL = 'GEMINI_INLINE_UI_V1';
  var startTime = performance.now();
  var resizeTimer = null;
  var lastHeight = 0;
  var okSent = false;
  var hasError = false;

  try {
    window.alert = function () {};
    window.confirm = function () { return true; };
    window.prompt = function () { return null; };
  } catch (_) {}

  function post(payload) {
    try {
      window.parent.postMessage(Object.assign({
        channel: CHANNEL,
        instanceId: INSTANCE_ID
      }, payload), '*');
    } catch (_) {}
  }

  // Persistence API for widgets: read giuState.initial on start, call giuState.save(obj)
  // whenever progress changes. Saves are debounced and stored by the extension per widget.
  // The giu kit stores its own values with keep(), so a page that also calls save()
  // never loses them, and they never overwrite what the page saved.
  var saveTimer = null;
  var initial = ${safeState};
  var current = Object.assign({}, initial);
  var kept = {};
  ['giuInputs', 'giuStep'].forEach(function (key) { if (key in current) kept[key] = current[key]; });
  function store(next) {
    var snapshot;
    try { snapshot = JSON.parse(JSON.stringify(next)); } catch (_) { return; }
    current = snapshot;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { post({ type: 'STATE_SAVE', state: current }); }, 300);
  }
  window.giuState = {
    initial: initial,
    save: function (state) {
      if (state && typeof state === 'object') store(Object.assign({}, state, kept));
    },
    keep: function (patch) {
      Object.assign(kept, patch);
      store(Object.assign({}, current, kept));
    }
  };

  // Plan widgets: ask Gemini to go deeper into a subject.
  window.giuAsk = function (topic, plan) {
    post({ type: 'INSERT_PROMPT', topic: String(topic || '').slice(0, 120), plan: String(plan || '').slice(0, 120) });
  };

  // A \`ui\` button: ask Gemini this. The page sends it only after a real click.
  window.giuInsert = function (text) {
    post({ type: 'INSERT_PROMPT', text: String(text || '').slice(0, 1000) });
  };

  // A photo, a map tile or a street route, fetched by the extension's bridge (this frame has no
  // network). Resolves to null when there is none. Templates call it with the autoImages setting on, or after a click.
  var lookups = {};
  var lastLookup = 0;
  window.giuLookup = function (kind, query) {
    return new Promise(function (resolve) {
      var id = (lastLookup += 1);
      lookups[id] = resolve;
      setTimeout(function () { if (lookups[id]) { delete lookups[id]; resolve(null); } }, 20000);
      post({ type: 'LOOKUP', id: id, kind: kind, query: query });
    });
  };

  function measureHeight() {
    var docEl = document.documentElement;
    var body = document.body;
    // The document is never shorter than its frame, so it can't tell that content shrank.
    // Templates laid out only in normal flow opt in to fit their body instead.
    var fit = Boolean(body && body.hasAttribute && body.hasAttribute('data-giu-fit'));
    var h = fit ? body.offsetHeight : Math.max(
      docEl ? docEl.scrollHeight : 0,
      docEl ? docEl.offsetHeight : 0,
      body ? body.scrollHeight : 0,
      body ? body.offsetHeight : 0
    );
    if (body && body.children && body.children.length > 0) {
      for (var i = 0; i < body.children.length; i += 1) {
        var child = body.children[i];
        if (child && child.getBoundingClientRect) {
          var rect = child.getBoundingClientRect();
          if (rect && Number.isFinite(rect.bottom)) {
            h = Math.max(h, Math.ceil(rect.bottom) + 16);
          }
        }
      }
    }
    if (!Number.isFinite(h) || h <= 0) {
      h = 160;
    }
    h = Math.min(2400, Math.max(120, Math.round(h)));
    return h;
  }

  function sendResizeNow() {
    var h = measureHeight();
    if (h !== lastHeight) {
      lastHeight = h;
      post({ type: 'RESIZE', height: h });
    }
  }

  function scheduleResize() {
    if (resizeTimer) {
      clearTimeout(resizeTimer);
    }
    resizeTimer = setTimeout(sendResizeNow, 50);
  }

  function sendRenderOk() {
    if (okSent || hasError) return;
    okSent = true;
    var renderMs = Math.max(0, Math.round(performance.now() - startTime));
    post({ type: 'RENDER_OK', renderMs: renderMs });
    sendResizeNow();
  }

  window.addEventListener('error', function (event) {
    // Chrome reports a skipped resize notification as an error; nothing is broken.
    if (event && /^ResizeObserver loop/.test(event.message || '')) return;
    hasError = true;
    var msg = (event && event.message) ? event.message : 'Script runtime error';
    var line = (event && typeof event.lineno === 'number') ? event.lineno : null;
    post({ type: 'RENDER_ERROR', message: msg, line: line });
  });

  window.addEventListener('unhandledrejection', function (event) {
    hasError = true;
    var reason = event ? event.reason : null;
    var msg = (reason && reason.message) ? reason.message : String(reason || 'Unhandled promise rejection');
    post({ type: 'RENDER_ERROR', message: msg, line: null });
  });

  if (typeof ResizeObserver !== 'undefined') {
    var ro = new ResizeObserver(scheduleResize);
    if (document.documentElement) {
      ro.observe(document.documentElement);
    }
    if (document.body) {
      ro.observe(document.body);
    } else {
      document.addEventListener('DOMContentLoaded', function () {
        if (document.body) ro.observe(document.body);
      });
    }
  }

  window.addEventListener('DOMContentLoaded', scheduleResize);
  window.addEventListener('load', function () {
    scheduleResize();
    setTimeout(sendRenderOk, 30);
    setTimeout(scheduleResize, 250);
    setTimeout(scheduleResize, 800);
  });
  if (typeof MutationObserver !== 'undefined') {
    var mo = new MutationObserver(scheduleResize);
    if (document.body) {
      mo.observe(document.body, { childList: true, subtree: true });
    } else {
      document.addEventListener('DOMContentLoaded', function () {
        if (document.body) mo.observe(document.body, { childList: true, subtree: true });
      });
    }
  }
  // Moved to or from fullscreen: report the height again even if it is the last one sent.
  var lastWidth = window.innerWidth;
  window.addEventListener('resize', function () {
    if (window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    lastHeight = 0;
    scheduleResize();
  });
  window.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !event.defaultPrevented) post({ type: 'ESCAPE_PRESSED' });
  });
  window.addEventListener('transitionend', scheduleResize);
  window.addEventListener('animationend', scheduleResize);

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(scheduleResize).catch(function () {});
  }

  if (document.readyState === 'complete') {
    scheduleResize();
    setTimeout(sendRenderOk, 30);
  }

  // PNG export of the whole widget, requested by the page toolbar.
  // html-to-image drops <canvas> content (Chart.js charts came out empty), so each canvas is
  // swapped for an <img> of its current pixels for the duration of the snapshot.
  function freezeCanvases() {
    var swaps = [];
    Array.prototype.forEach.call(document.querySelectorAll('canvas'), function (canvas) {
      var url;
      try { url = canvas.toDataURL('image/png'); } catch (_) { return; }
      var rect = canvas.getBoundingClientRect();
      var img = document.createElement('img');
      img.src = url;
      img.className = canvas.className;
      img.style.cssText = canvas.style.cssText;
      img.style.width = rect.width + 'px';
      img.style.height = rect.height + 'px';
      img.style.display = getComputedStyle(canvas).display;
      canvas.parentNode.insertBefore(img, canvas);
      var prevDisplay = canvas.style.display;
      canvas.style.display = 'none';
      swaps.push(function () { img.remove(); canvas.style.display = prevDisplay; });
    });
    return function restore() { swaps.forEach(function (fn) { fn(); }); };
  }

  function isVisible(el) {
    if (!el) return false;
    var cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function findExportTarget() {
    var selectors = [
      '[data-giu-export-target]',
      '#sc-world',
      '#graph-svg',
      '#mindmap',
      '#radial-svg',
      '#cards-view',
      '#columns-view',
      '#explorer-view',
      '#stage svg',
      '#oi-chart',
      '#tbl-chart',
      '#tbl-wrap',
      '#flow-root',
      '#m-root'
    ];
    for (var i = 0; i < selectors.length; i += 1) {
      var el = document.querySelector(selectors[i]);
      if (isVisible(el)) return el;
    }
    return document.body;
  }

  function prepareTargetSnapshot(target) {
    var restores = [];
    Array.prototype.forEach.call(target.querySelectorAll('svg path, svg line, svg polyline, svg circle, svg rect'), function (el) {
      var cs = getComputedStyle(el);
      if (!el.getAttribute('fill') && cs.fill) {
        var prevF = el.getAttribute('fill');
        el.setAttribute('fill', cs.fill);
        restores.push(function () { if (prevF === null) el.removeAttribute('fill'); else el.setAttribute('fill', prevF); });
      }
      if (!el.getAttribute('stroke') && cs.stroke && cs.stroke !== 'none') {
        var prevS = el.getAttribute('stroke');
        el.setAttribute('stroke', cs.stroke);
        restores.push(function () { if (prevS === null) el.removeAttribute('stroke'); else el.setAttribute('stroke', prevS); });
      }
    });

    if (target.style && target.style.transform) {
      var prevTransform = target.style.transform;
      target.style.transform = 'none';
      restores.push(function () { target.style.transform = prevTransform; });
    }

    Array.prototype.forEach.call(target.querySelectorAll('*'), function (el) {
      if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2) {
        var cs = getComputedStyle(el);
        if (cs.overflowX === 'auto' || cs.overflowX === 'scroll' || cs.overflowY === 'auto' || cs.overflowY === 'scroll') {
          var prevCss = el.style.cssText;
          el.style.overflow = 'visible';
          el.style.maxHeight = 'none';
          el.style.maxWidth = 'none';
          if (el.scrollWidth > el.clientWidth) el.style.width = el.scrollWidth + 'px';
          if (el.scrollHeight > el.clientHeight) el.style.height = el.scrollHeight + 'px';
          restores.push(function () { el.style.cssText = prevCss; });
        }
      }
    });

    var rect = target.getBoundingClientRect();
    var width = Math.max(target.scrollWidth || 0, Math.ceil(rect.width));
    var height = Math.max(target.scrollHeight || 0, Math.ceil(rect.height));

    return {
      width: Math.max(1, width),
      height: Math.max(1, height),
      restore: function () {
        for (var i = restores.length - 1; i >= 0; i -= 1) restores[i]();
      }
    };
  }

  function resolveSnapshotBg(target) {
    var body = document.body;
    var bg = target ? getComputedStyle(target).backgroundColor : '';
    if (!bg || bg === 'rgba(0, 0, 0, 0)') bg = body ? getComputedStyle(body).backgroundColor : '';
    if (!bg || bg === 'rgba(0, 0, 0, 0)') bg = document.documentElement ? getComputedStyle(document.documentElement).backgroundColor : '';
    return bg && bg !== 'rgba(0, 0, 0, 0)' ? bg : '#131314';
  }

  function snapshot() {
    var target = findExportTarget();
    var finalBg = resolveSnapshotBg(target);

    if (target.tagName === 'CANVAS') {
      try {
        var out = document.createElement('canvas');
        out.width = target.width;
        out.height = target.height;
        var ctx = out.getContext('2d');
        ctx.fillStyle = finalBg;
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(target, 0, 0);
        return Promise.resolve(out.toDataURL('image/png'));
      } catch (_) {}
    }

    var restoreCanvases = freezeCanvases();
    var prep = prepareTargetSnapshot(target);
    return window.htmlToImage.toPng(target, {
      pixelRatio: 2,
      backgroundColor: finalBg,
      width: prep.width,
      height: prep.height
    }).then(
      function (url) { prep.restore(); restoreCanvases(); return url; },
      function (err) { prep.restore(); restoreCanvases(); throw err; }
    );
  }

  function viewportSnapshot() {
    var target = document.body || document.documentElement;
    // The picture stands in for a see-through widget, so it is see-through too.
    var finalBg = document.documentElement.classList.contains('giu-bare') ? undefined : resolveSnapshotBg(target);
    var width = Math.max(1, window.innerWidth || (target ? target.clientWidth : 0) || 320);
    var height = Math.max(1, window.innerHeight || lastHeight || measureHeight());
    var ratio = Math.min(window.devicePixelRatio || 1, 2);
    var restoreCanvases = freezeCanvases();
    return window.htmlToImage.toPng(target, {
      pixelRatio: ratio,
      backgroundColor: finalBg,
      width: width,
      height: height
    }).then(
      function (url) { restoreCanvases(); return url; },
      function (err) { restoreCanvases(); throw err; }
    );
  }

  function withHtmlToImage(onReady, onError) {
    if (window.htmlToImage) return onReady();
    var s = document.createElement('script');
    s.src = ${scriptSafeJson(exporterUrl)};${vendorBase ? '' : `
    s.integrity = ${JSON.stringify(HTML_TO_IMAGE_SRI)};
    s.crossOrigin = 'anonymous';`}
    s.onload = onReady;
    s.onerror = function () { onError('Could not load the image exporter.'); };
    document.head.appendChild(s);
  }

  function exportPng() {
    withHtmlToImage(
      function () {
        // A saved picture has no toolbar, so it gets the title and the background back.
        var root = document.documentElement;
        var classes = root.className;
        root.classList.remove('giu-embedded', 'giu-bare');
        var done = function () { root.className = classes; };
        var shot = snapshot();
        shot.then(done, done);
        shot
          .then(function (dataUrl) { post({ type: 'EXPORT_RESULT', dataUrl: dataUrl }); })
          .catch(function (err) { post({ type: 'EXPORT_RESULT', error: String((err && err.message) || err || 'Export failed') }); });
      },
      function (msg) { post({ type: 'EXPORT_RESULT', error: msg }); }
    );
  }

  function freezeSnapshot() {
    withHtmlToImage(
      function () {
        viewportSnapshot()
          .then(function (dataUrl) { post({ type: 'FREEZE_SNAPSHOT_RESULT', dataUrl: dataUrl }); })
          .catch(function (err) { post({ type: 'FREEZE_SNAPSHOT_RESULT', error: String((err && err.message) || err || 'Snapshot failed') }); });
      },
      function (msg) { post({ type: 'FREEZE_SNAPSHOT_RESULT', error: msg }); }
    );
  }

  window.addEventListener('message', function (event) {
    var d = event.data;
    if (event.source !== window.parent || !d || d.channel !== CHANNEL || d.instanceId !== INSTANCE_ID) return;
    if (d.type === 'EXPORT_PNG') exportPng();
    else if (d.type === 'FREEZE_SNAPSHOT') freezeSnapshot();
    else if (d.type === 'UPDATE_PAYLOAD' && window.giuUpdate) window.giuUpdate(d.spec, d.done);
    else if (d.type === 'LOOKUP_RESULT' && lookups[d.id]) {
      var done = lookups[d.id];
      delete lookups[d.id];
      done(d.result);
    }
  });
})();
</script>`;
  }

  // Matches <head> / <head ...> but not <header>; same for <body>.
  const HEAD_OPEN_RE = /<head(?:\s[^>]*)?>/i;
  const BODY_OPEN_RE = /<body(?:\s[^>]*)?>/i;

  // Puts the shim as early as possible in a full HTML document so its error/resize
  // listeners are installed before any generated script runs.
  function insertIntoFullDocument(html, shim) {
    if (HEAD_OPEN_RE.test(html)) {
      return html.replace(HEAD_OPEN_RE, (match) => `${match}\n${shim}`);
    }
    if (BODY_OPEN_RE.test(html)) {
      return html.replace(BODY_OPEN_RE, (match) => `${shim}\n${match}`);
    }
    // Keep a leading doctype first, otherwise the document drops into quirks mode.
    const doctype = html.match(/^<!doctype[^>]*>/i);
    if (doctype) {
      return `${doctype[0]}\n${shim}${html.slice(doctype[0].length)}`;
    }
    return `${shim}\n${html}`;
  }

  // Locks a built-in template document down with a <meta> CSP (it narrows the sandbox page's
  // policy, never widens it). Only our own inline scripts run (they get the nonce) plus the
  // exact library files the template references; nothing can fetch, post forms or load frames.
  // Data from Gemini is embedded in these documents, so markup smuggled into that data
  // (inline handlers, <script> tags) cannot execute.
  function applyStrictPolicy(html, nonce, vendorBase) {
    const cdnScripts = new Set([vendorBase ? `${vendorBase}html-to-image.js` : HTML_TO_IMAGE_URL]);
    html.replace(/<script\s[^>]*\bsrc="((?:https?|chrome-extension):\/\/[^"\s;,]+)"/gi, (m, url) => {
      // Scripts inside Gemini's SVG must not add their own address to the policy.
      if (!/\bdata-giu-untrusted\b/.test(m)) cdnScripts.add(url);
      return m;
    });
    const cdnStyles = new Set();
    html.replace(/<link\s[^>]*\bhref="((?:https?|chrome-extension):\/\/[^"\s;,]+)"/gi, (m, url) => {
      cdnStyles.add(url);
      return m;
    });
    const styleSrc = cdnStyles.size > 0
      ? `style-src 'unsafe-inline' ${Array.from(cdnStyles).join(' ')}`
      : "style-src 'unsafe-inline'";
    // The bundled KaTeX stylesheet carries its fonts as data: URLs.
    const fontSrc = Array.from(cdnStyles).some((url) => url.startsWith('https:'))
      ? 'font-src data: https://cdn.jsdelivr.net'
      : 'font-src data:';
    const policy = [
      "default-src 'none'",
      `script-src 'nonce-${nonce}' ${Array.from(cdnScripts).join(' ')}`,
      styleSrc,
      'img-src data: blob: https:',
      fontSrc,
      'connect-src data: blob:',
      "base-uri 'none'",
      "form-action 'none'"
    ].join('; ');
    const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}">`;
    // Nonce every inline script; library files are allowed by their exact URL instead.
    const nonced = html.replace(/<script>/gi, `<script nonce="${nonce}">`);
    // The meta tag must precede every script it governs, so it goes first in <head>.
    return nonced.replace(HEAD_OPEN_RE, (match) => `${match}\n${meta}`);
  }

  root.GeminiInlineRuntimeShim = {
    applyStrictPolicy,
    getShimScript,
    insertIntoFullDocument
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
