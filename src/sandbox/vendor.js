// The libraries widgets use, bundled in src/vendor/ (`npm run vendor` downloads them).
// Templates keep the CDN tags, because a widget saved as .html runs outside the extension;
// sandbox.js swaps them for the bundled copies just before mounting a widget.
(function (root) {
  'use strict';

  const CDN = 'https://cdn.jsdelivr.net/npm/';
  // `also` matches other addresses of the same library in pages Gemini writes. Only the same
  // major version, and only the plain browser build: anything else keeps its own address.
  const LIBS = [
    {
      file: 'chart.umd.min.js',
      url: `${CDN}chart.js@4.6.1/dist/chart.umd.min.js`,
      also: /\/chart\.js(?:@4(?:\.[\d.]+)?)?(?:\/dist\/chart\.umd(?:\.min)?\.js)?$|\/ajax\/libs\/Chart\.js\/4[\d.]*\/chart\.umd(?:\.min)?\.js$/i
    },
    {
      file: 'd3.min.js',
      url: `${CDN}d3@7.9.2/dist/d3.min.js`,
      also: /\/d3@7(?:\.[\d.]+)?(?:\/dist\/d3(?:\.min)?\.js)?$|\/ajax\/libs\/d3\/7[\d.]*\/d3(?:\.min)?\.js$/i
    },
    {
      file: 'mermaid.min.js',
      url: `${CDN}mermaid@11.17.2/dist/mermaid.min.js`,
      also: /\/mermaid@11(?:\.[\d.]+)?\/dist\/mermaid(?:\.min)?\.js$|\/ajax\/libs\/mermaid\/11[\d.]*\/mermaid(?:\.min)?\.js$/i
    },
    { file: 'katex.min.js', url: `${CDN}katex@0.16.11/dist/katex.min.js`, also: /\/katex@0\.16(?:\.\d+)?\/dist\/katex(?:\.min)?\.js$|\/ajax\/libs\/KaTeX\/0\.16[\d.]*\/katex(?:\.min)?\.js$/i },
    { file: 'katex.min.css', url: `${CDN}katex@0.16.11/dist/katex.min.css`, also: /\/katex@0\.16(?:\.\d+)?\/dist\/katex(?:\.min)?\.css$|\/ajax\/libs\/KaTeX\/0\.16[\d.]*\/katex(?:\.min)?\.css$/i },
    { file: 'markmap-lib.js', url: `${CDN}markmap-lib@0.17.2/dist/browser/index.iife.js` },
    { file: 'markmap-view.js', url: `${CDN}markmap-view@0.17.2/dist/browser/index.js` },
    { file: 'html-to-image.js', url: `${CDN}html-to-image@1.11.13/dist/html-to-image.js` },
    { file: 'lucide.min.js', url: `${CDN}lucide@0.562.0/dist/umd/lucide.min.js`, also: /\/lucide@0\.\d+(?:\.\d+)?\/dist\/umd\/lucide(?:\.min)?\.js$/i }
  ];

  function findLib(url) {
    const clean = String(url || '').replace(/^\/\//, 'https://').replace(/[?#].*$/, '');
    if (!/^https:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)\//i.test(clean)) return null;
    return LIBS.find((lib) => lib.url === clean || (lib.also && lib.also.test(clean))) || null;
  }

  // Address of the bundled copy, or the given one when we don't bundle that library.
  function localUrl(url, base) {
    const lib = findLib(url);
    return lib ? `${base}${lib.file}` : url;
  }

  // Points <script src> and <link href> tags at the bundled copies. integrity and crossorigin go
  // too: they need CORS headers, which extension files don't send to a null-origin frame.
  function localize(html, base) {
    return String(html).replace(/<(script|link)\b([^>]*?)\b(src|href)=(["'])([^"']+)\4([^>]*)>/gi,
      (tag, name, before, attr, quote, url, after) => {
        const lib = findLib(url);
        if (!lib || (name.toLowerCase() === 'script') !== (attr.toLowerCase() === 'src')) return tag;
        const clean = (s) => s.replace(/\s+(?:integrity=(?:"[^"]*"|'[^']*')|crossorigin(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?)/gi, '');
        return `<${name}${clean(before)}${attr}=${quote}${base}${lib.file}${quote}${clean(after)}>`;
      });
  }

  const api = { LIBS, findLib, localUrl, localize };
  root.GeminiInlineVendor = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
