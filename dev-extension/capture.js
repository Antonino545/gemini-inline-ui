// Developer-only: reads the turns of the open Gemini chat. Injected by popup.js on click,
// after the main extension's own protocol/selectors/detector files (copied in by
// scripts/build-dev-extension.mjs). It only reads the page; it never changes it.
(function (root) {
  'use strict';

  const SCHEMA = 1;
  // Wording used by earlier versions, so older chats are still matched.
  const OLD_SUFFIXES = [
    '@inline-ui only for how to show the answer: answer my question as usual, with my personal context and your tools. Write little: one or two short sentences, then an inline-ui code block that shows the idea, then the next idea. Use these blocks instead of ASCII drawings, generated images, Canvas or your own simulators.',
    '@inline-ui only for how to show the answer: answer my question as usual, with my personal context and your tools, but show more and write less: one or two short sentences, then an inline-ui code block that shows the idea, then the next idea. Every explanation, comparison or advice has at least two such blocks: ui for small figures, options side by side with photos, networks step by step, tools and maps; chart, table, graph, diagram, trace; html for custom drawings. Use them instead of ASCII drawings, generated images, Canvas or your own simulators.',
    '@inline-ui only for how to show the answer: answer my question as usual, with my personal context and your tools, and in the best form. When something is easier to see than to read, show it with the inline-ui code blocks (graph, diagram, trace, chart, ui for small figures between the paragraphs of an explanation and for tools, maps and lists, html for custom drawings...): use them instead of ASCII drawings, generated images, Canvas or your own simulators.',
    '@inline-ui only for how to show the answer: answer my question as usual, with my personal context and your tools, and in the best form. When something is easier to see than to read, show it with the inline-ui code blocks (graph, diagram, trace, chart, html...): use them instead of ASCII drawings, generated images, Canvas or your own simulators.',
    '@inline-ui only for how to show the answer: answer my question as usual, with my personal context and your tools, and in the best form. Do not generate an image, open Canvas or use a built-in chart or simulator widget.',
    '@inline-ui Use whatever form explains this best. Do not generate an image, open Canvas or use a built-in chart or simulator widget.',
    '@inline-ui Use whatever form explains this best. Do not open Canvas or use a built-in chart or simulator widget.',
    '@inline-ui Do NOT generate an image, open Canvas or use a built-in chart or simulator widget.',
    '@inline-ui Do NOT open Canvas or use a built-in widget; you may generate 1 photo of the dish or destination alongside the widget.',
    '@inline-ui Do NOT generate an image or open Canvas.',
    '@inline-ui Do NOT open Canvas; you may generate 1 photo of the dish or destination alongside the widget.'
  ];
  const USER_QUERY = 'user-query';
  const USER_TEXT = '.query-text';
  // Inside the user's message: the "You said" screen-reader label, and the chip Gemini shows
  // in place of an "@inline-ui" mention.
  const USER_TEXT_NOISE = '.cdk-visually-hidden, .query-mention-chip';
  const OUR_UI =
    '.giu-widget, .giu-loading-card, .giu-manual-bar, .giu-manual-render-btn, .giu-modal-overlay, .giu-modal-placeholder';
  const BLOCK_TAGS = 'p, li, h1, h2, h3, h4, h5, h6, tr, br, hr, div, blockquote';

  // ---------- Pure helpers ----------

  // Gemini renders the message as rich text (bullets, chips, line breaks), so only letters
  // and digits are compared.
  function lettersOnly(text) {
    return String(text || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  }

  // Auto-UI appends (or appended) one of these on send. The mention itself may be missing (shown as a chip).
  function autoSuffixes() {
    const P = root.GeminiInlineUIProtocol;
    return [P.SKILL_MENTION, ...OLD_SUFFIXES]
      .flatMap((s) => [s, s.replace(/^@inline-ui\s*/, '')])
      .map(lettersOnly)
      .sort((a, b) => b.length - a.length);
  }

  function normalizePrompt(text) {
    const s = lettersOnly(text);
    const suffix = autoSuffixes().find((x) => x && s.endsWith(x));
    return suffix ? s.slice(0, -suffix.length) : s;
  }

  function matchPromptId(text, pack) {
    const wanted = normalizePrompt(text);
    if (!wanted) return null;
    const hit = pack.find((p) => normalizePrompt(p.prompt) === wanted);
    return hit ? hit.id : null;
  }

  function cleanId(id) {
    return String(id || '').trim().replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  }

  function captureFileName(id, date) {
    const pad = (n) => String(n).padStart(2, '0');
    const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
    const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
    return `${cleanId(id) || 'unknown'}_${day}-${time}`;
  }

  function buildReport(id, turn, builtFrom, date) {
    return {
      schema: SCHEMA,
      id: cleanId(id),
      capturedAt: date.toISOString(),
      builtFrom,
      prompt: turn.prompt,
      text: turn.text,
      tables: turn.tables,
      blocks: turn.blocks,
      otherWidgets: turn.otherWidgets,
      stuckCards: turn.stuckCards,
      native: turn.native
    };
  }

  // ---------- Page reading ----------

  function readWidget(el) {
    const textOf = (sel) => {
      const n = el.querySelector(sel);
      return n ? n.textContent.trim() : '';
    };
    const banner = el.querySelector('.giu-error-banner');
    const failed =
      Boolean(el.querySelector('.giu-toolbar .giu-dot-error')) ||
      Boolean(banner && !banner.classList.contains('giu-hidden'));
    const ok = Boolean(el.querySelector('.giu-toolbar .giu-dot-ok'));
    return {
      badge: textOf('.giu-badge'),
      status: failed ? 'error' : ok ? 'ok' : 'loading',
      error: failed ? textOf('.giu-error-text') : ''
    };
  }

  // The main extension inserts its UI right before the block it belongs to.
  function uiBefore(el) {
    const found = { widget: null, manualButton: false, widgetEl: null };
    let prev = el.previousElementSibling;
    while (prev && prev.matches(OUR_UI)) {
      if (prev.matches('.giu-widget')) {
        found.widget = readWidget(prev);
        found.widgetEl = prev;
        break;
      }
      if (prev.matches('.giu-manual-bar')) found.manualButton = true;
      prev = prev.previousElementSibling;
    }
    return found;
  }

  function textWithMath(node) {
    return root.GeminiInlineUIDetector.extractTextWithMath(node);
  }

  function readUserText(el) {
    const copy = (el.querySelector(USER_TEXT) || el).cloneNode(true);
    copy.querySelectorAll(USER_TEXT_NOISE).forEach((n) => n.remove());
    copy.querySelectorAll('p, li, br').forEach((n) => n.after('\n'));
    return copy.textContent.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  }

  function readReplyText(reply) {
    const S = root.GeminiInlineUISelectors;
    const copy = reply.cloneNode(true);
    copy.querySelectorAll(`${OUR_UI}, .cdk-visually-hidden`).forEach((n) => n.remove());
    copy.querySelectorAll(`${S.CODE_BLOCK}, pre`).forEach((n) => n.replaceWith('\n[code block]\n'));
    // Cell text is kept separately, in tables.
    copy.querySelectorAll('table').forEach((n) => n.replaceWith('\n[table]\n'));
    copy.querySelectorAll(BLOCK_TAGS).forEach((n) => n.after('\n'));
    return textWithMath(copy).replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  }

  // What Gemini showed with its own means: pictures, embedded frames and its custom elements
  // (tag names only). Canvas and built-in simulators show up here.
  function readNative(reply) {
    const outside = (sel) => Array.from(reply.querySelectorAll(sel)).filter((el) => !el.closest(OUR_UI));
    const tags = new Set(outside('*').map((el) => el.tagName.toLowerCase()).filter((t) => t.includes('-')));
    return {
      images: outside('img, canvas').filter((el) => el.offsetWidth >= 120 && el.offsetHeight >= 90).length,
      iframes: outside('iframe').length,
      elements: Array.from(tags).sort().slice(0, 60)
    };
  }

  function readReply(reply, detector) {
    const claimed = new Set();
    const claim = (ui) => {
      if (ui.widgetEl) claimed.add(ui.widgetEl);
      return { widget: ui.widget, manualButton: ui.manualButton };
    };
    const blocks = detector
      .collectCodeBlocks(reply, () => false)
      .filter(({ blockRoot }) => !blockRoot.closest('.giu-widget'))
      .map(({ blockRoot, codeEl }) => ({
        label: detector.extractLanguageLabel(blockRoot, codeEl),
        text: codeEl.textContent,
        ...claim(uiBefore(blockRoot))
      }));
    const tables = Array.from(reply.querySelectorAll('table'))
      .filter((t) => !t.closest('.giu-widget'))
      .map((t) => ({
        rows: Array.from(t.querySelectorAll('tr')).map((tr) =>
          Array.from(tr.querySelectorAll('th, td')).map((c) => textWithMath(c).replace(/\s+/g, ' ').trim())
        ),
        ...claim(uiBefore(t))
      }));
    return {
      text: readReplyText(reply),
      blocks,
      tables,
      // Widgets not tied to a block or table, for example a step list shown as a flow.
      otherWidgets: Array.from(reply.querySelectorAll('.giu-widget')).filter((w) => !claimed.has(w)).map(readWidget),
      stuckCards: reply.querySelectorAll('.giu-loading-card').length,
      native: readNative(reply)
    };
  }

  function visibleRect(els) {
    if (!els.length) return null;
    const rects = els.map((el) => el.getBoundingClientRect());
    const left = Math.max(0, Math.min(...rects.map((r) => r.left)));
    const top = Math.max(0, Math.min(...rects.map((r) => r.top)));
    const right = Math.min(root.innerWidth, Math.max(...rects.map((r) => r.right)));
    const bottom = Math.min(root.innerHeight, Math.max(...rects.map((r) => r.bottom)));
    if (right - left < 2 || bottom - top < 2) return null;
    return { left, top, width: right - left, height: bottom - top, viewportWidth: root.innerWidth };
  }

  function captureChat() {
    const S = root.GeminiInlineUISelectors;
    const detector = root.GeminiInlineUIDetector.createDetector({
      getSettings: () => root.GeminiInlineUIProtocol.DEFAULT_SETTINGS
    });
    const stop = document.querySelector(S.STOP_BUTTON);
    const generating = Boolean(stop && stop.offsetParent !== null);

    // Response selectors also match nested elements: keep only the outermost.
    const isOutermost = (el) => !el.parentElement || !el.parentElement.closest(S.MODEL_RESPONSE);
    const nodes = Array.from(document.querySelectorAll(`${USER_QUERY}, ${S.MODEL_RESPONSE}`)).filter(
      (el) => el.matches(USER_QUERY) || (isOutermost(el) && !el.closest(USER_QUERY))
    );
    const groups = [];
    nodes.forEach((el) => {
      if (el.matches(USER_QUERY)) groups.push({ user: el, replies: [] });
      else if (groups.length) groups[groups.length - 1].replies.push(el);
    });

    const turns = groups
      .filter((g) => g.replies.length)
      .map((g) => {
        const parts = g.replies.map((r) => readReply(r, detector));
        return {
          prompt: readUserText(g.user),
          text: parts.map((p) => p.text).join('\n'),
          blocks: parts.flatMap((p) => p.blocks),
          tables: parts.flatMap((p) => p.tables),
          otherWidgets: parts.flatMap((p) => p.otherWidgets),
          stuckCards: parts.reduce((n, p) => n + p.stuckCards, 0),
          native: {
            images: parts.reduce((n, p) => n + p.native.images, 0),
            iframes: parts.reduce((n, p) => n + p.native.iframes, 0),
            elements: Array.from(new Set(parts.flatMap((p) => p.native.elements))).sort()
          },
          rect: visibleRect(g.replies)
        };
      });
    return { generating, turns, repliesFound: document.querySelectorAll(S.MODEL_RESPONSE).length };
  }

  root.GeminiInlineCapture = {
    SCHEMA,
    normalizePrompt,
    matchPromptId,
    cleanId,
    captureFileName,
    buildReport,
    captureChat
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
