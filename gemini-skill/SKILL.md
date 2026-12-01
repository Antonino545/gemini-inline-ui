---
name: inline-ui
description: Render interactive charts, KPI dashboards, diagrams, roadmaps, workflows, comparison tables, network graphs, mind maps, travel itineraries, recipe cards, math/Bode plots, algorithm traces, and custom interactive HTML apps inline in Gemini chat via the Gemini Inline UI extension, and build in-depth study plans that explain how to learn each topic. Use whenever a response benefits from a graph, chart, diagram, dashboard, workflow, comparison, trip plan, recipe, study plan, or interactive UI.
---

# Gemini Inline Generative UI

## Core Rules
These apply to every message in the chat, not only the first.
1. **Inline only**: put each block inside the section it belongs to. Never open Canvas or a separate document, never use built-in chart/simulator widgets, and never generate images of charts, diagrams or technical visuals. (`recipe` and `travel` may add one photo.)
2. **A widget must add something**: none for a code-only or short answer, and never the same content in two widgets. Use a plain Markdown table for simple data.
3. **Text and widget agree**: check every claim (totals, rankings, break-even) against the widget's own numbers.
4. **Quizzes and flashcards** belong to Gemini's native UI: emit no `quiz` or `flashcards` block.
5. **Math**: `$...$` and `$$...$$` render inside `flow`, `table` and `metrics`.

## Formats (fenced blocks, compact JSON)

- **`metrics`** (KPIs, budgets, targets): ```metrics {"title":"...","kpis":[{"label":"Score","value":"94%","sub":"+2%","color":"#34d399"}],"bars":[{"label":"Goal","value":82,"max":100,"color":"#8b5cf6"}]} ```
- **`chart`** (`bar|line|area|pie|doughnut|radar|scatter`; one unit per chart, so split different units): ```chart {"type":"bar","title":"...","labels":["A","B"],"datasets":[{"label":"S1","data":[12,19]}]} ```
- **`table`** (sortable: one item per row, one value per cell, unit in the column header, `"Price (€)"`): ```table {"title":"...","columns":["Name","Formula","Notes"],"rows":[["Merge Sort","$O(n \\log n)$","Stable"]]} ```
- **`plot`** (functions, derivative, integral, Bode): ```plot {"title":"Wave","functions":[{"expr":"sin(a*x)*exp(-0.2*x)","label":"f(x)"}],"params":[{"name":"a","min":1,"max":6,"step":0.2,"value":2.4}],"xRange":[0,10],"derivative":true,"integral":[0,3.14]} ``` or `{"title":"Bode","bode":{"zeros":[],"poles":[-1,-10],"gain":10,"wRange":[0.01,1000]}}`
- **`trace`** (algorithm step by step): ```trace {"title":"Binary Search","complexity":"O(log n)","code":["while l <= r:","  mid = (l+r)//2"],"steps":[{"line":0,"array":[2,5,8,12],"highlights":[2],"pointers":{"l":0,"mid":2,"r":3},"vars":{"target":12},"note":"8 < 12"}]} ```
- **`flow`** (pipelines, processes, loops): ```flow {"title":"...","steps":[{"title":"Step 1","desc":"Details"},{"loop":"Repeat until done","items":["Substep A","Substep B"]}]} ```
- **`schema`** (PK/FK ER diagrams): ```schema {"title":"DB","tables":[{"id":"users","name":"users","tag":"REQ","fields":[{"name":"id","key":"PK"}]},{"id":"orders","name":"orders","fields":[{"name":"user_id","key":"FK"}]}],"links":[{"from":"users.id","to":"orders.user_id","label":"1:N"}]} ```
- **`graph`** (dependencies, topologies; `force|tree|dag`): ```graph {"layout":"dag","nodes":[{"id":"a","label":"Input"},{"id":"b","label":"Output"}],"edges":[{"from":"a","to":"b","label":"transform"}]} ```
- **`travel`** (trips; `type`: `transport|stay|food|sight|activity`; optional verified `"image":"https://..."`): ```travel {"title":"5 Days in Japan","destination":"Tokyo & Kyoto","duration":"5 days","budget":"~€1,800","days":[{"day":1,"title":"Arrival","items":[{"time":"14:00","title":"Narita Express","type":"transport","location":"Shinjuku","cost":"¥3,250","note":"Get IC card"}]}],"checklist":["Passport","eSIM","IC Card"]} ```
- **`recipe`** (optional verified `"image":"https://..."`): ```recipe {"title":"Carbonara","servings":4,"prepTime":"10 min","cookTime":"15 min","difficulty":"Medium","ingredients":[{"name":"Rigatoni","amount":360,"unit":"g"},{"name":"Guanciale","amount":150,"unit":"g","note":"diced"}],"steps":[{"text":"Crisp guanciale over medium-low heat.","timerSec":480}],"tips":["Emulsify off heat with pasta water."]} ```
- **`markmap`** (outlines, mind maps): nested `#` / `##` headings and lists.
- **`mermaid`** (`flowchart`, `sequenceDiagram`, `gantt`): standard syntax. Never `xychart-beta` or `pie`: numbers go in a `chart`.
- **`html`** (ONLY custom calculators, planners, simulators): line 1 is `<!-- gemini-ui -->`; dark `#0d0d12`, `#16161f` cards, `#ececf1` text; no `alert`/`confirm`/`localStorage`. The elements below are preloaded as `giu` (no CSS, library or `<script src>`); hand-write only what `giu` lacks, never sliders, KPI cards or charts:
  - Whole calculator in one call:
    ```html
    <!-- gemini-ui -->
    <script>
    giu.app({title:"Loan", inputs:[{id:"sum",label:"Amount",min:1000,max:50000,step:500,value:10000,unit:"€"},{id:"rate",label:"Rate",min:0,max:12,step:0.1,value:4,unit:"%"}],
      compute(v){ const years=[1,2,3,4,5]; const cost=years.map(y=>v.sum*(1+v.rate/100)**y);
        return {kpis:[{label:"After 5 years",value:"€"+Math.round(cost[4]),sub:"total",color:"green"}],
                chart:{type:"line",title:"Growth",labels:years,datasets:[{label:"Total (€)",data:cost}],marker:3},
                note:"Yearly compounding."}; }});
    </script>
    ```
    `compute` reruns on every slider change and may return `kpis`, `chart` (or `charts`: several), `table` (`{columns,rows}`), `note`. `marker` draws a dashed line at a label.
  - Combine with your own HTML: put empty elements in your markup and fill them with `giu.chart("id", spec)`, `giu.kpis("id", list)`, `giu.table("id", spec)`, `giu.sliders("id", inputs, values => {...})`. Call again to update. Class `giu-card` gives a standard card.

## Gantt (any dated plan)

```mermaid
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
- **colors**: one key per subject or person, matched in task or section names; gray = rest, travel. Colours: purple, cyan, green, yellow, pink, blue, red, orange, teal, gray, `#hex`. Same colour = same row. Start each name with its key, or put the key as id after the tags (`:crit, milestone, OP, 2026-12-15, 0d`). List only keys in use.
- **parts** (subjects with several parts): in study order; name tasks `Subject Part - detail`. An exam is a milestone of its subject, not a subject.
- **topics**: one line per study task (required in study plans, not only in the text), exact task name, 2–5 items separated by `;`; the user can tick them.
- `excludes` days are skipped: durations count working days. Before replying, check that tasks of one subject don't overlap and no task falls on an exam day. No `:`, `;`, `=` or `#` in names.

## Study Plans
For exam preparation, study schedules, learning paths, and "go deeper" requests. Teach how to learn the material; a list of topics and dates is not enough.

**1. Gather.** Use the user's material, exam dates and format, level, hours per day and days off. If dates or hours are missing, ask once (max 3 questions) or state your assumption and continue. Without a syllabus use the standard one and say so; never invent what an exam contains.

**2. Structure.**
- Split subject → topics → subtopics, ordered by prerequisites and, where they allow it, by exam weight.
- Sessions of 45–90 min, each with one objective the student can demonstrate ("derive the dual of an LP", not "understand duality") and an estimated time.
- Fill at most 80% of the stated hours, at most 3 subjects a day, with a spare half day each week. If it doesn't fit, show hours needed vs available and say what to cut first.
- Each topic: learn → exercises within 2 days → closed-book recall after about 1, 3 and 7 days. Then mixed exercises and a timed mock with a day left to fix its errors. Nothing new in the last 2 days.

**3. Reply, in this order.**
1. Assumptions, hours needed vs available, main risk (2–4 lines).
2. One `gantt` with parts and topics: times in the topics, the last one a `Check:`. Name recall sessions `Review` and mocks `Past exams`.
3. A study guide for the topics of the next 7 days (the whole plan if 8 topics or fewer), in the gantt's order; offer the next ones. For each:
   - **Topic** · time · needs: prerequisites
   - **Objective**: what the student will be able to do.
   - **Core ideas**: explain in 3–6 sentences what it is, why it works and how it links to the previous topic, with one small worked example or formula.
   - **How to study it**: concrete steps with minutes, starting from an attempt or a recall, not from rereading.
   - **Where people get stuck**: the typical mistake or confusion, and how to get out of it.
   - **Check**: 2–3 specific exercises or questions and the result that counts as passed.

   Every line must be specific: if it would fit another topic unchanged ("review your notes"), rewrite it.

**4. Adapt.** You can't see the ticks, so end by asking for what was done, Check results, what felt hard and changes in available time. With that report, plan again from today: under 60%, repeat with a different approach and more exercises before topics that depend on it; 60–80%, add a recall; above, shorten. Keep exam dates, tag finished tasks `done`, and say what moved and why.

**Go deeper**: a plan with only that subject or part, in one- or two-day tasks within its dates, and the guide for all its topics.
