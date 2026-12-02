(function (root) {
  'use strict';

  const S = root.GeminiInlineUISelectors;
  if (!S) {
    return;
  }

  // What the user picks in "+ Insert UI": `ask` is the request, `format` the block to use.
  const CHIPS = [
    {
      label: 'Visual / Interactive App',
      ask:
        'Build a visual interactive app that shows this and lets me play with it. Design the view that makes the key idea clearest, custom-made if that is better.',
      format:
        '`html` block starting with <!-- gemini-ui -->, dark #0d0d12, no alert or localStorage; the giu parts of the Skill for controls and styling'
    },
    {
      label: 'Chart',
      ask:
        'Answer with a chart: choose the type that shows the main point of my question best, and say in one sentence what to notice.',
      format:
        '`chart` block {"type":"line|bar|pie|area|radar","title":"...","labels":[...],"datasets":[{"label":"...","data":[...]}]}; one unit per chart'
    },
    {
      label: 'Dashboard / KPIs',
      ask:
        'Answer with a dashboard: the few numbers that matter for my question and how far each is from its goal.',
      format:
        '`metrics` block {"title":"...","kpis":[{"label":"...","value":"...","sub":"..."}],"bars":[{"label":"...","value":80,"max":100}]}'
    },
    {
      label: 'Diagram / Roadmap',
      ask:
        'Answer with a diagram: a flowchart or sequence for how something works, a gantt for anything with dates.',
      format:
        '`mermaid` code block (flowchart, sequenceDiagram or gantt)'
    },
    {
      label: 'Workflow / Steps',
      ask:
        'Answer as a workflow: the steps in order, what each one needs and gives, and where it repeats or branches.',
      format:
        '`flow` block {"title":"...","steps":[{"title":"...","desc":"..."}]}'
    },
    {
      label: 'Comparison Table',
      ask:
        'Answer with a comparison: pick the criteria that decide, one value per cell, then say which option suits whom.',
      format:
        '`table` block {"title":"...","columns":[...],"rows":[[...]]}'
    },
    {
      label: 'Travel Itinerary',
      ask:
        'Plan this trip day by day, with realistic times, places, costs and travel between them.',
      format:
        '`travel` block {"title":"...","destination":"...","duration":"5 days","budget":"...","days":[{"day":1,"title":"...","items":[{"time":"09:00","title":"...","type":"transport|stay|food|sight|activity","location":"...","cost":"...","note":"..."}]}],"checklist":["..."]}'
    },
    {
      label: 'Recipe Card',
      ask:
        'Answer with a recipe: exact amounts, clear steps, timers where they help.',
      format:
        '`recipe` block {"title":"...","servings":4,"prepTime":"10 min","cookTime":"15 min","difficulty":"Medium","ingredients":[{"name":"...","amount":200,"unit":"g"}],"steps":[{"text":"...","timerSec":480}],"tips":["..."]}'
    },
    {
      label: 'Network Graph',
      ask:
        'Answer with a graph of how the parts are connected, with a short label on each link saying why.',
      format:
        '`graph` block {"title":"...","layout":"dag","nodes":[{"id":"...","label":"..."}],"edges":[{"from":"...","to":"...","label":"..."}]}'
    },
    {
      label: 'Math / Bode Plot',
      ask:
        'Answer with a plot I can change: the parameters that matter as sliders, and one sentence on what each does to the curve.',
      format:
        '`plot` block {"title":"...","functions":[{"expr":"sin(a*x)*exp(-0.2*x)","label":"f(x)"}],"params":[{"name":"a","min":0.5,"max":5,"value":2}],"xRange":[-6,6],"derivative":true} (or {"title":"Bode Plot","bode":{"zeros":[],"poles":[-1,-10],"gain":10}})'
    },
    {
      label: 'Algorithm Trace',
      ask:
        'Show the algorithm running step by step on a small example, with a note saying why each step happens.',
      format:
        '`trace` block {"title":"...","complexity":"O(n log n)","code":["..."],"steps":[{"line":0,"array":[3,1,2],"pointers":{"i":0},"vars":{"x":3},"note":"..."}]}'
    },
    {
      label: 'Flashcards',
      ask:
        'Make flashcards on this: one idea per card, the question on the front.',
      format:
        '`flashcards` code block with a JSON array of [{ "front": "...", "back": "...", "tag": "..." }]'
    },
    {
      label: 'Formula Sheet',
      ask:
        'Make a formula sheet: the key formulas, what each symbol means with its unit, and when the formula does not hold. Keep each note short.',
      format:
        '`table` block {"title":"Formula Sheet","columns":["Name","Formula (LaTeX $...$)","Variables / Units","Notes"],"rows":[[...]]}'
    }
  ];

  // An explicit choice, so it names the Skill itself: Auto-UI then adds nothing, and its "use
  // whatever form" can't undo the choice. The format is for users without the Skill.
  function chipDirective(chip) {
    return `@inline-ui ${chip.ask} If I wrote no question, use the topic of this chat. ` +
      `Use this form: ${chip.format}. Do not generate an image, open Canvas or use a built-in widget.`;
  }

  // Picking the same choice twice adds it once.
  function insertChip(chip) {
    const directive = chipDirective(chip);
    const input = findComposerInput();
    if (input && getComposerText(input).includes(directive)) {
      input.focus();
      return true;
    }
    return insertDirective(directive);
  }

  const BAR_ID = 'giu-prompt-chips-bar';

  function findComposerInput() {
    for (const selector of S.COMPOSER_INPUTS) {
      const found = Array.from(document.querySelectorAll(selector)).find((el) => !el.closest(S.COMPOSER_EXCLUDE));
      if (found) return found;
    }
    return null;
  }

  // Appends text to Gemini's message box. Returns false when the box can't be found.
  function insertDirective(text) {
    const input = findComposerInput();
    if (!input) {
      return false;
    }
    input.focus();

    if (input.tagName === 'TEXTAREA') {
      const current = input.value || '';
      const sep = current.trim().length > 0 ? '\n\n' : '';
      input.value = `${current}${sep}${text}`;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }

    const currentText = input.textContent || '';
    const sep = currentText.trim().length > 0 ? '\n\n' : '';
    const p = document.createElement('p');
    p.textContent = `${sep}${text}`;
    input.appendChild(p);
    input.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
    return true;
  }

  // Attaches files to Gemini's message box the way a user paste does (verified on
  // gemini.google.com: pasted files appear as attachment chips). Returns false if the
  // message box isn't there or Gemini didn't take the paste.
  function attachFilesToComposer(files) {
    const input = findComposerInput();
    if (!input || !files.length) {
      return false;
    }
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    input.focus();
    const notHandled = input.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
    return !notHandled;
  }

  function base64ToFile(base64, name, mime) {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], name, { type: mime });
  }

  // Draws several figures into one labelled image (2 columns, "Figure N" above each panel)
  // so notebooks with more figures than Gemini's attachment limit still show them all.
  async function composeSheet(name, panels) {
    const bitmaps = await Promise.all(panels.map((p) => createImageBitmap(base64ToFile(p.base64, 'p', p.mime))));
    const cols = panels.length > 1 ? 2 : 1;
    const rows = Math.ceil(panels.length / cols);
    const cellW = Math.min(900, Math.max(...bitmaps.map((b) => b.width)));
    const scaled = bitmaps.map((b) => {
      const k = Math.min(1, cellW / b.width);
      return { w: Math.round(b.width * k), h: Math.round(b.height * k) };
    });
    const LABEL = 30;
    const GAP = 12;
    const rowH = [];
    for (let r = 0; r < rows; r += 1) {
      rowH.push(Math.max(...scaled.slice(r * cols, r * cols + cols).map((s) => s.h)) + LABEL);
    }
    const canvas = document.createElement('canvas');
    canvas.width = cols * cellW + (cols + 1) * GAP;
    canvas.height = rowH.reduce((a, b) => a + b, 0) + (rows + 1) * GAP;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    let y = GAP;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const i = r * cols + c;
        if (i >= panels.length) break;
        const x = GAP + c * (cellW + GAP);
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(x, y, cellW, LABEL - 4);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 16px sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText(panels[i].label, x + 10, y + (LABEL - 4) / 2);
        ctx.drawImage(bitmaps[i], x, y + LABEL, scaled[i].w, scaled[i].h);
      }
      y += rowH[r] + GAP;
    }
    bitmaps.forEach((b) => b.close());
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    return new File([blob], name, { type: 'image/png' });
  }

  // One document listener closes the chips menus on an outside click (not one per menu:
  // the bar is rebuilt whenever Gemini re-renders its composer).
  let menuCloserInstalled = false;
  function ensureMenuCloser() {
    if (menuCloserInstalled) return;
    menuCloserInstalled = true;
    document.addEventListener('click', () => {
      document.querySelectorAll('[data-giu-chips-menu]').forEach((m) => m.classList.add('giu-hidden'));
    });
  }

  // Chips menus are moved to <body> when first opened, so they outlive the bar they belong
  // to; drop them whenever the bar is removed or rebuilt.
  function removeChipMenus() {
    document.querySelectorAll('[data-giu-chips-menu]').forEach((m) => {
      if (m.parentNode) m.parentNode.removeChild(m);
    });
  }

  function createPillMenu(label, title, items) {
    const wrap = document.createElement('span');
    wrap.className = 'giu-menu-wrap';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'giu-chip';
    btn.textContent = `${label} ▾`;
    btn.title = title;

    const menu = document.createElement('div');
    menu.className = 'giu-menu giu-hidden';

    items.forEach((item) => {
      const opt = document.createElement('button');
      opt.type = 'button';
      opt.className = 'giu-menu-item';
      opt.textContent = item.label;
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        menu.classList.add('giu-hidden');
        item.onSelect();
      });
      menu.appendChild(opt);
    });

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = menu.classList.contains('giu-hidden');
      document.querySelectorAll('.giu-menu').forEach((m) => m.classList.add('giu-hidden'));
      if (willOpen) {
        if (!menu.parentNode) document.body.appendChild(menu);
        const r = btn.getBoundingClientRect();
        menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - 190))}px`;
        menu.style.bottom = `${Math.max(8, window.innerHeight - r.top + 6)}px`;
        menu.classList.remove('giu-hidden');
      }
    });

    menu.setAttribute('data-giu-chips-menu', '');
    ensureMenuCloser();
    wrap.appendChild(btn);
    return { wrap, btn };
  }

  // Notebook chip: the user picks an .ipynb; we convert it locally (notebook.js) and attach
  // a compact Markdown version plus the figures as real images, then add an explain prompt.
  function createNotebookChip() {
    const nbMod = root.GeminiInlineNotebook;
    if (!nbMod) return null;
    let selectedMode = 'explain';
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = '.ipynb,application/x-ipynb+json';
    picker.style.display = 'none';
    let menuBtn = null;
    function flash(text) {
      if (!menuBtn) return;
      menuBtn.textContent = text;
      setTimeout(() => {
        menuBtn.textContent = 'Notebook ▾';
      }, 3500);
    }
    const { wrap, btn } = createPillMenu(
      'Notebook',
      'Attach a Jupyter notebook (.ipynb) in Explain, Audit, or Quiz mode',
      [
        { label: 'Explain Notebook', onSelect: () => { selectedMode = 'explain'; picker.click(); } },
        { label: 'Audit (Bugs / Leakage)', onSelect: () => { selectedMode = 'audit'; picker.click(); } },
        { label: 'Quiz from Notebook', onSelect: () => { selectedMode = 'quiz'; picker.click(); } }
      ]
    );
    menuBtn = btn;
    picker.addEventListener('change', async () => {
      const file = picker.files && picker.files[0];
      picker.value = '';
      if (!file) return;
      let digest;
      try {
        digest = nbMod.digestNotebook(await file.text(), { title: file.name });
      } catch (err) {
        flash('Not a valid notebook');
        return;
      }
      const base = file.name.replace(/\.ipynb$/i, '') || 'notebook';
      btn.textContent = 'Preparing…';
      let figureFiles;
      try {
        figureFiles = await Promise.all(
          digest.images.map((img) => (img.sheet ? composeSheet(img.name, img.sheet) : base64ToFile(img.base64, img.name, img.mime)))
        );
      } catch (err) {
        flash('Could not read figures');
        return;
      }
      const files = [new File([digest.markdown], `${base}.md`, { type: 'text/markdown' })].concat(figureFiles);
      const chipsBefore = document.querySelectorAll(S.ATTACHMENT_CHIP).length;
      if (!attachFilesToComposer(files)) {
        flash('Could not attach files');
        return;
      }
      insertDirective(nbMod.notebookPrompt(file.name, digest.stats, selectedMode));
      // Gemini can silently drop an upload (observed once with 10 files): check and say so.
      await new Promise((resolve) => setTimeout(resolve, 3000));
      const attached = document.querySelectorAll(S.ATTACHMENT_CHIP).length - chipsBefore;
      if (attached < files.length) {
        flash(`Only ${Math.max(0, attached)} of ${files.length} attached – try again`);
        return;
      }
      const s = digest.stats;
      flash(`Attached: ${s.figuresAttached} figure${s.figuresAttached === 1 ? '' : 's'}${s.sheets ? ` in ${s.attachments} images` : ''}, ${s.tables} table${s.tables === 1 ? '' : 's'}`);
    });
    wrap.appendChild(picker);
    return wrap;
  }

  function getComposerText(input) {
    if (!input) return '';
    return input.tagName === 'TEXTAREA' ? (input.value || '') : (input.textContent || '');
  }

  let cachedBar = null;
  let lastAutoUiEnabled = null;

  function syncPromptChips(enabled, autoUiEnabled, onToggleAutoUi) {
    const nextAutoUi = Boolean(autoUiEnabled);
    if (enabled && cachedBar && cachedBar.isConnected === true && lastAutoUiEnabled === nextAutoUi) {
      return;
    }

    const existing = document.getElementById(BAR_ID);
    if (!enabled) {
      if (existing && existing.parentNode) {
        existing.parentNode.removeChild(existing);
      }
      cachedBar = null;
      lastAutoUiEnabled = null;
      removeChipMenus();
      return;
    }

    if (existing) {
      cachedBar = existing;
      lastAutoUiEnabled = nextAutoUi;
      const autoBtn = existing.querySelector('.giu-auto-chip');
      if (autoBtn) {
        const label = nextAutoUi ? 'Auto-UI: ON' : 'Auto-UI: OFF';
        if (autoBtn.textContent !== label) autoBtn.textContent = label;
        autoBtn.classList.toggle('giu-chip-active', nextAutoUi);
      }
      return;
    }

    const input = findComposerInput();
    if (!input) {
      cachedBar = null;
      return;
    }

    const anchor = input.closest(S.COMPOSER_ANCHOR) || input.parentElement;
    if (!anchor || !anchor.parentNode) {
      cachedBar = null;
      return;
    }

    removeChipMenus(); // left over from a bar Gemini's re-render threw away
    const bar = document.createElement('div');
    bar.id = BAR_ID;
    bar.className = 'giu-chips-bar';

    const autoBtn = document.createElement('button');
    autoBtn.type = 'button';
    autoBtn.className = 'giu-chip giu-auto-chip' + (nextAutoUi ? ' giu-chip-active' : '');
    autoBtn.textContent = nextAutoUi ? 'Auto-UI: ON' : 'Auto-UI: OFF';
    autoBtn.title = 'Automatically append compact UI instructions based on your prompt';
    autoBtn.addEventListener('click', () => {
      if (onToggleAutoUi) onToggleAutoUi();
    });
    bar.appendChild(autoBtn);

    const { wrap: insertMenu } = createPillMenu(
      '+ Insert UI',
      'Choose how Gemini should answer this message',
      CHIPS.map((chip) => ({
        label: chip.label,
        onSelect: () => insertChip(chip)
      }))
    );
    bar.appendChild(insertMenu);

    const notebookChip = createNotebookChip();
    if (notebookChip) bar.appendChild(notebookChip);

    anchor.parentNode.insertBefore(bar, anchor);
    cachedBar = bar;
    lastAutoUiEnabled = nextAutoUi;
  }

  let routerInstalled = false;

  function installAutoRouter(getSettings) {
    if (routerInstalled) return;
    routerInstalled = true;

    const protocol = root.GeminiInlineUIProtocol;
    if (!protocol || !protocol.resolveAutoPromptDirective) return;

    function maybeInjectBeforeSend() {
      // A copy cut off by an extension reload must stay silent: the re-injected copy
      // handles this send, and two directives would be appended otherwise.
      const store = root.GeminiInlineProgressStore;
      if (store && store.extensionState && store.extensionState() === 'dead') return;
      const settings = getSettings ? getSettings() : null;
      if (!settings || !settings.autoUiPrompt) return;
      const input = findComposerInput();
      if (!input) return;
      const text = getComposerText(input);
      const directive = protocol.resolveAutoPromptDirective(text, settings);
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
          ? e.target.closest(S.SEND_BUTTON)
          : null;
        if (target) {
          maybeInjectBeforeSend();
        }
      },
      true
    );
  }

  root.GeminiInlineUIChips = {
    CHIPS,
    chipDirective,
    insertIntoComposer: insertDirective,
    syncPromptChips,
    installAutoRouter
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
