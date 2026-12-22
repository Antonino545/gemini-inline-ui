(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS, KATEX_HEAD, KATEX_RENDER_JS } = T;

  function buildFlashcardsHtml(cards) {
    const serialized = JSON.stringify(cards).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 18px; }
  .deck-shell { max-width: 680px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
  .deck-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 13px; color: #9aa0a6; }
  .stats { display: flex; gap: 10px; align-items: center; }
  .pill { font-size: 12px; font-weight: 600; }
  .pill.got { color: #34d399; }
  .pill.rev { color: #fbbf24; }
  .progress-track { width: 100%; height: 6px; border-radius: 999px; background: #282a2c; overflow: hidden; }
  .progress-fill { height: 100%; background: #8b5cf6; transition: width 200ms ease; }
  .scene { perspective: 1200px; cursor: pointer; }
  .card {
    position: relative; width: 100%; min-height: 220px;
    display: grid;
    transform-style: preserve-3d; transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .card.flipped { transform: rotateY(180deg); }
  .face {
    grid-area: 1 / 1; backface-visibility: hidden;
    background: #1b1c1d; border: 1px solid #37393b; border-radius: 12px;
    padding: 24px; display: flex; flex-direction: column; justify-content: space-between; gap: 14px;
    
  }
  .face.back { transform: rotateY(180deg); background: #1b1c1d; border-color: #4a4d50; }
  .face-meta { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #9aa0a6; }
  .tag { background: rgba(139,92,246,0.16); color: #c4b5fd; padding: 2px 8px; border-radius: 999px; }
  .face-text { font-size: 16px; font-weight: 600; color: #e3e3e3; text-align: center; margin: auto 0; white-space: pre-wrap; }
  .face.back .face-text { font-size: 16px; font-weight: 400; color: #e3e3e3; }
  .hint { text-align: center; font-size: 12px; color: #9aa0a6; }
  .controls { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .btn-group { display: flex; gap: 8px; }
  button {
    background: #282a2c; color: #e3e3e3; border: 1px solid #37393b;
    border-radius: 8px; padding: 8px 13px; font-size: 13px; font-weight: 500;
    cursor: pointer; transition: background 140ms ease, border-color 140ms ease;
  }
  button:hover { background: #37393b; border-color: #4a4d50; }
  button.primary { background: rgba(139,92,246,0.2); border-color: rgba(139,92,246,0.5); color: #ddd6fe; }
  button.got-btn { border-color: rgba(52,211,153,0.4); color: #6ee7b7; }
  button.rev-btn { border-color: rgba(251,191,36,0.4); color: #fcd34d; }
  button.sm-btn { padding: 4px 9px; font-size: 12px; }
  button.sm-btn.active { background: rgba(139,92,246,0.24); border-color: #8b5cf6; color: #ede9fe; }
</style>
${KATEX_HEAD}
</head>
<body data-giu-fit>
  <div class="deck-shell" tabindex="0" role="group" aria-label="Flashcards" id="deck-shell">
    <div class="deck-top">
      <span id="counter">Card 1 / ${cards.length}</span>
      <div class="stats">
        <button id="filter-btn" class="sm-btn" type="button" title="Show only cards you have not marked as known">Still to learn</button>
        <button id="shuffle-btn" class="sm-btn" type="button" title="Shuffle deck">Shuffle</button>
        <span class="pill got" id="got-count">Got it: 0</span>
        <span class="pill rev" id="rev-count">Review: 0</span>
      </div>
    </div>
    <div class="progress-track"><div class="progress-fill" id="progress-fill"></div></div>
    <div class="scene" id="scene">
      <div class="card" id="card" aria-live="polite">
        <div class="face front">
          <div class="face-meta"><span>Question</span><span class="tag" id="front-tag"></span></div>
          <div class="face-text" id="front-text"></div>
          <div class="hint">Click or press Space to flip</div>
        </div>
        <div class="face back">
          <div class="face-meta"><span>Answer</span><span class="tag" id="back-tag"></span></div>
          <div class="face-text" id="back-text"></div>
          <div class="hint">Use ← / → to navigate</div>
        </div>
      </div>
    </div>
    <div class="controls">
      <div class="btn-group">
        <button id="prev-btn">← Prev</button>
        <button id="flip-btn" class="primary">Flip</button>
        <button id="next-btn">Next →</button>
      </div>
      <div class="btn-group">
        <button id="rev-btn" class="rev-btn">Review again</button>
        <button id="got-btn" class="got-btn">Got it ✓</button>
      </div>
    </div>
  </div>
  ${KATEX_RENDER_JS}
  <script>
    (function () {
      var cards = ${serialized};
      var order = cards.map(function (_, i) { return i; });
      var filterHard = false;
      var idx = 0;
      var flipped = false;
      var status = new Array(cards.length).fill(null);

      // Progress survives reloads: the runtime shim exposes what was saved for this deck.
      var store = window.giuState || { initial: null, save: function () {} };
      var saved = store.initial;
      if (saved && Array.isArray(saved.status) && saved.status.length === cards.length) {
        status = saved.status.map(function (s) { return s === 'got' || s === 'rev' ? s : null; });
        idx = Math.min(Math.max(0, saved.idx | 0), cards.length - 1);
      }

      var cardEl = document.getElementById('card');
      var counterEl = document.getElementById('counter');
      var fillEl = document.getElementById('progress-fill');
      var frontText = document.getElementById('front-text');
      var backText = document.getElementById('back-text');
      var frontTag = document.getElementById('front-tag');
      var backTag = document.getElementById('back-tag');
      var gotCount = document.getElementById('got-count');
      var revCount = document.getElementById('rev-count');
      var filterBtn = document.getElementById('filter-btn');

      function activeIndices() {
        if (!filterHard) return order;
        var sub = order.filter(function (ci) { return status[ci] !== 'got'; });
        return sub.length > 0 ? sub : order;
      }

      function render() {
        var visible = activeIndices();
        if (idx >= visible.length) idx = 0;
        var cardIdx = visible[idx];
        var c = cards[cardIdx];
        frontText.textContent = c.front;
        backText.textContent = c.back;
        frontTag.textContent = c.tag || 'Card';
        backTag.textContent = c.tag || 'Card';
        counterEl.textContent = 'Card ' + (idx + 1) + ' / ' + visible.length;
        fillEl.style.width = (((idx + 1) / visible.length) * 100) + '%';
        cardEl.classList.toggle('flipped', flipped);
        // Only the side that is up is read out.
        cardEl.children[0].setAttribute('aria-hidden', String(flipped));
        cardEl.children[1].setAttribute('aria-hidden', String(!flipped));
        var got = status.filter(function (s) { return s === 'got'; }).length;
        var rev = status.filter(function (s) { return s === 'rev'; }).length;
        gotCount.textContent = 'Got it: ' + got;
        revCount.textContent = 'Review: ' + rev;
        if (window.giuRenderMath) {
          window.giuRenderMath(frontText);
          window.giuRenderMath(backText);
        }
        store.save({ idx: cardIdx, status: status });
      }

      function go(delta) {
        var visible = activeIndices();
        idx = (idx + delta + visible.length) % visible.length;
        flipped = false;
        render();
      }

      document.getElementById('scene').addEventListener('click', function () {
        flipped = !flipped;
        render();
      });
      document.getElementById('flip-btn').addEventListener('click', function () {
        flipped = !flipped;
        render();
      });
      document.getElementById('prev-btn').addEventListener('click', function () { go(-1); });
      document.getElementById('next-btn').addEventListener('click', function () { go(1); });
      document.getElementById('got-btn').addEventListener('click', function () {
        var visible = activeIndices();
        status[visible[idx]] = 'got';
        go(1);
      });
      document.getElementById('rev-btn').addEventListener('click', function () {
        var visible = activeIndices();
        status[visible[idx]] = 'rev';
        go(1);
      });
      filterBtn.addEventListener('click', function () {
        filterHard = !filterHard;
        filterBtn.classList.toggle('active', filterHard);
        idx = 0; flipped = false;
        render();
      });
      document.getElementById('shuffle-btn').addEventListener('click', function () {
        for (var i = order.length - 1; i > 0; i -= 1) {
          var j = Math.floor(Math.random() * (i + 1));
          var tmp = order[i]; order[i] = order[j]; order[j] = tmp;
        }
        idx = 0; flipped = false;
        render();
      });
      window.addEventListener('keydown', function (e) {
        // Space on a focused button presses that button.
        if (e.code === 'Space' && e.target.closest && e.target.closest('button')) return;
        if (e.code === 'Space') {
          e.preventDefault();
          flipped = !flipped;
          render();
        } else if (e.code === 'ArrowRight') {
          go(1);
        } else if (e.code === 'ArrowLeft') {
          go(-1);
        }
      });

      render();
    })();
  </script>
</body>
</html>`;
  }

  T.buildFlashcardsHtml = buildFlashcardsHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
