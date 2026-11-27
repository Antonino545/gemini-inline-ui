# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A Manifest V3 Chrome extension that detects code blocks in Gemini chat responses (`https://gemini.google.com/*`) and renders them inline as interactive widgets (HTML/SVG, Mermaid, Markmap, Chart.js charts, tables, flashcards, quizzes, flow and metrics cards, graphs). Plain JavaScript loaded directly by Chrome: there is no build step or bundler. `package.json` exists only for dev tooling.

## Commands

- First-time setup: `npm install` (installs ESLint only)
- Lint and test: `npm run check` (runs `npm run lint`, then `npm test`)
- Run a single test: `node --test --test-name-pattern="classifyCodeBlock" tests/protocol.test.mjs`
- Package for the Chrome Web Store: `npm run zip` (writes `dist/gemini-inline-ui-<version>.zip`)
- After changing any colour in `src/content/content.css`: `npm run gen:light-css`, which regenerates the light-theme block at the end of that file. Never hand-edit that block.
- Load the extension: go to `chrome://extensions`, turn on Developer mode, click "Load unpacked" and pick the repo root. After editing a file, reload the extension and the Gemini tab.
- Manual testing: serve the **repo root** (for example `python3 -m http.server`) and open `/tests/mock-gemini.html`. It streams every sample in `tests/test-payloads.js`. Outside an extension, `ui-mount.js` falls back to `../src/bridge/host.html?...&devLocalhost=1`, which accepts localhost origins. Browsers cache these files aggressively, so use a no-cache server or hard-reload after edits. Lazy widget frames only load, and Mermaid only renders, while the page is visible.

Tests use `node:test`. `tests/protocol.test.mjs` imports `protocol.js` directly. The other tests set `globalThis.GeminiInlineUIProtocol` and then `require` the browser IIFEs to test their exported pure helpers without a DOM. Keep DOM-free logic in exported helpers so it stays testable this way.

## Architecture

### Module pattern
Every source file is an IIFE that attaches one namespace to `globalThis` (for example `GeminiInlineUIProtocol`, `GeminiInlineUISelectors`, `GeminiInlineUIDetector`, `GeminiInlineUIMount`, `GeminiInlineTemplates`, `GeminiInlineTheme`, `GeminiInlineRuntimeShim`). Files depend on each other through these globals, so **load order matters**. It is set in three places: `manifest.json` (`content_scripts.js`), `src/sandbox/sandbox.html`, and `tests/mock-gemini.html`. A new file must be added to every one of them that needs it. `protocol.js` also sets `module.exports` for the Node tests.

### Three isolation layers (the security model)
1. **Content script** (`src/content/`), in the isolated world.
   - `detector.js` finds code blocks and waits for streaming to end. It watches the Stop button and a 900 ms stability debounce, and falls back to rendering after 10 s of unchanged text. Finished blocks are flagged `data-giu-done` so later scans skip them.
   - `ui-mount.js` builds the widget chrome and the bridge iframe.
   - `content.js` runs the `MutationObserver`. It ignores mutations inside the extension's own UI.
   - **Gemini enforces Trusted Types: no `innerHTML`, `outerHTML`, `insertAdjacentHTML` or `document.write` in `src/content/`.** ESLint enforces this.
2. **Bridge** (`src/bridge/`). It is a web-accessible page that checks origins and messages and relays an allow-list of message types in each direction.
3. **Sandbox** (`src/sandbox/`). It is an MV3 sandbox page with a null origin and no `chrome.*` APIs. `sandbox.js` looks up the format in `BUILDERS`, applies the theme, injects the runtime shim and the strict CSP, then mounts the result in a fresh `<iframe srcdoc>`.

### Widget document pipeline (sandbox.js)
For built-in formats the order is: parse → `build<Format>Html` → `theme.applyTheme` → `injectShimIntoHtml` → `applyStrictPolicy`.
- **Theme** (`src/sandbox/theme.js`): templates are authored dark-only with literal hex colours. In light mode, `toLight` remaps every colour by role. Do not add a second palette to templates.
- **Shim** (`runtime-shim.js`): runs inside the widget. It reports size and errors, exposes `window.giuState` (`initial` plus `save(obj)` for per-widget progress), and handles `EXPORT_PNG` by lazy-loading `html-to-image`.
- **Strict CSP** (`applyStrictPolicy`): adds a `<meta>` CSP. Bare `<script>` tags get a per-render nonce, and CDN scripts are allowed only by the exact URLs the template references. Nothing can connect to the network or submit forms.
  - Therefore templates must not use inline event-handler attributes, `eval` or `new Function`; attach listeners in script instead.
  - Raw SVG input has its `<script>` tags tagged `data-giu-untrusted` so they never receive the nonce.
- The `html` format is LLM-authored end to end. It skips the theme and strict CSP and keeps only the shim.

### Message protocol (`src/shared/protocol.js`)
This file is the single source of truth. It defines:
- `CHANNEL`, `MESSAGE_TYPES`, `SUPPORTED_FORMATS`, `DEFAULT_SETTINGS` and `SAVED_INFO_PROMPT`
- `classifyCodeBlock` and the `parseXxxSpec` parsers
- `validateMessage`, which every hop calls; it also caps state size and accepts only PNG data URLs for exports

Payload parsing is deliberately tolerant. All widget data goes through `src/shared/lenient-json.js`, which must load before `protocol.js`:
- `parseLooseJson` repairs near-JSON: code fences, trailing commas, comments, smart or single quotes, bare keys, Python literals, and prose around the payload.
- `normalizeSpec(format, value)` maps the key names Gemini actually uses (`question`/`choices`/`correctAnswer`, `term`/`definition`, `series`, `headers`, `from`/`to`, ...) onto the canonical shapes.
- `guessJsonFormat` lets the classifier recognise these variants in blocks labelled only "Code snippet". Mermaid diagrams and Markdown pipe tables in such blocks are also detected.

Gemini also falls back to plain text, which is parsed too:
- arrow pipelines (`load -> clean -> …`) become `flow` widgets;
- `Q1:` / `A)` / `Answer:` lists become `quiz` widgets;
- string flow steps like `"1. Title: description"` are split into title and description.

The Auto-UI router (`detectIntentDirective`) covers diagram, visual, Gantt/timeline (including misspellings like "ghanchart") and "how … works" requests. Its directives say "inline in this chat (NOT in Canvas)", because otherwise Gemini puts visuals in its Canvas side panel, where the extension can't render them.

When Gemini produces a new variant, add the alias in `lenient-json.js` and a case to `tests/gemini-shapes.test.mjs`, which holds real Gemini output. Don't loosen the validation in the parsers instead.

The message types are: `RENDER_PAYLOAD` (which may carry `theme` and `savedState`), `RESIZE`, `RENDER_OK`/`RENDER_ERROR`, `STATE_SAVE`, and `EXPORT_PNG`/`EXPORT_RESULT`. A new type must also be relayed in `host.js` and `sandbox.js`.

`chrome.storage.local` holds both settings and widget progress (`giu-progress:*` keys, managed by `src/content/progress-store.js`). Code that reacts to storage changes must filter to `DEFAULT_SETTINGS` keys.

### Adding or changing a widget format
- `SUPPORTED_FORMATS`, the detection rules in `classifyCodeBlock`, and a `parseXxxSpec` in `protocol.js`
- `src/sandbox/templates/<format>.js`, registering `T.build<Format>Html`, plus a `<script>` tag in `sandbox.html`. A test fails if one is missing.
- Embed data as `JSON.stringify(spec).replace(/</g, '\\u003c')`. Inside the template literal, regex and string escapes need double backslashes (`\\d`, `\\s`). The template tests compile every inline script, and ESLint's `no-useless-escape` catches some of these mistakes.
- an entry in `BUILDERS` in `sandbox.js`, and in `FORMAT_LABELS` in `ui-mount.js`
- `SAVED_INFO_PROMPT`, so that Gemini emits the format
- a sample in `tests/test-payloads.js` and a case in `tests/templates.test.mjs`
- CDN `<script>` tags pin an exact version and carry `integrity="sha384-..." crossorigin="anonymous"`. Compute the hash with `curl -s <url> | openssl dgst -sha384 -binary | openssl base64 -A`. d3 and chart.js are referenced by several templates, so update every copy. The `html-to-image` pin lives in `runtime-shim.js`.

### Notebook chip
The "Notebook" chip (`prompt-chips.js`) lets the user pick an `.ipynb`. `src/content/notebook.js` (pure, tested with `tests/fixtures/analysis.ipynb`) converts it into:
- a compact Markdown file: Markdown cells, code, truncated outputs, and DataFrame HTML as Markdown tables;
- figures extracted as PNG/JPEG files. Gemini accepts at most 10 files per prompt, so each image gets its own file up to 9; beyond that, figures are combined into labelled 2×2 sheets (`composeSheet` draws them on a canvas), and only figures past 36 are reported as not attached;
- Plotly outputs (no image in the notebook; `{dtype, bdata}` arrays are decoded) as data summaries, and ipywidgets as a short note.

To check real notebooks without committing them: `NOTEBOOK_SAMPLES="a.ipynb:b.ipynb" npm test`.

Both are attached by dispatching a synthetic `paste` with a `DataTransfer` on the composer; this was verified on gemini.google.com, where a synthetic `drop` on the editor is swallowed. An explanation prompt is then inserted for the user to send. Notebooks uploaded the normal way get a lighter Auto-UI directive when the message mentions notebook/ipynb/jupyter/colab.

### Gemini DOM coupling
Every selector that depends on Gemini's markup lives in `src/content/selectors.js`: Stop and Send button labels per UI language, response containers, code blocks, language labels and the composer. When detection breaks after a Gemini UI update, fix it there. `content.js` logs a one-time console warning when code blocks exist but no response container matches.

Gemini reuses `<code-block>` elements across chat switches and re-renders. It keeps our `data-giu-*` flags but drops the widget we inserted next to the block. Widget iframes can also vanish while the tab is hidden (background tab, or a minimized or covered window). The frames live in a closed shadow root, but that doesn't stop it. So a data flag never proves a block is handled; check `hasLiveUi(blockRoot)` (in `ui-mount.js`) instead.
- The detector re-processes blocks whose UI is gone.
- `healWidgets()` re-inserts removed iframes, at most 3 times a minute per widget.
- On `visibilitychange` to visible, `content.js` resets that budget, heals, and rescans.

When testing with Claude in Chrome, its tab group usually counts as hidden. Widgets that look empty there may be fine for a user who is looking at the tab, so confirm visually in a visible tab.
