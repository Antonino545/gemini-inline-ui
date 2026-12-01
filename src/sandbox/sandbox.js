(function () {
  'use strict';

  const protocol = globalThis.GeminiInlineUIProtocol;
  const templates = globalThis.GeminiInlineTemplates;
  const runtimeShim = globalThis.GeminiInlineRuntimeShim;
  const theme = globalThis.GeminiInlineTheme;

  if (!protocol || !templates || !runtimeShim || !theme) {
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
    parseRecipeSpec
  } = protocol;

  const params = new URLSearchParams(window.location.search);
  const instanceId = params.get('instanceId') || '';
  if (!instanceId) {
    return;
  }

  let currentInnerFrame = null;
  let lastPayload = null;
  let lastStandaloneHtml = null;

  function postToHost(message) {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(message, '*');
    }
  }

  function injectShimIntoHtml(rawHtml, id, savedState) {
    const shim = runtimeShim.getShimScript(id, savedState);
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
  const BUILDERS = {
    flashcards: (code) => fromParsed(parseFlashcards(code), 'cards', templates.buildFlashcardsHtml),
    markmap: (code) => ({ ok: true, html: templates.buildMarkmapHtml(code) }),
    mermaid: (code) => ({ ok: true, html: templates.buildMermaidHtml(code) }),
    chart: (code) => fromParsed(parseChartSpec(code), 'spec', templates.buildChartHtml),
    graph: (code) => fromParsed(parseGraphSpec(code), 'spec', templates.buildGraphHtml),
    table: (code) => fromParsed(parseTableSpec(code), 'spec', templates.buildTableHtml),
    flow: (code) => fromParsed(parseFlowSpec(code), 'spec', templates.buildFlowHtml),
    metrics: (code) => fromParsed(parseMetricsSpec(code), 'spec', templates.buildMetricsHtml),
    quiz: (code) => fromParsed(parseQuizSpec(code), 'spec', templates.buildQuizHtml),
    schema: (code) => fromParsed(parseSchemaSpec(code), 'spec', templates.buildSchemaHtml),
    plot: (code) => fromParsed(parsePlotSpec(code), 'spec', templates.buildPlotHtml),
    trace: (code) => fromParsed(parseTraceSpec(code), 'spec', templates.buildTraceHtml),
    travel: (code) => fromParsed(parseTravelSpec(code), 'spec', templates.buildTravelHtml),
    recipe: (code) => fromParsed(parseRecipeSpec(code), 'spec', templates.buildRecipeHtml),
    // Raw LLM SVG is embedded as markup: mark its scripts so the strict policy's nonce never
    // reaches them (only bare <script> tags, i.e. ours, get the nonce).
    svg: (code) => ({ ok: true, html: templates.buildSvgHtml(code.replace(/<script\b/gi, '<script data-giu-untrusted')) })
  };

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
        // Formulas first: what the other parts add must not look like the page's own.
        const mathPage = templates.htmlHasMath(code) ? templates.addHtmlMath(kitPage, insert) : kitPage;
        const kitDoc = theme.applyTheme(templates.addTidy(mathPage, insert), {
          theme: payload.theme,
          palette: payload.palette,
          font: payload.font
        });
        return { ok: true, html: injectShimIntoHtml(kitDoc, instanceId, payload.savedState), standalone: kitDoc };
      }
      const page = templates.addTidy(templates.addHtmlMath(code, runtimeShim.insertIntoFullDocument), runtimeShim.insertIntoFullDocument);
      const withShim = injectShimIntoHtml(page, instanceId, payload.savedState);
      return {
        ok: true,
        html: theme.applyFont(withShim, payload.font),
        standalone: theme.applyFont(page, payload.font)
      };
    }

    const built = builder(code);
    if (!built.ok) {
      return built;
    }
    const themed = theme.applyTheme(built.html, {
      theme: payload.theme,
      palette: payload.palette,
      font: payload.font
    });
    const withShim = injectShimIntoHtml(themed, instanceId, payload.savedState);
    // `standalone` is what "Download .html" saves: the rendered widget without the shim,
    // which only makes sense inside the extension.
    return { ok: true, html: runtimeShim.applyStrictPolicy(withShim, newNonce()), standalone: themed };
  }

  function mountPayload(payload) {
    lastPayload = payload;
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

  window.addEventListener('message', (event) => {
    if (event.source === window.parent) {
      const check = validateMessage(event.data, instanceId);
      if (!check.ok) {
        return;
      }
      const msg = check.value;
      if (msg.type === MESSAGE_TYPES.RENDER_PAYLOAD) {
        mountPayload(msg);
      } else if (msg.type === MESSAGE_TYPES.RELOAD && lastPayload) {
        mountPayload(lastPayload);
      } else if (
        (msg.type === MESSAGE_TYPES.EXPORT_PNG || msg.type === MESSAGE_TYPES.FREEZE_SNAPSHOT) &&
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
      if (
        msg.type === MESSAGE_TYPES.RENDER_OK ||
        msg.type === MESSAGE_TYPES.RENDER_ERROR ||
        msg.type === MESSAGE_TYPES.STATE_SAVE ||
        msg.type === MESSAGE_TYPES.INSERT_PROMPT ||
        msg.type === MESSAGE_TYPES.EXPORT_RESULT ||
        msg.type === MESSAGE_TYPES.FREEZE_SNAPSHOT_RESULT
      ) {
        postToHost(msg);
      }
    }
  });

  postToHost(createMessage(MESSAGE_TYPES.BRIDGE_READY, { instanceId }));
})();
