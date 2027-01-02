(function () {
  'use strict';

  const protocol = globalThis.GeminiInlineUIProtocol;
  const templates = globalThis.GeminiInlineTemplates;
  const runtimeShim = globalThis.GeminiInlineRuntimeShim;
  const theme = globalThis.GeminiInlineTheme;
  const vendor = globalThis.GeminiInlineVendor;

  if (!protocol || !templates || !runtimeShim || !theme || !vendor) {
    return;
  }

  const {
    MESSAGE_TYPES,
    clampHeight,
    createMessage,
    validateMessage,
    parseFlashcards,
    parseChartSpec,
    parseGraphSpec,
    parseTableSpec,
    parseFlowSpec,
    parseMetricsSpec,
    parseQuizSpec,
    parseSchemaSpec,
    parsePlotSpec,
    parseTraceSpec,
    parseTravelSpec,
    parseRecipeSpec,
    parseUiSpec,
    mayLookUp
  } = protocol;

  const params = new URLSearchParams(window.location.search);
  const instanceId = params.get('instanceId') || '';
  if (!instanceId) {
    return;
  }

  // Libraries come from the extension itself, so widgets work offline and call no CDN.
  const vendorBase = new URL('../vendor/', window.location.href).href;

  let currentInnerFrame = null;
  let lastPayload = null;
  let lastStandaloneHtml = null;

  function postToHost(message) {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(message, '*');
    }
  }

  function injectShimIntoHtml(rawHtml, id, savedState) {
    const shim = runtimeShim.getShimScript(id, savedState, vendorBase);
    const trimmed = String(rawHtml || '').trim();
    const isFullDoc = /<!doctype\s+html|<html[\s>]/i.test(trimmed);

    if (isFullDoc) {
      return runtimeShim.insertIntoFullDocument(trimmed, shim);
    }

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>${templates.BASE_DARK_CSS} body { padding: 14px; }</style>
  ${shim}
</head>
<body>
  ${trimmed}
</body>
</html>`;
  }

  function newNonce() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return btoa(String.fromCharCode.apply(null, bytes)).replace(/[^A-Za-z0-9]/g, '');
  }

  function fromParsed(parsed, key, build) {
    return parsed.ok ? { ok: true, html: build(parsed[key]) } : { ok: false, error: parsed.error };
  }

  // Built-in formats: LLM output is data (JSON/markdown/diagram text) rendered by our own template.
  // Mermaid and the outline parser read their source themselves: TeX becomes plain text first.
  // Everything else is drawn by addRichText, on the finished widget.
  const untex = (v) => globalThis.GeminiInlineUIRichText.untexAll(v);
  const mathDiagram = (code) => (/^\s*gantt\b/m.test(code) ? code : untex(code));
  const mathOutline = (code) => code.split('\n').map(untex).join('\n');

  const BUILDERS = {
    flashcards: (code) => fromParsed(parseFlashcards(code), 'cards', templates.buildFlashcardsHtml),
    markmap: (code) => ({ ok: true, html: templates.buildMarkmapHtml(mathOutline(code)) }),
    mermaid: (code) => ({ ok: true, html: templates.buildMermaidHtml(mathDiagram(code)) }),
    chart: (code) => fromParsed(parseChartSpec(code), 'spec', (spec) => templates.buildChartHtml(spec)),
    graph: (code) => fromParsed(parseGraphSpec(code), 'spec', (spec) => templates.buildGraphHtml(spec)),
    table: (code) => fromParsed(parseTableSpec(code), 'spec', templates.buildTableHtml),
    flow: (code) => fromParsed(parseFlowSpec(code), 'spec', templates.buildFlowHtml),
    metrics: (code) => fromParsed(parseMetricsSpec(code), 'spec', templates.buildMetricsHtml),
    quiz: (code) => fromParsed(parseQuizSpec(code), 'spec', templates.buildQuizHtml),
    schema: (code) => fromParsed(parseSchemaSpec(code), 'spec', templates.buildSchemaHtml),
    plot: (code) => fromParsed(parsePlotSpec(code), 'spec', (spec) => templates.buildPlotHtml(spec)),
    trace: (code) => fromParsed(parseTraceSpec(code), 'spec', templates.buildTraceHtml),
    travel: (code) => fromParsed(parseTravelSpec(code), 'spec', templates.buildTravelHtml),
    recipe: (code) => fromParsed(parseRecipeSpec(code), 'spec', templates.buildRecipeHtml),
    ui: (code, payload) => fromParsed(parseUiSpec(code), 'spec', (spec) => templates.buildUiHtml(spec, { streaming: Boolean(payload && payload.streaming) })),
    // Raw LLM SVG is embedded as markup: mark its scripts so the strict policy's nonce never
    // reaches them (only bare <script> tags, i.e. ours, get the nonce).
    svg: (code) => ({ ok: true, html: templates.buildSvgHtml(code.replace(/<script\b/gi, '<script data-giu-untrusted')) })
  };

  // The toolbar already shows the title (ui-mount.js), so the widget hides its own.
  function embedded(html, payload) {
    // giu-bare: no page background, so Gemini's own shows through. The scheme must match the frames
    // around it, or Chrome paints an opaque page. Saved pages and pictures keep the background.
    // A page that paints its own background needs it: its text colours are chosen for it.
    const own = payload.format === 'html' && /(?:^|[\s,}>])(?:html|body)\b[^{}]*\{[^}]*\bbackground(?:-color)?\s*:\s*(?!#131314|transparent|none)/i.test(payload.code);
    // giu-auto-images: photos and maps load without a click. Only here, so a saved page still asks.
    const names = [own ? '' : 'giu-bare', payload.autoImages ? 'giu-auto-images' : '', protocol.widgetTitle(payload.format, payload.code).ownTitle ? 'giu-embedded' : ''].filter(Boolean).join(' ');
    if (!names) return html;
    const marked = /<html\s[^>]*\bclass=["']/i.test(html)
      ? html.replace(/(<html\s[^>]*\bclass=["'])/i, `$1${names} `)
      : html.replace(/<html(?=[\s>])/i, `<html class="${names}"`);
    const style = `<style>html.giu-bare { color-scheme: ${payload.theme === 'light' ? 'light' : 'dark'} !important; } html.giu-bare, html.giu-bare > body { background: transparent !important; }</style>`;
    return runtimeShim.insertIntoFullDocument(marked, style);
  }

  function buildDocumentForPayload(payload) {
    const code = payload.code || '';
    const builder = BUILDERS[payload.format];

    if (!builder) {
      // 'html': the LLM wrote the whole page, so it keeps its own colours and policy,
      // while still honouring the user's selected UI font.
      // With the giu kit it is drawn from our standard elements, so it follows the theme too.
      if (templates.usesKit(code)) {
        const insert = runtimeShim.insertIntoFullDocument;
        const kitPage = templates.addKit(code, insert);
        const mathPage = templates.addRichText(kitPage, insert, code);
        const kitDoc = theme.applyTheme(templates.addTidy(mathPage, insert), {
          theme: payload.theme,
          palette: payload.palette,
          font: payload.font
        });
        return { ok: true, html: vendor.localize(injectShimIntoHtml(embedded(kitDoc, payload), instanceId, payload.savedState), vendorBase), standalone: kitDoc };
      }
      const page = templates.addTidy(templates.addRichText(code, runtimeShim.insertIntoFullDocument, code), runtimeShim.insertIntoFullDocument);
      const withShim = injectShimIntoHtml(page, instanceId, payload.savedState);
      return {
        ok: true,
        html: vendor.localize(theme.applyFont(withShim, payload.font), vendorBase),
        standalone: theme.applyFont(page, payload.font)
      };
    }

    const built = builder(code, payload);
    if (!built.ok) {
      return built;
    }
    // A `ui` block still being written may gain a formula later.
    built.html = templates.addRichText(built.html, runtimeShim.insertIntoFullDocument, payload.streaming ? '"math"' : code);
    if (payload.format !== 'svg') built.html = templates.addA11y(built.html, runtimeShim.insertIntoFullDocument);
    const themed = theme.applyTheme(built.html, {
      theme: payload.theme,
      palette: payload.palette,
      font: payload.font
    });
    const withShim = vendor.localize(injectShimIntoHtml(embedded(themed, payload), instanceId, payload.savedState), vendorBase);
    // `standalone` is what "Download .html" saves: the rendered widget without the shim,
    // which only makes sense inside the extension. It keeps the CDN tags for the same reason.
    return { ok: true, html: runtimeShim.applyStrictPolicy(withShim, newNonce(), vendorBase), standalone: themed };
  }

  function mountPayload(payload) {
    lastPayload = payload;
    whole = null;
    chess = templates.uiNeedsChess(payload.code || '');
    document.documentElement.style.colorScheme = payload.theme === 'light' ? 'light' : 'dark';
    const built = buildDocumentForPayload(payload);
    lastStandaloneHtml = built.ok ? built.standalone : null;

    if (currentInnerFrame && currentInnerFrame.parentNode) {
      currentInnerFrame.parentNode.removeChild(currentInnerFrame);
      currentInnerFrame = null;
    }

    if (!built.ok) {
      postToHost(
        createMessage(MESSAGE_TYPES.RENDER_ERROR, {
          instanceId,
          message: built.error,
          line: null
        })
      );
      return;
    }

    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups allow-modals');
    frame.setAttribute('title', 'Gemini Generated Widget');
    frame.srcdoc = built.html;
    currentInnerFrame = frame;
    document.body.appendChild(frame);
  }

  // Gemini is still writing: hand the longer spec to the widget on screen, which patches itself.
  let whole = null; // the finished spec, for a widget that is still loading
  let chess = false; // whether the widget on screen has the chess code
  function updatePayload(msg) {
    if (!lastPayload || lastPayload.format !== 'ui') return;
    const parsed = parseUiSpec(msg.code);
    lastPayload = Object.assign({}, lastPayload, { code: msg.code, streaming: !msg.done });
    if (!parsed.ok || !currentInnerFrame || templates.uiNeedsChess(msg.code) !== chess) {
      if (msg.done || parsed.ok) mountPayload(lastPayload);
      return;
    }
    whole = { channel: protocol.CHANNEL, instanceId, type: MESSAGE_TYPES.UPDATE_PAYLOAD, spec: parsed.spec, done: msg.done };
    currentInnerFrame.contentWindow.postMessage(whole, '*');
    if (msg.done) {
      const built = buildDocumentForPayload(lastPayload);
      if (built.ok) lastStandaloneHtml = built.standalone;
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source === window.parent) {
      const check = validateMessage(event.data, instanceId);
      if (!check.ok) {
        return;
      }
      const msg = check.value;
      if (msg.type === MESSAGE_TYPES.RENDER_PAYLOAD) {
        mountPayload(msg);
      } else if (msg.type === MESSAGE_TYPES.UPDATE_PAYLOAD) {
        updatePayload(msg);
      } else if (msg.type === MESSAGE_TYPES.RELOAD && lastPayload) {
        mountPayload(lastPayload);
      } else if (
        (msg.type === MESSAGE_TYPES.EXPORT_PNG || msg.type === MESSAGE_TYPES.FREEZE_SNAPSHOT || msg.type === MESSAGE_TYPES.LOOKUP_RESULT) &&
        currentInnerFrame &&
        currentInnerFrame.contentWindow
      ) {
        currentInnerFrame.contentWindow.postMessage(msg, '*');
      } else if (msg.type === MESSAGE_TYPES.EXPORT_HTML && lastStandaloneHtml) {
        postToHost(createMessage(MESSAGE_TYPES.EXPORT_HTML_RESULT, { instanceId, html: lastStandaloneHtml }));
      }
      return;
    }

    if (currentInnerFrame && event.source === currentInnerFrame.contentWindow) {
      const data = event.data;
      if (!data || typeof data !== 'object') {
        return;
      }

      if (data.type === MESSAGE_TYPES.RESIZE) {
        const clamped = clampHeight(data.height);
        if (clamped === null) {
          return;
        }
        const normalized = createMessage(MESSAGE_TYPES.RESIZE, {
          instanceId,
          height: clamped
        });
        if (validateMessage(normalized, instanceId).ok) {
          postToHost(normalized);
        }
        return;
      }

      const check = validateMessage(data, instanceId);
      if (!check.ok) {
        return;
      }
      const msg = check.value;
      // Updates sent before the widget was listening.
      if (msg.type === MESSAGE_TYPES.RENDER_OK && whole) currentInnerFrame.contentWindow.postMessage(whole, '*');
      if (msg.type === MESSAGE_TYPES.LOOKUP && !(lastPayload && mayLookUp(lastPayload.format, msg.kind))) {
        return;
      }
      if (
        msg.type === MESSAGE_TYPES.LOOKUP ||
        msg.type === MESSAGE_TYPES.RENDER_OK ||
        msg.type === MESSAGE_TYPES.RENDER_ERROR ||
        msg.type === MESSAGE_TYPES.STATE_SAVE ||
        msg.type === MESSAGE_TYPES.INSERT_PROMPT ||
        msg.type === MESSAGE_TYPES.ESCAPE_PRESSED ||
        msg.type === MESSAGE_TYPES.EXPORT_RESULT ||
        msg.type === MESSAGE_TYPES.FREEZE_SNAPSHOT_RESULT
      ) {
        postToHost(msg);
      }
    }
  });

  postToHost(createMessage(MESSAGE_TYPES.BRIDGE_READY, { instanceId }));
})();
