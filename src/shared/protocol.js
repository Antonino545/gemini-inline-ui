(function (root, factory) {
  // Tolerant JSON + key aliases (src/shared/lenient-json.js). Loaded before this file in the
  // browser; required directly under Node. Without it the parsers fall back to strict JSON.
  const lenient =
    root.GeminiInlineLenient ||
    // eslint-disable-next-line no-undef -- Node only (tests); guarded by typeof
    (typeof require === 'function' ? (() => { try { return require('./lenient-json.js'); } catch (_) { return null; } })() : null);
  const api = factory(lenient);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.GeminiInlineUIProtocol = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (lenient) {
  'use strict';

  // Reads a widget payload: repairs near-JSON and maps alias keys onto the canonical shape.
  // Text for a cell or a name, whatever type Gemini gave it.
  function textOf(v) {
    if (lenient) return lenient.plainText(v);
    return v === undefined || v === null ? '' : String(v);
  }

  function readJson(codeText, format) {
    if (!lenient) return JSON.parse(codeText);
    try {
      return lenient.normalizeSpec(format, lenient.parseLooseJson(codeText));
    } catch (err) {
      // Gemini sometimes writes these two as plain text instead of JSON.
      const text = format === 'flow' ? lenient.parseTextFlow(codeText) : format === 'quiz' ? lenient.parseTextQuiz(codeText) : null;
      if (text) return lenient.normalizeSpec(format, text);
      throw err;
    }
  }

  const CHANNEL = 'GEMINI_INLINE_UI_V1';

  const MESSAGE_TYPES = Object.freeze({
    BRIDGE_READY: 'BRIDGE_READY',
    RENDER_PAYLOAD: 'RENDER_PAYLOAD',
    RESIZE: 'RESIZE',
    RENDER_OK: 'RENDER_OK',
    RENDER_ERROR: 'RENDER_ERROR',
    RELOAD: 'RELOAD',
    // Page -> widget: the code of a `ui` widget that is already on screen, as Gemini writes on.
    UPDATE_PAYLOAD: 'UPDATE_PAYLOAD',
    // Widget -> page: persist this widget's progress (quiz score, flashcard marks).
    STATE_SAVE: 'STATE_SAVE',
    // Widget -> page: ask Gemini something (a `ui` button's text, or a plan subject to go deeper into).
    INSERT_PROMPT: 'INSERT_PROMPT',
    // Widget -> bridge: a photo, map tile or street route the user asked to load. The bridge fetches
    // it (src/bridge/lookup.js), because widgets have no network; it never reaches the Gemini page.
    LOOKUP: 'LOOKUP',
    LOOKUP_RESULT: 'LOOKUP_RESULT',
    // Widget -> page: Escape was pressed inside the widget, where the page can't see keys.
    ESCAPE_PRESSED: 'ESCAPE_PRESSED',
    // Page -> widget: render the current widget to a PNG; widget answers with EXPORT_RESULT.
    EXPORT_PNG: 'EXPORT_PNG',
    EXPORT_RESULT: 'EXPORT_RESULT',
    // Page -> sandbox: send back the rendered widget as a standalone HTML document.
    EXPORT_HTML: 'EXPORT_HTML',
    EXPORT_HTML_RESULT: 'EXPORT_HTML_RESULT',
    // Page -> widget: capture a viewport-sized PNG snapshot before freezing an offscreen widget.
    FREEZE_SNAPSHOT: 'FREEZE_SNAPSHOT',
    FREEZE_SNAPSHOT_RESULT: 'FREEZE_SNAPSHOT_RESULT'
  });

  const MAX_EXPORT_HTML_CHARS = 8 * 1024 * 1024;

  const MAX_STATE_BYTES = 64 * 1024;
  const MAX_ASK_CHARS = 1000;
  const MAX_LOOKUP_CHARS = 4 * 1024 * 1024;
  // Only built-in templates may look things up: the code of other formats is Gemini's own.
  const LOOKUP_FORMATS = Object.freeze(['ui', 'travel']);
  // These look up photos only, in place of an image from an unknown site.
  const PHOTO_LOOKUP_FORMATS = Object.freeze(['recipe', 'flow']);

  function mayLookUp(format, kind) {
    return LOOKUP_FORMATS.includes(format) || (kind === 'photo' && PHOTO_LOOKUP_FORMATS.includes(format));
  }

  // What may be asked of the network, checked at every hop: nothing here is a free address.
  function validLookup(kind, query) {
    const between = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
    if (kind === 'photo') return typeof query === 'string' && query.trim().length > 0 && query.length <= 120;
    if (kind === 'video') return typeof query === 'string' && /^[\w-]{11}$/.test(query);
    if (!isPlainObject(query)) return false;
    if (kind === 'tile') {
      const { z, x, y } = query;
      return [z, x, y].every(Number.isInteger) && between(z, 0, 19) && between(x, 0, 2 ** z - 1) && between(y, 0, 2 ** z - 1);
    }
    if (kind === 'route') {
      return Array.isArray(query.points) && query.points.length >= 2 && query.points.length <= 25 &&
        query.points.every((p) => Array.isArray(p) && p.length === 2 && between(p[0], -90, 90) && between(p[1], -180, 180));
    }
    return false;
  }
  const MAX_PNG_DATA_URL_CHARS = 20 * 1024 * 1024;

  function isPlainObject(v) {
    return Boolean(v) && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
  }

  function jsonSizeOk(value, maxChars) {
    try {
      return JSON.stringify(value).length <= maxChars;
    } catch (_) {
      return false;
    }
  }

  const SUPPORTED_FORMATS = Object.freeze([
    'html',
    'svg',
    'mermaid',
    'markmap',
    'flashcards',
    'chart',
    'plot',
    'trace',
    'graph',
    'table',
    'flow',
    'metrics',
    'quiz',
    'schema',
    'travel',
    'recipe',
    'ui'
  ]);

  const CHART_TYPES = Object.freeze([
    'bar',
    'line',
    'area',
    'pie',
    'doughnut',
    'radar',
    'scatter'
  ]);

  const GRAPH_LAYOUTS = Object.freeze(['force', 'tree', 'dag']);

  const MIN_HEIGHT = 40;
  const MAX_HEIGHT = 2400;

  const FONT_PRESETS = Object.freeze({
    sans: Object.freeze({
      id: 'sans',
      label: 'Sans (Default)',
      stack: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    }),
    rounded: Object.freeze({
      id: 'rounded',
      label: 'Rounded',
      stack: '"SF Pro Rounded", ui-rounded, "Nunito", "Arial Rounded MT", Calibri, sans-serif'
    }),
    serif: Object.freeze({
      id: 'serif',
      label: 'Serif',
      stack: 'Georgia, "Iowan Old Style", "Palatino Linotype", Palatino, serif'
    }),
    mono: Object.freeze({
      id: 'mono',
      label: 'Monospace',
      stack: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
    }),
    dyslexic: Object.freeze({
      id: 'dyslexic',
      label: 'Dyslexia-friendly',
      stack: '"OpenDyslexic", "Lexend", "Comic Sans MS", Verdana, Tahoma, sans-serif',
      letterSpacing: '0.035em',
      wordSpacing: '0.1em',
      lineHeight: '1.7'
    })
  });

  const COLOR_PALETTES = Object.freeze({
    violet: Object.freeze({
      id: 'violet',
      label: 'Violet',
      primary: '#8b5cf6',
      rgb: '139, 92, 246',
      soft: '#a78bfa',
      bright: '#c4b5fd',
      muted: '#ddd6fe',
      tint: '#ede9fe',
      surface: '#251e3e',
      secondary: '#22d3ee',
      lightPrimary: '#6d28d9',
      lightText: '#4c1d95'
    }),
    ocean: Object.freeze({
      id: 'ocean',
      label: 'Ocean',
      primary: '#3b82f6',
      rgb: '59, 130, 246',
      soft: '#60a5fa',
      bright: '#93c5fd',
      muted: '#bfdbfe',
      tint: '#dbeafe',
      surface: '#172554',
      secondary: '#2dd4bf',
      lightPrimary: '#2563eb',
      lightText: '#1e40af'
    }),
    emerald: Object.freeze({
      id: 'emerald',
      label: 'Emerald',
      primary: '#10b981',
      rgb: '16, 185, 129',
      soft: '#34d399',
      bright: '#6ee7b7',
      muted: '#a7f3d0',
      tint: '#d1fae5',
      surface: '#132d25',
      secondary: '#38bdf8',
      lightPrimary: '#059669',
      lightText: '#065f46'
    }),
    amber: Object.freeze({
      id: 'amber',
      label: 'Amber',
      primary: '#f59e0b',
      rgb: '245, 158, 11',
      soft: '#fbbf24',
      bright: '#fcd34d',
      muted: '#fde68a',
      tint: '#fef3c7',
      surface: '#342411',
      secondary: '#fb7185',
      lightPrimary: '#d97706',
      lightText: '#92400e'
    }),
    rose: Object.freeze({
      id: 'rose',
      label: 'Rose',
      primary: '#f43f5e',
      rgb: '244, 63, 94',
      soft: '#fb7185',
      bright: '#fda4af',
      muted: '#fecdd3',
      tint: '#ffe4e6',
      surface: '#351724',
      secondary: '#a78bfa',
      lightPrimary: '#e11d48',
      lightText: '#9f1239'
    }),
    slate: Object.freeze({
      id: 'slate',
      label: 'Slate',
      primary: '#64748b',
      rgb: '100, 116, 139',
      soft: '#94a3b8',
      bright: '#cbd5e1',
      muted: '#e2e8f0',
      tint: '#f1f5f9',
      surface: '#1e293b',
      secondary: '#38bdf8',
      lightPrimary: '#475569',
      lightText: '#1e293b'
    })
  });

  const DEFAULT_SETTINGS = Object.freeze({
    autoRender: true,
    autoRenderMermaid: true,
    autoConvertAll: false,
    widerChat: false,
    showPromptChips: true,
    autoUiPrompt: true,
    // 'auto' follows Gemini's own light/dark mode; 'dark' / 'light' force one.
    theme: 'auto',
    font: 'sans',
    palette: 'violet',
    // Daily check of GitHub for a newer release (service worker + popup banner).
    checkUpdates: true,
    // Photos and maps load by themselves; off: only after a click in each widget.
    autoImages: true
  });

  // A call to the kit that html widgets can use (src/sandbox/templates/kit.js).
  const KIT_CALL_RE = /\bgiu\.(?:app|cards|chart|kpis|loop|meters|scene|sliders|steps|table)\s*\(/;

  // The Skill only decides how the answer looks: Gemini must still answer the question itself,
  // with its usual personal context and tools, and not talk about the Skill. It goes with every
  // message, so it stays short: the rules on form are in SKILL.md, not here.
  const SKILL_MENTION = '@inline-ui only for how to show the answer, where a visual helps: answer my question as usual, with my personal context and your tools.';

  const SAVED_INFO_PROMPT =
    'These rules only decide how an answer looks: always answer the question itself, with personal context, memory and tools as usual, and never talk about these rules. Show more and write less: answer in one or two sentences, then for each idea a short sentence and the inline widget below that shows it, chosen for exactly that idea, custom-made if no standard one does; each number once. Only a quick fact, a text to write or a personal matter stays plain text. Never generate AI pictures, not even for recipes or trips. With technical data (an API response, a log, a route), pick the view for what the user must decide, keep real values and never compute new ones just to fill space. Use the widgets below instead of Canvas, your built-in chart/simulator widgets or drawings made of ASCII characters. Widgets are compact code blocks placed next to the text they explain: `metrics` (2-4 headline numbers, else `table`; {"kpis":[{"label","value","unit","color","sub" only if it is a real figure}],"bars":[{"label","value","max","unit","color"}]}; bars show progress towards a goal, `unit` ("%", "min") is shown after the number, and they are orange below 70% unless `color` is set, never use them for parts of a total or steps), `chart` ({"type":"pie|bar|line|area|doughnut|radar|scatter","title","labels":[],"datasets":[{"label","data":[]}]}), `plot` ({"title","functions":[{"expr":"sin(a*x)","label":"f(x)"}],"params":[{"name":"a","min":1,"max":5,"value":2}],"xRange":[-6,6],"derivative":true} or {"bode":{"zeros":[],"poles":[-1,-10],"gain":10}}), `trace` ({"title","complexity":"O(n)","code":["..."],"steps":[{"line":0,"array":[3,1,2],"pointers":{"i":0},"vars":{"x":3},"note":"..."}]}), `table` ({"title","columns":[],"rows":[[]]}), `flow` (only a procedure with a loop, else a `ui` flow or a `diagram`; {"title","steps":["...",{"loop":"...","items":["..."]}]}), `travel` (only a multi-day trip; a single route is a `table` or a `ui` flow; {"title","destination","duration","budget","days":[{"day":1,"title","items":[{"time","title","type":"transport|stay|food|sight|activity","location","cost","note","lat","lng" (only if sure: adds a map),"photo":"exact name of a sight"}]}],"checklist":[]}), `recipe` ({"title","servings":4,"prepTime","cookTime","difficulty","ingredients":[{"name","amount":200,"unit":"g"}],"steps":[{"text","timerSec":480}],"tips":[]}), `schema`, `graph`, `diagram` (Mermaid code; never label the block `mermaid`), `markmap`, `ui` (small figures between the paragraphs of an explanation: {"ui":[{"type":"flow","items":[{"title":"A","text":"","color":"blue"},{"title":"B"}]}]}; or a tool made of ready components: calculators, planners, lists to edit, places on a map; {"title","state":{"amount":100,"tip":10},"computed":{"total":"amount * (1 + tip / 100)"},"ui":[{"type":"slider","label":"Tip","bind":"tip","min":0,"max":30,"unit":"%"},{"type":"kpis","items":[{"label":"Total","value":"{format(total, \'€\')}"}]}]}; components: col, row, grid, card, tabs, carousel, text, badge, list, kpis, layers (an architecture: {"layers":[{"title","text"},{"items":[{"title","text"}]}]}), rows (items with label, value), split (a total: value, items with label, value, color), compare (options with title, best, badge, photo, pros, cons, value), checklist (items with time, title, text), mosaic (photos: names of real places), meter, chart (kind, labels, values), table, slider, input, stepper, select, segmented, toggle, date, button (`do`: "tip = 0", "ask(\'...\')"), timer, map (markers with label, lat, lng; route), photo (query: name of one real thing); any may have "if" and "each"+"as"; expressions in {} are like JavaScript, with sum, count, round, format, payment, groupBy, append, remove, daysBetween), or `html` starting with <!-- gemini-ui --> for anything else interactive. In `html`, design the main visual yourself when the idea needs it (own SVG or canvas, motion, layout) and use ready parts only for the rest: `giu.app({title, inputs:[{id,label,min,max,step,value,unit}], compute(v){return {kpis:[{label,value,sub,color}], chart:{type,title,labels,datasets}, scene:{shapes:[{box:[x,y,w,h],label,color},{arrow:[x1,y1,x2,y2],label},{circle:[x,y,r]},{ground:y}]}, table:{columns,rows}, note}}})`; add `play:{id:"t",to:5}` for an animation or `steps:[{title,text,scene}]` for a step-by-step explanation. Never use Mermaid xychart-beta or pie: every bar, line or pie chart is a `chart` block. One unit per chart. Tables: items compared by short values, one value per cell, units in the header; formulas and derivations go in the text as $$...$$. Dated plans: a `diagram` block with a Mermaid gantt, with one comment line for colours by subject: `%% colors: Maths=blue, Rest=gray` (key = text in task or section names; same colour = same row, gray = rest), and what to do in each task: `%% topics: task name = topic; topic`. A subject with parts: `%% parts: OP = Theory; Applications; Exam` and tasks named `OP Theory - detail`. Study plans also explain each topic: objective, core ideas with an example, how to study it, usual mistakes, how to check it; order by prerequisites, include recall and mock exams, and replan from reported results. A second view of the same content must show something new. Text must agree with the widget. Leave quizzes/flashcards to Gemini\'s native UI.';

  const VALID_TYPE_SET = new Set(Object.values(MESSAGE_TYPES));
  const VALID_FORMAT_SET = new Set(SUPPORTED_FORMATS);

  function isAllowedHostOrigin(origin, devAllowLocalhost) {
    if (origin === 'https://gemini.google.com') {
      return true;
    }
    if (devAllowLocalhost && typeof origin === 'string') {
      if (
        origin.startsWith('http://localhost:') ||
        origin === 'http://localhost' ||
        origin.startsWith('http://127.0.0.1:') ||
        origin === 'http://127.0.0.1' ||
        origin.startsWith('file://') ||
        origin === 'null'
      ) {
        return true;
      }
    }
    return false;
  }

  function clampHeight(height) {
    if (typeof height !== 'number' || !Number.isFinite(height)) {
      return null;
    }
    return Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.round(height)));
  }

  // The request written in the message box by a plan's "Go deeper" button.
  function planDetailPrompt(topic, plan) {
    const clean = (x) => String(x || '').replace(/[\s"]+/g, ' ').trim();
    const of = clean(plan) ? ` of the plan "${clean(plan)}"` : '';
    return `Go deeper into "${clean(topic)}"${of}. Write its gantt only (keep dates and days off, short specific tasks, ` +
      'a "%% topics: task name = topic; topic" line for each) and a study guide that explains each topic: objective, core ideas with an example, ' +
      'how to study it, where people get stuck, how to check it. Use my material if I gave you any, and the language of the plan.';
  }

  function createMessage(type, payload) {
    if (!VALID_TYPE_SET.has(type)) {
      throw new Error(`Unsupported message type: ${type}`);
    }
    const base = Object.assign({ channel: CHANNEL, type }, payload || {});
    return base;
  }

  function validateMessage(data, expectedInstanceId) {
    if (!data || typeof data !== 'object') {
      return { ok: false, error: 'Message must be an object' };
    }
    if (data.channel !== CHANNEL) {
      return { ok: false, error: 'Invalid or missing channel' };
    }
    if (typeof data.type !== 'string' || !VALID_TYPE_SET.has(data.type)) {
      return { ok: false, error: 'Unknown message type' };
    }
    if (typeof data.instanceId !== 'string' || data.instanceId.trim().length === 0) {
      return { ok: false, error: 'Missing instanceId' };
    }
    if (expectedInstanceId && data.instanceId !== expectedInstanceId) {
      return { ok: false, error: 'Mismatched instanceId' };
    }

    switch (data.type) {
      case MESSAGE_TYPES.BRIDGE_READY:
      case MESSAGE_TYPES.RELOAD:
      case MESSAGE_TYPES.ESCAPE_PRESSED:
        return { ok: true, value: data };

      case MESSAGE_TYPES.RENDER_PAYLOAD:
        if (typeof data.format !== 'string' || !VALID_FORMAT_SET.has(data.format)) {
          return { ok: false, error: 'Unsupported render format' };
        }
        if (typeof data.code !== 'string') {
          return { ok: false, error: 'Payload code must be a string' };
        }
        if (data.theme !== undefined && typeof data.theme !== 'string') {
          return { ok: false, error: 'Theme must be a string' };
        }
        if (data.palette !== undefined && typeof data.palette !== 'string') {
          return { ok: false, error: 'Palette must be a string' };
        }
        if (data.font !== undefined && typeof data.font !== 'string') {
          return { ok: false, error: 'Font must be a string' };
        }
        if (data.autoImages !== undefined && typeof data.autoImages !== 'boolean') {
          return { ok: false, error: 'autoImages must be a boolean' };
        }
        if (
          data.savedState !== undefined &&
          data.savedState !== null &&
          (!isPlainObject(data.savedState) || !jsonSizeOk(data.savedState, MAX_STATE_BYTES))
        ) {
          return { ok: false, error: 'savedState must be a small plain object' };
        }
        return { ok: true, value: data };

      case MESSAGE_TYPES.UPDATE_PAYLOAD:
        if (typeof data.code !== 'string' || data.code.length > MAX_UI_CHARS || typeof data.done !== 'boolean') {
          return { ok: false, error: 'Invalid update' };
        }
        return { ok: true, value: data };

      case MESSAGE_TYPES.STATE_SAVE:
        if (!isPlainObject(data.state) || !jsonSizeOk(data.state, MAX_STATE_BYTES)) {
          return { ok: false, error: 'state must be a plain object under 64 KB' };
        }
        return { ok: true, value: data };

      case MESSAGE_TYPES.LOOKUP:
        if (!Number.isInteger(data.id) || !validLookup(data.kind, data.query)) {
          return { ok: false, error: 'Unsupported lookup' };
        }
        return { ok: true, value: data };

      case MESSAGE_TYPES.LOOKUP_RESULT:
        if (!Number.isInteger(data.id) || (data.result !== null && !isPlainObject(data.result)) || !jsonSizeOk(data.result, MAX_LOOKUP_CHARS)) {
          return { ok: false, error: 'Invalid lookup result' };
        }
        return { ok: true, value: data };

      case MESSAGE_TYPES.INSERT_PROMPT:
        // A `ui` button sends the whole text; a plan sends its topic.
        if (data.text !== undefined) {
          return typeof data.text === 'string' && data.text.trim() && data.text.length <= MAX_ASK_CHARS
            ? { ok: true, value: data }
            : { ok: false, error: 'text must be a short string' };
        }
        if (
          typeof data.topic !== 'string' || !data.topic.trim() || data.topic.length > 120 ||
          typeof data.plan !== 'string' || data.plan.length > 120
        ) {
          return { ok: false, error: 'topic and plan must be short strings' };
        }
        return { ok: true, value: data };

      case MESSAGE_TYPES.EXPORT_PNG:
      case MESSAGE_TYPES.EXPORT_HTML:
      case MESSAGE_TYPES.FREEZE_SNAPSHOT:
        return { ok: true, value: data };

      case MESSAGE_TYPES.EXPORT_HTML_RESULT:
        if (typeof data.html !== 'string' || data.html.length === 0 || data.html.length > MAX_EXPORT_HTML_CHARS) {
          return { ok: false, error: 'Exported HTML must be a non-empty string under 8 MB' };
        }
        return { ok: true, value: data };

      case MESSAGE_TYPES.EXPORT_RESULT:
      case MESSAGE_TYPES.FREEZE_SNAPSHOT_RESULT:
        if (data.error !== undefined) {
          return typeof data.error === 'string'
            ? { ok: true, value: data }
            : { ok: false, error: 'Export error must be a string' };
        }
        if (
          typeof data.dataUrl !== 'string' ||
          !data.dataUrl.startsWith('data:image/png;base64,') ||
          data.dataUrl.length > MAX_PNG_DATA_URL_CHARS
        ) {
          return { ok: false, error: 'Export must be a PNG data URL' };
        }
        return { ok: true, value: data };

      case MESSAGE_TYPES.RESIZE:
        if (
          typeof data.height !== 'number' ||
          !Number.isFinite(data.height) ||
          data.height < MIN_HEIGHT ||
          data.height > MAX_HEIGHT
        ) {
          return { ok: false, error: 'Height out of valid range (120-2400)' };
        }
        return { ok: true, value: data };

      case MESSAGE_TYPES.RENDER_OK:
        if (
          typeof data.renderMs !== 'number' ||
          !Number.isFinite(data.renderMs) ||
          data.renderMs < 0
        ) {
          return { ok: false, error: 'Invalid renderMs' };
        }
        return { ok: true, value: data };

      case MESSAGE_TYPES.RENDER_ERROR:
        if (typeof data.message !== 'string') {
          return { ok: false, error: 'Error message must be a string' };
        }
        if (
          data.line !== undefined &&
          data.line !== null &&
          (typeof data.line !== 'number' || !Number.isFinite(data.line))
        ) {
          return { ok: false, error: 'Invalid error line number' };
        }
        return { ok: true, value: data };

      default:
        return { ok: false, error: 'Unhandled message type' };
    }
  }

  // Mermaid `xychart-beta` / `pie`: rendered by the chart widget (see parseMermaidChart).
  function isMermaidChart(text) {
    return Boolean(lenient && lenient.isMermaidChart && lenient.isMermaidChart(text));
  }

  // First keyword of every Mermaid diagram type, after optional front matter and comments. The
  // Skill labels these blocks `diagram`: Gemini draws blocks labelled `mermaid` itself.
  const MERMAID_START_RE =
    /^(?:---\n[\s\S]*?\n---\s*\n\s*)?(?:%%[^\n]*\n\s*)*(?:(?:mindmap|kanban|architecture-beta)[ \t]*\n|(?:graph\s+(?:TB|TD|BT|RL|LR)|flowchart\s+(?:TB|TD|BT|RL|LR)|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie(?:\s+title)?|journey|gitGraph|timeline|quadrantChart|requirementDiagram|C4Context|sankey-beta|xychart-beta|block-beta)\b)/;

  function stripMarkdownInline(cell) {
    return cell
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/__(.+?)__/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*(.+?)\*/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // The "|---|:---:|" row under a Markdown table header.
  const TABLE_SEP_RE = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;

  // While a block streams: does it start like a Markdown table (header + separator row)?
  // Must match parseMarkdownTable's rule, or ASCII art drawn with "|" (floor plans, boxes)
  // shows a table placeholder that the final classification then rejects.
  function looksLikeMarkdownTableStart(text) {
    const lines = String(text || '').trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    return lines.length >= 2 && lines[0].startsWith('|') && TABLE_SEP_RE.test(lines[1]);
  }

  // Parses a GitHub-style pipe table ("| a | b |" header, "|---|---|" separator, rows).
  // Reconstructs rows split across blank lines (e.g. `<br>\n\n<br>` inside a cell).
  // Returns { columns, rows } or null when the text is not a table.
  function parseMarkdownTable(text) {
    const lines = String(text || '').trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 3 || !lines[0].startsWith('|') || !TABLE_SEP_RE.test(lines[1])) {
      return null;
    }
    const split = (line) => line.replace(/^\|/, '').replace(/\|$/, '').split('|').map(stripMarkdownInline);
    const columns = split(lines[0]);
    if (columns.length < 2) {
      return null;
    }
    const bodyLines = lines.slice(2);
    if (bodyLines.every((l) => l.startsWith('|'))) {
      const rows = bodyLines.map(split);
      return rows.length > 0 ? { columns, rows } : null;
    }
    const joinedRows = [];
    let current = '';
    for (let i = 0; i < bodyLines.length; i += 1) {
      const line = bodyLines[i];
      if (!current) {
        if (!line.startsWith('|')) {
          return null;
        }
        current = line;
      } else if (!line.startsWith('|')) {
        if (split(current).length >= columns.length && current.endsWith('|')) {
          return null;
        }
        current = `${current} ${line}`;
      } else if (split(current).length < columns.length && !current.endsWith('|')) {
        current = `${current} ${line}`;
      } else {
        joinedRows.push(current);
        current = line;
      }
    }
    if (current) {
      joinedRows.push(current);
    }
    const rows = joinedRows.map(split);
    if (rows.length === 0 || rows.some((r) => r.length < 2)) {
      return null;
    }
    return { columns, rows };
  }

  // Generic/untyped labels Gemini emits across UI languages (e.g. "Code snippet", "Snippet di codice", "Plain text").
  const GENERIC_CODE_LANGS = new Set([
    '',
    'code',
    'codice',
    'snippet',
    'json',
    'markdown',
    'md',
    'text',
    'plaintext',
    'plain',
    'testo'
  ]);

  // Gemini puts its citation mark right after a closing fence ("```[cite: 1]"), which then
  // doesn't close: every following block and the text end up in one code block.
  const RUN_ON_FENCE_RE = /^ {0,3}```[ \t]*\[cite[^\]\n]*\]/m;
  const FENCE_LINE_RE = /^ {0,3}```[ \t]*([\w+#.-]*)[ \t]*(?:\[cite[^\]\n]*\][ \t]*)*$/;
  const CITE_MARK_RE = /\[cite(?:_start|_end)?(?::[^\]\n]*)?\]/g;

  // The blocks and text such a code block really holds, or null for an ordinary one.
  function splitRunOnFences(codeText) {
    const text = String(codeText || '');
    if (!RUN_ON_FENCE_RE.test(text)) return null;
    const parts = [];
    let lines = [];
    let inCode = true;
    let lang = '';
    const flush = () => {
      let body = lines.join('\n');
      if (!inCode) body = body.replace(CITE_MARK_RE, '');
      body = body.replace(/^\s*\n/, '').trimEnd();
      if (body) parts.push(inCode ? { type: 'code', lang, code: body } : { type: 'text', text: body });
      lines = [];
    };
    text.split(/\r?\n/).forEach((line) => {
      const fence = line.match(FENCE_LINE_RE);
      if (fence && !(inCode && fence[1])) {
        flush();
        inCode = !inCode;
        lang = inCode ? fence[1] : '';
      } else {
        lines.push(line);
      }
    });
    flush();
    return parts;
  }

  // A finished piece of page Gemini drew without the `<!-- gemini-ui -->` line: it opens with an
  // element styled inline, and so are others inside it. Templates with placeholders are code to
  // copy, and a bare snippet (`<div>hello</div>`) is an example.
  const STYLED_ROOT_RE = /^(?:<!--[\s\S]*?-->\s*)*<(?:div|section|article|main|figure|header|aside)\b[^>]*\sstyle\s*=\s*["']/i;
  const TEMPLATE_CODE_RE = /\{\{|\{%|<\?|<%/;
  const MARKUP_SOURCE_LANGS = new Set(['markdown', 'md', 'php', 'vue', 'svelte', 'jsx', 'tsx', 'xml']);

  function isStyledFragment(code) {
    const text = String(code || '').trim();
    return STYLED_ROOT_RE.test(text) && (text.match(/\sstyle\s*=\s*["']/gi) || []).length >= 3 && !TEMPLATE_CODE_RE.test(text);
  }

  function classifyCodeBlock(languageLabel, codeText, settings) {
    const cfg = Object.assign({}, DEFAULT_SETTINGS, settings || {});
    if (cfg.autoConvertAll) {
      cfg.autoRender = true;
      cfg.autoRenderMermaid = true;
    }
    const lang = typeof languageLabel === 'string' ? languageLabel.trim().toLowerCase() : '';
    const code = typeof codeText === 'string' ? codeText : '';
    const first5Lines = code.split(/\r?\n/).slice(0, 5).join('\n');

    if (lang === 'gemini-ui' || lang === 'interactive') {
      return {
        format: 'html',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'html') {
      const hasSentinel = /<!--\s*gemini-ui\s*-->/i.test(first5Lines);
      const hasDoctype = /<!doctype\s+html/i.test(first5Lines);
      const callsKit = /<script\b/i.test(code) && KIT_CALL_RE.test(code);
      if (hasSentinel || hasDoctype || callsKit || isStyledFragment(code)) {
        return {
          format: 'html',
          mode: cfg.autoRender ? 'auto-render' : 'manual-button'
        };
      }
      return {
        format: 'html',
        mode: cfg.autoConvertAll ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'svg') {
      return {
        format: 'svg',
        mode: cfg.autoConvertAll ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'flashcards') {
      return {
        format: 'flashcards',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'markmap') {
      return {
        format: 'markmap',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    // Mermaid bar/line/pie charts get the chart widget, so all charts look the same.
    if ((lang === 'mermaid' || MERMAID_START_RE.test(code.trim())) && isMermaidChart(code)) {
      return {
        format: 'chart',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'mermaid') {
      return {
        format: 'mermaid',
        mode: cfg.autoRender && cfg.autoRenderMermaid ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'chart') {
      return {
        format: 'chart',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'graph') {
      return {
        format: 'graph',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'table') {
      return {
        format: 'table',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'flow') {
      return {
        format: 'flow',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'metrics') {
      return {
        format: 'metrics',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'quiz') {
      return {
        format: 'quiz',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'schema' || lang === 'er' || lang === 'erd') {
      return {
        format: 'schema',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'plot' || lang === 'bode') {
      return {
        format: 'plot',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'trace' || lang === 'algo') {
      return {
        format: 'trace',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'travel' || lang === 'itinerary') {
      return {
        format: 'travel',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'ui' && /^\s*[[{]/.test(code)) {
      return {
        format: 'ui',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'recipe' || lang === 'ricetta') {
      return {
        format: 'recipe',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    const trimmed = code.trim();
    const startsLikeJson = /^[[{]/.test(trimmed);
    if (!startsLikeJson && (/<!--\s*gemini-ui\s*-->/i.test(first5Lines) || /<!doctype\s+html/i.test(first5Lines))) {
      return {
        format: 'html',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }
    if (!MARKUP_SOURCE_LANGS.has(lang) && isStyledFragment(trimmed)) {
      return { format: 'html', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
    }
    // Gemini's syntax highlighter often guesses random languages (e.g. "Roboconf", "Nginx", "Code snippet")
    // for unlabeled Mermaid or JSON widget blocks.
    if (MERMAID_START_RE.test(trimmed)) {
      return {
        format: 'mermaid',
        mode: cfg.autoRender && cfg.autoRenderMermaid ? 'auto-render' : 'manual-button'
      };
    }
    if (lenient && /^[\s\S]{0,40}?[[{]/.test(trimmed)) {
      try {
        const guessed = lenient.guessJsonFormat(lenient.parseLooseJson(trimmed));
        if (guessed) {
          return { format: guessed, mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
        }
      } catch (_) {
        // Not JSON at all: fall through.
      }
    }
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const obj = JSON.parse(trimmed);
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          if (Array.isArray(obj.tables) || Array.isArray(obj.tabelle) || Array.isArray(obj.entities) || Array.isArray(obj.entita)) {
            return { format: 'schema', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
          }
          if (Array.isArray(obj.functions) || (obj.bode && typeof obj.bode === 'object')) {
            return { format: 'plot', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
          }
          if (Array.isArray(obj.steps) && obj.steps.length > 0 && obj.steps[0] && typeof obj.steps[0] === 'object' && ('array' in obj.steps[0] || 'vars' in obj.steps[0] || 'stack' in obj.steps[0] || 'queue' in obj.steps[0] || 'pointers' in obj.steps[0] || 'line' in obj.steps[0])) {
            return { format: 'trace', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
          }
          if (Array.isArray(obj.steps) && obj.steps.length > 0) {
            return { format: 'flow', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
          }
          if ((Array.isArray(obj.kpis) && obj.kpis.length > 0) || (Array.isArray(obj.bars) && obj.bars.length > 0)) {
            return { format: 'metrics', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
          }
          if (Array.isArray(obj.datasets) && obj.datasets.length > 0) {
            return { format: 'chart', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
          }
          if (Array.isArray(obj.columns) && Array.isArray(obj.rows)) {
            return { format: 'table', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
          }
          if (Array.isArray(obj.nodes) && obj.nodes.length > 0) {
            return { format: 'graph', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
          }
          if (Array.isArray(obj.questions) && obj.questions.length > 0) {
            return { format: 'quiz', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
          }
        }
      } catch (_) {
        // Not JSON: fall through to the other detectors.
      }
    }
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const arr = JSON.parse(trimmed);
        if (Array.isArray(arr) && arr.length > 0 && arr[0] && typeof arr[0] === 'object') {
          if (
            typeof arr[0].q === 'string' &&
            (Array.isArray(arr[0].options) || arr[0].answer !== undefined || Array.isArray(arr[0].answers))
          ) {
            return { format: 'quiz', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
          }
          if (typeof arr[0].front === 'string' || typeof arr[0].q === 'string') {
            return { format: 'flashcards', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
          }
        }
      } catch (_) {
        // Not JSON: fall through to the other detectors.
      }
    }

    if (GENERIC_CODE_LANGS.has(lang)) {
      if (parseMarkdownTable(trimmed)) {
        return { format: 'table', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
      }
      // Plain-text quizzes ("Q1: … A) … Answer: B") and arrow pipelines ("load -> clean -> …").
      if (lenient && lenient.parseTextQuiz(trimmed)) {
        return { format: 'quiz', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
      }
      if (lenient && lenient.parseTextFlow(trimmed)) {
        return { format: 'flow', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
      }

      if (/^#\s+\S+/m.test(trimmed)) {
        const lines = trimmed.split(/\r?\n/);
        const firstNonEmpty = lines.find((l) => l.trim().length > 0) || '';
        const headingCount = lines.filter((l) => /^#{2,4}\s+\S+/.test(l.trim())).length;
        const bulletCount = lines.filter((l) => /^[-*]\s+\S+/.test(l.trim())).length;
        if (/^#\s+\S+/.test(firstNonEmpty.trim()) && headingCount >= 1 && bulletCount >= 3) {
          return { format: 'markmap', mode: cfg.autoRender ? 'auto-render' : 'manual-button' };
        }
      }
    }

    return {
      format: null,
      mode: 'ignore'
    };
  }

  function parseFlashcards(codeText) {
    if (typeof codeText !== 'string' || codeText.trim().length === 0) {
      return { ok: false, error: 'Flashcards payload is empty' };
    }

    let parsed;
    try {
      parsed = readJson(codeText, 'flashcards');
    } catch (err) {
      return {
        ok: false,
        error: `Invalid flashcards JSON: ${err && err.message ? err.message : 'parse error'}`
      };
    }

    if (!Array.isArray(parsed) || parsed.length === 0) {
      return {
        ok: false,
        error: 'Flashcards JSON must be a non-empty array of { front, back, tag? }'
      };
    }

    const cards = [];
    for (let i = 0; i < parsed.length; i += 1) {
      const item = parsed[i];
      if (!item || typeof item !== 'object') {
        return { ok: false, error: `Card at index ${i} must be an object` };
      }
      const front = typeof item.front === 'string' ? item.front : typeof item.q === 'string' ? item.q : null;
      const back = typeof item.back === 'string' ? item.back : typeof item.a === 'string' ? item.a : null;
      if (!front || !front.trim() || !back || !back.trim()) {
        return {
          ok: false,
          error: `Card at index ${i} is missing non-empty "front" or "back" string`
        };
      }
      const tag = typeof item.tag === 'string' ? item.tag.trim() : '';
      cards.push({ front: front.trim(), back: back.trim(), tag });
    }

    return { ok: true, cards };
  }

  function parseChartSpec(codeText) {
    if (typeof codeText !== 'string' || codeText.trim().length === 0) {
      return { ok: false, error: 'Chart payload is empty' };
    }

    let parsed;
    try {
      const fromMermaid = lenient && lenient.parseMermaidChart ? lenient.parseMermaidChart(codeText) : null;
      parsed = fromMermaid || readJson(codeText, 'chart');
    } catch (err) {
      return {
        ok: false,
        error: `Invalid chart JSON: ${err && err.message ? err.message : 'parse error'}`
      };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Chart JSON must be an object' };
    }

    const type = typeof parsed.type === 'string' ? parsed.type.trim().toLowerCase() : 'bar';
    if (!CHART_TYPES.includes(type)) {
      return { ok: false, error: `Unsupported chart type: ${type}` };
    }

    if (!Array.isArray(parsed.datasets) || parsed.datasets.length === 0) {
      return { ok: false, error: 'Chart JSON must include a non-empty "datasets" array' };
    }

    const datasets = [];
    for (let i = 0; i < parsed.datasets.length; i += 1) {
      const ds = parsed.datasets[i];
      if (!ds || typeof ds !== 'object' || !Array.isArray(ds.data) || ds.data.length === 0) {
        return { ok: false, error: `Dataset at index ${i} must have a non-empty "data" array` };
      }
      datasets.push({
        label: typeof ds.label === 'string' && ds.label.trim() ? ds.label.trim() : `Series ${i + 1}`,
        data: ds.data,
        color: typeof ds.color === 'string' ? ds.color.trim() : ''
      });
    }

    const labels = Array.isArray(parsed.labels) ? parsed.labels.map(String) : [];
    const title = typeof parsed.title === 'string' ? parsed.title.trim() : '';
    const subtitle = typeof parsed.subtitle === 'string' ? parsed.subtitle.trim() : '';
    const kpis = Array.isArray(parsed.kpis) ? parsed.kpis : [];
    const footerKpis = Array.isArray(parsed.footerKpis) ? parsed.footerKpis : [];

    return {
      ok: true,
      spec: { type, title, subtitle, labels, datasets, kpis, footerKpis }
    };
  }

  function parseGraphSpec(codeText) {
    if (typeof codeText !== 'string' || codeText.trim().length === 0) {
      return { ok: false, error: 'Graph payload is empty' };
    }

    let parsed;
    try {
      parsed = readJson(codeText, 'graph');
    } catch (err) {
      return {
        ok: false,
        error: `Invalid graph JSON: ${err && err.message ? err.message : 'parse error'}`
      };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Graph JSON must be an object' };
    }

    if (!Array.isArray(parsed.nodes) || parsed.nodes.length === 0) {
      return { ok: false, error: 'Graph JSON must include a non-empty "nodes" array' };
    }

    const nodes = [];
    const nodeIds = new Set();
    for (let i = 0; i < parsed.nodes.length; i += 1) {
      const n = parsed.nodes[i];
      if (!n || typeof n !== 'object' || (typeof n.id !== 'string' && typeof n.id !== 'number')) {
        return { ok: false, error: `Node at index ${i} must have a valid "id"` };
      }
      const id = String(n.id).trim();
      if (!id) {
        return { ok: false, error: `Node at index ${i} has empty "id"` };
      }
      nodeIds.add(id);
      nodes.push({
        id,
        label: typeof n.label === 'string' && n.label.trim() ? n.label.trim() : id,
        group: typeof n.group === 'string' && n.group.trim() ? n.group.trim() : 'default',
        info: typeof n.info === 'string' ? n.info.trim() : ''
      });
    }

    const rawEdges = Array.isArray(parsed.edges) ? parsed.edges : [];
    const edges = [];
    for (let i = 0; i < rawEdges.length; i += 1) {
      const e = rawEdges[i];
      if (!e || typeof e !== 'object') {
        return { ok: false, error: `Edge at index ${i} must be an object` };
      }
      const source = e.source !== undefined ? String(e.source).trim() : '';
      const target = e.target !== undefined ? String(e.target).trim() : '';
      if (!source || !target) {
        return { ok: false, error: `Edge at index ${i} is missing "source" or "target"` };
      }
      if (!nodeIds.has(source) || !nodeIds.has(target)) {
        return { ok: false, error: `Edge at index ${i} references unknown node (${source} -> ${target})` };
      }
      edges.push({
        source,
        target,
        label: typeof e.label === 'string' ? e.label.trim() : ''
      });
    }

    const layoutRaw = typeof parsed.layout === 'string' ? parsed.layout.trim().toLowerCase() : 'force';
    const layout = GRAPH_LAYOUTS.includes(layoutRaw) ? layoutRaw : 'force';
    const title = typeof parsed.title === 'string' ? parsed.title.trim() : '';
    const subtitle = typeof parsed.subtitle === 'string' ? parsed.subtitle.trim() : '';

    return {
      ok: true,
      spec: { title, subtitle, layout, nodes, edges }
    };
  }

  function parseTableSpec(codeText) {
    if (typeof codeText !== 'string' || codeText.trim().length === 0) {
      return { ok: false, error: 'Table payload is empty' };
    }

    const markdown = parseMarkdownTable(codeText);
    if (markdown) {
      return { ok: true, spec: { title: '', subtitle: '', columns: markdown.columns, rows: markdown.rows } };
    }

    let parsed;
    try {
      parsed = readJson(codeText, 'table');
    } catch (err) {
      return {
        ok: false,
        error: `Invalid table JSON: ${err && err.message ? err.message : 'parse error'}`
      };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Table JSON must be an object' };
    }

    if (!Array.isArray(parsed.columns) || parsed.columns.length === 0) {
      return { ok: false, error: 'Table JSON must include a non-empty "columns" array' };
    }
    if (!Array.isArray(parsed.rows)) {
      return { ok: false, error: 'Table JSON must include a "rows" array' };
    }

    const columns = parsed.columns.map(textOf);
    const rows = parsed.rows.map((r) =>
      Array.isArray(r) ? r.map(textOf) : []
    );

    return {
      ok: true,
      spec: {
        title: typeof parsed.title === 'string' ? parsed.title.trim() : '',
        subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.trim() : '',
        columns,
        rows
      }
    };
  }

  function sanitizeImageUrl(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (trimmed.startsWith('data:image/') || /^https:\/\/[^\s"'<>]+$/i.test(trimmed)) {
      return trimmed;
    }
    return '';
  }

  function normalizeFlowItemEntry(it) {
    if (typeof it === 'string') {
      const t = it.trim();
      return t || null;
    }
    if (it && typeof it === 'object') {
      const text = typeof it.text === 'string' ? it.text.trim() : typeof it.title === 'string' ? it.title.trim() : '';
      const image = sanitizeImageUrl(it.image);
      const caption = typeof it.caption === 'string' ? it.caption.trim() : '';
      const lead = typeof it.lead === 'string' ? it.lead.trim().slice(0, 120) : '';
      const sub = Array.isArray(it.sub) ? it.sub.map((x) => String(x).trim()).filter(Boolean).slice(0, 20) : [];
      if (!text && !image && !lead) return null;
      if (!image && !lead && !sub.length) return text;
      const entry = { text };
      if (image) entry.image = image;
      if (caption) entry.caption = caption;
      if (lead) entry.lead = lead;
      if (sub.length) entry.sub = sub;
      return entry;
    }
    const t = String(it).trim();
    return t || null;
  }

  function parseFlowSpec(codeText) {
    if (typeof codeText !== 'string' || codeText.trim().length === 0) {
      return { ok: false, error: 'Flow payload is empty' };
    }

    let parsed;
    try {
      parsed = readJson(codeText, 'flow');
    } catch (err) {
      return {
        ok: false,
        error: `Invalid flow JSON: ${err && err.message ? err.message : 'parse error'}`
      };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Flow JSON must be an object' };
    }

    if (!Array.isArray(parsed.steps) || parsed.steps.length === 0) {
      return { ok: false, error: 'Flow JSON must include a non-empty "steps" array' };
    }

    const steps = [];
    for (let i = 0; i < parsed.steps.length; i += 1) {
      const s = parsed.steps[i];
      if (typeof s === 'string' && s.trim()) {
        steps.push({ kind: 'step', title: s.trim(), desc: '' });
      } else if (s && typeof s === 'object' && Array.isArray(s.items) && s.items.length > 0 && (typeof s.loop === 'string' || typeof s.title !== 'string' || !s.title.trim())) {
        const items = s.items.map(normalizeFlowItemEntry).filter(Boolean);
        if (items.length === 0) {
          return { ok: false, error: `Invalid flow step at index ${i}` };
        }
        const entry = {
          kind: 'loop',
          loop: typeof s.loop === 'string' && s.loop.trim() ? s.loop.trim() : 'Loop',
          items
        };
        const img = sanitizeImageUrl(s.image);
        if (img) {
          entry.image = img;
          if (typeof s.caption === 'string' && s.caption.trim()) entry.caption = s.caption.trim();
        }
        steps.push(entry);
      } else if (s && typeof s === 'object' && ((typeof s.title === 'string' && s.title.trim()) || sanitizeImageUrl(s.image))) {
        const items = Array.isArray(s.items)
          ? s.items.map(normalizeFlowItemEntry).filter(Boolean)
          : [];
        const img = sanitizeImageUrl(s.image);
        const caption = typeof s.caption === 'string' ? s.caption.trim() : '';
        const title = typeof s.title === 'string' && s.title.trim() ? s.title.trim() : caption;
        if (items.length > 0) {
          const entry = {
            kind: 'group',
            title,
            desc: typeof s.desc === 'string' ? s.desc.trim() : '',
            items
          };
          if (img) {
            entry.image = img;
            if (caption) entry.caption = caption;
          }
          steps.push(entry);
        } else {
          const entry = {
            kind: 'step',
            title,
            desc: typeof s.desc === 'string' ? s.desc.trim() : ''
          };
          if (img) {
            entry.image = img;
            if (caption) entry.caption = caption;
          }
          steps.push(entry);
        }
      } else {
        return { ok: false, error: `Invalid flow step at index ${i}` };
      }
    }

    const spec = {
      title: typeof parsed.title === 'string' ? parsed.title.trim() : '',
      subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.trim() : '',
      steps
    };
    const topImage = sanitizeImageUrl(parsed.image);
    if (topImage) {
      spec.image = topImage;
      if (typeof parsed.imageCaption === 'string' && parsed.imageCaption.trim()) {
        spec.imageCaption = parsed.imageCaption.trim();
      }
    }

    return {
      ok: true,
      spec
    };
  }

  function parseMetricsSpec(codeText) {
    if (typeof codeText !== 'string' || codeText.trim().length === 0) {
      return { ok: false, error: 'Metrics payload is empty' };
    }

    let parsed;
    try {
      parsed = readJson(codeText, 'metrics');
    } catch (err) {
      return {
        ok: false,
        error: `Invalid metrics JSON: ${err && err.message ? err.message : 'parse error'}`
      };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Metrics JSON must be an object' };
    }

    const kpis = Array.isArray(parsed.kpis)
      ? parsed.kpis
          .filter((k) => k && typeof k === 'object' && k.label !== undefined && k.value !== undefined)
          .map((k) => ({
            label: String(k.label),
            value: String(k.value),
            sub: typeof k.sub === 'string' ? k.sub : '',
            unit: typeof k.unit === 'string' ? k.unit.trim() : '',
            color: typeof k.color === 'string' ? k.color.trim() : ''
          }))
      : [];

    const bars = Array.isArray(parsed.bars)
      ? parsed.bars
          .filter((b) => b && typeof b === 'object' && b.label !== undefined && typeof b.value === 'number')
          .map((b) => ({
            label: String(b.label),
            value: b.value,
            // No max given: 0-1 reads as a fraction, up to 100 as a percentage.
            max: typeof b.max === 'number' && b.max > 0 ? b.max : b.value <= 1 ? 1 : b.value <= 100 ? 100 : b.value,
            display: b.display !== undefined ? String(b.display) : String(b.value),
            unit: typeof b.unit === 'string' ? b.unit.trim() : '',
            color: typeof b.color === 'string' ? b.color.trim() : ''
          }))
      : [];

    if (kpis.length === 0 && bars.length === 0) {
      return { ok: false, error: 'Metrics JSON must include at least one "kpis" or "bars" item' };
    }

    return {
      ok: true,
      spec: {
        title: typeof parsed.title === 'string' ? parsed.title.trim() : '',
        footer: typeof parsed.footer === 'string' ? parsed.footer.trim() : '',
        kpis,
        bars
      }
    };
  }

  const QUIZ_TYPE_ALIASES = {
    mcq: 'mcq', 'multiple-choice': 'mcq', multiple_choice: 'mcq', multiplechoice: 'mcq', choice: 'mcq', single: 'mcq',
    truefalse: 'truefalse', 'true-false': 'truefalse', true_false: 'truefalse', tf: 'truefalse', boolean: 'truefalse', 'true/false': 'truefalse',
    multi: 'multi', 'multi-select': 'multi', multiselect: 'multi', multiple: 'multi', checkbox: 'multi',
    short: 'short', 'short-answer': 'short', short_answer: 'short', text: 'short', open: 'short', fill: 'short'
  };

  // Reads a true/false answer written as a boolean, "true"/"false", or an index into options.
  function truthOf(answer, options) {
    if (typeof answer === 'boolean') return answer;
    let text = answer;
    if (typeof answer === 'number') {
      if (options && options[answer] !== undefined) text = options[answer];
      else if (answer === 0 || answer === 1) return answer === 0; // index into ["True","False"]
    }
    const t = String(text).trim().toLowerCase();
    if (['true', 'vero', 'verdadero', 'vrai', 'wahr', 't', 'yes'].includes(t)) return true;
    if (['false', 'falso', 'faux', 'falsch', 'f', 'no'].includes(t)) return false;
    return null;
  }

  function parseQuizSpec(codeText) {
    if (typeof codeText !== 'string' || codeText.trim().length === 0) {
      return { ok: false, error: 'Quiz payload is empty' };
    }

    let parsed;
    try {
      parsed = readJson(codeText, 'quiz');
    } catch (err) {
      return {
        ok: false,
        error: `Invalid quiz JSON: ${err && err.message ? err.message : 'parse error'}`
      };
    }

    const rawQuestions = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray(parsed.questions)
        ? parsed.questions
        : null;

    if (!rawQuestions || rawQuestions.length === 0) {
      return { ok: false, error: 'Quiz JSON must be a non-empty array or { questions: [...] }' };
    }

    const questions = [];
    for (let i = 0; i < rawQuestions.length; i += 1) {
      const item = rawQuestions[i];
      if (!item || typeof item !== 'object' || typeof item.q !== 'string' || !item.q.trim()) {
        return { ok: false, error: `Question at index ${i} is missing a non-empty "q" string` };
      }

      const qText = item.q.trim();
      const explanation = typeof item.explanation === 'string' ? item.explanation.trim() : '';
      const hint = typeof item.hint === 'string' ? item.hint.trim() : '';
      const explicitType = QUIZ_TYPE_ALIASES[typeof item.type === 'string' ? item.type.trim().toLowerCase() : ''] || '';
      const options = Array.isArray(item.options) ? item.options.map(String) : null;

      let kind = explicitType;
      if (!kind) {
        if (Array.isArray(item.answers)) {
          kind = 'multi';
        } else if (typeof item.answer === 'boolean') {
          kind = 'truefalse';
        } else if (Array.isArray(item.options) && item.options.length > 0) {
          kind = 'mcq';
        } else if (typeof item.answer === 'string' || typeof item.answer === 'number') {
          kind = 'short';
        }
      }

      if (kind === 'truefalse') {
        const isTrue = truthOf(item.answer, options);
        if (isTrue === null) {
          return { ok: false, error: `True/False question at index ${i} needs "answer": true or false` };
        }
        questions.push({
          kind: 'truefalse',
          q: qText,
          options: ['True', 'False'],
          answer: isTrue ? 0 : 1,
          explanation
        });
      } else if (kind === 'multi') {
        if (!Array.isArray(item.options) || item.options.length < 2 || !Array.isArray(item.answers) || item.answers.length === 0) {
          return { ok: false, error: `Multi-select question at index ${i} needs "options" and "answers"` };
        }
        questions.push({
          kind: 'multi',
          q: qText,
          options: item.options.map(String),
          answers: item.answers.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < item.options.length),
          explanation
        });
      } else if (kind === 'short') {
        // Gemini sometimes writes accepted answers as "options" with "answer" as an index,
        // or "answer" as a list of accepted spellings.
        let ans = '';
        let extra = [];
        if (Array.isArray(item.answer)) {
          extra = item.answer.map((a) => String(a).trim()).filter(Boolean);
          ans = extra[0] || '';
        } else if (typeof item.answer === 'number' && options && options[item.answer] !== undefined) {
          ans = options[item.answer].trim();
          extra = options.map((o) => o.trim()).filter(Boolean);
        } else if (item.answer !== undefined) {
          ans = String(item.answer).trim();
        }
        if (!ans) {
          return { ok: false, error: `Short-answer question at index ${i} is missing "answer"` };
        }
        const accept = (Array.isArray(item.accept) ? item.accept.map((a) => String(a).trim()) : []).concat(extra)
          .filter((a, idx, all) => a && all.indexOf(a) === idx);
        if (!accept.includes(ans)) {
          accept.unshift(ans);
        }
        questions.push({
          kind: 'short',
          q: qText,
          answer: ans,
          accept,
          hint,
          explanation
        });
      } else if (kind === 'mcq') {
        // "answer" may be the option index or the option text.
        const answerIdx = typeof item.answer === 'number'
          ? item.answer
          : options ? options.findIndex((o) => o.trim().toLowerCase() === String(item.answer).trim().toLowerCase()) : -1;
        if (!options || options.length < 2 || !Number.isInteger(answerIdx) || answerIdx < 0 || answerIdx >= options.length) {
          return { ok: false, error: `MCQ question at index ${i} needs "options" and an "answer" that matches one of them` };
        }
        questions.push({
          kind: 'mcq',
          q: qText,
          options,
          answer: answerIdx,
          explanation
        });
      } else {
        return { ok: false, error: `Unsupported quiz question type at index ${i}` };
      }
    }

    return {
      ok: true,
      spec: {
        title: !Array.isArray(parsed) && typeof parsed.title === 'string' ? parsed.title.trim() : 'Interactive Quiz',
        subtitle: !Array.isArray(parsed) && typeof parsed.subtitle === 'string' ? parsed.subtitle.trim() : '',
        questions
      }
    };
  }

  function parseSchemaSpec(codeText) {
    if (typeof codeText !== 'string' || codeText.trim().length === 0) {
      return { ok: false, error: 'Schema payload is empty' };
    }

    let parsed;
    try {
      parsed = readJson(codeText, 'schema');
    } catch (err) {
      return {
        ok: false,
        error: `Invalid schema JSON: ${err && err.message ? err.message : 'parse error'}`
      };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Schema JSON must be an object' };
    }

    const rawTables = parsed.tables || parsed.tabelle || parsed.entities || parsed.entita || parsed.files;
    if (!Array.isArray(rawTables) || rawTables.length === 0) {
      return { ok: false, error: 'Schema JSON must include a non-empty "tables" (or "tabelle") array' };
    }

    const tables = [];
    for (let i = 0; i < rawTables.length; i += 1) {
      const t = rawTables[i];
      if (!t || typeof t !== 'object') {
        return { ok: false, error: `Table at index ${i} must be an object` };
      }
      const name = textOf(t.name || t.nome || t.label || t.title || t.id).trim();
      const id = textOf(t.id || name).trim();
      if (!id || !name) {
        return { ok: false, error: `Table at index ${i} is missing "id" or "name"` };
      }
      const rawFields = Array.isArray(t.fields) ? t.fields
        : Array.isArray(t.campi) ? t.campi
        : Array.isArray(t.columns) ? t.columns
        : Array.isArray(t.colonne) ? t.colonne
        : [];
      const fields = rawFields.map((f) => {
        if (typeof f === 'string') {
          return { name: f.trim(), key: '' };
        }
        return {
          name: textOf(f && (f.name || f.nome || f.id)).trim(),
          key: textOf(f && (f.key || f.chiave || f.type)).trim().toUpperCase()
        };
      }).filter((f) => f.name.length > 0);

      tables.push({
        id,
        name,
        tag: typeof (t.tag || t.badge) === 'string' ? String(t.tag || t.badge).trim() : '',
        fields
      });
    }

    const rawLinks = parsed.links || parsed.collegamenti || parsed.relazioni || parsed.relations || parsed.edges || parsed.connections || [];
    const links = Array.isArray(rawLinks)
      ? rawLinks
          .filter((l) => l && typeof l === 'object')
          .map((l) => ({
            from: textOf(l.from || l.da || l.source).trim(),
            to: textOf(l.to || l.a || l.target).trim(),
            label: typeof (l.label || l.etichetta) === 'string' ? String(l.label || l.etichetta).trim() : ''
          }))
          .filter((l) => l.from && l.to)
      : [];

    return {
      ok: true,
      spec: {
        title: typeof (parsed.title || parsed.titolo) === 'string' ? String(parsed.title || parsed.titolo).trim() : '',
        subtitle: typeof (parsed.subtitle || parsed.sottotitolo) === 'string' ? String(parsed.subtitle || parsed.sottotitolo).trim() : '',
        focus: typeof parsed.focus === 'string' ? parsed.focus.trim() : '',
        tables,
        links
      }
    };
  }

  function parsePlotSpec(codeText) {
    if (typeof codeText !== 'string' || codeText.trim().length === 0) {
      return { ok: false, error: 'Plot payload is empty' };
    }
    let parsed;
    try {
      parsed = readJson(codeText, 'plot');
    } catch (err) {
      return { ok: false, error: `Invalid plot JSON: ${err && err.message ? err.message : 'parse error'}` };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Plot JSON must be an object' };
    }

    const title = typeof (parsed.title || parsed.titolo) === 'string' ? String(parsed.title || parsed.titolo).trim() : '';
    const subtitle = typeof (parsed.subtitle || parsed.sottotitolo) === 'string' ? String(parsed.subtitle || parsed.sottotitolo).trim() : '';

    if (parsed.bode && typeof parsed.bode === 'object') {
      const b = parsed.bode;
      const toNumArr = (a) => (Array.isArray(a) ? a.map(Number).filter(Number.isFinite) : []);
      const zeros = toNumArr(b.zeros);
      const poles = toNumArr(b.poles);
      const num = toNumArr(b.num);
      const den = toNumArr(b.den);
      const gain = typeof b.gain === 'number' && Number.isFinite(b.gain) ? b.gain : 1;
      if (zeros.length === 0 && poles.length === 0 && (num.length === 0 || den.length === 0)) {
        return { ok: false, error: 'Bode plot needs "poles"/"zeros" or "num"/"den" arrays' };
      }
      const wRange = Array.isArray(b.wRange) && b.wRange.length === 2 && b.wRange.every((n) => typeof n === 'number' && n > 0)
        ? b.wRange
        : [0.01, 1000];
      return { ok: true, spec: { mode: 'bode', title, subtitle, bode: { zeros, poles, num, den, gain, wRange } } };
    }

    const rawFns = Array.isArray(parsed.functions) ? parsed.functions : [];
    const functions = rawFns
      .map((f) => {
        if (typeof f === 'string') return { expr: f.trim(), label: f.trim(), color: '' };
        if (f && typeof f === 'object' && typeof (f.expr || f.fn || f.y) === 'string') {
          const expr = String(f.expr || f.fn || f.y).trim();
          return { expr, label: typeof f.label === 'string' && f.label.trim() ? f.label.trim() : expr, color: typeof f.color === 'string' ? f.color.trim() : '' };
        }
        return null;
      })
      .filter((f) => f && f.expr.length > 0);

    if (functions.length === 0) {
      return { ok: false, error: 'Plot JSON must include "functions" or "bode"' };
    }

    const params = Array.isArray(parsed.params)
      ? parsed.params
          .filter((p) => p && typeof p === 'object' && typeof p.name === 'string' && p.name.trim())
          .map((p) => {
            const number = (v, or) => (typeof v === 'number' && Number.isFinite(v) ? v : or);
            const value = number(p.value, 1);
            // Ends the wrong way round are swapped, and the range reaches the value.
            const ends = [number(p.min, Math.min(-10, value)), number(p.max, Math.max(10, value))];
            const min = Math.min(...ends, value);
            let max = Math.max(...ends, value);
            if (min === max) max = min + 1;
            return {
              name: p.name.trim(),
              label: typeof p.label === 'string' && p.label.trim() ? p.label.trim() : p.name.trim(),
              min,
              max,
              step: typeof p.step === 'number' && p.step > 0 && p.step < max - min ? p.step : Math.min(0.1, (max - min) / 100),
              value
            };
          })
      : [];

    // Two different numbers, in either order.
    const range = (r) => (Array.isArray(r) && r.length === 2 && r.every(Number.isFinite) && r[0] !== r[1] ? [Math.min(...r), Math.max(...r)] : null);
    const xRange = range(parsed.xRange) || [-6, 6];
    const yRange = range(parsed.yRange);
    const integral = range(parsed.integral);

    return {
      ok: true,
      spec: {
        mode: 'fn',
        title,
        subtitle,
        functions,
        params,
        xRange,
        yRange,
        derivative: Boolean(parsed.derivative),
        integral
      }
    };
  }

  function parseTraceSpec(codeText) {
    if (typeof codeText !== 'string' || codeText.trim().length === 0) {
      return { ok: false, error: 'Trace payload is empty' };
    }
    let parsed;
    try {
      parsed = readJson(codeText, 'trace');
    } catch (err) {
      return { ok: false, error: `Invalid trace JSON: ${err && err.message ? err.message : 'parse error'}` };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Trace JSON must be an object' };
    }
    if (!Array.isArray(parsed.steps) || parsed.steps.length === 0) {
      return { ok: false, error: 'Trace JSON must include a non-empty "steps" array' };
    }

    const code = Array.isArray(parsed.code)
      ? parsed.code.map(textOf)
      : typeof parsed.code === 'string'
        ? parsed.code.split(/\r?\n/)
        : [];

    // In a program null is a value; a list or an object is shown as it is written.
    const readable = (v) => (v === undefined || v === null ? 'null' : typeof v === 'object' ? JSON.stringify(v) : v);
    const cells = (list) => (Array.isArray(list) ? list.map(readable) : null);
    const steps = parsed.steps
      .filter((s) => s && typeof s === 'object')
      .map((s) => ({
        line: typeof s.line === 'number' && Number.isInteger(s.line) ? s.line : null,
        note: typeof (s.note || s.desc || s.message) === 'string' ? String(s.note || s.desc || s.message).trim() : '',
        array: cells(s.array),
        highlights: Array.isArray(s.highlights) ? s.highlights.filter(Number.isInteger) : [],
        pointers: s.pointers && typeof s.pointers === 'object' && !Array.isArray(s.pointers) ? s.pointers : null,
        vars: s.vars && typeof s.vars === 'object' && !Array.isArray(s.vars) ? Object.fromEntries(Object.entries(s.vars).map(([k, v]) => [k, readable(v)])) : null,
        stack: cells(s.stack),
        queue: cells(s.queue)
      }));

    if (steps.length === 0) {
      return { ok: false, error: 'Trace JSON has no valid step objects' };
    }

    return {
      ok: true,
      spec: {
        title: typeof (parsed.title || parsed.titolo) === 'string' ? String(parsed.title || parsed.titolo).trim() : 'Algorithm Trace',
        subtitle: typeof (parsed.subtitle || parsed.sottotitolo) === 'string' ? String(parsed.subtitle || parsed.sottotitolo).trim() : '',
        complexity: typeof parsed.complexity === 'string' ? parsed.complexity.trim() : '',
        code,
        steps
      }
    };
  }

  // {lat, lng} when both are real coordinates, else nothing.
  function placeOf(it) {
    const lat = Number(it.lat);
    const lng = Number(it.lng);
    const given = (v) => typeof v === 'number' || (typeof v === 'string' && v.trim() !== '');
    return given(it.lat) && given(it.lng) && Math.abs(lat) <= 85 && Math.abs(lng) <= 180 ? { lat, lng } : {};
  }

  const TRAVEL_TYPES = new Set(['transport', 'stay', 'food', 'sight', 'activity']);

  function parseTravelSpec(codeText) {
    if (typeof codeText !== 'string' || codeText.trim().length === 0) {
      return { ok: false, error: 'Travel payload is empty' };
    }
    let parsed;
    try {
      parsed = readJson(codeText, 'travel');
    } catch (err) {
      return {
        ok: false,
        error: `Invalid travel JSON: ${err && err.message ? err.message : 'parse error'}`
      };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Travel JSON must be an object' };
    }
    if (!Array.isArray(parsed.days) || parsed.days.length === 0) {
      return { ok: false, error: 'Travel JSON must include a non-empty "days" array' };
    }

    const days = parsed.days
      .filter((d) => d && typeof d === 'object')
      .map((d, idx) => {
        const rawItems = Array.isArray(d.items) ? d.items : [];
        const items = rawItems
          .map((it) => {
            if (typeof it === 'string' && it.trim()) {
              return { time: '', title: it.trim(), type: 'activity', location: '', cost: '', note: '' };
            }
            if (!it || typeof it !== 'object') return null;
            const title = typeof it.title === 'string' ? it.title.trim() : '';
            if (!title) return null;
            const rawType = typeof it.type === 'string' ? it.type.trim().toLowerCase() : 'activity';
            return {
              time: typeof it.time === 'string' ? it.time.trim() : '',
              title,
              type: TRAVEL_TYPES.has(rawType) ? rawType : 'activity',
              location: typeof it.location === 'string' ? it.location.trim() : '',
              cost: typeof it.cost === 'string' ? it.cost.trim() : '',
              note: typeof it.note === 'string' ? it.note.trim() : '',
              image: sanitizeImageUrl(it.image),
              photo: typeof it.photo === 'string' ? it.photo.trim().slice(0, 120) : '',
              ...placeOf(it)
            };
          })
          .filter(Boolean);
        return {
          day: typeof d.day === 'number' && Number.isFinite(d.day) ? d.day : idx + 1,
          title: typeof d.title === 'string' ? d.title.trim() : '',
          date: typeof d.date === 'string' ? d.date.trim() : '',
          items
        };
      })
      .filter((d) => d.items.length > 0 || d.title);

    if (days.length === 0) {
      return { ok: false, error: 'Travel JSON has no valid day entries' };
    }

    const checklist = Array.isArray(parsed.checklist)
      ? parsed.checklist.map((c) => String(c || '').trim()).filter(Boolean)
      : [];

    const image = sanitizeImageUrl(parsed.image);

    return {
      ok: true,
      spec: {
        title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : 'Travel Itinerary',
        destination: typeof parsed.destination === 'string' ? parsed.destination.trim() : '',
        duration: typeof parsed.duration === 'string' ? parsed.duration.trim() : `${days.length} ${days.length === 1 ? 'day' : 'days'}`,
        budget: typeof parsed.budget === 'string' ? parsed.budget.trim() : '',
        travelers: typeof parsed.travelers === 'string' ? parsed.travelers.trim() : '',
        image,
        days,
        checklist
      }
    };
  }

  function parseRecipeTimerSeconds(stepObj, text) {
    if (typeof stepObj.timerSec === 'number' && Number.isFinite(stepObj.timerSec) && stepObj.timerSec > 0) {
      return Math.round(stepObj.timerSec);
    }
    const m = String(text || '').match(/\b(\d{1,3})\s*(?:min(?:uti|utes?|s)?|m)\b/i);
    if (m) {
      const mins = Number(m[1]);
      if (mins >= 1 && mins <= 240) return mins * 60;
    }
    return null;
  }

  function parseRecipeSpec(codeText) {
    if (typeof codeText !== 'string' || codeText.trim().length === 0) {
      return { ok: false, error: 'Recipe payload is empty' };
    }
    let parsed;
    try {
      parsed = readJson(codeText, 'recipe');
    } catch (err) {
      return {
        ok: false,
        error: `Invalid recipe JSON: ${err && err.message ? err.message : 'parse error'}`
      };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Recipe JSON must be an object' };
    }
    if (!Array.isArray(parsed.ingredients) || parsed.ingredients.length === 0) {
      return { ok: false, error: 'Recipe JSON must include a non-empty "ingredients" array' };
    }
    if (!Array.isArray(parsed.steps) || parsed.steps.length === 0) {
      return { ok: false, error: 'Recipe JSON must include a non-empty "steps" array' };
    }

    const ingredients = parsed.ingredients
      .map((ing) => {
        if (typeof ing === 'string' && ing.trim()) {
          return { name: ing.trim(), amount: null, unit: '', note: '', raw: true };
        }
        if (!ing || typeof ing !== 'object') return null;
        const name = typeof ing.name === 'string' ? ing.name.trim() : '';
        if (!name) return null;
        const rawAmt = ing.amount;
        const amount = typeof rawAmt === 'number' && Number.isFinite(rawAmt)
          ? rawAmt
          : typeof rawAmt === 'string' && /^\s*\d+(?:[.,]\d+)?\s*$/.test(rawAmt)
            ? Number(rawAmt.replace(',', '.'))
            : null;
        return {
          name,
          amount,
          amountText: amount === null && typeof rawAmt === 'string' ? rawAmt.trim() : '',
          unit: typeof ing.unit === 'string' ? ing.unit.trim() : '',
          note: typeof ing.note === 'string' ? ing.note.trim() : '',
          raw: false
        };
      })
      .filter(Boolean);

    const steps = parsed.steps
      .map((s) => {
        if (typeof s === 'string' && s.trim()) {
          const text = s.trim();
          return { title: '', text, timerSec: parseRecipeTimerSeconds({}, text), note: '' };
        }
        if (!s || typeof s !== 'object') return null;
        const text = typeof s.text === 'string' ? s.text.trim() : '';
        if (!text) return null;
        return {
          title: typeof s.title === 'string' ? s.title.trim() : '',
          text,
          timerSec: parseRecipeTimerSeconds(s, text),
          note: typeof s.note === 'string' ? s.note.trim() : ''
        };
      })
      .filter(Boolean);

    if (ingredients.length === 0 || steps.length === 0) {
      return { ok: false, error: 'Recipe JSON requires at least one valid ingredient and step' };
    }

    const rawServings = Number(parsed.servings);
    const servings = Number.isFinite(rawServings) && rawServings > 0 && rawServings <= 100
      ? Math.round(rawServings)
      : 2;

    const image = sanitizeImageUrl(parsed.image);

    return {
      ok: true,
      spec: {
        title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : 'Recipe',
        subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.trim() : '',
        servings,
        prepTime: typeof parsed.prepTime === 'string' ? parsed.prepTime.trim() : '',
        cookTime: typeof parsed.cookTime === 'string' ? parsed.cookTime.trim() : '',
        totalTime: typeof parsed.totalTime === 'string' ? parsed.totalTime.trim() : '',
        difficulty: typeof parsed.difficulty === 'string' ? parsed.difficulty.trim() : '',
        image,
        ingredients,
        steps,
        tips: Array.isArray(parsed.tips) ? parsed.tips.map((t) => String(t || '').trim()).filter(Boolean) : []
      }
    };
  }

  const MAX_UI_CHARS = 300 * 1024;

  // Composable widgets: { title, state, computed, ui: [components] }. Components and expressions are
  // read by templates/ui.js, which skips what it doesn't know instead of failing.
  // What can already be drawn of a `ui` block that Gemini is still writing: the JSON up to the last
  // finished component, with its brackets closed. Null until there is one.
  function partialUiCode(text) {
    const src = String(text || '');
    const start = src.indexOf('{');
    if (start === -1) return null;
    const open = []; // {end, at, key}: brackets not closed yet, where they start, under which key
    let key = '';
    let last = '';
    let cut = -1;
    let stack = null;
    // A list of components may be cut anywhere between two of them; anything else must be whole.
    const holdsParts = () => open.every((b, i) => b.end === ']' ? /^(?:ui|items|children|content|tabs|steps)$/.test(b.key) : i === 0 || open[i - 1].end === ']') &&
      open.some((b) => b.key === 'ui');
    for (let i = start; i < src.length; i += 1) {
      const c = src[i];
      if (c === '"') {
        let j = i + 1;
        while (j < src.length && src[j] !== '"') j += src[j] === '\\' ? 2 : 1;
        if (j >= src.length) break;
        last = src.slice(i + 1, j);
        i = j;
      } else if (c === ':') key = last;
      else if (c === '{' || c === '[') {
        open.push({ end: c === '{' ? '}' : ']', key });
        key = '';
      } else if (c === '}' || c === ']') {
        if (!open.length || open.pop().end !== c) return null;
        if (!open.length) return src.slice(start, i + 1);
      } else continue;
      // Just after a component (or a line of text) in a list.
      if ((c === '}' || c === '"') && open.length && open[open.length - 1].end === ']' && holdsParts()) {
        cut = i + 1;
        stack = open.map((b) => b.end);
      }
    }
    return cut === -1 ? null : src.slice(start, cut) + stack.reverse().join('');
  }

  function parseUiSpec(codeText) {
    if (typeof codeText !== 'string' || codeText.trim().length === 0) {
      return { ok: false, error: 'UI payload is empty' };
    }
    if (codeText.length > MAX_UI_CHARS) return { ok: false, error: 'UI payload is too large' };
    let parsed;
    try {
      parsed = readJson(codeText, 'ui');
    } catch (err) {
      return { ok: false, error: `Invalid ui JSON: ${err && err.message ? err.message : 'parse error'}` };
    }
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.ui) || parsed.ui.length === 0) {
      return { ok: false, error: 'UI JSON must include a non-empty "ui" list of components' };
    }
    const plain = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    return {
      ok: true,
      spec: {
        title: typeof parsed.title === 'string' ? parsed.title.trim() : '',
        subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.trim() : '',
        state: plain(parsed.state),
        computed: plain(parsed.computed),
        ui: parsed.ui.filter((c) => typeof c === 'string' || (c && typeof c === 'object'))
      }
    };
  }

  function looksLikeStreamingInteractiveBlock(languageLabel, codeText) {
    const lang = typeof languageLabel === 'string' ? languageLabel.trim().toLowerCase() : '';
    const code = typeof codeText === 'string' ? codeText : '';
    const trimmed = code.trim();
    if (trimmed.length < 8) return null;

    const first5Lines = trimmed.split(/\r?\n/).slice(0, 5).join('\n');
    const startsLikeJson = /^[[{]/.test(trimmed);
    if (!startsLikeJson && (/<!--\s*gemini-ui\s*-->/i.test(first5Lines) || /<!doctype\s+html/i.test(first5Lines))) {
      return 'html';
    }
    if (lang === 'html') return null;
    if (/^<svg[\s>]/i.test(trimmed)) return 'svg';
    if (MERMAID_START_RE.test(trimmed)) return isMermaidChart(trimmed) ? 'chart' : 'mermaid';
    if (GENERIC_CODE_LANGS.has(lang) && looksLikeMarkdownTableStart(trimmed)) return 'table';

    const head = trimmed.slice(0, 2000);
    if (/^\s*[[{]/.test(head) && (lang === 'ui' || /^\s*\{[\s\S]*"ui"\s*:\s*[[{]/.test(head))) return 'ui';
    if (/^\s*\{[\s\S]*"(tables|tabelle|entities|entita)"\s*:/i.test(head)) return 'schema';
    if (/^\s*\{[\s\S]*"(functions|bode)"\s*:/i.test(head)) return 'plot';
    if (/^\s*\{[\s\S]*"(pointers|stack|queue|complexity)"\s*:/i.test(head)) return 'trace';
    if (/^\s*\{[\s\S]*"(ingredients|ingredienti)"\s*:/i.test(head)) return 'recipe';
    if (/^\s*\{[\s\S]*"(days|giorni|destination|destinazione)"\s*:/i.test(head)) return 'travel';
    if (/^\s*\{[\s\S]*"(nodes|nodi|edges|links|collegamenti)"\s*:/i.test(head)) return 'graph';
    if (/^\s*\{[\s\S]*"(steps|passi)"\s*:/i.test(head)) return 'flow';
    if (/^\s*\{[\s\S]*"(kpis|bars)"\s*:/i.test(head)) return 'metrics';
    if (/^\s*\{[\s\S]*"(datasets|series)"\s*:/i.test(head)) return 'chart';
    if (/^\s*\{[\s\S]*"(columns|headers|colonne|rows|righe)"\s*:/i.test(head)) return 'table';
    if (/^\s*(?:\{|\[)[\s\S]*"(questions|domande|domanda|options|scelte|answers|risposta)"\s*:/i.test(head)) return 'quiz';
    if (/^\s*(?:\[\s*\{|\{[\s\S]*"cards"\s*:[\s\S]*\{)[\s\S]*"(front|term|termine|definizione|q)"\s*:/i.test(head)) return 'flashcards';
    if (/^#\s+\S+/.test(trimmed) && /^##\s+\S+/m.test(trimmed)) return 'markmap';
    return null;
  }

  // A message that already says how to answer: written by the user, the Insert menu or the notebook.
  const EXPLICIT_REQUEST_RE = /@inline-ui\b|<!--\s*gemini-ui\s*-->|do not (?:generate an image|open canvas)/i;

  /**
   * What Auto-UI appends to a message, or null. It is a plain switch: on means every message.
   * `tools` are the icon names of the Gemini tools selected in the composer: Search only finds
   * facts, while the others (Canvas, Create image...) decide the form of the answer themselves.
   */
  function resolveAutoPromptDirective(userText, settings, tools) {
    const text = typeof userText === 'string' ? userText.trim() : '';
    if (!(settings || DEFAULT_SETTINGS).autoUiPrompt || !text || EXPLICIT_REQUEST_RE.test(text)) return null;
    return (tools || []).every((tool) => tool === 'search') ? SKILL_MENTION : null;
  }

  const KIT_TITLE_RE = /giu\.app\(\s*\{\s*title\s*:\s*(?:'([^'\n]*)'|"([^"\n]*)")/;
  const TITLE_PARSERS = {
    chart: parseChartSpec, graph: parseGraphSpec, table: parseTableSpec, flow: parseFlowSpec, metrics: parseMetricsSpec,
    quiz: parseQuizSpec, schema: parseSchemaSpec, plot: parsePlotSpec, trace: parseTraceSpec, travel: parseTravelSpec, recipe: parseRecipeSpec, ui: parseUiSpec
  };

  /**
   * The title a widget gets in its toolbar. `text` is '' when it has none; `math` is true when the
   * title has a formula, which only the widget itself can draw; `ownTitle` is true when the widget
   * draws this title too, so it can be hidden there.
   */
  function widgetTitle(format, code) {
    let raw = '';
    const src = String(code || '');
    if (TITLE_PARSERS[format]) {
      const res = TITLE_PARSERS[format](src);
      raw = res.ok && res.spec && typeof res.spec.title === 'string' ? res.spec.title : '';
    } else if (format === 'mermaid') {
      const m = /^\s*gantt\b/im.test(src) && src.match(/^[ \t]*title[ \t]+(.+)$/m);
      raw = m ? m[1] : '';
    } else if (format === 'html') {
      const m = src.match(KIT_TITLE_RE) || src.match(/<title[^>]*>([^<]*)<\/title>/i);
      raw = m ? m[1] || m[2] || '' : '';
      if (/^(?:document|untitled|page|title)$/i.test(raw.trim())) raw = '';
    }
    const text = raw.replace(/\s+/g, ' ').trim().slice(0, 120);
    // The toolbar shows plain text only, so a title with a formula (TeX or x_s) stays in the widget.
    const math = /\$[^$]+\$|\\[a-z]+|(?<![\p{L}\p{N}_])\p{L}(?:_[\p{L}\p{N}{]|\^[\p{L}\p{N}{(+-])/iu.test(text);
    return { text: math ? '' : text, math, ownTitle: !math && (format !== 'html' || KIT_TITLE_RE.test(src)) };
  }

  /** A `ui` block with nothing to press or change: a small picture inside an explanation. */
  function isFigure(format, code) {
    return format === 'ui' && !/["']?\b(?:bind|do|state|tabs|route|markers|detail|copy)["']?\s*:/.test(String(code || '')) &&
      !/["'](?:slider|input|textarea|select|segmented|stepper|counter|quantity|numberstepper|toggle|date|form|button|flip|timer|chess|checklist|checks|todos?|todolist|tasks|tasklist|cookingtimeline|explore|explorer|exploded|explodedview|anatomy|partsexplorer|more|popover|video|html)["']/i.test(String(code || ''));
  }

  // ---------- CSV export ----------
  // Built by the content script from the widget's source (the sandboxed frame can't
  // download files). Returns { filename, csv } or null when the format has no table data.

  function csvCell(value) {
    let s = value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
    // Spreadsheet formula injection: a cell from LLM output must not start a formula.
    if (/^[=+@\t\r]/.test(s) || /^-[^\d.\s]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function toCsv(rows) {
    // BOM so Excel reads UTF-8 (accents, symbols) correctly.
    return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }

  function buildCsvExport(format, code) {
    if (format === 'table') {
      const res = parseTableSpec(code);
      if (!res.ok) return null;
      return { filename: 'gemini-table.csv', csv: toCsv([res.spec.columns].concat(res.spec.rows)) };
    }
    if (format === 'chart') {
      const res = parseChartSpec(code);
      if (!res.ok) return null;
      const { labels, datasets, type } = res.spec;
      if (type === 'scatter') {
        const rows = [['Series', 'x', 'y']];
        datasets.forEach((ds) => ds.data.forEach((p) => {
          rows.push(p && typeof p === 'object' ? [ds.label, p.x, p.y] : [ds.label, '', p]);
        }));
        return { filename: 'gemini-chart.csv', csv: toCsv(rows) };
      }
      const length = Math.max(labels.length, ...datasets.map((ds) => ds.data.length));
      const rows = [['Label'].concat(datasets.map((ds) => ds.label))];
      for (let i = 0; i < length; i += 1) {
        rows.push([labels[i] !== undefined ? labels[i] : String(i + 1)].concat(datasets.map((ds) => ds.data[i])));
      }
      return { filename: 'gemini-chart.csv', csv: toCsv(rows) };
    }
    if (format === 'flashcards') {
      const res = parseFlashcards(code);
      if (!res.ok) return null;
      const rows = [['Front', 'Back', 'Tag']].concat(res.cards.map((c) => [c.front || '', c.back || '', c.tag || '']));
      return { filename: 'gemini-flashcards-anki.csv', csv: toCsv(rows) };
    }
    return null;
  }

  return {
    CHANNEL,
    MESSAGE_TYPES,
    SUPPORTED_FORMATS,
    planDetailPrompt,
    CHART_TYPES,
    GRAPH_LAYOUTS,
    MIN_HEIGHT,
    MAX_HEIGHT,
    DEFAULT_SETTINGS,
    FONT_PRESETS,
    COLOR_PALETTES,
    KIT_CALL_RE,
    SKILL_MENTION,
    widgetTitle,
    isFigure,
    SAVED_INFO_PROMPT,
    isAllowedHostOrigin,
    clampHeight,
    createMessage,
    validateMessage,
    classifyCodeBlock,
    splitRunOnFences,
    parseFlashcards,
    parseChartSpec,
    parseGraphSpec,
    parseTableSpec,
    parseMarkdownTable,
    parseFlowSpec,
    parseMetricsSpec,
    parseQuizSpec,
    parseSchemaSpec,
    parsePlotSpec,
    parseTraceSpec,
    parseTravelSpec,
    parseRecipeSpec,
    parseUiSpec,
    partialUiCode,
    LOOKUP_FORMATS,
    mayLookUp,
    validLookup,
    looksLikeStreamingInteractiveBlock,
    isMermaidChart,
    buildCsvExport,
    resolveAutoPromptDirective
  };
});
