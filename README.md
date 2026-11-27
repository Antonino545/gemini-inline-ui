# Gemini Inline Generative UI (`gemini-inline-ui`)

A Manifest V3 Chrome Extension that renders **OpenIntelligentUI / ChatGPT-style interactive components** directly inline inside [https://gemini.google.com](https://gemini.google.com) — with **zero external API keys** and **token-efficient compact JSON formats**.

## Features

- **Token-Saving Compact Formats** (auto-detected even when Gemini labels blocks as `Code snippet` or `JSON`):
  - **`flow`**: Vertical step-by-step pipelines with `↓` connectors and nested loop timelines (e.g. `"Repeated 8x"`).
  - **`metrics`**: Side-by-side KPI stat cards + color-coded horizontal progress/score bars.
  - **`chart`**: Interactive Chart.js v4 (`bar`, `line`, `area`, `pie`, `doughnut`, `radar`, `scatter`) with optional header/footer KPIs, live type switcher, **Table** toggle, and PNG export.
  - **`table`**: Sortable, filterable dark-mode data tables with CSV export and **1-click `Table | Bar | Line | Radar | Pie` comparison switcher**.
  - **`quiz`**: Interactive multi-type quiz runner (**Multiple Choice**, **True / False**, **Multi-Select**, **Short Answer**) with instant explanations and **"Retry Mistakes"** mode.
  - **`flashcards`**: Keyboard-navigable (`←`, `→`, `Space`) 3D flip-card study deck with progress & review counters.
  - **`markmap`**: Interactive, collapsible, zoomable radial/tree mind maps.
  - **`mermaid`**: Hand-drawn (`look: 'handDrawn'`) dark-mode diagrams with pan/zoom and PNG export.
  - **`html` / `svg`**: Self-contained interactive HTML/Tailwind/JS widgets (auto-rendered when starting with `<!-- gemini-ui -->` or `<!DOCTYPE html>`, or via a non-intrusive `"Render UI"` button).
- **Inline Controls**: Every widget includes `Code / UI` toggle, `Reload`, `Fullscreen` modal (`Esc` to close), and `Download .html`.
- **Quick-Prompt Chips**: 1-click study chips above Gemini's composer (`Visual Scheme`, `Mind Map`, `Flashcards`, `Quiz`, `Flow / Metrics / Chart`, `Interactive Simulator`).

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

## Making Gemini Use These Formats Automatically

1. Click the **Gemini Inline UI** extension icon in your Chrome toolbar and click **Copy Gemini Saved Info Prompt**.
2. For best results (and to prevent Gemini's image generator from triggering on chart requests), create a **Gem** in Gemini (**Explore Gems → New Gem**) and paste the prompt into the Gem's instructions—or paste it in **Settings → Saved Info**.

```text
NEVER generate images for charts, diagrams, or visual explanations. Always output compact code blocks inline inside each section (never all at the top): `flow` ({"title","steps":["...",{"loop":"...","items":["..."]}]}), `metrics` ({"kpis":[{"label","value","sub"}],"bars":[{"label","value","max","color"}]}), `chart` ({"type":"pie|bar|line|area","title","labels":[],"datasets":[{"label","data":[]}]}), `table` ({"title","columns":[],"rows":[[]]}), `markmap`, `flashcards` ([{front,back,tag}]), or `html` starting with <!-- gemini-ui --> (dark #0d0d12).
```

## Development & Testing

Run the Node unit test suite (protocol validation, block classification, compact JSON parsers):

```bash
node --test tests/protocol.test.mjs
```

You can also serve the folder locally and open `tests/mock-gemini.html` to simulate token-by-token streaming across test payloads.
