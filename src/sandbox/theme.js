// Light theme for the built-in widget templates.
//
// Templates are authored dark-first with literal hex colours (in CSS and in chart/mermaid
// config). Instead of maintaining a second palette in every template, toLight() remaps each
// colour by role: dark surfaces become light surfaces, light text becomes dark text, pastel
// accents deepen and saturated accents darken slightly so they keep contrast on white.
(function (root) {
  'use strict';

  function clamp01(x) {
    return Math.min(1, Math.max(0, x));
  }

  function hexToRgb(hex) {
    let h = hex.slice(1);
    if (h.length === 3) {
      h = h.split('').map((c) => c + c).join('');
    }
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) {
      return [0, 0, l];
    }
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h;
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return [h / 6, s, l];
  }

  function hslToHex(h, s, l) {
    function hue2rgb(p, q, t) {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    let r, g, b;
    if (s === 0) {
      r = g = b = l;
    } else {
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1 / 3);
    }
    return '#' + [r, g, b].map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('');
  }

  // Greens, yellows and cyans look much lighter than purple at the same lightness: darken an accent
  // until it has the wanted contrast on white.
  function readable(h, s, l, contrast) {
    let hex = hslToHex(h, s, l);
    while (l > 0.2 && 1.05 / (luminance(hex) + 0.05) < contrast) {
      l -= 0.01;
      hex = hslToHex(h, s, l);
    }
    return hex;
  }

  function luminance(hex) {
    const [r, g, b] = hexToRgb(hex).map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  // Maps one dark-theme colour to its light-theme counterpart.
  function lightColor(hex) {
    const [h, s, l] = rgbToHsl(...hexToRgb(hex));
    if (l >= 0.98 || l <= 0.02) {
      // Pure white/black are text-on-accent and shadows; they work in both themes.
      return hex;
    }
    if (s < 0.1 && l <= 0.34) {
      // Neutral surfaces: the page is white, panels and borders step down from it.
      return l <= 0.08 ? '#ffffff' : hslToHex(h, s, 1.075 - l);
    }
    if (l <= 0.32) {
      // Page, card, border and track colours: flip lightness, keep the hint of hue.
      return hslToHex(h, Math.min(s, 0.35), Math.min(0.99, 1.04 - l));
    }
    if (s < 0.35) {
      // Neutral text: light text becomes dark text, muted grey stays muted.
      return hslToHex(h, s, clamp01(1.02 - l));
    }
    if (l >= 0.7 || (l >= 0.62 && s < 0.8)) {
      // Pastel accent (badge text, highlights): deepen so it reads on white.
      return readable(h, Math.min(s, 0.75), 0.4, 4.5);
    }
    // Saturated accent (purple, green, cyan...): slightly darker for contrast.
    return readable(h, s, Math.max(0.3, l - 0.12), 4);
  }

  const HEX_RE = /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
  const RGBA_RE = /rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)/g;

  function toLight(html) {
    return String(html)
      .replace(HEX_RE, (hex) => lightColor(hex))
      .replace(RGBA_RE, (m, r, g, b, a) => {
        r = Number(r); g = Number(g); b = Number(b); a = Number(a);
        if (r > 230 && g > 230 && b > 230) {
          return `rgba(0, 0, 0, ${a})`; // white veils -> dark veils
        }
        // Only near-black is a shadow or veil. Dark but tinted colours (the toolbar) are
        // surfaces and must flip to light below, not just fade.
        if (r < 16 && g < 16 && b < 16) {
          return `rgba(${r}, ${g}, ${b}, ${Math.round(a * 0.4 * 100) / 100})`; // softer shadows
        }
        const [hh, ss, ll] = rgbToHsl(r, g, b);
        if (ll <= 0.32) {
          const [lr, lg, lb] = hexToRgb(lightColor(hslToHex(hh, ss, ll)));
          return `rgba(${lr}, ${lg}, ${lb}, ${a})`;
        }
        return m; // tinted accents stay as they are
      })
      .replace(/theme:\s*'dark'/g, "theme: 'default'")
      .replace(/(darkMode"?\s*:\s*)true/g, '$1false')
      .replace(/color-scheme:\s*dark/g, 'color-scheme: light');
  }

  const VIOLET_ACCENT_RE = /#(?:8b5cf6|a78bfa|c4b5fd|ddd6fe|ede9fe|251e3e|22d3ee)\b/gi;
  const VIOLET_RGBA_RE = /rgba\(\s*139\s*,\s*92\s*,\s*246\s*,\s*([\d.]+)\s*\)/g;

  function applyPalette(html, paletteId) {
    const P = root.GeminiInlineUIProtocol;
    const palettes = P && P.COLOR_PALETTES;
    const pal = palettes && paletteId && palettes[paletteId];
    if (!pal || pal.id === 'violet') {
      return String(html);
    }
    const map = {
      '#8b5cf6': pal.primary,
      '#a78bfa': pal.soft,
      '#c4b5fd': pal.bright,
      '#ddd6fe': pal.muted,
      '#ede9fe': pal.tint,
      '#251e3e': pal.surface,
      '#22d3ee': pal.secondary
    };
    return String(html)
      .replace(VIOLET_ACCENT_RE, (hex) => map[hex.toLowerCase()] || hex)
      .replace(VIOLET_RGBA_RE, (_, a) => `rgba(${pal.rgb}, ${a})`);
  }

  function applyFont(html, fontId) {
    const P = root.GeminiInlineUIProtocol;
    const fonts = P && P.FONT_PRESETS;
    const preset = fonts && fontId && fonts[fontId];
    if (!preset || preset.id === 'sans') {
      return String(html);
    }
    let out = String(html)
      .replace(/Inter,\s*-apple-system,\s*BlinkMacSystemFont,\s*"Segoe UI",\s*Roboto,\s*sans-serif/g, preset.stack)
      .replace(/Inter,\s*system-ui,\s*sans-serif/g, preset.stack)
      .replace(/ui-monospace,\s*monospace/g, preset.stack);
    const dyslexicCss =
      preset.id === 'dyslexic' && root.GeminiInlineDyslexicFont && root.GeminiInlineDyslexicFont.css
        ? `${root.GeminiInlineDyslexicFont.css} `
        : '';
    const rules = [
      `${dyslexicCss}html, body, body *:not(.katex):not(.katex *), svg text, svg tspan { font-family: ${preset.stack} !important; }`
    ];
    if (preset.letterSpacing || preset.wordSpacing) {
      const sp = [];
      if (preset.letterSpacing) sp.push(`letter-spacing: ${preset.letterSpacing} !important;`);
      if (preset.wordSpacing) sp.push(`word-spacing: ${preset.wordSpacing} !important;`);
      rules.push(`html, body, body *:not(.katex):not(.katex *), svg text, svg tspan { ${sp.join(' ')} }`);
    }
    if (preset.lineHeight) {
      rules.push(`body { line-height: ${preset.lineHeight} !important; }`);
    }
    const styleTag = `<style id="giu-font-override">${rules.join(' ')}</style>`;
    const chartScript = `<script>if (window.Chart && Chart.defaults && Chart.defaults.font) { Chart.defaults.font.family = ${JSON.stringify(preset.stack)}; }</script>`;
    const inject = `${styleTag}\n${chartScript}`;
    if (/<\/head>/i.test(out)) {
      out = out.replace(/<\/head>/i, `${inject}\n</head>`);
    } else {
      out = `${inject}\n${out}`;
    }
    return out;
  }

  function applyTheme(html, themeOrOptions) {
    const opts = typeof themeOrOptions === 'string'
      ? { theme: themeOrOptions }
      : (themeOrOptions && typeof themeOrOptions === 'object' ? themeOrOptions : {});
    let out = applyPalette(html, opts.palette);
    out = applyFont(out, opts.font);
    return opts.theme === 'light' ? toLight(out) : out;
  }

  root.GeminiInlineTheme = { applyTheme, applyPalette, applyFont, lightColor, toLight };
})(typeof globalThis !== 'undefined' ? globalThis : this);
