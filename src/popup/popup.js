(function () {
  'use strict';

  const protocol = globalThis.GeminiInlineUIProtocol;
  if (!protocol) {
    return;
  }

  const { DEFAULT_SETTINGS, FONT_PRESETS, COLOR_PALETTES } = protocol;
  const keys = ['autoRender', 'autoConvertAll', 'widerChat', 'showPromptChips'];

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
})();
