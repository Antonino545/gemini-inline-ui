(function () {
  'use strict';

  const protocol = globalThis.GeminiInlineUIProtocol;
  if (!protocol) {
    return;
  }

  const { DEFAULT_SETTINGS, SAVED_INFO_PROMPT } = protocol;
  const keys = ['autoRender', 'autoRenderMermaid', 'widerChat', 'showPromptChips', 'autoUiPrompt'];

  const copyBtn = document.getElementById('copy-prompt-btn');
  const copyStatus = document.getElementById('copy-status');

  function bindSettings() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
      return;
    }

    chrome.storage.local.get(DEFAULT_SETTINGS, (stored) => {
      const merged = Object.assign({}, DEFAULT_SETTINGS, stored || {});
      keys.forEach((key) => {
        const el = document.getElementById(`opt-${key}`);
        if (!el) return;
        el.checked = Boolean(merged[key]);
        el.addEventListener('change', () => {
          chrome.storage.local.set({ [key]: el.checked });
        });
      });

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
