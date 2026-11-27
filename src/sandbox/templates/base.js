// Shared pieces for the widget templates. Loaded first; each format file in this folder
// adds its build<Format>Html builder to root.GeminiInlineTemplates.
(function (root) {
  'use strict';

  const BASE_DARK_CSS = `
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #0d0d12;
      color: #ececf1;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      overflow-x: hidden;
      line-height: 1.5;
    }
  `;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildSvgHtml(svgCode) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { display: flex; align-items: center; justify-content: center; padding: 16px; min-height: 160px; }
  svg { max-width: 100%; height: auto; }
</style>
</head>
<body>${svgCode}</body>
</html>`;
  }

  function buildErrorHtml(message) {
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><style>${BASE_DARK_CSS}</style></head>
<body>
  <div style="padding:16px;color:#fca5a5;font-size:14px;">${escapeHtml(message)}</div>
</body>
</html>`;
  }

  root.GeminiInlineTemplates = {
    BASE_DARK_CSS,
    escapeHtml,
    buildSvgHtml,
    buildErrorHtml
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
