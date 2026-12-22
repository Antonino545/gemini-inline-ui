(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS, KATEX_HEAD, KATEX_RENDER_JS } = T;

  function buildQuizHtml(spec) {
    const serialized = JSON.stringify(spec).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 14px; }
  .q-shell {
    background: #161622; border: 1px solid #2b2638; border-radius: 14px;
    padding: 16px; width: 100%; max-width: 680px; margin: 0 auto; overflow: hidden;
    display: flex; flex-direction: column; gap: 12px;
  }
  .q-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
  .q-title { font-size: 15px; font-weight: 600; color: #f4f4f8; margin: 0; overflow-wrap: anywhere; }
  .q-meta { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #a1a1b5; }
  .q-pill { padding: 2px 9px; border-radius: 999px; font-size: 11px; font-weight: 600; background: #1e1e2e; border: 1px solid #302c44; color: #ddd6fe; }
  .q-pill.score { color: #34d399; border-color: rgba(52,211,153,0.35); }
  .q-track { width: 100%; height: 6px; border-radius: 999px; background: #1f1f2e; overflow: hidden; }
  .q-fill { height: 100%; background: linear-gradient(90deg, #8b5cf6, #22d3ee); transition: width 200ms ease; }
  .q-prompt { font-size: 15px; font-weight: 600; color: #f4f4f8; line-height: 1.45; overflow-wrap: anywhere; }
  .q-opts { display: flex; flex-direction: column; gap: 8px; }
  .q-opt {
    text-align: left; width: 100%; padding: 10px 12px; border-radius: 9px;
    background: #1b1b29; border: 1px solid #302c44; color: #e5e7eb;
    font-size: 13px; cursor: pointer; display: flex; align-items: center; gap: 10px;
    transition: background 120ms ease, border-color 120ms ease; overflow-wrap: anywhere;
  }
  .q-opt:hover:not(:disabled) { background: #242438; border-color: #6366f1; }
  .q-opt.selected { border-color: #8b5cf6; background: rgba(139,92,246,0.16); }
  .q-opt.correct { border-color: #10b981; background: rgba(16,185,129,0.16); color: #d1fae5; }
  .q-opt.wrong { border-color: #ef4444; background: rgba(239,68,68,0.16); color: #fee2e2; }
  .q-input-row { display: flex; gap: 8px; flex-wrap: wrap; }
  .q-input {
    flex: 1; min-width: 180px; background: #0f0f17; color: #ececf1;
    border: 1px solid #302c44; border-radius: 8px; padding: 9px 12px; font-size: 13px; outline: none;
  }
  .q-input:focus { border-color: #8b5cf6; }
  .q-exp {
    padding: 10px 12px; border-radius: 9px; font-size: 12.5px; line-height: 1.45;
    background: #121420; border: 1px solid #2b324a; color: #cbd5e1; overflow-wrap: anywhere;
  }
  .q-actions { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
  .q-btn {
    background: #1e1e2e; color: #ececf1; border: 1px solid #302c44;
    border-radius: 8px; padding: 7px 13px; font-size: 12.5px; font-weight: 500; cursor: pointer;
  }
  .q-btn:hover { background: #2a2a40; }
  .q-btn.primary { background: rgba(139,92,246,0.24); border-color: #8b5cf6; color: #ede9fe; }
  .q-summary { text-align: center; padding: 14px 8px; display: flex; flex-direction: column; gap: 10px; align-items: center; }
  .q-big { font-size: 28px; font-weight: 700; color: #34d399; }
</style>
${KATEX_HEAD}
</head>
<body>
  <div class="q-shell" id="q-root"></div>
  ${KATEX_RENDER_JS}
  <script>
    (function () {
      var spec = ${serialized};
      var KIND_LABELS = { mcq: 'Multiple Choice', truefalse: 'True / False', multi: 'Multi-Select', short: 'Short Answer' };
      var activeSet = spec.questions.slice();
      var idx = 0;
      var score = 0;
      var wrongList = [];
      var answered = false;
      var multiSel = new Set();

      // Progress survives reloads: restore position, score and mistakes for the full quiz.
      // Saved at the start of each question, so an answered-but-not-advanced question is asked again.
      var store = window.giuState || { initial: null, save: function () {} };
      var saved = store.initial;
      var best = saved && typeof saved.best === 'number' ? saved.best : null;
      if (saved && saved.total === spec.questions.length && typeof saved.idx === 'number') {
        idx = Math.min(Math.max(0, saved.idx), spec.questions.length);
        score = Math.max(0, saved.score | 0);
        wrongList = (saved.wrong || []).map(function (i) { return spec.questions[i]; }).filter(Boolean);
      }

      // Last state of a full (not "retry mistakes") run; a retry round is not resumable.
      var lastFull = { idx: idx, score: score, wrong: wrongList.map(function (q) { return spec.questions.indexOf(q); }) };

      function persist() {
        if (activeSet.length === spec.questions.length) {
          if (idx >= activeSet.length) {
            best = best === null ? score : Math.max(best, score);
          }
          lastFull = { idx: idx, score: score, wrong: wrongList.map(function (q) { return spec.questions.indexOf(q); }) };
        }
        store.save({ total: spec.questions.length, idx: lastFull.idx, score: lastFull.score, wrong: lastFull.wrong, best: best });
      }

      var root = document.getElementById('q-root');

      function normalizeAns(s) {
        return String(s || '').trim().toLowerCase().replace(/\\s+/g, ' ');
      }

      function render() {
        root.textContent = '';
        persist();

        var top = document.createElement('div');
        top.className = 'q-top';
        var title = document.createElement('h2');
        title.className = 'q-title';
        title.textContent = spec.title || 'Interactive Quiz';
        var meta = document.createElement('div');
        meta.className = 'q-meta';
        var scorePill = document.createElement('span');
        scorePill.className = 'q-pill score';
        scorePill.textContent = 'Score: ' + score + ' / ' + activeSet.length;
        meta.appendChild(scorePill);
        top.appendChild(title);
        top.appendChild(meta);
        root.appendChild(top);

        var track = document.createElement('div');
        track.className = 'q-track';
        var fill = document.createElement('div');
        fill.className = 'q-fill';
        var pct = activeSet.length ? Math.min(100, ((idx + (idx >= activeSet.length ? 0 : 1)) / activeSet.length) * 100) : 100;
        fill.style.width = (idx >= activeSet.length ? 100 : pct) + '%';
        track.appendChild(fill);
        root.appendChild(track);

        if (idx >= activeSet.length) {
          var sum = document.createElement('div');
          sum.className = 'q-summary';
          var big = document.createElement('div');
          big.className = 'q-big';
          big.textContent = score + ' / ' + activeSet.length;
          var sub = document.createElement('div');
          sub.style.fontSize = '13px';
          sub.style.color = '#a1a1b5';
          sub.textContent = (wrongList.length === 0 ? 'Perfect score!' : (wrongList.length + ' question(s) to review.')) +
            (best !== null && activeSet.length === spec.questions.length ? '  Best: ' + best + ' / ' + spec.questions.length : '');
          var btns = document.createElement('div');
          btns.style.display = 'flex';
          btns.style.gap = '8px';
          if (wrongList.length > 0) {
            var retryBtn = document.createElement('button');
            retryBtn.className = 'q-btn primary';
            retryBtn.textContent = 'Retry Mistakes (' + wrongList.length + ')';
            retryBtn.addEventListener('click', function () {
              activeSet = wrongList.slice();
              idx = 0; score = 0; wrongList = []; answered = false; multiSel.clear();
              render();
            });
            btns.appendChild(retryBtn);
          }
          var restartBtn = document.createElement('button');
          restartBtn.className = 'q-btn';
          restartBtn.textContent = 'Restart All';
          restartBtn.addEventListener('click', function () {
            activeSet = spec.questions.slice();
            idx = 0; score = 0; wrongList = []; answered = false; multiSel.clear();
            render();
          });
          btns.appendChild(restartBtn);
          sum.appendChild(big);
          sum.appendChild(sub);
          sum.appendChild(btns);
          root.appendChild(sum);
          return;
        }

        var item = activeSet[idx];
        var subMeta = document.createElement('div');
        subMeta.className = 'q-meta';
        var countSpan = document.createElement('span');
        countSpan.textContent = 'Question ' + (idx + 1) + ' of ' + activeSet.length;
        var kindPill = document.createElement('span');
        kindPill.className = 'q-pill';
        kindPill.textContent = KIND_LABELS[item.kind] || 'Quiz';
        subMeta.appendChild(countSpan);
        subMeta.appendChild(kindPill);
        root.appendChild(subMeta);

        var prompt = document.createElement('div');
        prompt.className = 'q-prompt';
        prompt.textContent = item.q;
        root.appendChild(prompt);

        var feedbackBox = document.createElement('div');
        feedbackBox.className = 'q-exp';
        feedbackBox.style.display = 'none';

        var nextBtn = document.createElement('button');
        nextBtn.className = 'q-btn primary';
        nextBtn.textContent = idx + 1 < activeSet.length ? 'Next Question →' : 'See Results';
        nextBtn.style.display = 'none';
        nextBtn.addEventListener('click', function () {
          idx += 1; answered = false; multiSel.clear();
          render();
        });

        function showFeedback(isRight) {
          answered = true;
          if (isRight) { score += 1; } else { wrongList.push(item); }
          scorePill.textContent = 'Score: ' + score + ' / ' + activeSet.length;
          feedbackBox.style.display = 'block';
          feedbackBox.style.borderColor = isRight ? 'rgba(16,185,129,0.45)' : 'rgba(239,68,68,0.45)';
          var prefix = isRight ? '✓ Correct! ' : '✗ Incorrect. ';
          if (!isRight && item.kind === 'short') {
            prefix += 'Answer: ' + item.answer + '. ';
          }
          feedbackBox.textContent = prefix + (item.explanation || '');
          if (window.giuRenderMath) window.giuRenderMath(feedbackBox);
          nextBtn.style.display = 'inline-block';
        }

        if (item.kind === 'mcq' || item.kind === 'truefalse') {
          var opts = document.createElement('div');
          opts.className = 'q-opts';
          item.options.forEach(function (optText, oi) {
            var btn = document.createElement('button');
            btn.className = 'q-opt';
            btn.textContent = optText;
            btn.addEventListener('click', function () {
              if (answered) return;
              var isRight = oi === item.answer;
              Array.prototype.forEach.call(opts.children, function (c, ci) {
                c.disabled = true;
                if (ci === item.answer) c.classList.add('correct');
                else if (ci === oi && !isRight) c.classList.add('wrong');
              });
              showFeedback(isRight);
            });
            opts.appendChild(btn);
          });
          root.appendChild(opts);
        } else if (item.kind === 'multi') {
          var mOpts = document.createElement('div');
          mOpts.className = 'q-opts';
          item.options.forEach(function (optText, oi) {
            var btn = document.createElement('button');
            btn.className = 'q-opt';
            btn.textContent = '☐  ' + optText;
            btn.addEventListener('click', function () {
              if (answered) return;
              if (multiSel.has(oi)) {
                multiSel.delete(oi);
                btn.classList.remove('selected');
                btn.textContent = '☐  ' + optText;
              } else {
                multiSel.add(oi);
                btn.classList.add('selected');
                btn.textContent = '☑  ' + optText;
              }
            });
            mOpts.appendChild(btn);
          });
          root.appendChild(mOpts);

          var checkMulti = document.createElement('button');
          checkMulti.className = 'q-btn primary';
          checkMulti.textContent = 'Check Answer';
          checkMulti.addEventListener('click', function () {
            if (answered) return;
            checkMulti.style.display = 'none';
            var expected = new Set(item.answers);
            var isRight = expected.size === multiSel.size && Array.from(expected).every(function (x) { return multiSel.has(x); });
            Array.prototype.forEach.call(mOpts.children, function (c, ci) {
              c.disabled = true;
              if (expected.has(ci)) c.classList.add('correct');
              else if (multiSel.has(ci)) c.classList.add('wrong');
            });
            showFeedback(isRight);
          });
          root.appendChild(checkMulti);
        } else if (item.kind === 'short') {
          var row = document.createElement('div');
          row.className = 'q-input-row';
          var input = document.createElement('input');
          input.className = 'q-input';
          input.type = 'text';
          input.setAttribute('aria-label', item.hint ? 'Your answer. Hint: ' + item.hint : 'Your answer');
          input.placeholder = item.hint ? ('Hint: ' + item.hint) : 'Type your answer...';
          var submitBtn = document.createElement('button');
          submitBtn.className = 'q-btn primary';
          submitBtn.textContent = 'Check';
          function evaluateShort() {
            if (answered) return;
            var val = normalizeAns(input.value);
            if (!val) return;
            input.disabled = true;
            submitBtn.disabled = true;
            var isRight = item.accept.some(function (a) { return normalizeAns(a) === val; });
            showFeedback(isRight);
          }
          submitBtn.addEventListener('click', evaluateShort);
          input.addEventListener('keydown', function (e) { if (e.key === 'Enter') evaluateShort(); });
          row.appendChild(input);
          row.appendChild(submitBtn);
          root.appendChild(row);
        }

        root.appendChild(feedbackBox);
        var actions = document.createElement('div');
        actions.className = 'q-actions';
        actions.appendChild(document.createElement('span'));
        actions.appendChild(nextBtn);
        root.appendChild(actions);
        if (window.giuRenderMath) window.giuRenderMath(root);
      }

      render();
    })();
  </script>
</body>
</html>`;
  }

  T.buildQuizHtml = buildQuizHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
