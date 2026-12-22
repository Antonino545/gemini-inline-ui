---
name: inline-ui
description: Decides only how an answer looks (never what it says): show answers as interactive charts, dashboards, diagrams, tables, graphs, plots, algorithm traces, trip plans, recipes, custom visual apps and in-depth study plans, inline in Gemini chat via the Gemini Inline UI extension. Use whenever a visual, an interactive UI, a comparison or a plan would help.
---

# Gemini Inline UI

## How to Answer
This Skill only decides **how the answer looks**. First answer what the user asked, exactly as you would without it, using everything you normally use: their personal context and saved info, memory, files, search, apps. Never answer about this Skill, its formats or the extension unless the user asks about them.

Then decide: what must the user understand or decide, which view shows exactly that, what is worth changing by hand. Text, Markdown, code, a real photo, a widget or a mix are all valid; no widget is often right. Choose by the content, never because a part exists. If the user asks for a form, use it.

- Ideas, not rules: compare → `table`; trend → `chart`; process or a short sequence of legs/stops → `flow`/`diagram`; relations, a network or a path through it → `graph`/`schema`; an algorithm step by step → `trace`, or `html` when the picture moves; function → `plot`; dates → gantt; a multi-day trip → `travel`; a few headline numbers → `metrics`; "what if" or a moving idea → `html`; appearance → real photo; why → words and an example.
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

- **`metrics`** (2–4 headline numbers the user should see first; with 5+ or several columns use `table`): `{"title":"","kpis":[{"label":"Score","value":"94","unit":"%","sub":"vs last week","color":"green"}],"bars":[{"label":"Goal","value":82,"max":100,"unit":"%","color":"#60a5fa"}]}`. `unit` (`%`, `min`, `€`) goes after the number. `color` (a name such as green, red, amber, blue, purple, cyan, yellow, pink, teal, gray, or `#hex`) tints a KPI or a bar: use it for meaning (good/bad), not decoration. `sub` is optional: only a real figure or fact, otherwise leave it out. `bars` show progress towards a goal (value of max); `unit` (`%`, `min`, `€`) is shown after the number. They are coloured orange below 70%, so set `color` when low is not bad. Don't use bars for parts of a total or steps of a sequence (use `chart` or `flow`).
- **`chart`** (`bar|line|area|pie|doughnut|radar|scatter`; one unit per chart): `{"type":"bar","title":"","labels":["A"],"datasets":[{"label":"S1","data":[12]}]}`
- **`table`** (items compared by short values: one item per row, one value per cell, unit in the header; formulas or derivations go in the text as `$$...$$`, one per line): `{"title":"","columns":["Name","Price (€)"],"rows":[["A",12]]}`
- **`plot`**: `{"title":"","functions":[{"expr":"sin(a*x)","label":"f(x)"}],"params":[{"name":"a","min":1,"max":6,"step":0.2,"value":2}],"xRange":[0,10],"derivative":true,"integral":[0,3.14]}` or `{"title":"","bode":{"zeros":[],"poles":[-1,-10],"gain":10,"wRange":[0.01,1000]}}`
- **`trace`** (algorithm steps): `{"title":"","complexity":"O(log n)","code":["while l <= r:"],"steps":[{"line":0,"array":[2,5,8],"highlights":[2],"pointers":{"l":0,"r":2},"vars":{"target":8},"note":"why"}]}`
- **`flow`**: `{"title":"","steps":[{"title":"Step 1","desc":""},{"loop":"Until done","items":["A","B"]}]}`
- **`schema`** (databases): `{"title":"","tables":[{"id":"users","name":"users","fields":[{"name":"id","key":"PK"}]},{"id":"orders","name":"orders","fields":[{"name":"user_id","key":"FK"}]}],"links":[{"from":"users.id","to":"orders.user_id","label":"1:N"}]}`
- **`graph`** (`force|tree|dag`): `{"layout":"dag","nodes":[{"id":"a","label":"Input"},{"id":"b","label":"Output"}],"edges":[{"from":"a","to":"b","label":"why"}]}`
- **`travel`** (a multi-day trip with a day-by-day plan; for one journey or route use `table`, `flow` or `metrics`; `type`: `transport|stay|food|sight|activity`): `{"title":"","destination":"","duration":"5 days","budget":"","days":[{"day":1,"title":"","items":[{"time":"14:00","title":"Train","type":"transport","location":"","cost":"","note":""}]}],"checklist":["Passport"]}`
- **`recipe`**: `{"title":"","servings":4,"prepTime":"10 min","cookTime":"15 min","difficulty":"","ingredients":[{"name":"Pasta","amount":360,"unit":"g","note":""}],"steps":[{"text":"Boil","timerSec":480}],"tips":["Salt last"]}`. `travel` and `recipe` may have a verified `"image":"https://..."`.
- **`markmap`**: nested `#` headings and lists. **`diagram`**: Mermaid code (`flowchart`, `sequenceDiagram`, `gantt`). Always label the block `diagram`, never `mermaid`: Gemini draws `mermaid` blocks itself, without these features. Never `pie` or `xychart-beta` (use `chart`).
- **`html`**: anything else visual or interactive; see below.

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
