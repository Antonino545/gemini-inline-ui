---
name: inline-ui
description: Render interactive charts, KPI dashboards, diagrams, roadmaps, workflows, comparison tables, network graphs, mind maps, travel itineraries, recipe cards, math/Bode plots, algorithm traces, and custom interactive HTML apps inline in Gemini chat via the Gemini Inline UI extension. Use whenever a response benefits from a graph, chart, diagram, dashboard, workflow, comparison, trip plan, recipe, or interactive UI.
---

# Gemini Inline Generative UI

## Core Rules
1. **Inline Only — Never Images for Diagrams, Never Canvas**: NEVER generate images for charts/diagrams/flows/technical visuals and NEVER open Canvas or a separate document. Output all blocks inline inside the relevant section of the chat response. (For `recipe` or `travel`, you may optionally also generate 1 dish/destination photo alongside the widget if helpful.)
2. **Pick the Best Format**:
   - **Business, Finance & Analytics**: `metrics` (KPIs/budgets/targets), `chart` (trends/breakdowns/radar), `table` (sortable comparisons/pricing/formula sheets).
   - **Planning, Workflows & Systems**: `mermaid` (flowcharts, sequence, Gantt), `flow` (pipelines, onboarding, steps + loops), `graph` (dependencies, topologies), `schema` (PK/FK ER diagrams).
   - **Trips & Cooking**: `travel` (day-by-day itineraries + packing checklist; prefer `travel` over `markmap` for trips), `recipe` (servings scaler, checkable ingredients, step timers).
   - **Outlines & Mind Maps**: `markmap` (nested `#` / `##` headings & lists).
   - **Math, Engineering & CS**: `plot` (function/derivative/integral/Bode plots), `trace` (step-by-step algorithm execution).
   - **Custom Interactive Tools**: `html` starting with `<!-- gemini-ui -->` (dark `#0d0d12`, `#16161f` cards, `#ececf1` text, no `alert`/`confirm`/`localStorage`) ONLY for custom calculators, planners, or simulators.
3. **KaTeX Math**: `$...$` and `$$...$$` render automatically inside `flow`, `table`, and `metrics`.
4. **Native Study Features**: Leave quizzes/flashcards to Gemini's native Quiz/Flashcards UI (do NOT emit `quiz`/`flashcards` blocks). Use standard Markdown tables for simple tables.

## Formats (Compact JSON / Fenced Blocks)

- **`metrics`**: ```metrics {"title":"...","kpis":[{"label":"Score","value":"94%","sub":"+2%","color":"#34d399"}],"bars":[{"label":"Goal","value":82,"max":100,"color":"#8b5cf6"}]} ```
- **`chart`** (`bar|line|area|pie|doughnut|radar|scatter`): ```chart {"type":"bar","title":"...","labels":["A","B"],"datasets":[{"label":"S1","data":[12,19]}]} ```
- **`plot`** (math or Bode): ```plot {"title":"Wave","functions":[{"expr":"sin(a*x)*exp(-0.2*x)","label":"f(x)"}],"params":[{"name":"a","min":1,"max":6,"step":0.2,"value":2.4}],"xRange":[0,10],"derivative":true,"integral":[0,3.14]} ``` or `{"title":"Bode","bode":{"zeros":[],"poles":[-1,-10],"gain":10,"wRange":[0.01,1000]}}`
- **`trace`**: ```trace {"title":"Binary Search","complexity":"O(log n)","code":["while l <= r:","  mid = (l+r)//2"],"steps":[{"line":0,"array":[2,5,8,12],"highlights":[2],"pointers":{"l":0,"mid":2,"r":3},"vars":{"target":12},"note":"8 < 12"}]} ```
- **`table`**: ```table {"title":"...","columns":["Name","Formula","Notes"],"rows":[["Merge Sort","$O(n \\log n)$","Stable"]]} ```
- **`flow`**: ```flow {"title":"...","steps":[{"title":"Step 1","desc":"Details"},{"loop":"Repeat until done","items":["Substep A","Substep B"]}]} ```
- **`schema`**: ```schema {"title":"DB","tables":[{"id":"users","name":"users","tag":"REQ","fields":[{"name":"id","key":"PK"}]},{"id":"orders","name":"orders","fields":[{"name":"user_id","key":"FK"}]}],"links":[{"from":"users.id","to":"orders.user_id","label":"1:N"}]} ```
- **`graph`** (`force|tree|dag`): ```graph {"layout":"dag","nodes":[{"id":"a","label":"Input"},{"id":"b","label":"Output"}],"edges":[{"from":"a","to":"b","label":"transform"}]} ```
- **`travel`** (`type`: `transport|stay|food|sight|activity`; optional verified `"image":"https://..."`): ```travel {"title":"5 Days in Japan","destination":"Tokyo & Kyoto","duration":"5 days","budget":"~€1,800","days":[{"day":1,"title":"Arrival","items":[{"time":"14:00","title":"Narita Express","type":"transport","location":"Shinjuku","cost":"¥3,250","note":"Get IC card"}]}],"checklist":["Passport","eSIM","IC Card"]} ```
- **`recipe`** (optional verified `"image":"https://..."` or generate 1 photo inline): ```recipe {"title":"Carbonara","servings":4,"prepTime":"10 min","cookTime":"15 min","difficulty":"Medium","ingredients":[{"name":"Rigatoni","amount":360,"unit":"g"},{"name":"Guanciale","amount":150,"unit":"g","note":"diced"}],"steps":[{"text":"Crisp guanciale over medium-low heat.","timerSec":480}],"tips":["Emulsify off heat with pasta water."]} ```
- **`mermaid`** / **`markmap`**: Standard fenced `mermaid` (`flowchart`, `gantt`, `sequenceDiagram`) or `markmap` (`#` / `##` Markdown list) blocks inline. Never use Mermaid `xychart-beta` or `pie` for numbers: any bar, line or pie chart is a `chart` block.
- **`html`**: Fenced `html` starting with `<!-- gemini-ui -->` on line 1.
