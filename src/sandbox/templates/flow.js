(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS, KATEX_HEAD, KATEX_RENDER_JS, PHOTO_BANNER_CSS, PHOTO_BANNER_JS } = T;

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
  .flow-head-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }
  .flow-title { font-size: 15px; font-weight: 600; color: #f4f4f8; margin: 0; overflow-wrap: anywhere; }
  .flow-sub { font-size: 12px; color: #8b8ca3; margin: 2px 0 6px; overflow-wrap: anywhere; }
  .flow-load-all {
    background: #26263b;
    color: #ede9fe;
    border: 1px solid #3c3658;
    border-radius: 7px;
    padding: 4px 10px;
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    flex-shrink: 0;
  }
  .flow-load-all:hover { background: #31314d; border-color: #8b5cf6; }
  .flow-step {
    background: #1c1c24;
    border: 1px solid #2b2b38;
    border-radius: 10px;
    padding: 11px 14px;
    text-align: center;
  }
  .flow-step-title { font-size: 14.5px; font-weight: 600; color: #f4f4f8; overflow-wrap: anywhere; }
  .flow-step-desc { font-size: 13.5px; line-height: 1.55; color: #b4b4c8; margin-top: 4px; overflow-wrap: anywhere; }
  .flow-step-photo { margin-top: 8px; text-align: left; }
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
  .loop-item { display: flex; align-items: flex-start; gap: 10px; font-size: 14.5px; line-height: 1.55; color: #e5e7eb; position: relative; }
  .loop-item b { color: #f4f4f8; }
  .loop-sub { margin: 4px 0 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; color: #d4d4e8; }
  .loop-sub li::marker { color: #8b8ca3; }
  .loop-item-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
  .loop-item-caption { font-size: 11.5px; font-weight: 600; color: #c4b5fd; overflow-wrap: anywhere; }
  .flow-item-photo .giu-photo-img { max-height: 170px; }
  .loop-num {
    position: absolute;
    left: -21px;
    background: #17171f;
    color: #9ca3af;
    font-size: 11px;
    font-family: ui-monospace, monospace;
    padding: 1px 4px;
  }
  ${PHOTO_BANNER_CSS}
</style>
${KATEX_HEAD}
</head>
<body>
  <div class="flow-shell" id="flow-root"></div>
  ${PHOTO_BANNER_JS}
  ${KATEX_RENDER_JS}
  <script>
    (function () {
      var spec = ${serialized};
      var root = document.getElementById('flow-root');

      function isExternalUrl(url) {
        return typeof url === 'string' && url.indexOf('https://') === 0;
      }

      var externalCount = 0;
      if (isExternalUrl(spec.image)) externalCount += 1;
      (spec.steps || []).forEach(function (st) {
        if (isExternalUrl(st.image)) externalCount += 1;
        (st.items || []).forEach(function (it) {
          if (it && typeof it === 'object' && isExternalUrl(it.image)) externalCount += 1;
        });
      });

      if (spec.title || externalCount >= 2) {
        var headRow = document.createElement('div');
        headRow.className = 'flow-head-row';
        if (spec.title) {
          var h = document.createElement('h2');
          h.className = 'flow-title';
          h.textContent = spec.title;
          headRow.appendChild(h);
        }
        if (externalCount >= 2) {
          var loadAllBtn = document.createElement('button');
          loadAllBtn.type = 'button';
          loadAllBtn.className = 'flow-load-all';
          loadAllBtn.textContent = 'Load all images (' + externalCount + ')';
          loadAllBtn.addEventListener('click', function () {
            Array.prototype.slice.call(root.querySelectorAll('.giu-photo-btn')).forEach(function (btn) {
              btn.click();
            });
            if (loadAllBtn.parentNode) loadAllBtn.parentNode.removeChild(loadAllBtn);
          });
          headRow.appendChild(loadAllBtn);
        }
        root.appendChild(headRow);
      }
      if (spec.subtitle) {
        var sub = document.createElement('p');
        sub.className = 'flow-sub';
        sub.textContent = spec.subtitle;
        root.appendChild(sub);
      }

      function renderPhoto(host, url, altText, cls) {
        if (!url || !window.giuRenderBannerPhoto) return;
        var wrap = document.createElement('div');
        wrap.className = cls || 'flow-step-photo';
        window.giuRenderBannerPhoto(wrap, url, altText || 'Flow image');
        host.appendChild(wrap);
      }

      if (spec.image) {
        renderPhoto(root, spec.image, spec.imageCaption || spec.title, 'flow-hero-photo');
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
          row.appendChild(num);

          if (item && typeof item === 'object') {
            var body = document.createElement('div');
            body.className = 'loop-item-body';
            if (item.caption) {
              var cap = document.createElement('div');
              cap.className = 'loop-item-caption';
              cap.textContent = item.caption;
              body.appendChild(cap);
            }
            if (item.text || item.lead) {
              var txt = document.createElement('span');
              if (item.lead) {
                var lead = document.createElement('b');
                lead.textContent = item.lead + ' ';
                txt.appendChild(lead);
              }
              txt.appendChild(document.createTextNode(item.text || ''));
              body.appendChild(txt);
            }
            if (item.sub && item.sub.length) {
              var subList = document.createElement('ul');
              subList.className = 'loop-sub';
              item.sub.forEach(function (text) {
                var li = document.createElement('li');
                li.textContent = text;
                subList.appendChild(li);
              });
              body.appendChild(subList);
            }
            if (item.image) {
              renderPhoto(body, item.image, item.caption || item.text, 'flow-item-photo');
            }
            row.appendChild(body);
          } else {
            var plain = document.createElement('span');
            plain.textContent = item;
            row.appendChild(plain);
          }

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
          if (step.image) {
            renderPhoto(box, step.image, step.caption || step.title || step.loop, 'flow-step-photo');
          }
          appendStepItems(box, step.items || []);
          root.appendChild(box);
          return;
        }

        var card = document.createElement('div');
        card.className = 'flow-step';
        if (step.title) {
          var title = document.createElement('div');
          title.className = 'flow-step-title';
          title.textContent = step.title;
          card.appendChild(title);
        }
        if (step.desc) {
          var desc = document.createElement('div');
          desc.className = 'flow-step-desc';
          desc.textContent = step.desc;
          card.appendChild(desc);
        }
        if (step.image) {
          renderPhoto(card, step.image, step.caption || step.title, 'flow-step-photo');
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
