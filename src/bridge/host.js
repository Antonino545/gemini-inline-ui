(function () {
  'use strict';

  const protocol = globalThis.GeminiInlineUIProtocol;
  if (!protocol) {
    return;
  }

  const {
    MESSAGE_TYPES,
    createMessage,
    isAllowedHostOrigin,
    validateMessage
  } = protocol;

  const params = new URLSearchParams(window.location.search);
  const instanceId = params.get('instanceId') || '';
  const devLocalhost = params.get('devLocalhost') === '1';
  const sandboxFrame = document.getElementById('sandbox-frame');

  if (!instanceId || !sandboxFrame) {
    return;
  }

  const lookup = globalThis.GeminiInlineLookup;
  let lookupsLeft = 600; // per widget: enough to move around a map
  let sandboxReady = false;
  let parentOrigin = devLocalhost ? '*' : 'https://gemini.google.com';
  const pendingMessages = [];

  sandboxFrame.src = `../sandbox/sandbox.html?instanceId=${encodeURIComponent(instanceId)}`;

  function postToParent(message) {
    if (!window.parent || window.parent === window) {
      return;
    }
    window.parent.postMessage(message, parentOrigin);
  }

  function flushPending() {
    if (!sandboxReady || !sandboxFrame.contentWindow) {
      return;
    }
    while (pendingMessages.length > 0) {
      const next = pendingMessages.shift();
      sandboxFrame.contentWindow.postMessage(next, '*');
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source === window.parent) {
      if (!isAllowedHostOrigin(event.origin, devLocalhost)) {
        return;
      }
      if (event.origin && event.origin !== 'null') {
        parentOrigin = event.origin;
      }

      const check = validateMessage(event.data, instanceId);
      if (!check.ok) {
        return;
      }

      const msg = check.value;
      if (
        msg.type !== MESSAGE_TYPES.RENDER_PAYLOAD &&
        msg.type !== MESSAGE_TYPES.RELOAD &&
        msg.type !== MESSAGE_TYPES.UPDATE_PAYLOAD &&
        msg.type !== MESSAGE_TYPES.EXPORT_PNG &&
        msg.type !== MESSAGE_TYPES.EXPORT_HTML &&
        msg.type !== MESSAGE_TYPES.FREEZE_SNAPSHOT
      ) {
        return;
      }

      if (msg.type === MESSAGE_TYPES.RENDER_PAYLOAD) {
        document.documentElement.style.colorScheme = msg.theme === 'light' ? 'light' : 'dark';
      }
      if (!sandboxReady || !sandboxFrame.contentWindow) {
        pendingMessages.push(msg);
      } else {
        sandboxFrame.contentWindow.postMessage(msg, '*');
      }
      return;
    }

    if (event.source === sandboxFrame.contentWindow) {
      const check = validateMessage(event.data, instanceId);
      if (!check.ok) {
        return;
      }

      const msg = check.value;
      if (msg.type === MESSAGE_TYPES.BRIDGE_READY) {
        sandboxReady = true;
        flushPending();
        postToParent(msg);
        return;
      }

      if (msg.type === MESSAGE_TYPES.LOOKUP) {
        // Answered here; the Gemini page never sees it.
        const answer = (result) => {
          if (!sandboxFrame.contentWindow) return;
          sandboxFrame.contentWindow.postMessage(createMessage(MESSAGE_TYPES.LOOKUP_RESULT, { instanceId, id: msg.id, result }), '*');
        };
        lookupsLeft -= 1;
        if (!lookup || lookupsLeft < 0) answer(null);
        else lookup.find(msg.kind, msg.query).then(answer, () => answer(null));
        return;
      }

      if (
        msg.type === MESSAGE_TYPES.RESIZE ||
        msg.type === MESSAGE_TYPES.RENDER_OK ||
        msg.type === MESSAGE_TYPES.RENDER_ERROR ||
        msg.type === MESSAGE_TYPES.STATE_SAVE ||
        msg.type === MESSAGE_TYPES.INSERT_PROMPT ||
        msg.type === MESSAGE_TYPES.ESCAPE_PRESSED ||
        msg.type === MESSAGE_TYPES.EXPORT_RESULT ||
        msg.type === MESSAGE_TYPES.EXPORT_HTML_RESULT ||
        msg.type === MESSAGE_TYPES.FREEZE_SNAPSHOT_RESULT
      ) {
        postToParent(msg);
      }
    }
  });
})();
