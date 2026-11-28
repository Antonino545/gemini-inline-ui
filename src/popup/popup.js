(function () {
  'use strict';

  const protocol = globalThis.GeminiInlineUIProtocol;
  if (!protocol) {
    return;
  }

  const { DEFAULT_SETTINGS, SAVED_INFO_PROMPT } = protocol;
  const keys = ['autoRender', 'autoRenderMermaid', 'widerChat', 'showPromptChips', 'autoUiPrompt'];
  const SETUP_DISMISSED_KEY = 'giuSetupDismissed';

  const copyBtn = document.getElementById('copy-prompt-btn');
  const copyStatus = document.getElementById('copy-status');
  const setupBanner = document.getElementById('setup-banner');
  const dismissSetupBtn = document.getElementById('dismiss-setup-btn');

  function syncSetupBanner(autoUiPrompt, dismissed) {
    if (!setupBanner) return;
    setupBanner.classList.toggle('hidden', Boolean(dismissed) || !autoUiPrompt);
  }

  function bindSettings() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
      return;
    }

    const storageQuery = Object.assign({ [SETUP_DISMISSED_KEY]: false }, DEFAULT_SETTINGS);
    chrome.storage.local.get(storageQuery, (stored) => {
      const merged = Object.assign({}, DEFAULT_SETTINGS, stored || {});
      let dismissed = Boolean(stored && stored[SETUP_DISMISSED_KEY]);
      syncSetupBanner(merged.autoUiPrompt, dismissed);

      keys.forEach((key) => {
        const el = document.getElementById(`opt-${key}`);
        if (!el) return;
        el.checked = Boolean(merged[key]);
        el.addEventListener('change', () => {
          chrome.storage.local.set({ [key]: el.checked });
          if (key === 'autoUiPrompt') {
            syncSetupBanner(el.checked, dismissed);
          }
        });
      });

      if (dismissSetupBtn) {
        dismissSetupBtn.addEventListener('click', () => {
          dismissed = true;
          syncSetupBanner(false, true);
          chrome.storage.local.set({ [SETUP_DISMISSED_KEY]: true });
        });
      }

      const themeSelect = document.getElementById('opt-theme');
      if (themeSelect) {
        themeSelect.value = merged.theme || 'auto';
        themeSelect.addEventListener('change', () => {
          chrome.storage.local.set({ theme: themeSelect.value });
        });
      }
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(SAVED_INFO_PROMPT);
        copyStatus.textContent = 'Copied to clipboard!';
        setTimeout(() => {
          copyStatus.textContent = '';
        }, 2000);
      } catch (_) {
        copyStatus.textContent = 'Clipboard permission denied.';
      }
    });
  }

  bindSettings();
})();
