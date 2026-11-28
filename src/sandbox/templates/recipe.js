(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS, PHOTO_SLOT_CSS, PHOTO_SLOT_JS } = T;

  function buildRecipeHtml(spec) {
    const serialized = JSON.stringify(spec).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 14px; }
  .rc-shell {
    background: #141418;
    border: 1px solid #262630;
    border-radius: 14px;
    padding: 16px;
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .rc-header {
    background: #161622;
    border: 1px solid #2b2638;
    border-radius: 12px;
    padding: 14px 16px;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }
  .rc-title { font-size: 16px; font-weight: 700; color: #f4f4f8; margin: 0; overflow-wrap: anywhere; }
  .rc-sub { font-size: 12px; color: #9ca3af; margin-top: 2px; }
  .rc-meta { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .rc-pill {
    font-size: 11.5px;
    font-weight: 600;
    color: #d4d4e8;
    background: #1c1c28;
    border: 1px solid #2f2f45;
    border-radius: 999px;
    padding: 3px 9px;
  }
  .rc-scaler {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: #1c1c28;
    border: 1px solid #302c44;
    border-radius: 9px;
    padding: 3px 6px;
  }
  .rc-scale-btn {
    background: #26263b;
    color: #ede9fe;
    border: 1px solid #3c3658;
    border-radius: 6px;
    width: 24px;
    height: 24px;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .rc-scale-btn:hover { background: rgba(139, 92, 246, 0.28); border-color: #8b5cf6; }
  .rc-scale-val { font-size: 12px; font-weight: 600; color: #c4b5fd; min-width: 72px; text-align: center; }
  .rc-grid { display: grid; grid-template-columns: minmax(220px, 0.9fr) minmax(280px, 1.3fr); gap: 12px; }
  @media (max-width: 640px) { .rc-grid { grid-template-columns: 1fr; } }
  .rc-card {
    background: #161622;
    border: 1px solid #2b2638;
    border-radius: 12px;
    padding: 13px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .rc-card-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .rc-card-title { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #9ca3af; }
  .rc-mini-btn {
    background: #1a1a28;
    color: #d4d4e8;
    border: 1px solid #2f2f45;
    border-radius: 6px;
    padding: 3px 8px;
    font-size: 11px;
    cursor: pointer;
  }
  .rc-mini-btn:hover { border-color: #8b5cf6; }
  .rc-ing-list, .rc-step-list { display: flex; flex-direction: column; gap: 6px; }
  .rc-ing {
    display: flex;
    align-items: flex-start;
    gap: 9px;
    background: #11111a;
    border: 1px solid #232033;
    border-radius: 8px;
    padding: 7px 10px;
    font-size: 12.5px;
    color: #e5e7eb;
    cursor: pointer;
    text-align: left;
    width: 100%;
  }
  .rc-ing:hover { border-color: #8b5cf6; }
  .rc-ing.done { opacity: 0.58; text-decoration: line-through; color: #9ca3af; }
  .rc-box {
    width: 15px;
    height: 15px;
    margin-top: 2px;
    border-radius: 4px;
    border: 1.5px solid #4c4669;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    color: #34d399;
    flex-shrink: 0;
  }
  .rc-ing.done .rc-box, .rc-step.done .rc-box { border-color: #34d399; background: rgba(16, 185, 129, 0.18); }
  .rc-amt { color: #c4b5fd; font-weight: 600; margin-right: 4px; }
  .rc-note { color: #9ca3af; font-size: 11.5px; }
  .rc-step {
    background: #11111a;
    border: 1px solid #232033;
    border-radius: 10px;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .rc-step.done { opacity: 0.65; }
  .rc-step-top { display: flex; align-items: flex-start; gap: 9px; cursor: pointer; }
  .rc-step-num {
    width: 20px;
    height: 20px;
    border-radius: 999px;
    background: rgba(139, 92, 246, 0.18);
    color: #c4b5fd;
    font-size: 11px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    margin-top: 1px;
  }
  .rc-step.done .rc-step-num { background: rgba(16, 185, 129, 0.2); color: #34d399; }
  .rc-step-body { flex: 1; font-size: 13px; color: #ececf1; line-height: 1.48; overflow-wrap: anywhere; }
  .rc-step-title { font-weight: 700; color: #f4f4f8; margin-bottom: 2px; }
  .rc-timer-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding-left: 29px; }
  .rc-timer-btn {
    background: rgba(34, 211, 238, 0.14);
    color: #22d3ee;
    border: 1px solid rgba(34, 211, 238, 0.35);
    border-radius: 7px;
    padding: 3px 9px;
    font-size: 11.5px;
    font-weight: 600;
    font-family: ui-monospace, monospace;
    cursor: pointer;
  }
  .rc-timer-btn.running { background: rgba(251, 191, 36, 0.16); color: #fbbf24; border-color: rgba(251, 191, 36, 0.4); }
  .rc-timer-btn.finished { background: rgba(52, 211, 153, 0.18); color: #34d399; border-color: rgba(52, 211, 153, 0.45); }
  .rc-tips {
    background: #161622;
    border: 1px solid #2b2638;
    border-radius: 10px;
    padding: 10px 14px;
    font-size: 12px;
    color: #cbd5e1;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  ${PHOTO_SLOT_CSS}
</style>
</head>
<body>
  <div class="rc-shell" id="recipe-root"></div>
  ${PHOTO_SLOT_JS}
  <script>
    (function () {
      var spec = ${serialized};
      var root = document.getElementById('recipe-root');
      var saved = (window.giuState && window.giuState.initial) || {};
      var baseServings = spec.servings || 2;
      var servings = typeof saved.servings === 'number' && saved.servings > 0 ? saved.servings : baseServings;
      var checkedIng = Array.isArray(saved.checkedIng) ? saved.checkedIng.slice() : [];
      var doneSteps = Array.isArray(saved.doneSteps) ? saved.doneSteps.slice() : [];
      var muted = Boolean(saved.muted);
      var photo = typeof saved.photo === 'string' ? saved.photo : (spec.image || '');
      var timers = {};

      function save() {
        if (window.giuState && window.giuState.save) {
          window.giuState.save({
            servings: servings,
            checkedIng: checkedIng,
            doneSteps: doneSteps,
            muted: muted,
            photo: photo
          });
        }
      }

      function formatScaledAmount(val) {
        var scaled = val * (servings / baseServings);
        var rounded = Math.round(scaled * 100) / 100;
        return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(/\\.0+$/, '');
      }

      function formatClock(sec) {
        var s = Math.max(0, Math.round(sec));
        var m = Math.floor(s / 60);
        var r = s % 60;
        return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
      }

      function playChime() {
        if (muted) return;
        try {
          var Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return;
          var ctx = new Ctx();
          var osc = ctx.createOscillator();
          var gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = 880;
          gain.gain.setValueAtTime(0.08, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.46);
        } catch (_) {}
      }

      var header = document.createElement('div');
      header.className = 'rc-header';
      var hLeft = document.createElement('div');
      var titleEl = document.createElement('h2');
      titleEl.className = 'rc-title';
      titleEl.textContent = spec.title || 'Recipe';
      hLeft.appendChild(titleEl);
      if (spec.subtitle) {
        var subEl = document.createElement('div');
        subEl.className = 'rc-sub';
        subEl.textContent = spec.subtitle;
        hLeft.appendChild(subEl);
      }
      header.appendChild(hLeft);

      var meta = document.createElement('div');
      meta.className = 'rc-meta';
      if (spec.prepTime) {
        var pp = document.createElement('span');
        pp.className = 'rc-pill';
        pp.textContent = 'Prep: ' + spec.prepTime;
        meta.appendChild(pp);
      }
      if (spec.cookTime) {
        var cp = document.createElement('span');
        cp.className = 'rc-pill';
        cp.textContent = 'Cook: ' + spec.cookTime;
        meta.appendChild(cp);
      }
      if (!spec.prepTime && !spec.cookTime && spec.totalTime) {
        var tp = document.createElement('span');
        tp.className = 'rc-pill';
        tp.textContent = spec.totalTime;
        meta.appendChild(tp);
      }
      if (spec.difficulty) {
        var dp = document.createElement('span');
        dp.className = 'rc-pill';
        dp.textContent = spec.difficulty;
        meta.appendChild(dp);
      }

      var scaler = document.createElement('div');
      scaler.className = 'rc-scaler';
      var minusBtn = document.createElement('button');
      minusBtn.type = 'button';
      minusBtn.className = 'rc-scale-btn';
      minusBtn.textContent = '−';
      var scaleVal = document.createElement('span');
      scaleVal.className = 'rc-scale-val';
      var plusBtn = document.createElement('button');
      plusBtn.type = 'button';
      plusBtn.className = 'rc-scale-btn';
      plusBtn.textContent = '+';
      minusBtn.addEventListener('click', function () {
        if (servings > 1) {
          servings -= 1;
          save();
          renderBody();
        }
      });
      plusBtn.addEventListener('click', function () {
        if (servings < 100) {
          servings += 1;
          save();
          renderBody();
        }
      });
      scaler.appendChild(minusBtn);
      scaler.appendChild(scaleVal);
      scaler.appendChild(plusBtn);
      meta.appendChild(scaler);
      header.appendChild(meta);
      root.appendChild(header);

      var photoHost = document.createElement('div');
      root.appendChild(photoHost);
      if (window.giuAttachPhotoSlot) {
        window.giuAttachPhotoSlot(photoHost, photo, function (nextUrl) {
          photo = nextUrl;
          save();
        });
      }

      var grid = document.createElement('div');
      grid.className = 'rc-grid';
      root.appendChild(grid);

      if (spec.tips && spec.tips.length > 0) {
        var tipsEl = document.createElement('div');
        tipsEl.className = 'rc-tips';
        spec.tips.forEach(function (tip) {
          var row = document.createElement('div');
          row.textContent = 'Tip: ' + tip;
          tipsEl.appendChild(row);
        });
        root.appendChild(tipsEl);
      }

      function renderBody() {
        scaleVal.textContent = servings + (servings === 1 ? ' serving' : ' servings');
        grid.textContent = '';

        var ingCard = document.createElement('div');
        ingCard.className = 'rc-card';
        var ingHead = document.createElement('div');
        ingHead.className = 'rc-card-head';
        var ingTitle = document.createElement('span');
        ingTitle.className = 'rc-card-title';
        ingTitle.textContent = 'Ingredients';
        var resetIng = document.createElement('button');
        resetIng.type = 'button';
        resetIng.className = 'rc-mini-btn';
        resetIng.textContent = 'Reset';
        resetIng.addEventListener('click', function () {
          checkedIng = [];
          save();
          renderBody();
        });
        ingHead.appendChild(ingTitle);
        ingHead.appendChild(resetIng);
        ingCard.appendChild(ingHead);

        var ingList = document.createElement('div');
        ingList.className = 'rc-ing-list';
        spec.ingredients.forEach(function (ing, idx) {
          var isDone = Boolean(checkedIng[idx]);
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'rc-ing' + (isDone ? ' done' : '');
          var box = document.createElement('span');
          box.className = 'rc-box';
          box.textContent = isDone ? '✓' : '';
          var body = document.createElement('span');
          if (ing.raw) {
            var m = ing.name.match(/^(\\d+(?:[.,]\\d+)?)\\s+(.+)$/);
            if (m) {
              var amtSpan = document.createElement('span');
              amtSpan.className = 'rc-amt';
              amtSpan.textContent = formatScaledAmount(Number(m[1].replace(',', '.')));
              body.appendChild(amtSpan);
              body.appendChild(document.createTextNode(m[2]));
            } else {
              body.textContent = ing.name;
            }
          } else {
            if (typeof ing.amount === 'number') {
              var a = document.createElement('span');
              a.className = 'rc-amt';
              a.textContent = formatScaledAmount(ing.amount) + (ing.unit ? ' ' + ing.unit : '');
              body.appendChild(a);
            } else if (ing.amountText) {
              var at = document.createElement('span');
              at.className = 'rc-amt';
              at.textContent = ing.amountText + (ing.unit ? ' ' + ing.unit : '');
              body.appendChild(at);
            }
            body.appendChild(document.createTextNode(ing.name));
            if (ing.note) {
              var nt = document.createElement('span');
              nt.className = 'rc-note';
              nt.textContent = ' (' + ing.note + ')';
              body.appendChild(nt);
            }
          }
          btn.appendChild(box);
          btn.appendChild(body);
          btn.addEventListener('click', function () {
            checkedIng[idx] = !checkedIng[idx];
            save();
            renderBody();
          });
          ingList.appendChild(btn);
        });
        ingCard.appendChild(ingList);
        grid.appendChild(ingCard);

        var stepCard = document.createElement('div');
        stepCard.className = 'rc-card';
        var stepHead = document.createElement('div');
        stepHead.className = 'rc-card-head';
        var stepTitle = document.createElement('span');
        stepTitle.className = 'rc-card-title';
        stepTitle.textContent = 'Steps';
        var muteBtn = document.createElement('button');
        muteBtn.type = 'button';
        muteBtn.className = 'rc-mini-btn';
        muteBtn.textContent = muted ? 'Sound: OFF' : 'Sound: ON';
        muteBtn.addEventListener('click', function () {
          muted = !muted;
          save();
          renderBody();
        });
        stepHead.appendChild(stepTitle);
        stepHead.appendChild(muteBtn);
        stepCard.appendChild(stepHead);

        var stepList = document.createElement('div');
        stepList.className = 'rc-step-list';
        spec.steps.forEach(function (st, idx) {
          var isDone = Boolean(doneSteps[idx]);
          var row = document.createElement('div');
          row.className = 'rc-step' + (isDone ? ' done' : '');

          var top = document.createElement('div');
          top.className = 'rc-step-top';
          var num = document.createElement('span');
          num.className = 'rc-step-num';
          num.textContent = isDone ? '✓' : String(idx + 1);
          var textWrap = document.createElement('div');
          textWrap.className = 'rc-step-body';
          if (st.title) {
            var stTitle = document.createElement('div');
            stTitle.className = 'rc-step-title';
            stTitle.textContent = st.title;
            textWrap.appendChild(stTitle);
          }
          var p = document.createElement('div');
          p.textContent = st.text;
          textWrap.appendChild(p);
          top.appendChild(num);
          top.appendChild(textWrap);
          top.addEventListener('click', function () {
            doneSteps[idx] = !doneSteps[idx];
            save();
            renderBody();
          });
          row.appendChild(top);

          if (st.timerSec) {
            if (!timers[idx]) {
              timers[idx] = { total: st.timerSec, left: st.timerSec, running: false, interval: null, finished: false };
            }
            var tState = timers[idx];
            var bar = document.createElement('div');
            bar.className = 'rc-timer-bar';
            var tBtn = document.createElement('button');
            tBtn.type = 'button';
            tBtn.className = 'rc-timer-btn' + (tState.running ? ' running' : tState.finished ? ' finished' : '');
            tBtn.textContent = (tState.running ? '❚❚ ' : tState.finished ? '✓ ' : '▶ ') + formatClock(tState.left);
            var rBtn = document.createElement('button');
            rBtn.type = 'button';
            rBtn.className = 'rc-mini-btn';
            rBtn.textContent = 'Reset';

            tBtn.addEventListener('click', function (e) {
              e.stopPropagation();
              if (tState.running) {
                clearInterval(tState.interval);
                tState.interval = null;
                tState.running = false;
              } else {
                if (tState.left <= 0) {
                  tState.left = tState.total;
                  tState.finished = false;
                }
                tState.running = true;
                tState.interval = setInterval(function () {
                  tState.left -= 1;
                  if (tState.left <= 0) {
                    tState.left = 0;
                    clearInterval(tState.interval);
                    tState.interval = null;
                    tState.running = false;
                    tState.finished = true;
                    playChime();
                  }
                  tBtn.className = 'rc-timer-btn' + (tState.running ? ' running' : tState.finished ? ' finished' : '');
                  tBtn.textContent = (tState.running ? '❚❚ ' : tState.finished ? '✓ ' : '▶ ') + formatClock(tState.left);
                }, 1000);
              }
              tBtn.className = 'rc-timer-btn' + (tState.running ? ' running' : tState.finished ? ' finished' : '');
              tBtn.textContent = (tState.running ? '❚❚ ' : tState.finished ? '✓ ' : '▶ ') + formatClock(tState.left);
            });

            rBtn.addEventListener('click', function (e) {
              e.stopPropagation();
              if (tState.interval) clearInterval(tState.interval);
              tState.interval = null;
              tState.running = false;
              tState.finished = false;
              tState.left = tState.total;
              tBtn.className = 'rc-timer-btn';
              tBtn.textContent = '▶ ' + formatClock(tState.left);
            });

            bar.appendChild(tBtn);
            bar.appendChild(rBtn);
            row.appendChild(bar);
          }

          stepList.appendChild(row);
        });
        stepCard.appendChild(stepList);
        grid.appendChild(stepCard);
      }

      renderBody();
    })();
  </script>
</body>
</html>`;
  }

  T.buildRecipeHtml = buildRecipeHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
