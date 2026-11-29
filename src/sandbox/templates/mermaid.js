(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS } = T;

  // Mermaid "base" theme driven by our palette (light mode is derived by theme.js, which
  // remaps these hex values). The base theme computes every other shade from these, which
  // looks far cleaner than Mermaid's built-in "dark" theme with a few overrides.
  const THEME_VARIABLES = {
    darkMode: true,
    background: '#11111a',
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontSize: '14px',
    primaryColor: '#1e1b2e',
    primaryTextColor: '#ececf1',
    primaryBorderColor: '#8b5cf6',
    secondaryColor: '#16232f',
    secondaryTextColor: '#ececf1',
    secondaryBorderColor: '#38bdf8',
    tertiaryColor: '#17171f',
    tertiaryTextColor: '#ececf1',
    tertiaryBorderColor: '#3b3b54',
    lineColor: '#8b8ca3',
    textColor: '#ececf1',
    mainBkg: '#1e1b2e',
    nodeBorder: '#8b5cf6',
    nodeTextColor: '#ececf1',
    clusterBkg: '#15151f',
    clusterBorder: '#3b3b54',
    titleColor: '#c4b5fd',
    edgeLabelBackground: '#11111a',
    noteBkgColor: '#262338',
    noteTextColor: '#ececf1',
    noteBorderColor: '#8b5cf6',
    actorBkg: '#1e1b2e',
    actorBorder: '#8b5cf6',
    actorTextColor: '#ececf1',
    signalColor: '#8b8ca3',
    signalTextColor: '#ececf1'
  };

  function buildMermaidHtml(mermaidCode) {
    const serializedCode = JSON.stringify(String(mermaidCode || '')).replace(/</g, '\\u003c');
    const serializedTheme = JSON.stringify(THEME_VARIABLES).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 12px; }
  .mermaid-bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; gap: 8px; flex-wrap: wrap; }
  .mermaid-hint { font-size: 12px; color: #8b8ca3; }
  .mermaid-btns { display: flex; gap: 6px; flex-wrap: wrap; }
  .mermaid-btns button {
    background: #1a1a28; color: #ececf1; border: 1px solid #2f2f45;
    border-radius: 7px; padding: 5px 10px; font-size: 12px; cursor: pointer; font-family: inherit;
  }
  .mermaid-btns button:hover { background: #26263b; }
  .mermaid-btns button.active { border-color: #8b5cf6; background: #251e3e; }
  #viewport {
    width: 100%; height: 320px; overflow: hidden; position: relative;
    background: #11111a; border: 1px solid #26263a; border-radius: 10px; cursor: grab;
    transition: height 150ms ease;
  }
  #viewport:active { cursor: grabbing; }
  #stage { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
  #stage svg { display: block; max-width: none !important; }
</style>
<script src="https://cdn.jsdelivr.net/npm/mermaid@11.17.2/dist/mermaid.min.js" integrity="sha384-EOXBFmc3gx5mb+vn0vPvvGqACToJD24hhacX5Yx+8NUUQrHIle/Qi5Bg9o3zKwW2" crossorigin="anonymous"></script>
  ${T.WHEEL_ZOOM_JS}
</head>
<body>
  <div class="mermaid-bar">
    <span class="mermaid-hint">Ctrl/&#8984; + scroll to zoom &middot; Drag to pan &middot; Double-click to fit</span>
    <div class="mermaid-btns">
      <button id="zoom-out-btn" title="Zoom out">&minus;</button>
      <button id="zoom-in-btn" title="Zoom in">+</button>
      <button id="fit-btn">Fit</button>
      <button id="sketch-btn" title="Hand-drawn style">Sketch</button>
    </div>
  </div>
  <div id="viewport"><div id="stage"></div></div>
  <script>
    (async function () {
      if (!window.mermaid) {
        throw new Error('Failed to load Mermaid v11 from CDN');
      }
      var code = ${serializedCode};
      var themeVariables = ${serializedTheme};
      var viewport = document.getElementById('viewport');
      var stage = document.getElementById('stage');
      var sketchBtn = document.getElementById('sketch-btn');
      var sketch = false;
      var renderCount = 0;
      var svgW = 0, svgH = 0;
      var scale = 1, panX = 0, panY = 0;
      var PAD = 16, MIN_H = 160, MAX_H = 560;

      // Mermaid measures text and edge lengths while laying out. With no layout (background
      // tab, or the widget collapsed / showing its code, which hides this frame) every size
      // is 0 and it throws "Could not find a suitable point for the given distance". So wait
      // until the diagram area really has a size before every render.
      function hasLayout() {
        return !document.hidden && viewport.getBoundingClientRect().width > 0;
      }
      function waitForLayout() {
        if (hasLayout()) return Promise.resolve();
        return new Promise(function (resolve) {
          var ro = null;
          function check() {
            if (!hasLayout()) return;
            document.removeEventListener('visibilitychange', check);
            if (ro) ro.disconnect();
            resolve();
          }
          document.addEventListener('visibilitychange', check);
          if (typeof ResizeObserver !== 'undefined') {
            ro = new ResizeObserver(check);
            ro.observe(viewport);
          }
        });
      }
      var LAYOUT_ERROR_RE = /suitable point for the given distance/i;

      async function render() {
        await waitForLayout();
        try {
          await renderNow();
        } catch (err) {
          // The frame can be hidden between the check and Mermaid's measuring: retry once
          // it has a size again instead of reporting an error for a valid diagram.
          if (!LAYOUT_ERROR_RE.test(String(err && err.message))) throw err;
          await new Promise(function (resolve) { setTimeout(resolve, 50); });
          await waitForLayout();
          await renderNow();
        }
      }

      async function renderNow() {
        window.mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: 'base',
          look: sketch ? 'handDrawn' : 'classic',
          themeVariables: themeVariables,
          flowchart: { curve: 'basis', padding: 14, nodeSpacing: 44, rankSpacing: 52, htmlLabels: true, useMaxWidth: false },
          sequence: { useMaxWidth: false },
          class: { useMaxWidth: false },
          state: { useMaxWidth: false },
          er: { useMaxWidth: false },
          gantt: { useMaxWidth: false }
        });
        renderCount += 1;
        var out = await window.mermaid.render('mermaid-svg-' + renderCount, code);
        stage.innerHTML = out.svg;
        var svg = stage.querySelector('svg');
        var box = svg.viewBox && svg.viewBox.baseVal && svg.viewBox.baseVal.width ? svg.viewBox.baseVal : svg.getBBox();
        svgW = Math.ceil(box.width);
        svgH = Math.ceil(box.height);
        svg.setAttribute('width', svgW);
        svg.setAttribute('height', svgH);
        fit(true);
      }

      function applyTransform() {
        stage.style.transform = 'translate(' + panX + 'px,' + panY + 'px) scale(' + scale + ')';
      }

      // Scale the diagram to the widget width (never above 100%), size the box to the
      // result so small diagrams don't float in empty space, and center it.
      function fit(resizeBox) {
        if (!svgW || !svgH) return;
        var boxW = viewport.clientWidth;
        scale = Math.min(1, (boxW - PAD * 2) / svgW);
        // Use the target height, not clientHeight: the box animates its height, and
        // reading it mid-transition would center against the old size.
        var boxH = viewport.clientHeight;
        if (resizeBox) {
          boxH = Math.max(MIN_H, Math.min(MAX_H, Math.round(svgH * scale + PAD * 2)));
          viewport.style.height = boxH + 'px';
        }
        scale = Math.min(scale, (boxH - PAD * 2) / svgH);
        panX = Math.round((boxW - svgW * scale) / 2);
        panY = Math.round((boxH - svgH * scale) / 2);
        applyTransform();
      }

      function zoomAt(factor, cx, cy) {
        var next = Math.min(4, Math.max(0.2, scale * factor));
        panX = cx - (cx - panX) * (next / scale);
        panY = cy - (cy - panY) * (next / scale);
        scale = next;
        applyTransform();
      }

      // Plain scroll keeps scrolling the page; Ctrl/Cmd + wheel or a pinch zooms.
      viewport.addEventListener('wheel', function (e) {
        if (!window.giuIsZoomWheel(e)) {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) window.giuShowZoomHint();
          return;
        }
        e.preventDefault();
        var r = viewport.getBoundingClientRect();
        zoomAt(window.giuWheelZoomFactor(e), e.clientX - r.left, e.clientY - r.top);
      }, { passive: false });

      var dragging = false, startX = 0, startY = 0;
      viewport.addEventListener('mousedown', function (e) {
        dragging = true;
        startX = e.clientX - panX;
        startY = e.clientY - panY;
      });
      window.addEventListener('mousemove', function (e) {
        if (!dragging) return;
        panX = e.clientX - startX;
        panY = e.clientY - startY;
        applyTransform();
      });
      window.addEventListener('mouseup', function () { dragging = false; });
      viewport.addEventListener('dblclick', function () { fit(false); });
      window.addEventListener('resize', function () { fit(false); });

      document.getElementById('zoom-in-btn').addEventListener('click', function () {
        zoomAt(1.2, viewport.clientWidth / 2, viewport.clientHeight / 2);
      });
      document.getElementById('zoom-out-btn').addEventListener('click', function () {
        zoomAt(1 / 1.2, viewport.clientWidth / 2, viewport.clientHeight / 2);
      });
      document.getElementById('fit-btn').addEventListener('click', function () { fit(false); });
      sketchBtn.addEventListener('click', async function () {
        sketch = !sketch;
        sketchBtn.classList.toggle('active', sketch);
        await render();
      });

      await render();
    })();
  </script>
</body>
</html>`;
  }

  T.buildMermaidHtml = buildMermaidHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
