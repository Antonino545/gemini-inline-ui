(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS } = T;

  function buildTraceHtml(spec) {
    const serialized = JSON.stringify(spec).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 14px; }
  .tr-shell {
    background: #161622; border: 1px solid #2b2638; border-radius: 14px;
    padding: 16px; max-width: 100%; overflow: hidden;
    display: flex; flex-direction: column; gap: 12px;
  }
  .tr-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap; }
  .tr-title { font-size: 15px; font-weight: 600; color: #f4f4f8; margin: 0; overflow-wrap: anywhere; }
  .tr-sub { font-size: 12px; color: #8b8ca3; margin: 2px 0 0; }
  .tr-badge {
    font-size: 11px; font-weight: 600; padding: 3px 9px; border-radius: 999px;
    background: rgba(139, 92, 246, 0.16); border: 1px solid rgba(139, 92, 246, 0.35); color: #ddd6fe;
  }
  .tr-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .tr-btn {
    background: #1e1e2e; color: #ececf1; border: 1px solid #302c44;
    border-radius: 7px; padding: 5px 11px; font-size: 12px; font-weight: 500; cursor: pointer;
  }
  .tr-btn:hover { background: #2a2a40; }
  .tr-btn.primary { background: rgba(139, 92, 246, 0.24); border-color: #8b5cf6; color: #ede9fe; }
  .tr-scrubber { flex: 1; min-width: 120px; accent-color: #8b5cf6; cursor: pointer; }
  .tr-step-lbl { font-size: 12px; color: #a1a1b5; font-family: ui-monospace, monospace; }
  .tr-note {
    padding: 9px 12px; border-radius: 9px; background: #121420; border: 1px solid #2b324a;
    color: #e2e8f0; font-size: 13px; line-height: 1.45;
  }
  .tr-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
  .tr-panel { background: #11111a; border: 1px solid #252336; border-radius: 10px; padding: 10px 12px; overflow-x: auto; }
  .tr-panel-title { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #8b8ca3; margin-bottom: 8px; }
  .tr-code-line {
    font-family: ui-monospace, monospace; font-size: 12px; line-height: 1.5;
    padding: 2px 6px; border-radius: 4px; white-space: pre; color: #cbd5e1;
  }
  .tr-code-line.active { background: rgba(139, 92, 246, 0.24); color: #ede9fe; border-left: 2px solid #8b5cf6; }
  .tr-array { display: flex; flex-wrap: wrap; gap: 6px; align-items: flex-end; padding-top: 18px; }
  .tr-cell-wrap { display: flex; flex-direction: column; align-items: center; gap: 3px; position: relative; }
  .tr-ptr {
    font-size: 10px; font-weight: 700; font-family: ui-monospace, monospace;
    color: #22d3ee; background: rgba(34, 211, 238, 0.14); border: 1px solid rgba(34, 211, 238, 0.35);
    border-radius: 4px; padding: 1px 5px;
  }
  .tr-cell {
    min-width: 36px; height: 36px; padding: 0 8px; border-radius: 8px;
    background: #1c1c2b; border: 1px solid #302c44; color: #f4f4f8;
    display: flex; align-items: center; justify-content: center;
    font-family: ui-monospace, monospace; font-size: 13px; font-weight: 600;
  }
  .tr-cell.hi { background: rgba(251, 191, 36, 0.18); border-color: #fbbf24; color: #fef3c7; }
  .tr-idx { font-size: 10px; color: #71718a; font-family: ui-monospace, monospace; }
  .tr-vars { display: flex; flex-wrap: wrap; gap: 8px; }
  .tr-var {
    background: #1a1a28; border: 1px solid #2e2a40; border-radius: 7px; padding: 4px 9px;
    font-family: ui-monospace, monospace; font-size: 12px; color: #e2e2ee;
  }
  .tr-var strong { color: #c4b5fd; }
</style>
</head>
<body>
  <div class="tr-shell" data-giu-export-target="1">
    <div class="tr-head">
      <div>
        <h2 class="tr-title" id="tr-title"></h2>
        <p class="tr-sub" id="tr-sub"></p>
      </div>
      <span class="tr-badge" id="tr-comp" style="display:none;"></span>
    </div>
    <div class="tr-controls">
      <button class="tr-btn" id="tr-prev" type="button">← Prev</button>
      <button class="tr-btn primary" id="tr-play" type="button">▶ Play</button>
      <button class="tr-btn" id="tr-next" type="button">Next →</button>
      <input class="tr-scrubber" id="tr-scrub" type="range" aria-label="Step" min="0" value="0" />
      <span class="tr-step-lbl" id="tr-lbl"></span>
    </div>
    <div class="tr-note" id="tr-note"></div>
    <div id="tr-array-panel" class="tr-panel" style="display:none;">
      <div class="tr-panel-title">Array / Sequence</div>
      <div class="tr-array" id="tr-array"></div>
    </div>
    <div class="tr-grid">
      <div id="tr-code-panel" class="tr-panel" style="display:none;">
        <div class="tr-panel-title">Code</div>
        <div id="tr-code"></div>
      </div>
      <div id="tr-state-panel" class="tr-panel" style="display:none;">
        <div class="tr-panel-title">Variables &amp; Structures</div>
        <div class="tr-vars" id="tr-vars"></div>
      </div>
    </div>
  </div>
  <script>
    (function () {
      var spec = ${serialized};
      var idx = 0;
      var timer = null;

      document.getElementById('tr-title').textContent = spec.title || 'Algorithm Trace';
      var subEl = document.getElementById('tr-sub');
      if (spec.subtitle) { subEl.textContent = spec.subtitle; } else { subEl.style.display = 'none'; }
      var compEl = document.getElementById('tr-comp');
      if (spec.complexity) { compEl.textContent = spec.complexity; compEl.style.display = 'inline-block'; }

      var scrub = document.getElementById('tr-scrub');
      scrub.max = String(Math.max(0, spec.steps.length - 1));
      var playBtn = document.getElementById('tr-play');

      function stopPlay() {
        if (timer) { clearInterval(timer); timer = null; }
        playBtn.textContent = '▶ Play';
      }

      function render() {
        var st = spec.steps[idx] || {};
        scrub.value = String(idx);
        document.getElementById('tr-lbl').textContent = 'Step ' + (idx + 1) + ' / ' + spec.steps.length;
        document.getElementById('tr-note').textContent = st.note || ('Step ' + (idx + 1));

        // Array
        var arrPanel = document.getElementById('tr-array-panel');
        var arrEl = document.getElementById('tr-array');
        if (Array.isArray(st.array)) {
          arrPanel.style.display = 'block';
          arrEl.textContent = '';
          var hiSet = new Set(st.highlights || []);
          st.array.forEach(function (val, ai) {
            var wrap = document.createElement('div');
            wrap.className = 'tr-cell-wrap';
            if (st.pointers) {
              var ptrNames = Object.keys(st.pointers).filter(function (k) { return st.pointers[k] === ai; });
              if (ptrNames.length > 0) {
                var pEl = document.createElement('span');
                pEl.className = 'tr-ptr';
                pEl.textContent = ptrNames.join(',');
                wrap.appendChild(pEl);
              }
            }
            var cell = document.createElement('div');
            cell.className = 'tr-cell' + (hiSet.has(ai) ? ' hi' : '');
            cell.textContent = String(val);
            var idxEl = document.createElement('span');
            idxEl.className = 'tr-idx';
            idxEl.textContent = String(ai);
            wrap.appendChild(cell);
            wrap.appendChild(idxEl);
            arrEl.appendChild(wrap);
          });
        } else {
          arrPanel.style.display = 'none';
        }

        // Code
        var codePanel = document.getElementById('tr-code-panel');
        var codeEl = document.getElementById('tr-code');
        if (Array.isArray(spec.code) && spec.code.length > 0) {
          codePanel.style.display = 'block';
          codeEl.textContent = '';
          spec.code.forEach(function (lineText, li) {
            var lineDiv = document.createElement('div');
            lineDiv.className = 'tr-code-line' + (st.line === li ? ' active' : '');
            lineDiv.textContent = String(li).padStart(2, ' ') + ' | ' + lineText;
            codeEl.appendChild(lineDiv);
          });
        } else {
          codePanel.style.display = 'none';
        }

        // Vars + Stack + Queue
        var statePanel = document.getElementById('tr-state-panel');
        var varsEl = document.getElementById('tr-vars');
        varsEl.textContent = '';
        var hasState = false;
        if (st.vars) {
          Object.keys(st.vars).forEach(function (k) {
            hasState = true;
            var chip = document.createElement('span');
            chip.className = 'tr-var';
            var strong = document.createElement('strong');
            strong.textContent = k + ': ';
            chip.appendChild(strong);
            chip.appendChild(document.createTextNode(JSON.stringify(st.vars[k])));
            varsEl.appendChild(chip);
          });
        }
        if (Array.isArray(st.stack)) {
          hasState = true;
          var sChip = document.createElement('span');
          sChip.className = 'tr-var';
          var sStrong = document.createElement('strong');
          sStrong.textContent = 'stack: ';
          sChip.appendChild(sStrong);
          sChip.appendChild(document.createTextNode('[' + st.stack.join(', ') + ']'));
          varsEl.appendChild(sChip);
        }
        if (Array.isArray(st.queue)) {
          hasState = true;
          var qChip = document.createElement('span');
          qChip.className = 'tr-var';
          var qStrong = document.createElement('strong');
          qStrong.textContent = 'queue: ';
          qChip.appendChild(qStrong);
          qChip.appendChild(document.createTextNode('[' + st.queue.join(', ') + ']'));
          varsEl.appendChild(qChip);
        }
        statePanel.style.display = hasState ? 'block' : 'none';
      }

      document.getElementById('tr-prev').addEventListener('click', function () {
        stopPlay();
        if (idx > 0) { idx -= 1; render(); }
      });
      document.getElementById('tr-next').addEventListener('click', function () {
        stopPlay();
        if (idx < spec.steps.length - 1) { idx += 1; render(); }
      });
      scrub.addEventListener('input', function () {
        stopPlay();
        idx = parseInt(scrub.value, 10) || 0;
        render();
      });
      playBtn.addEventListener('click', function () {
        if (timer) { stopPlay(); return; }
        if (idx >= spec.steps.length - 1) idx = 0;
        playBtn.textContent = '⏸ Pause';
        timer = setInterval(function () {
          if (idx < spec.steps.length - 1) {
            idx += 1;
            render();
          } else {
            stopPlay();
          }
        }, 900);
      });

      render();
    })();
  </script>
</body>
</html>`;
  }

  T.buildTraceHtml = buildTraceHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
