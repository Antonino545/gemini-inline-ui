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

  function syncPromptChips(enabled) {
    const existing = document.getElementById(BAR_ID);
    if (!enabled) {
      if (existing && existing.parentNode) {
        existing.parentNode.removeChild(existing);
      }
      return;
    }

    if (existing) {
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

  root.GeminiInlineUIChips = {
    syncPromptChips
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
