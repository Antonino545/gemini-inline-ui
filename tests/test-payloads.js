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
      code: `{"title":"7 Days in Japan","destination":"Tokyo & Kyoto","duration":"3 days preview","budget":"~€1,900","days":[{"day":1,"title":"Arrival & Shinjuku","items":[{"time":"14:00","title":"Narita Express to Shinjuku","type":"transport","location":"Shinjuku Station","cost":"¥3,250","note":"Pick up IC card at terminal"},{"time":"19:30","title":"Omoide Yokocho dinner","type":"food","location":"Shinjuku","cost":"¥2,500"}]},{"day":2,"title":"Old Tokyo & Shibuya","items":[{"time":"09:00","title":"Senso-ji Temple","type":"sight","location":"Asakusa","cost":"Free","lat":35.7148,"lng":139.7967,"photo":"Senso-ji"},{"time":"17:30","title":"Shibuya Sky sunset","type":"activity","location":"Shibuya","cost":"¥2,200","lat":35.6585,"lng":139.7022}]}],"checklist":["Passport","eSIM","IC Card (Suica)"]}`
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
    },
    {
      name: '21. Composable tool: split a bill (ui)',
      lang: 'ui',
      code: `{"title":"Split the bill","state":{"tip":10,"name":"","people":[{"name":"Anna","paid":42},{"name":"Luca","paid":0},{"name":"Sara","paid":18}]},
"computed":{"total":"sum(people, p => p.paid) * (1 + tip / 100)","share":"total / count(people)"},
"ui":[
 {"type":"kpis","items":[{"label":"Total with tip","value":"{format(total, '€')}"},{"label":"Each pays","value":"{format(share, '€')}","color":"green"}]},
 {"type":"slider","label":"Tip","bind":"tip","min":0,"max":30,"unit":"%"},
 {"type":"table","columns":["Person","Paid (€)","Balance",""],"rows":[{"each":"people","as":"p","row":["{p.name}",{"type":"number","bind":"p.paid","min":0},{"type":"badge","text":"{p.paid * (1 + tip / 100) >= share ? 'gets' : 'owes'} {format(abs(p.paid * (1 + tip / 100) - share), '€')}","color":"{p.paid * (1 + tip / 100) >= share ? 'green' : 'red'}"},{"type":"button","label":"✕","title":"Remove","style":"plain","do":"people = removeAt(people, i)"}]}]},
 {"type":"row","items":[{"type":"input","bind":"name","placeholder":"Add a person","submit":"people = append(people, {name, paid: 0}); name = ''"},{"type":"button","label":"Add","style":"primary","disabled":"!name","do":"people = append(people, {name, paid: 0}); name = ''"}]},
 {"type":"chart","kind":"bar","title":"Who paid","data":"{people}","x":"name","y":"paid","unit":"€"},
 {"type":"row","items":[{"type":"button","label":"Copy summary","do":"copy(people.map(p => p.name + ' paid ' + format(p.paid, '€')).join(', '))"},{"type":"button","label":"Ask how to settle","do":"ask('How do we settle this with the fewest transfers? ' + people.map(p => p.name + ': ' + p.paid).join(', '))"},{"type":"button","label":"Reset","style":"plain","do":"reset()"}]}
]}`
    },
    {
      name: '22. Composable day plan with map and photos (ui)',
      lang: 'ui',
      code: `{"title":"A day in Rome","state":{"done":[],"stops":[
{"id":"col","name":"Colosseum","time":"09:00","lat":41.8902,"lng":12.4922,"kind":"Sight","min":120},
{"id":"for","name":"Roman Forum","time":"11:15","lat":41.8925,"lng":12.4853,"kind":"Sight","min":90},
{"id":"ros","name":"Lunch at Roscioli","time":"13:15","lat":41.8940,"lng":12.4742,"kind":"Food","min":75},
{"id":"pan","name":"Pantheon","photo":"Pantheon, Rome","time":"15:00","lat":41.8986,"lng":12.4769,"kind":"Sight","min":45},
{"id":"tre","name":"Trevi Fountain","time":"16:00","lat":41.9009,"lng":12.4833,"kind":"Sight","min":30}]},
"ui":[
 {"type":"map","markers":[{"each":"stops","as":"s","label":"{s.name}","note":"{s.time} · {duration(s.min)}","category":"{s.kind}","lat":"{s.lat}","lng":"{s.lng}"}],"route":true},
 {"type":"meter","label":"Visited","value":"{count(done)}","max":"{count(stops)}"},
 {"type":"carousel","items":[{"each":"filter(stops, x => x.kind == 'Sight')","as":"s","type":"card","title":"{s.name}","items":[{"type":"photo","query":"{s.photo || s.name}"},{"type":"toggle","label":"Visited at {s.time}","bind":"done","value":"{s.id}"}]}]},
 {"type":"celebrate","if":"count(done) == 4"},
 {"type":"tabs","tabs":[{"label":"Tips","items":["Book the **Colosseum** online.","The angle of the dome is $\\\\frac{1}{2}$ of a sphere."]},{"label":"Breaks","items":[{"type":"timer","label":"Rest","minutes":15}]}]}
]}`
    },
    {
      name: '23. Composable parts: form, icons, drawing, page (ui)',
      lang: 'ui',
      code: `{"title":"Garden planner","state":{"plants":[{"name":"Basil","n":3}],"name":"","mail":"","n":2,"light":60,"hits":0,"left":0,"plan":"small"},
"ui":[
 {"type":"text","text":"## How it works\\n1. Add a plant\\n2. Set the light\\n\\n| Plant | Water |\\n|---|---|\\n| Basil | daily |"},
 {"type":"row","items":[{"type":"badge","icon":"sprout","text":"{sum(plants, p => p.n)} plants","color":"green"},{"type":"popover","label":"Why light?","items":["Basil needs **6 hours** of sun."]},{"type":"icon","name":"sun","color":"amber"}]},
 {"type":"form","title":"New plant","submit":"Add plant","do":"plants = append(plants, {name, n}); name = ''","items":[{"type":"input","label":"Name","bind":"name","required":true},{"type":"input","label":"How many","bind":"n","min":1,"max":9},{"type":"input","label":"Email","kind":"email","bind":"mail"}]},
 {"type":"list","icon":"leaf","items":[{"each":"plants","as":"p","type":"text","text":"{p.name} x{p.n}"},"Water in the morning"]},
 {"type":"segmented","label":"Plan","bind":"plan","options":[{"value":"small","label":"Balcony","description":"Up to 6 pots"},{"value":"big","label":"Garden","description":"Beds and paths"}]},
 {"type":"slider","label":"Light","bind":"light","unit":"%"},
 {"type":"svg","label":"Plants in the light","width":320,"height":120,"shapes":[{"type":"rect","x":0,"y":0,"width":320,"height":120,"fill":"#fbbf24","opacity":"{light / 200}"},{"each":"range(1, sum(plants, p => p.n))","as":"k","type":"circle","cx":"{k * 36}","cy":80,"r":12,"fill":"green"},{"type":"line","x1":0,"y1":100,"x2":320,"y2":100},{"type":"text","x":160,"y":24,"anchor":"middle","text":"{light}% light"}]},
 {"type":"html","label":"Click game","height":70,"bind":"hits","data":{"light":"{light}"},"code":"<button id=b>Water</button> <span id=s></span><script>let n=0;const show=()=>s.textContent=n+' drops at '+window.data.light+'%';addEventListener('data',show);b.addEventListener('click',()=>{n++;show();send(n)});show()</script>"},
 {"type":"text","text":"Drops counted by the tool: {hits}"},
 {"type":"timer","label":"Soak","minutes":1,"bind":"left"},
 {"type":"video","title":"But what is a neural network?","url":"https://www.youtube.com/watch?v=aircAruvnKk"},
 {"type":"code","code":"water(basil)"}
]}`
    },
    {
      name: '24. Chess lesson (ui)',
      lang: 'ui',
      code: `{"title":"Italian Game","state":{"moves":[],"game":["e4","e5"]},
"ui":[{"type":"tabs","tabs":[
 {"label":"Learn","items":[{"type":"chess","bind":"moves","mode":"line","side":"white","line":["e4","e5","Nf3","Nc6","Bc4","Bc5"]},{"type":"movelist","moves":"moves"}]},
 {"label":"Play","items":[{"type":"chess","bind":"game","mode":"computer","side":"white","level":"easy","arrows":["{bestMove(game)}"]},{"type":"evalbar","moves":"game"},{"type":"chesssummary","moves":"game"}]}]}]}`
    },
    {
      name: '25. Mistakes Gemini makes (ui)',
      lang: 'ui',
      code: `{"title":"Broken","state":{"a":2},"ui":[{"type":"text","text":"Total {magic(a)} and {ghost}"},{"type":"hologram","text":"hi"}]}`
    },
    {
      name: '26. Figure: nested loops (ui)',
      lang: 'ui',
      code: `{"ui":[{"type":"flow","items":[{"title":"\`max_rides\`","text":"How many trains may I use?","color":"blue"},{"title":"\`runs\`","text":"One train at a time","color":"green"},{"title":"\`legs\`","text":"One stretch at a time","color":"orange"},{"title":"\`update_station_limits()\`","text":"Update the limits of the station"}]}]}`
    },
    {
      name: '27. Figure: before and after grouping (ui)',
      lang: 'ui',
      code: `{"ui":[{"type":"title","text":"Before: by train","size":"small"},{"type":"lanes","rows":[{"label":"Train A","color":"blue","items":["A1","A2","A3"]},{"label":"Train B","color":"green","items":["B1","B2"]},{"label":"Train C","color":"orange","items":["C1"]}]},{"type":"divider"},{"type":"title","text":"After: by position","size":"small"},{"type":"grid","columns":3,"items":[{"type":"box","title":"Group 1","text":"A1 · B1 · C1","color":"blue"},{"type":"box","title":"Group 2","text":"A2 · B2","color":"blue"},{"type":"box","title":"Group 3","text":"A3","color":"blue"}]}]}`
    },
    {
      name: '28. Figure: working backwards (ui)',
      lang: 'ui',
      code: `{"title":"From the last leg to the first","ui":[{"type":"flow","direction":"left","items":[{"text":"A1","color":"blue"},{"text":"A2","color":"blue"},{"text":"A3","color":"green"}]},{"type":"steps","items":[{"title":"A3 – last leg","badge":"Start here","text":"Cost, time and reliability to the destination."},{"title":"A2 – the leg before","text":"Adds its own value to the one of A3."},{"title":"A1 – first leg","text":"Adds its own value to the one of A2."}]}]}`
    },
    {
      name: '29. Figure: branches and a result (ui)',
      lang: 'ui',
      code: `{"ui":[{"type":"flow","items":[{"title":"Torino","text":"Departure station","color":"blue"},{"type":"grid","columns":3,"items":[{"type":"box","title":"Train A","value":"€30"},{"type":"box","title":"Train B","value":"€20","color":"green"},{"type":"box","title":"Train C","value":"€25"}]},{"title":"\`reduceat()\`","value":"€20","note":"Lowest cost of the departures","color":"green"}]}]}`
    },
    {
      name: '30. Figure: a network step by step (ui)',
      lang: 'ui',
      code: `{"ui":[{"type":"network","nodes":[{"id":"A","x":0,"y":50},{"id":"B","x":33,"y":0},{"id":"C","x":33,"y":100},{"id":"D","x":67,"y":0},{"id":"E","x":67,"y":100},{"id":"F","x":100,"y":50}],"edges":[["A","B",4],["A","C",2],["B","C",1],["B","D",5],["C","D",8],["C","E",10],["D","E",2],["D","F",6],["E","F",3]],"steps":[{"title":"Start from A","text":"A costs 0, the others are unknown.","active":["A"],"values":{"A":0,"B":"∞","C":"∞","D":"∞","E":"∞","F":"∞"}},{"title":"C is the closest","text":"Through C, B costs 3 instead of 4.","active":["C"],"done":["A"],"values":{"A":0,"B":3,"C":2,"D":10,"E":12,"F":"∞"}},{"title":"The best path","text":"A → C → B → D → E → F costs 13.","path":["A","C","B","D","E","F"],"values":{"A":0,"B":3,"C":2,"D":8,"E":10,"F":13}}]}]}`
    },
    {
      name: '31. Figure: options side by side (ui)',
      lang: 'ui',
      code: `{"ui":[{"type":"grid","columns":2,"items":[{"type":"card","title":"Heat pump","badge":"Best in mild climates","color":"green","photo":"Heat pump","items":[{"type":"list","items":["Uses electricity","3–4 kWh of heat per kWh","Also cools"]}]},{"type":"card","title":"Gas boiler","badge":"Cheaper to install","badgeColor":"gray","photo":"Boiler","items":[{"type":"list","items":["Uses gas","Works with any radiator"]}]}]},{"type":"result","text":"In a mild climate the heat pump wins."}]}`
    },
    {
      name: '32. Figure: a list with pictures and a big number (ui)',
      lang: 'ui',
      code: `{"ui":[{"type":"list","items":[{"title":"1. Intake","photo":"Poppet valve","items":["The piston goes down","The intake valve opens"],"badge":"Air and fuel come in"},{"title":"2. Compression","photo":"Piston","items":["The piston goes up","Both valves are closed"],"badge":"The mixture is squeezed","color":"amber"}]},{"type":"card","title":"Crankshaft rotation","value":"2 turns","color":"green","items":[{"type":"table","columns":["Phase","Rotation"],"rows":[["Intake","180°"],["Compression","180°"],["Power","180°"],["Exhaust","180°"]]},{"type":"note","text":"One full cycle is 720°."}]}]}`
    },
    {
      name: '33. Figure: a directed network, path given as edges (ui)',
      lang: 'ui',
      code: `{"ui":[{"type":"network","directed":true,"nodes":[{"id":"R","label":"Resolver","x":0,"y":50},{"id":"Root","x":100,"y":0},{"id":"Auth","label":"Server","x":100,"y":100}],"edges":[["R","Root",1],["R","Auth",2]],"steps":[{"title":"The answer","text":"The server returns the address.","active":["Auth"],"done":["R"],"path":[["R","Auth"]],"values":{"Auth":"93.184.216.34"}}]}]}`
    },
    {
      name: '34. Architecture in layers (ui)',
      lang: 'ui',
      code: `{"ui":[{"type":"layers","items":[{"title":"Client devices","text":"TV · Smartphone · Browser"},{"title":"API gateway / load balancer","text":"Routing and request distribution"},{"items":[{"title":"User service","text":"Profiles and accounts"},{"title":"Recommendation","text":"Personalised content"},{"title":"Catalogue","text":"Films and metadata"},{"title":"History","text":"Viewing activity"}]},{"boxed":true,"items":[{"title":"Databases","text":"Persistent information"},{"title":"Cache","text":"Frequently accessed data"}]},{"type":"divider"},{"title":"Open Connect CDN","text":"Video delivery from geographically distributed servers"}]}]}`
    },
    {
      name: '35. Questions with a button (ui)',
      lang: 'ui',
      code: `{"title":"Qual è la tua situazione?","state":{"impianto":"Termosifoni","isolamento":"Buono (cappotto)","clima":"Freddo (es. Nord)","fv":"No"},"ui":[{"type":"segmented","label":"Tipo di impianto","bind":"impianto","options":["Pavimento / fan coil","Termosifoni"]},{"type":"segmented","label":"Isolamento casa","bind":"isolamento","options":["Buono (cappotto)","Medio / scarso"]},{"type":"segmented","label":"Clima invernale","bind":"clima","options":["Mite","Freddo (es. Nord)"]},{"type":"segmented","label":"Fotovoltaico presente?","bind":"fv","options":["Sì","No"]},{"type":"button","label":"Dimmi cosa conviene","style":"primary","do":"ask('Cosa conviene con ' + impianto + ', isolamento ' + isolamento + ', clima ' + clima + '?')"}]}`
    },
    {
      name: '36. Shopping quantities (ui)',
      lang: 'ui',
      code: `{"title":"How much should you buy?","state":{"people":5},"ui":[{"type":"card","items":[{"type":"stepper","label":"People","bind":"people","min":1,"max":20},{"type":"rows","title":"Your shopping quantities","items":[{"label":"Bone-in leg of lamb","value":"{format(people * 0.4)} kg"},{"label":"Potatoes","value":"{people * 300} g"},{"label":"Carrots","value":"{ceil(people * 1.5)}"},{"label":"Apples for crumble","value":"{people - 1}"}],"copy":"Copy shopping list"}]}]}`
    },
    {
      name: '37. Cooking checklist (ui)',
      lang: 'ui',
      code: `{"ui":[{"type":"checklist","title":"Cooking checklist","items":[{"time":"Saturday","title":"Prep ahead","text":"Make the crumble, prepare the marinade and set the table."},{"time":"12:30","title":"Prepare the lamb","text":"Season with garlic, rosemary, lemon and olive oil."},{"time":"13:30","title":"Start roasting","text":"Use a meat thermometer rather than relying on timing."},{"time":"17:00","title":"Dinner!","text":"Reheat the crumble while everyone finishes."}]}]}`
    },
    {
      name: '38. Savings: a total split in two (ui)',
      lang: 'ui',
      code: `{"title":"Savings over time","state":{"monthly":500,"years":30,"rate":5},"computed":{"put":"monthly * 12 * years","total":"monthly * ((1 + rate / 1200) ** (years * 12) - 1) / (rate / 1200)"},"ui":[{"type":"card","items":[{"type":"split","value":"{format(total, '€')}","text":"Balance after {years} years","items":[{"label":"Your deposits","value":"{put}","show":"{format(put, '€')}","color":"blue"},{"label":"Growth","value":"{total - put}","show":"{format(total - put, '€')}","color":"green"}]},{"type":"slider","label":"Monthly deposit","bind":"monthly","min":50,"max":1000,"step":50,"unit":"€"},{"type":"slider","label":"Years","bind":"years","min":5,"max":45},{"type":"slider","label":"Yearly return","bind":"rate","min":1,"max":12,"step":0.5,"unit":"%"}]}]}`
    },
    {
      name: '39. Options compared (ui)',
      lang: 'ui',
      code: `{"ui":[{"type":"compare","items":[{"title":"Heat pump","badge":"Best in mild climates","best":true,"photo":"Air source heat pump","pros":["Low running costs","Cools in summer"],"cons":["Higher price to buy"],"value":"About 900 € a year"},{"title":"Condensing boiler","photo":"Condensing boiler","pros":["Cheap to install","Works with old radiators"],"cons":["Burns gas"],"value":"About 1,400 € a year"}]}]}`
    },
    {
      name: '40. Hero photos and trip days (ui)',
      lang: 'ui',
      code: `{"ui":[{"type":"mosaic","photos":["Cannon Beach, Oregon","Mount Rainier","Hoh Rainforest"],"tags":["10 days","Road trip","Nature + cities"]},{"type":"list","items":[{"title":"Day 1: Arrive in Portland","photo":"Portland Japanese Garden","text":"Powell's Books, Washington Park and the food carts."},{"title":"Day 2: Columbia River Gorge","photo":"Multnomah Falls","text":"Chase waterfalls, then lunch in Hood River."}]}]}`
    },
    {
      name: '41. Parts of a bicycle (ui)',
      lang: 'ui',
      code: `{"ui":[{"type":"explore","title":"7-speed bicycle","width":400,"height":200,"text":"The frame carries the rider; the drivetrain turns effort into motion.","parts":[{"name":"Frame","text":"Two triangles of tubes hold every other part.","move":[0,-24],"shapes":[{"type":"path","d":"M120 140 L170 70 L250 70 L200 140 Z M170 70 L200 140"}]},{"name":"Wheels","text":"Spokes under tension carry the load.","shapes":[{"type":"circle","cx":110,"cy":140,"r":38},{"type":"circle","cx":290,"cy":140,"r":38}]},{"name":"Drivetrain","text":"Seven gears change how hard each turn is.","move":[0,30],"shapes":[{"type":"circle","cx":200,"cy":140,"r":12},{"type":"line","x1":120,"y1":134,"x2":200,"y2":128}]},{"name":"Cockpit","text":"Bars and stem steer the front wheel.","move":[24,-20],"shapes":[{"type":"path","d":"M250 70 L245 50 L268 46 M250 70 L290 140"}]}]}]}`
    }
  ];

  root.GEMINI_TEST_PAYLOADS = TEST_PAYLOADS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
