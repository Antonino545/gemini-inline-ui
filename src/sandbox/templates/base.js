// Shared pieces for the widget templates. Loaded first; each format file in this folder
// adds its build<Format>Html builder to root.GeminiInlineTemplates.
(function (root) {
  'use strict';

  const BASE_DARK_CSS = `
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #0d0d12;
      color: #ececf1;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      overflow-x: hidden;
      line-height: 1.5;
    }
  `;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildSvgHtml(svgCode) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { display: flex; align-items: center; justify-content: center; padding: 16px; min-height: 160px; }
  svg { max-width: 100%; height: auto; }
</style>
</head>
<body>${svgCode}</body>
</html>`;
  }

  function buildErrorHtml(message) {
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><style>${BASE_DARK_CSS}</style></head>
<body>
  <div style="padding:16px;color:#fca5a5;font-size:14px;">${escapeHtml(message)}</div>
</body>
</html>`;
  }

  const KATEX_HEAD = [
    '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" integrity="sha384-nB0miv6/jRmo5UMMR1wu3Gz6NLsoTkbqJghGIsx//Rlm+ZU03BU6SQNC66uf4l5+" crossorigin="anonymous" />',
    '<script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js" integrity="sha384-7zkQWkzuo3B5mTepMUcHkMB5jZaolc2xDwL6VFqjFALcbeS9Ggm/Yr2r3Dy4lfFg" crossorigin="anonymous"></script>'
  ].join('\n');

  // Safe DOM-based $...$ and $$...$$ KaTeX renderer (never uses innerHTML on untrusted text).
  const KATEX_RENDER_JS = `<script>
    // A closing $ followed by a digit is a price range ("$899-$999"), not math.
    window.giuRenderMath = function (rootEl) {
      if (!rootEl || !window.katex) return;
      var MATH_RE = /\\$\\$([\\s\\S]+?)\\$\\$|\\$([^\\s$\\n][^$\\n]*?[^\\s$\\n]|[^\\s$\\n])\\$(?!\\d)/g;
      var walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
      var nodes = [];
      var cur;
      while ((cur = walker.nextNode())) {
        if (!cur.nodeValue || cur.nodeValue.indexOf('$') === -1) continue;
        var p = cur.parentElement;
        if (p && p.closest('script, style, code, pre, .katex')) continue;
        nodes.push(cur);
      }
      nodes.forEach(function (node) {
        var text = node.nodeValue;
        MATH_RE.lastIndex = 0;
        var m = MATH_RE.exec(text);
        if (!m) return;
        var frag = document.createDocumentFragment();
        var last = 0;
        while (m) {
          if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
          var display = m[1] !== undefined;
          var tex = display ? m[1] : m[2];
          var span = document.createElement('span');
          try {
            window.katex.render(tex, span, { throwOnError: false, displayMode: display });
          } catch (_) {
            span.textContent = m[0];
          }
          frag.appendChild(span);
          last = m.index + m[0].length;
          m = MATH_RE.exec(text);
        }
        if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
        if (node.parentNode) node.parentNode.replaceChild(frag, node);
      });
    };
  </script>`;

  const PHOTO_BANNER_CSS = `
    .giu-photo-box {
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid #2b2638;
      background: #11111a;
    }
    .giu-photo-img { width: 100%; max-height: 220px; object-fit: cover; display: block; }
    .giu-photo-gate {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 12px;
      font-size: 12px;
      color: #9ca3af;
    }
    .giu-photo-gate-label { overflow-wrap: anywhere; }
    .giu-photo-btn {
      background: #26263b;
      color: #ede9fe;
      border: 1px solid #3c3658;
      border-radius: 7px;
      padding: 5px 10px;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
    }
    .giu-photo-btn:hover { background: #31314d; border-color: #8b5cf6; }
  `;

  // Renders inline data:image/ URLs immediately; gates https:// URLs behind a user click
  // so untrusted LLM output cannot trigger automatic background network requests.
  const PHOTO_BANNER_JS = `<script>
    window.giuRenderBannerPhoto = function (hostEl, url, altText) {
      if (!hostEl || typeof url !== 'string' || !url) return;
      var isData = url.indexOf('data:image/') === 0;
      var isHttps = url.indexOf('https://') === 0;
      if (!isData && !isHttps) return;
      var box = document.createElement('div');
      box.className = 'giu-photo-box';
      function mountImg() {
        box.textContent = '';
        var img = document.createElement('img');
        img.className = 'giu-photo-img';
        img.alt = altText || 'Illustration';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', function () {
          if (box.parentNode) box.parentNode.removeChild(box);
        });
        img.src = url;
        box.appendChild(img);
      }
      if (isData) {
        mountImg();
      } else {
        var host = 'external host';
        try { host = new URL(url).hostname || host; } catch (_) {}
        var gate = document.createElement('div');
        gate.className = 'giu-photo-gate';
        var label = document.createElement('span');
        label.className = 'giu-photo-gate-label';
        label.textContent = 'External image (' + host + ')';
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'giu-photo-btn';
        btn.textContent = 'Load image';
        btn.addEventListener('click', mountImg);
        gate.appendChild(label);
        gate.appendChild(btn);
        box.appendChild(gate);
      }
      hostEl.appendChild(box);
    };
  </script>`;

  // Zoomable widgets share one rule: a plain scroll wheel scrolls the Gemini page, and only
  // Ctrl/Cmd + wheel (a trackpad pinch sends ctrlKey) zooms. A plain scroll over the diagram
  // shows a short hint instead, so the page never zooms a widget by accident.
  const WHEEL_ZOOM_JS = `<script>
    (function () {
      var hintEl = null, hintTimer = null;
      var isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');
      window.giuIsZoomWheel = function (e) { return Boolean(e && (e.ctrlKey || e.metaKey)); };
      window.giuShowZoomHint = function () {
        if (!hintEl) {
          hintEl = document.createElement('div');
          hintEl.className = 'giu-zoom-hint';
          hintEl.textContent = (isMac ? '⌘' : 'Ctrl') + ' + scroll to zoom';
          hintEl.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);' +
            'padding:8px 14px;border-radius:999px;background:rgba(13,13,18,0.88);color:#f3f4f6;' +
            'font:500 12px/1.2 var(--giu-font, system-ui, sans-serif);pointer-events:none;z-index:9999;' +
            'opacity:0;transition:opacity 160ms ease;';
          document.body.appendChild(hintEl);
        }
        hintEl.style.opacity = '1';
        clearTimeout(hintTimer);
        hintTimer = setTimeout(function () { hintEl.style.opacity = '0'; }, 1100);
      };
      // Zoom step for one wheel event, capped so a mouse notch (deltaY ~100) is ~19%.
      window.giuWheelZoomFactor = function (e) {
        var unit = e.deltaMode === 1 ? 0.05 : e.deltaMode ? 1 : 0.002;
        var d = -e.deltaY * unit * (e.ctrlKey ? 10 : 1);
        return Math.pow(2, Math.max(-0.25, Math.min(0.25, d)));
      };
      // Applies the rule to a d3.zoom() behaviour already called on 'selection'.
      window.giuGuardD3Zoom = function (zoom, selection) {
        if (!zoom || typeof zoom.filter !== 'function') return;
        zoom.filter(function (e) {
          if (e.type === 'wheel') return window.giuIsZoomWheel(e);
          return !e.ctrlKey && !e.button;
        });
        if (typeof zoom.wheelDelta === 'function') {
          zoom.wheelDelta(function (e) { return Math.log2(window.giuWheelZoomFactor(e)); });
        }
        if (selection && typeof selection.on === 'function') {
          selection.on('dblclick.zoom', null);
          selection.on('wheel.giuhint', function (e) {
            if (!window.giuIsZoomWheel(e) && Math.abs(e.deltaY) > Math.abs(e.deltaX)) window.giuShowZoomHint();
          });
        }
      };
    })();
  </script>`;

  root.GeminiInlineTemplates = {
    WHEEL_ZOOM_JS,
    BASE_DARK_CSS,
    KATEX_HEAD,
    KATEX_RENDER_JS,
    PHOTO_BANNER_CSS,
    PHOTO_BANNER_JS,
    escapeHtml,
    buildSvgHtml,
    buildErrorHtml
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
