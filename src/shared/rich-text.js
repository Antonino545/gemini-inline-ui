// The one place that turns text into formulas. Every widget and the toolbar use it:
// `pieces`/`toPlain` for strings, `render` for elements (HTML and SVG), `install` for a whole
// document, canvas included. Widgets get it as source (`source()`), so `giuText` may use only its
// argument and globals.
(function (root) {
  'use strict';

  function giuText(win) {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    // TeX between $$, \[ \], \( \) or single dollars. A closing $ before a digit is a price range.
    const TEX = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^\s$\n][^$\n]*?[^\s$\n]|[^\s$\n])\$(?!\d)/g;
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
    const SUB_CHARS = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
      a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ', ',': ',' };
    const SUP_CHARS = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
      n: 'ⁿ', i: 'ⁱ', T: 'ᵀ', '*': '*', "'": '′' };

    // ---------- TeX as plain text ----------

    // "\frac{1}{x_s} \le \sqrt{2}" -> "1/x_s ≤ √2". Scripts stay for `pieces`.
    function untex(tex) {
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

    // A TeX command written with one backslash in a string arrives as a tab and "ext".
    function restoreTex(tex) {
      return tex.replace(/[\t\f\v](?=[a-z]|$)/g, function (c) {
        return '\\' + (c === '\t' ? 't' : c === '\f' ? 'f' : 'v');
      });
    }

    // Cuts a text into plain parts and TeX. Without KaTeX only what looks like TeX counts.
    function split(text, katex) {
      if (text.indexOf('$') === -1 && text.indexOf('\\') === -1) return [{ text: text }];
      const s = text.replace(/\$[\t\f\v](?=[a-z])/g, restoreTex);
      const out = [];
      let last = 0;
      TEX.lastIndex = 0;
      for (let m = TEX.exec(s); m; m = TEX.exec(s)) {
        const body = m[1] || m[2] || m[3] || m[4];
        if (!katex && m[4] !== undefined && !/[\\^_={]/.test(body) && /\s/.test(body)) continue;
        if (m.index > last) out.push({ text: s.slice(last, m.index) });
        out.push({ tex: restoreTex(body), raw: m[0], display: m[1] !== undefined || m[2] !== undefined });
        last = m.index + m[0].length;
      }
      if (last < s.length) out.push({ text: s.slice(last) });
      return out;
    }

    // ---------- formulas written as plain text ----------

    // Before the symbol: a gap, a sign or an operator, then maybe a coefficient or the d of "dx_s/dt".
    const BEFORE = '(^|[^\\p{L}\\p{M}\\p{N}_.$\\\\/@-]|[-+−ΔΣ∂∇]|[\\d)]\\/|\\/)((?:\\d{1,4}|[d∂∇][²³]?|[Α-Ωα-ω])?)';
    // Script letters too (ℛ, ℒ, 𝒜): Unicode files them under no alphabet.
    const SYMBOL = "([\\p{Script=Latin}\\p{Script=Greek}ℂ-ℴ\\u{1D400}-\\u{1D7FF}]\\p{M}*['′]{0,3})";
    // Operators and usual names, only with a short script: max_x, log_2, ∑_i, CO_2.
    const NAMED = '(?<![\\p{L}\\p{N}_])((?:arg)?(?:max|min)|log|lim|sup|inf|CO|NO|SO|NH)|([∑∏∫∮⋃⋂‖|)\\]])';
    const SUB = '_([A-Za-z0-9Α-Ωα-ωℓ]{1,12}(?:,[A-Za-z0-9]{1,3})?|∞)(?![\\p{L}\\p{N}_])';
    const SUP = '\\^([-−+]?\\d{1,3}|[-−+]?[A-Za-zΑ-Ωα-ω]|[-−+][A-Za-zα-ω]{2}|[*∞])(?![\\p{L}\\p{N}])';

    // Bare scripts (x_s, f^2): one-letter symbols only, so file_name or snake_case stay as they are,
    // and a long subscript counts only in an equation.
    function bare(text, equation, out) {
      const RE = new RegExp('(?:' + BEFORE + SYMBOL + '|' + NAMED + ')' + SUB + "|([\\p{L}\\p{M}\\p{N})\\]|‖'′])" + SUP, 'gu');
      // A power right after a subscript, or the other way round: x_s^2, ∫_0^1.
      const NEXT = { sub: new RegExp(SUP, 'uy'), sup: new RegExp(SUB, 'uy') };
      let last = 0;
      let found = false;
      for (let m = RE.exec(text); m; m = RE.exec(text)) {
        const raised = m[7] !== undefined;
        const named = m[4] || m[5];
        let script = raised ? m[8] : m[6];
        if (!raised && script.length > 3 && !equation) continue;
        if (named && !raised && script.length > 2) continue;
        // "y_l/c_l", "∂L/∂x_i" and "dU/dx_s", but not the path a/b_c.
        if (m[1] === '/' && !(found && m.index === last) && !/^[∂∇]/.test(m[2]) && !(m[2] === 'd' && /(?:^|[^\p{L}\p{N}])d\p{L}$/u.test(text.slice(0, m.index)))) continue;
        let end = m.index + m[0].length;
        // H_2O: the letters after the number are the next symbol.
        const atoms = !raised && /^(\d+)[A-Z][A-Za-z]?$/.exec(script);
        if (atoms) {
          end -= script.length - atoms[1].length;
          script = atoms[1];
        }
        const base = raised ? m[7] : named || m[1] + m[2] + m[3];
        const kind = raised ? 'sup' : 'sub';
        out.push({ kind: '', text: text.slice(last, m.index) + base }, { kind: kind, text: script });
        found = true;
        NEXT[kind].lastIndex = end;
        const more = NEXT[kind].exec(text);
        if (more) {
          out.push({ kind: raised ? 'sub' : 'sup', text: more[1] });
          end += more[0].length;
        }
        last = RE.lastIndex = end;
      }
      if (last < text.length) out.push({ kind: '', text: text.slice(last) });
      return found;
    }

    function closing(text, from, open, close) {
      let depth = 0;
      for (let i = from; i < text.length && i - from < 200; i += 1) {
        if (text[i] === open) depth += 1;
        else if (text[i] === close) {
          depth -= 1;
          if (!depth) return i;
        }
      }
      return -1;
    }

    // Braces and brackets say it is a formula, whatever the length: w_{v1,v2}, N^(5/2).
    function explicit(text, i) {
      const mark = text[i];
      const open = text[i + 1];
      if (!(open === '{' || (open === '(' && mark === '^')) || !i) return null;
      const base = mark === '_' ? /[\p{L}\p{M}\p{N})\]}'′‖|∑∏∫∮⋃⋂∞*]$/u : /[\p{L}\p{M}\p{N})\]}'′‖∑∏∫∮⋃⋂∞*]$/u;
      if (!base.test(text.slice(Math.max(0, i - 2), i))) return null;
      const word = text.slice(0, i).split(/\s/).pop();
      if (/:\/\/|@/.test(word)) return null;
      const end = closing(text, i + 1, open, open === '{' ? '}' : ')');
      if (end === -1 || end === i + 2) return null;
      let script = text.slice(i + 2, end);
      // f^(n) is a derivative and keeps its brackets; N^(5/2) needs none once raised.
      if (open === '(' && !/[-+−/·×*=,^ ]/.test(script)) script = '(' + script + ')';
      return { kind: mark === '_' ? 'sub' : 'sup', text: script, end: end + 1 };
    }

    // "f_d = μ_d·m·g" in pieces of text, subscript ("sub") and superscript ("sup"); a script may hold
    // a formula of its own. Null when there is nothing to change.
    function pieces(value) {
      if (!/[_^]/.test(value)) return null;
      // Spelled-out signs, only where a formula follows.
      const text = String(value).replace(/\bsum(?=_[{A-Za-z]|\s+[A-Za-zΑ-Ωα-ω]_)/g, 'Σ').replace(/\bprod(?=_[{A-Za-z])/g, 'Π')
        .replace(/(_\{[^{}]*?) in (?=[A-Z])/g, '$1 ∈ ');
      const equation = /[=≈≤≥<>]/.test(text);
      const out = [];
      let last = 0;
      let found = false;
      for (let i = 1; i < text.length; i += 1) {
        if (text[i] !== '_' && text[i] !== '^') continue;
        let group = explicit(text, i);
        if (!group) continue;
        if (i > last && bare(text.slice(last, i), equation, out)) found = true;
        while (group) {
          out.push({ kind: group.kind, text: group.text });
          found = true;
          last = group.end;
          // x_{i}^2, x_{i}^{n}
          const next = text[last] === '_' || text[last] === '^' ? explicit(text, last) : null;
          const short = !next && new RegExp(group.kind === 'sub' ? SUP : SUB, 'uy');
          if (short) {
            short.lastIndex = last;
            const m = short.exec(text);
            if (m) {
              out.push({ kind: group.kind === 'sub' ? 'sup' : 'sub', text: m[1] });
              last += m[0].length;
            }
          }
          group = next;
        }
        i = last - 1;
      }
      if (last < text.length && bare(text.slice(last), equation, out)) found = true;
      return found ? out : null;
    }

    // Where only characters fit (options, tooltips, canvas fallbacks): x₁, Σ, or q_total where
    // Unicode has no such letter.
    function scriptsToUnicode(text) {
      const parts = pieces(text);
      if (!parts) return text;
      return parts.map(function (p) {
        if (!p.kind) return p.text;
        const inner = scriptsToUnicode(p.text);
        const table = p.kind === 'sub' ? SUB_CHARS : SUP_CHARS;
        const chars = Array.from(inner);
        if (chars.every(function (c) { return table[c] !== undefined; })) return chars.map(function (c) { return table[c]; }).join('');
        const mark = p.kind === 'sub' ? '_' : '^';
        return mark + (/^[\p{L}\p{N}]+$/u.test(inner) ? inner : '(' + inner + ')');
      }).join('');
    }

    function toPlain(value) {
      if (typeof value !== 'string') return value;
      return scriptsToUnicode(split(value, false).map(function (p) { return p.tex === undefined ? p.text : untex(p.tex); }).join(''));
    }

    // Only the TeX, for sources a library parses itself (Mermaid, outlines).
    function untexAll(value) {
      if (typeof value !== 'string') return value;
      return split(value, false).map(function (p) { return p.tex === undefined ? p.text : untex(p.tex); }).join('');
    }

    // ---------- elements ----------

    function htmlScripts(doc, into, text) {
      (pieces(text) || [{ kind: '', text: text }]).forEach(function (p) {
        if (!p.kind) {
          into.appendChild(doc.createTextNode(p.text));
          return;
        }
        const el = doc.createElement(p.kind);
        el.style.cssText = 'font-size:0.72em;line-height:0';
        htmlScripts(doc, el, p.text);
        into.appendChild(el);
      });
    }

    function svgScripts(doc, into, parts) {
      let shift = 0; // back to the line after a script, in em of the text
      parts.forEach(function (p) {
        const span = doc.createElementNS(SVG_NS, 'tspan');
        span.textContent = p.kind ? scriptsToUnicode(p.text) : p.text;
        if (p.kind) {
          const dy = p.kind === 'sub' ? 0.24 : -0.36;
          span.setAttribute('font-size', '0.75em');
          span.setAttribute('dy', (shift + dy) / 0.75 + 'em');
          shift = -dy;
        } else if (shift) {
          span.setAttribute('dy', shift + 'em');
          shift = 0;
        }
        into.appendChild(span);
      });
    }

    const mono = function (el) {
      const view = el.ownerDocument.defaultView;
      return Boolean(view && view.getComputedStyle && /mono/i.test(view.getComputedStyle(el).fontFamily));
    };
    // Code stays as written: code elements, what is marked as code, and text in a monospace font
    // (unless the whole page is, which the user may have chosen).
    const AS_WRITTEN = 'script, style, code, pre, textarea, [contenteditable], [data-giu-code], .katex';

    function drawNode(node, options) {
      const text = node.nodeValue;
      const p = node.parentElement;
      if (!p || !text || !/[_^$\\]/.test(text) || p.closest(AS_WRITTEN)) return;
      const doc = node.ownerDocument;
      if (mono(p) && !(doc.body && mono(doc.body))) return;
      // Only characters: a select's options, SVG tooltips and drawings that measure their own text.
      if (p.closest('option, title, [data-giu-plain]')) {
        const done = toPlain(text);
        if (done !== text) node.nodeValue = done;
        return;
      }
      const svg = p.namespaceURI === SVG_NS;
      const katex = !svg && !options.keepTex && win.katex;
      const parts = split(text, Boolean(win.katex) && !options.keepTex);
      const changes = parts.some(function (s) { return s.tex !== undefined ? !options.keepTex : pieces(s.text) !== null; });
      if (!changes) return;
      const frag = doc.createDocumentFragment();
      if (svg) {
        const flat = [];
        parts.forEach(function (s) {
          const plain = s.tex === undefined ? s.text : options.keepTex ? s.raw : untex(s.tex);
          Array.prototype.push.apply(flat, pieces(plain) || [{ kind: '', text: plain }]);
        });
        svgScripts(doc, frag, flat);
      } else {
        parts.forEach(function (s) {
          if (s.tex === undefined) {
            htmlScripts(doc, frag, s.text);
          } else if (options.keepTex) {
            frag.appendChild(doc.createTextNode(s.raw));
          } else if (katex) {
            const span = doc.createElement('span');
            try {
              katex.render(s.tex, span, { throwOnError: false, errorColor: '#f87171', displayMode: s.display });
            } catch (_) {
              span.textContent = s.raw;
            }
            frag.appendChild(span);
          } else {
            htmlScripts(doc, frag, untex(s.tex));
          }
        });
      }
      // In a flex or grid box every piece would become a column of its own.
      const view = doc.defaultView;
      const box = !svg && view && view.getComputedStyle && /flex|grid/.test(view.getComputedStyle(p).display) ? doc.createElement('span') : null;
      if (box) box.appendChild(frag);
      node.parentNode.replaceChild(box || frag, node);
    }

    const ATTRIBUTES = ['title', 'aria-label', 'placeholder', 'alt'];
    function drawAttributes(el) {
      ATTRIBUTES.forEach(function (name) {
        const value = el.getAttribute(name);
        if (!value || !/[_^$\\]/.test(value)) return;
        const done = toPlain(value);
        if (done !== value) el.setAttribute(name, done);
      });
    }

    function render(target, options) {
      if (!target) return;
      const opts = options || {};
      if (target.nodeType === 3) {
        drawNode(target, opts);
        return;
      }
      if (target.nodeType !== 1) return;
      const walker = target.ownerDocument.createTreeWalker(target, 5 /* elements and text */, null);
      const texts = [];
      for (let n = target; n; n = walker.nextNode()) {
        if (n.nodeType === 3) texts.push(n);
        else drawAttributes(n);
      }
      texts.forEach(function (n) { drawNode(n, opts); });
    }

    // ---------- canvas ----------

    // Text drawn on a canvas (charts, scenes) gets real sub- and superscripts, placed by hand.
    function patchCanvas(options) {
      const proto = win.CanvasRenderingContext2D && win.CanvasRenderingContext2D.prototype;
      if (!proto || proto.giuText) return;
      proto.giuText = true;
      const fill = proto.fillText;
      const stroke = proto.strokeText;
      const measure = proto.measureText;

      // The text as runs of {text, kind}, or null when it can be drawn as it is.
      function runs(value) {
        const text = String(value);
        if (!/[_^$\\]/.test(text)) return null;
        const plain = options.keepTex ? text : untexAll(text);
        const parts = pieces(plain);
        if (!parts) return plain === text ? null : [{ kind: '', text: plain }];
        return parts.map(function (p) { return { kind: p.kind, text: p.kind ? scriptsToUnicode(p.text) : p.text }; });
      }
      // Sets the font of each run in turn and calls back with its width.
      function walk(ctx, list, each) {
        const font = ctx.font;
        const size = parseFloat((/(\d*\.?\d+)px/.exec(font) || [0, 10])[1]);
        let x = 0;
        list.forEach(function (run) {
          ctx.font = run.kind ? font.replace(/(\d*\.?\d+)px/, (size * 0.72) + 'px') : font;
          const width = measure.call(ctx, run.text).width;
          if (each) each(run, x, run.kind === 'sub' ? size * 0.22 : run.kind === 'sup' ? -size * 0.36 : 0);
          x += width;
        });
        ctx.font = font;
        return x;
      }
      function draw(ctx, original, value, x, y, maxWidth) {
        const list = runs(value);
        if (!list) {
          if (maxWidth === undefined) original.call(ctx, value, x, y);
          else original.call(ctx, value, x, y, maxWidth);
          return;
        }
        const width = walk(ctx, list);
        const squeeze = maxWidth !== undefined && width > maxWidth ? maxWidth / width : 1;
        const align = ctx.textAlign;
        const rtl = ctx.direction === 'rtl';
        const back = align === 'center' ? width / 2 : align === 'right' || (align === 'end' && !rtl) || (align === 'start' && rtl) ? width : 0;
        ctx.save();
        ctx.translate(x - back * squeeze, y);
        ctx.scale(squeeze, 1);
        ctx.textAlign = 'left';
        walk(ctx, list, function (run, at, dy) { original.call(ctx, run.text, at, dy); });
        ctx.restore();
      }
      proto.fillText = function (value, x, y, maxWidth) { draw(this, fill, value, x, y, maxWidth); };
      proto.strokeText = function (value, x, y, maxWidth) { draw(this, stroke, value, x, y, maxWidth); };
      proto.measureText = function (value) {
        const list = runs(value);
        if (!list) return measure.call(this, value);
        const m = measure.call(this, list.map(function (r) { return r.text; }).join(''));
        const out = {};
        for (const key in m) out[key] = m[key];
        out.width = walk(this, list);
        return out;
      };
    }

    // ---------- a whole document ----------

    // Draws the formulas of a page, now and whenever its scripts add text. `keepTex` leaves $...$
    // to a page that brings its own KaTeX or MathJax.
    function install(options) {
      const opts = options || {};
      const doc = win.document;
      patchCanvas(opts);
      function start() {
        const watcher = new win.MutationObserver(function (records) {
          records.forEach(function (r) {
            if (r.type === 'characterData') render(r.target, opts);
            else if (r.type === 'attributes') drawAttributes(r.target);
            else r.addedNodes.forEach(function (n) { if (n.isConnected) render(n, opts); });
          });
          watcher.takeRecords(); // our own changes
        });
        render(doc.body, opts);
        watcher.observe(doc.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
      }
      if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
      else start();
    }

    return { untex: untex, untexAll: untexAll, pieces: pieces, toPlain: toPlain, render: render, install: install };
  }

  const api = giuText(root);
  api.source = function () { return giuText.toString(); };
  root.GeminiInlineUIRichText = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
