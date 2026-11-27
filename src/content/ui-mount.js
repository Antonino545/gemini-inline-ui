(function (root) {
  'use strict';

  const protocol = root.GeminiInlineUIProtocol;
  if (!protocol) {
    return;
  }

  const { MESSAGE_TYPES, createMessage, validateMessage } = protocol;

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
    quiz: 'Interactive Quiz'
  };

  // Covers bridge load -> sandbox render, including cold CDN downloads (mermaid is ~3.5 MB).
  const RENDER_TIMEOUT_MS = 15000;
  // A widget detached from the page for this long is assumed gone for good (e.g. chat switched).
  const DETACHED_PRUNE_MS = 60000;

  let instanceCounter = 0;
  const activeWidgets = new Map();
  let messageListenerAttached = false;
  let activeModal = null;

  function nextInstanceId() {
    instanceCounter += 1;
    return `giu-${Date.now().toString(36)}-${instanceCounter}`;
  }

  function defaultBuildBridgeUrl(instanceId) {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
      return chrome.runtime.getURL(`src/bridge/host.html?instanceId=${encodeURIComponent(instanceId)}`);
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
    const { overlay, placeholder, wrapper, onKeyDown } = activeModal;
    window.removeEventListener('keydown', onKeyDown);
    if (placeholder.parentNode) {
      placeholder.parentNode.insertBefore(wrapper, placeholder);
      placeholder.parentNode.removeChild(placeholder);
    }
    wrapper.classList.remove('giu-in-modal');
    if (overlay.parentNode) {
      overlay.parentNode.removeChild(overlay);
    }
    activeModal = null;
  }

  function openFullscreenModal(wrapper, titleText) {
    if (activeModal) {
      closeFullscreenModal();
    }

    const overlay = document.createElement('div');
    overlay.className = 'giu-modal-overlay';

    const dialog = document.createElement('div');
    dialog.className = 'giu-modal-dialog';

    const header = document.createElement('div');
    header.className = 'giu-modal-header';

    const title = document.createElement('span');
    title.className = 'giu-modal-title';
    title.textContent = titleText || 'Interactive UI';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'giu-btn';
    closeBtn.textContent = 'Close (Esc)';
    closeBtn.addEventListener('click', closeFullscreenModal);

    header.appendChild(title);
    header.appendChild(closeBtn);

    const body = document.createElement('div');
    body.className = 'giu-modal-body';

    const placeholder = document.createElement('div');
    placeholder.className = 'giu-modal-placeholder';
    if (wrapper.parentNode) {
      wrapper.parentNode.insertBefore(placeholder, wrapper);
    }

    wrapper.classList.add('giu-in-modal');
    body.appendChild(wrapper);
    dialog.appendChild(header);
    dialog.appendChild(body);
    overlay.appendChild(dialog);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        closeFullscreenModal();
      }
    });

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        closeFullscreenModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    document.body.appendChild(overlay);
    activeModal = { overlay, placeholder, wrapper, onKeyDown };
  }

  function downloadHtmlFile(format, code) {
    let content = code;
    if (format === 'svg') {
      content = `<!DOCTYPE html><html><body style="margin:0;background:#0d0d12;display:flex;justify-content:center;padding:24px;">${code}</body></html>`;
    } else if (format !== 'html') {
      content = `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#0d0d12;color:#ececf1;font-family:monospace;"><pre>${code.replace(/</g, '&lt;')}</pre></body></html>`;
    }
    const blob = new Blob([content], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gemini-${format || 'ui'}-${Date.now()}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function setStreamingBadge(blockRoot, isStreaming, format) {
    const existing = blockRoot.parentNode
      ? blockRoot.parentNode.querySelector('.giu-streaming-pill[data-giu-for]')
      : null;

    if (!isStreaming) {
      if (existing && existing.parentNode) {
        existing.parentNode.removeChild(existing);
      }
      return;
    }

    if (existing) {
      return;
    }

    const pill = document.createElement('div');
    pill.className = 'giu-streaming-pill';
    pill.setAttribute('data-giu-for', format || 'html');

    const dot = document.createElement('span');
    dot.className = 'giu-dot giu-dot-pulse';

    const label = document.createElement('span');
    label.textContent = 'Generating interactive UI...';

    pill.appendChild(dot);
    pill.appendChild(label);

    if (blockRoot.parentNode) {
      blockRoot.parentNode.insertBefore(pill, blockRoot);
    }
  }

  function attachManualButton(blockRoot, onTrigger) {
    if (blockRoot.dataset.giuManualAttached === '1') {
      return;
    }
    blockRoot.dataset.giuManualAttached = '1';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'giu-manual-render-btn';
    btn.textContent = 'Render UI';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      btn.remove();
      onTrigger();
    });

    const header = blockRoot.querySelector('.code-block-decoration, .header');
    if (header) {
      header.appendChild(btn);
    } else if (blockRoot.parentNode) {
      const bar = document.createElement('div');
      bar.className = 'giu-manual-bar';
      bar.appendChild(btn);
      blockRoot.parentNode.insertBefore(bar, blockRoot);
    }
  }

  function mountWidget(options) {
    const { blockRoot, format, code, buildBridgeUrl } = options;
    if (!blockRoot || blockRoot.dataset.giuMounted === '1') {
      return null;
    }
    blockRoot.dataset.giuMounted = '1';
    ensureMessageListener();

    const instanceId = nextInstanceId();
    const bridgeUrl = (buildBridgeUrl || defaultBuildBridgeUrl)(instanceId);

    const wrapper = document.createElement('div');
    wrapper.className = 'giu-widget';
    wrapper.setAttribute('data-giu-instance', instanceId);

    const toolbar = document.createElement('div');
    toolbar.className = 'giu-toolbar';

    const left = document.createElement('div');
    left.className = 'giu-toolbar-left';

    const statusDot = document.createElement('span');
    statusDot.className = 'giu-dot giu-dot-loading';

    const badge = document.createElement('span');
    badge.className = 'giu-badge';
    badge.textContent = FORMAT_LABELS[format] || 'Interactive UI';

    const statusText = document.createElement('span');
    statusText.className = 'giu-status-text';
    statusText.textContent = 'Mounting...';

    left.appendChild(statusDot);
    left.appendChild(badge);
    left.appendChild(statusText);

    const right = document.createElement('div');
    right.className = 'giu-toolbar-right';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'giu-btn';
    toggleBtn.textContent = 'Code';

    const reloadBtn = document.createElement('button');
    reloadBtn.type = 'button';
    reloadBtn.className = 'giu-btn';
    reloadBtn.textContent = 'Reload';

    const fullscreenBtn = document.createElement('button');
    fullscreenBtn.type = 'button';
    fullscreenBtn.className = 'giu-btn';
    fullscreenBtn.textContent = 'Fullscreen';

    const downloadBtn = document.createElement('button');
    downloadBtn.type = 'button';
    downloadBtn.className = 'giu-btn';
    downloadBtn.textContent = 'Download .html';

    right.appendChild(toggleBtn);
    right.appendChild(reloadBtn);
    right.appendChild(fullscreenBtn);
    right.appendChild(downloadBtn);

    toolbar.appendChild(left);
    toolbar.appendChild(right);

    const errorBanner = document.createElement('div');
    errorBanner.className = 'giu-error-banner giu-hidden';

    const errorMsgEl = document.createElement('span');
    errorMsgEl.className = 'giu-error-text';

    const showRawBtn = document.createElement('button');
    showRawBtn.type = 'button';
    showRawBtn.className = 'giu-btn giu-btn-danger';
    showRawBtn.textContent = 'Show Raw Code';

    errorBanner.appendChild(errorMsgEl);
    errorBanner.appendChild(showRawBtn);

    const viewport = document.createElement('div');
    viewport.className = 'giu-viewport';

    const iframe = document.createElement('iframe');
    iframe.className = 'giu-iframe';
    iframe.setAttribute('title', `Gemini Inline UI (${format})`);
    iframe.setAttribute('loading', 'lazy');
    iframe.src = bridgeUrl;

    viewport.appendChild(iframe);
    wrapper.appendChild(toolbar);
    wrapper.appendChild(errorBanner);
    wrapper.appendChild(viewport);

    if (blockRoot.parentNode) {
      blockRoot.parentNode.insertBefore(wrapper, blockRoot);
    }
    blockRoot.classList.add('giu-hidden-code');

    let showingCode = false;
    let loadTimeout = null;
    let bridgeReady = false;

    function setShowingCode(show) {
      showingCode = show;
      if (showingCode) {
        viewport.classList.add('giu-hidden');
        blockRoot.classList.remove('giu-hidden-code');
        toggleBtn.textContent = 'UI';
      } else {
        viewport.classList.remove('giu-hidden');
        blockRoot.classList.add('giu-hidden-code');
        toggleBtn.textContent = 'Code';
      }
    }

    function showError(message) {
      if (loadTimeout) {
        clearTimeout(loadTimeout);
        loadTimeout = null;
      }
      statusDot.className = 'giu-dot giu-dot-error';
      statusText.textContent = 'Error';
      errorMsgEl.textContent = message || 'Failed to render interactive UI.';
      errorBanner.classList.remove('giu-hidden');
    }

    function resetLoadTimeout() {
      if (loadTimeout) {
        clearTimeout(loadTimeout);
      }
      loadTimeout = setTimeout(() => {
        showError(`Render timed out after ${RENDER_TIMEOUT_MS / 1000} seconds.`);
      }, RENDER_TIMEOUT_MS);
    }

    function sendPayload() {
      if (!iframe.contentWindow) {
        return;
      }
      errorBanner.classList.add('giu-hidden');
      statusDot.className = 'giu-dot giu-dot-loading';
      statusText.textContent = 'Rendering...';
      resetLoadTimeout();

      const msg = createMessage(MESSAGE_TYPES.RENDER_PAYLOAD, {
        instanceId,
        format,
        code,
        theme: 'dark'
      });
      iframe.contentWindow.postMessage(msg, '*');
    }

    toggleBtn.addEventListener('click', () => setShowingCode(!showingCode));
    showRawBtn.addEventListener('click', () => setShowingCode(true));
    reloadBtn.addEventListener('click', () => {
      setShowingCode(false);
      if (bridgeReady && iframe.contentWindow) {
        errorBanner.classList.add('giu-hidden');
        statusDot.className = 'giu-dot giu-dot-loading';
        statusText.textContent = 'Reloading...';
        resetLoadTimeout();
        iframe.contentWindow.postMessage(
          createMessage(MESSAGE_TYPES.RELOAD, { instanceId }),
          '*'
        );
      } else {
        sendPayload();
      }
    });
    fullscreenBtn.addEventListener('click', () => {
      if (showingCode) {
        setShowingCode(false);
      }
      openFullscreenModal(wrapper, FORMAT_LABELS[format] || 'Interactive UI');
    });
    downloadBtn.addEventListener('click', () => downloadHtmlFile(format, code));

    const widgetRecord = {
      instanceId,
      iframe,
      wrapper,
      detachedSince: null,
      dispose() {
        if (loadTimeout) {
          clearTimeout(loadTimeout);
          loadTimeout = null;
        }
      },
      handleMessage(msg) {
        if (msg.type === MESSAGE_TYPES.BRIDGE_READY) {
          bridgeReady = true;
          sendPayload();
          return;
        }
        if (msg.type === MESSAGE_TYPES.RESIZE) {
          iframe.style.height = `${msg.height}px`;
          return;
        }
        if (msg.type === MESSAGE_TYPES.RENDER_OK) {
          if (loadTimeout) {
            clearTimeout(loadTimeout);
            loadTimeout = null;
          }
          // A slow render can succeed after the timeout already showed an error.
          errorBanner.classList.add('giu-hidden');
          statusDot.className = 'giu-dot giu-dot-ok';
          statusText.textContent = 'Interactive UI';
          return;
        }
        if (msg.type === MESSAGE_TYPES.RENDER_ERROR) {
          const lineSuffix = msg.line ? ` (line ${msg.line})` : '';
          showError(`${msg.message}${lineSuffix}`);
        }
      }
    };

    pruneDetachedWidgets();
    activeWidgets.set(instanceId, widgetRecord);

    // The iframe is lazy-loaded, so off-screen widgets may not load for a long time.
    // Start the render timeout only once the bridge page has actually loaded.
    iframe.addEventListener('load', () => {
      if (statusDot.classList.contains('giu-dot-loading')) {
        resetLoadTimeout();
      }
    });

    return widgetRecord;
  }

  function attachTableEnhancer(tableEl, onTrigger) {
    if (!tableEl || tableEl.dataset.giuTableAttached === '1') {
      return;
    }
    tableEl.dataset.giuTableAttached = '1';

    const bar = document.createElement('div');
    bar.className = 'giu-manual-bar';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'giu-manual-render-btn';
    btn.textContent = 'Chart / Interactive Table';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      bar.remove();
      onTrigger();
    });

    bar.appendChild(btn);
    if (tableEl.parentNode) {
      tableEl.parentNode.insertBefore(bar, tableEl);
    }
  }

  root.GeminiInlineUIMount = {
    mountWidget,
    attachManualButton,
    attachTableEnhancer,
    setStreamingBadge,
    pruneDetachedWidgets
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
