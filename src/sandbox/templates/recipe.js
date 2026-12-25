(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS, PHOTO_BANNER_CSS, PHOTO_BANNER_JS } = T;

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
    background: #1b1c1d;
    border: 1px solid #37393b;
    border-radius: 12px;
    padding: 16px;
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .rc-header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }
  .rc-title { font-size: 16px; font-weight: 700; color: #e3e3e3; margin: 0; overflow-wrap: anywhere; }
  .rc-sub { font-size: 12px; color: #9aa0a6; margin-top: 2px; }
  .rc-meta { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .rc-pill {
    font-size: 12px;
    font-weight: 600;
    color: #c4c7c5;
    background: #282a2c;
    border: 1px solid #37393b;
    border-radius: 999px;
    padding: 3px 9px;
  }
  .rc-scaler {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border: 1px solid #37393b;
    border-radius: 12px;
    padding: 12px 16px;
  }
  .rc-scale-btn {
    background: transparent;
    color: #e3e3e3;
    border: 1px solid #4a4d50;
    border-radius: 999px;
    width: 36px;
    height: 36px;
    font-size: 16px;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .rc-scale-btn:hover { background: #282a2c; }
  .rc-scale-val { font-size: 13px; color: #9aa0a6; text-align: center; line-height: 1.35; }
  .rc-scale-val b { display: block; font-size: 20px; font-weight: 700; color: #e3e3e3; font-variant-numeric: tabular-nums; }
  .rc-grid { display: grid; grid-template-columns: minmax(220px, 0.9fr) minmax(280px, 1.3fr); gap: 12px; }
  @media (max-width: 640px) { .rc-grid { grid-template-columns: 1fr; } }
  .rc-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .rc-card-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .rc-card-title { font-size: 12px; font-weight: 700; color: #9aa0a6; }
  .rc-mini-btn {
    background: #282a2c;
    color: #c4c7c5;
    border: 1px solid #37393b;
    border-radius: 8px;
    padding: 3px 8px;
    font-size: 12px;
    cursor: pointer;
  }
  .rc-mini-btn:hover { border-color: #8b5cf6; }
  .rc-ing-list, .rc-step-list { display: flex; flex-direction: column; }
  .rc-ing {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    background: transparent;
    border: 0;
    border-bottom: 1px solid #37393b;
    padding: 12px 2px;
    font: inherit;
    font-size: 14px;
    color: #e3e3e3;
    cursor: pointer;
    text-align: left;
    width: 100%;
  }
  .rc-ing:hover { background: #1b1c1d; }
  .rc-ing.done { opacity: 0.58; text-decoration: line-through; color: #9aa0a6; }
  .rc-box {
    width: 15px;
    height: 15px;
    margin-top: 2px;
    border-radius: 4px;
    border: 1.5px solid #4a4d50;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    color: #34d399;
    flex-shrink: 0;
  }
  .rc-ing.done .rc-box, .rc-step.done .rc-box { border-color: #34d399; background: rgba(16, 185, 129, 0.18); }
  .rc-ing:last-child, .rc-step:last-child { border-bottom: 0; }
  .rc-ing-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .rc-ing-name::first-letter { text-transform: uppercase; }
  .giu-embedded .rc-header:has(.rc-title:only-child):has(> .rc-meta:empty) { display: none; }
  .rc-amt { font-weight: 700; max-width: 45%; text-align: right; font-variant-numeric: tabular-nums; }
  .rc-note { color: #9aa0a6; font-size: 12px; }
  .rc-step {
    border-bottom: 1px solid #37393b;
    padding: 12px 2px;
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
    font-size: 12px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    margin-top: 1px;
  }
  .rc-step.done .rc-step-num { background: rgba(16, 185, 129, 0.2); color: #34d399; }
  .rc-step-body { flex: 1; font-size: 13px; color: #e3e3e3; line-height: 1.48; overflow-wrap: anywhere; }
  .rc-step-title { font-weight: 700; color: #e3e3e3; margin-bottom: 2px; }
  .rc-timer-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding-left: 29px; }
  .rc-timer-btn {
    background: rgba(34, 211, 238, 0.14);
    color: #22d3ee;
    border: 1px solid rgba(34, 211, 238, 0.35);
    border-radius: 8px;
    padding: 3px 9px;
    font-size: 12px;
    font-weight: 600;
    font-family: ui-monospace, monospace;
    cursor: pointer;
  }
  .rc-timer-btn.running { background: rgba(251, 191, 36, 0.16); color: #fbbf24; border-color: rgba(251, 191, 36, 0.4); }
  .rc-timer-btn.finished { background: rgba(52, 211, 153, 0.18); color: #34d399; border-color: rgba(52, 211, 153, 0.45); }
  .rc-tips {
    background: #1b1c1d;
    border: 1px solid #37393b;
    border-radius: 12px;
    padding: 10px 14px;
    font-size: 12px;
    color: #c4c7c5;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  ${PHOTO_BANNER_CSS}
</style>
</head>
<body data-giu-fit>
  <div class="rc-shell" id="recipe-root"></div>
  ${PHOTO_BANNER_JS}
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
      var timers = {};

      function save() {
        if (window.giuState && window.giuState.save) {
          window.giuState.save({
            servings: servings,
            checkedIng: checkedIng,
            doneSteps: doneSteps,
            muted: muted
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
      minusBtn.setAttribute('aria-label', 'Fewer servings');
      var scaleVal = document.createElement('div');
      scaleVal.className = 'rc-scale-val';
      scaleVal.setAttribute('aria-live', 'polite');
      var plusBtn = document.createElement('button');
      plusBtn.type = 'button';
      plusBtn.className = 'rc-scale-btn';
      plusBtn.textContent = '+';
      plusBtn.setAttribute('aria-label', 'More servings');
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
      header.appendChild(meta);
      root.appendChild(header);

      if (spec.image && window.giuRenderBannerPhoto) {
        window.giuRenderBannerPhoto(root, spec.image, spec.title);
      } else if (window.giuFindBannerPhoto) {
        window.giuFindBannerPhoto(root, spec.title);
      }

      root.appendChild(scaler);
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
        scaleVal.textContent = '';
        var count = document.createElement('b');
        count.textContent = servings;
        scaleVal.appendChild(count);
        scaleVal.appendChild(document.createTextNode(servings === 1 ? ' serving' : ' servings'));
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
          body.className = 'rc-ing-name';
          var amount = null;
          if (ing.raw) {
            // "360 g rigatoni", "2 tbsp of oil", "4 eggs"
            var m = ing.name.match(/^(\\d+(?:[.,]\\d+)?)\\s*(?:(k?g|mg|[mcd]?l|oz|lbs?|cups?|tbsp|tsp|tablespoons?|teaspoons?|cucchiai(?:o|ni|no)?)\\s+(?:(?:of|di)\\s+)?|\\s)(.+)$/i);
            if (m) {
              amount = document.createElement('span');
              amount.className = 'rc-amt';
              amount.textContent = formatScaledAmount(Number(m[1].replace(',', '.'))) + (m[2] ? ' ' + m[2] : '');
              body.textContent = m[3];
            } else {
              body.textContent = ing.name;
            }
          } else {
            if (typeof ing.amount === 'number') {
              amount = document.createElement('span');
              amount.className = 'rc-amt';
              amount.textContent = formatScaledAmount(ing.amount) + (ing.unit ? ' ' + ing.unit : '');
            } else if (ing.amountText) {
              amount = document.createElement('span');
              amount.className = 'rc-amt';
              amount.textContent = ing.amountText + (ing.unit ? ' ' + ing.unit : '');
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
          if (amount) btn.appendChild(amount);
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
