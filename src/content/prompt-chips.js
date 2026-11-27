(function (root) {
  'use strict';

  const CHIPS = [
    {
      label: 'Visual Scheme',
      directive:
        'Do NOT generate an image. Output a self-contained html code block starting with <!-- gemini-ui --> as a dark-mode interactive visual scheme.'
    },
    {
      label: 'Mind Map',
      directive: 'Do NOT generate an image. Output a markmap code block with a clean hierarchical bullet outline.'
    },
    {
      label: 'Flashcards',
      directive: 'Do NOT generate an image. Output a flashcards code block containing a JSON array of [{ "front": "...", "back": "...", "tag": "..." }].'
    },
    {
      label: 'Quiz',
      directive:
        'Do NOT generate an image. Output a `quiz` JSON block mixing question types: [{"type":"mcq","q":"...","options":["A","B","C"],"answer":0,"explanation":"..."},{"type":"truefalse","q":"...","answer":true,"explanation":"..."},{"type":"multi","q":"...","options":["..."],"answers":[0,1],"explanation":"..."},{"type":"short","q":"...","answer":"...","hint":"...","explanation":"..."}].'
    },
    {
      label: 'Flow / Metrics / Chart',
      directive:
        'Do NOT generate an image. Use compact JSON code blocks inline: `flow` ({"title","steps":["...",{"loop":"...","items":["..."]}]}), `metrics` ({"kpis":[{"label","value","sub"}],"bars":[{"label","value","max","color"}]}), `chart` ({"type":"pie|bar|line|area","title","labels":[],"datasets":[{"label","data":[]}]}), or `table` ({"title","columns":[],"rows":[[]]}).'
    },
    {
      label: 'Interactive Simulator',
      directive:
        'Do NOT generate an image. Output a self-contained html code block starting with <!-- gemini-ui --> featuring interactive controls, sliders, or step-by-step simulation.'
    }
  ];

  const BAR_ID = 'giu-prompt-chips-bar';

  function findComposerInput() {
    return document.querySelector(
      'rich-textarea [contenteditable="true"], div[contenteditable="true"][role="textbox"], textarea'
    );
  }

  function insertDirective(text) {
    const input = findComposerInput();
    if (!input) {
      return;
    }
    input.focus();

    if (input.tagName === 'TEXTAREA') {
      const current = input.value || '';
      const sep = current.trim().length > 0 ? '\n\n' : '';
      input.value = `${current}${sep}${text}`;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }

    const currentText = input.textContent || '';
    const sep = currentText.trim().length > 0 ? '\n\n' : '';
    const p = document.createElement('p');
    p.textContent = `${sep}${text}`;
    input.appendChild(p);
    input.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
  }

  function getComposerText(input) {
    if (!input) return '';
    return input.tagName === 'TEXTAREA' ? (input.value || '') : (input.textContent || '');
  }

  function syncPromptChips(enabled, autoUiEnabled, onToggleAutoUi) {
    const existing = document.getElementById(BAR_ID);
    if (!enabled) {
      if (existing && existing.parentNode) {
        existing.parentNode.removeChild(existing);
      }
      return;
    }

    if (existing) {
      const autoBtn = existing.querySelector('.giu-auto-chip');
      if (autoBtn) {
        autoBtn.textContent = autoUiEnabled ? 'Auto-UI: ON' : 'Auto-UI: OFF';
        autoBtn.classList.toggle('giu-chip-active', Boolean(autoUiEnabled));
      }
      return;
    }

    const input = findComposerInput();
    if (!input) {
      return;
    }

    const anchor = input.closest('rich-textarea') || input.parentElement;
    if (!anchor || !anchor.parentNode) {
      return;
    }

    const bar = document.createElement('div');
    bar.id = BAR_ID;
    bar.className = 'giu-chips-bar';

    const autoBtn = document.createElement('button');
    autoBtn.type = 'button';
    autoBtn.className = 'giu-chip giu-auto-chip' + (autoUiEnabled ? ' giu-chip-active' : '');
    autoBtn.textContent = autoUiEnabled ? 'Auto-UI: ON' : 'Auto-UI: OFF';
    autoBtn.title = 'Automatically append compact UI instructions based on your prompt';
    autoBtn.addEventListener('click', () => {
      if (onToggleAutoUi) onToggleAutoUi();
    });
    bar.appendChild(autoBtn);

    CHIPS.forEach((chip) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'giu-chip';
      btn.textContent = chip.label;
      btn.addEventListener('click', () => insertDirective(chip.directive));
      bar.appendChild(btn);
    });

    anchor.parentNode.insertBefore(bar, anchor);
  }

  let routerInstalled = false;

  function installAutoRouter(getSettings) {
    if (routerInstalled) return;
    routerInstalled = true;

    const protocol = root.GeminiInlineUIProtocol;
    if (!protocol || !protocol.detectIntentDirective) return;

    function maybeInjectBeforeSend() {
      const settings = getSettings ? getSettings() : null;
      if (!settings || !settings.autoUiPrompt) return;
      const input = findComposerInput();
      if (!input) return;
      const text = getComposerText(input);
      const directive = protocol.detectIntentDirective(text);
      if (directive) {
        insertDirective(directive);
      }
    }

    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Enter' || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) {
          return;
        }
        const input = findComposerInput();
        if (!input || (e.target !== input && !input.contains(e.target))) {
          return;
        }
        maybeInjectBeforeSend();
      },
      true
    );

    document.addEventListener(
      'click',
      (e) => {
        const target = e.target && e.target.closest
          ? e.target.closest('button[aria-label*="Send" i], button[aria-label*="Invia" i], button.send-button')
          : null;
        if (target) {
          maybeInjectBeforeSend();
        }
      },
      true
    );
  }

  root.GeminiInlineUIChips = {
    syncPromptChips,
    installAutoRouter
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
