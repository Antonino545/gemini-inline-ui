// Per-widget progress (quiz score, flashcard marks) saved in chrome.storage.local.
// Widgets are keyed by a hash of format + code, so the same block in a reopened chat
// finds its progress again. Falls back to memory outside the extension (mock page).
(function (root) {
  'use strict';

  const PREFIX = 'giu-progress:';
  const MAX_ENTRIES = 300;
  const memory = new Map();

  // 'alive' inside the extension, 'dead' when this script was orphaned by an extension
  // reload/update (every chrome.* call then throws "Extension context invalidated"),
  // 'none' outside an extension (mock page).
  function extensionState() {
    try {
      if (typeof chrome === 'undefined' || !chrome.runtime) return 'none';
      return chrome.runtime.id ? 'alive' : 'dead';
    } catch (_) {
      return 'dead';
    }
  }

  function hasChromeStorage() {
    return extensionState() === 'alive' && Boolean(chrome.storage && chrome.storage.local);
  }

  // FNV-1a, 32-bit: stable, fast, good enough to tell widgets apart.
  function widgetKey(format, code) {
    let h = 0x811c9dc5;
    const text = `${format}\n${code}`;
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return `${PREFIX}${format}:${h.toString(16)}:${text.length}`;
  }

  function load(key) {
    if (extensionState() === 'dead') {
      return Promise.resolve(null);
    }
    if (!hasChromeStorage()) {
      return Promise.resolve(memory.has(key) ? memory.get(key).state : null);
    }
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(key, (items) => {
          const entry = items && items[key];
          resolve(entry && entry.state ? entry.state : null);
        });
      } catch (_) {
        resolve(null); // context invalidated between the check and the call
      }
    });
  }

  // Keeps storage bounded: drops the oldest entries beyond MAX_ENTRIES.
  function prune() {
    try {
      chrome.storage.local.get(null, (items) => {
        const keys = Object.keys(items || {}).filter((k) => k.startsWith(PREFIX));
        if (keys.length <= MAX_ENTRIES || extensionState() !== 'alive') return;
        keys.sort((a, b) => (items[a].ts || 0) - (items[b].ts || 0));
        chrome.storage.local.remove(keys.slice(0, keys.length - MAX_ENTRIES)).catch(() => {});
      });
    } catch (_) {
      // context invalidated: nothing to prune from here
    }
  }

  let saveCount = 0;
  function save(key, state) {
    const entry = { state, ts: Date.now() };
    const ext = extensionState();
    if (ext === 'dead') {
      return; // orphaned script: the reloaded extension's own copy handles saving
    }
    if (!hasChromeStorage()) {
      memory.set(key, entry);
      return;
    }
    try {
      chrome.storage.local.set({ [key]: entry }).catch(() => {});
    } catch (_) {
      return;
    }
    saveCount += 1;
    if (saveCount % 25 === 1) {
      prune();
    }
  }

  root.GeminiInlineProgressStore = { widgetKey, load, save, extensionState };
})(typeof globalThis !== 'undefined' ? globalThis : this);
