(function () {
  'use strict';

  const protocol = globalThis.GeminiInlineUIProtocol;
  const detectorMod = globalThis.GeminiInlineUIDetector;
  const mountMod = globalThis.GeminiInlineUIMount;
  const chipsMod = globalThis.GeminiInlineUIChips;
  const S = globalThis.GeminiInlineUISelectors;

  if (!protocol || !detectorMod || !mountMod || !S) {
    return;
  }

  // The service worker re-injects all scripts into open tabs after an extension reload; a
  // tab that was loading at that moment can receive them twice in this same world.
  if (globalThis.__giuContentStarted) {
    return;
  }
  globalThis.__giuContentStarted = true;

  // UI left behind by a previous copy of the extension (before a reload/update). Its event
  // handlers are dead, so remove it and clear our flags: this copy mounts everything again.
  const STALE_UI = '.giu-widget, .giu-loading-card, .giu-streaming-pill, .giu-manual-bar, .giu-manual-render-btn, .giu-modal-overlay, .giu-modal-placeholder, #giu-prompt-chips-bar, .giu-menu, .giu-repaired';
  const GIU_FLAGS = ['giuDone', 'giuMounted', 'giuManualAttached', 'giuTableAttached', 'giuFlowAttached', 'giuRepaired'];
  function removeStaleUi() {
    document.querySelectorAll(STALE_UI).forEach((el) => el.remove());
    document.querySelectorAll('[data-giu-done], [data-giu-mounted], [data-giu-manual-attached], [data-giu-table-attached], [data-giu-flow-attached], .giu-hidden-code').forEach((el) => {
      GIU_FLAGS.forEach((f) => delete el.dataset[f]);
      el.classList.remove('giu-hidden-code');
    });
  }
  removeStaleUi();

  const { DEFAULT_SETTINGS, FONT_PRESETS, COLOR_PALETTES } = protocol;
  let currentSettings = Object.assign({}, DEFAULT_SETTINGS);
  let scanTimer = null;
  const observers = [];
  let stopped = false;

  const storeMod = globalThis.GeminiInlineProgressStore;
  function extensionState() {
    return storeMod && storeMod.extensionState ? storeMod.extensionState() : 'none';
  }

  // After the extension is reloaded or updated, this copy keeps running in already-open
  // tabs but can no longer use chrome.* ("Extension context invalidated"). The tab needs a
  // refresh to get the new copy; until then this one stops reacting to the page.
  function stopIfOrphaned() {
    if (stopped || extensionState() !== 'dead') {
      return stopped;
    }
    stopped = true;
    observers.forEach((o) => o.disconnect());
    if (scanTimer) {
      clearTimeout(scanTimer);
      scanTimer = null;
    }
    return true;
  }

  function saveSetting(key, value) {
    if (extensionState() !== 'alive') return;
    try {
      chrome.storage.local.set({ [key]: value }).catch(() => {});
    } catch (_) {
      // context invalidated
    }
  }
  // Code on the page that should belong to a reply (not the user's own message or our widgets).
  function replyCode(selector) {
    return Array.from(document.querySelectorAll(selector)).filter((el) => !el.closest(S.NOT_REPLY));
  }

  // Early warning that Gemini changed its markup: code is on the page but none of our
  // response-container selectors match, so streaming detection and tables will misbehave.
  // It must still be so after a while: a chat that is loading has code before its containers.
  const SELECTOR_CONFIRM_MS = 5000;
  let selectorWarningShown = false;
  let selectorCheckTimer = null;
  const repliesMissing = () => !document.querySelector(S.MODEL_RESPONSE) && replyCode('pre').length > 0;
  function checkSelectorHealth() {
    if (selectorWarningShown || selectorCheckTimer || !repliesMissing()) {
      return;
    }
    selectorCheckTimer = setTimeout(() => {
      selectorCheckTimer = null;
      if (stopIfOrphaned() || !repliesMissing()) return;
      selectorWarningShown = true;
      console.warn(
        '[Gemini Inline UI] Code blocks found but no Gemini response containers matched. ' +
          'Selectors in src/content/selectors.js are probably outdated.'
      );
    }, SELECTOR_CONFIRM_MS);
  }

  // Answers the popup's health check: counts and settings only, never any text from the chat.
  function healthReport() {
    const count = (sel) => document.querySelectorAll(sel).length;
    const composer = S.COMPOSER_INPUTS.some((sel) =>
      Array.from(document.querySelectorAll(sel)).some((el) => !el.closest(S.COMPOSER_EXCLUDE)));
    return {
      language: document.documentElement.lang || '',
      responses: count(S.MODEL_RESPONSE),
      codeBlocks: replyCode(S.CODE_BLOCK).length,
      plainCode: replyCode('pre').length,
      composer,
      sendButton: count(S.SEND_BUTTON) > 0,
      widgets: mountMod.widgetStats ? mountMod.widgetStats() : null,
      settings: Object.assign({}, currentSettings)
    };
  }
  if (extensionState() === 'alive' && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg && msg.type === 'GIU_HEALTH' && sender.id === chrome.runtime.id) sendResponse(healthReport());
    });
  }
  function relativeLuminance(cssColor) {
    const m = String(cssColor).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a] = m[1].split(',').map((v) => parseFloat(v));
    if (a === 0) return null; // transparent: tells us nothing
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  }

  // Gemini's own mode: explicit theme classes first, then the painted background,
  // then the OS preference.
  function detectGeminiTheme() {
    const body = document.body;
    if (body.classList.contains('dark-theme')) return 'dark';
    if (body.classList.contains('light-theme')) return 'light';
    for (const el of [body, document.documentElement]) {
      const lum = relativeLuminance(getComputedStyle(el).backgroundColor);
      if (lum !== null) return lum < 0.5 ? 'dark' : 'light';
    }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }

  function effectiveTheme() {
    const pref = currentSettings.theme;
    return pref === 'light' || pref === 'dark' ? pref : detectGeminiTheme();
  }

  function syncChips() {
    if (!chipsMod) return;
    chipsMod.syncPromptChips(
      Boolean(currentSettings.showPromptChips),
      Boolean(currentSettings.autoUiPrompt),
      () => {
        const next = !currentSettings.autoUiPrompt;
        currentSettings.autoUiPrompt = next;
        saveSetting('autoUiPrompt', next);
        applySettingsToDom();
      }
    );
  }

  // Registers OpenDyslexic for the widget chrome when that font is chosen. The bytes are
  // read from the extension and handed to FontFace directly, so no font URL goes through
  // Gemini's font-src CSP (which only allows data: and Google's font hosts).
  let dyslexicFontRequested = false;
  function loadDyslexicFont() {
    if (dyslexicFontRequested || typeof FontFace === 'undefined' || !document.fonts || extensionState() !== 'alive') {
      return;
    }
    dyslexicFontRequested = true;
    [['Regular', '400'], ['Bold', '700']].forEach(([name, weight]) => {
      fetch(chrome.runtime.getURL(`src/fonts/OpenDyslexic-${name}.woff2`))
        .then((res) => res.arrayBuffer())
        .then((buf) => {
          const face = new FontFace('OpenDyslexic', buf, { weight, style: 'normal', display: 'swap' });
          document.fonts.add(face);
          return face.load();
        })
        .catch((err) => console.warn('[Gemini Inline UI] Could not load OpenDyslexic:', err));
    });
  }

  // Appearance last written to the page; writes are skipped while it is unchanged.
  let appliedAppearanceKey = '';
  let appearanceCheckedAt = 0;

  function applySettingsToDom() {
    appearanceCheckedAt = Date.now();
    const theme = effectiveTheme();
    const paletteId = currentSettings.palette || 'violet';
    const fontId = currentSettings.font || 'sans';
    if (mountMod.setAutoImages) mountMod.setAutoImages(currentSettings.autoImages);
    const appearanceKey = `${theme}|${paletteId}|${fontId}|${Boolean(currentSettings.widerChat)}`;
    // Still rewrite everything if the page dropped what we set (Gemini replacing <html>'s
    // style or class attribute); these reads don't force style or layout.
    const html = document.documentElement;
    const intact =
      html.style.getPropertyValue('--giu-font') !== '' &&
      html.classList.contains('giu-wider-chat') === Boolean(currentSettings.widerChat) &&
      html.classList.contains('giu-theme-light') === (theme === 'light');
    if (appearanceKey === appliedAppearanceKey && intact) {
      syncChips();
      return;
    }
    appliedAppearanceKey = appearanceKey;
    const rootStyle = document.documentElement.style;
    const preset = (FONT_PRESETS && FONT_PRESETS[fontId]) || (FONT_PRESETS && FONT_PRESETS.sans);
    if (preset) {
      if (preset.id === 'dyslexic') loadDyslexicFont();
      rootStyle.setProperty('--giu-font', preset.stack);
      rootStyle.setProperty(
        '--giu-code-font',
        preset.id === 'dyslexic' || preset.id === 'mono'
          ? preset.stack
          : 'ui-monospace, SFMono-Regular, Menlo, monospace'
      );
      rootStyle.setProperty('--giu-letter-spacing', preset.letterSpacing || 'normal');
      rootStyle.setProperty('--giu-word-spacing', preset.wordSpacing || 'normal');
    }
    const pal = (COLOR_PALETTES && COLOR_PALETTES[paletteId]) || (COLOR_PALETTES && COLOR_PALETTES.violet);
    if (pal) {
      const isLight = theme === 'light';
      rootStyle.setProperty('--giu-accent', isLight ? pal.lightPrimary : pal.primary);
      rootStyle.setProperty('--giu-accent-soft', isLight ? pal.lightPrimary : pal.soft);
      rootStyle.setProperty('--giu-accent-muted', isLight ? pal.lightText : pal.muted);
      rootStyle.setProperty('--giu-accent-tint', isLight ? pal.lightText : pal.tint);
      rootStyle.setProperty('--giu-accent-rgb', pal.rgb);
    }

    document.documentElement.classList.toggle('giu-wider-chat', Boolean(currentSettings.widerChat));
    if (mountMod.setAppearance) {
      mountMod.setAppearance({ theme, palette: paletteId, font: fontId });
    } else if (mountMod.setTheme) {
      mountMod.setTheme(theme);
    }
    syncChips();
  }

  // Theme changes are caught by themeObserver and the storage listener; scans only
  // re-check the painted background (getComputedStyle forces a style recalc) every few
  // seconds, as a fallback, and otherwise just make sure the chips bar is present.
  const SCAN_APPEARANCE_CHECK_MS = 2000;
  function refreshAppearanceForScan() {
    if (Date.now() - appearanceCheckedAt >= SCAN_APPEARANCE_CHECK_MS) {
      applySettingsToDom();
    } else {
      syncChips();
    }
  }

  function loadSettings(callback) {
    if (extensionState() === 'alive' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(DEFAULT_SETTINGS, (stored) => {
        currentSettings = Object.assign({}, DEFAULT_SETTINGS, stored || {});
        applySettingsToDom();
        if (callback) callback();
      });
    } else if (extensionState() === 'dead') {
      return;
    } else {
      applySettingsToDom();
      if (callback) callback();
    }
  }

  const detector = detectorMod.createDetector({
    getSettings: () => currentSettings,
    onRunOnBlock: (blockRoot, parts) => mountMod.mountRepaired(blockRoot, parts),
    isUiAlive: (blockRoot) => (mountMod.hasLiveUi ? mountMod.hasLiveUi(blockRoot) : true),
    onStreamingState(blockRoot, isStreaming, format, charCount, code) {
      mountMod.setStreamingBadge(blockRoot, isStreaming, format, charCount, code);
    },
    onBlockReady(info) {
      if (info.mode === 'auto-render' || currentSettings.autoConvertAll) {
        mountMod.mountWidget({
          blockRoot: info.blockRoot,
          format: info.format,
          code: info.code
        });
      } else if (info.mode === 'manual-button') {
        mountMod.attachManualButton(info.blockRoot, () => {
          mountMod.mountWidget({
            blockRoot: info.blockRoot,
            format: info.format,
            code: info.code
          });
        });
      }
    },
    onTableReady(info) {
      if (currentSettings.autoConvertAll) {
        mountMod.mountWidget({
          blockRoot: info.tableEl,
          format: 'table',
          code: JSON.stringify(info.spec)
        });
        return;
      }
      if (!mountMod.attachTableEnhancer) return;
      mountMod.attachTableEnhancer(info.tableEl, () => {
        mountMod.mountWidget({
          blockRoot: info.tableEl,
          format: 'table',
          code: JSON.stringify(info.spec)
        });
      });
    },
    // Gemini writes a `flow` block when a flow is the right form. A reply in text is only offered
    // as one (a button, never by itself) when it is numbered steps, not prose or bullets.
    onFlowReady(info) {
      if (!info.spec.process || info.spec.prose || !mountMod.attachFlowEnhancer) return;
      mountMod.attachFlowEnhancer(info.targetEl, () => {
        mountMod.mountWidget({
          blockRoot: info.targetEl,
          format: 'flow',
          code: JSON.stringify(info.spec)
        });
      });
    }
  });

  const OWN_UI_SELECTOR =
    '.giu-widget, .giu-loading-card, .giu-streaming-pill, .giu-manual-bar, .giu-modal-overlay, #giu-prompt-chips-bar, .giu-chips-bar, .giu-menu';

  function isGeminiMutation(record) {
    // Our frames being stripped out of a widget must trigger a scan so they get healed.
    for (let i = 0; i < record.removedNodes.length; i += 1) {
      if (record.removedNodes[i].nodeName === 'IFRAME') return true;
    }
    const node = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
    return !node || !node.closest(OWN_UI_SELECTOR);
  }

  const pendingDirtyContainers = new Set();
  let pendingFullScan = false;

  function recordGeminiMutations(records) {
    let sawGemini = false;
    for (let i = 0; i < records.length; i += 1) {
      const record = records[i];
      if (!isGeminiMutation(record)) {
        continue;
      }
      sawGemini = true;
      if (pendingFullScan) {
        continue;
      }
      let hasRemovedIframe = false;
      for (let j = 0; j < record.removedNodes.length; j += 1) {
        if (record.removedNodes[j].nodeName === 'IFRAME') {
          hasRemovedIframe = true;
          break;
        }
      }
      if (hasRemovedIframe) {
        pendingFullScan = true;
        continue;
      }
      const node = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
      const container = node && node.closest ? node.closest(S.MODEL_RESPONSE) : null;
      if (container) {
        pendingDirtyContainers.add(container);
      } else {
        // Mutation outside/above a response container (e.g. new turn added, chat switched).
        pendingFullScan = true;
      }
    }
    return sawGemini;
  }

  function scheduleScan(forceFull) {
    if (forceFull) {
      pendingFullScan = true;
    }
    if (stopIfOrphaned() || scanTimer) {
      return;
    }
    scanTimer = setTimeout(() => {
      scanTimer = null;
      const dirty = pendingFullScan ? undefined : Array.from(pendingDirtyContainers);
      pendingFullScan = false;
      pendingDirtyContainers.clear();
      refreshAppearanceForScan();
      if (mountMod.healWidgets) {
        mountMod.healWidgets();
      }
      detector.scan(dirty);
      checkSelectorHealth();
      if (mountMod.pruneDetachedWidgets) {
        mountMod.pruneDetachedWidgets();
      }
    }, 150);
  }

  if (extensionState() === 'alive' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') {
        return;
      }
      // Storage also holds widget progress; only real settings should touch currentSettings.
      const settingKeys = Object.keys(changes).filter((key) => key in DEFAULT_SETTINGS);
      if (settingKeys.length === 0) {
        return;
      }
      settingKeys.forEach((key) => {
        const { newValue } = changes[key];
        currentSettings[key] = newValue === undefined ? DEFAULT_SETTINGS[key] : newValue; // undefined: removed
      });
      applySettingsToDom();
      detector.scan();
      if (changes.autoConvertAll && changes.autoConvertAll.newValue) {
        // Flows made from text stay a choice.
        document.querySelectorAll('.giu-manual-render-btn:not([data-giu-flow])').forEach((btn) => btn.click());
      }
    });
  }

  loadSettings(() => {
    if (chipsMod && chipsMod.installAutoRouter) {
      chipsMod.installAutoRouter(() => currentSettings);
    }
    detector.scan();
    const observer = new MutationObserver((records) => {
      // Our own widgets update their status text and size constantly; those changes can
      // never reveal a new Gemini code block, so they should not trigger a full rescan.
      if (recordGeminiMutations(records)) {
        scheduleScan();
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
    observers.push(observer);

    // Gemini switches light/dark by changing classes/styles on <body>/<html>, which the
    // subtree observer above does not report; the OS preference can change too.
    // Also watch <html lang> so a UI language switch triggers a rescan.
    const themeObserver = new MutationObserver((records) => {
      if (stopIfOrphaned()) return;
      if (records.some((r) => r.attributeName !== 'lang')) {
        applySettingsToDom();
      }
      if (records.some((r) => r.attributeName === 'lang')) {
        scheduleScan(true);
      }
    });
    observers.push(themeObserver);
    themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme', 'lang'] });
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applySettingsToDom());
    }

    // Chrome doesn't keep widget frames alive while the tab is hidden (background tab,
    // minimized or covered window): they can vanish before the user ever sees them.
    // When the tab is shown again, put frames back and re-mount anything missing.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || stopIfOrphaned()) {
        return;
      }
      if (mountMod.healWidgets) {
        mountMod.healWidgets(true);
      }
      scheduleScan(true);
    });
  });
})();
