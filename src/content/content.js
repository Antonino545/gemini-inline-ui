(function () {
  'use strict';

  const protocol = globalThis.GeminiInlineUIProtocol;
  const detectorMod = globalThis.GeminiInlineUIDetector;
  const mountMod = globalThis.GeminiInlineUIMount;
  const chipsMod = globalThis.GeminiInlineUIChips;

  if (!protocol || !detectorMod || !mountMod) {
    return;
  }

  const { DEFAULT_SETTINGS } = protocol;
  let currentSettings = Object.assign({}, DEFAULT_SETTINGS);
  let scanTimer = null;

  function applySettingsToDom() {
    document.documentElement.classList.toggle('giu-wider-chat', Boolean(currentSettings.widerChat));
    if (chipsMod) {
      chipsMod.syncPromptChips(
        Boolean(currentSettings.showPromptChips),
        Boolean(currentSettings.autoUiPrompt),
        () => {
          const next = !currentSettings.autoUiPrompt;
          currentSettings.autoUiPrompt = next;
          if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
            chrome.storage.local.set({ autoUiPrompt: next });
          }
          applySettingsToDom();
        }
      );
    }
  }

  function loadSettings(callback) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(DEFAULT_SETTINGS, (stored) => {
        currentSettings = Object.assign({}, DEFAULT_SETTINGS, stored || {});
        applySettingsToDom();
        if (callback) callback();
      });
    } else {
      applySettingsToDom();
      if (callback) callback();
    }
  }

  const detector = detectorMod.createDetector({
    getSettings: () => currentSettings,
    onStreamingState(blockRoot, isStreaming, format) {
      mountMod.setStreamingBadge(blockRoot, isStreaming, format);
    },
    onBlockReady(info) {
      if (info.mode === 'auto-render') {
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
      if (!mountMod.attachTableEnhancer) return;
      mountMod.attachTableEnhancer(info.tableEl, () => {
        mountMod.mountWidget({
          blockRoot: info.tableEl,
          format: 'table',
          code: JSON.stringify(info.spec)
        });
      });
    }
  });

  function scheduleScan() {
    if (scanTimer) {
      clearTimeout(scanTimer);
    }
    scanTimer = setTimeout(() => {
      scanTimer = null;
      applySettingsToDom();
      detector.scan();
      if (mountMod.pruneDetachedWidgets) {
        mountMod.pruneDetachedWidgets();
      }
    }, 150);
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') {
        return;
      }
      Object.keys(changes).forEach((key) => {
        currentSettings[key] = changes[key].newValue;
      });
      applySettingsToDom();
      detector.scan();
    });
  }

  loadSettings(() => {
    if (chipsMod && chipsMod.installAutoRouter) {
      chipsMod.installAutoRouter(() => currentSettings);
    }
    detector.scan();
    const observer = new MutationObserver(() => {
      scheduleScan();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
  });
})();
