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

  // Safe DOM-based $...$ and $$...$$ KaTeX renderer (never uses innerHTML on untrusted text).
  const KATEX_RENDER_JS = `<script>
    // A closing $ followed by a digit is a price range ("$899-$999"), not math.
    function restoreTex(tex) {
      return tex.replace(/[\\t\\f\\v](?=[a-z]|$)/g, function (c) {
        return '\\\\' + (c === '\\t' ? 't' : c === '\\f' ? 'f' : 'v');
      });
    }
    window.giuRenderMath = function (rootEl) {
      if (!rootEl || !window.katex) return;
      var MATH_RE = /\\$\\$([\\s\\S]+?)\\$\\$|\\$([^\\s$\\n][^$\\n]*?[^\\s$\\n]|[^\\s$\\n])\\$(?!\\d)/g;
      var walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
      var nodes = [];
      var cur;
      while ((cur = walker.nextNode())) {
        if (!cur.nodeValue || cur.nodeValue.indexOf('$') === -1) continue;
        var p = cur.parentElement;
        if (p && p.closest('script, style, code, pre, textarea, option, svg, [contenteditable], .katex')) continue;
        nodes.push(cur);
      }
      nodes.forEach(function (node) {
        // A TeX command written with one backslash in a string arrives as a tab and "ext".
        var text = node.nodeValue.replace(/\\$[\\t\\f\\v](?=[a-z])/g, restoreTex);
        MATH_RE.lastIndex = 0;
        var m = MATH_RE.exec(text);
        if (!m) return;
        var frag = document.createDocumentFragment();
        var last = 0;
        while (m) {
          if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
          var display = m[1] !== undefined;
          var tex = restoreTex(display ? m[1] : m[2]);
          var span = document.createElement('span');
          try {
            window.katex.render(tex, span, { throwOnError: false, errorColor: '#f87171', displayMode: display });
          } catch (_) {
            span.textContent = m[0];
          }
          frag.appendChild(span);
          last = m.index + m[0].length;
          m = MATH_RE.exec(text);
        }
        if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
        if (node.parentNode) node.parentNode.replaceChild(frag, node);
      });
    };
  </script>`;

  // TeX as plain text, for places that can't hold KaTeX (canvas, SVG, outlines):
  // "\frac{1}{x_s} \le \sqrt{2}" -> "1/x_s ≤ √2". Scripts stay for plainMath / unicodeScripts.
  function texToPlain(tex) {
    const SYMBOLS = {
      alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
      vartheta: 'ϑ', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ',
      phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ',
      Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
      sum: 'Σ', prod: 'Π', int: '∫', oint: '∮', partial: '∂', nabla: '∇', infty: '∞', cdot: '·', times: '×',
      div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', ne: '≠', approx: '≈', sim: '∼',
      equiv: '≡', propto: '∝', in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', cup: '∪', cap: '∩', forall: '∀',
      exists: '∃', to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', implies: '⇒', iff: '⇔',
      Leftrightarrow: '⇔', mapsto: '↦', ldots: '…', cdots: '⋯', dots: '…', circ: '∘', deg: '°', star: '⋆'
    };
    let s = String(tex === undefined || tex === null ? '' : tex);
    const simple = function (x) { return /^[\w.]+$/.test(x) ? x : '(' + x + ')'; };
    for (let i = 0; i < 4; i += 1) {
      s = s.replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, function (_, a, b) { return simple(a) + '/' + simple(b); })
        .replace(/\\sqrt\{([^{}]*)\}/g, function (_, a) { return '√' + simple(a); })
        .replace(/\\(?:text|mathrm|mathbf|mathit|operatorname|textbf|boldsymbol|vec|hat|bar|tilde)\{([^{}]*)\}/g, '$1')
        .replace(/\\dot\{?([A-Za-z])\}?/g, '$1̇');
    }
    return s
      .replace(/\\left|\\right|\\big|\\Big|\\bigg/g, '')
      .replace(/\\[,;:! ]|\\quad|\\qquad|~/g, ' ')
      .replace(/\\([A-Za-z]+)/g, function (all, name) { return SYMBOLS[name] || name; })
      .replace(/\\([{}%$&#_])/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // x_1 -> x₁, x^2 -> x² where Unicode has the characters; otherwise the text stays.
  function unicodeScripts(text) {
    const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
      a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ', ',': ',' };
    const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
      n: 'ⁿ', i: 'ⁱ', T: 'ᵀ', '*': '*', "'": '′' };
    const swap = function (script, table) {
      const chars = Array.from(script);
      return chars.every(function (c) { return table[c] !== undefined; }) ? chars.map(function (c) { return table[c]; }).join('') : null;
    };
    const pieces = plainMath(text);
    if (!pieces) return text;
    return pieces.map(function (p) {
      if (!p.kind) return p.text;
      const done = swap(p.text, p.kind === 'sub' ? SUB : SUP);
      return done !== null ? done : (p.kind === 'sub' ? '_' : '^') + (p.text.length > 1 ? '{' + p.text + '}' : p.text);
    }).join('')
      // A power right after a subscript (x_2^2): its symbol was taken by the subscript.
      .replace(/([₀-₉ₐ-ₜᵢ-ᵥⱼ])\^(\{([^{}]+)\}|[-+]?\d{1,3})/g, function (all, before, _, inner) {
        const done = swap(inner || all.slice(2), SUP);
        return done !== null ? before + done : all;
      });
  }

  // Text with formulas for canvas and outlines: "$\frac{1}{x_1}$ (Mbps)" -> "1/x₁ (Mbps)".
  function mathToText(value) {
    if (typeof value !== 'string') return value;
    const plain = /\$|\\[A-Za-z]/.test(value)
      ? value.replace(/\$\$([^$]+)\$\$|\$([^$\n]+)\$/g, function (_, a, b) { return texToPlain(a || b); })
      : value;
    return unicodeScripts(plain);
  }

  // Formulas written as plain text: "f_d = μ_d·m·g" in pieces of text, subscript ("sub") and
  // superscript ("sup"). One-letter symbols only, so file_name or snake_case stay as they are;
  // a long subscript counts only in an equation. Null when there is nothing to change.
  // Embedded in html widgets as source.
  function plainMath(text) {
    if (!/[_^]/.test(text)) return null;
    // Before the symbol: a gap, a sign or an operator, then maybe a coefficient or the d of "dx_s/dt".
    const BEFORE = '(^|[^\\p{L}\\p{M}\\p{N}_.$\\\\/@-]|[-+−ΔΣ∂∇]|[\\d)]\\/|\\/)((?:\\d{1,4}|[d∂∇][²³]?|[Α-Ωα-ω])?)';
    // Script letters too (ℛ, ℒ, 𝒜): Unicode files them under no alphabet.
    const SYMBOL = "([\\p{Script=Latin}\\p{Script=Greek}ℂ-ℴ\\u{1D400}-\\u{1D7FF}]\\p{M}*['′]{0,3})";
    // Operators and usual names, only with a short or braced script: max_x, log_2, ∑_i, CO_2.
    const NAMED = '(?<![\\p{L}\\p{N}_])((?:arg)?(?:max|min)|log|lim|sup|inf|CO|NO|SO|NH)|([∑∏∫∮⋃⋂‖|)\\]])';
    const SUB = '_(?:\\{([^{}]{1,24})\\}|([A-Za-z0-9Α-Ωα-ωℓ]{1,12}(?:,[A-Za-z0-9]{1,3})?|∞))(?![\\p{L}\\p{N}_])';
    const SUP = "\\^(?:\\{([^{}]{1,16})\\}|([-−+]?\\d{1,3}|[-−+]?[A-Za-zΑ-Ωα-ω]|[-−+][A-Za-zα-ω]{2}|[*∞])(?![\\p{L}\\p{N}]))";
    const RE = new RegExp('(?:' + BEFORE + SYMBOL + '|' + NAMED + ')' + SUB + "|([\\p{L}\\p{M}\\p{N})\\]|‖'′])" + SUP, 'gu');
    // A power right after a subscript, or the other way round: x_s^2, ∫_0^1.
    const NEXT = { sub: new RegExp(SUP, 'uy'), sup: new RegExp(SUB, 'uy') };
    // Spelled-out signs, only where a formula follows.
    text = String(text).replace(/\bsum(?=_[{A-Za-z]|\s+[A-Za-zΑ-Ωα-ω]_)/g, 'Σ').replace(/\bprod(?=_[{A-Za-z])/g, 'Π')
      .replace(/(_\{[^{}]*?) in (?=[A-Z])/g, '$1 ∈ ');
    const equation = /[=≈≤≥<>]/.test(text);
    const out = [];
    let last = 0;
    for (let m = RE.exec(text); m; m = RE.exec(text)) {
      const raised = m[8] !== undefined;
      const named = m[4] || m[5];
      let script = raised ? m[9] || m[10] : m[6] || m[7];
      // A braced condition under a sum is one even without an equation: Σ_{s: l ∈ R_s}.
      if (!raised && script.length > 3 && !equation && !(m[6] && (named || m[3] === 'Σ' || m[3] === 'Π'))) continue;
      if (named && m[7] && m[7].length > 2) continue;
      // "y_l/c_l", "∂L/∂x_i" and "dU/dx_s", but not the path a/b_c.
      if (m[1] === '/' && !(out.length && m.index === last) && !/^[∂∇]/.test(m[2]) && !(m[2] === 'd' && /(?:^|[^\p{L}\p{N}])d\p{L}$/u.test(text.slice(0, m.index)))) continue;
      let end = m.index + m[0].length;
      // H_2O: the letters after the number are the next symbol.
      const atoms = !raised && /^(\d+)[A-Z][A-Za-z]?$/.exec(m[7] || '');
      if (atoms) {
        end -= script.length - atoms[1].length;
        script = atoms[1];
      }
      const base = raised ? m[8] : named || m[1] + m[2] + m[3];
      const kind = raised ? 'sup' : 'sub';
      out.push({ kind: '', text: text.slice(last, m.index) + base }, { kind: kind, text: script });
      NEXT[kind].lastIndex = end;
      const more = NEXT[kind].exec(text);
      if (more) {
        out.push({ kind: raised ? 'sub' : 'sup', text: more[1] || more[2] });
        end += more[0].length;
      }
      last = RE.lastIndex = end;
    }
    if (!out.length) return null;
    if (last < text.length) out.push({ kind: '', text: text.slice(last) });
    return out;
  }

  // Draws plainMath's pieces in a page: <sub>/<sup>, or shifted tspans inside SVG text.
  // \`skipCode\`: text in a monospace font is an identifier (user_id, a_i), not a formula.
  function renderPlainMath(root, skipCode) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    const found = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.nodeValue || !/[_^]/.test(n.nodeValue)) continue;
      const p = n.parentElement;
      if (!p || p.closest('script, style, code, pre, textarea, option, title, [contenteditable], .katex')) continue;
      if (skipCode && /mono/i.test(getComputedStyle(p).fontFamily)) continue;
      const pieces = plainMath(n.nodeValue);
      if (pieces) found.push({ node: n, pieces: pieces, svg: p.namespaceURI === 'http://www.w3.org/2000/svg' });
    }
    found.forEach(function (f) {
      const frag = document.createDocumentFragment();
      let shift = 0; // back to the line after a script, in em of the text
      f.pieces.forEach(function (piece) {
        if (!f.svg) {
          const el = piece.kind ? document.createElement(piece.kind) : null;
          if (el) {
            // A script may have a script of its own: l ∈ R_k under a sum.
            (plainMath(piece.text) || [{ kind: '', text: piece.text }]).forEach(function (inner) {
              const part = inner.kind ? document.createElement(inner.kind) : null;
              if (part) part.textContent = inner.text;
              el.appendChild(part || document.createTextNode(inner.text));
            });
            el.style.cssText = 'font-size:0.72em;line-height:0';
          }
          frag.appendChild(el || document.createTextNode(piece.text));
          return;
        }
        const span = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
        span.textContent = piece.text;
        if (piece.kind) {
          const dy = piece.kind === 'sub' ? 0.24 : -0.36;
          span.setAttribute('font-size', '0.75em');
          span.setAttribute('dy', (shift + dy) / 0.75 + 'em');
          shift = -dy;
        } else if (shift) {
          span.setAttribute('dy', shift + 'em');
          shift = 0;
        }
        frag.appendChild(span);
      });
      // In a flex or grid box every piece would become a column of its own.
      const box = !f.svg && /flex|grid/.test(getComputedStyle(f.node.parentNode).display) ? document.createElement('span') : null;
      if (box) box.appendChild(frag);
      f.node.parentNode.replaceChild(box || frag, f.node);
    });
  }

  // Draws formulas in a page, also in text its scripts add later: $...$ with KaTeX when the page
  // has it, and the ones written as plain text (x_s, f^2) as sub/superscripts.
  function watchMath(skipCode) {
    return `<style>.katex-display { overflow-x: auto; overflow-y: hidden; padding: 6px 0; }</style>
  <script>
    (function () {
      ${plainMath.toString()}
      ${renderPlainMath.toString()}
      function draw() {
        if (window.giuRenderMath) window.giuRenderMath(document.body);
        renderPlainMath(document.body, ${Boolean(skipCode)});
      }
      function start() {
        var watcher = new MutationObserver(function () {
          draw();
          watcher.takeRecords(); // our own changes
        });
        draw();
        watcher.observe(document.body, { childList: true, subtree: true, characterData: true });
      }
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
      else start();
    })();
  </script>`;
  }

  // Every widget our templates draw as HTML from data: its texts may hold formulas in either form.
  function addTemplateMath(html, insert, tex) {
    const katex = tex && !/giuRenderMath\(/.test(html) ? [KATEX_HEAD, KATEX_RENDER_JS] : [];
    return insert(html, katex.concat(watchMath(true)).join('\n'));
  }

  // TeX between dollars, not prices and not the \${...} of a template literal.
  function htmlHasTex(code) {
    return /\$\$[^$`]+\$\$|(?<!\\)\$(?![{\s\d])[^$\n`]*[\\^_=][^$\n`]*\$(?![{\d])/.test(code);
  }

  // Pages that bring their own KaTeX or MathJax are left alone.
  function htmlHasMath(code) {
    const text = String(code || '');
    if (/katex|mathjax/i.test(text)) return false;
    return htmlHasTex(text) || plainMath(text) !== null;
  }

  // `insert` puts a snippet in a full document's head (runtimeShim.insertIntoFullDocument).
  function addHtmlMath(code, insert) {
    if (!htmlHasMath(code)) return code;
    const head = (htmlHasTex(code) ? [KATEX_HEAD, KATEX_RENDER_JS] : []).concat(watchMath(false)).join('\n');
    return /<!doctype\s+html|<html[\s>]/i.test(code) ? insert(code, head) : head + '\n' + code;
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
    renderPlainMath,
    texToPlain,
    unicodeScripts,
    mathToText,
    htmlHasMath,
    htmlHasTex,
    addTemplateMath,
    addHtmlMath,
    KATEX_RENDER_JS,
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
