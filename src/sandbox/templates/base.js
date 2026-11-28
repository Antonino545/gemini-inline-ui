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

  const PHOTO_SLOT_CSS = `
    .giu-photo-wrap { display: flex; flex-direction: column; gap: 6px; }
    .giu-photo-box {
      position: relative;
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid #2b2638;
      background: #11111a;
    }
    .giu-photo-img { width: 100%; max-height: 220px; object-fit: cover; display: block; }
    .giu-photo-actions {
      position: absolute;
      top: 8px;
      right: 8px;
      display: flex;
      gap: 6px;
    }
    .giu-photo-btn {
      background: rgba(13, 13, 18, 0.78);
      color: #ede9fe;
      border: 1px solid rgba(139, 92, 246, 0.45);
      border-radius: 7px;
      padding: 4px 9px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }
    .giu-photo-btn:hover { background: rgba(139, 92, 246, 0.35); }
    .giu-photo-add {
      align-self: flex-start;
      background: #1a1a28;
      color: #c4b5fd;
      border: 1px dashed #3c3658;
      border-radius: 8px;
      padding: 5px 11px;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .giu-photo-add:hover { border-color: #8b5cf6; background: #222036; }
  `;

  // CSP-safe client-side photo picker (resizes to JPEG <= ~42 KB so it persists in giuState).
  const PHOTO_SLOT_JS = `<script>
    window.giuAttachPhotoSlot = function (hostEl, initialUrl, onChange) {
      if (!hostEl) return;
      var currentUrl = (typeof initialUrl === 'string' && initialUrl.indexOf('data:image/') === 0) ? initialUrl : '';
      var wrap = document.createElement('div');
      wrap.className = 'giu-photo-wrap';
      var input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.style.display = 'none';
      hostEl.appendChild(wrap);
      hostEl.appendChild(input);

      function render() {
        wrap.textContent = '';
        if (!currentUrl) {
          var addBtn = document.createElement('button');
          addBtn.type = 'button';
          addBtn.className = 'giu-photo-add';
          addBtn.textContent = '+ Add photo';
          addBtn.addEventListener('click', function () { input.click(); });
          wrap.appendChild(addBtn);
          return;
        }
        var box = document.createElement('div');
        box.className = 'giu-photo-box';
        var img = document.createElement('img');
        img.className = 'giu-photo-img';
        img.alt = 'Attached photo';
        img.src = currentUrl;
        var acts = document.createElement('div');
        acts.className = 'giu-photo-actions';
        var chg = document.createElement('button');
        chg.type = 'button';
        chg.className = 'giu-photo-btn';
        chg.textContent = 'Change';
        chg.addEventListener('click', function () { input.click(); });
        var rem = document.createElement('button');
        rem.type = 'button';
        rem.className = 'giu-photo-btn';
        rem.textContent = 'Remove';
        rem.addEventListener('click', function () {
          currentUrl = '';
          render();
          if (onChange) onChange('');
        });
        acts.appendChild(chg);
        acts.appendChild(rem);
        box.appendChild(img);
        box.appendChild(acts);
        wrap.appendChild(box);
      }

      input.addEventListener('change', function () {
        var file = input.files && input.files[0];
        input.value = '';
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          var src = typeof reader.result === 'string' ? reader.result : '';
          if (!src) return;
          var img = new Image();
          img.onload = function () {
            var maxW = 640;
            var maxH = 360;
            var ratio = Math.min(1, maxW / img.width, maxH / img.height);
            var w = Math.max(1, Math.round(img.width * ratio));
            var h = Math.max(1, Math.round(img.height * ratio));
            var canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            var ctx = canvas.getContext('2d');
            if (!ctx) return;
            ctx.drawImage(img, 0, 0, w, h);
            var qualities = [0.76, 0.58, 0.42];
            var out = '';
            for (var i = 0; i < qualities.length; i += 1) {
              out = canvas.toDataURL('image/jpeg', qualities[i]);
              if (out.length <= 44000) break;
            }
            if (out.length > 56000) return;
            currentUrl = out;
            render();
            if (onChange) onChange(out);
          };
          img.src = src;
        };
        reader.readAsDataURL(file);
      });

      render();
    };
  </script>`;

  root.GeminiInlineTemplates = {
    BASE_DARK_CSS,
    KATEX_HEAD,
    KATEX_RENDER_JS,
    PHOTO_SLOT_CSS,
    PHOTO_SLOT_JS,
    escapeHtml,
    buildSvgHtml,
    buildErrorHtml
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
