(function (root) {
  'use strict';

  const protocol = root.GeminiInlineUIProtocol;
  const S = root.GeminiInlineUISelectors;
  if (!protocol || !S) {
    return;
  }

  const { MESSAGE_TYPES, createMessage, validateMessage } = protocol;
  // Formats whose data can also be saved as a spreadsheet (see protocol.buildCsvExport).
  const CSV_FORMATS = new Set(['table', 'chart', 'flashcards']);

  const FORMAT_LABELS = {
    html: 'Interactive UI',
    svg: 'SVG Diagram',
    mermaid: 'Diagram',
    markmap: 'Mind Map',
    flashcards: 'Flashcards',
    chart: 'Chart',
    graph: 'Network Graph',
    table: 'Data Table',
    flow: 'Flow Pipeline',
    metrics: 'Metrics & KPIs',
    quiz: 'Interactive Quiz',
    schema: 'Relational Schema',
    plot: 'Math & Bode Plot',
    trace: 'Algorithm Trace',
    travel: 'Travel Itinerary',
    recipe: 'Recipe Card',
    ui: 'Interactive Tool'
  };

  // Covers bridge load -> sandbox render on a slow machine (mermaid is ~3.5 MB to parse).
  const RENDER_TIMEOUT_MS = 15000;
  // A widget detached from the page for this long is assumed gone for good (e.g. chat switched).
  const DETACHED_PRUNE_MS = 60000;
  // Offscreen widgets are snapshotted and torn down after this delay outside the preload margin.
  const FREEZE_DELAY_MS = 4000;
  const FREEZE_ROOT_MARGIN = '600px 0px';

  // Styles for the widget iframe inside its shadow root (content.css can't reach in there).
  const FORMAT_IFRAME_HEIGHT = {
    html: 400,
    svg: 320,
    mermaid: 320,
    markmap: 400,
    chart: 380,
    plot: 420,
    trace: 380,
    graph: 420,
    schema: 400,
    table: 300,
    flow: 280,
    metrics: 260,
    quiz: 320,
    flashcards: 300,
    travel: 420,
    recipe: 400,
    ui: 420
  };
  const DEFAULT_IFRAME_HEIGHT = 320;

  function iframeHeight(fmt) {
    return FORMAT_IFRAME_HEIGHT[fmt] || DEFAULT_IFRAME_HEIGHT;
  }

  const FRAME_SHADOW_CSS = [
    ':host { display: block; position: relative; }',
    'iframe { width: 100%; min-height: 160px; height: var(--giu-frame-h, 320px); border: 0; display: block; background: transparent; color-scheme: dark; transition: height 150ms ease; }',
    ':host-context(.giu-figure) iframe { min-height: 40px; }',
    '.giu-frozen-img { width: 100%; display: block; object-fit: cover; object-position: top left; border: 0; }',
    '.giu-frozen-img.giu-frozen-overlay { position: absolute; inset: 0; height: 100%; z-index: 1; pointer-events: none; }',
    // Same scheme as the pages inside (host.js, sandbox.js), or Chrome paints an opaque canvas.
    ':host-context(html.giu-theme-light) iframe { color-scheme: light; }',
    '.giu-away { box-sizing: border-box; min-height: 160px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 16px; text-align: center; font: 13px/1.5 var(--giu-font, system-ui, sans-serif); color: #c4c7c5; }',
    '.giu-away p { margin: 0; max-width: 44ch; }',
    '.giu-away button { font: inherit; color: #e3e3e3; background: #282a2c; border: 1px solid #37393b; border-radius: 8px; padding: 6px 12px; cursor: pointer; }',
    ':host-context(html.giu-theme-light) .giu-away { color: #444746; }',
    ':host-context(html.giu-theme-light) .giu-away button { color: #1f1f1f; background: #ffffff; border-color: #c4c7c5; }',
    ':host-context(.giu-in-modal) .giu-away { flex: 1; }',
    ':host-context(.giu-in-modal) { flex: 1; min-height: 0; display: flex; flex-direction: column; }',
    ':host-context(.giu-in-modal) iframe { flex: 1; height: 100% !important; min-height: 100%; transition: none; }',
    '@media (prefers-reduced-motion: reduce) { iframe { transition: none; } }'
  ].join('\n');

  // Waits before putting a removed frame back, and how long it must last to count as calm again.
  const AWAY_DELAYS_MS = [1500, 4000, 10000, 20000];
  const AWAY_CALM_MS = 30000;

  let instanceCounter = 0;
  const activeWidgets = new Map();
  const widgetIntersectionTargets = new WeakMap();
  let visibilityObserver = null;

  function getVisibilityObserver() {
    if (visibilityObserver || typeof IntersectionObserver === 'undefined') {
      return visibilityObserver;
    }
    visibilityObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const onIntersect = widgetIntersectionTargets.get(entry.target);
          if (onIntersect) {
            onIntersect(entry.isIntersecting);
          }
        });
      },
      { rootMargin: FREEZE_ROOT_MARGIN, threshold: 0 }
    );
    return visibilityObserver;
  }
  // What we attached to each Gemini code block (widget wrapper or manual-button bar).
  // Gemini reuses code-block elements across chat switches and re-renders, keeping our
  // data-* flags but dropping our sibling nodes, so flags alone can't say "already done".
  const attachedUi = new WeakMap();

  // True while the UI we attached to this block is still on the page and intact.
  function hasLiveUi(blockRoot) {
    const ui = attachedUi.get(blockRoot);
    if (!ui || !ui.node.isConnected) {
      return false;
    }
    return !ui.iframe || ui.iframe.isConnected || ui.canHeal();
  }

  // Clears stale flags so a block whose widget vanished can be mounted again.
  function resetIfStale(blockRoot) {
    if (hasLiveUi(blockRoot)) {
      return false;
    }
    delete blockRoot.dataset.giuMounted;
    delete blockRoot.dataset.giuManualAttached;
    blockRoot.classList.remove('giu-hidden-code');
    attachedUi.delete(blockRoot);
    return true;
  }
  // Swaps a code block that swallowed the rest of the reply for one block per part. The
  // detector then finds those like any code block.
  function mountRepaired(blockRoot, parts) {
    const previous = attachedUi.get(blockRoot);
    if (previous) previous.node.remove();

    const box = document.createElement('div');
    box.className = 'giu-repaired';
    parts.forEach((part) => {
      if (part.type === 'text') {
        const text = document.createElement('div');
        text.className = 'giu-repaired-text';
        text.textContent = part.text.replace(/^#{1,6} +/gm, '').replace(/\*\*|`/g, '');
        box.appendChild(text);
        return;
      }
      const pre = document.createElement('pre');
      const code = document.createElement('code');
      if (part.lang) code.className = `language-${part.lang}`;
      code.textContent = part.code;
      pre.appendChild(code);
      box.appendChild(pre);
    });

    blockRoot.parentNode.insertBefore(box, blockRoot);
    blockRoot.classList.add('giu-hidden-code');
    blockRoot.dataset.giuDone = '1';
    blockRoot.dataset.giuMounted = '1';
    blockRoot.dataset.giuRepaired = '1';
    attachedUi.set(blockRoot, { node: box, iframe: null, canHeal: () => false });
  }

  // Effective appearance ('dark'|'light', palette id, font id) sent with every render;
  // set by content.js via setAppearance() / setTheme().
  let currentTheme = 'dark';
  let currentPalette = 'violet';
  let currentFont = 'sans';
  // The `autoImages` setting; off until content.js has read it.
  let autoImages = false;
  let messageListenerAttached = false;
  let activeModal = null;

  function nextInstanceId() {
    instanceCounter += 1;
    return `giu-${Date.now().toString(36)}-${instanceCounter}`;
  }

  function defaultBuildBridgeUrl(instanceId) {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id && chrome.runtime.getURL) {
        return chrome.runtime.getURL(`src/bridge/host.html?instanceId=${encodeURIComponent(instanceId)}`);
      }
    } catch (_) {
      // Orphaned after an extension reload; content.js stops mounting in that case.
    }
    return `../src/bridge/host.html?instanceId=${encodeURIComponent(instanceId)}&devLocalhost=1`;
  }

  function ensureMessageListener() {
    if (messageListenerAttached) {
      return;
    }
    messageListenerAttached = true;

    window.addEventListener('message', (event) => {
      const data = event.data;
      if (!data || typeof data !== 'object' || !data.instanceId) {
        return;
      }
      const widget = activeWidgets.get(data.instanceId);
      if (!widget || event.source !== widget.iframe.contentWindow) {
        return;
      }
      const check = validateMessage(data, widget.instanceId);
      if (!check.ok) {
        return;
      }
      widget.handleMessage(check.value);
    });
  }

  // Toolbar icons, drawn with createElementNS: Trusted Types forbid markup strings here.
  const ICONS = {
    collapse: ['M4 6l4 4 4-4'],
    fullscreen: ['M6 2.5H2.5V6', 'M10 2.5h3.5V6', 'M6 13.5H2.5V10', 'M10 13.5h3.5V10'],
    more: ['M3.5 8h.01', 'M8 8h.01', 'M12.5 8h.01'],
    close: ['M4 4l8 8', 'M12 4l-8 8']
  };
  function iconButton(icon, label, title) {
    const NS = 'http://www.w3.org/2000/svg';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `giu-btn giu-icon-btn giu-icon-${icon}`;
    btn.title = title || label;
    btn.setAttribute('aria-label', label);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('aria-hidden', 'true');
    btn.appendChild(svg);
    drawIcon(btn, icon);
    return btn;
  }

  function drawIcon(btn, icon) {
    const svg = btn.querySelector('svg');
    svg.textContent = '';
    ICONS[icon].forEach((d) => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    });
  }

  // The menu on screen, if any: { btn, menu, place }.
  let openMenu = null;

  function closeMenus() {
    if (!openMenu) return;
    openMenu.menu.classList.add('giu-hidden');
    openMenu.btn.setAttribute('aria-expanded', 'false');
    openMenu = null;
  }

  // Makes `btn` open `menu` (appended to <body> on first use), with the usual menu keys.
  // `place(rect)` positions it from the button's box.
  function attachMenu(btn, menu, label, place) {
    const items = () => Array.from(menu.querySelectorAll('.giu-menu-item')).filter((item) => !item.classList.contains('giu-hidden') && !item.disabled);
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', 'false');
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', label);
    menu.querySelectorAll('.giu-menu-item').forEach((item) => {
      item.setAttribute('role', 'menuitem');
      item.setAttribute('tabindex', '-1');
    });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = menu.classList.contains('giu-hidden');
      closeMenus();
      if (!willOpen) return;
      if (!menu.parentNode) document.body.appendChild(menu);
      place(btn.getBoundingClientRect());
      menu.classList.remove('giu-hidden');
      btn.setAttribute('aria-expanded', 'true');
      openMenu = { btn, menu, place };
      // Opened with the keyboard (no pointer click count): go straight to the first choice.
      if (e.detail === 0 && items()[0] && items()[0].focus) items()[0].focus();
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && menu.classList.contains('giu-hidden')) {
        e.preventDefault();
        btn.click();
      }
    });
    menu.addEventListener('keydown', (e) => {
      const list = items();
      const at = list.indexOf(document.activeElement);
      const to = { ArrowDown: (at + 1) % list.length, ArrowUp: (at - 1 + list.length) % list.length, Home: 0, End: list.length - 1 }[e.key];
      if (to !== undefined) {
        e.preventDefault();
        list[to].focus();
      } else if (e.key === 'Tab') {
        e.stopPropagation();
        closeMenus();
        btn.focus();
      }
    });
    // Choosing with the keyboard removes the focused item from view: give the focus back.
    menu.addEventListener('click', (e) => {
      if (e.detail === 0 && btn.focus && btn.isConnected) btn.focus();
    }, true);
    ensureMenuCloser();
  }

  // One document listener closes every open menu on an outside click. A listener per widget
  // would never be removed, and its closure would keep each disposed widget in memory.
  let menuCloserInstalled = false;
  function ensureMenuCloser() {
    if (menuCloserInstalled) return;
    menuCloserInstalled = true;
    document.addEventListener('click', closeMenus);
    // A click inside a widget never reaches this page, but it takes the focus away from it.
    window.addEventListener('blur', closeMenus);
    window.addEventListener('resize', followButton);
    document.addEventListener('scroll', (e) => {
      if (openMenu && e.target !== openMenu.menu) followButton();
    }, true);
    // Escape works wherever the focus is, and closes only the menu (capture: before Gemini).
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !openMenu) return;
      e.preventDefault();
      e.stopPropagation();
      const { btn } = openMenu;
      closeMenus();
      btn.focus();
    }, true);
  }

  // Menus are fixed to the window: keep an open one at its button while the chat scrolls.
  function followButton() {
    if (!openMenu) return;
    const rect = openMenu.btn.getBoundingClientRect();
    if (!openMenu.btn.isConnected || rect.bottom < 0 || rect.top > window.innerHeight) closeMenus();
    else openMenu.place(rect);
  }

  // Drops records for widgets that have been off the page for a while, so switching chats
  // does not accumulate iframes/closures. A short grace period keeps widgets that Gemini
  // detaches and re-attaches (re-attached iframes reload and need their record to re-render).
  function pruneDetachedWidgets(now) {
    const ts = typeof now === 'number' ? now : Date.now();
    activeWidgets.forEach((widget, id) => {
      if (widget.wrapper.isConnected) {
        widget.detachedSince = null;
        return;
      }
      if (widget.detachedSince === null) {
        widget.detachedSince = ts;
        return;
      }
      if (ts - widget.detachedSince >= DETACHED_PRUNE_MS) {
        widget.dispose();
        activeWidgets.delete(id);
      }
    });
    return activeWidgets.size;
  }

  function closeFullscreenModal() {
    if (!activeModal) {
      return;
    }
    const { overlay, placeholder, wrapper, onKeyDown, onFocusIn, returnFocus, onToggle } = activeModal;
    window.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('focusin', onFocusIn);
    if (placeholder.parentNode) {
      moveNode(placeholder.parentNode, wrapper, placeholder);
      placeholder.parentNode.removeChild(placeholder);
    }
    wrapper.classList.remove('giu-in-modal');
    if (overlay.parentNode) {
      overlay.parentNode.removeChild(overlay);
    }
    activeModal = null;
    onToggle(false);
    if (returnFocus && returnFocus.isConnected && returnFocus.focus) returnFocus.focus({ preventScroll: true });
  }

  // Moves a widget without reloading its frame, so what the user did in it survives. Browsers
  // without moveBefore (Chrome before 133) reload the frame and lose unsaved widget state.
  function moveNode(parent, node, before) {
    if (parent.moveBefore && parent.isConnected && node.isConnected) {
      try {
        parent.moveBefore(node, before);
        return;
      } catch (_) {
        // fall through to a normal move
      }
    }
    parent.insertBefore(node, before);
  }

  // The widget's own toolbar is the window's header; its fullscreen button (`exitBtn`) closes it.
  function openFullscreenModal(wrapper, titleText, exitBtn, onToggle) {
    if (activeModal) {
      closeFullscreenModal();
    }

    const returnFocus = document.activeElement; // read now: moving the widget drops the focus
    const overlay = document.createElement('div');
    overlay.className = 'giu-modal-overlay';

    const dialog = document.createElement('div');
    dialog.className = 'giu-modal-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', `${titleText || 'Interactive UI'}, fullscreen`);

    const placeholder = document.createElement('div');
    placeholder.className = 'giu-modal-placeholder';
    if (wrapper.parentNode) {
      placeholder.style.height = `${wrapper.offsetHeight || 0}px`; // the chat behind must not jump
      wrapper.parentNode.insertBefore(placeholder, wrapper);
    }

    overlay.appendChild(dialog);
    document.body.appendChild(overlay); // on the page first: moveBefore needs both ends there
    wrapper.classList.add('giu-in-modal');
    moveNode(dialog, wrapper, null);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        closeFullscreenModal();
      }
    });

    const onKeyDown = (e) => {
      if (e.key !== 'Escape' || openMenu) return; // an open menu closes first
      e.preventDefault();
      e.stopPropagation(); // Gemini has its own uses for Escape
      closeFullscreenModal();
    };
    window.addEventListener('keydown', onKeyDown, true);
    // Tabbing out of the window comes back to it instead of reaching the chat behind.
    const onFocusIn = (e) => {
      if (!overlay.isConnected || overlay.contains(e.target) || (e.target.closest && e.target.closest('.giu-menu'))) return;
      exitBtn.focus();
    };
    document.addEventListener('focusin', onFocusIn);

    activeModal = { overlay, placeholder, wrapper, onKeyDown, onFocusIn, returnFocus, onToggle };
    onToggle(true);
    if (exitBtn.focus) exitBtn.focus({ preventScroll: true });
  }

  // Fallback when the sandbox can't supply the rendered document: saves the source.
  function downloadHtmlFile(format, code) {
    let content = code;
    if (format === 'svg') {
      content = `<!DOCTYPE html><html><body style="margin:0;background:#131314;display:flex;justify-content:center;padding:24px;">${code}</body></html>`;
    } else if (format !== 'html') {
      content = `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#131314;color:#ececf1;font-family:monospace;"><pre>${code.replace(/</g, '&lt;')}</pre></body></html>`;
    }
    saveHtml(content, format);
  }

  function saveFile(content, type, filename) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function saveHtml(content, format) {
    saveFile(content, 'text/html;charset=utf-8', `gemini-${format || 'ui'}-${Date.now()}.html`);
  }

  // dataUrl is validated by the protocol to be data:image/png;base64,...
  function downloadPng(dataUrl, format) {
    const bytes = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
    const buf = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i += 1) {
      buf[i] = bytes.charCodeAt(i);
    }
    const url = URL.createObjectURL(new Blob([buf], { type: 'image/png' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `gemini-${format || 'ui'}-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Which placeholder shape stands in for each format while it loads: [shape, block count].
  const SKELETON_SHAPES = {
    chart: ['bars', 7],
    plot: ['bars', 7],
    metrics: ['tiles', 6],
    table: ['rows', 5],
    flow: ['list', 4],
    quiz: ['list', 4],
    trace: ['list', 4],
    travel: ['list', 4],
    recipe: ['list', 4],
    mermaid: ['nodes', 6],
    markmap: ['nodes', 6],
    graph: ['nodes', 6],
    schema: ['nodes', 6],
    svg: ['nodes', 6],
    flashcards: ['card', 1]
  };

  // A placeholder roughly shaped like the widget, at the height its iframe will start with.
  function buildSkeleton(format) {
    const [shape, count] = SKELETON_SHAPES[format] || ['block', 3];
    const el = document.createElement('div');
    el.className = `giu-skeleton giu-skeleton-${shape}`;
    el.style.height = `${iframeHeight(format)}px`;
    el.setAttribute('role', 'status');
    el.setAttribute('aria-label', `Loading ${FORMAT_LABELS[format] || 'Interactive UI'}`);
    for (let i = 0; i < count; i += 1) {
      const block = document.createElement('div');
      block.className = 'giu-skel';
      el.appendChild(block);
    }
    return el;
  }

  const STREAMING_SLOW_MS = 5000;
  const STREAMING_LONG_MS = 15000;
  const streamingCards = new WeakMap();

  function clearStreamingTimers(entry) {
    if (!entry || !entry.timers) return;
    entry.timers.forEach((id) => clearTimeout(id));
    entry.timers.length = 0;
  }

  function formatStreamingStatus(phase, charCount) {
    const base =
      phase >= 2
        ? 'Large block \u2014 still writing\u2026'
        : phase === 1
          ? 'Taking a moment\u2026'
          : 'Writing\u2026';
    if (phase === 0 || !charCount || charCount < 4) {
      return base;
    }
    const tokens = Math.round(charCount / 4);
    return `${base} \u00b7 ~${tokens.toLocaleString()} tokens`;
  }

  // `ui` widgets appear while Gemini writes them: block -> widget record.
  const growing = new WeakMap();
  function growWidget(blockRoot, isStreaming, format, code) {
    const live = growing.get(blockRoot);
    if (live && !live.wrapper.isConnected) growing.delete(blockRoot);
    else if (live) {
      if (isStreaming && format === 'ui') live.grow(code);
      else if (!isStreaming && !format) {
        // It turned out not to be a widget.
        growing.delete(blockRoot);
        live.dispose();
        activeWidgets.delete(live.instanceId);
        live.wrapper.remove();
        delete blockRoot.dataset.giuMounted;
        blockRoot.classList.remove('giu-hidden-code');
      }
      return true;
    }
    if (!isStreaming || format !== 'ui' || !code || blockRoot.dataset.giuMounted === '1') return false;
    const part = protocol.partialUiCode(code);
    if (!part || !protocol.parseUiSpec(part).ok) return false;
    setStreamingBadge(blockRoot, false, 'ui');
    const record = mountWidget({ blockRoot, format: 'ui', code: part, streaming: true });
    if (record) growing.set(blockRoot, record);
    return Boolean(record);
  }

  function setStreamingBadge(blockRoot, isStreaming, format, charCount, code) {
    if (growWidget(blockRoot, isStreaming, format, code)) return;
    const existing = streamingCards.get(blockRoot);

    if (!isStreaming) {
      if (existing) {
        clearStreamingTimers(existing);
        if (existing.card.parentNode) {
          existing.card.parentNode.removeChild(existing.card);
        }
        streamingCards.delete(blockRoot);
      }
      if (blockRoot.dataset.giuMounted !== '1') {
        blockRoot.classList.remove('giu-hidden-code');
      }
      return;
    }

    if (existing && document.contains(existing.card)) {
      const nextFormat = format || existing.format;
      if (nextFormat && existing.format !== nextFormat) {
        existing.format = nextFormat;
        existing.badge.textContent = FORMAT_LABELS[nextFormat] || 'Interactive UI';
        // The format can be refined while streaming; swap the placeholder shape to match.
        existing.card.setAttribute('data-giu-for', nextFormat);
        if (existing.skeleton && existing.skeleton.parentNode) {
          existing.skeleton.parentNode.removeChild(existing.skeleton);
        }
        const nextSkeleton = buildSkeleton(nextFormat);
        existing.skeleton = nextSkeleton;
        existing.body.appendChild(nextSkeleton);
      }
      if (typeof charCount === 'number' && charCount !== existing.charCount) {
        existing.charCount = charCount;
        if (existing.phase > 0) {
          existing.statusEl.textContent = formatStreamingStatus(existing.phase, existing.charCount);
        }
      }
      return;
    }

    if (existing) {
      clearStreamingTimers(existing);
      streamingCards.delete(blockRoot);
    }

    const resolvedFormat = format || 'html';
    const card = document.createElement('div');
    card.className = 'giu-loading-card';
    card.setAttribute('data-giu-for', resolvedFormat);

    const bar = document.createElement('div');
    bar.className = 'giu-toolbar';

    const left = document.createElement('div');
    left.className = 'giu-toolbar-left';

    const dot = document.createElement('span');
    dot.className = 'giu-dot giu-dot-pulse';

    const badge = document.createElement('span');
    badge.className = 'giu-badge';
    badge.textContent = FORMAT_LABELS[resolvedFormat] || 'Interactive UI';

    left.appendChild(dot);
    left.appendChild(badge);

    const right = document.createElement('div');
    right.className = 'giu-toolbar-right';

    const peekBtn = document.createElement('button');
    peekBtn.type = 'button';
    peekBtn.className = 'giu-btn';
    peekBtn.textContent = 'Show code';
    peekBtn.addEventListener('click', () => {
      const hidden = blockRoot.classList.toggle('giu-hidden-code');
      peekBtn.textContent = hidden ? 'Show code' : 'Hide code';
    });
    right.appendChild(peekBtn);

    bar.appendChild(left);
    bar.appendChild(right);

    const body = document.createElement('div');
    body.className = 'giu-loading-body';

    const statusEl = document.createElement('div');
    statusEl.className = 'giu-status-text giu-loading-caption';
    statusEl.textContent = 'Writing\u2026';

    const skeleton = buildSkeleton(resolvedFormat);
    body.appendChild(skeleton);
    body.appendChild(statusEl);

    card.appendChild(bar);
    card.appendChild(body);

    if (blockRoot.parentNode) {
      blockRoot.parentNode.insertBefore(card, blockRoot);
      blockRoot.classList.add('giu-hidden-code');
      const entry = {
        card,
        badge,
        body,
        statusEl,
        skeleton,
        format: resolvedFormat,
        charCount: typeof charCount === 'number' ? charCount : 0,
        phase: 0,
        timers: []
      };
      entry.timers.push(
        setTimeout(() => {
          if (!document.contains(card)) return;
          entry.phase = 1;
          statusEl.textContent = formatStreamingStatus(entry.phase, entry.charCount);
          card.classList.add('giu-loading-slow');
        }, STREAMING_SLOW_MS),
        setTimeout(() => {
          if (!document.contains(card)) return;
          entry.phase = 2;
          statusEl.textContent = formatStreamingStatus(entry.phase, entry.charCount);
          card.classList.add('giu-loading-slow');
        }, STREAMING_LONG_MS)
      );
      streamingCards.set(blockRoot, entry);
    }
  }

  function attachManualButton(blockRoot, onTrigger) {
    if (blockRoot.dataset.giuManualAttached === '1' && !resetIfStale(blockRoot)) {
      return;
    }
    blockRoot.dataset.giuManualAttached = '1';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'giu-manual-render-btn';
    btn.textContent = 'Show widget';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      btn.remove();
      onTrigger();
    });

    const header = blockRoot.querySelector(S.CODE_HEADER);
    if (header) {
      header.appendChild(btn);
      attachedUi.set(blockRoot, { node: btn, iframe: null, canHeal: () => false });
    } else if (blockRoot.parentNode) {
      const bar = document.createElement('div');
      bar.className = 'giu-manual-bar';
      bar.appendChild(btn);
      blockRoot.parentNode.insertBefore(bar, blockRoot);
      attachedUi.set(blockRoot, { node: bar, iframe: null, canHeal: () => false });
    }
  }

  function mountWidget(options) {
    const { blockRoot, format, code, buildBridgeUrl } = options;
    const live = blockRoot && growing.get(blockRoot);
    if (live) {
      growing.delete(blockRoot);
      if (live.wrapper.isConnected && format === 'ui') {
        live.finish(code);
        return live;
      }
    }
    if (!blockRoot || (blockRoot.dataset.giuMounted === '1' && !resetIfStale(blockRoot))) {
      return null;
    }
    blockRoot.dataset.giuMounted = '1';
    ensureMessageListener();

    const instanceId = nextInstanceId();
    const bridgeUrl = (buildBridgeUrl || defaultBuildBridgeUrl)(instanceId);

    const wrapper = document.createElement('div');
    wrapper.className = 'giu-widget';
    wrapper.setAttribute('data-giu-instance', instanceId);
    wrapper.setAttribute('role', 'group');

    // The toolbar names the content ("Pasta alla carbonara"), or the kind of widget without a title.
    let title = '';
    function showTitle(source) {
      const P = root.GeminiInlineUIProtocol;
      const own = (P && P.widgetTitle && P.widgetTitle(format, source).text) || '';
      title = own || FORMAT_LABELS[format] || 'Interactive UI';
      // An untitled `ui` widget has its headings inside: a generic name above them says nothing.
      const figure = Boolean(P && P.isFigure && P.isFigure(format, source)) || (format === 'ui' && !own);
      wrapper.classList.toggle('giu-figure', figure);
      wrapper.classList.toggle('giu-untitled', figure && !own);
      // With something to press inside, the button sits above the widget instead of over its corner.
      wrapper.classList.toggle('giu-pressable', figure && !own && !(P && P.isFigure && P.isFigure(format, source)));
      const rich = globalThis.GeminiInlineUIRichText;
      const plain = rich ? rich.toPlain(title) : title;
      badge.textContent = title;
      if (rich && /[_^$\\]/.test(title)) rich.render(badge);
      badge.title = plain;
      wrapper.setAttribute('aria-label', plain);
    }

    const toolbar = document.createElement('div');
    toolbar.className = 'giu-toolbar';

    const left = document.createElement('div');
    left.className = 'giu-toolbar-left';

    const statusDot = document.createElement('span');
    statusDot.className = 'giu-dot giu-dot-loading';

    const badge = document.createElement('span');
    badge.className = 'giu-badge';
    showTitle(code);

    const statusText = document.createElement('span');
    statusText.className = 'giu-status-text';
    statusText.setAttribute('role', 'status');

    left.appendChild(statusDot);
    left.appendChild(badge);
    left.appendChild(statusText);

    const right = document.createElement('div');
    right.className = 'giu-toolbar-right';

    const collapseBtn = iconButton('collapse', 'Collapse widget');
    collapseBtn.setAttribute('aria-expanded', 'true');
    const fullscreenBtn = iconButton('fullscreen', 'Fullscreen');
    const pngItem = document.createElement('button');
    pngItem.type = 'button';
    pngItem.className = 'giu-menu-item';
    pngItem.textContent = 'Save as PNG';
    const htmlItem = document.createElement('button');
    htmlItem.type = 'button';
    htmlItem.className = 'giu-menu-item';
    htmlItem.textContent = 'Download .html';
    const csvItem = document.createElement('button');
    csvItem.type = 'button';
    csvItem.className = 'giu-menu-item';
    csvItem.textContent = 'Download .csv';

    const moreBtn = iconButton('more', 'More actions', 'More actions (save, code, edit, reload)');

    const moreMenu = document.createElement('div');
    moreMenu.className = 'giu-menu giu-hidden';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'giu-menu-item';
    // A widget made from a table or a list has Gemini's own text behind it, not code.
    const sourceLabel = blockRoot.matches && blockRoot.matches('table, ol, ul, p, .markdown, .markdown-main-panel, .giu-table-group') ? 'Show original' : 'Show code';
    toggleBtn.textContent = sourceLabel;

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'giu-menu-item';
    editBtn.textContent = 'Edit code';

    const copyCodeBtn = document.createElement('button');
    copyCodeBtn.type = 'button';
    copyCodeBtn.className = 'giu-menu-item';
    copyCodeBtn.textContent = 'Copy code';

    const reloadBtn = document.createElement('button');
    reloadBtn.type = 'button';
    reloadBtn.className = 'giu-menu-item';
    reloadBtn.textContent = 'Reload';

    // A figure shows only the ⋯ button, so its fullscreen is in the menu.
    const fullscreenItem = document.createElement('button');
    fullscreenItem.type = 'button';
    fullscreenItem.className = 'giu-menu-item';
    fullscreenItem.textContent = 'Fullscreen';

    const collapseItem = document.createElement('button');
    collapseItem.type = 'button';
    collapseItem.className = 'giu-menu-item';
    collapseItem.textContent = 'Collapse';

    moreMenu.appendChild(fullscreenItem);
    moreMenu.appendChild(pngItem);
    moreMenu.appendChild(htmlItem);
    if (CSV_FORMATS.has(format)) moreMenu.appendChild(csvItem);
    moreMenu.appendChild(toggleBtn);
    moreMenu.appendChild(editBtn);
    moreMenu.appendChild(copyCodeBtn);
    moreMenu.appendChild(reloadBtn);
    moreMenu.appendChild(collapseItem);

    right.appendChild(fullscreenBtn);
    right.appendChild(moreBtn);
    right.appendChild(collapseBtn);

    toolbar.appendChild(left);
    toolbar.appendChild(right);

    const editorBox = document.createElement('div');
    editorBox.className = 'giu-editor giu-hidden';
    const editorInput = document.createElement('textarea');
    editorInput.className = 'giu-editor-input';
    editorInput.spellcheck = false;
    editorInput.setAttribute('aria-label', 'Widget code');
    const editorActions = document.createElement('div');
    editorActions.className = 'giu-editor-actions';
    const cancelEditBtn = document.createElement('button');
    cancelEditBtn.type = 'button';
    cancelEditBtn.className = 'giu-btn';
    cancelEditBtn.textContent = 'Cancel';
    const applyEditBtn = document.createElement('button');
    applyEditBtn.type = 'button';
    applyEditBtn.className = 'giu-btn giu-btn-primary';
    applyEditBtn.textContent = 'Apply';
    editorActions.appendChild(cancelEditBtn);
    editorActions.appendChild(applyEditBtn);
    editorBox.appendChild(editorInput);
    editorBox.appendChild(editorActions);

    const errorBanner = document.createElement('div');
    errorBanner.className = 'giu-error-banner giu-hidden';
    errorBanner.setAttribute('role', 'alert');

    const errorMsgEl = document.createElement('span');
    errorMsgEl.className = 'giu-error-text';

    const fixBtn = document.createElement('button');
    fixBtn.type = 'button';
    fixBtn.className = 'giu-btn';
    fixBtn.textContent = 'Fix with Gemini';
    fixBtn.title = 'Put a fix request in the Gemini message box (you review and send it)';

    errorBanner.appendChild(errorMsgEl);
    errorBanner.appendChild(fixBtn);
    const dismissBtn = iconButton('close', 'Dismiss');
    dismissBtn.addEventListener('click', () => errorBanner.classList.add('giu-hidden'));
    errorBanner.appendChild(dismissBtn);

    const viewport = document.createElement('div');
    viewport.className = 'giu-viewport';

    const iframe = document.createElement('iframe');
    iframe.className = 'giu-iframe';
    iframe.setAttribute('title', `Gemini Inline UI (${format})`);
    iframe.setAttribute('loading', 'lazy');
    iframe.src = bridgeUrl;
    iframe.style.setProperty('--giu-frame-h', `${wrapper.classList.contains('giu-figure') ? 200 : iframeHeight(format)}px`);

    // The frame lives in a closed shadow root: something on gemini.google.com strips iframes
    // it finds in the page (observed live: every widget frame removed at once, the widget
    // itself left in place). Document-wide queries and tree walkers can't see into it.
    const frameRoot = viewport.attachShadow({ mode: 'closed' });
    const frameStyle = document.createElement('style');
    frameStyle.textContent = FRAME_SHADOW_CSS;
    frameRoot.appendChild(frameStyle);
    frameRoot.appendChild(iframe);
    wrapper.appendChild(toolbar);
    wrapper.appendChild(editorBox);
    wrapper.appendChild(errorBanner);
    // Lies over the viewport until the widget has rendered. The iframe stays in the layout
    // underneath, which it must for lazy loading to start.
    const skeletonSlot = document.createElement('div');
    skeletonSlot.className = 'giu-skeleton-slot';
    skeletonSlot.appendChild(buildSkeleton(format));
    wrapper.appendChild(skeletonSlot);
    wrapper.appendChild(viewport);

    if (blockRoot.parentNode) {
      // Read the chat column before hiding the block, so the widget doesn't stretch across
      // the entire viewport.
      keepInColumn(wrapper, blockRoot);
      blockRoot.parentNode.insertBefore(wrapper, blockRoot);
    }
    blockRoot.classList.add('giu-hidden-code');

    let currentCode = code;
    let collapsed = false;
    let exporting = false; // a PNG export is running
    let showingCode = false;
    let showingEditor = false;
    let loadTimeout = null;
    let bridgeReady = false;
    let renderedOnce = false;
    let lastHeight = wrapper.classList.contains('giu-figure') ? 200 : iframeHeight(format);
    let awayTimer = null; // waiting to put back a frame the page removed
    let isOffscreen = false;
    let frozen = false;
    let freezePending = false;
    let freezeTimer = null;
    let frozenImg = null;
    let frozenBlobUrl = null;
    let pendingActionAfterUnfreeze = null;
    let renderedTheme = null;
    let renderedPalette = null;
    let renderedFont = null;
    const progressStore = root.GeminiInlineProgressStore;
    let streaming = Boolean(options.streaming);
    let progressKey = progressStore && !streaming ? progressStore.widgetKey(format, currentCode) : null;

    let loading = true;
    // Set when a failed render revealed the original code on its own (see showError).
    let autoShowedCode = false;
    let lastError = { message: '', late: false };

    function clearFreezeTimer() {
      if (freezeTimer) {
        clearTimeout(freezeTimer);
        freezeTimer = null;
      }
    }

    function clearFrozenVisual() {
      if (frozenImg && frozenImg.parentNode) {
        frozenImg.parentNode.removeChild(frozenImg);
      }
      frozenImg = null;
      if (frozenBlobUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) {
        URL.revokeObjectURL(frozenBlobUrl);
      }
      frozenBlobUrl = null;
    }

    function canFreeze() {
      return (
        renderedOnce &&
        bridgeReady &&
        !streaming &&
        !frozen &&
        wrapper.isConnected &&
        !collapsed &&
        !showingCode &&
        !showingEditor &&
        !wrapper.classList.contains('giu-in-modal') &&
        !exporting &&
        !htmlExportTimer &&
        !document.hidden
      );
    }

    function requestFreeze() {
      if (!isOffscreen || freezePending || !canFreeze() || !iframe.contentWindow) {
        return;
      }
      freezePending = true;
      iframe.contentWindow.postMessage(createMessage(MESSAGE_TYPES.FREEZE_SNAPSHOT, { instanceId }), '*');
    }

    function scheduleFreeze() {
      clearFreezeTimer();
      if (!isOffscreen || !canFreeze()) {
        return;
      }
      freezeTimer = setTimeout(() => {
        freezeTimer = null;
        requestFreeze();
      }, FREEZE_DELAY_MS);
    }

    function dataUrlToBlobUrl(dataUrl) {
      if (typeof URL === 'undefined' || !URL.createObjectURL || typeof Blob === 'undefined' || typeof atob !== 'function') {
        return null;
      }
      try {
        const bytes = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
        const buf = new Uint8Array(bytes.length);
        for (let i = 0; i < bytes.length; i += 1) {
          buf[i] = bytes.charCodeAt(i);
        }
        return URL.createObjectURL(new Blob([buf], { type: 'image/png' }));
      } catch (_) {
        return null;
      }
    }

    function applyFreeze(dataUrl) {
      if (!isOffscreen || !canFreeze()) {
        return;
      }
      clearFrozenVisual();
      frozenBlobUrl = dataUrlToBlobUrl(dataUrl);
      const img = document.createElement('img');
      img.className = 'giu-frozen-img';
      img.alt = FORMAT_LABELS[format] || 'Interactive UI';
      img.style.height = `${lastHeight}px`;
      img.src = frozenBlobUrl || dataUrl;
      frozenImg = img;
      frameRoot.appendChild(img);

      // Tear down the 3 nested iframes immediately so their JS/DOM contexts are freed.
      try {
        iframe.src = 'about:blank';
      } catch (_) {
        // Ignore cross-origin or detached frame errors.
      }
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
      if (loadTimeout) {
        clearTimeout(loadTimeout);
        loadTimeout = null;
      }
      frozen = true;
      bridgeReady = false;
    }

    function unfreezeWidget(afterAction) {
      if (afterAction) {
        pendingActionAfterUnfreeze = afterAction;
      }
      clearFreezeTimer();
      freezePending = false;
      if (!frozen) {
        return;
      }
      frozen = false;
      bridgeReady = false;
      if (frozenImg) {
        frozenImg.classList.add('giu-frozen-overlay');
      }
      iframe.classList.remove('giu-ready');
      iframe.style.height = `${lastHeight}px`;
      iframe.src = bridgeUrl;
      frameRoot.appendChild(iframe);
      setStatus('loading');
      statusDot.classList.add('giu-hidden'); // its picture is on screen: nothing to wait for
      setLoading(false);
    }

    // The bar stays quiet while all is well: it only speaks while loading, on an error, or for a
    // moment after an action ("Copied", "Saved").
    let noticeTimer = null;
    function setStatus(state, text) {
      if (noticeTimer) clearTimeout(noticeTimer);
      noticeTimer = null;
      wrapper.dataset.giuState = state;
      statusDot.className = `giu-dot giu-dot-${state}${state === 'ok' ? ' giu-hidden' : ''}`;
      statusText.textContent = text || '';
    }
    function notice(text) {
      const before = statusText.textContent;
      if (noticeTimer) clearTimeout(noticeTimer);
      statusText.textContent = text;
      noticeTimer = setTimeout(() => {
        noticeTimer = null;
        statusText.textContent = wrapper.dataset.giuState === 'ok' ? '' : before;
      }, 2500);
    }
    setStatus('loading', 'Loading…');

    function syncSkeleton() {
      skeletonSlot.classList.toggle('giu-hidden', !loading || collapsed || showingCode || Boolean(frozenImg));
    }

    function setLoading(next) {
      loading = next;
      syncSkeleton();
    }

    function setCollapsed(next) {
      collapsed = next;
      syncSkeleton();
      wrapper.classList.toggle('giu-collapsed', collapsed);
      const action = collapsed ? 'Expand widget' : 'Collapse widget';
      collapseBtn.title = action;
      collapseBtn.setAttribute('aria-label', action);
      collapseBtn.setAttribute('aria-expanded', String(!collapsed));
      viewport.classList.toggle('giu-hidden', collapsed || showingCode);
      // Collapsing hides whatever is open and expanding brings it back, unsaved edits included.
      blockRoot.classList.toggle('giu-hidden-code', collapsed || !showingCode);
      editorBox.classList.toggle('giu-hidden', collapsed || !showingEditor);
    }

    function setShowingEditor(show) {
      showingEditor = show;
      if (showingEditor) {
        editorInput.value = currentCode;
        if (collapsed) setCollapsed(false);
        editorBox.classList.remove('giu-hidden');
        if (editorInput.focus) editorInput.focus({ preventScroll: true });
        editBtn.textContent = 'Close editor';
      } else {
        editorBox.classList.add('giu-hidden');
        editBtn.textContent = 'Edit code';
      }
    }

    function setShowingCode(show) {
      showingCode = show;
      if (showingCode) {
        if (collapsed) setCollapsed(false);
        viewport.classList.add('giu-hidden');
        blockRoot.classList.remove('giu-hidden-code');
        toggleBtn.textContent = 'Show widget';
      } else {
        if (!collapsed) viewport.classList.remove('giu-hidden');
        blockRoot.classList.add('giu-hidden-code');
        toggleBtn.textContent = sourceLabel;
      }
      syncSkeleton();
    }

    function showError(message) {
      setLoading(false);
      if (loadTimeout) {
        clearTimeout(loadTimeout);
        loadTimeout = null;
      }
      setStatus('error', 'Could not render');
      lastError = { message: message || 'Failed to render interactive UI.', late: false };
      errorMsgEl.textContent = lastError.message;
      errorBanner.classList.remove('giu-error-soft');
      errorBanner.classList.remove('giu-hidden');
      // Never leave the user with an empty box: show what Gemini wrote under the banner.
      if (!showingCode) {
        autoShowedCode = true;
        setShowingCode(true);
      }
    }

    // A script error in a page that is already on screen (a failed request, a bug behind one
    // button) says little about the rest of it: keep the widget and mention the error.
    function showLateError(message) {
      if (!errorBanner.classList.contains('giu-hidden')) return;
      lastError = { message, late: true };
      errorMsgEl.textContent = `Something in this widget failed: ${message}`;
      errorBanner.classList.add('giu-error-soft');
      errorBanner.classList.remove('giu-hidden');
    }

    function resetLoadTimeout() {
      if (loadTimeout) {
        clearTimeout(loadTimeout);
      }
      loadTimeout = setTimeout(() => {
        // Background tabs throttle and defer rendering; don't blame the widget for that.
        if (document.hidden) {
          resetLoadTimeout();
          return;
        }
        showError(`Render timed out after ${RENDER_TIMEOUT_MS / 1000} seconds.`);
      }, RENDER_TIMEOUT_MS);
    }

    async function sendPayload() {
      if (!iframe.contentWindow) {
        return;
      }
      errorBanner.classList.add('giu-hidden');
      setStatus('loading', frozenImg ? '' : 'Rendering…');
      if (frozenImg) statusDot.classList.add('giu-hidden');
      setLoading(true);
      resetLoadTimeout();

      renderedTheme = currentTheme;
      renderedPalette = currentPalette;
      renderedFont = currentFont;
      // Always read fresh progress so Reload and theme switches resume where the user was.
      const savedState = progressKey ? await progressStore.load(progressKey) : null;
      if (!iframe.contentWindow) {
        return;
      }
      const msg = createMessage(MESSAGE_TYPES.RENDER_PAYLOAD, {
        instanceId,
        format,
        code: currentCode,
        theme: renderedTheme,
        palette: renderedPalette,
        font: renderedFont,
        autoImages,
        savedState,
        streaming
      });
      iframe.contentWindow.postMessage(msg, '*');
    }

    function placeUnder(menuEl) {
      return (r) => {
        menuEl.style.left = `${Math.max(8, Math.min(r.right - 176, window.innerWidth - 190))}px`;
        const below = window.innerHeight - r.bottom;
        const needed = menuEl.querySelectorAll('.giu-menu-item:not(.giu-hidden)').length * 36 + 20;
        const under = below >= needed || below >= r.top;
        menuEl.style.maxHeight = `${Math.max(120, (under ? below : r.top) - 14)}px`;
        if (under) {
          menuEl.style.top = `${r.bottom + 6}px`;
          menuEl.style.bottom = 'auto';
        } else {
          menuEl.style.bottom = `${Math.max(8, window.innerHeight - r.top + 6)}px`;
          menuEl.style.top = 'auto';
        }
      };
    }

    collapseBtn.addEventListener('click', (e) => {
      setCollapsed(!collapsed);
      // The button is only there while collapsed: don't drop the keyboard's place.
      if (e.detail === 0 && !collapsed) moreBtn.focus();
    });
    collapseItem.addEventListener('click', (e) => {
      e.stopPropagation();
      closeMenus();
      setCollapsed(true);
    });
    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeMenus();
      autoShowedCode = false; // the user chose what to see now
      if (wrapper.classList.contains('giu-in-modal')) closeFullscreenModal(); // the code is in the chat
      setShowingCode(!showingCode);
    });
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeMenus();
      setShowingEditor(!showingEditor);
    });
    cancelEditBtn.addEventListener('click', () => setShowingEditor(false));
    applyEditBtn.addEventListener('click', () => {
      currentCode = editorInput.value;
      showTitle(currentCode);
      setShowingEditor(false);
      setShowingCode(false);
      if (frozen) {
        unfreezeWidget();
      } else if (bridgeReady && iframe.contentWindow) {
        sendPayload();
      }
    });
    copyCodeBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      closeMenus();
      try {
        await navigator.clipboard.writeText(currentCode);
        notice('Copied');
      } catch (_) {
        notice('Could not copy');
      }
    });
    fixBtn.addEventListener('click', async () => {
      const request = buildFixRequest(format, currentCode, lastError.message, lastError.late);
      const chips = root.GeminiInlineUIChips;
      if (chips && chips.insertIntoComposer && chips.insertIntoComposer(request)) {
        fixBtn.textContent = 'Added to message box';
      } else {
        try {
          await navigator.clipboard.writeText(request);
          fixBtn.textContent = 'Copied fix request';
        } catch (_) {
          fixBtn.textContent = 'Could not reach message box';
        }
      }
      setTimeout(() => {
        fixBtn.textContent = 'Fix with Gemini';
      }, 2500);
    });
    reloadBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeMenus();
      if (collapsed) setCollapsed(false);
      setShowingCode(false);
      if (frozen) {
        unfreezeWidget();
        return;
      }
      // A full re-send (not RELOAD) so the widget gets its latest saved progress.
      sendPayload();
    });
    function toggleFullscreen() {
      if (wrapper.classList.contains('giu-in-modal')) {
        closeFullscreenModal();
        return;
      }
      if (collapsed) setCollapsed(false);
      if (showingCode) {
        setShowingCode(false);
      }
      clearFreezeTimer();
      if (frozen) {
        unfreezeWidget();
      }
      openFullscreenModal(wrapper, title, fullscreenBtn, (open) => {
        const label = open ? 'Exit fullscreen' : 'Fullscreen';
        drawIcon(fullscreenBtn, open ? 'close' : 'fullscreen');
        fullscreenBtn.title = open ? 'Exit fullscreen (Esc)' : label;
        fullscreenBtn.setAttribute('aria-label', label);
      });
    }
    fullscreenBtn.addEventListener('click', toggleFullscreen);
    fullscreenItem.addEventListener('click', (e) => {
      e.stopPropagation();
      closeMenus();
      toggleFullscreen();
    });

    const placeMore = placeUnder(moreMenu);
    attachMenu(moreBtn, moreMenu, 'More actions', (rect) => {
      const inModal = wrapper.classList.contains('giu-in-modal');
      fullscreenItem.classList.toggle('giu-hidden', inModal || !wrapper.classList.contains('giu-figure'));
      collapseItem.classList.toggle('giu-hidden', inModal || collapsed);
      placeMore(rect);
    });

    // Saves the rendered widget (same template and theme as on screen). Falls back to the
    // source code if the widget never loaded or the sandbox doesn't answer.
    let htmlExportTimer = null;
    function triggerHtmlExport() {
      if (!bridgeReady || !iframe.contentWindow || htmlExportTimer) {
        if (!htmlExportTimer) downloadHtmlFile(format, currentCode);
        return;
      }
      htmlExportTimer = setTimeout(() => {
        htmlExportTimer = null;
        downloadHtmlFile(format, currentCode);
      }, 3000);
      iframe.contentWindow.postMessage(createMessage(MESSAGE_TYPES.EXPORT_HTML, { instanceId }), '*');
    }
    htmlItem.addEventListener('click', (e) => {
      e.stopPropagation();
      closeMenus();
      if (frozen) {
        unfreezeWidget('html');
        return;
      }
      triggerHtmlExport();
    });

    // Built from the widget's current source (including edits), here in the page: the
    // sandboxed widget frame isn't allowed to download files.
    csvItem.addEventListener('click', (e) => {
      e.stopPropagation();
      closeMenus();
      const out = protocol.buildCsvExport(format, currentCode);
      if (!out) {
        finishExport('No table data');
        return;
      }
      saveFile(out.csv, 'text/csv;charset=utf-8', out.filename.replace(/\.csv$/, `-${Date.now()}.csv`));
    });

    let exportTimer = null;
    function finishExport(label) {
      if (exportTimer) {
        clearTimeout(exportTimer);
        exportTimer = null;
      }
      exporting = false;
      pngItem.disabled = false;
      notice(label);
    }
    function triggerPngExport() {
      if (exporting) return;
      if (!renderedOnce || !bridgeReady || !iframe.contentWindow) {
        notice('Not ready yet');
        return;
      }
      if (collapsed) setCollapsed(false);
      if (showingCode) {
        setShowingCode(false);
      }
      exporting = true;
      pngItem.disabled = true;
      if (noticeTimer) clearTimeout(noticeTimer);
      statusText.textContent = 'Exporting…';
      exportTimer = setTimeout(() => finishExport('Export timed out'), 20000);
      iframe.contentWindow.postMessage(createMessage(MESSAGE_TYPES.EXPORT_PNG, { instanceId }), '*');
    }
    pngItem.addEventListener('click', (e) => {
      e.stopPropagation();
      closeMenus();
      if (frozen) {
        unfreezeWidget('png');
        return;
      }
      triggerPngExport();
    });

    let growTimer = null;
    function sendUpdate(done) {
      if (growTimer) clearTimeout(growTimer);
      growTimer = null;
      // Before the bridge is ready there is nothing to update: sendPayload sends the latest code.
      if (bridgeReady && iframe.contentWindow) {
        iframe.contentWindow.postMessage(createMessage(MESSAGE_TYPES.UPDATE_PAYLOAD, { instanceId, code: currentCode, done }), '*');
      }
    }
    const widgetRecord = {
      grow(text) {
        const part = protocol.partialUiCode(text);
        if (!part || part === currentCode || !protocol.parseUiSpec(part).ok) return;
        currentCode = part;
        if (!growTimer) {
          growTimer = setTimeout(() => {
            showTitle(currentCode);
            if (wrapper.dataset.giuState === 'ok') statusText.textContent = 'Writing…';
            sendUpdate(false);
          }, 200);
        }
      },
      async finish(text) {
        streaming = false;
        currentCode = text;
        progressKey = progressStore ? progressStore.widgetKey(format, text) : null;
        showTitle(text);
        if (wrapper.dataset.giuState === 'ok') setStatus('ok');
        const saved = progressKey ? await progressStore.load(progressKey) : null;
        // Saved progress, or a block that can't be read: draw it again from the start.
        if (bridgeReady && (saved || !protocol.parseUiSpec(text).ok)) {
          if (growTimer) clearTimeout(growTimer);
          growTimer = null;
          sendPayload();
        } else sendUpdate(true);
      },
      instanceId,
      format,
      iframe,
      wrapper,
      detachedSince: null,
      // Re-renders with the current theme/palette/font if this widget was drawn with another one.
      refreshTheme() {
        if (frozen) {
          return;
        }
        if (bridgeReady && (renderedTheme !== currentTheme || renderedPalette !== currentPalette || renderedFont !== currentFont)) {
          sendPayload();
        }
      },
      dispose() {
        clearFreezeTimer();
        if (awayTimer) clearTimeout(awayTimer);
        clearFrozenVisual();
        const obs = getVisibilityObserver();
        if (obs) {
          obs.unobserve(wrapper);
        }
        widgetIntersectionTargets.delete(wrapper);
        if (loadTimeout) {
          clearTimeout(loadTimeout);
          loadTimeout = null;
        }
        if (moreMenu.parentNode) {
          moreMenu.parentNode.removeChild(moreMenu);
        }
      },
      handleMessage(msg) {
        if (msg.type === MESSAGE_TYPES.BRIDGE_READY) {
          bridgeReady = true;
          sendPayload();
          return;
        }
        if (msg.type === MESSAGE_TYPES.EXPORT_HTML_RESULT) {
          if (!htmlExportTimer) {
            return; // stale or unrequested
          }
          clearTimeout(htmlExportTimer);
          htmlExportTimer = null;
          saveHtml(msg.html, format);
          return;
        }
        if (msg.type === MESSAGE_TYPES.EXPORT_RESULT) {
          if (!exporting) {
            return; // stale or unrequested
          }
          if (msg.error) {
            finishExport('Export failed');
            console.warn('[Gemini Inline UI] PNG export failed:', msg.error);
            return;
          }
          downloadPng(msg.dataUrl, format);
          finishExport('Saved');
          return;
        }
        if (msg.type === MESSAGE_TYPES.STATE_SAVE) {
          if (progressKey) {
            progressStore.save(progressKey, msg.state);
          }
          return;
        }
        if (msg.type === MESSAGE_TYPES.INSERT_PROMPT) {
          // Only our own templates may ask, after a click; html widgets are Gemini's own code.
          const chips = root.GeminiInlineUIChips;
          const text = format === 'ui' && msg.text
            ? msg.text.trim()
            : format === 'mermaid' && msg.topic ? protocol.planDetailPrompt(msg.topic, msg.plan) : '';
          if (text && chips) {
            closeFullscreenModal();
            chips.askGemini(text).then((sent) => {
              if (!sent) notice('Added to the message box');
            });
          }
          return;
        }
        if (msg.type === MESSAGE_TYPES.RESIZE) {
          // Fullscreen fills the window; the height for the chat is measured again on the way back.
          if (wrapper.classList.contains('giu-in-modal')) return;
          lastHeight = msg.height;
          iframe.style.height = `${msg.height}px`;
          return;
        }
        if (msg.type === MESSAGE_TYPES.FREEZE_SNAPSHOT_RESULT) {
          if (!freezePending) {
            return;
          }
          freezePending = false;
          if (!msg.error && msg.dataUrl) {
            applyFreeze(msg.dataUrl);
          }
          return;
        }
        if (msg.type === MESSAGE_TYPES.RENDER_OK) {
          if (loadTimeout) {
            clearTimeout(loadTimeout);
            loadTimeout = null;
          }
          renderedOnce = true;
          clearFrozenVisual();
          iframe.classList.add('giu-ready');
          setLoading(false);
          // A slow render can succeed after the timeout already showed an error.
          errorBanner.classList.add('giu-hidden');
          if (autoShowedCode) {
            autoShowedCode = false;
            setShowingCode(false);
          }
          setStatus('ok');
          if (pendingActionAfterUnfreeze) {
            const action = pendingActionAfterUnfreeze;
            pendingActionAfterUnfreeze = null;
            if (action === 'png') triggerPngExport();
            else if (action === 'html') triggerHtmlExport();
          }
          if (isOffscreen) {
            scheduleFreeze();
          }
          return;
        }
        if (msg.type === MESSAGE_TYPES.RENDER_ERROR) {
          // msg.line counts lines of the document we built around the code, so it is not shown.
          const message = String(msg.message).replace(/^Uncaught (?:Error: )?/, '');
          // Built-in formats draw themselves after loading, so their late errors are failed renders.
          if (format === 'html' && wrapper.dataset.giuState === 'ok') showLateError(message);
          else showError(message);
          return;
        }
        if (msg.type === MESSAGE_TYPES.ESCAPE_PRESSED) {
          if (openMenu) closeMenus();
          else if (wrapper.classList.contains('giu-in-modal')) closeFullscreenModal();
        }
      }
    };

    // The frame can be stripped out of an otherwise intact widget: by Gemini's re-rendering, or by
    // an extension that controls the tab (Claude in Chrome can't work beside another extension's
    // frame). Say so in its place, and put it back after a wait that grows while it keeps being
    // removed, so we never fight the remover but always come back once it has gone.
    let awayBox = null;
    let awayTries = 0;
    function putFrameBack() {
      if (awayTimer) clearTimeout(awayTimer);
      awayTimer = null;
      if (iframe.isConnected || frozen || !wrapper.isConnected) return;
      if (awayBox) awayBox.remove();
      awayBox = null;
      setStatus('loading', 'Reconnecting…');
      lastPutBack = Date.now();
      frameRoot.appendChild(iframe); // re-inserting reloads the bridge, which re-sends BRIDGE_READY
    }
    let lastPutBack = 0;
    function frameGone() {
      if (!wrapper.isConnected || iframe.isConnected || frozen || awayTimer) return;
      bridgeReady = false;
      freezePending = false;
      if (loadTimeout) {
        clearTimeout(loadTimeout);
        loadTimeout = null;
      }
      if (Date.now() - lastPutBack > AWAY_CALM_MS) awayTries = 0;
      awayTimer = setTimeout(putFrameBack, AWAY_DELAYS_MS[Math.min(awayTries, AWAY_DELAYS_MS.length - 1)]);
      awayTries += 1;
      setLoading(false);
      setStatus('loading', 'Paused');
      if (awayBox) return;
      awayBox = document.createElement('div');
      awayBox.className = 'giu-away';
      awayBox.style.height = `${lastHeight}px`;
      const text = document.createElement('p');
      text.textContent = 'This widget is paused because its frame was removed, usually by another extension controlling the tab. It comes back by itself.';
      const again = document.createElement('button');
      again.type = 'button';
      again.textContent = 'Show it now';
      again.addEventListener('click', putFrameBack);
      awayBox.appendChild(text);
      awayBox.appendChild(again);
      frameRoot.appendChild(awayBox);
    }
    // Page-wide observers can't see into the closed shadow root.
    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(frameGone).observe(frameRoot, { childList: true });
    }
    // now: the tab was just shown, so don't make the user wait.
    widgetRecord.heal = function heal(now) {
      if (now) {
        awayTries = 0;
        putFrameBack();
      } else {
        frameGone();
      }
    };

    pruneDetachedWidgets();
    activeWidgets.set(instanceId, widgetRecord);
    attachedUi.set(blockRoot, { node: wrapper, iframe, canHeal: () => true });

    const obs = getVisibilityObserver();
    if (obs) {
      widgetIntersectionTargets.set(wrapper, (intersecting) => {
        isOffscreen = !intersecting;
        if (intersecting) {
          clearFreezeTimer();
          freezePending = false;
          if (frozen) {
            unfreezeWidget();
          }
        } else {
          scheduleFreeze();
        }
      });
      obs.observe(wrapper);
    }

    // The iframe is lazy-loaded, so off-screen widgets may not load for a long time.
    // Start the render timeout only once the bridge page has actually loaded.
    iframe.addEventListener('load', () => {
      if (statusDot.classList.contains('giu-dot-loading')) {
        resetLoadTimeout();
      }
    });

    return widgetRecord;
  }

  // The width limit Gemini puts on the content of a response, for UI inserted next to
  // `target`. Gemini's .markdown is full width and caps each paragraph and list inside it;
  // other blocks are themselves narrower than their parent.
  function readColumn(target) {
    const isCentered = (cs) => cs.marginLeft === cs.marginRight && parseFloat(cs.marginLeft) > 8;
    for (const child of Array.from(target.children || [])) {
      if (!/^(P|UL|OL|H[1-6])$/.test(child.tagName)) continue;
      const cs = getComputedStyle(child);
      const limit = /px$/.test(cs.maxWidth) ? parseFloat(cs.maxWidth) : 0;
      if (limit > 200) {
        return { maxWidth: Math.round(limit), centered: isCentered(cs) };
      }
    }
    const rect = target.getBoundingClientRect();
    const parentRect = target.parentElement ? target.parentElement.getBoundingClientRect() : null;
    if (rect.width > 200 && parentRect && rect.width < parentRect.width - 20) {
      return { maxWidth: Math.round(rect.width), centered: isCentered(getComputedStyle(target)) };
    }
    return null;
  }

  function keepInColumn(el, target) {
    let column = null;
    try {
      column = readColumn(target);
    } catch (_) {
      // Ignore layout read errors in non-DOM test contexts.
    }
    if (!column) return;
    el.style.maxWidth = `${column.maxWidth}px`;
    if (column.centered) {
      el.style.marginLeft = 'auto';
      el.style.marginRight = 'auto';
    }
  }

  function attachEnhancerButton(targetEl, flagName, label, onTrigger) {
    if (!targetEl || targetEl.dataset[flagName] === '1') {
      return;
    }
    targetEl.dataset[flagName] = '1';

    const bar = document.createElement('div');
    bar.className = 'giu-manual-bar';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'giu-manual-render-btn';
    btn.textContent = label;
    if (flagName === 'giuFlowAttached') btn.dataset.giuFlow = '1';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      bar.remove();
      onTrigger();
    });

    bar.appendChild(btn);
    if (targetEl.parentNode) {
      keepInColumn(bar, targetEl);
      targetEl.parentNode.insertBefore(bar, targetEl);
      attachedUi.set(targetEl, { node: bar, iframe: null, canHeal: () => false });
    }
  }

  function attachTableEnhancer(tableEl, onTrigger) {
    attachEnhancerButton(tableEl, 'giuTableAttached', 'Open as interactive table', onTrigger);
  }

  function attachFlowEnhancer(targetEl, onTrigger) {
    attachEnhancerButton(targetEl, 'giuFlowAttached', 'Show as flow', onTrigger);
  }

  // Text for the "Fix with Gemini" button. Quotes the start of the block so Gemini can tell
  // which of several widgets in the conversation is meant. Never sent automatically.
  function buildFixRequest(format, code, errorText, late) {
    const label = FORMAT_LABELS[format] || 'interactive UI';
    const firstLine = String(code || '').trim().split('\n').find((l) => l.trim()) || '';
    const snippet = firstLine.length > 80 ? `${firstLine.slice(0, 80)}…` : firstLine;
    return (
      `The ${label} (\`${format}\` code block) you generated ${late ? 'has a script error' : 'failed to render'}: ${errorText || 'unknown error'}.` +
      (snippet ? ` It starts with: ${snippet}` : '') +
      ` Please reply with only a corrected \`${format}\` code block that fixes this error.`
    );
  }

  // Restores iframes stripped out of widgets that are still on the page.
  // now: the tab just became visible, so put them back at once.
  function healWidgets(now) {
    activeWidgets.forEach((widget) => {
      if (widget.heal) widget.heal(now);
    });
  }

  // Applies the page theme, palette and font to the widget chrome and re-renders widgets
  // whose appearance changed.
  function setAppearance(opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const nextTheme = o.theme === 'light' ? 'light' : 'dark';
    const nextPalette = typeof o.palette === 'string' && o.palette ? o.palette : 'violet';
    const nextFont = typeof o.font === 'string' && o.font ? o.font : 'sans';
    document.documentElement.classList.toggle('giu-theme-light', nextTheme === 'light');
    if (nextTheme === currentTheme && nextPalette === currentPalette && nextFont === currentFont) {
      return;
    }
    currentTheme = nextTheme;
    currentPalette = nextPalette;
    currentFont = nextFont;
    activeWidgets.forEach((widget) => widget.refreshTheme());
  }

  /** Whether widgets drawn from now on load photos and maps without a click. */
  function setAutoImages(on) {
    autoImages = Boolean(on);
  }

  function setTheme(theme) {
    setAppearance({ theme, palette: currentPalette, font: currentFont });
  }

  // How the widgets on this page are doing, for the popup's health check.
  function widgetStats() {
    const stats = { ok: 0, loading: 0, error: 0, failedFormats: [] };
    activeWidgets.forEach((widget) => {
      if (!widget.wrapper.isConnected) return;
      const state = widget.wrapper.dataset.giuState || 'loading';
      stats[state] += 1;
      if (state === 'error' && !stats.failedFormats.includes(widget.format)) stats.failedFormats.push(widget.format);
    });
    return stats;
  }

  root.GeminiInlineUIMount = {
    attachMenu,
    closeMenus,
    widgetStats,
    setAppearance,
    setAutoImages,
    setTheme,
    buildFixRequest,
    hasLiveUi,
    mountRepaired,
    healWidgets,
    mountWidget,
    attachManualButton,
    attachTableEnhancer,
    attachFlowEnhancer,
    setStreamingBadge,
    pruneDetachedWidgets
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
