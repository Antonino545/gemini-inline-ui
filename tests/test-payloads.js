(function (root) {
  'use strict';

  const TEST_PAYLOADS = [
    {
      name: '1. Tailwind + Clickable Concept Cards',
      lang: 'html',
      code: `<!-- gemini-ui -->
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-[#0d0d12] text-[#ececf1] p-4">
  <h2 class="text-lg font-semibold mb-3 text-purple-300">MV3 Isolation Layers</h2>
  <div class="grid grid-cols-1 sm:grid-cols-3 gap-3" id="cards">
    <button class="card text-left p-3 rounded-xl bg-[#161622] border border-[#2b2638] hover:border-purple-500 transition" data-info="Runs in Isolated World with zero innerHTML.">
      <div class="font-semibold text-sm text-cyan-300">1. Content Script</div>
      <div class="text-xs text-slate-400 mt-1">Click to inspect</div>
    </button>
    <button class="card text-left p-3 rounded-xl bg-[#161622] border border-[#2b2638] hover:border-purple-500 transition" data-info="Relays validated postMessage envelopes.">
      <div class="font-semibold text-sm text-purple-300">2. Host Bridge</div>
      <div class="text-xs text-slate-400 mt-1">Click to inspect</div>
    </button>
    <button class="card text-left p-3 rounded-xl bg-[#161622] border border-[#2b2638] hover:border-purple-500 transition" data-info="Null-origin sandbox mounting fresh srcdoc realms.">
      <div class="font-semibold text-sm text-emerald-300">3. Sandbox</div>
      <div class="text-xs text-slate-400 mt-1">Click to inspect</div>
    </button>
  </div>
  <div id="detail" class="mt-3 p-3 rounded-lg bg-[#12121c] border border-[#252236] text-xs text-slate-300">
    Select a layer above to see its security role.
  </div>
  <script>
    document.querySelectorAll('.card').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.getElementById('detail').textContent = btn.getAttribute('data-info');
      });
    });
  </script>
</body>
</html>`
    },
    {
      name: '2. Chart.js Live Bar Chart',
      lang: 'html',
      code: `<!-- gemini-ui -->
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js"></script>
</head>
<body style="background:#0d0d12;color:#ececf1;padding:16px;font-family:Inter,sans-serif;">
  <div style="max-width:560px;margin:0 auto;">
    <canvas id="chart" height="180"></canvas>
  </div>
  <script>
    new Chart(document.getElementById('chart'), {
      type: 'bar',
      data: {
        labels: ['Content', 'Bridge', 'Sandbox', 'Srcdoc'],
        datasets: [{
          label: 'Isolation Score',
          data: [70, 85, 95, 100],
          backgroundColor: ['#8b5cf6', '#6366f1', '#22d3ee', '#34d399']
        }]
      },
      options: {
        plugins: { legend: { labels: { color: '#ececf1' } } },
        scales: {
          x: { ticks: { color: '#9ca3af' } },
          y: { ticks: { color: '#9ca3af' }, beginAtZero: true }
        }
      }
    });
  </script>
</body>
</html>`
    },
    {
      name: '3. Flashcards JSON Deck',
      lang: 'flashcards',
      code: JSON.stringify(
        [
          {
            front: 'Why use a two-layer bridge (host.html -> sandbox.html)?',
            back: 'To avoid Chromium blocking direct web-to-sandbox navigation while keeping sandbox.html isolated with origin "null".',
            tag: 'Architecture'
          },
          {
            front: 'Why is innerHTML forbidden in content.js?',
            back: 'gemini.google.com enforces Trusted Types, which throws TypeError on raw innerHTML assignments.',
            tag: 'Security'
          }
        ],
        null,
        2
      )
    },
    {
      name: '4. Markmap Hierarchy',
      lang: 'markmap',
      code: `# Gemini Inline UI
## Content Script
- MutationObserver
- Streaming Guard (900ms)
- Trusted-Types Safe DOM
## Bridge & Sandbox
- host.html (web_accessible_resources)
- sandbox.html (origin null)
- inner srcdoc iframe`
    },
    {
      name: '5. Compact Chart JSON (Token-Saving OpenIntelligentUI Style)',
      lang: 'chart',
      code: JSON.stringify(
        {
          type: 'bar',
          title: 'Token Cost: Full HTML vs Compact Spec',
          subtitle: 'Approximate tokens per generated visualization',
          labels: ['Full HTML + CSS + JS', 'Compact chart JSON', 'Compact graph JSON'],
          datasets: [
            { label: 'Tokens', data: [620, 85, 110] }
          ]
        },
        null,
        2
      )
    },
    {
      name: '6. Compact Network Graph JSON (D3 Interactive)',
      lang: 'graph',
      code: JSON.stringify(
        {
          title: 'Extension Isolation Pipeline',
          layout: 'dag',
          nodes: [
            { id: 'gemini', label: 'Gemini DOM', group: 'page', info: 'Streams compact JSON block' },
            { id: 'content', label: 'content.js', group: 'isolated', info: 'Detects & mounts toolbar (zero innerHTML)' },
            { id: 'host', label: 'host.html', group: 'bridge', info: 'Validates origin and relays messages' },
            { id: 'sandbox', label: 'sandbox.html', group: 'sandbox', info: 'Renders OpenIntelligentUI chart/graph' }
          ],
          edges: [
            { source: 'gemini', target: 'content', label: 'MutationObserver' },
            { source: 'content', target: 'host', label: 'postMessage' },
            { source: 'host', target: 'sandbox', label: 'relay' }
          ]
        },
        null,
        2
      )
    },
    {
      name: '7. Intentionally Broken JS (Error Fallback)',
      lang: 'html',
      code: `<!-- gemini-ui -->
<div style="padding:12px;">Testing runtime error trap...</div>
<script>
  throw new Error('test crash');
</script>`
    }
  ];

  root.GEMINI_TEST_PAYLOADS = TEST_PAYLOADS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
