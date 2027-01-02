/* global require */
// Shared pieces for the widget templates. Loaded first; each format file in this folder
// adds its build<Format>Html builder to root.GeminiInlineTemplates.
(function (root) {
  'use strict';

  const BASE_DARK_CSS = `
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #131314;
      color: #e3e3e3;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      overflow-x: hidden;
      line-height: 1.5;
      overflow-wrap: break-word; /* a word longer than the widget goes on the next line */
    }
  `;

  // One outlined panel split into equal cells by thin lines. The number of cells picks the number of
  // columns, so no row is left with a single cell where that can be avoided; a narrow panel drops to
  // two columns (even counts) or one. Only CSS, so it works however the cells are made. `max` is the
  // most columns, `three` and `four` the widths those need, `two` the width two columns need.
  function splitPanelCss(box, cell, options) {
    const o = Object.assign({ max: 4, two: 280, three: 420, four: 500 }, options);
    const count = (n) => `${box}:has(> :last-child:nth-child(${n}))`;
    return `
  ${box} {
    --n: ${o.max > 3 ? 4 : 2}; --w: ${o.max > 3 ? o.four : 0}px; --less: 100%;
    display: grid; gap: 1px; width: 100%; box-sizing: border-box; overflow: hidden;
    grid-template-columns: repeat(auto-fit, minmax(max(100% / var(--n) - 1px, clamp(0px, (var(--w) - 100%) * 999, var(--less)), clamp(0px, (${o.two}px - 100%) * 999, 100%)), 1fr));
    background: transparent; border: 1px solid #37393b; border-radius: 12px;
  }
  ${count('2n')} { --less: calc(50% - 1px); }
  ${count('3n')}, ${count(5)} { --n: 3; --w: ${o.three}px; }
  ${count(2)} { --n: 2; --w: 0px; }
  ${count(1)} { --n: 1; }
  /* The lines are in the gaps; the ones along the panel's edge are cut off by it. */
  ${box} > ${cell} { min-width: 0; margin: 0; background: transparent; border: 0; border-radius: 0; box-shadow: 1px 0 0 #37393b, 0 1px 0 #37393b, 1px 1px 0 #37393b; }`;
  }

  // Numbers with a label: in one column the number moves to the right of its label.
  function kpiPanelCss(c) {
    const row = (cells) => `
    ${cells} { display: grid; grid-template-columns: minmax(0, 1fr) fit-content(60%); column-gap: 16px; align-items: center; }
    ${cells} > ${c.value} { grid-column: 2; grid-row: 1; margin: 0; text-align: right; }
    ${cells}:has(> ${c.sub}) > ${c.value} { grid-row: 1 / span 2; }
    ${cells} > ${c.sub} { grid-column: 1; }`;
    const odd = (list) => `${c.box}:not(:has(> :last-child:is(${list}))) > ${c.cell}`;
    return `${splitPanelCss(c.box, c.cell)}
  ${c.box} { container: giu-kpis / inline-size; }
  ${c.cell} { padding: 12px 16px; min-width: 0; }
  ${c.label} { font-size: 13px; line-height: 1.4; color: #9aa0a6; overflow-wrap: anywhere; }
  ${c.value} { font-size: 20px; line-height: 1.3; font-weight: 700; color: #e3e3e3; margin-top: 4px; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
  ${c.sub} { font-size: 12px; line-height: 1.4; color: #9aa0a6; margin-top: 2px; overflow-wrap: anywhere; }
  ${c.dot} { display: inline-block; width: 8px; height: 8px; border-radius: 999px; margin-right: 7px; }
  ${row(`${c.box} > ${c.cell}:only-child`)}
  @container giu-kpis (width < 500px) {${row(odd(':nth-child(2n), :nth-child(3n), :nth-child(5)'))}
  }
  @container giu-kpis (width < 420px) {${row(odd(':nth-child(2n)'))}
  }
  @container giu-kpis (width < 280px) {${row(`${c.box} > ${c.cell}`)}
  }`;
  }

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

  const KATEX_HEAD = [
    '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" integrity="sha384-nB0miv6/jRmo5UMMR1wu3Gz6NLsoTkbqJghGIsx//Rlm+ZU03BU6SQNC66uf4l5+" crossorigin="anonymous" />',
    '<script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js" integrity="sha384-7zkQWkzuo3B5mTepMUcHkMB5jZaolc2xDwL6VFqjFALcbeS9Ggm/Yr2r3Dy4lfFg" crossorigin="anonymous"></script>'
  ].join('\n');

  // Formulas: one module does all of it (shared/rich-text.js), here and inside every widget.
  const R = root.GeminiInlineUIRichText || require('../../shared/rich-text.js');
  const plainMath = R.pieces;
  const texToPlain = R.untex;
  const mathToText = R.toPlain;

  // TeX between dollars, not prices and not the \${...} of a template literal.
  function htmlHasTex(code) {
    return /\$\$[^$`]+\$\$|(?<!\\)\$(?![{\s\d])[^$\n`]*[\\^_=][^$\n`]*\$(?![{\d])/.test(code);
  }

  // The one place formulas are switched on, in every widget document: it draws them in HTML, SVG
  // and canvas, also in text added later. KaTeX comes along when the source has TeX. Pages with
  // their own KaTeX or MathJax keep their dollars. `insert` is runtimeShim.insertIntoFullDocument.
  function addRichText(html, insert, source) {
    const own = /katex|mathjax/i.test(String(source || ''));
    const tex = !own && (htmlHasTex(String(source || '')) || /\$(?:[^\s$"][^$"\n]*?[^\s$"]|[^\s$"])\$(?!\d)|\\\\[([]|"(?:math|formula)"/.test(String(source || '')));
    const head = (tex && !/katex\.min\.js/.test(html) ? [KATEX_HEAD] : []).concat(`<style>.katex-display { overflow-x: auto; overflow-y: hidden; padding: 6px 0; }</style>
<script>
(function () {
window.giuText = (${R.source()})(window);
window.giuText.install({ keepTex: ${own} });
window.giuRenderMath = function (el) { window.giuText.render(el, { keepTex: ${own} }); };
})();
</script>`).join('\n');
    return /<!doctype\s+html|<html[\s>]/i.test(html) ? insert(html, head) : head + '\n' + html;
  }

  const PHOTO_BANNER_CSS = `
    .giu-photo-box {
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid #37393b;
      background: #1b1c1d;
    }
    .giu-photo-img { width: 100%; max-height: 220px; object-fit: cover; display: block; }
    .giu-photo-gate {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 12px;
      font-size: 12px;
      color: #9aa0a6;
    }
    .giu-photo-gate-label { overflow-wrap: anywhere; min-width: 0; }
    .giu-photo-gate-label span { display: block; }
    .giu-photo-gate-site { color: #e3e3e3; }
    .giu-photo-warn:not(.giu-photo-busy) .giu-photo-gate-check { color: #fbbf24; }
    .giu-photo-source { padding: 6px 12px; font-size: 12px; color: #9aa0a6; overflow-wrap: anywhere; }
    .giu-photo-source a { color: inherit; text-decoration: none; }
    .giu-photo-source a:hover { text-decoration: underline; }
    .giu-photo-gate-url { margin-top: 4px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .giu-photo-btn {
      background: #37393b;
      color: #ede9fe;
      border: 1px solid #4a4d50;
      border-radius: 8px;
      padding: 5px 10px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
    }
    .giu-photo-btn:hover { background: #4a4d50; border-color: #8b5cf6; }
  `;

  // Looks at an image's address without contacting the site: asking the site for anything, even
  // whether the file exists, already sends it the address. An address is chosen by Gemini, and a
  // page it has read could make it put private text in one, for that page's owner to collect.
  // Returns { auto, host, warn }: `auto` when it may load by itself, `warn` why it looks wrong.
  // It can't prove a site is good: a clean address on an unknown site still waits for a click.
  // Embedded as source, so it uses only its arguments and globals.
  function checkImageAddress(raw) {
    // Photo sites: their addresses may hold codes, but only the site's owner sees the requests.
    const PHOTO_SITES = [
      'wikipedia.org', 'wikimedia.org', 'images.unsplash.com', 'images.pexels.com', 'cdn.pixabay.com',
      'live.staticflickr.com', 'i.ytimg.com'
    ];
    // Well-known publishers: they load by themselves when the address is clean too. Never add a
    // host where anyone can open an account and read the requests (cloudfront.net, amazonaws.com,
    // cloudinary.com, github.io, blogs, URL shorteners).
    const KNOWN_SITES = [
      'giallozafferano.it', 'giallozafferano.com', 'cucchiaio.it', 'lacucinaitaliana.it', 'lacucinaitaliana.com',
      'bbcgoodfood.com', 'seriouseats.com', 'simplyrecipes.com', 'allrecipes.com',
      'bbc.co.uk', 'bbci.co.uk', 'britannica.com', 'treccani.it', 'nationalgeographic.com',
      'nasa.gov', 'esa.int', 'noaa.gov', 'si.edu', 'metmuseum.org', 'europa.eu', 'unesco.org',
      'lonelyplanet.com', 'media-cdn.tripadvisor.com', 'm.media-amazon.com', 'ikea.com', 'apple.com', 'samsung.com'
    ];
    const SIZE_KEYS = /^(?:w|h|width|height|q|quality|fit|crop|auto|format|fm|dpr|s|sz|size|resize|v|ver|version|ext|type)$/i;
    const result = { auto: false, host: '', warn: '' };
    const warn = function (why) {
      result.warn = why;
      return result;
    };
    let url;
    let path;
    try {
      url = new URL(raw);
      path = decodeURIComponent(url.pathname);
    } catch (_) {
      return warn('the address is not valid');
    }
    const host = url.hostname;
    result.host = host;
    const under = function (sites) {
      return sites.some(function (d) { return host === d || host.endsWith('.' + d); });
    };
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return warn('the address hides its real site or uses an unusual port');
    if (under(PHOTO_SITES)) {
      result.auto = true;
      return result;
    }
    if (/^[\d.]+$|^\[/.test(host) || host.indexOf('.') === -1) return warn('the site is only a number, without a name');
    const known = under(KNOWN_SITES);
    if (!known) {
      // "wikimedia.org.example.com" and "evilwikimedia.org"; not "pineapple.com" for "apple.com".
      const copied = PHOTO_SITES.concat(KNOWN_SITES).find(function (d) { return ('.' + host).indexOf('.' + d + '.') !== -1; }) ||
        PHOTO_SITES.find(function (d) { return host.endsWith(d); });
      if (copied) return warn('the name imitates ' + copied);
      if (/(?:^|\.)xn--/.test(host)) return warn('the name uses letters that can imitate another site');
    }
    let extra = '';
    url.searchParams.forEach(function (value, key) {
      if (!extra && (!SIZE_KEYS.test(key) || value.length > 12)) extra = key;
    });
    if (extra || (url.search.length > 1 && !Array.from(url.searchParams).length)) return warn('it sends extra data to the site' + (extra ? ' ("' + extra.slice(0, 20) + '")' : ''));
    const labels = host.split('.').concat(path.split(/[/._\-\s]+/));
    if (/@/.test(path) || /\d{9,}/.test(path)) return warn('it contains an email address or a long number');
    if (labels.some(function (part) { return part.length > 28; })) return warn('it contains a long code, which can hide text');
    if (host.length + path.length > 180 || path.split(/[/._\-\s]+/).length > 18) return warn('it is unusually long');
    result.auto = known && /\.(?:jpe?g|png|webp|gif|avif)$/i.test(path);
    return result;
  }

  // Whether a photo found by name may stand in for the image of `query`: half of the words that
  // matter must be in its title ("Carbonara" for "Spaghetti alla carbonara", not "Door" for "Open
  // the front door slowly"). Embedded as source.
  function photoFits(title, query) {
    const SMALL = /^(?:the|and|with|for|from|con|alla|allo|alle|agli|della|dello|delle|del|dei|degli|dal|per|una|uno|los|las|una|des|aux|avec|pour|und|mit|der|die|das|von|com|dos|das)$/;
    const words = function (s) {
      return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^\p{L}\p{N}]+/u)
        .filter(function (w) { return w.length > 2 && !SMALL.test(w); });
    };
    const wanted = words(query);
    const got = words(String(title || '').replace(/\([^)]*\)/g, ''));
    if (!wanted.length || wanted.length > 6) return false;
    return wanted.filter(function (w) { return got.indexOf(w) !== -1; }).length * 2 >= wanted.length;
  }

  // Shows data:image/ URLs at once, and with the `autoImages` setting the addresses that
  // checkImageAddress lets through. Any other shows the site, the result and the full address
  // beside a button; meanwhile, with the setting on, a photo of the same thing is looked for on
  // Wikipedia and takes its place. The same search replaces an image that doesn't load, and
  // `giuFindBannerPhoto` does it when Gemini gave no address at all: nothing shows until one is
  // found. `window.giuPhotosChanged` is called when a button comes or goes.
  const PHOTO_BANNER_JS = `<script>
    window.giuCheckImage = ${checkImageAddress.toString()};
    window.giuPhotoFits = ${photoFits.toString()};
    // Whether an address with this result loads without a click.
    window.giuImageLoads = function (check) {
      var root = document.documentElement;
      return Boolean(check.auto && root && root.classList && root.classList.contains('giu-auto-images'));
    };
    // Asks for a photo of \`name\`; false when it can't, else \`done\` gets the photo or null.
    function findPhoto(name, done) {
      var query = String(name || '').replace(/[*_$]/g, '').trim();
      var page = document.documentElement;
      // A title is its own best match: false when it has no words, or too many to be a name.
      if (query.length > 120 || !window.giuPhotoFits(query, query) || typeof window.giuLookup !== 'function' ||
        !page || !page.classList || !page.classList.contains('giu-auto-images')) return false;
      window.giuLookup('photo', query).then(function (got) {
        done(got && String(got.url).indexOf('data:image/') === 0 && window.giuPhotoFits(got.title, query) ? got : null);
      });
      return true;
    }
    function photoSource(got) {
      var from = document.createElement('div');
      from.className = 'giu-photo-source';
      var name = String(got.title || '').replace(/\\.(?:jpe?g|png|webp|gif|tiff?)$/i, '');
      var page = /^https:\\/\\/[a-z.]+\\.(?:wikipedia|wikimedia)\\.org\\//.test(String(got.page));
      var link = document.createElement(page ? 'a' : 'span');
      if (page) {
        link.href = got.page;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      link.textContent = name;
      from.appendChild(link);
      from.appendChild(document.createTextNode(' · ' + (got.source || 'Wikipedia')));
      return from;
    }
    window.giuFindBannerPhoto = function (hostEl, name) {
      if (!hostEl) return;
      // Holds the photo's place on the page.
      var slot = document.createElement('div');
      slot.style.display = 'none';
      var asked = findPhoto(name, function (got) {
        if (!got) {
          if (slot.parentNode) slot.parentNode.removeChild(slot);
          return;
        }
        slot.style.display = '';
        window.giuRenderBannerPhoto(slot, got.url, name);
        slot.querySelector('.giu-photo-box').appendChild(photoSource(got));
      });
      if (asked) hostEl.appendChild(slot);
    };
    window.giuRenderBannerPhoto = function (hostEl, url, altText) {
      if (!hostEl || typeof url !== 'string' || !url) return;
      var isData = url.indexOf('data:image/') === 0;
      var isHttps = url.indexOf('https://') === 0;
      if (!isData && !isHttps) return;
      var box = document.createElement('div');
      box.className = 'giu-photo-box';
      var mounted = false;
      function changed() {
        if (window.giuPhotosChanged) window.giuPhotosChanged();
      }
      function mountImg(src) {
        mounted = true;
        box.textContent = '';
        var img = document.createElement('img');
        img.className = 'giu-photo-img';
        img.alt = altText || 'Illustration';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', function () {
          var gone = function () {
            if (box.parentNode) box.parentNode.removeChild(box);
          };
          // Gemini often gives an address that doesn't exist.
          var asked = src === url && !isData && findPhoto(altText, function (got) {
            box.style.display = '';
            if (got) mountFound(got);
            else gone();
          });
          if (asked) box.style.display = 'none';
          else gone();
        });
        img.src = src;
        box.appendChild(img);
      }
      function mountFound(got) {
        mountImg(got.url);
        box.appendChild(photoSource(got));
      }
      var check = isData ? null : window.giuCheckImage(url);
      if (isData || window.giuImageLoads(check)) {
        mountImg(url);
      } else {
        var gate = document.createElement('div');
        gate.className = 'giu-photo-gate' + (check.warn ? ' giu-photo-warn' : '');
        var label = document.createElement('span');
        label.className = 'giu-photo-gate-label';
        var lines = [
          ['giu-photo-gate-site', 'Image from ' + (check.host || 'an unknown site')],
          ['giu-photo-gate-check', check.warn ? 'Be careful: ' + check.warn : 'Nothing odd in the address']
        ];
        // The address itself, only when there is something to look at.
        if (check.warn) lines.push(['giu-photo-gate-url', url.length > 220 ? url.slice(0, 220) + '…' : url]);
        var status = null;
        lines.forEach(function (line, i) {
          var row = document.createElement('span');
          row.className = line[0];
          row.textContent = line[1];
          label.appendChild(row);
          if (i === 1) status = row;
        });
        label.title = url;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'giu-photo-btn';
        btn.textContent = check.warn ? 'Load anyway' : 'Load image';
        btn.addEventListener('click', function () {
          mountImg(url);
          changed();
        });
        gate.appendChild(label);
        gate.appendChild(btn);
        box.appendChild(gate);
        var result = status.textContent;
        var asked = findPhoto(altText, function (got) {
          if (mounted) return;
          gate.classList.remove('giu-photo-busy');
          if (got) mountFound(got);
          else status.textContent = result;
          changed();
        });
        if (asked) {
          status.textContent = 'Looking for a photo on Wikipedia…';
          gate.classList.add('giu-photo-busy');
        }
      }
      hostEl.appendChild(box);
    };
  </script>`;

  // Zoomable widgets share one rule: a plain scroll wheel scrolls the Gemini page, and only
  // Ctrl/Cmd + wheel (a trackpad pinch sends ctrlKey) zooms. A plain scroll over the diagram
  // shows a short hint instead, so the page never zooms a widget by accident.
  // Keeps the views named in `keep` as buttons and puts the others in one "More" list. The buttons
  // stay in the page, so the list only clicks them.
  const MORE_VIEWS_JS = `<script>
    window.giuMoreViews = function (buttons, keep, before) {
      var rest = buttons.filter(function (b) { return keep.indexOf(b) === -1 && b.style.display !== 'none'; });
      if (rest.length < 2) return;
      var list = document.createElement('select');
      list.className = 'giu-more';
      list.setAttribute('aria-label', 'More views');
      list.appendChild(new Option('More', ''));
      rest.forEach(function (b, i) {
        b.style.display = 'none';
        list.appendChild(new Option(b.textContent, String(i)));
      });
      list.options[0].hidden = true;
      function sync() {
        var at = rest.findIndex(function (b) { return b.classList.contains('active'); });
        list.value = at === -1 ? '' : String(at);
        list.classList.toggle('active', at !== -1);
      }
      list.addEventListener('change', function () { if (list.value !== '') rest[Number(list.value)].click(); });
      new MutationObserver(sync).observe(rest[0].parentNode, { subtree: true, attributes: true, attributeFilter: ['class'] });
      rest[0].parentNode.insertBefore(list, before || rest[rest.length - 1].nextSibling);
      sync();
    };
  </script>`;

  const WHEEL_ZOOM_JS = `<script>
    (function () {
      var hintEl = null, hintTimer = null;
      var isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');
      window.giuIsZoomWheel = function (e) { return Boolean(e && (e.ctrlKey || e.metaKey)); };
      window.giuShowZoomHint = function () {
        if (!hintEl) {
          hintEl = document.createElement('div');
          hintEl.className = 'giu-zoom-hint';
          hintEl.textContent = (isMac ? '⌘' : 'Ctrl') + ' + scroll to zoom';
          hintEl.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);' +
            'padding:8px 14px;border-radius:999px;background:rgba(13,13,18,0.88);color:#e3e3e3;' +
            'font:500 12px/1.2 var(--giu-font, system-ui, sans-serif);pointer-events:none;z-index:9999;' +
            'opacity:0;transition:opacity 160ms ease;';
          document.body.appendChild(hintEl);
        }
        hintEl.style.opacity = '1';
        clearTimeout(hintTimer);
        hintTimer = setTimeout(function () { hintEl.style.opacity = '0'; }, 1100);
      };
      // Zoom step for one wheel event, capped so a mouse notch (deltaY ~100) is ~19%.
      window.giuWheelZoomFactor = function (e) {
        var unit = e.deltaMode === 1 ? 0.05 : e.deltaMode ? 1 : 0.002;
        var d = -e.deltaY * unit * (e.ctrlKey ? 10 : 1);
        return Math.pow(2, Math.max(-0.25, Math.min(0.25, d)));
      };
      // Applies the rule to a d3.zoom() behaviour already called on 'selection'.
      window.giuGuardD3Zoom = function (zoom, selection) {
        if (!zoom || typeof zoom.filter !== 'function') return;
        zoom.filter(function (e) {
          if (e.type === 'wheel') return window.giuIsZoomWheel(e);
          return !e.ctrlKey && !e.button;
        });
        if (typeof zoom.wheelDelta === 'function') {
          zoom.wheelDelta(function (e) { return Math.log2(window.giuWheelZoomFactor(e)); });
        }
        if (selection && typeof selection.on === 'function') {
          selection.on('dblclick.zoom', null);
          selection.on('wheel.giuhint', function (e) {
            if (!window.giuIsZoomWheel(e) && Math.abs(e.deltaY) > Math.abs(e.deltaX)) window.giuShowZoomHint();
          });
        }
      };
    })();
  </script>`;

  root.GeminiInlineTemplates = {
    MORE_VIEWS_JS,
    WHEEL_ZOOM_JS,
    BASE_DARK_CSS,
    KATEX_HEAD,
    plainMath,
    texToPlain,
    mathToText,
    htmlHasTex,
    addRichText,
    PHOTO_BANNER_CSS,
    PHOTO_BANNER_JS,
    checkImageAddress,
    photoFits,
    escapeHtml,
    splitPanelCss,
    kpiPanelCss,
    buildSvgHtml,
    buildErrorHtml
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
