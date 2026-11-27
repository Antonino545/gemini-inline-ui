(function (root) {
  'use strict';

  const protocol = root.GeminiInlineUIProtocol;
  if (!protocol) {
    return;
  }

  const { classifyCodeBlock, DEFAULT_SETTINGS } = protocol;
  const STREAM_DEBOUNCE_MS = 900;
  // If a block's text has not changed for this long, finalize it even when the page still
  // looks like it is generating. Guards against Stop-button selectors that never clear
  // (unmatched UI language, another "Stop" button on the page, Gemini markup changes).
  const STUCK_FINALIZE_MS = 10000;

  // Pure decision used by checkStable; exported for tests.
  function shouldFinalize(generationActive, msSinceLastChange) {
    return !generationActive || msSinceLastChange >= STUCK_FINALIZE_MS;
  }

  function isGenerationActive(blockRoot) {
    const stopBtn = document.querySelector(
      'button[aria-label*="Stop" i], button[aria-label*="Interrompi" i], .stop-icon'
    );
    if (stopBtn && stopBtn.offsetParent !== null) {
      return true;
    }

    const msgContainer = blockRoot.closest(
      'model-response, .model-response-text, [data-message-author-role="model"], message-content'
    );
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
    const headerSelectors = [
      '.code-block-decoration span',
      '.code-block-decoration',
      '[data-test-id="code-block-language"]',
      '.header span'
    ];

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

  function collectCodeBlocks(rootNode) {
    const scope = rootNode || document;
    const results = [];
    const seenCodeEls = new Set();

    const customBlocks = scope.querySelectorAll('code-block');
    customBlocks.forEach((cb) => {
      const codeEl = cb.querySelector('pre code, code');
      if (codeEl && !seenCodeEls.has(codeEl)) {
        seenCodeEls.add(codeEl);
        results.push({ blockRoot: cb, codeEl });
      }
    });

    const preCodes = scope.querySelectorAll('pre > code');
    preCodes.forEach((codeEl) => {
      if (seenCodeEls.has(codeEl)) {
        return;
      }
      seenCodeEls.add(codeEl);
      const blockRoot = codeEl.closest('code-block') || codeEl.closest('pre') || codeEl;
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
        return;
      }

      const codeText = codeEl.textContent || '';
      const lang = extractLanguageLabel(blockRoot, codeEl);
      const classification = classifyCodeBlock(lang, codeText, getSettings());

      if (classification.mode === 'ignore') {
        return;
      }

      const active = isGenerationActive(blockRoot);
      if (classification.mode === 'auto-render' && active && onStreamingState) {
        onStreamingState(blockRoot, true, classification.format);
      }

      if (codeText.length !== state.lastLen || codeText !== state.lastText) {
        state.lastLen = codeText.length;
        state.lastText = codeText;
        state.changedAt = Date.now();
        if (state.timer) {
          clearTimeout(state.timer);
        }
        state.timer = setTimeout(() => {
          checkStable(blockRoot, codeEl, state);
        }, STREAM_DEBOUNCE_MS);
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
        state.timer = setTimeout(() => checkStable(blockRoot, codeEl, state), STREAM_DEBOUNCE_MS);
        return;
      }

      if (!shouldFinalize(isGenerationActive(blockRoot), Date.now() - state.changedAt)) {
        state.timer = setTimeout(() => checkStable(blockRoot, codeEl, state), STREAM_DEBOUNCE_MS);
        return;
      }

      const lang = extractLanguageLabel(blockRoot, codeEl);
      const classification = classifyCodeBlock(lang, currentText, getSettings());
      if (classification.mode === 'ignore') {
        return;
      }

      state.finalized = true;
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
      const containers = document.querySelectorAll(
        'model-response, .model-response-text, [data-message-author-role="model"], message-content'
      );
      containers.forEach((container) => {
        if (isGenerationActive(container)) return;
        const tables = container.querySelectorAll('table');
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
      const blocks = collectCodeBlocks(document);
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
    STUCK_FINALIZE_MS
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
