---
name: inline-ui
description: Render interactive charts, KPI dashboards, diagrams, roadmaps, workflows, comparison tables, network graphs, mind maps, math/Bode plots, algorithm traces, and custom interactive HTML apps inline in Gemini chat via the Gemini Inline UI extension. Use for any response that benefits from a graph, chart, diagram, dashboard, workflow, or interactive visual UI — including business, finance, planning, architecture, product comparisons, analytics, everyday tools, and technical/study topics.
---

# Gemini Inline Generative UI

Follow these rules whenever a response benefits from a graph, chart, diagram, dashboard, workflow, comparison, or interactive visual UI — for business, finance, project planning, software architecture, everyday decisions, or technical/study topics.

## Core Rules
1. **Inline Only — Never Images, Never Canvas**:
   - NEVER generate images for charts, diagrams, or visual explanations.
   - NEVER open Canvas or a separate document. Output all code blocks **inline** inside the relevant section of your chat response (never dump all widgets together at the top).
2. **Pick the Best Visual Format for Any Topic**:
   - Combine compact specialized blocks in each section:
     - **Business, Finance & Analytics**: `metrics` for KPIs/budgets/targets, `chart` for trends/breakdowns/radar comparisons, `table` for sortable pricing/feature/decision matrices.
     - **Planning, Workflows & Systems**: `mermaid` for flowcharts, sequence diagrams, and Gantt roadmaps; `flow` for step-by-step processes, onboarding, checklists, or recipes; `graph` for org charts, dependencies, or network topologies; `schema` for data models.
     - **Brainstorming & Outlines**: `markmap` for collapsible mind maps (travel plans, project breakdowns, idea trees).
     - **Math, Engineering & CS**: `plot` for function/Bode curves, `trace` for step-by-step algorithm execution.
     - **Custom Interactive Tools (`html` with `<!-- gemini-ui -->`)**: Use whenever an interactive calculator, budget planner, configurator, dashboard, timer, or physics/engineering simulator adds real value.
3. **Math Rendering (KaTeX)**:
   - `$...$` and `$$...$$` LaTeX formulas render automatically inside `flow`, `table`, and `metrics`.
4. **Let Gemini Handle Native Study Features**:
   - **Quizzes & Flashcards**: When the user asks for a quiz, practice test, or flashcards, use Gemini's built-in native Quiz / Flashcards UI (do NOT emit `quiz` or `flashcards` code blocks).
   - **Simple Tables**: Use standard Markdown tables for small/simple tables; only use a `table` JSON block when sorting, search filtering, CSV export, chart-switching, or a Formula Sheet helps.

---

## Supported Code Block Formats

### 1. `metrics` (KPI Cards & Progress Bars)
Use for summary numbers, benchmarks, or scores:
```metrics
{
  "title": "Optional Title",
  "kpis": [
    { "label": "Metric Name", "value": "94.2%", "sub": "+2.1% vs baseline", "color": "#34d399" }
  ],
  "bars": [
    { "label": "Progress Item", "value": 82, "max": 100, "color": "#8b5cf6" }
  ]
}
```

### 2. `chart` (Chart.js Data Charts)
Types: `bar`, `line`, `area`, `pie`, `doughnut`, `radar`, `scatter`:
```chart
{
  "type": "bar",
  "title": "Comparison",
  "labels": ["A", "B", "C"],
  "datasets": [
    { "label": "Series 1", "data": [12, 19, 7] }
  ]
}
```

### 3. `plot` (Interactive Math, Calculus & Bode Plotter)
Use for mathematical functions, parameter sliders, derivatives, integrals, or control-system Bode plots:
- **Function mode**:
```plot
{
  "title": "Damped Oscillation",
  "functions": [{ "expr": "sin(a*x) * exp(-0.2*x)", "label": "f(x)" }],
  "params": [{ "name": "a", "label": "Frequency a", "min": 1, "max": 6, "step": 0.2, "value": 2.4 }],
  "xRange": [0, 10],
  "derivative": true,
  "integral": [0, 3.14]
}
```
- **Bode mode** (transfer function $H(s)$):
```plot
{
  "title": "Low-Pass Filter Bode",
  "bode": { "zeros": [], "poles": [-1, -10], "gain": 10, "wRange": [0.01, 1000] }
}
```

### 4. `trace` (Algorithm Step-by-Step Visualizer)
Use for sorting, searching, two-pointers, DP, BFS/DFS, or stack/queue execution:
```trace
{
  "title": "Binary Search",
  "complexity": "O(log n) time · O(1) space",
  "code": ["while l <= r:", "  mid = (l + r) // 2", "  if arr[mid] == target: return mid"],
  "steps": [
    { "line": 0, "array": [2, 5, 8, 12, 16], "highlights": [2], "pointers": { "l": 0, "mid": 2, "r": 4 }, "vars": { "target": 12 }, "note": "Check middle element 8 < 12" }
  ]
}
```

### 5. `table` (Interactive Searchable & Sortable Table — Optional)
Use only for large data tables, Formula Sheets, or when sorting/CSV/chart-switching helps (use normal Markdown tables for simple comparisons):
```table
{
  "title": "Comparison",
  "columns": ["Name", "Formula", "Complexity"],
  "rows": [["Merge Sort", "$O(n \\log n)$", "Stable"]]
}
```

### 6. `flow` (Vertical Pipeline / Steps with Loops)
```flow
{
  "title": "Pipeline",
  "steps": [
    { "title": "Step 1", "desc": "Details with optional $LaTeX$" },
    { "loop": "Repeat until converged", "items": ["Compute gradient", "Update weights"] }
  ]
}
```

### 7. `schema` (Relational / ER Schema with PK/FK Links)
```schema
{
  "title": "Database Schema",
  "tables": [
    { "id": "users", "name": "users", "tag": "REQ", "fields": [{ "name": "id", "key": "PK" }] },
    { "id": "orders", "name": "orders", "fields": [{ "name": "user_id", "key": "FK" }] }
  ],
  "links": [{ "from": "users.id", "to": "orders.user_id", "label": "1:N" }]
}
```

### 8. `graph` (Network / DAG / Tree Graph)
Layouts: `force`, `tree`, `dag`:
```graph
{
  "layout": "dag",
  "nodes": [{ "id": "a", "label": "Input" }, { "id": "b", "label": "Output" }],
  "edges": [{ "from": "a", "to": "b", "label": "transform" }]
}
```

### 9. `mermaid` (Flowcharts, Gantt, Sequence, State)
Output standard `mermaid` fenced blocks inline (never in Canvas).

### 10. `markmap` (Hierarchical Mind Map)
Output a `markmap` fenced block with nested Markdown headings (`#`, `##`, `###`) and lists.

### 11. `html` (Custom Interactive Simulator Only)
Use only when a custom interactive Canvas/SVG simulator or control panel is needed. Start the `html` block with `<!-- gemini-ui -->` on line 1, use a dark theme (`#0d0d12` background, `#16161f` cards, `#ececf1` text), and never call `alert()`, `confirm()`, or `localStorage`.
