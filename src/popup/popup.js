(function () {
  'use strict';

  const protocol = globalThis.GeminiInlineUIProtocol;
  if (!protocol) {
    return;
  }

  const { DEFAULT_SETTINGS, FONT_PRESETS, COLOR_PALETTES } = protocol;
  const keys = ['autoRender', 'autoConvertAll', 'widerChat', 'showPromptChips', 'autoImages', 'checkUpdates'];
  const Update = globalThis.GeminiInlineUpdate;
  const Health = globalThis.GeminiInlineHealth;

  // Shows the banner when the service worker's last check found a newer release.
  function showUpdateBanner() {
    const banner = document.getElementById('update-banner');
    const versionLine = document.getElementById('version-line');
    const current = chrome.runtime.getManifest().version;
    if (versionLine) versionLine.textContent = `Version ${current}`;
    if (!banner || !Update) return;
    chrome.storage.local.get({ [Update.STORAGE_KEY]: null, checkUpdates: true }, (stored) => {
      const update = stored.checkUpdates !== false ? Update.pendingUpdate(stored[Update.STORAGE_KEY], current) : null;
      banner.hidden = !update;
      if (!update) return;
      document.getElementById('update-title').textContent = `Version ${update.version} is available (you have ${current})`;
      document.getElementById('update-link').href = update.url;
    });
  }

  // Asks the Gemini tab in front how it is doing. Its address is only visible to us because of
  // the host permission, so any other site simply counts as "not Gemini".
  async function showHealth() {
    const box = document.getElementById('health');
    if (!box || !Health || !chrome.tabs) return;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const isGeminiTab = Boolean(tab && /^https:\/\/gemini\.google\.com\//.test(tab.url || ''));
    let report = null;
    if (isGeminiTab) {
      try {
        report = (await chrome.tabs.sendMessage(tab.id, { type: 'GIU_HEALTH' })) || null;
      } catch (_) {
        // no content script in the tab
      }
    }
    const summary = Health.summarizeHealth(isGeminiTab, report);
    box.dataset.level = summary.level;
    document.getElementById('health-title').textContent = summary.title;
    document.getElementById('health-detail').textContent = summary.detail;
    box.hidden = false;

    const copy = document.getElementById('health-copy');
    copy.hidden = !isGeminiTab;
    copy.onclick = async () => {
      const browser = (navigator.userAgent.match(/(?:Edg|OPR|Chrome)\/[\d.]+/g) || ['unknown']).pop();
      const text = Health.formatDiagnostics({ version: chrome.runtime.getManifest().version, browser, isGeminiTab, report, summary });
      try {
        await navigator.clipboard.writeText(text);
        copy.textContent = 'Copied';
      } catch (_) {
        copy.textContent = 'Could not copy';
      }
      setTimeout(() => { copy.textContent = 'Copy diagnostics'; }, 2000);
    };
  }

  function applyPopupAppearance(fontId, paletteId) {
    const rootStyle = document.documentElement.style;
    const preset = (FONT_PRESETS && FONT_PRESETS[fontId]) || (FONT_PRESETS && FONT_PRESETS.sans);
    if (preset) {
      rootStyle.setProperty('--giu-font', preset.stack);
      rootStyle.setProperty('--giu-letter-spacing', preset.letterSpacing || 'normal');
      rootStyle.setProperty('--giu-word-spacing', preset.wordSpacing || 'normal');
    }
    const pal = (COLOR_PALETTES && COLOR_PALETTES[paletteId]) || (COLOR_PALETTES && COLOR_PALETTES.violet);
    if (pal) {
      rootStyle.setProperty('--giu-accent', pal.primary);
    }
  }

  function syncPaletteButtons(buttons, activeId) {
    buttons.forEach((btn) => {
      const isMatch = btn.dataset.palette === activeId;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-checked', isMatch ? 'true' : 'false');
      btn.tabIndex = isMatch ? 0 : -1; // one Tab stop, arrows move inside, like any radio group
    });
  }

  function bindSettings() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
      return;
    }

    chrome.storage.local.get(DEFAULT_SETTINGS, (stored) => {
      const merged = Object.assign({}, DEFAULT_SETTINGS, stored || {});
      let curFont = merged.font || 'sans';
      let curPalette = merged.palette || 'violet';
      applyPopupAppearance(curFont, curPalette);

      keys.forEach((key) => {
        const el = document.getElementById(`opt-${key}`);
        if (!el) return;
        el.checked = Boolean(merged[key]);
        el.addEventListener('change', () => {
          const patch = key === 'autoRender'
            ? { autoRender: el.checked, autoRenderMermaid: el.checked }
            : { [key]: el.checked };
          chrome.storage.local.set(patch);
        });
      });

      const themeSelect = document.getElementById('opt-theme');
      if (themeSelect) {
        themeSelect.value = merged.theme || 'auto';
        themeSelect.addEventListener('change', () => {
          chrome.storage.local.set({ theme: themeSelect.value });
        });
      }

      const fontSelect = document.getElementById('opt-font');
      if (fontSelect) {
        fontSelect.value = curFont;
        fontSelect.addEventListener('change', () => {
          curFont = fontSelect.value;
          applyPopupAppearance(curFont, curPalette);
          chrome.storage.local.set({ font: curFont });
        });
      }

      const swatchBtns = Array.from(document.querySelectorAll('#opt-palette .swatch-btn'));
      syncPaletteButtons(swatchBtns, curPalette);
      document.getElementById('opt-palette').addEventListener('keydown', (e) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        const at = swatchBtns.indexOf(document.activeElement);
        if (!step || at === -1) return;
        e.preventDefault();
        const next = swatchBtns[(at + step + swatchBtns.length) % swatchBtns.length];
        next.click();
        next.focus();
      });
      swatchBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          curPalette = btn.dataset.palette || 'violet';
          syncPaletteButtons(swatchBtns, curPalette);
          applyPopupAppearance(curFont, curPalette);
          chrome.storage.local.set({ palette: curPalette });
        });
      });
    });
  }

  bindSettings();
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.runtime) {
    showUpdateBanner();
    showHealth();
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && Update && (changes[Update.STORAGE_KEY] || changes.checkUpdates)) showUpdateBanner();
    });
  }
})();
