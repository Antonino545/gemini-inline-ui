(function () {
  'use strict';

  const protocol = globalThis.GeminiInlineUIProtocol;
  const templates = globalThis.GeminiInlineTemplates;
  const runtimeShim = globalThis.GeminiInlineRuntimeShim;

  if (!protocol || !templates || !runtimeShim) {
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
    parseQuizSpec
  } = protocol;

  const params = new URLSearchParams(window.location.search);
  const instanceId = params.get('instanceId') || '';
  if (!instanceId) {
    return;
  }

  let currentInnerFrame = null;
  let lastPayload = null;

  function postToHost(message) {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(message, '*');
    }
  }

  function injectShimIntoHtml(rawHtml, id) {
    const shim = runtimeShim.getShimScript(id);
    const trimmed = String(rawHtml || '').trim();
    const isFullDoc = /<!doctype\s+html|<html[\s>]/i.test(trimmed);

    if (isFullDoc) {
      if (/<head[^>]*>/i.test(trimmed)) {
        return trimmed.replace(/<head[^>]*>/i, (match) => `${match}\n${shim}`);
      }
      if (/<body[^>]*>/i.test(trimmed)) {
        return trimmed.replace(/<body[^>]*>/i, (match) => `${shim}\n${match}`);
      }
      return `${shim}\n${trimmed}`;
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

  function buildDocumentForPayload(payload) {
    const format = payload.format;
    const code = payload.code || '';

    if (format === 'flashcards') {
      const parsed = parseFlashcards(code);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      return { ok: true, html: injectShimIntoHtml(templates.buildFlashcardsHtml(parsed.cards), instanceId) };
    }

    if (format === 'markmap') {
      return { ok: true, html: injectShimIntoHtml(templates.buildMarkmapHtml(code), instanceId) };
    }

    if (format === 'mermaid') {
      return { ok: true, html: injectShimIntoHtml(templates.buildMermaidHtml(code), instanceId) };
    }

    if (format === 'chart') {
      const parsed = parseChartSpec(code);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      return { ok: true, html: injectShimIntoHtml(templates.buildChartHtml(parsed.spec), instanceId) };
    }

    if (format === 'graph') {
      const parsed = parseGraphSpec(code);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      return { ok: true, html: injectShimIntoHtml(templates.buildGraphHtml(parsed.spec), instanceId) };
    }

    if (format === 'table') {
      const parsed = parseTableSpec(code);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      return { ok: true, html: injectShimIntoHtml(templates.buildTableHtml(parsed.spec), instanceId) };
    }

    if (format === 'flow') {
      const parsed = parseFlowSpec(code);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      return { ok: true, html: injectShimIntoHtml(templates.buildFlowHtml(parsed.spec), instanceId) };
    }

    if (format === 'metrics') {
      const parsed = parseMetricsSpec(code);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      return { ok: true, html: injectShimIntoHtml(templates.buildMetricsHtml(parsed.spec), instanceId) };
    }

    if (format === 'quiz') {
      const parsed = parseQuizSpec(code);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      return { ok: true, html: injectShimIntoHtml(templates.buildQuizHtml(parsed.spec), instanceId) };
    }

    if (format === 'svg') {
      return { ok: true, html: injectShimIntoHtml(templates.buildSvgHtml(code), instanceId) };
    }

    return { ok: true, html: injectShimIntoHtml(code, instanceId) };
  }

  function mountPayload(payload) {
    lastPayload = payload;
    const built = buildDocumentForPayload(payload);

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
      if (msg.type === MESSAGE_TYPES.RENDER_OK || msg.type === MESSAGE_TYPES.RENDER_ERROR) {
        postToHost(msg);
      }
    }
  });

  postToHost(createMessage(MESSAGE_TYPES.BRIDGE_READY, { instanceId }));
})();
