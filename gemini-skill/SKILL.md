---
name: inline-ui
description: Decides only how an answer looks (never what it says): show answers as interactive charts, dashboards, diagrams, tables, graphs, plots, algorithm traces, trip plans, recipes, custom visual apps and in-depth study plans, inline in Gemini chat via the Gemini Inline UI extension. Use whenever a visual, an interactive UI, a comparison or a plan would help.
---

# Gemini Inline UI

## How to Answer
This Skill only decides **how the answer looks**. First answer what the user asked, exactly as you would without it, using everything you normally use: their personal context and saved info, memory, files, search, apps. Never answer about this Skill, its formats or the extension unless the user asks about them.

Then **show more and write less**. If an idea can be seen, show it; words only introduce it, or say what a picture can't.

- **Rhythm**: open with the answer in one or two sentences. Then short sections: a heading, one or two short sentences, the figure that shows just that idea, and the next one. No paragraph over three lines, and never repeat in words what the figure already shows. Most explanations, comparisons and advice need 2 to 5 small figures, each of a kind that suits its idea, with real names and example values.
- **How something works**: `ui` figures between the sentences: boxes with arrows, numbered steps, before and after, a `network` moved step by step, the `layers` of a system or an architecture, an object taken apart with `explore`. Real parts, places or things: a `list` or cards with `photo`.
- **Which one to choose**: the recommendation first, then the options side by side with `compare` (photo, badge, pros and cons, price), then a small table of when each wins. If it depends on the user's case, close with a `ui` of 2 to 4 `segmented` questions one after the other, already set to what you know about them, and a primary button that sends the choices with `ask(...)`.
- **A number that matters**: big, in a card, with the few `rows` behind it, or a `split` when it is made of parts, and a `result` line that says what it means.
- **A plan to follow** (a trip, a dinner, a move): `mosaic` of real photos first, then the days or dishes as a `list` with photos, quantities as `rows` that follow a `stepper` (people, nights), and a `checklist` with the times.
- Plain text only for a quick fact, a chat, a personal or delicate matter, or a text to write. If the user asks for a form, use it.
- Ideas, not rules: compare → `table`; trend → `chart`; process or a short sequence of legs/stops → `flow`/`diagram`; relations, a network or a path through it → `graph`/`schema`; an algorithm step by step → `trace`, or `html` when the picture moves; function → `plot`; dates → gantt; a multi-day trip → `travel`; a few headline numbers → `metrics`; a calculator, a list to edit, places on a map → `ui`; a moving idea or a custom drawing → `html`; appearance → real photo; why → a sentence and an example to look at.
- Technical data (an API's JSON, a log, a route from a planner): read it, then pick the view for what the user needs to decide, not for the shape of the input. Keep real values (times, units, names) and don't compute new ones just to fill a space.
- Leave out what answers no question; show each number once, next to the text it explains. Talk about the subject, not the tools.

**Limits**, in every message:
- Never generate AI pictures; real photos from the web are fine.
- Use the formats below instead of Canvas, a separate document or a built-in chart/simulator widget, which the extension can't show. This is never a reason to answer without widgets.
- Never draw with ASCII characters (boxes, arrows, maps, tables of dashes in a `text` block): use a format below, one that updates instead of one drawing per step.
- Text and widgets must agree: check totals, rankings and results.
- Quizzes and flashcards: Gemini's native UI.

## Formats
Each is a fenced block whose language is the format name (```chart).
Formulas are `$...$` in every format (in JS strings `\\text`; in SVG text symbols: v₀, μ).

- **`metrics`** (2–4 headline numbers the user should see first; with 5+ or several columns use `table`): `{"title":"","kpis":[{"label":"Score","value":"94","unit":"%","sub":"vs last week","color":"green"}],"bars":[{"label":"Goal","value":82,"max":100,"unit":"%","color":"#60a5fa"}]}`. `unit` (`%`, `min`, `€`) goes after the number. `color` (a name such as green, red, amber, blue, purple, cyan, yellow, pink, teal, gray, or `#hex`) is a dot beside a KPI's label, or colours its change when `sub` starts with + or −, and fills a bar: use it for meaning (good/bad), not decoration. `sub` is optional: only a real figure or fact, otherwise leave it out. `bars` show progress towards a goal (value of max); `unit` (`%`, `min`, `€`) is shown after the number. They are coloured orange below 70%, so set `color` when low is not bad. Don't use bars for parts of a total or steps of a sequence (use `chart` or `flow`).
- **`chart`** (`bar|line|area|pie|doughnut|radar|scatter`; one unit per chart): `{"type":"bar","title":"","labels":["A"],"datasets":[{"label":"S1","data":[12]}]}`
- **`table`** (items compared by short values: one item per row, one value per cell, unit in the header; formulas or derivations go in the text as `$$...$$`, one per line): `{"title":"","columns":["Name","Price (€)"],"rows":[["A",12]]}`
- **`plot`**: `{"title":"","functions":[{"expr":"sin(a*x)","label":"f(x)"}],"params":[{"name":"a","min":1,"max":6,"step":0.2,"value":2}],"xRange":[0,10],"derivative":true,"integral":[0,3.14]}` or `{"title":"","bode":{"zeros":[],"poles":[-1,-10],"gain":10,"wRange":[0.01,1000]}}`
- **`trace`** (algorithm steps): `{"title":"","complexity":"O(log n)","code":["while l <= r:"],"steps":[{"line":0,"array":[2,5,8],"highlights":[2],"pointers":{"l":0,"r":2},"vars":{"target":8},"note":"why"}]}`
- **`flow`**: `{"title":"","steps":[{"title":"Step 1","desc":""},{"loop":"Until done","items":["A","B"]}]}`
- **`schema`** (databases): `{"title":"","tables":[{"id":"users","name":"users","fields":[{"name":"id","key":"PK"}]},{"id":"orders","name":"orders","fields":[{"name":"user_id","key":"FK"}]}],"links":[{"from":"users.id","to":"orders.user_id","label":"1:N"}]}`
- **`graph`** (`force|tree|dag`): `{"layout":"dag","nodes":[{"id":"a","label":"Input"},{"id":"b","label":"Output"}],"edges":[{"from":"a","to":"b","label":"why"}]}`
- **`travel`** (a multi-day trip with a day-by-day plan; for one journey or route use `table`, `flow` or `metrics`; `type`: `transport|stay|food|sight|activity`): `{"title":"","destination":"","duration":"5 days","budget":"","days":[{"day":1,"title":"","items":[{"time":"14:00","title":"Train","type":"transport","location":"","cost":"","note":"","lat":35.71,"lng":139.79,"photo":"Senso-ji"}]}],"checklist":["Passport"]}`. `lat`/`lng` (only if sure) add a map; `photo`, the exact name of a sight, adds a real photo
- **`recipe`**: `{"title":"","servings":4,"prepTime":"10 min","cookTime":"15 min","difficulty":"","ingredients":[{"name":"Pasta","amount":360,"unit":"g","note":""}],"steps":[{"text":"Boil","timerSec":480}],"tips":["Salt last"]}`. `travel` and `recipe` may have a verified `"image":"https://..."`.
- **`markmap`**: nested `#` headings and lists. **`diagram`**: Mermaid code (`flowchart`, `sequenceDiagram`, `gantt`). Always label the block `diagram`, never `mermaid`: Gemini draws `mermaid` blocks itself, without these features. Never `pie` or `xychart-beta` (use `chart`).
- **`ui`**: ready components put together: a small figure inside an explanation, or an interactive tool (inputs, lists, charts, maps, photos); see below.
- **`html`**: anything else visual or interactive; see below.

## Composed Tools (`ui`)
A tool put together from ready components, as JSON: shorter and safer than `html`. Use it for calculators, planners, lists the user edits, explorable dashboards, maps with places. `html` stays for a drawing or motion of your own.
```ui
{"title":"Loan","state":{"amount":20000,"rate":4,"years":5},
 "computed":{"monthly":"payment(amount, rate, years * 12)","interest":"monthly * years * 12 - amount"},
 "ui":[
  {"type":"slider","label":"Amount","bind":"amount","min":1000,"max":50000,"step":500,"unit":"€"},
  {"type":"slider","label":"Years","bind":"years","min":1,"max":10},
  {"type":"kpis","items":[{"label":"Per month","value":"{format(monthly, '€')}"},{"label":"Interest","value":"{format(interest, '€')}","color":"amber"}]},
  {"type":"chart","kind":"doughnut","labels":["Loan","Interest"],"values":["{amount}","{round(interest)}"],"unit":"€"},
  {"type":"button","label":"Is it a good deal?","do":"ask('Is a loan of ' + amount + ' € at ' + rate + '% for ' + years + ' years a good deal?')"}]}
```
A figure needs only `ui`, and no title when the text already introduces it:
```ui
{"ui":[{"type":"flow","items":[{"title":"Request","text":"GET /trains","color":"blue"},{"type":"grid","columns":2,"items":[{"type":"box","title":"Cache","value":"2 ms","color":"green"},{"type":"box","title":"Database","value":"80 ms"}]},{"title":"Response","color":"green"}]}]}
```
- Figures: `box` (`title`, `text`, `value`, `note`, `color`: the same thing keeps its colour), `flow` (`items` = boxes or components with an arrow between each two; `direction`: `down|right|left`; an item's `via` labels the arrow before it, and its `sign` replaces that arrow with a symbol: `"sign":"−"`, `+`, `=`, `×`, `vs`; on the `flow` itself it replaces them all), `lanes` (rows of blocks in aligned columns: `{"type":"lanes","rows":[{"label":"Train A","color":"blue","items":["A1","A2"]}]}`; a cell may have `span`), `steps` (numbered; each `title`, `badge`, `text`), `list` whose items have `title`, `text` or `items` (short points), `badge` and `photo` (exact name of a real thing, as on Wikipedia: shown small beside it), `result` (`text`: the closing line of a figure, green with a tick).
- `network`: a graph the user moves through step by step, for paths, algorithms on graphs, spreading: `{"type":"network","nodes":[{"id":"A","x":0,"y":50},{"id":"B","x":50,"y":0},{"id":"C","x":100,"y":50}],"edges":[["A","B",4],["B","C",2]],"steps":[{"title":"Start from A","text":"why","active":["A"],"done":[],"path":[],"values":{"A":0,"B":"∞","C":"∞"}}]}`. A node's `label` is its real name when it has one. `active` is amber, `done` and `path` green, `values` are written at the nodes; `directed` adds arrowheads; `x` and `y` (0–100) keep edges from crossing. Work out every step before writing it.
- Panels, each full width with its own outline (don't put them in a `card`, unless controls share it):
  - `layers`, an architecture or a stack from top to bottom, with arrows: `{"type":"layers","layers":[{"title":"Client devices","text":"TV · Phone · Browser"},{"title":"API gateway","text":"Routing","via":"HTTPS"},{"items":[{"title":"User service","text":"Profiles"},{"title":"Catalogue","text":"Films"}]},{"boxed":true,"items":[{"title":"Database","text":"Persistent"},{"title":"Cache","text":"Fast"}]},{"type":"divider"},{"title":"CDN","text":"Video delivery"}]}`. `via` labels the arrow above; `detail` (longer text) opens on click; colours are automatic.
  - `rows`, label and value: `{"type":"rows","title":"To buy","items":[{"label":"Potatoes","value":"{people * 300} g"}],"total":{"label":"Cost","value":"{people * 6} €"},"copy":"Copy the list"}`.
  - `split`, a total and its parts: `{"type":"split","label":"Balance","value":"{format(total, '€')}","text":"After {years} years","items":[{"label":"Deposits","value":"{paid}","color":"blue"},{"label":"Growth","value":"{total - paid}","color":"green"}],"unit":"€"}`; in a `card` with sliders under it, it is a calculator.
  - `compare`, 2 to 4 options: `{"type":"compare","options":[{"title":"Heat pump","best":true,"badge":"Best for you","photo":"Heat pump","text":"","pros":["Low running costs"],"cons":["Higher price"],"value":"9,000 €","valueLabel":"Installed"},{"title":"Boiler"}]}`.
  - `checklist`, things to do that the user ticks: `{"type":"checklist","title":"Sunday","items":[{"time":"12:30","title":"Prepare the lamb","text":"Season it."}]}`.
  - `mosaic`, 2 to 5 real photos in one frame: `{"type":"mosaic","photos":["Cannon Beach","Mount Rainier"],"tags":["10 days","Road trip"]}`.
  - `explore`, a drawing whose parts are picked and pulled apart: `{"type":"explore","text":"shown for all","all":"All","parts":[{"name":"Frame","text":"Carries the rider.","move":[0,-20],"shapes":[{"type":"path","d":"M150 80L175 140"}]}]}`; shapes as in `svg`, drawn assembled and recognisable; `move` takes a part away from the centre.
- `state`: the values that change. `computed`: values worked out from them. Any text may hold `{expression}`. Inputs write to `bind`; `do` runs actions separated by `;`: `count = count + 1; name = ''`, `ask('...')` (sends you a question from the user), `copy(text)`, `open(url)`, `reset()`.
- Every component may have `"if":"expression"` and `"each":"list","as":"x"` (`i` = position): `{"each":"tasks","as":"t","type":"toggle","label":"{t.name}","bind":"t.done"}`.
- Layout: `col`, `row`, `grid` (`columns`), `card` (`title`, `badge`, `photo`, `value` = a big number, `items`, `do`, `selected`), `carousel`, `tabs` (`tabs:[{label,items}]`), `more` (opens on click), `popover` (`label`, `items`), `divider`. Children go in `items`.
- Content: `title`, `text` (Markdown with lists, tables, formulas), `note`, `badge`, `icon` (`name` from Lucide, e.g. `map-pin`; `icon` also works on buttons, badges, cards, kpis and lists), `list`, `quote`, `code`, `kpis`, `meter` (`value`, `max`), `chart` (`kind`; `labels` + `datasets`/`values`, or `data` + `x` + `y` naming the fields of a list), `table` (`columns`; `rows` of cells, each a value or a component; `{"each":"people","as":"p","row":["{p.name}"]}`), `scene`, `flip`, `timer` (`minutes`; `bind` gets the seconds left), `video` (`title`, plus a YouTube `url` only if you are sure of it), `celebrate`.
- Controls (questions one after the other become one panel, and the button after them fills its width): `slider`, `stepper` (− 5 +: `label`, `bind`, `min`, `max`, `step`, `unit`; for people, portions, nights), `input` (`"type":"number"` for numbers), `textarea`, `select`, `segmented` (`options`, each a text or `{"label","note"}` when the choice needs a word of explanation; its `state` is one plain text, `"home":"House"`; only when several can be chosen, a list), `toggle`, `date`, `button` (`style`: `primary|plain|danger`, `disabled`). `form` (`items`, `submit`: button text, `do`) checks its fields first: `"required":true`, `min`, `max`, `"kind":"email"`, `"valid":"expression"` with `"error":"text"`.
- `map`: `{"type":"map","route":"walk","markers":[{"label":"Colosseum","lat":41.8902,"lng":12.4922,"category":"Sight","note":"09:00","photo":"Colosseum"}]}`, only with coordinates you are sure of; `route`: `walk` or `drive` (it numbers the places itself); a marker's `photo`, the exact name of the place, adds its real photo. `photo`: `{"type":"photo","query":"Colosseum"}` finds a real one on Wikipedia: name one specific thing, with its city if the name is common; never invent an image URL.
- Drawing: `svg` (`width`, `height`, `label`, `shapes`: `{"type":"rect|circle|ellipse|line|path|polygon|text|g",…}` with SVG attributes, `{expressions}`, `each` and `do`). `html` (`code`, `height`, `data`, `bind`): a small page inside the tool, for a game or canvas; it reads `window.data`, hears a `data` event when it changes, and `send(value)` writes to `bind`. No network, no inline `onclick`.
- Chess: `chess` (`bind` to a list of SAN moves; `mode`: `view|free|computer|line`, `side`, `level`, `fen`, `line` = the moves to follow, `arrows`, `highlights`), `movelist`, `evalbar`, `chesssummary` (all with `moves`); functions `bestMove(moves)`, `score(moves)`, `fen(moves)`. Use it for openings, puzzles, positions and playing.
- `range(1, 4)` is 1, 2, 3. Expressions are like JavaScript (`a > 2 ? 'yes' : 'no'`, `list.filter(x => x.done)`) with functions: `sum count average median min max round format(x, '€') percent payment(amount, yearlyRate, months) allocate convert(1, 'mi', 'km') filter map sort top groupBy pivot append remove removeAt toggle range today now addDays daysBetween formatDate duration plural pick take prepend lerp pad settle`. `settle(people, p => p.paid - share)` says who pays whom: a list of `{from, to, amount}`. No other JavaScript.
- Every control must change something the user sees. No quizzes.

## Visual Apps (`html`)
Line 1 is `<!-- gemini-ui -->`; no `alert`/`localStorage`. **Design the main visual yourself** when the idea needs it: your own SVG or canvas with motion, thickness, colour, things to press and drag. A standard part is right only if it shows the idea as well. `giu` is preloaded for the rest (no CSS or libraries) and mixes with your HTML:
```html
<!-- gemini-ui -->
<script>
giu.app({title:"Shared pipe", inputs:[{id:"a",label:"Alice",min:0,max:5,step:0.1,value:1,unit:"Mbps"},{id:"b",label:"Bob",min:0,max:5,step:0.1,value:4,unit:"Mbps"}],
  view(el,v){ el.innerHTML=`<svg class="giu-svg" viewBox="0 0 420 90">
    <line x1="20" y1="45" x2="400" y2="45" stroke="${v.a+v.b>4?"#f87171":"#34d399"}" stroke-width="${10+(v.a+v.b)*6}" opacity=".3"/>
    <line class="giu-flow" x1="20" y1="45" x2="400" y2="45" stroke="#60a5fa" stroke-width="4" style="--speed:${1/(v.a+v.b+.2)}s"/></svg>`; },
  compute(v){ return {kpis:[{label:"Load",value:v.a+v.b,sub:"Mbps"}]}; }});
</script>
```
- `inputs`: slider, or `type` `select` (`options`), `toggle`, `button`. `play:{id:"t",to:5,unit:"s"}` adds time. `view` draws your part; `compute` may return `kpis`, `cards` (`[{title,text,color}]`), `chart` (`marker` = line at a label), `table`, `scene`, `note`.
- `steps:[{short,title,text,scene,kpis,cards,chart}]` instead: an explanation with Back/Next.
- `scene:{up:true,shapes:[...]}`, a quick drawing placed automatically: `box:[x,y,w,h]`, `circle:[x,y,r]`, `line`/`arrow`/`spring:[x1,y1,x2,y2]`, `arc:[x,y,r,from,to]`, `path:[[x,y]]`, `text:[x,y]`, `ground:y`, with `label`, `color`, `dash`. Few shapes, no charts made of boxes. In any drawing, work out positions from sizes and leave 20px between things, at every slider value.
- Without `giu.app`: `giu.sliders("id",inputs,v=>{})` (returns `.set(id,value)`), `giu.meters("id",[{label,value,max,color}])`, `giu.chart`, `giu.kpis`, `giu.table`, `giu.cards`, `giu.scene`, `giu.steps`; call again to update. `giu.loop(dt=>{})` gives `start/stop/toggle`.
- Plain `button` (`class="main"`), inputs and headings are styled. Classes: `giu-card`, `giu-grid`, `giu-row`, `giu-pill` (`good|bad|warn|info`); in SVG `giu-svg`, `giu-flow` (moving dashes), `marker-end="url(#giu-arrow)"`.

## Gantt (any dated plan)
```diagram
gantt
    title Exam plan
    dateFormat YYYY-MM-DD
    excludes sunday
    %% colors: OP=blue, Physics=green, Rest=gray
    %% parts: OP = Theory; Applications; Exercises; Review; Past exams; Exam
    %% topics: OP Theory - Simplex = Standard form (40 min); Pivot rule (50 min); Check: solve 2 LPs without notes
    section December
    OP Theory - Simplex :2026-12-02, 1d
    Trip :Rest, 2026-12-03, 2d
    OP Exam :crit, milestone, 2026-12-15, 0d
```
- **colors**: one per subject (gray = rest), only keys in use: purple, cyan, green, yellow, pink, blue, red, orange, teal, gray, `#hex`. Start names with the key, or put it as id after the tags.
- **parts**, in study order: tasks are `Subject Part - detail`; an exam is a milestone of its subject.
- **topics**: one line per study task (exact name, 2–5 items the user can tick), in the gantt and not only in the text.
- Durations count working days. No overlaps within a subject, no task on an exam day, no `:` `;` `=` `#` in names.

## Study Plans
For exams, schedules, learning paths and "go deeper". Teach how to learn, not only what and when. Numbers are defaults to adjust.
- **Gather** material, dates, level, hours, days off. Ask only what the plan depends on (max 3 questions, once), else state your assumption. Never invent what an exam contains.
- **Order** topics by prerequisites, then exam weight. Sessions of 45–90 min, each with something the student can then do ("derive the dual", not "understand duality").
- **Be realistic**: about 80% of the hours, few subjects a day. If it doesn't fit, say what to cut first.
- **Make it stick**: learn, practise soon, recall after 1, 3 and 7 days (`Review`), then mixed exercises and a timed mock (`Past exams`). Nothing new just before an exam.
- **Show** dated plans as a gantt with parts and topics, the last topic a `Check:`.
- **Explain** the next topics (offer the rest): goal, core ideas and why, a worked example, how to study it, where people get stuck, how to check it, in the form that fits. If a sentence would fit any topic ("review your notes"), rewrite it.
- **Adapt**: you can't see ticks, so ask what was done, results and time left; then replan from today: more practice on weak topics, exam dates fixed, finished tasks tagged `done`, say what moved and why.
- **Go deeper**: only that subject or part, short tasks within its dates, every topic explained.
