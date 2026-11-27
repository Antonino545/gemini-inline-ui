(function (root) {
  'use strict';

  const protocol = root.GeminiInlineUIProtocol;
  const S = root.GeminiInlineUISelectors;
  if (!protocol || !S) {
    return;
  }

  const { classifyCodeBlock, looksLikeStreamingInteractiveBlock, DEFAULT_SETTINGS } = protocol;
  const STREAM_DEBOUNCE_MS = 900;
  // If a block's text has not changed for this long, finalize it even when the page still
  // looks like it is generating. Guards against Stop-button selectors that never clear
  // (unmatched UI language, another "Stop" button on the page, Gemini markup changes).
  const STUCK_FINALIZE_MS = 10000;

  // Pure decision used by checkStable; exported for tests.
  // Finalizes when generation ends, when the block itself is already complete (e.g. closed
  // tag, valid JSON, or Gemini has moved on to content after it), or after STUCK_FINALIZE_MS.
  function shouldFinalize(generationActive, msSinceLastChange, blockComplete) {
    return !generationActive || Boolean(blockComplete) || msSinceLastChange >= STUCK_FINALIZE_MS;
  }

  const OWN_UI_RE = /\bgiu-(?:widget|loading-card|streaming-pill|manual-bar|manual-render-btn)\b/;
  const FORMAT_PARSERS = {
    flashcards: 'parseFlashcards',
    chart: 'parseChartSpec',
    graph: 'parseGraphSpec',
    table: 'parseTableSpec',
    flow: 'parseFlowSpec',
    metrics: 'parseMetricsSpec',
    quiz: 'parseQuizSpec',
    schema: 'parseSchemaSpec'
  };

  function hasMeaningfulContent(node) {
    if (!node) return false;
    if (node.nodeType === 3) {
      return /\S/.test(node.textContent || '');
    }
    if (node.nodeType !== 1) return false;
    if (OWN_UI_RE.test(node.className || '')) return false;
    if (node.tagName === 'CODE-BLOCK' || node.tagName === 'PRE' || node.tagName === 'TABLE') {
      return true;
    }
    return /\S/.test(node.textContent || '');
  }

  function hasContentAfterBlock(blockRoot) {
    const msgContainer = blockRoot && blockRoot.closest ? blockRoot.closest(S.MODEL_RESPONSE) : null;
    if (!msgContainer) return false;
    let cur = blockRoot;
    while (cur && cur !== msgContainer) {
      let sib = cur.nextSibling;
      while (sib) {
        if (hasMeaningfulContent(sib)) {
          return true;
        }
        sib = sib.nextSibling;
      }
      cur = cur.parentNode;
    }
    return false;
  }

  function isBlockCompleteForEarlyRender(format, text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return false;
    if (format === 'html') {
      if (/<!doctype\s+html|<html[\s>]/i.test(trimmed)) {
        return /<\/html>\s*$/i.test(trimmed) || /<\/body>\s*$/i.test(trimmed);
      }
      const openScripts = (trimmed.match(/<script\b/gi) || []).length;
      const closeScripts = (trimmed.match(/<\/script>/gi) || []).length;
      const openStyles = (trimmed.match(/<style\b/gi) || []).length;
      const closeStyles = (trimmed.match(/<\/style>/gi) || []).length;
      return openScripts === closeScripts && openStyles === closeStyles && />\s*$/.test(trimmed);
    }
    if (format === 'svg') {
      return /<\/svg>\s*$/i.test(trimmed);
    }
    const parserName = FORMAT_PARSERS[format];
    if (parserName && typeof protocol[parserName] === 'function') {
      return /[}\]]\s*$/.test(trimmed) && Boolean(protocol[parserName](trimmed).ok);
    }
    return false;
  }

  function isBlockLikelyComplete(format, text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return false;
    if (format === 'html' && /<!doctype\s+html|<html[\s>]/i.test(trimmed)) {
      return /<\/html>\s*$/i.test(trimmed) || /<\/body>\s*$/i.test(trimmed);
    }
    if (format === 'svg') {
      return /<\/svg>\s*$/i.test(trimmed);
    }
    if (
      format === 'schema' ||
      format === 'chart' ||
      format === 'graph' ||
      format === 'table' ||
      format === 'flow' ||
      format === 'metrics' ||
      format === 'quiz' ||
      format === 'flashcards'
    ) {
      return /[}\]]\s*$/.test(trimmed);
    }
    return true;
  }

  function isStopButtonVisible() {
    const stopBtn = document.querySelector(S.STOP_BUTTON);
    return Boolean(stopBtn && stopBtn.offsetParent !== null);
  }

  function isGenerationActive(blockRoot, stopVisible) {
    if (stopVisible === undefined ? isStopButtonVisible() : stopVisible) {
      return true;
    }

    const msgContainer = blockRoot.closest(S.MODEL_RESPONSE);
    if (msgContainer) {
      if (
        msgContainer.getAttribute('aria-busy') === 'true' ||
        msgContainer.hasAttribute('streaming') ||
        msgContainer.classList.contains('streaming')
      ) {
        return true;
      }
    }
    return false;
  }

  function extractLanguageLabel(blockRoot, codeEl) {
    const headerSelectors = S.LANGUAGE_LABELS;

    for (let i = 0; i < headerSelectors.length; i += 1) {
      const el = blockRoot.querySelector(headerSelectors[i]);
      if (el && el.textContent) {
        const text = el.textContent.trim().split(/\s+/)[0];
        if (text && text.length <= 24) {
          return text;
        }
      }
    }

    const pre = codeEl.closest('pre');
    if (pre && pre.previousElementSibling && pre.previousElementSibling.textContent) {
      const siblingText = pre.previousElementSibling.textContent.trim().split(/\s+/)[0];
      if (siblingText && siblingText.length <= 24) {
        return siblingText;
      }
    }

    const cls = codeEl.className || '';
    const match = cls.match(/language-([a-z0-9_-]+)/i);
    if (match) {
      return match[1];
    }

    return '';
  }

  function collectCodeBlocks(rootNode, isUiAlive) {
    const alive = isUiAlive || (() => true);
    const scope = rootNode || document;
    const results = [];
    const seenCodeEls = new Set();

    const customBlocks = scope.querySelectorAll(S.CODE_BLOCK);
    customBlocks.forEach((cb) => {
      if (cb.dataset && cb.dataset.giuDone === '1' && alive(cb)) {
        return;
      }
      const codeEl = cb.querySelector(S.CODE_IN_BLOCK);
      if (codeEl && !seenCodeEls.has(codeEl)) {
        seenCodeEls.add(codeEl);
        results.push({ blockRoot: cb, codeEl });
      }
    });

    const preCodes = scope.querySelectorAll(S.PRE_CODE);
    preCodes.forEach((codeEl) => {
      if (seenCodeEls.has(codeEl)) {
        return;
      }
      seenCodeEls.add(codeEl);
      const blockRoot = codeEl.closest(S.CODE_BLOCK) || codeEl.closest('pre') || codeEl;
      if (blockRoot.dataset && blockRoot.dataset.giuDone === '1' && alive(blockRoot)) {
        return;
      }
      results.push({ blockRoot, codeEl });
    });

    return results;
  }

  function createDetector(options) {
    const getSettings = (options && options.getSettings) || (() => DEFAULT_SETTINGS);
    const onBlockReady = options && options.onBlockReady;
    const onTableReady = options && options.onTableReady;
    const onStreamingState = options && options.onStreamingState;

    const tracked = new WeakMap();
    // Whether the UI attached to a finished block is still on the page (see ui-mount hasLiveUi).
    // When it isn't, the block is processed again from scratch.
    const isUiAlive = (options && options.isUiAlive) || (() => true);
    const trackedTables = new WeakSet();

    function evaluateBlock(blockRoot, codeEl) {
      let state = tracked.get(blockRoot);
      if (!state) {
        state = {
          lastText: '',
          lastLen: -1,
          changedAt: Date.now(),
          timer: null,
          finalized: false
        };
        tracked.set(blockRoot, state);
      }

      if (state.finalized) {
        if (isUiAlive(blockRoot)) {
          return;
        }
        // Our widget was removed (chat switch / re-render): start over for this block.
        state = { lastText: '', lastLen: -1, changedAt: Date.now(), timer: null, finalized: false };
        tracked.set(blockRoot, state);
        delete blockRoot.dataset.giuDone;
      }

      const codeText = codeEl.textContent || '';
      const lang = extractLanguageLabel(blockRoot, codeEl);
      // Plain code blocks are never finalized, so every scan revisits them. Classifying can
      // JSON.parse the whole block; reuse the result while text, label and settings are unchanged.
      const cacheKey = `${lang}\u0000${JSON.stringify(getSettings())}`;
      let classification;
      if (state.classifiedText === codeText && state.classifiedKey === cacheKey) {
        classification = state.classification;
      } else {
        classification = classifyCodeBlock(lang, codeText, getSettings());
        state.classifiedText = codeText;
        state.classifiedKey = cacheKey;
        state.classification = classification;
      }

      const active = isGenerationActive(blockRoot);
      let streamingFormat = classification.mode === 'auto-render' ? classification.format : null;
      if (!streamingFormat && active && getSettings().autoRender && looksLikeStreamingInteractiveBlock) {
        streamingFormat = looksLikeStreamingInteractiveBlock(lang, codeText);
      }

      if (classification.mode === 'ignore' && !streamingFormat) {
        return;
      }

      if (streamingFormat && active && onStreamingState) {
        onStreamingState(blockRoot, true, streamingFormat);
      }

      const hasAfter = hasContentAfterBlock(blockRoot);
      if (codeText.length !== state.lastLen || codeText !== state.lastText) {
        state.lastLen = codeText.length;
        state.lastText = codeText;
        state.changedAt = Date.now();
        state.fastScheduled = false;
        if (state.timer) {
          clearTimeout(state.timer);
        }
        state.timer = setTimeout(() => {
          checkStable(blockRoot, codeEl, state);
        }, hasAfter ? 120 : STREAM_DEBOUNCE_MS);
      } else if (hasAfter && !state.fastScheduled) {
        state.fastScheduled = true;
        if (state.timer) {
          clearTimeout(state.timer);
        }
        state.timer = setTimeout(() => {
          checkStable(blockRoot, codeEl, state);
        }, 120);
      } else if (!active && !state.timer) {
        state.timer = setTimeout(() => {
          checkStable(blockRoot, codeEl, state);
        }, 120);
      }
    }

    function checkStable(blockRoot, codeEl, state) {
      state.timer = null;
      if (state.finalized || !document.contains(blockRoot)) {
        return;
      }

      const currentText = codeEl.textContent || '';
      if (currentText !== state.lastText) {
        state.lastText = currentText;
        state.lastLen = currentText.length;
        state.changedAt = Date.now();
        state.fastScheduled = false;
        state.timer = setTimeout(() => checkStable(blockRoot, codeEl, state), STREAM_DEBOUNCE_MS);
        return;
      }

      const lang = extractLanguageLabel(blockRoot, codeEl);
      const classification = classifyCodeBlock(lang, currentText, getSettings());
      if (classification.mode === 'ignore') {
        return;
      }

      const hasAfter = hasContentAfterBlock(blockRoot);
      const readyEarly = hasAfter || isBlockCompleteForEarlyRender(classification.format, currentText);
      if (!shouldFinalize(isGenerationActive(blockRoot), Date.now() - state.changedAt, readyEarly)) {
        state.timer = setTimeout(() => checkStable(blockRoot, codeEl, state), STREAM_DEBOUNCE_MS);
        return;
      }

      const elapsed = Date.now() - state.changedAt;
      if (!hasAfter && !isBlockLikelyComplete(classification.format, currentText) && elapsed < STUCK_FINALIZE_MS) {
        if (classification.mode === 'auto-render' && onStreamingState) {
          onStreamingState(blockRoot, true, classification.format);
        }
        state.timer = setTimeout(() => checkStable(blockRoot, codeEl, state), STREAM_DEBOUNCE_MS);
        return;
      }

      state.finalized = true;
      // Lets collectCodeBlocks skip this block cheaply on later scans.
      if (blockRoot.dataset) {
        blockRoot.dataset.giuDone = '1';
      }
      if (onStreamingState) {
        onStreamingState(blockRoot, false, classification.format);
      }
      if (onBlockReady) {
        onBlockReady({
          blockRoot,
          codeEl,
          lang,
          code: currentText,
          format: classification.format,
          mode: classification.mode
        });
      }
    }

    function extractTableSpec(tableEl) {
      const rowsEls = Array.from(tableEl.querySelectorAll('tr'));
      if (rowsEls.length < 2) return null;

      const headerCells = Array.from(rowsEls[0].querySelectorAll('th, td'));
      if (headerCells.length < 2) return null;
      const columns = headerCells.map((c) => (c.textContent || '').trim());

      const rows = [];
      for (let i = 1; i < rowsEls.length; i += 1) {
        const cells = Array.from(rowsEls[i].querySelectorAll('td, th'));
        if (cells.length === 0) continue;
        rows.push(cells.map((c) => (c.textContent || '').trim()));
      }
      if (rows.length === 0) return null;

      return { title: '', subtitle: '', columns, rows };
    }

    function scanTables() {
      if (!onTableReady) return;
      const containers = document.querySelectorAll(S.MODEL_RESPONSE);
      const stopVisible = isStopButtonVisible();
      containers.forEach((container) => {
        if (isGenerationActive(container, stopVisible)) return;
        const tables = container.querySelectorAll('table:not([data-giu-table-attached])');
        tables.forEach((tbl) => {
          if (trackedTables.has(tbl) || tbl.closest('.giu-widget')) return;
          const spec = extractTableSpec(tbl);
          if (!spec) return;
          trackedTables.add(tbl);
          onTableReady({ tableEl: tbl, spec });
        });
      });
    }

    function scan() {
      const blocks = collectCodeBlocks(document, isUiAlive);
      for (let i = 0; i < blocks.length; i += 1) {
        evaluateBlock(blocks[i].blockRoot, blocks[i].codeEl);
      }
      scanTables();
    }

    return {
      scan,
      collectCodeBlocks,
      extractLanguageLabel
    };
  }

  root.GeminiInlineUIDetector = {
    createDetector,
    shouldFinalize,
    isBlockCompleteForEarlyRender,
    STUCK_FINALIZE_MS
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
