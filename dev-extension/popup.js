(function () {
  'use strict';

  const C = globalThis.GeminiInlineCapture;
  const FOLDER = 'giu-tests';
  const INJECTED = ['lib/lenient-json.js', 'lib/protocol.js', 'lib/selectors.js', 'lib/detector.js', 'capture.js'];
  const SAVED_KEY = 'saved-hashes';
  const PICK_KEY = 'picked-prompt';

  const $ = (id) => document.getElementById(id);
  let pack = [];
  let build = { version: '', commit: '' };

  function log(text) {
    const li = document.createElement('li');
    li.textContent = text;
    $('log').appendChild(li);
    return li;
  }

  function readSaved() {
    try {
      return new Set(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'));
    } catch (_) {
      return new Set();
    }
  }

  async function hashOf(value) {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
  }

  // The on-screen position changes with scrolling and is not part of the result.
  function contentOf(turn) {
    const content = { ...turn };
    delete content.rect;
    return content;
  }

  function download(name, url) {
    return chrome.downloads.download({ url, filename: `${FOLDER}/${name}`, conflictAction: 'uniquify', saveAs: false });
  }

  async function saveTurn(id, turn) {
    const now = new Date();
    const content = contentOf(turn);
    const base = C.captureFileName(id, now);
    const json = JSON.stringify(C.buildReport(id, content, build, now), null, 2);
    // A data: URL survives the popup closing; a blob: URL would not.
    await download(`${base}.json`, `data:application/json;charset=utf-8,${encodeURIComponent(json)}`);
    const saved = readSaved();
    saved.add(await hashOf([C.cleanId(id), content]));
    localStorage.setItem(SAVED_KEY, JSON.stringify(Array.from(saved).slice(-500)));
    return base;
  }

  // Cropped to the reply, so the chat list never ends up in the file.
  async function saveScreenshot(base, rect, windowId) {
    if (!rect) {
      log('No screenshot: the latest reply is not visible on screen.');
      return;
    }
    const img = new Image();
    img.src = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
    await img.decode();
    const k = img.naturalWidth / rect.viewportWidth;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(rect.width * k);
    canvas.height = Math.round(rect.height * k);
    canvas.getContext('2d').drawImage(img, -Math.round(rect.left * k), -Math.round(rect.top * k));
    await download(`${base}.png`, canvas.toDataURL('image/png'));
  }

  function askForId(turn, onSave) {
    const li = log(`Not in the prompt list: "${turn.prompt.slice(0, 60)}"`);
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'ID (leave empty to skip)';
    input.setAttribute('aria-label', 'ID for this reply');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Save with this ID';
    btn.addEventListener('click', async () => {
      const id = C.cleanId(input.value);
      if (!id) return;
      btn.disabled = true;
      try {
        await onSave(id);
        li.textContent = `${id} saved, ${turn.blocks.length} block(s)`;
      } catch (err) {
        btn.disabled = false;
        log(`Could not save: ${err.message}`);
      }
    });
    li.append(input, btn);
  }

  async function saveAll() {
    $('log').textContent = '';
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !/^https:\/\/gemini\.google\.com\//.test(tab.url || '')) {
      log('Open a Gemini chat first.');
      return;
    }
    const target = { tabId: tab.id };
    await chrome.scripting.executeScript({ target, files: INJECTED });
    const [{ result }] = await chrome.scripting.executeScript({
      target,
      func: () => globalThis.GeminiInlineCapture.captureChat()
    });
    if (!result) throw new Error('the page could not be read');
    if (!result.turns.length) {
      log(result.repliesFound
        ? 'Replies found but not your messages: Gemini may have changed its page (USER_QUERY in capture.js).'
        : 'No replies in this chat.');
      return;
    }

    const last = result.turns.length - 1;
    const seen = readSaved();
    for (let i = 0; i <= last; i += 1) {
      const turn = result.turns[i];
      if (i === last && result.generating) {
        log('Gemini is still writing: wait, then save the latest reply.');
        continue;
      }
      const withShot = i === last && $('shot').checked;
      const store = async (id) => {
        const base = await saveTurn(id, turn);
        if (withShot) await saveScreenshot(base, turn.rect, tab.windowId);
      };
      const id = C.matchPromptId(turn.prompt, pack);
      if (!id) {
        askForId(turn, store);
        continue;
      }
      if (!$('again').checked && seen.has(await hashOf([id, contentOf(turn)]))) {
        log(`${id}: already saved`);
        continue;
      }
      await store(id);
      log(`${id} saved, ${turn.blocks.length} block(s)`);
    }
  }

  function showPrompt() {
    const p = pack.find((x) => x.id === $('pick').value);
    $('prompt').textContent = p ? p.prompt : '';
    localStorage.setItem(PICK_KEY, $('pick').value);
  }

  async function init() {
    const load = async (file) => (await fetch(chrome.runtime.getURL(file))).json();
    [pack, build] = await Promise.all([load('prompts.json'), load('build.json')]);
    pack.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.id} · ${p.category} · ${p.prompt.slice(0, 34)}`;
      $('pick').appendChild(opt);
    });
    const picked = localStorage.getItem(PICK_KEY);
    if (pack.some((p) => p.id === picked)) $('pick').value = picked;
    showPrompt();
    $('built').textContent =
      `Built from ${build.version} (${build.commit}). This is the test tool's build, not proof of which Gemini Inline UI version is installed. Scroll up first in long chats so every reply is loaded.`;

    $('pick').addEventListener('change', showPrompt);
    $('copy').addEventListener('click', async () => {
      await navigator.clipboard.writeText($('prompt').textContent);
      $('copy').textContent = 'Copied';
      setTimeout(() => { $('copy').textContent = 'Copy prompt'; }, 1200);
    });
    $('save').addEventListener('click', async () => {
      $('save').disabled = true;
      try {
        await saveAll();
      } catch (err) {
        log(`Could not save: ${err.message}`);
      } finally {
        $('save').disabled = false;
      }
    });
  }

  init().catch((err) => {
    log(`No prompt list (${err.message}). Run "npm run dev-ext", then load the folder dist/dev-extension, not dev-extension.`);
  });
})();
