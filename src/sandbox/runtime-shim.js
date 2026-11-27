(function (root) {
  'use strict';

  function getShimScript(instanceId) {
    const safeId = JSON.stringify(String(instanceId || ''));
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

  function measureHeight() {
    var docEl = document.documentElement;
    var body = document.body;
    var h = Math.max(
      docEl ? docEl.scrollHeight : 0,
      docEl ? docEl.offsetHeight : 0,
      body ? body.scrollHeight : 0,
      body ? body.offsetHeight : 0
    );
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

  root.GeminiInlineRuntimeShim = {
    getShimScript,
    insertIntoFullDocument
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
