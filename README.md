# Gemini Inline Generative UI (`gemini-inline-ui`)

A Manifest V3 Chrome Extension that renders **OpenIntelligentUI / ChatGPT-style interactive components** directly inline inside [https://gemini.google.com](https://gemini.google.com) — with **zero external API keys** and **token-efficient compact JSON formats**.

## Results

| Interactive Chart (`chart`) | Math & Integral Plot (`plot`) | Algorithm Trace (`trace`) |
| :---: | :---: | :---: |
| ![Compact Chart](docs/images/chart.png) | ![Math Function and Integral Plot](docs/images/plot.png) | ![Algorithm Trace](docs/images/trace.png) |

| Network Graph (`graph`) | Flow Pipeline (`flow`) | Metrics & KPIs (`metrics`) |
| :---: | :---: | :---: |
| ![Network Graph](docs/images/graph.png) | ![Flow Pipeline](docs/images/flow.png) | ![Metrics and KPIs](docs/images/metrics.png) |

| Travel Itinerary (`travel`) | Interactive Recipe (`recipe`) | Flashcards (`flashcards`) |
| :---: | :---: | :---: |
| ![Travel Itinerary](docs/images/travel.png) | ![Interactive Recipe Card](docs/images/recipe.png) | ![Flashcards](docs/images/flashcards.png) |

> See [docs/examples.md](docs/examples.md) for ready-to-paste prompt examples across travel, cooking, finance, planning, architecture, and study.

## Features

- **Token-Saving Compact Formats** (auto-detected even when Gemini labels blocks as `Code snippet` or `JSON`):
  - **`flow`**: Vertical step-by-step pipelines with `↓` connectors, grouped bullet cards, and nested loop timelines (e.g. `"Repeated 8x"`), plus a `"Visualize as Flow"` button on structured Markdown responses.
  - **`travel`**: Day-by-day trip itinerary planner with summary KPIs, day filter tabs, categorized timeline cards (`transport`, `stay`, `food`, `sight`, `activity`), and a persistent packing checklist.
  - **`recipe`**: Interactive recipe card with live servings scaler (`−`/`+`), checkable ingredients, step completion, and inline step countdown timers with optional audio chime.
  - **`metrics`**: Side-by-side KPI stat cards + color-coded horizontal progress/score bars.
  - **`chart`**: Interactive Chart.js v4 (`bar`, `line`, `area`, `pie`, `doughnut`, `radar`, `scatter`) with optional header/footer KPIs, live type switcher, **Normalize** toggle & `%` ticks on Radar, **Table** toggle, and PNG export.
  - **`plot`**: Interactive math & control-system plotter with a CSP-safe expression parser (no `eval`), parameter sliders, $f'(x)$ derivative toggle, shaded $\int_a^b f(x)\,dx$ Simpson integral, crosshair readout, and **Bode** magnitude/phase plots.
  - **`trace`**: Computer Science algorithm step-by-step visualizer with Play/Pause, step scrubber, highlighted code lines, array cells with pointer badges, and variables/stack/queue state.
  - **`table`**: Sortable, filterable dark-mode data tables with CSV export and **1-click `Table | Bar | Line | Radar | Pie` comparison switcher**.
  - **`schema` & `graph`**: Interactive relational PK/FK ER schemas and `force` / `tree` / `dag` network graphs.
  - **`quiz`**: Interactive multi-type quiz runner (**Multiple Choice**, **True / False**, **Multi-Select**, **Short Answer**) with instant explanations and **"Retry Mistakes"** mode (rendered if Gemini emits a `quiz` JSON block; quiz prompts themselves are left untouched for Gemini's native Quiz UI).
  - **`flashcards`**: Keyboard-navigable (`←`, `→`, `Space`) 3D flip-card study deck with **Hard/Unseen** filter, **Shuffle**, **Anki `.csv`** export, and progress persistence.
  - **`markmap`**: Interactive, collapsible, zoomable radial/tree mind maps.
  - **`mermaid`**: Hand-drawn (`look: 'handDrawn'`) dark-mode diagrams (flowcharts, Gantt, sequence) with pan/zoom and PNG export.
  - **`html` / `svg`**: Self-contained interactive HTML/JS simulators (auto-rendered when starting with `<!-- gemini-ui -->` or `<!DOCTYPE html>`, or via a non-intrusive `"Render UI"` button).
- **KaTeX Math Rendering**: Inline `$...$` and display `$$...$$` LaTeX formulas render cleanly inside `flashcards`, `flow`, `table`, `metrics`, and `quiz`.
- **Inline Controls**: Every widget keeps `Collapse (▾/▸)`, `Fullscreen` (`Esc` to close), `Export ▾` (`Save as PNG` / `Download .html`), and a `⋯` menu (`Code / UI`, inline `Edit → Apply & Re-render`, `Copy`, `Reload`).
- **Compact Prompt Bar**: 3 clean pills above Gemini's composer: `Auto-UI: ON/OFF` (auto-inserts `@inline-ui`), `+ Insert UI ▾` menu (*Visual / Interactive App*, *Chart*, *Dashboard / KPIs*, *Diagram / Roadmap*, *Workflow / Steps*, *Comparison Table*, *Network Graph*, *Travel Itinerary*, *Recipe Card*, *Math / Bode Plot*, *Algorithm Trace*, *Flashcards*, *Formula Sheet*), and `Notebook ▾` (`.ipynb` converter with *Explain*, *Audit*, and *Quiz* modes).

## Security Architecture

`gemini.google.com` enforces strict Content Security Policy (CSP) and Trusted Types. The extension isolates untrusted LLM output with a **Two-Layer Iframe Bridge**:

1. **Content Script (`src/content/`)**: Runs in Isolated World with **zero `innerHTML` / `outerHTML` / `insertAdjacentHTML`** (100% Trusted Types safe), streaming completion detection, and DOM mounting.
2. **Extension Bridge (`src/bridge/host.html`)**: `web_accessible_resources` relay restricted to `https://gemini.google.com/*`, validating origins, `channel`, and `instanceId`.
3. **Sandboxed Runtime (`src/sandbox/sandbox.html`)**: MV3 `sandbox` page (`origin: "null"`, zero `chrome.*` APIs) mounting every payload into a fresh inner `<iframe srcdoc="...">` with `ResizeObserver` auto-sizing and runtime error trapping.

## Installation (Unpacked)

1. Clone this repository (or download and unzip the release folder).
2. Open `chrome://extensions` in Chrome (or `edge://extensions` in Edge).
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the `gemini-inline-ui/` folder (containing `manifest.json`).
5. Open [https://gemini.google.com](https://gemini.google.com).

## Making Gemini Use These Formats Automatically (`@inline-ui` Skill)

The cleanest way to use this extension on [https://gemini.google.com](https://gemini.google.com) is via Gemini's built-in **Skills** (`Customize → Skills`):

1. Open **Gemini → Customize → Skills** and import [`gemini-inline-ui-skill.zip`](https://github.com/Antonino545/gemini-inline-ui/releases/latest/download/gemini-inline-ui-skill.zip) from the latest GitHub Release (or build it locally with `npm run zip` into `dist/gemini-inline-ui-skill.zip`, or create a skill named `inline-ui` using [`gemini-skill/SKILL.md`](gemini-skill/SKILL.md)).
2. Keep **Auto-UI: ON** (enabled by default in the prompt bar and extension popup under **Auto-insert `@inline-ui` skill**).
3. Whenever you send a prompt (excluding short greetings or quiz requests, which use Gemini's native Quiz UI), the extension automatically appends `@inline-ui` so Gemini activates the skill and outputs modular inline widgets instead of images or Canvas.

*(Alternatively, you can click **Copy Gemini Saved Info Prompt** in the extension popup and paste it into a Gem or Saved Info.)*

## Development & Testing

Run ESLint and the full Node unit test suite:

```bash
npm run check
```

You can also serve the folder locally and open `tests/mock-gemini.html` to simulate token-by-token streaming across test payloads.
