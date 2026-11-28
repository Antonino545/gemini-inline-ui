(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS, KATEX_HEAD, KATEX_RENDER_JS } = T;

  function buildFlowHtml(spec) {
    const serialized = JSON.stringify(spec).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 14px; }
  .flow-shell {
    background: #141418;
    border: 1px solid #262630;
    border-radius: 14px;
    padding: 16px;
    width: 100%;
    max-width: 100%;
    box-sizing: border-box;
    overflow: hidden;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .flow-title { font-size: 15px; font-weight: 600; color: #f4f4f8; margin: 0; overflow-wrap: anywhere; }
  .flow-sub { font-size: 12px; color: #8b8ca3; margin: 2px 0 6px; overflow-wrap: anywhere; }
  .flow-step {
    background: #1c1c24;
    border: 1px solid #2b2b38;
    border-radius: 10px;
    padding: 11px 14px;
    text-align: center;
  }
  .flow-step-title { font-size: 13.5px; font-weight: 600; color: #f4f4f8; overflow-wrap: anywhere; }
  .flow-step-desc { font-size: 12px; color: #9ca3af; margin-top: 4px; overflow-wrap: anywhere; }
  .flow-arrow { text-align: center; color: #8b8ca3; font-size: 13px; line-height: 1; user-select: none; }
  .flow-loop, .flow-group {
    background: #17171f;
    border: 1px solid #2a2a36;
    border-radius: 12px;
    padding: 12px 14px;
  }
  .loop-badge, .group-badge {
    display: inline-block;
    font-size: 11px;
    font-weight: 600;
    color: #38bdf8;
    background: rgba(56, 189, 248, 0.14);
    border: 1px solid rgba(56, 189, 248, 0.28);
    border-radius: 6px;
    padding: 2px 8px;
    margin-bottom: 10px;
  }
  .group-badge {
    color: #c4b5fd;
    background: rgba(139, 92, 246, 0.14);
    border-color: rgba(139, 92, 246, 0.28);
  }
  .loop-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    border-left: 1px solid #2f2f3d;
    margin-left: 8px;
    padding-left: 14px;
  }
  .loop-item { display: flex; align-items: flex-start; gap: 10px; font-size: 13px; color: #e5e7eb; position: relative; }
  .loop-num {
    position: absolute;
    left: -21px;
    background: #17171f;
    color: #9ca3af;
    font-size: 11px;
    font-family: ui-monospace, monospace;
    padding: 1px 4px;
  }
</style>
${KATEX_HEAD}
</head>
<body>
  <div class="flow-shell" id="flow-root"></div>
  ${KATEX_RENDER_JS}
  <script>
    (function () {
      var spec = ${serialized};
      var root = document.getElementById('flow-root');

      if (spec.title) {
        var h = document.createElement('h2');
        h.className = 'flow-title';
        h.textContent = spec.title;
        root.appendChild(h);
      }
      if (spec.subtitle) {
        var sub = document.createElement('p');
        sub.className = 'flow-sub';
        sub.textContent = spec.subtitle;
        root.appendChild(sub);
      }

      function appendStepItems(box, items) {
        var list = document.createElement('div');
        list.className = 'loop-list';
        items.forEach(function (item, ii) {
          var row = document.createElement('div');
          row.className = 'loop-item';
          var num = document.createElement('span');
          num.className = 'loop-num';
          num.textContent = String(ii + 1);
          var txt = document.createElement('span');
          txt.textContent = item;
          row.appendChild(num);
          row.appendChild(txt);
          list.appendChild(row);
        });
        box.appendChild(list);
      }

      spec.steps.forEach(function (step, idx) {
        if (idx > 0) {
          var arr = document.createElement('div');
          arr.className = 'flow-arrow';
          arr.textContent = '↓';
          root.appendChild(arr);
        }

        if (step.kind === 'loop' || step.kind === 'group') {
          var box = document.createElement('div');
          box.className = step.kind === 'loop' ? 'flow-loop' : 'flow-group';
          var badge = document.createElement('span');
          badge.className = step.kind === 'loop' ? 'loop-badge' : 'group-badge';
          badge.textContent = step.kind === 'loop' ? step.loop : step.title;
          box.appendChild(badge);
          if (step.desc) {
            var gDesc = document.createElement('div');
            gDesc.className = 'flow-step-desc';
            gDesc.style.marginBottom = '10px';
            gDesc.textContent = step.desc;
            box.appendChild(gDesc);
          }
          appendStepItems(box, step.items || []);
          root.appendChild(box);
          return;
        }

        var card = document.createElement('div');
        card.className = 'flow-step';
        var title = document.createElement('div');
        title.className = 'flow-step-title';
        title.textContent = step.title;
        card.appendChild(title);
        if (step.desc) {
          var desc = document.createElement('div');
          desc.className = 'flow-step-desc';
          desc.textContent = step.desc;
          card.appendChild(desc);
        }
        root.appendChild(card);
      });
      if (window.giuRenderMath) window.giuRenderMath(root);
    })();
  </script>
</body>
</html>`;
  }

  T.buildFlowHtml = buildFlowHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
