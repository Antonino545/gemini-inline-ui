(function (root) {
  'use strict';

  const protocol = root.GeminiInlineUIProtocol;
  const S = root.GeminiInlineUISelectors;
  if (!protocol || !S) {
    return;
  }

  const { classifyCodeBlock, looksLikeStreamingInteractiveBlock, splitRunOnFences, DEFAULT_SETTINGS } = protocol;
  const STREAM_DEBOUNCE_MS = 400;
  // If a block's text has not changed for this long, finalize it even when the page still
  // looks like it is generating. Guards against Stop-button selectors that never clear
  // (unmatched UI language, another "Stop" button on the page, Gemini markup changes).
  const STUCK_FINALIZE_MS = 10000;

  // Pure decision used by checkStable; exported for tests.
  // Finalizes when generation ends, when the block itself is already complete (e.g. closed
  // tag, valid JSON, or Gemini has moved on to content after it), or after STUCK_FINALIZE_MS.
  function shouldFinalize(generationActive, msSinceLastChange, blockComplete) {
    return !generationActive || Boolean(blockComplete) || msSinceLastChange >= STUCK_FINALIZE_MS;
  }

  const OWN_UI_RE = /\bgiu-(?:widget|loading-card|streaming-pill|manual-bar|manual-render-btn)\b/;
  const FORMAT_PARSERS = {
    flashcards: 'parseFlashcards',
    chart: 'parseChartSpec',
    graph: 'parseGraphSpec',
    table: 'parseTableSpec',
    flow: 'parseFlowSpec',
    metrics: 'parseMetricsSpec',
    quiz: 'parseQuizSpec',
    schema: 'parseSchemaSpec',
    travel: 'parseTravelSpec',
    recipe: 'parseRecipeSpec',
    ui: 'parseUiSpec'
  };

  function hasMeaningfulContent(node) {
    if (!node) return false;
    if (node.nodeType === 3) {
      return /\S/.test(node.textContent || '');
    }
    if (node.nodeType !== 1) return false;
    if (OWN_UI_RE.test(node.className || '')) return false;
    if (node.tagName === 'CODE-BLOCK' || node.tagName === 'PRE' || node.tagName === 'TABLE') {
      return true;
    }
    return /\S/.test(node.textContent || '');
  }

  function hasContentAfterBlock(blockRoot) {
    const msgContainer = blockRoot && blockRoot.closest ? blockRoot.closest(S.MODEL_RESPONSE) : null;
    if (!msgContainer) return false;
    let cur = blockRoot;
    while (cur && cur !== msgContainer) {
      let sib = cur.nextSibling;
      while (sib) {
        if (hasMeaningfulContent(sib)) {
          return true;
        }
        sib = sib.nextSibling;
      }
      cur = cur.parentNode;
    }
    return false;
  }

  function isBlockCompleteForEarlyRender(format, text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return false;
    if (format === 'html') {
      if (/<!doctype\s+html|<html[\s>]/i.test(trimmed)) {
        return /<\/html>\s*$/i.test(trimmed) || /<\/body>\s*$/i.test(trimmed);
      }
      const openScripts = (trimmed.match(/<script\b/gi) || []).length;
      const closeScripts = (trimmed.match(/<\/script>/gi) || []).length;
      const openStyles = (trimmed.match(/<style\b/gi) || []).length;
      const closeStyles = (trimmed.match(/<\/style>/gi) || []).length;
      // Markup for the giu kit does nothing until its script arrives.
      if (openScripts === 0 && !trimmed.replace(/<!--[\s\S]*?-->/g, '').trim()) return false;
      // Without scripts, a page without </html> ends when its last <div> closes: any other ">" is
      // just as far as Gemini got. (Scripts may hold unbalanced markup in their strings.)
      if (openScripts === 0 && (trimmed.match(/<div\b/gi) || []).length > (trimmed.match(/<\/div>/gi) || []).length) return false;
      return openScripts === closeScripts && openStyles === closeStyles && />\s*$/.test(trimmed);
    }
    if (format === 'svg') {
      return /<\/svg>\s*$/i.test(trimmed);
    }
    // A Mermaid chart has no closing bracket to tell when it ends; wait for the reply to
    // finish (or move on past the block) instead of drawing half the series.
    if (format === 'chart' && protocol.isMermaidChart && protocol.isMermaidChart(trimmed)) {
      return false;
    }
    const parserName = FORMAT_PARSERS[format];
    if (parserName && typeof protocol[parserName] === 'function') {
      // The parsers also close brackets Gemini forgot: here a missing one means more is coming.
      const whole = root.GeminiInlineLenient ? root.GeminiInlineLenient.isWholeJson(trimmed) : true;
      return /[}\]]\s*$/.test(trimmed) && whole && Boolean(protocol[parserName](trimmed).ok);
    }
    return false;
  }

  function isBlockLikelyComplete(format, text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return false;
    if (format === 'html' && /<!doctype\s+html|<html[\s>]/i.test(trimmed)) {
      return /<\/html>\s*$/i.test(trimmed) || /<\/body>\s*$/i.test(trimmed);
    }
    if (format === 'svg') {
      return /<\/svg>\s*$/i.test(trimmed);
    }
    if (format === 'chart' && protocol.isMermaidChart && protocol.isMermaidChart(trimmed)) {
      return true;
    }
    if (
      format === 'schema' ||
      format === 'chart' ||
      format === 'graph' ||
      format === 'table' ||
      format === 'flow' ||
      format === 'metrics' ||
      format === 'quiz' ||
      format === 'flashcards' ||
      format === 'travel' ||
      format === 'recipe' ||
      format === 'ui'
    ) {
      return /[}\]]\s*$/.test(trimmed);
    }
    return true;
  }

  function isStopButtonVisible() {
    const stopBtn = document.querySelector(S.STOP_BUTTON);
    return Boolean(stopBtn && stopBtn.offsetParent !== null);
  }

  function isGenerationActive(blockRoot, stopVisible) {
    if (stopVisible === undefined ? isStopButtonVisible() : stopVisible) {
      return true;
    }

    const msgContainer = blockRoot.closest(S.MODEL_RESPONSE);
    if (msgContainer) {
      if (
        msgContainer.getAttribute('aria-busy') === 'true' ||
        msgContainer.hasAttribute('streaming') ||
        msgContainer.classList.contains('streaming')
      ) {
        return true;
      }
    }
    return false;
  }

  function extractLanguageLabel(blockRoot, codeEl) {
    const headerSelectors = S.LANGUAGE_LABELS;

    for (let i = 0; i < headerSelectors.length; i += 1) {
      const el = blockRoot.querySelector(headerSelectors[i]);
      if (el && el.textContent) {
        const text = el.textContent.trim().split(/\s+/)[0];
        if (text && text.length <= 24) {
          return text;
        }
      }
    }

    const pre = codeEl.closest('pre');
    if (pre && pre.previousElementSibling && pre.previousElementSibling.textContent) {
      const siblingText = pre.previousElementSibling.textContent.trim().split(/\s+/)[0];
      if (siblingText && siblingText.length <= 24) {
        return siblingText;
      }
    }

    const cls = codeEl.className || '';
    const match = cls.match(/language-([a-z0-9_-]+)/i);
    if (match) {
      return match[1];
    }

    return '';
  }

  // What we still draw in place of Gemini's own Mermaid card: study plans (our Week view and
  // colours) and charts (our chart widget). Any other diagram is left to Gemini.
  function replacesNativeMermaid(code) {
    const body = String(code || '').replace(/^\s*---\n[\s\S]*?\n---/, '');
    return /^\s*(?:%%[^\n]*\n\s*)*(?:gantt|xychart-beta|pie)\b/.test(body);
  }

  function collectCodeBlocks(rootNode, isUiAlive) {
    const alive = isUiAlive || (() => true);
    const scopes =
      rootNode && typeof rootNode.querySelectorAll !== 'function' && typeof rootNode[Symbol.iterator] === 'function'
        ? Array.from(rootNode)
        : [rootNode || document];
    const results = [];
    const seenCodeEls = new Set();

    for (let s = 0; s < scopes.length; s += 1) {
      const scope = scopes[s];
      if (!scope || scope.isConnected === false) {
        continue;
      }
      const customBlocks = scope.querySelectorAll(S.CODE_BLOCK);
      customBlocks.forEach((cb) => {
        if (cb.dataset && cb.dataset.giuDone === '1' && alive(cb)) {
          return;
        }
        const codeEl = cb.querySelector(S.CODE_IN_BLOCK);
        if (codeEl && !seenCodeEls.has(codeEl)) {
          seenCodeEls.add(codeEl);
          results.push({ blockRoot: cb, codeEl });
        }
      });

      const preCodes = scope.querySelectorAll(S.PRE_CODE);
      preCodes.forEach((codeEl) => {
        if (seenCodeEls.has(codeEl)) {
          return;
        }
        seenCodeEls.add(codeEl);
        const card = codeEl.closest(S.NATIVE_MERMAID);
        if (card && !replacesNativeMermaid(codeEl.textContent)) {
          return;
        }
        const blockRoot = card || codeEl.closest(S.CODE_BLOCK) || codeEl.closest('pre') || codeEl;
        if (blockRoot.dataset && blockRoot.dataset.giuDone === '1' && alive(blockRoot)) {
          return;
        }
        results.push({ blockRoot, codeEl });
      });
    }

    return results;
  }

  const FLOW_LOOP_TITLE_RE = /\b(ciclo|loop|iterativ\w*|ripetut\w*|repeat(?:ed|s)?|while|until)\b/i;
  const FLOW_LOOP_BODY_RE = /\b(torna al (?:punto|step|passo)|loop back|repeat until|fino a quando|fino alla risoluzione)\b/i;

  function isDisplayMathElement(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (tag === 'MATH-BLOCK') return true;
    if (el.classList && (el.classList.contains('math-block') || el.classList.contains('katex-display'))) {
      return true;
    }
    return tag === 'MATH' && el.getAttribute && el.getAttribute('display') === 'block';
  }

  function isMathContainer(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (tag === 'MATH-INLINE' || tag === 'MATH-BLOCK' || tag === 'MATH') return true;
    if (el.hasAttribute && el.hasAttribute('data-math')) return true;
    if (el.classList) {
      return (
        el.classList.contains('math-inline') ||
        el.classList.contains('math-block') ||
        el.classList.contains('katex-display') ||
        el.classList.contains('katex')
      );
    }
    return false;
  }

  function extractTexFromMathEl(el) {
    const attrTex = el.getAttribute ? el.getAttribute('data-math') : '';
    let tex = typeof attrTex === 'string' ? attrTex.trim() : '';
    if (!tex && el.querySelector) {
      const ann = el.querySelector('annotation[encoding="application/x-tex"], annotation');
      if (ann && ann.textContent) {
        tex = ann.textContent.trim();
      }
    }
    if (!tex) return null;
    if (tex.startsWith('$$') && tex.endsWith('$$') && tex.length > 4) {
      tex = tex.slice(2, -2).trim();
    } else if (tex.startsWith('$') && tex.endsWith('$') && tex.length > 2) {
      tex = tex.slice(1, -1).trim();
    }
    if (!tex) return null;
    if (isDisplayMathElement(el)) {
      return `$$${tex}$$`;
    }
    return `$${tex.replace(/\s*\n\s*/g, ' ').trim()}$`;
  }

  // Reads text from Gemini's rendered Markdown DOM while restoring KaTeX / <math-inline>
  // elements back to $...$ / $$...$$ TeX instead of concatenating MathML + HTML glyphs.
  function extractTextWithMath(node, brSep = ' ') {
    if (!node) return '';
    if (node.nodeType === 3) {
      return node.textContent || '';
    }
    if (node.nodeType !== 1) return '';
    if (node.classList && node.classList.contains('katex-mathml')) {
      return '';
    }
    if (isMathContainer(node)) {
      const wrapped = extractTexFromMathEl(node);
      if (wrapped !== null) return wrapped;
    }
    const children = node.children || (node.childNodes ? Array.from(node.childNodes) : []);
    if (children.length === 0) {
      return node.textContent || '';
    }
    const parts = [];
    const childNodes = node.childNodes ? Array.from(node.childNodes) : children;
    for (let i = 0; i < childNodes.length; i += 1) {
      const ch = childNodes[i];
      if (ch.nodeType === 1 && ch.tagName === 'BR') {
        parts.push(brSep);
        continue;
      }
      const chunk = extractTextWithMath(ch, brSep);
      if (!chunk) continue;
      const isBlock = ch.nodeType === 1 && /^(P|DIV|BLOCKQUOTE|H[1-6]|LI)$/.test(ch.tagName);
      if (isBlock && parts.length > 0) parts.push(' ');
      parts.push(chunk);
      if (isBlock) parts.push(' ');
    }
    return parts.join('');
  }

  function truncatePreservingMath(text, maxLen) {
    if (text.length <= maxLen) return text;
    let cut = maxLen - 3;
    // Avoid slicing inside an open $...$ or $$...$$ span.
    let inMath = false;
    let delimLen = 0;
    let openIdx = -1;
    for (let i = 0; i < cut; i += 1) {
      if (text[i] === '\\') {
        i += 1;
        continue;
      }
      if (text[i] === '$') {
        const isDouble = text[i + 1] === '$';
        const len = isDouble ? 2 : 1;
        if (!inMath) {
          inMath = true;
          delimLen = len;
          openIdx = i;
        } else if (len === delimLen) {
          inMath = false;
          openIdx = -1;
        }
        if (isDouble) i += 1;
      }
    }
    if (inMath && openIdx > 0) {
      cut = openIdx;
    }
    return `${text.slice(0, cut).trimEnd()}…`;
  }

  function splitColonStep(text) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return null;
    let inMath = false;
    let delimLen = 0;
    for (let idx = 0; idx < clean.length; idx += 1) {
      const ch = clean[idx];
      if (ch === '\\') {
        idx += 1;
        continue;
      }
      if (ch === '$') {
        const isDouble = clean[idx + 1] === '$';
        const len = isDouble ? 2 : 1;
        if (!inMath) {
          inMath = true;
          delimLen = len;
        } else if (len === delimLen) {
          inMath = false;
        }
        if (isDouble) idx += 1;
        continue;
      }
      if (ch === ':' && !inMath && idx >= 2 && idx <= 52 && idx < clean.length - 3) {
        return { title: clean.slice(0, idx).trim(), desc: clean.slice(idx + 1).trim() };
      }
    }
    return { title: clean, desc: '' };
  }

  function itemTextOf(item) {
    if (typeof item === 'string') return item;
    if (!item) return '';
    return [item.lead, item.text].concat(item.sub || []).filter(Boolean).join(' ');
  }

  function normalizeFlowBlockItem(it) {
    if (typeof it === 'string') {
      return it.replace(/\s+/g, ' ').trim();
    }
    if (it && typeof it === 'object') {
      const text = String(it.text || '').replace(/\s+/g, ' ').trim();
      const image = typeof it.image === 'string' ? it.image.trim() : '';
      const caption = typeof it.caption === 'string' ? it.caption.replace(/\s+/g, ' ').trim() : '';
      const lead = typeof it.lead === 'string' ? it.lead.replace(/\s+/g, ' ').trim() : '';
      const sub = Array.isArray(it.sub) ? it.sub.map((x) => String(x).replace(/\s+/g, ' ').trim()).filter(Boolean) : [];
      if (!text && !image && !lead) return null;
      if (!image && !lead && !sub.length) return text;
      const out = { text };
      if (image) out.image = image;
      if (caption) out.caption = caption;
      if (lead) out.lead = lead;
      if (sub.length) out.sub = sub;
      return out;
    }
    return '';
  }

  function attachImageToFlowItem(item, img) {
    if (!img || !img.url) return item;
    const caption = img.caption ? img.caption.replace(/\s+/g, ' ').trim() : '';
    if (typeof item === 'string') {
      return caption ? { text: item, image: img.url, caption } : { text: item, image: img.url };
    }
    if (item && typeof item === 'object' && !item.image) {
      const out = Object.assign({}, item, { text: item.text || '', image: img.url });
      const finalCap = item.caption || caption;
      if (finalCap) out.caption = finalCap;
      return out;
    }
    return item;
  }

  function attachPendingImagesToItems(items, pendingImages) {
    if (!pendingImages || pendingImages.length === 0) return items;
    return items.map((item) => {
      if (pendingImages.length === 0) return item;
      if (typeof item === 'object' && item.image) return item;
      return attachImageToFlowItem(item, pendingImages.shift());
    });
  }

  function buildFlowSpecFromBlocks(blocks) {
    if (!Array.isArray(blocks) || blocks.length === 0) return null;

    const sections = [];
    const preHeadingImages = [];
    let intro = '';
    let current = null;

    blocks.forEach((b) => {
      if (!b || !b.kind) return;
      if (b.kind === 'heading') {
        const title = String(b.text || '').replace(/\s+/g, ' ').trim();
        if (!title) return;
        current = { title, desc: '', items: [], pendingImages: [] };
        sections.push(current);
      } else if (b.kind === 'image') {
        const url = typeof b.url === 'string' ? b.url.trim() : '';
        if (!url) return;
        const img = { url, caption: typeof b.caption === 'string' ? b.caption.replace(/\s+/g, ' ').trim() : '' };
        if (current) {
          current.pendingImages.push(img);
        } else {
          preHeadingImages.push(img);
        }
      } else if (b.kind === 'text') {
        const txt = String(b.text || '').replace(/\s+/g, ' ').trim();
        if (!txt) return;
        if (!current) {
          if (!intro) intro = txt;
        } else if (!current.desc) {
          current.desc = txt;
        }
      } else if (b.kind === 'list' && Array.isArray(b.items)) {
        const cleanItems = b.items.map(normalizeFlowBlockItem).filter(Boolean);
        if (cleanItems.length === 0) return;
        if (current) {
          current.items.push(...attachPendingImagesToItems(cleanItems, current.pendingImages));
        } else {
          const attached = attachPendingImagesToItems(cleanItems, preHeadingImages);
          sections.push({ title: '', desc: '', items: attached, standaloneList: true, ordered: Boolean(b.ordered) });
        }
      }
    });

    const headed = sections.filter((s) => !s.standaloneList && (s.desc || s.items.length > 0 || s.pendingImages.length > 0));
    if (headed.length >= 3 && headed.length <= 25) {
      const steps = headed.map((sec) => {
        const itemsText = sec.items.map(itemTextOf).join(' ');
        const isLoop =
          sec.items.length > 0 &&
          (FLOW_LOOP_TITLE_RE.test(`${sec.title} ${sec.desc}`) || FLOW_LOOP_BODY_RE.test(itemsText));
        const img = sec.pendingImages[0];
        const imgFields = img ? (img.caption ? { image: img.url, caption: img.caption } : { image: img.url }) : {};
        if (isLoop) {
          return Object.assign({ loop: sec.title, items: sec.items }, imgFields);
        }
        if (sec.items.length > 0) {
          const out = Object.assign({ title: sec.title, items: sec.items }, imgFields);
          if (sec.desc) out.desc = sec.desc;
          return out;
        }
        return Object.assign({ title: sec.title, desc: sec.desc }, imgFields);
      });
      const subtitle = truncatePreservingMath(intro, 160);
      const spec = { title: 'Process Flow', subtitle, steps };
      if (preHeadingImages.length > 0) {
        spec.image = preHeadingImages[0].url;
        if (preHeadingImages[0].caption) spec.imageCaption = preHeadingImages[0].caption;
      }
      // Only numbered steps are a process worth a button; any other answer stays as written.
      const STEP_RE = /^\s*(?:(?:step|fase|passo|phase|stage|tappa|punto|schritt|étape|paso)\b|\d+\s*[.):\-–]|[①-⑳])/i;
      spec.process = headed.filter((sec) => STEP_RE.test(sec.title)).length >= headed.length * 0.6;
      // Long explanations read better as Gemini wrote them.
      const texts = headed.flatMap((sec) => [sec.desc].concat(sec.items.map(itemTextOf))).filter(Boolean);
      const words = texts.reduce((n, t) => n + t.length, 0) / Math.max(1, texts.length);
      if (words > 110 || headed.some((sec) => sec.items.some((it) => it && it.sub && it.sub.length))) spec.prose = true;
      return spec;
    }

    if (headed.length === 0) {
      const allItems = [];
      sections.forEach((s) => {
        if (s.standaloneList) allItems.push(...s.items);
      });
      if (allItems.length >= 4 && allItems.length <= 20) {
        const avgLen = allItems.reduce((sum, it) => sum + itemTextOf(it).length, 0) / allItems.length;
        if (avgLen >= 18) {
          const subtitle = truncatePreservingMath(intro, 160);
          const steps = allItems.map((it) => {
            if (typeof it === 'string') return splitColonStep(it);
            const base = splitColonStep(it.text) || { title: it.caption || 'Step', desc: '' };
            if (it.image) base.image = it.image;
            if (it.caption) base.caption = it.caption;
            return base;
          }).filter(Boolean);
          const spec = { title: 'Process Flow', subtitle, steps };
          if (preHeadingImages.length > 0) {
            spec.image = preHeadingImages[0].url;
            if (preHeadingImages[0].caption) spec.imageCaption = preHeadingImages[0].caption;
          }
          // A numbered list is a sequence; bullets are just points.
          spec.process = sections.filter((s) => s.standaloneList).every((s) => s.ordered);
          return spec;
        }
      }
    }

    return null;
  }

  const IGNORED_IMAGE_SRC_RE = /^(?:https:\/\/maps\.googleapis\.com\/maps\/vt|https:\/\/maps\.gstatic\.com\/mapfiles\/|https:\/\/www\.gstatic\.com\/gemini\/maps\/star\.png|https:\/\/www\.gstatic\.com\/images\/branding\/productlogos\/maps_)/i;

  function isExtractableImageSrc(src) {
    if (typeof src !== 'string') return false;
    const trimmed = src.trim();
    if (!trimmed) return false;
    if (trimmed.startsWith('data:image/')) {
      return !trimmed.startsWith('data:image/svg+xml');
    }
    if (!/^https:\/\/[^\s"'<>]+$/i.test(trimmed)) return false;
    return !IGNORED_IMAGE_SRC_RE.test(trimmed);
  }

  function isIgnoredImageElement(img) {
    if (!img || img.nodeType !== 1) return true;
    if (img.classList && (img.classList.contains('row-icon') || img.classList.contains('tool-logo'))) {
      return true;
    }
    if (img.closest && img.closest('maps, .gm-style, attribution-container, gmp-internal-camera-control, .tool-attribution, .row-icon-wrapper, .giu-widget')) {
      return true;
    }
    return false;
  }

  function extractImagesFromElement(el) {
    if (!el || el.nodeType !== 1) return [];
    const results = [];
    const seen = new Set();

    function pushImage(url, caption) {
      const cleanUrl = String(url || '').trim();
      if (!cleanUrl || seen.has(cleanUrl)) return;
      seen.add(cleanUrl);
      results.push({
        url: cleanUrl,
        caption: String(caption || '').replace(/\s+/g, ' ').trim()
      });
    }

    const cards = el.tagName === 'RICH-LIST-CARD'
      ? [el]
      : (el.querySelectorAll ? Array.from(el.querySelectorAll('rich-list-card')) : []);
    cards.forEach((card) => {
      const thumb = (card.querySelector && card.querySelector('img.thumbnail, .thumbnail-wrapper img')) || null;
      if (!thumb || isIgnoredImageElement(thumb)) return;
      const src = thumb.getAttribute('src') || thumb.src || '';
      if (!isExtractableImageSrc(src)) return;
      const titleEl = card.querySelector && card.querySelector('.title, .card-info .title');
      const caption = titleEl ? extractTextWithMath(titleEl) : (thumb.getAttribute('alt') || '');
      pushImage(src, caption);
    });

    const imgs = el.tagName === 'IMG'
      ? [el]
      : (el.querySelectorAll ? Array.from(el.querySelectorAll('img')) : []);
    imgs.forEach((img) => {
      if (img.closest && img.closest('rich-list-card')) return;
      if (isIgnoredImageElement(img)) return;
      const src = img.getAttribute('src') || img.src || '';
      if (!isExtractableImageSrc(src)) return;
      const fig = img.closest && img.closest('figure');
      const figCap = fig && fig.querySelector && fig.querySelector('figcaption');
      const caption = figCap ? extractTextWithMath(figCap) : (img.getAttribute('alt') || '');
      pushImage(src, caption);
    });

    return results;
  }

  function extractStructuredFlow(container) {
    if (!container || container.querySelector('.giu-widget, code-block, pre')) {
      return null;
    }
    const blocks = [];
    const children = Array.from(container.children || []);
    children.forEach((el) => {
      const tag = el.tagName;
      if (tag === 'H2' || tag === 'H3' || tag === 'H4') {
        blocks.push({ kind: 'heading', text: extractTextWithMath(el) });
      } else if (tag === 'P' || isDisplayMathElement(el)) {
        const text = extractTextWithMath(el);
        if (/\S/.test(text)) {
          blocks.push({ kind: 'text', text });
        }
        extractImagesFromElement(el).forEach((img) => {
          blocks.push({ kind: 'image', url: img.url, caption: img.caption });
        });
      } else if (tag === 'UL' || tag === 'OL') {
        const items = Array.from(el.children)
          .filter((li) => li.tagName === 'LI')
          .map((li) => {
            // Its own words; a list inside it stays a list of its own.
            const isList = (c) => c.tagName === 'UL' || c.tagName === 'OL';
            const lists = Array.from(li.children || []).filter(isList);
            let text = (lists.length
              ? Array.from(li.childNodes || []).filter((n) => !(n.nodeType === 1 && isList(n)))
                .map((n) => (n.nodeType === 1 ? extractTextWithMath(n) : n.nodeValue || '')).join('')
              : extractTextWithMath(li)).replace(/\s+/g, ' ').trim();
            const sub = lists
              .flatMap((list) => Array.from(list.querySelectorAll('li')))
              .map((x) => extractTextWithMath(x).replace(/\s+/g, ' ').trim())
              .filter(Boolean);
            // "**Start:** both send..." keeps its bold label.
            const first = li.firstElementChild;
            let lead = '';
            if (first && (first.tagName === 'STRONG' || first.tagName === 'B')) {
              const label = extractTextWithMath(first).replace(/\s+/g, ' ').trim();
              if (label && label.length <= 80 && text.indexOf(label) === 0) {
                lead = label;
                text = text.slice(label.length).trim();
              }
            }
            const imgs = extractImagesFromElement(li);
            if (!text && !lead && imgs.length === 0) return null;
            if (imgs.length === 0 && !lead && !sub.length) return text;
            const out = { text };
            if (lead) out.lead = lead;
            if (sub.length) out.sub = sub;
            if (imgs.length > 0) {
              out.image = imgs[0].url;
              if (imgs[0].caption) out.caption = imgs[0].caption;
            }
            return out;
          })
          .filter(Boolean);
        blocks.push({ kind: 'list', ordered: tag === 'OL', items });
      } else {
        extractImagesFromElement(el).forEach((img) => {
          blocks.push({ kind: 'image', url: img.url, caption: img.caption });
        });
      }
    });
    return buildFlowSpecFromBlocks(blocks);
  }

  // Cheap signature of a reply's content (native counters only, no tree walk). A finished
  // reply that didn't yield a flow is only re-extracted when this changes.
  function contentFingerprint(el) {
    if (!el) return '';
    const imgs = el.getElementsByTagName ? el.getElementsByTagName('img').length : 0;
    return `${el.childElementCount || 0}|${(el.textContent || '').length}|${imgs}`;
  }

  function createDetector(options) {
    const getSettings = (options && options.getSettings) || (() => DEFAULT_SETTINGS);
    const onBlockReady = options && options.onBlockReady;
    const onTableReady = options && options.onTableReady;
    const onFlowReady = options && options.onFlowReady;
    const onStreamingState = options && options.onStreamingState;
    const onRunOnBlock = options && options.onRunOnBlock;

    const tracked = new WeakMap();
    // Whether the UI attached to a finished block is still on the page (see ui-mount hasLiveUi).
    // When it isn't, the block is processed again from scratch.
    const isUiAlive = (options && options.isUiAlive) || (() => true);
    const trackedTables = new WeakSet();
    const checkedTableCounts = new WeakMap();
    const checkedBrokenTables = new WeakMap();
    const trackedFlows = new WeakSet();
    // Replies already checked for a step-list flow without a result, keyed to their fingerprint.
    const checkedFlows = new WeakMap();
    // Classification is cached per block while its text, label and settings are unchanged:
    // classifying can JSON.parse (and repair) the whole block. Settings are mutated in place
    // by content.js, so they're compared by value; scan() serialises them once per pass.
    function classifyCached(state, lang, codeText, settingsJson) {
      const cacheKey = `${lang}\u0000${settingsJson || JSON.stringify(getSettings())}`;
      if (state.classifiedText === codeText && state.classifiedKey === cacheKey) {
        return state.classification;
      }
      const classification = classifyCodeBlock(lang, codeText, getSettings());
      state.classifiedText = codeText;
      state.classifiedKey = cacheKey;
      state.classification = classification;
      state.earlyText = null;
      return classification;
    }

    function streamingFormatCached(state, lang, codeText) {
      if (state.streamingGuessText !== codeText || state.streamingGuessLang !== lang) {
        state.streamingGuessText = codeText;
        state.streamingGuessLang = lang;
        state.streamingGuess = looksLikeStreamingInteractiveBlock(lang, codeText);
      }
      return state.streamingGuess;
    }

    function completeForEarlyRenderCached(state, format, text) {
      if (state.earlyText !== text || state.earlyFormat !== format) {
        state.earlyText = text;
        state.earlyFormat = format;
        state.earlyResult = isBlockCompleteForEarlyRender(format, text);
      }
      return state.earlyResult;
    }

    // Removes the loading card shown for a block while it streamed, and un-hides its code.
    function clearStreamingCard(blockRoot, state) {
      if (!state.streamingShown) return;
      state.streamingShown = false;
      if (onStreamingState) onStreamingState(blockRoot, false, null);
    }

    function evaluateBlock(blockRoot, codeEl, stopVisible, settingsJson) {
      let state = tracked.get(blockRoot);
      if (!state) {
        state = {
          lastText: '',
          lastLen: -1,
          changedAt: Date.now(),
          timer: null,
          finalized: false
        };
        tracked.set(blockRoot, state);
      }

      if (state.finalized) {
        if (isUiAlive(blockRoot)) {
          return;
        }
        // Our widget was removed (chat switch / re-render): start over for this block.
        state = { lastText: '', lastLen: -1, changedAt: Date.now(), timer: null, finalized: false };
        tracked.set(blockRoot, state);
        delete blockRoot.dataset.giuDone;
      }

      const codeText = codeEl.textContent || '';
      const lang = extractLanguageLabel(blockRoot, codeEl);
      // Plain code blocks are never finalized, so every scan revisits them.
      const classification = classifyCached(state, lang, codeText, settingsJson);

      const active = isGenerationActive(blockRoot, stopVisible);
      let streamingFormat = classification.mode === 'auto-render' ? classification.format : null;
      if (!streamingFormat && active && (getSettings().autoRender || getSettings().autoConvertAll) && looksLikeStreamingInteractiveBlock) {
        streamingFormat = streamingFormatCached(state, lang, codeText);
      }

      if (classification.mode === 'ignore' && !streamingFormat) {
        clearStreamingCard(blockRoot, state);
        return;
      }

      if (streamingFormat && active && onStreamingState) {
        onStreamingState(blockRoot, true, streamingFormat, codeText.length, codeText);
        state.streamingShown = true;
      }

      const hasAfter = hasContentAfterBlock(blockRoot);
      if (codeText.length !== state.lastLen || codeText !== state.lastText) {
        state.lastLen = codeText.length;
        state.lastText = codeText;
        state.changedAt = Date.now();
        state.fastScheduled = false;
        if (state.timer) {
          clearTimeout(state.timer);
        }
        state.timer = setTimeout(() => {
          checkStable(blockRoot, codeEl, state);
        }, hasAfter ? 120 : STREAM_DEBOUNCE_MS);
      } else if (hasAfter && !state.fastScheduled) {
        state.fastScheduled = true;
        if (state.timer) {
          clearTimeout(state.timer);
        }
        state.timer = setTimeout(() => {
          checkStable(blockRoot, codeEl, state);
        }, 120);
      } else if (!active && !state.timer) {
        state.timer = setTimeout(() => {
          checkStable(blockRoot, codeEl, state);
        }, 120);
      }
    }

    function checkStable(blockRoot, codeEl, state) {
      state.timer = null;
      if (state.finalized || !document.contains(blockRoot)) {
        return;
      }

      const currentText = codeEl.textContent || '';
      if (currentText !== state.lastText) {
        state.lastText = currentText;
        state.lastLen = currentText.length;
        state.changedAt = Date.now();
        state.fastScheduled = false;
        state.timer = setTimeout(() => checkStable(blockRoot, codeEl, state), STREAM_DEBOUNCE_MS);
        return;
      }

      const lang = extractLanguageLabel(blockRoot, codeEl);
      const classification = classifyCached(state, lang, currentText);
      if (classification.mode === 'ignore') {
        // A mid-stream guess (e.g. ASCII art drawn with "|" looked like a table) can turn out
        // wrong: drop its placeholder so the code block is visible again.
        clearStreamingCard(blockRoot, state);
        return;
      }

      const hasAfter = hasContentAfterBlock(blockRoot);
      const readyEarly = hasAfter || completeForEarlyRenderCached(state, classification.format, currentText);
      if (!shouldFinalize(isGenerationActive(blockRoot), Date.now() - state.changedAt, readyEarly)) {
        state.timer = setTimeout(() => checkStable(blockRoot, codeEl, state), STREAM_DEBOUNCE_MS);
        return;
      }

      const elapsed = Date.now() - state.changedAt;
      if (!hasAfter && !isBlockLikelyComplete(classification.format, currentText) && elapsed < STUCK_FINALIZE_MS) {
        if (classification.mode === 'auto-render' && onStreamingState) {
          onStreamingState(blockRoot, true, classification.format, currentText.length, currentText);
          state.streamingShown = true;
        }
        state.timer = setTimeout(() => checkStable(blockRoot, codeEl, state), STREAM_DEBOUNCE_MS);
        return;
      }

      state.finalized = true;
      state.streamingShown = false;
      // Lets collectCodeBlocks skip this block cheaply on later scans.
      if (blockRoot.dataset) {
        blockRoot.dataset.giuDone = '1';
      }
      if (onStreamingState) {
        onStreamingState(blockRoot, false, classification.format);
      }
      if (onBlockReady) {
        onBlockReady({
          blockRoot,
          codeEl,
          lang,
          code: currentText,
          format: classification.format,
          mode: classification.mode
        });
      }
    }

    function extractTableSpec(tableEl) {
      const rowsEls = Array.from(tableEl.querySelectorAll('tr'));
      if (rowsEls.length < 2) return null;

      const headerCells = Array.from(rowsEls[0].querySelectorAll('th, td'));
      if (headerCells.length < 2) return null;
      const columns = headerCells.map((c) => extractTextWithMath(c).replace(/\s+/g, ' ').trim());

      const rows = [];
      for (let i = 1; i < rowsEls.length; i += 1) {
        const cells = Array.from(rowsEls[i].querySelectorAll('td, th'));
        if (cells.length === 0) continue;
        rows.push(cells.map((c) => extractTextWithMath(c).replace(/\s+/g, ' ').trim()));
      }
      if (rows.length === 0) return null;

      return { title: '', subtitle: '', columns, rows };
    }

    const PIPE_TABLE_SEP_RE = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;

    function scanBrokenMarkdownTables(mdRoot) {
      if (typeof protocol.parseMarkdownTable !== 'function') return;
      if (!mdRoot || (mdRoot.closest && mdRoot.closest('.giu-widget, maps, .gm-style'))) {
        return;
      }
      if (!String(mdRoot.textContent || '').includes('|') || !mdRoot.children) {
        return;
      }
      const children = Array.from(mdRoot.children);
      for (let i = 0; i < children.length; i += 1) {
        const el = children[i];
        if (!el || el.tagName !== 'P' || trackedTables.has(el)) continue;
        if ((el.dataset && (el.dataset.giuTableAttached === '1' || el.dataset.giuMounted === '1'))) continue;
        if (el.closest && el.closest('.giu-widget, code-block, pre, table, .giu-table-group')) continue;

        const text = extractTextWithMath(el, '\n').trim();
        if (!text.includes('|')) continue;
        const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        if (lines.length === 0 || !lines[0].startsWith('|')) continue;

        let hasSep = lines.length >= 2 && PIPE_TABLE_SEP_RE.test(lines[1]);
        if (!hasSep && lines.length === 1 && i + 1 < children.length && children[i + 1].tagName === 'P') {
          const nextLines = extractTextWithMath(children[i + 1], '\n')
            .trim()
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
          hasSep = nextLines.length >= 1 && PIPE_TABLE_SEP_RE.test(nextLines[0]);
        }
        if (!hasSep) continue;

        const group = [el];
        const accLines = lines.slice();
        for (let j = i + 1; j < children.length; j += 1) {
          const nextEl = children[j];
          if (!nextEl || nextEl.tagName !== 'P' || trackedTables.has(nextEl)) break;
          if (nextEl.dataset && (nextEl.dataset.giuTableAttached === '1' || nextEl.dataset.giuMounted === '1')) break;
          const nextText = extractTextWithMath(nextEl, '\n').trim();
          if (!nextText) {
            group.push(nextEl);
            continue;
          }
          if (!nextText.includes('|')) break;
          group.push(nextEl);
          accLines.push(...nextText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
        }

        const parsed = protocol.parseMarkdownTable(accLines.join('\n'));
        if (!parsed || parsed.columns.length < 2 || parsed.rows.length === 0) continue;

        let targetEl = group[0];
        if (group.length > 1 && targetEl.parentNode) {
          const wrapper = document.createElement('div');
          wrapper.className = 'giu-table-group';
          targetEl.parentNode.insertBefore(wrapper, targetEl);
          group.forEach((p) => wrapper.appendChild(p));
          targetEl = wrapper;
        }
        trackedTables.add(targetEl);
        onTableReady({
          tableEl: targetEl,
          spec: { title: '', subtitle: '', columns: parsed.columns, rows: parsed.rows }
        });
        i += group.length - 1;
      }
    }

    // Tables and text we attached a button or widget to, whose UI is gone (Gemini re-rendered around
    // them): show them again and let the scans below treat them as new. A hidden table without its
    // widget would otherwise be lost to the user.
    const ENHANCED = '[data-giu-table-attached], [data-giu-flow-attached], table[data-giu-mounted], p[data-giu-mounted], .giu-table-group';
    function releaseLost(containers) {
      containers.forEach((container) => {
        container.querySelectorAll(ENHANCED).forEach((el) => {
          if (!(el.dataset.giuTableAttached || el.dataset.giuFlowAttached || el.dataset.giuMounted) || isUiAlive(el)) return;
          delete el.dataset.giuTableAttached;
          delete el.dataset.giuFlowAttached;
          delete el.dataset.giuMounted;
          el.classList.remove('giu-hidden-code');
          trackedTables.delete(el);
          trackedFlows.delete(el);
          checkedFlows.delete(el);
          checkedTableCounts.delete(container);
          checkedBrokenTables.delete(el.parentElement);
          // Our own box around the lines of a broken table: give the lines back.
          if (el.classList.contains('giu-table-group')) el.replaceWith(...el.childNodes);
        });
      });
    }

    function scanTables(containers, stopVisible) {
      if (!onTableReady) return;
      containers.forEach((container) => {
        if (isGenerationActive(container, stopVisible)) return;
        const tableCount = container.getElementsByTagName ? container.getElementsByTagName('table').length : -1;
        if (tableCount === 0) {
          checkedTableCounts.set(container, 0);
        } else if (!(tableCount > 0 && checkedTableCounts.get(container) === tableCount)) {
          const tables = container.querySelectorAll('table:not([data-giu-table-attached])');
          tables.forEach((tbl) => {
            if (trackedTables.has(tbl) || (tbl.dataset && tbl.dataset.giuMounted === '1') || tbl.closest('.giu-widget, maps, .gm-style')) return;
            const spec = extractTableSpec(tbl);
            if (!spec) return;
            trackedTables.add(tbl);
            onTableReady({ tableEl: tbl, spec });
          });
          if (tableCount > 0) {
            checkedTableCounts.set(container, tableCount);
          }
        }
        const mdRoot = (container.querySelector && container.querySelector('.markdown, .markdown-main-panel')) || container;
        const fp = contentFingerprint(mdRoot);
        if (checkedBrokenTables.get(mdRoot) !== fp) {
          scanBrokenMarkdownTables(mdRoot);
          checkedBrokenTables.set(mdRoot, contentFingerprint(mdRoot));
        }
      });
    }

    function scanStructuredFlows(containers, stopVisible) {
      if (!onFlowReady) return;
      containers.forEach((container) => {
        if (isGenerationActive(container, stopVisible)) return;
        const targetEl = container.querySelector('.markdown, .markdown-main-panel') || container;
        if (!targetEl.parentNode) return;
        if (trackedFlows.has(targetEl) || targetEl.dataset.giuFlowAttached === '1' || targetEl.dataset.giuMounted === '1') {
          return;
        }
        const fingerprint = contentFingerprint(targetEl);
        if (checkedFlows.get(targetEl) === fingerprint) return;
        const spec = extractStructuredFlow(targetEl);
        if (!spec) {
          checkedFlows.set(targetEl, fingerprint);
          return;
        }
        trackedFlows.add(targetEl);
        onFlowReady({ targetEl, spec });
      });
    }

    // Code blocks that swallowed the rest of the reply (see splitRunOnFences) are swapped for
    // the blocks they hold, which are then detected like any other.
    const runOnRetries = new WeakMap();
    function repairRunOnBlocks(scopes, stopVisible) {
      scopes.forEach((scope) => {
        scope.querySelectorAll(S.CODE_BLOCK).forEach((blockRoot) => {
          if (blockRoot.dataset.giuRepaired === '1' && isUiAlive(blockRoot)) return;
          const codeEl = blockRoot.querySelector(S.CODE_IN_BLOCK);
          const text = (codeEl && codeEl.textContent) || '';
          if (text.indexOf('[cite') === -1) return;
          const parts = splitRunOnFences(text);
          if (!parts) return;
          const usable = parts.some(
            (p) => p.type === 'code' && classifyCodeBlock(p.lang, p.code, getSettings()).mode !== 'ignore'
          );
          if (!usable) return;
          if (isGenerationActive(blockRoot, stopVisible)) {
            // Nothing may change once the reply ends, so look again without waiting for it.
            clearTimeout(runOnRetries.get(blockRoot));
            runOnRetries.set(blockRoot, setTimeout(() => scan(), STREAM_DEBOUNCE_MS));
            return;
          }
          const state = tracked.get(blockRoot);
          if (state) {
            clearTimeout(state.timer);
            clearStreamingCard(blockRoot, state);
            tracked.delete(blockRoot);
          }
          onRunOnBlock(blockRoot, parts);
        });
      });
    }

    // The Stop-button check forces a layout, so it runs once per scan, not once per block.
    // When dirtyContainers is provided (e.g. from MutationObserver), only those response
    // containers are scanned instead of re-walking every historical turn in the chat.
    function scan(dirtyContainers) {
      const hasScoped =
        dirtyContainers &&
        typeof dirtyContainers[Symbol.iterator] === 'function' &&
        typeof dirtyContainers.querySelectorAll !== 'function';
      const scopeList = hasScoped
        ? Array.from(dirtyContainers).filter((el) => el && el.isConnected !== false)
        : null;
      if (hasScoped && scopeList.length === 0) {
        return;
      }

      const stopVisible = isStopButtonVisible();
      if (onRunOnBlock) {
        repairRunOnBlocks(scopeList || [document], stopVisible);
      }
      const blocks = collectCodeBlocks(scopeList || document, isUiAlive);
      if (blocks.length > 0) {
        const settingsJson = JSON.stringify(getSettings());
        for (let i = 0; i < blocks.length; i += 1) {
          evaluateBlock(blocks[i].blockRoot, blocks[i].codeEl, stopVisible, settingsJson);
        }
      }
      if (onTableReady || onFlowReady) {
        const containers = scopeList || document.querySelectorAll(S.MODEL_RESPONSE);
        releaseLost(containers);
        scanTables(containers, stopVisible);
        scanStructuredFlows(containers, stopVisible);
      }
    }

    return {
      scan,
      collectCodeBlocks,
      extractLanguageLabel
    };
  }

  root.GeminiInlineUIDetector = {
    createDetector,
    shouldFinalize,
    isBlockCompleteForEarlyRender,
    buildFlowSpecFromBlocks,
    replacesNativeMermaid,
    extractTextWithMath,
    contentFingerprint,
    STUCK_FINALIZE_MS
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
