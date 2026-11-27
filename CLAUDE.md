# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A Manifest V3 Chrome extension that detects code blocks in Gemini chat responses (`https://gemini.google.com/*`) and renders them inline as interactive widgets (HTML/SVG, Mermaid, Markmap, Chart.js charts, tables, flashcards, flow and metrics cards, graphs). Plain JavaScript: no build step, no bundler, no `package.json`, no dependencies.

## Commands

- Run all unit tests (Node's built-in runner): `node --test tests/`
- Run a single test: `node --test --test-name-pattern="classifyCodeBlock" tests/protocol.test.mjs`
- `tests/protocol.test.mjs` imports `protocol.js` directly. `tests/runtime.test.mjs` sets `globalThis.GeminiInlineUIProtocol` and then `require`s the browser IIFEs (`detector.js`, `runtime-shim.js`), so it can test their exported pure helpers without a DOM. Keep DOM-free logic in exported helpers like `shouldFinalize` and `insertIntoFullDocument` so it stays testable this way.
- Load the extension: go to `chrome://extensions`, turn on Developer mode, click "Load unpacked" and pick the repo root. After editing a file, reload the extension and the Gemini tab.
- Manual streaming simulation: serve the **repo root** (for example `python3 -m http.server`) and open `/tests/mock-gemini.html`. It loads `src/` through relative `../src/...` paths, and outside an extension `ui-mount.js` falls back to `../src/bridge/host.html?...&devLocalhost=1`, which makes the bridge accept localhost origins. Sample payloads are in `tests/test-payloads.js`.

## Architecture

### Module pattern
Every source file is an IIFE that attaches one namespace to `globalThis` (for example `GeminiInlineUIProtocol`, `GeminiInlineUIDetector`, `GeminiInlineUIMount`, `GeminiInlineUIChips`, `GeminiInlineTemplates`, `GeminiInlineRuntimeShim`). Files depend on each other through these globals, so **load order matters**. It is set in `manifest.json` (`content_scripts.js`), `src/bridge/host.html` and `src/sandbox/sandbox.html`. `src/shared/protocol.js` also sets `module.exports` so the Node tests can import it. Keep that dual export when you edit it.

### Three isolation layers (the security model)
Gemini enforces a strict CSP and Trusted Types, so untrusted LLM output never touches the Gemini DOM:

1. **Content script** (`src/content/`), in the isolated world. `detector.js` scans `code-block` and `pre > code` elements, reads the language label from Gemini's header DOM, and waits for streaming to finish (the Stop button, `aria-busy`, and a 900 ms stability debounce) before it calls `classifyCodeBlock`. `content.js` wires the detector to `ui-mount.js` and runs a debounced `MutationObserver` over `document.body`. `ui-mount.js` builds widget chrome (Code/UI toggle, Reload, Fullscreen, Download) and an iframe pointing at the bridge. **Rule: no `innerHTML`, `outerHTML` or `insertAdjacentHTML` in `src/content/`** (Trusted Types). Build DOM with `createElement` and `textContent`.
2. **Bridge** (`src/bridge/host.html` + `host.js`). It is a web-accessible extension page. It checks the parent origin (`isAllowedHostOrigin`) and every message (`validateMessage`), queues messages until the sandbox reports `BRIDGE_READY`, and relays only the allowed message types in each direction.
3. **Sandbox** (`src/sandbox/`). It is an MV3 `sandbox` page with a `null` origin and no `chrome.*` APIs, running under its own CSP in `manifest.json` (which allows specific CDNs). `sandbox.js` sends each format to a parser in `protocol.js` and a builder in `templates.js`, injects `runtime-shim.js` (it reports height with ResizeObserver and sends RENDER_OK/RENDER_ERROR), and mounts the result in a fresh inner `<iframe srcdoc>`.

### Message protocol (`src/shared/protocol.js`)
This file is the single source of truth. It holds `CHANNEL` (`GEMINI_INLINE_UI_V1`), `MESSAGE_TYPES`, `SUPPORTED_FORMATS`, `DEFAULT_SETTINGS` (shared with the popup through `chrome.storage.local`), `SAVED_INFO_PROMPT`, `classifyCodeBlock` (it decides the format and whether the block renders automatically or gets a "Render UI" button), and the compact-spec parsers (`parseChartSpec`, `parseTableSpec`, `parseFlowSpec` and the rest). Every message carries `channel` and `instanceId` and is checked at each hop.

### Adding or changing a widget format
You usually have to touch all of these together:
- `SUPPORTED_FORMATS`, the detection rules in `classifyCodeBlock`, and a `parseXxxSpec` in `protocol.js`
- a `buildXxxHtml` in `templates.js`. The spec is embedded as `JSON.stringify(spec).replace(/</g, '\\u003c')`; keep that escaping.
- the dispatch branch in `sandbox.js`
- `FORMAT_LABELS` in `ui-mount.js`
- the sandbox CSP in `manifest.json`, if the format needs a new CDN
- CDN `<script>` tags in `templates.js` pin an exact version and carry `integrity="sha384-..." crossorigin="anonymous"`. When you bump a version, recompute the hash: `curl -s <url> | openssl dgst -sha384 -binary | openssl base64 -A`. The same URL appears in more than one template (d3, chart.js), so update every copy.
- `SAVED_INFO_PROMPT`, the prompt users paste into a Gem (copied from the popup), so that Gemini emits the format
- tests in `tests/protocol.test.mjs` and a payload in `tests/test-payloads.js`

### Gemini DOM coupling
`detector.js` and `prompt-chips.js` depend on Gemini's markup: the `code-block` element, `.code-block-decoration`, `model-response`, and the Stop button's `aria-label` (which is matched in English and Italian). When detection breaks after a Gemini UI update, look at these selectors first.
