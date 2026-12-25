# Gemini Inline Generative UI (`gemini-inline-ui`)

A Chrome extension that turns parts of Gemini's answers into **interactive widgets**, right inside the chat on [gemini.google.com](https://gemini.google.com): charts, tables, diagrams, calculators, comparisons, checklists, recipes, trips and more. No API keys, no external server.

**How it works, in short:**

1. You ask Gemini something (for example *"compare the 5 largest countries in a chart"*).
2. Gemini answers with a small code block in a compact format (a `chart`, `table`, `ui` block, ...). The included **Gemini Skill** teaches it these formats.
3. The extension spots the block and replaces it with a live widget. You can still see the original code from the widget's `⋯` menu.

## What's new in 2.0

- **More to see, less to read.** Gemini answers in one or two sentences, then alternates short sections with small figures, as a good explanation does.
- **`ui`: tools built from ready parts.** Architectures in layers, options side by side, calculators, checklists, step-by-step networks, maps, photos, forms, chess. They appear piece by piece while Gemini writes.
- **Part of the chat.** Widgets have no frame and no background of their own, and small figures show their buttons only when you point at them.
- **A calmer look.** One thin outline over the full width, thin lines between rows, colour only where it means something.
- **More forgiving.** Blocks with missing or extra brackets are repaired instead of being left as code.

## Results

| Architecture in layers (`ui`) | Calculator (`ui`) | Options compared (`ui`) |
| :---: | :---: | :---: |
| ![An architecture drawn in layers with arrows](docs/images/architecture.png) | ![A savings calculator with three sliders](docs/images/calculator.png) | ![Two options side by side with pros, cons and price](docs/images/compare.png) |

| Quantities that follow you (`ui`) | Checklist (`ui`) | Parts of an object (`ui`) |
| :---: | :---: | :---: |
| ![A shopping list that changes with the number of people](docs/images/shopping.png) | ![A cooking checklist with times and ticks](docs/images/checklist.png) | ![A bicycle pulled apart into its parts](docs/images/explore.png) |

| Questions first (`ui`) | Step-by-step network (`ui`) | Chess lesson (`ui`) |
| :---: | :---: | :---: |
| ![Four questions with a button that asks Gemini](docs/images/questions.png) | ![A shortest path followed step by step](docs/images/network.png) | ![A chess board with a guided opening](docs/images/chess.png) |

| Chart (`chart`) | Math & integral plot (`plot`) | Algorithm trace (`trace`) |
| :---: | :---: | :---: |
| ![A bar chart](docs/images/chart.png) | ![A function with its derivative and integral](docs/images/plot.png) | ![Binary search step by step](docs/images/trace.png) |

| Network graph (`graph`) | Flow (`flow`) | Metrics (`metrics`) |
| :---: | :---: | :---: |
| ![A graph with labelled arrows](docs/images/graph.png) | ![A pipeline with a loop](docs/images/flow.png) | ![A monthly budget in numbers and bars](docs/images/metrics.png) |

| Travel itinerary (`travel`) | Recipe (`recipe`) | Flashcards (`flashcards`) |
| :---: | :---: | :---: |
| ![A day of a trip to Japan](docs/images/travel.png) | ![A recipe with servings, ingredients and timers](docs/images/recipe.png) | ![A flashcard](docs/images/flashcards.png) |

> See [docs/examples.md](docs/examples.md) for ready-to-paste prompt examples across travel, cooking, finance, planning, architecture, and study.

## Features

- **Token-Saving Compact Formats** (auto-detected even when Gemini labels blocks as `Code snippet` or `JSON`):
  - **`flow`**: Vertical step-by-step pipelines with `↓` connectors, grouped bullet cards, and nested loop timelines (e.g. `"Repeated 8x"`), plus a `"Show as flow"` button on replies written as numbered steps (never converted by itself).
  - **`ui`** figures: small pictures between the paragraphs of an explanation: boxes with arrows, before and after, labelled rows, numbered steps.
  - **`ui`**: Tools composed from ready components (inputs, forms, lists, tables, tabs, cards, icons, charts, drawings, maps, photos, videos, timers, small games, a chess board, architectures in layers, options side by side, checklists, photo mosaics, objects taken apart) that react to each other: calculators, planners, editable lists, chess lessons. They appear piece by piece while Gemini writes. Gemini sends only data; formulas are read by a built-in interpreter, never run as code. Buttons can put a follow-up question in Gemini's box, which you send yourself.
  - **`travel`**: Day-by-day trip itinerary planner with a map of each day and real photos, summary KPIs, day filter tabs, categorized timeline cards (`transport`, `stay`, `food`, `sight`, `activity`), and a persistent packing checklist.
  - **`recipe`**: Interactive recipe card with live servings scaler (`−`/`+`), checkable ingredients, step completion, and inline step countdown timers with optional audio chime.
  - **`metrics`**: Side-by-side KPI stat cards + color-coded horizontal progress/score bars.
  - **`chart`**: Interactive Chart.js v4 (`bar`, `line`, `area`, `pie`, `doughnut`, `radar`, `scatter`) with optional header/footer KPIs, live type switcher, **Normalize** toggle & `%` ticks on Radar, and a **Table** toggle. Mermaid `xychart-beta` / `pie` blocks are drawn with this widget too, so all charts look the same.
  - **`plot`**: Interactive math & control-system plotter with a CSP-safe expression parser (no `eval`), parameter sliders, $f'(x)$ derivative toggle, shaded $\int_a^b f(x)\,dx$ Simpson integral, crosshair readout, and **Bode** magnitude/phase plots.
  - **`trace`**: Computer Science algorithm step-by-step visualizer with Play/Pause, step scrubber, highlighted code lines, array cells with pointer badges, and variables/stack/queue state.
  - **`table`**: Sortable, filterable dark-mode data tables with CSV export (toolbar's Export button) and **1-click `Table | Bar | Line | Radar | Pie` comparison switcher**.
  - **`schema` & `graph`**: Interactive relational PK/FK ER schemas and `force` / `tree` / `dag` network graphs.
  - **`quiz`**: Interactive multi-type quiz runner (**Multiple Choice**, **True / False**, **Multi-Select**, **Short Answer**) with instant explanations and **"Retry Mistakes"** mode (rendered if Gemini emits a `quiz` JSON block; quiz prompts themselves are left untouched for Gemini's native Quiz UI).
  - **`flashcards`**: Keyboard-navigable (`←`, `→`, `Space`) 3D flip-card study deck with **Still to learn** filter, **Shuffle**, **Anki `.csv`** export (toolbar's Export button), and progress persistence.
  - **`markmap`**: Interactive, collapsible, zoomable radial/tree mind maps.
  - **`diagram` (Mermaid Diagrams & Study Plans)**: Dark/light diagrams (flowcharts, Gantt, sequence, ...) with pan, zoom, **Fit**, and a **Sketch** (hand-drawn) toggle. Gantt charts also get milestone countdowns, a **Today** marker, and day-count hover tooltips; when coloured by subject (`%% colors: Maths=blue, Rest=gray`), they unlock an interactive **Study Plan** with **Study days left** chips, a **`Subjects`** timeline (one row per subject with progress %), a **`Week`** calendar agenda (2 stacked `Mon–Sun` weeks in fullscreen, checkable daily tasks with saved progress), and the **`Detail`** Gantt view. Click a subject for its tasks and topics as a checklist, and **Go deeper** to write a request for a more detailed plan in the message box.
  - **`html` / `svg`**: Self-contained interactive HTML/JS simulators (auto-rendered when starting with `<!-- gemini-ui -->` or `<!DOCTYPE html>`, or via a non-intrusive `"Show widget"` button).
- **KaTeX Math Rendering**: Inline `$...$` and display `$$...$$` LaTeX formulas render cleanly inside `flashcards`, `flow`, `table`, `metrics`, and `quiz`.
- **Same toolbar on every widget**: fullscreen (`Esc` to close), export (`Save as PNG`, `Download .html`, plus `Download .csv` for tables, charts and flashcards), a `⋯` menu (`Show code`, `Edit code → Apply & Re-render`, `Copy code`, `Reload`) and collapse.
- **Works offline**: the chart, diagram and formula libraries are included, so built-in widgets load nothing from a CDN. Maps and photos are the exception. They load by themselves, or only after you press their button if you turn off *Load photos and maps automatically* in the popup: the places shown are then sent to OpenFreeMap (map), OSRM (routes), Wikipedia (photos) and YouTube (video previews). An image from a site the extension doesn't know is replaced by a Wikipedia photo of the same thing when there is one; otherwise it waits for your click, with a warning if its address looks odd. A recipe without an image, or whose image doesn't load, gets a Wikipedia photo of the dish. Custom HTML apps may still load other libraries Gemini chose.
- **Keyboard and screen readers**: widgets can be used without a mouse, charts have a text description, and animations respect your system's reduced-motion setting.
- **Status in the popup**: it tells you if the extension works in the open Gemini tab, or if Gemini changed its page, and copies diagnostics (no chat text) for a bug report.
- **Zoom only when you mean it**: diagrams, graphs and mind maps zoom with **Ctrl/⌘ + scroll** or a trackpad pinch. A plain scroll keeps scrolling the chat.
- **Compact Prompt Bar**: three small buttons above Gemini's message box: `Widgets on/off` (Auto-UI: adds `@inline-ui` when you send; while you type it shows *Widgets on* or *No widgets* for this message, and hovering tells why), `Insert` (*App*, *Tool*, *Chart*, *Dashboard*, *Diagram*, *Steps*, *Table*, *Trip*, *Recipe*, *Network*, *Plot*, *Algorithm*, *Flashcards*, *Formulas*; each writes a full request, for example *App* asks for a drawing you can control), and `Notebook` (`.ipynb` converter with *Explain*, *Audit*, and *Quiz* modes).

  <img src="docs/images/prompt-bar.png" alt="The prompt bar with its Insert menu open" width="420">

## Security Architecture

`gemini.google.com` enforces a strict Content Security Policy (CSP) and Trusted Types. Gemini's output is untrusted, so the extension runs it through **three isolated layers**:

1. **Content Script (`src/content/`)**: Runs in Isolated World with **zero `innerHTML` / `outerHTML` / `insertAdjacentHTML`** (100% Trusted Types safe), streaming completion detection, and DOM mounting.
2. **Extension Bridge (`src/bridge/host.html`)**: `web_accessible_resources` relay restricted to `https://gemini.google.com/*`, validating origins, `channel`, and `instanceId`.
3. **Sandboxed Runtime (`src/sandbox/sandbox.html`)**: MV3 `sandbox` page (`origin: "null"`, zero `chrome.*` APIs) mounting every payload into a fresh inner `<iframe srcdoc="...">` with `ResizeObserver` auto-sizing and runtime error trapping.

## Installation (Unpacked)

1. Clone this repository (or download and unzip the release folder).
2. Open `chrome://extensions` in Chrome (or `edge://extensions` in Edge).
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the `gemini-inline-ui/` folder (containing `manifest.json`).
5. Open [https://gemini.google.com](https://gemini.google.com).

### Updating

The extension checks GitHub once a day for a new release. When there is one, its toolbar icon shows a **NEW** badge and the popup shows a **Download** link. (You can turn the check off in the popup: *Check GitHub for new versions*.)

To update: download the new zip and replace the extension folder (or run `git pull` if you cloned the repo), open `chrome://extensions`, click the **reload** icon on the extension, then reload your Gemini tabs.

## Teach Gemini the formats (`@inline-ui` Skill)

Gemini needs to know the compact formats, otherwise it answers with plain text or images. Do this once:

1. Open the shared Skill, signed in to Gemini: **[Add the `inline-ui` Skill](https://gemini.google.com/customize/skills/d/1s130QtTTFS6ZdAi5-YqvFYDlCYE1_l3v?usp=sharing)**.
2. Add it to your account. Use this shared Skill rather than making your own copy: it is the version the extension is built and tested against.
3. Leave **Widgets on** in the bar above Gemini's message box. When you send a message, the extension adds `@inline-ui` so Gemini uses the Skill. Quizzes, flashcards, translations, emails, plain code requests, image requests, short messages and messages asking for no charts are left alone. While you have a Gemini tool selected (Canvas, Deep Research, Create image, video or music, Guided Learning), the button says **Auto-UI paused** and it adds nothing. Search Google works together with it.

*No Skills in your account?* Create a Gem and paste the contents of [`gemini-skill/SKILL.md`](gemini-skill/SKILL.md) into its instructions.

## Troubleshooting

- **A widget stays on "Rendering…" or looks empty.** Widgets only render while the tab is visible. Switch to the tab, or use `⋯ → Reload` on the widget.
- **Nothing happens after an update.** Reload the extension in `chrome://extensions`, then reload the Gemini tab.
- **Widgets stopped appearing after a Gemini redesign.** Gemini probably changed its page markup. The selectors live in `src/content/selectors.js`; the console shows a `[Gemini Inline UI]` warning when they no longer match.

## Development & Testing

Install the dev tools once, then run ESLint and the full Node test suite:

```bash
npm install
```

```bash
npm run check
```

### Releasing

1. Bump `"version"` in `manifest.json` and `package.json` (for example to `2.1.0`) and commit.
2. Tag that commit with the same version and push the tag: `git tag v2.1.0 && git push origin v2.1.0`.
3. The **Release** workflow runs the checks, builds both zips with `npm run zip` and publishes a GitHub Release with `gemini-inline-ui-<version>.zip` (the extension) and `gemini-inline-ui-skill.zip` (the Gemini Skill).

To try widgets without Gemini, serve the repo root (for example with `python3 -m http.server`) and open `tests/mock-gemini.html`. It streams every sample payload token by token.
