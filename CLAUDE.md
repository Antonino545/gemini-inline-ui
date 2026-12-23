# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A Manifest V3 Chrome extension that detects code blocks in Gemini chat responses (`https://gemini.google.com/*`) and renders them inline as interactive widgets (the list is `SUPPORTED_FORMATS` in `protocol.js`). Plain JavaScript loaded directly by Chrome: there is no build step or bundler. `package.json` exists only for dev tooling.

## Commands

- First-time setup: `npm install` (installs ESLint only)
- Lint and test: `npm run check` (runs `npm run lint`, then `npm test`)
- Run a single test: `node --test --test-name-pattern="classifyCodeBlock" tests/protocol.test.mjs`
- Package for the Chrome Web Store and Gemini Skill: `npm run zip` (writes `dist/gemini-inline-ui-<version>.zip` from `manifest.json` and `src/`, plus `dist/gemini-inline-ui-skill.zip` from `gemini-skill/SKILL.md`)
- Release: bump `"version"` in `manifest.json`, `package.json` and `package-lock.json` (`npm version X.Y.Z --no-git-tag-version` does the last two), commit, then push a tag `vX.Y.Z`. `.github/workflows/release.yml` checks the tag matches `manifest.json`, runs `npm run check` and `npm run zip`, and publishes a GitHub Release with both zips. The README links to `releases/latest/download/gemini-inline-ui-skill.zip` and the update check reads `releases/latest`, so keep those names.
- After changing any colour in `src/content/content.css`: `npm run gen:light-css`, which regenerates the light-theme block at the end of that file. Never hand-edit that block.
- Libraries are bundled in `src/vendor/` (committed). After changing a version in `src/sandbox/vendor.js` and the templates: `npm run vendor`, which downloads them and checks the hashes.
- Load the extension: go to `chrome://extensions`, turn on Developer mode, click "Load unpacked" and pick the repo root. After editing a file, reload the extension and the Gemini tab.
- Manual testing: serve the **repo root** (for example `python3 -m http.server`) and open `/tests/mock-gemini.html`. It streams every sample in `tests/test-payloads.js`. Outside an extension, `ui-mount.js` falls back to `../src/bridge/host.html?...&devLocalhost=1`, which accepts localhost origins. Browsers cache these files aggressively, so use a no-cache server or hard-reload after edits. Lazy widget frames only load, and Mermaid only renders, while the page is visible.

Tests use `node:test`. `tests/protocol.test.mjs` imports `protocol.js` directly. The other tests set `globalThis.GeminiInlineUIProtocol` and then `require` the browser IIFEs to test their exported pure helpers without a DOM. Keep DOM-free logic in exported helpers so it stays testable this way.

## Architecture

### Module pattern
Every source file is an IIFE that attaches one namespace to `globalThis` (for example `GeminiInlineUIProtocol`, `GeminiInlineUISelectors`, `GeminiInlineUIDetector`, `GeminiInlineUIMount`, `GeminiInlineTemplates`, `GeminiInlineTheme`, `GeminiInlineRuntimeShim`). Files depend on each other through these globals, so **load order matters**. It is set in three places: `manifest.json` (`content_scripts.js`), `src/sandbox/sandbox.html`, and `tests/mock-gemini.html`. A new file must be added to every one of them that needs it. `protocol.js` also sets `module.exports` for the Node tests.

### Three isolation layers (the security model)
1. **Content script** (`src/content/`), in the isolated world.
   - `detector.js` finds code blocks and decides when they are finished. It renders a block early, mid-stream, when it already looks complete; otherwise it watches the Stop button and a stability debounce (`STREAM_DEBOUNCE_MS`), and falls back to rendering after 10 s of unchanged text. Finished blocks are flagged `data-giu-done` so later scans skip them. It also offers widgets for plain response content: Markdown tables (`scanTables`) and, as a button only, numbered step lists (`scanStructuredFlows`, `spec.process`); a flow otherwise comes from Gemini's own `flow` block.
     - While a block streams, `looksLikeStreamingInteractiveBlock` may guess a format and show a loading card (hiding the code). Its rules must not be looser than the final classifier's, and when the final classification is `ignore` the detector removes the card (`clearStreamingCard`). If a mounted widget errors or times out, `ui-mount.js` shows the original code under the error banner, and hides it again if a late `RENDER_OK` arrives.
     - Scans run every 150 ms while Gemini streams, so keep them cheap. `scan()` reads the Stop button once (it forces a layout) and passes it down. Classification and the early-render check are cached per block while text and settings are unchanged. Replies that yielded no flow are remembered by `contentFingerprint` and skipped until it changes.
     - `releaseLost` shows a table or reply again when the widget or button attached to it is gone, and offers it anew.
   - `ui-mount.js` builds the widget chrome and the bridge iframe. The toolbar shows a status only while loading, on an error or after an action (`setStatus`, `notice`; the state is in `data-giu-state`). `attachMenu` opens every menu, chips included, with keyboard support; one menu is open at a time (`openMenu`), it follows its button on scroll and closes on Escape or when a widget takes the focus.
     - **Fullscreen** moves the widget with `moveBefore`, so its frame is not reloaded and unsaved state survives (older Chrome falls back to a normal move, which reloads it). Templates must therefore redraw on `resize`. The widget's toolbar is the window's header. `RESIZE` is ignored meanwhile; the shim reports the height again when the width changes.
     - **Errors**: a script error after `RENDER_OK` in an `html` widget only shows a note above it (`showLateError`). Built-in formats can fail after loading (Mermaid parses late), so for them it is still a failed render.
   - `content.js` runs the `MutationObserver`. It ignores mutations inside the extension's own UI. Scans don't re-apply settings: `applySettingsToDom` skips writes when the appearance is unchanged (and our variables and classes are still on `<html>`), and scans only re-check the painted background every 2 s.
   - **Nothing in `content.css` may load by relative `url()`**: in a content-script stylesheet it resolves against gemini.google.com and Gemini's CSP blocks it. OpenDyslexic is registered from `content.js` with `FontFace` from the extension's bytes (`loadDyslexicFont`). A test enforces this.
   - `src/background/service-worker.js` also runs the update check: once a day (`chrome.alarms`) and on startup it reads GitHub's latest release, stores `{ checkedAt, latest, url }` under `giu-update`, and shows a "NEW" badge; the popup shows a Download banner. Logic lives in `src/shared/update-check.js` (loaded with `importScripts` in the worker and a `<script>` in the popup). The `checkUpdates` setting turns it off.
   - The service worker re-injects the content scripts into already-open Gemini tabs on install, reload and update. A tab can therefore run the scripts again beside an orphaned copy: `content.js` removes stale UI, and old copies must stay silent (`extensionState() === 'dead'`).
   - **Gemini enforces Trusted Types: no `innerHTML`, `outerHTML`, `insertAdjacentHTML` or `document.write` in `src/content/`.** ESLint enforces this.
2. **Bridge** (`src/bridge/`). It is a web-accessible page that checks origins and messages and relays an allow-list of message types in each direction.
3. **Sandbox** (`src/sandbox/`). It is an MV3 sandbox page with a null origin and no `chrome.*` APIs. `sandbox.js` looks up the format in `BUILDERS`, applies the theme, injects the runtime shim and the strict CSP, then mounts the result in a fresh `<iframe srcdoc>`.

### Widget document pipeline (sandbox.js)
For built-in formats the order is: parse → `build<Format>Html` → `addA11y` (not `svg`) → `theme.applyTheme` → `injectShimIntoHtml` → `vendor.localize` → `applyStrictPolicy`.
- **Bundled libraries** (`vendor.js`): templates keep the pinned CDN tags, because a widget saved with "Download .html" runs outside the extension. `localize` swaps them for `src/vendor/` files at mount, dropping `integrity`/`crossorigin` (a null-origin frame gets no CORS headers). It does the same in `html` pages for the same major version of Chart.js, D3, Mermaid and KaTeX; other libraries those pages ask for (Tailwind, three.js) still come from their CDN. KaTeX's fonts are inside its CSS as `data:` URLs.
- **Accessibility** (`templates/a11y.js`): one layer for every built-in widget. It makes the elements in `CLICKABLE` keyboard buttons, sets `aria-pressed` from `.active` on `TOGGLES`, describes charts in text, announces `LIVE` elements, restores focus after a redraw, styles sliders and focus rings, respects reduced motion, and flattens the outer card (`SHELLS`). A new template with a clickable non-button, a toggle or an outer card adds its selector there.
- **Look** (the same in every template): neutral surfaces `#131314` page, `#1b1c1d` panel, `#282a2c` control, `#37393b` border, `#4a4d50` strong border; text `#e3e3e3`, `#c4c7c5`, `#9aa0a6`. Colour is for data, the selected control and status, never for a panel. Text sizes 12, 13, 14, 16 and 20px; corners 8 (controls), 12 (panels), 999 (pills). No gradients, capital-letter labels or box inside a box.
- **Title**: the toolbar shows it (`protocol.widgetTitle`), so `sandbox.js` adds `giu-embedded` to `<html>` and `a11y.js` hides the widget's own (`TITLES`; a new template adds its class there). Titles with formulas stay in the widget. PNG exports and downloaded pages keep the title.
- **More list** (`MORE_VIEWS_JS` in `base.js`): a widget shows two or three view buttons that suit the data and puts the rest in a "More" list (`chart`, `table`, `markmap`).
- **Theme** (`src/sandbox/theme.js`): templates are authored dark-only with literal hex colours. In light mode, `toLight` remaps every colour by role. Do not add a second palette to templates.
- **Shim** (`runtime-shim.js`): runs inside the widget. It reports size and errors, exposes `window.giuState` (`initial` plus `save(obj)` for per-widget progress), and handles `EXPORT_PNG` by lazy-loading `html-to-image`.
- **Height**: the document is never shorter than its frame, so by default a widget only grows. Templates laid out purely in normal flow (most of them) set `<body data-giu-fit>` so it also shrinks. Don't use it with absolutely positioned or `vh`-sized content.
- **Gantt** (`mermaid.js`): Mermaid draws it, then `decorateGantt` adds section colours, the Today label, the milestone countdown and the hover box from Mermaid's own task data (`db.getTasks()`). Any failure there leaves the plain diagram. `ganttLayout` picks the layout by width: a legend instead of the section column in a normal chat (~550px), spread rows and top dates in fullscreen (≥1000px). The − and + buttons change its text size, not the image. Fit in a fixed-size frame (fullscreen) shows the whole diagram: a plan's rows and text adapt, other diagrams scale. `%% colors: Maths=blue, Rest=gray` inside a gantt (a comment to Mermaid) sets colours by text in task or section names (`ganttColourRules`; taught in `SKILL.md`). When those colours name at least two subjects, `plan.js` adds tabs: a row per subject (same colour = same row, gray = rest) and a week agenda whose ticks are saved as `giuState.planDone` (`<task index>.<calendar day>`); `Detail` is the plain gantt. For these plans the chips show study days left per subject instead of the countdown. `%% topics: task name = a; b` adds what to study (`ganttTopics`): shown in Week and, tickable, in the page opened by clicking a subject (`drawPlanRow`, ticks `t<task index>.<n>`). Its Go deeper button posts `INSERT_PROMPT`; `ui-mount.js` accepts it only from `mermaid` widgets and writes `planDetailPrompt` in the composer, never sending it. Subjects split into parts (`planParts`: from names like `OP Theory - Simplex`, usual words in `planKinds`, or `%% parts: OP = Theory; Exam`), one row each under an openable subject; the subject with most parts starts open. Other plans of one- or two-day tasks open on Week. `fixGanttData` reorders task data (tags first, or Mermaid crashes) and returns ids used as subject labels. `fixGanttColons` keeps colons inside task names, which Mermaid can't parse; `ganttDateError` rewrites Mermaid's "Invalid date".
- **Table**: a table of long formulas or explanations and no numeric column (`tableIsSheet`) opens as one card per row, each formula full width; Cards/Table buttons switch.
- **Graph** (`graph.js`): boxes with wrapped labels, laid out once (no live physics) for the frame's width and again when it changes. `dag`/`tree` use `graphLayers` (left to right if it fits, else top to bottom; long edges bend around boxes; cycles are cut by `graphRanks`); `force` uses d3, then `graphSeparate` and `graphClearEdges`. `graphPlaceLabels` keeps edge labels off boxes and each other.
- **Exports never happen inside the widget.** The inner frame has no `allow-downloads`, and drawing a `foreignObject` SVG from a `blob:` URL taints the canvas in its null origin (a `data:` URL does not). Templates must not add their own PNG/CSV buttons or `<a download>` (a test enforces it). The toolbar `Export ▾` menu in `ui-mount.js` saves PNG (via the shim), HTML, and CSV for `table` / `chart` / `flashcards` (`protocol.buildCsvExport`, built from the widget's current source).
- **Zoom**: `base.js` `WHEEL_ZOOM_JS` is the shared rule. A plain wheel scrolls Gemini and shows a hint; only Ctrl/⌘ + wheel or a pinch zooms. Mermaid calls `giuIsZoomWheel`; d3 zooms (graph, markmap) go through `giuGuardD3Zoom`, which also drops double-click zoom. markmap is created with `pan: false` because its wheel-pan handler blocks page scrolling.
- **Strict CSP** (`applyStrictPolicy`): adds a `<meta>` CSP. Bare `<script>` tags get a per-render nonce, and library scripts and stylesheets are allowed only by the exact URLs the template references. Scripts cannot connect to the network (`connect-src data: blob:`) or submit forms. `img-src` allows `https:`, and `PHOTO_BANNER_JS` gates `https://` URLs behind a click-to-load button (only `data:image/` loads immediately), so LLM-supplied URLs do not trigger automatic background requests.
  - Therefore templates must not use inline event-handler attributes, `eval` or `new Function`; attach listeners in script instead.
  - Raw SVG input has its `<script>` tags tagged `data-giu-untrusted` so they never receive the nonce.
- The `html` format is LLM-authored end to end. It skips the theme and strict CSP and keeps only the shim, so only the sandbox CSP in `manifest.json` limits it (that policy sets `connect-src data: blob:`).
- **Formulas in html** (`base.js` `addHtmlMath`): pages with TeX between dollars (`htmlHasMath`) and no KaTeX/MathJax of their own get KaTeX, plus an observer for text their scripts draw later. Formulas written as plain text (`f_d`, `x^2`, `sum_{k} x_k`; `plainMath`) become sub/superscripts, in SVG text too; Mermaid diagrams (not gantts) and graphs do the same. Formulas reach every format: KaTeX where the text is HTML (schema, trace, travel and recipe get it in `sandbox.js` when their data has `$...$`), Unicode symbols where it is canvas or SVG (`mathToText`/`texToPlain` for chart, plot, markmap, mermaid, graph, scene labels). Gantts are left alone.
- **Tidy** (`templates/tidy.js`): in html pages with SVG, labels that cover text, straddle a shape or leave the frame move to a free place (`labelMoves`, pure; applied with CSS `translate`, re-run at most every 250 ms). Shapes never move; `giu.scene` places its own labels.
- **giu kit** (`templates/kit.js`, drawings in `kit-scene.js`): `html` code that calls `giu.app/cards/chart/kpis/loop/meters/scene/sliders/steps/table`, or uses a `giu-` class, (`KIT_CALL_RE` in `protocol.js`) gets our standard elements, so Gemini doesn't rewrite sliders, cards and charts. It is added by `sandbox.js` before the LLM's scripts, reuses `unitOfLabel`/`groupByUnit` from `chart.js`, and those pages do follow the theme. `giuKit` is embedded as source, so it may use only its arguments and globals. Its API is documented in `SKILL.md` and `SAVED_INFO_PROMPT`; a test checks they match. It carries one more copy of the chart.js tag. `sceneLayout` is pure (pixels, labels placed with `graphPlaceLabels`); `sceneFit` moves things closer so text keeps its size; an animation passes `bounds` so the frame doesn't shake. The Skill asks for a custom main visual where the idea needs it; the kit covers the rest (plain elements styled with `:where()`, so the page's own CSS wins; `view` in `giu.app`).
- `base.js` holds what templates share: base CSS, `escapeHtml`, KaTeX (`KATEX_HEAD`, `KATEX_RENDER_JS`) and the banner photo helper (`PHOTO_BANNER_*`). Image URLs from payloads go through `sanitizeImageUrl` in `protocol.js`.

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
- Mermaid `xychart-beta` and `pie` blocks are classified as `chart` (`isMermaidChart`) and converted by `parseMermaidChart`, so every chart uses the chart widget. They are never rendered early: they have no closing bracket to show they are complete.
- arrow pipelines (`load -> clean -> …`) become `flow` widgets;
- `Q1:` / `A)` / `Answer:` lists become `quiz` widgets;
- string flow steps like `"1. Title: description"` are split into title and description.

### Prompting Gemini (Auto-UI and the Skill)
- On send, `installAutoRouter` (`prompt-chips.js`) appends what `resolveAutoPromptDirective` returns: only a short `@inline-ui` mention (`SKILL_MENTION`). Whether to add it is decided in `src/shared/prompt-intent.js` (pure): `tokenize` splits the message into words (`Intl.Segmenter`, accents removed, punctuation as breaks) and `decide` returns `{ apply, reason }`; the default is to add it. In long messages only the first and last 40 words count, so pasted text can't trigger a rule. A Gemini tool selected in the composer (`SELECTED_TOOL`, read by its icon name) pauses Auto-UI, except those in `COMPATIBLE_TOOLS` (Search). `tests/prompt-intent.test.mjs` also checks the decision against `tests/live/prompts.json`. The format instructions live in `gemini-skill/SKILL.md`, which the user imports into Gemini as a Skill.
- Users install the **shared Gemini Skill** linked in the README (`gemini.google.com/customize/skills/d/1s130QtTTFS6ZdAi5-YqvFYDlCYE1_l3v`), not the repo file. After changing `gemini-skill/SKILL.md`, the shared Skill in Gemini must be updated by hand too, or users keep the old instructions.
- `SAVED_INFO_PROMPT` (copied from the popup) is the alternative for users without the Skill.
- The Skill and the mention say they only decide how an answer looks: with the mention, Gemini used to answer about the Skill instead of the question ("what do you know about me"), or to leave out its personal context.
- Say what to use, not only what to avoid: "do not use a built-in widget" made Gemini answer "without widgets", in ASCII drawings.
- The Skill lets Gemini choose the form (text, code, real photos, widgets; never AI-generated pictures); keep its formats as suggestions and its limits few. After changing a suffix, add the old one to `OLD_SUFFIXES` in `dev-extension/capture.js`.
- The "Insert" menu (`CHIPS` in `prompt-chips.js`) is an explicit request: each choice says how to answer and which block to use, and mentions `@inline-ui` itself so Auto-UI adds nothing.
- Directives forbid Canvas because the extension can't render anything in Gemini's Canvas side panel.

When Gemini produces a new variant, add the alias in `lenient-json.js` and a case to `tests/gemini-shapes.test.mjs`, which holds real Gemini output. Don't loosen the validation in the parsers instead.

The message types are in `MESSAGE_TYPES`; `RENDER_PAYLOAD` may carry `theme` and `savedState`. A new type must also be added to the relay allow-lists in both `host.js` and `sandbox.js`.

`chrome.storage.local` holds both settings and widget progress (`giu-progress:*` keys, managed by `src/content/progress-store.js`). Code that reacts to storage changes must filter to `DEFAULT_SETTINGS` keys.

### Adding or changing a widget format
- `SUPPORTED_FORMATS`, the detection rules in `classifyCodeBlock`, and a `parseXxxSpec` in `protocol.js`
- `src/sandbox/templates/<format>.js`, registering `T.build<Format>Html`, plus a `<script>` tag in `sandbox.html`. A test fails if one is missing.
- Embed data as `JSON.stringify(spec).replace(/</g, '\\u003c')`. Inside the template literal, regex and string escapes need double backslashes (`\\d`, `\\s`). The template tests compile every inline script, and ESLint's `no-useless-escape` catches some of these mistakes.
- an entry in `BUILDERS` in `sandbox.js`, and in `FORMAT_LABELS` in `ui-mount.js`
- `gemini-skill/SKILL.md` and `SAVED_INFO_PROMPT`, so that Gemini emits the format (both deliberately leave quizzes and flashcards to Gemini's native UI), plus the README feature list
- a sample in `tests/test-payloads.js` and a case in `tests/templates.test.mjs`
- CDN `<script>` tags pin an exact version and carry `integrity="sha384-..." crossorigin="anonymous"`. Compute the hash with `curl -s <url> | openssl dgst -sha384 -binary | openssl base64 -A`. d3 and chart.js are referenced by several templates, so update every copy, the list in `vendor.js` and `src/vendor/LICENSES.md`, then run `npm run vendor`. The `html-to-image` pin lives in `runtime-shim.js`. `tests/vendor.test.mjs` fails if they differ.

### Notebook chip
The "Notebook" chip (`prompt-chips.js`) lets the user pick an `.ipynb`. `src/content/notebook.js` (pure, tested with `tests/fixtures/analysis.ipynb`) converts it into:
- a compact Markdown file: Markdown cells, code, truncated outputs, and DataFrame HTML as Markdown tables;
- figures extracted as PNG/JPEG files. Gemini accepts at most 10 files per prompt, so each image gets its own file up to 9; beyond that, figures are combined into labelled 2×2 sheets (`composeSheet` draws them on a canvas), and only figures past 36 are reported as not attached;
- Plotly outputs (no image in the notebook; `{dtype, bdata}` arrays are decoded) as data summaries, and ipywidgets as a short note.

To check real notebooks without committing them: `NOTEBOOK_SAMPLES="a.ipynb:b.ipynb" npm test`.

Both are attached by dispatching a synthetic `paste` with a `DataTransfer` on the composer; this was verified on gemini.google.com, where a synthetic `drop` on the editor is swallowed. An explanation prompt is then inserted for the user to send. 
### Live testing (developer only)
`dev-extension/` is a separate extension that saves real Gemini replies. It never ships: `npm run zip` packs only `manifest.json` and `src/`.
- `npm run dev-ext` builds `dist/dev-extension` (load it unpacked next to the main extension). Rebuild and reload it after changing `tests/live/prompts.json`, `selectors.js`, `detector.js` or `protocol.js`.
- Its popup copies a test prompt and saves each recognised turn to `~/Downloads/giu-tests/<ID>_<time>.json`. Turns are matched by prompt text; the ID is never sent to Gemini. Gemini's user-message selectors are in `capture.js`.
- Captures also record what Gemini showed itself (`native`: images, frames, custom element names), so a Canvas or built-in simulator can be spotted.
- `npm run replay [folder]` runs the captures through the current classifier, parsers and templates, and writes `dist/replay/report.md`. Serve the repo root and open `/tests/replay.html` to look at the widgets.
- Where to fix: Gemini chose the wrong format → `SKILL.md`; wrong detection → `classifyCodeBlock`; data lost or rejected → `lenient-json.js`; bad look or behaviour → the template; wrong facts → Gemini, just note it.
- Turn real failures into anonymised cases in `tests/gemini-shapes.test.mjs`. Never commit captures. Prompt IDs are never reused: a changed prompt gets a new ID.
- Add a format only when three different real prompts need it and no existing format fits.
- The replay can't see streaming flicker, stuck cards, or widgets lost on a chat switch: check those by hand.

### Gemini DOM coupling
Every selector that depends on Gemini's markup lives in `src/content/selectors.js`: Stop and Send button labels per UI language, response containers, code blocks, language labels and the composer. When detection breaks after a Gemini UI update, fix it there. `content.js` logs a one-time console warning when code blocks exist but no response container matches for 5 s (code in the user's own message, `NOT_REPLY`, doesn't count). The popup shows the same thing: it sends `GIU_HEALTH` to the tab, `content.js` answers with counts and settings (never chat text), and `src/shared/health.js` turns that into a status line and the "Copy diagnostics" text.

Two more Gemini shapes are handled before detection:
- The Skill, `SAVED_INFO_PROMPT` and the Insert menu ask for Mermaid code in blocks labelled `diagram`, never `mermaid`, so Gemini doesn't draw them itself; `MERMAID_START_RE` recognises the content, so an ASCII drawing with that label is left alone. When a reply is labelled `mermaid` anyway, Gemini draws it (`mermaid-code-block`, with a hidden `pre > code` copy of the source). Only gantt, `pie` and `xychart-beta` replace that card (`replacesNativeMermaid`); other diagrams are left alone.
- A citation right after a closing fence (```` ```[cite: 1] ````) leaves the fence open, so one code block swallows the rest of the reply. `splitRunOnFences` splits it and `mountRepaired` puts one plain `pre > code` per block (and the text between) in its place.

Gemini reuses `<code-block>` elements across chat switches and re-renders. It keeps our `data-giu-*` flags but drops the widget we inserted next to the block. Widget iframes can also vanish while the tab is hidden (background tab, or a minimized or covered window). The frames live in a closed shadow root, but that doesn't stop it. So a data flag never proves a block is handled; check `hasLiveUi(blockRoot)` (in `ui-mount.js`) instead.
- The detector re-processes blocks whose UI is gone.
- `ui-mount.js` watches each shadow root: when a frame is removed (Claude in Chrome does this to control the tab) it shows "This widget is paused" (`frameGone`) and puts the frame back after a growing wait (`AWAY_DELAYS_MS`), without ever giving up.
- On `visibilitychange` to visible, `content.js` calls `healWidgets(true)` (frames back at once) and rescans.

When testing with Claude in Chrome, its tab group usually counts as hidden. Widgets that look empty there may be fine for a user who is looking at the tab, so confirm visually in a visible tab.
