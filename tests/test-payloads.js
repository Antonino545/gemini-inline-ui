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
    },
    {
      name: '8. Quiz (MCQ + True/False + Short Answer)',
      lang: 'quiz',
      code: `[
  {"q": "Which layer has a null origin?", "options": ["Content script", "Bridge", "Sandbox"], "answer": 2, "explanation": "MV3 sandbox pages run with an opaque origin."},
  {"q": "Trusted Types forbid innerHTML in the content script.", "answer": true},
  {"q": "Name the API used to persist widget progress.", "answer": "chrome.storage.local"}
]`
    },
    {
      name: '9. Data Table (numeric columns)',
      lang: 'table',
      code: `{"title": "Bundle sizes", "columns": ["Library", "KB", "Load ms"], "rows": [["mermaid", "3489", "420"], ["markmap", "862", "130"], ["chart.js", "205", "45"], ["d3", "274", "60"]]}`
    },
    {
      name: '10. Flow Pipeline',
      lang: 'flow',
      code: `{"title": "Render pipeline", "steps": ["Detect code block", "Wait for stream end", {"loop": "For each widget", "items": ["Build template", "Apply theme", "Inject shim + CSP"]}, "Mount iframe"]}`
    },
    {
      name: '11. Metrics',
      lang: 'metrics',
      code: `{"kpis": [{"label": "Tests", "value": "48", "sub": "all passing"}, {"label": "Formats", "value": "11"}], "bars": [{"label": "Coverage", "value": 72, "max": 100, "color": "#34d399"}, {"label": "Lint", "value": 100, "max": 100}]}`
    },
    {
      name: '12. Mermaid Diagram',
      lang: 'mermaid',
      code: `graph TD
  A[Gemini response] --> B{Code block?}
  B -->|yes| C[Sandbox widget]
  B -->|no| D[Leave as is]`
    },
    {
      name: '13. SVG with an embedded script (must be blocked)',
      lang: 'svg',
      code: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 60"><rect width="200" height="60" rx="10" fill="#161622" stroke="#8b5cf6"/><text x="100" y="36" fill="#ececf1" text-anchor="middle" font-size="16">SVG widget</text><script>document.title = 'SVG-SCRIPT-RAN';</script></svg>`
    },
    {
      name: '14. Math Function & Integral Plot',
      lang: 'plot',
      code: `{"title":"Damped Oscillation","functions":[{"expr":"sin(a*x)*exp(-0.2*x)","label":"f(x)"}],"params":[{"name":"a","label":"Frequency a","min":1,"max":6,"step":0.2,"value":2.4}],"xRange":[0,10],"derivative":true,"integral":[0,3.14]}`
    },
    {
      name: '15. Algorithm Trace',
      lang: 'trace',
      code: `{"title":"Binary Search","complexity":"O(log n) time · O(1) space","code":["while l <= r:","  mid = (l + r) // 2","  if arr[mid] == target: return mid"],"steps":[{"line":0,"array":[2,5,8,12,16],"pointers":{"l":0,"r":4},"vars":{"target":12},"note":"Initialize bounds"},{"line":1,"array":[2,5,8,12,16],"highlights":[2],"pointers":{"l":0,"mid":2,"r":4},"vars":{"mid":2,"val":8},"note":"8 < 12, search right half"},{"line":2,"array":[2,5,8,12,16],"highlights":[3],"pointers":{"l":3,"mid":3,"r":4},"vars":{"mid":3,"val":12},"note":"Found target at index 3"}]}`
    },
    {
      name: '16. Travel Itinerary',
      lang: 'travel',
      code: `{"title":"7 Days in Japan","destination":"Tokyo & Kyoto","duration":"3 days preview","budget":"~€1,900","days":[{"day":1,"title":"Arrival & Shinjuku","items":[{"time":"14:00","title":"Narita Express to Shinjuku","type":"transport","location":"Shinjuku Station","cost":"¥3,250","note":"Pick up IC card at terminal"},{"time":"19:30","title":"Omoide Yokocho dinner","type":"food","location":"Shinjuku","cost":"¥2,500"}]},{"day":2,"title":"Old Tokyo & Shibuya","items":[{"time":"09:00","title":"Senso-ji Temple","type":"sight","location":"Asakusa","cost":"Free"},{"time":"17:30","title":"Shibuya Sky sunset","type":"activity","location":"Shibuya","cost":"¥2,200"}]}],"checklist":["Passport","eSIM","IC Card (Suica)"]}`
    },
    {
      name: '17. Interactive Recipe Card',
      lang: 'recipe',
      code: `{"title":"Pasta alla Carbonara","subtitle":"Traditional Roman style","servings":4,"prepTime":"10 min","cookTime":"15 min","difficulty":"Medium","ingredients":[{"name":"Rigatoni","amount":360,"unit":"g"},{"name":"Guanciale","amount":150,"unit":"g","note":"cut into strips"},{"name":"Pecorino Romano DOP","amount":100,"unit":"g","note":"finely grated"},"4 egg yolks"],"steps":[{"title":"Render guanciale","text":"Crisp guanciale in a cold pan over medium-low heat.","timerSec":480},{"title":"Boil pasta","text":"Cook rigatoni in lightly salted boiling water until al dente.","timerSec":600},{"title":"Emulsify","text":"Toss pasta with guanciale off heat, then stir in egg-pecorino cream and pasta water."}],"tips":["Never scramble eggs on direct flame; use warm pasta water."]}`
    },
    {
      name: '18. Relational Schema (ER Diagram)',
      lang: 'schema',
      code: `{"title":"Clinic Booking Model","focus":"appointments","tables":[{"id":"patients","name":"patients","tag":"REQ","fields":[{"name":"id","key":"PK"},{"name":"full_name"}]},{"id":"doctors","name":"doctors","tag":"REQ","fields":[{"name":"id","key":"PK"},{"name":"specialty"}]},{"id":"appointments","name":"appointments","tag":"REQ","fields":[{"name":"id","key":"PK"},{"name":"patient_id","key":"FK"},{"name":"doctor_id","key":"FK"},{"name":"scheduled_at"}]}],"links":[{"from":"patients.id","to":"appointments.patient_id","label":"1:N"},{"from":"doctors.id","to":"appointments.doctor_id","label":"1:N"}]}`
    },
    {
      name: '20. Visual app from ready-made parts (giu scene, play)',
      lang: 'html',
      code: `<!-- gemini-ui -->
<script>
giu.app({title:"Free fall", inputs:[{id:"h",label:"Height",min:1,max:50,step:1,value:20,unit:"m"},{id:"g",label:"Planet",type:"select",options:[{value:9.81,label:"Earth"},{value:1.62,label:"Moon"}]}],
  play:{id:"t",from:0,to:5,unit:"s"},
  compute(v){ const y=Math.max(0, v.h-v.g*v.t**2/2);
    return {kpis:[{label:"Height",value:y,sub:"m",color:"green"}],
            scene:{up:true, shapes:[{ground:0},{circle:[0,y,1],color:"amber",label:"m"},{arrow:[0,y,0,y-v.g/2],label:"g",color:"red"}]},
            note:"No air drag."}; }});
</script>`
    },
    {
      name: '19. HTML combined with standard elements (giu kit)',
      lang: 'html',
      code: `<!-- gemini-ui -->
<p style="color:#9ca3af">Custom text above the standard elements.</p>
<script>
giu.app({
  title: 'Rent or buy',
  inputs: [
    { id: 'price', label: 'Home price', min: 80000, max: 400000, step: 5000, value: 190000, unit: '€' },
    { id: 'rent', label: 'Monthly rent', min: 300, max: 2000, step: 10, value: 850, unit: '€' },
    { id: 'down', label: 'Down payment', min: 5, max: 60, step: 1, value: 20, unit: '%' },
    { id: 'rate', label: 'Mortgage rate', min: 0.5, max: 8, step: 0.1, value: 3.4, unit: '%' },
    { id: 'growth', label: 'Home growth', min: -2, max: 6, step: 0.1, value: 2, unit: '%' },
    { id: 'invest', label: 'Investment return', min: 0, max: 10, step: 0.1, value: 4.5, unit: '%' }
  ],
  compute(v) {
    const n = 300, r = v.rate / 1200, loan = v.price * (1 - v.down / 100);
    const pay = loan * r / (1 - Math.pow(1 + r, -n));
    let bal = loan, home = v.price, rentPot = v.price * (v.down / 100 + 0.04), buyPot = 0;
    const labels = [0], buy = [home * 0.97 - bal], rent = [rentPot];
    for (let y = 1; y <= 25; y++) {
      for (let m = 0; m < 12; m++) bal -= pay - bal * r;
      const diff = pay * 12 + home * 0.012 - v.rent * 12 * Math.pow(1.02, y - 1), g = 1 + v.invest / 100;
      rentPot = rentPot * g + Math.max(diff, 0);
      buyPot = buyPot * g + Math.max(-diff, 0);
      home *= 1 + v.growth / 100;
      labels.push(y); buy.push(home * 0.97 - bal + buyPot); rent.push(rentPot);
    }
    const even = buy.findIndex((b, i) => b >= rent[i]);
    const eur = (x) => '€' + Math.round(x).toLocaleString('en-US');
    return {
      kpis: [
        { label: 'Monthly mortgage', value: eur(pay), sub: 'vs ' + eur(v.rent) + ' rent' },
        { label: 'Break-even', value: even < 0 ? 'Never' : 'Year ' + even, color: even < 0 ? 'red' : 'green' },
        { label: 'Advantage at year 10', value: eur(buy[10] - rent[10]), color: buy[10] >= rent[10] ? 'green' : 'purple' }
      ],
      chart: { type: 'line', title: 'Net worth', labels, datasets: [{ label: 'Buy (€)', data: buy }, { label: 'Rent (€)', data: rent }], marker: 10 },
      note: 'Assumes 4% closing costs, 3% selling costs, 1.2% yearly upkeep and 2% rent growth.'
    };
  }
});
</script>`
    }
  ];

  root.GEMINI_TEST_PAYLOADS = TEST_PAYLOADS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
