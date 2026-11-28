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
    window.giuRenderMath = function (rootEl) {
      if (!rootEl || !window.katex) return;
      var MATH_RE = /\\$\\$([\\s\\S]+?)\\$\\$|\\$([^\\s$\\n][^$\\n]*?[^\\s$\\n]|[^\\s$\\n])\\$/g;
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

  root.GeminiInlineTemplates = {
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
