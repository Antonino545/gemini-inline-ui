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
    // Widget -> page: persist this widget's progress (quiz score, flashcard marks).
    STATE_SAVE: 'STATE_SAVE',
    // Page -> widget: render the current widget to a PNG; widget answers with EXPORT_RESULT.
    EXPORT_PNG: 'EXPORT_PNG',
    EXPORT_RESULT: 'EXPORT_RESULT',
    // Page -> sandbox: send back the rendered widget as a standalone HTML document.
    EXPORT_HTML: 'EXPORT_HTML',
    EXPORT_HTML_RESULT: 'EXPORT_HTML_RESULT'
  });

  const MAX_EXPORT_HTML_CHARS = 8 * 1024 * 1024;

  const MAX_STATE_BYTES = 64 * 1024;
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
    'recipe'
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

  const MIN_HEIGHT = 120;
  const MAX_HEIGHT = 2400;

  const DEFAULT_SETTINGS = Object.freeze({
    autoRender: true,
    autoRenderMermaid: true,
    widerChat: false,
    showPromptChips: true,
    autoUiPrompt: true,
    // 'auto' follows Gemini's own light/dark mode; 'dark' / 'light' force one.
    theme: 'auto'
  });

  const SKILL_MENTION = '@inline-ui Do NOT generate an image or open Canvas.';
  const SKILL_MENTION_WITH_PHOTO = '@inline-ui Do NOT open Canvas; you may generate 1 photo of the dish or destination alongside the widget.';

  const SAVED_INFO_PROMPT =
    'NEVER generate images for charts, diagrams, or visual explanations, and NEVER use Canvas. For any topic (business, finance, planning, travel, cooking, architecture, comparisons, workflows, or technical/study), combine compact specialized code blocks inline inside each section: `metrics` ({"kpis":[{"label","value","sub"}],"bars":[{"label","value","max","color"}]}), `chart` ({"type":"pie|bar|line|area|doughnut|radar|scatter","title","labels":[],"datasets":[{"label","data":[]}]}), `plot` ({"title","functions":[{"expr":"sin(a*x)","label":"f(x)"}],"params":[{"name":"a","min":1,"max":5,"value":2}],"xRange":[-6,6],"derivative":true} or {"bode":{"zeros":[],"poles":[-1,-10],"gain":10}}), `trace` ({"title","complexity":"O(n)","code":["..."],"steps":[{"line":0,"array":[3,1,2],"pointers":{"i":0},"vars":{"x":3},"note":"..."}]}), `table` ({"title","columns":[],"rows":[[]]}), `flow` ({"title","steps":["...",{"loop":"...","items":["..."]}]}), `travel` ({"title","destination","duration","budget","days":[{"day":1,"title","items":[{"time","title","type":"transport|stay|food|sight|activity","location","cost","note"}]}],"checklist":[]}), `recipe` ({"title","servings":4,"prepTime","cookTime","difficulty","ingredients":[{"name","amount":200,"unit":"g"}],"steps":[{"text","timerSec":480}],"tips":[]}), `schema`, `graph`, `mermaid`, `markmap`, `flashcards`, or `html` starting with <!-- gemini-ui --> (dark #0d0d12) for custom interactive calculators or simulators.';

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
        if (
          data.savedState !== undefined &&
          data.savedState !== null &&
          (!isPlainObject(data.savedState) || !jsonSizeOk(data.savedState, MAX_STATE_BYTES))
        ) {
          return { ok: false, error: 'savedState must be a small plain object' };
        }
        return { ok: true, value: data };

      case MESSAGE_TYPES.STATE_SAVE:
        if (!isPlainObject(data.state) || !jsonSizeOk(data.state, MAX_STATE_BYTES)) {
          return { ok: false, error: 'state must be a plain object under 64 KB' };
        }
        return { ok: true, value: data };

      case MESSAGE_TYPES.EXPORT_PNG:
      case MESSAGE_TYPES.EXPORT_HTML:
        return { ok: true, value: data };

      case MESSAGE_TYPES.EXPORT_HTML_RESULT:
        if (typeof data.html !== 'string' || data.html.length === 0 || data.html.length > MAX_EXPORT_HTML_CHARS) {
          return { ok: false, error: 'Exported HTML must be a non-empty string under 8 MB' };
        }
        return { ok: true, value: data };

      case MESSAGE_TYPES.EXPORT_RESULT:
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

  // First keyword of every Mermaid diagram type.
  const MERMAID_START_RE =
    /^(?:%%[^\n]*\n\s*)*(?:graph\s+(?:TB|TD|BT|RL|LR)|flowchart\s+(?:TB|TD|BT|RL|LR)|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie(?:\s+title)?|journey|gitGraph|timeline|quadrantChart|requirementDiagram|C4Context|sankey-beta|xychart-beta|block-beta)\b/;

  function stripMarkdownInline(cell) {
    return cell
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/__(.+?)__/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*(.+?)\*/g, '$1')
      .trim();
  }

  // Parses a GitHub-style pipe table ("| a | b |" header, "|---|---|" separator, rows).
  // Returns { columns, rows } or null when the text is not a table.
  function parseMarkdownTable(text) {
    const lines = String(text || '').trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 3 || !lines.every((l) => l.startsWith('|'))) {
      return null;
    }
    const split = (line) => line.replace(/^\|/, '').replace(/\|$/, '').split('|').map(stripMarkdownInline);
    if (!/^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/.test(lines[1])) {
      return null;
    }
    const columns = split(lines[0]);
    if (columns.length < 2) {
      return null;
    }
    const rows = lines.slice(2).map(split);
    return rows.length > 0 ? { columns, rows } : null;
  }

  function classifyCodeBlock(languageLabel, codeText, settings) {
    const cfg = Object.assign({}, DEFAULT_SETTINGS, settings || {});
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
      if (hasSentinel || hasDoctype) {
        return {
          format: 'html',
          mode: cfg.autoRender ? 'auto-render' : 'manual-button'
        };
      }
      return {
        format: 'html',
        mode: 'manual-button'
      };
    }

    if (lang === 'svg') {
      return {
        format: 'svg',
        mode: 'manual-button'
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

    if (lang === 'recipe' || lang === 'ricetta') {
      return {
        format: 'recipe',
        mode: cfg.autoRender ? 'auto-render' : 'manual-button'
      };
    }

    if (lang === 'code' || lang === 'json' || lang === 'markdown' || lang === 'md' || lang === '' || lang === 'text' || lang === 'plaintext') {
      const trimmed = code.trim();
      if (/<!--\s*gemini-ui\s*-->/i.test(first5Lines) || /<!doctype\s+html/i.test(first5Lines)) {
        return {
          format: 'html',
          mode: cfg.autoRender ? 'auto-render' : 'manual-button'
        };
      }
      // Gemini often labels Mermaid as a plain "Code snippet".
      if (MERMAID_START_RE.test(trimmed)) {
        return {
          format: 'mermaid',
          mode: cfg.autoRender && cfg.autoRenderMermaid ? 'auto-render' : 'manual-button'
        };
      }
      // ...and puts Markdown pipe tables inside code blocks.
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
      // Near-JSON with Gemini's own key names (question/choices, term/definition, series...).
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
      parsed = readJson(codeText, 'chart');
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

    const columns = parsed.columns.map((c) => String(c));
    const rows = parsed.rows.map((r) =>
      Array.isArray(r) ? r.map((cell) => (cell === null || cell === undefined ? '' : String(cell))) : []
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
        steps.push({
          kind: 'loop',
          loop: typeof s.loop === 'string' && s.loop.trim() ? s.loop.trim() : 'Loop',
          items: s.items.map((it) => String(it).trim()).filter(Boolean)
        });
      } else if (s && typeof s === 'object' && typeof s.title === 'string' && s.title.trim()) {
        const items = Array.isArray(s.items)
          ? s.items.map((it) => String(it).trim()).filter(Boolean)
          : [];
        if (items.length > 0) {
          steps.push({
            kind: 'group',
            title: s.title.trim(),
            desc: typeof s.desc === 'string' ? s.desc.trim() : '',
            items
          });
        } else {
          steps.push({
            kind: 'step',
            title: s.title.trim(),
            desc: typeof s.desc === 'string' ? s.desc.trim() : ''
          });
        }
      } else {
        return { ok: false, error: `Invalid flow step at index ${i}` };
      }
    }

    return {
      ok: true,
      spec: {
        title: typeof parsed.title === 'string' ? parsed.title.trim() : '',
        subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.trim() : '',
        steps
      }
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
            sub: typeof k.sub === 'string' ? k.sub : ''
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
      const name = String(t.name || t.nome || t.label || t.title || t.id || '').trim();
      const id = String(t.id || name).trim();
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
          name: String((f && (f.name || f.nome || f.id)) || '').trim(),
          key: String((f && (f.key || f.chiave || f.type)) || '').trim().toUpperCase()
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
            from: String(l.from || l.da || l.source || '').trim(),
            to: String(l.to || l.a || l.target || '').trim(),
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
          .map((p) => ({
            name: p.name.trim(),
            label: typeof p.label === 'string' && p.label.trim() ? p.label.trim() : p.name.trim(),
            min: typeof p.min === 'number' && Number.isFinite(p.min) ? p.min : -10,
            max: typeof p.max === 'number' && Number.isFinite(p.max) ? p.max : 10,
            step: typeof p.step === 'number' && p.step > 0 ? p.step : 0.1,
            value: typeof p.value === 'number' && Number.isFinite(p.value) ? p.value : 1
          }))
      : [];

    const xRange = Array.isArray(parsed.xRange) && parsed.xRange.length === 2 && parsed.xRange.every(Number.isFinite) && parsed.xRange[0] < parsed.xRange[1]
      ? parsed.xRange
      : [-6, 6];
    const yRange = Array.isArray(parsed.yRange) && parsed.yRange.length === 2 && parsed.yRange.every(Number.isFinite) && parsed.yRange[0] < parsed.yRange[1]
      ? parsed.yRange
      : null;
    const integral = Array.isArray(parsed.integral) && parsed.integral.length === 2 && parsed.integral.every(Number.isFinite) && parsed.integral[0] < parsed.integral[1]
      ? parsed.integral
      : null;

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
      ? parsed.code.map((l) => String(l))
      : typeof parsed.code === 'string'
        ? parsed.code.split(/\r?\n/)
        : [];

    const steps = parsed.steps
      .filter((s) => s && typeof s === 'object')
      .map((s) => ({
        line: typeof s.line === 'number' && Number.isInteger(s.line) ? s.line : null,
        note: typeof (s.note || s.desc || s.message) === 'string' ? String(s.note || s.desc || s.message).trim() : '',
        array: Array.isArray(s.array) ? s.array : null,
        highlights: Array.isArray(s.highlights) ? s.highlights.filter(Number.isInteger) : [],
        pointers: s.pointers && typeof s.pointers === 'object' && !Array.isArray(s.pointers) ? s.pointers : null,
        vars: s.vars && typeof s.vars === 'object' && !Array.isArray(s.vars) ? s.vars : null,
        stack: Array.isArray(s.stack) ? s.stack : null,
        queue: Array.isArray(s.queue) ? s.queue : null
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

  const TRAVEL_TYPES = new Set(['transport', 'stay', 'food', 'sight', 'activity']);

  function sanitizeImageUrl(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (trimmed.startsWith('data:image/') || /^https:\/\/[^\s"'<>]+$/i.test(trimmed)) {
      return trimmed;
    }
    return '';
  }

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
              image: sanitizeImageUrl(it.image)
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
        duration: typeof parsed.duration === 'string' ? parsed.duration.trim() : `${days.length} days`,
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

  function looksLikeStreamingInteractiveBlock(languageLabel, codeText) {
    const lang = typeof languageLabel === 'string' ? languageLabel.trim().toLowerCase() : '';
    if (
      lang !== 'code' &&
      lang !== 'json' &&
      lang !== 'markdown' &&
      lang !== 'md' &&
      lang !== 'svg' &&
      lang !== 'html' &&
      lang !== '' &&
      lang !== 'text' &&
      lang !== 'plaintext'
    ) {
      return null;
    }
    const code = typeof codeText === 'string' ? codeText : '';
    const trimmed = code.trim();
    if (trimmed.length < 8) return null;

    if (/<!--\s*gemini-ui\s*-->/i.test(trimmed) || /<!doctype\s+html/i.test(trimmed)) return 'html';
    if (lang === 'html') return null;
    if (/^<svg[\s>]/i.test(trimmed)) return 'svg';
    if (MERMAID_START_RE.test(trimmed)) return 'mermaid';
    if (/^\s*\|.+\|\r?\n\s*\|[\s:|-]+\|/m.test(trimmed)) return 'table';

    const head = trimmed.slice(0, 2000);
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

  // Math/Bode plotter & Algorithm trace
  const PLOT_RE = /\b(bode|pole-?zero|poli e zeri|funzione|function plot|derivative|derivata|integrale|integral|plot\s+f\(|grafico della funzione|curva di)\b/i;
  const TRACE_RE = /\b(trace|traccia|dry run|step-by-step execution|esecuzione passo|algoritmo passo|quicksort|mergesort|binary search|ricerca binaria|dijkstra|bfs|dfs|dynamic programming)\b/i;
  const DIAGRAM_RE = /\b(schemes?|schematic|schemat\w*|diagrams?|diagramm\w*|architecture|architettura|workflow|flowchart|flow chart|blueprint|dependency|dependencies|dipendenz\w*)\b/i;
  const GANTT_RE = /\b(gh?antt?(\s*charts?)?|gh?an\s*charts?|timeline|piano di progetto|cronoprogramma|cronologia|roadmap|milestones?|tempistiche|sprint|pianificazion\w*|schedule|scheduling)\b/i;
  // "visual stuff", "visualizza", "make me understand"…
  const VISUAL_RE = /\b(visual\w*|visiv\w*|grafica|illustra\w*|infographic\w*|infografica|make me understand|farmi capire|fammi capire|mostrami|show me|rappresenta\w*|render\w*)\b/i;
  // "how it works", "how work the …", "how X works"
  const HOW_WORKS_RE = /\bhow\b[^.?!\n]{0,40}\bwork(s|ing)?\b/i;
  const DATA_CONTEXT_RE = /\b(gtfs|database|db|sql|tables?|tabell\w*|files?|csv|dataset|data model|fields?|campi|keys?|chiav\w*|feed|json|api)\b/i;

  // Chart-like: "grafico", "chart", "graph", "plot", "andamento", "trend", "statistics", "statistiche"
  const CHART_RE = /\b(grafico|grafici|chart|charts?|andamento|torta|pie|plot|curva|bode|istogramma|histogram|bar chart|line chart|scatter|trend|statistics|statistiche|dati numerici|numeric data|percentuale|percentuali|percentage|distribuzion\w*|distribution)\b/i;
  // Table/compare: "tabella", "confronta", "compare", "vs", "differences", "pros and cons", "pro e contro"
  const TABLE_RE = /\b(tabella|tabelle|confronta|confronto|differenz\w*|compare|comparison|table|vs\.?|versus|pro e contro|pros and cons|lato a lato|side by side|breakdown|riepilogo|summary table)\b/i;
  // Metrics/KPI: "kpi", "metriche", "metrics", "punteggi", "score", "dashboard", "obiettivi"
  const METRICS_RE = /\b(kpi|metriche|metrics|punteggi|score|scores|dashboard|obiettivi|goals?|targets?|progress|performance|indicatori)\b/i;
  // Flow/pipeline: explicit step-by-step procedures, instructions, sequences
  const FLOW_RE = /\b(steps?|passi|procedura|procedure|step-by-step|istruzioni|instructions|sequenza|sequence|walk(?: |-)?me through)\b/i;
  const TRAVEL_RE = /\b(travel|trip|itinerary|itinerario|viaggio|vacanza|vacation|day-by-day|giorno per giorno)\b/i;
  const RECIPE_RE = /\b(recipe|ricetta|ricette|ingredients|ingredienti|cook|cooking|cucina|cucinare|piatto)\b/i;
  // Explain/visual: "spiega", "explain", "how does", "come funziona", "passo passo", "fammi vedere"
  const EXPLAIN_RE = /\b(spiega|spiegami|come funziona|passo passo|flusso|processo|ciclo|explain|how does|how do|pipeline|teorema|theorem|fammi vedere|show how|step by step|step-by-step|walk(?: |-)?me through|dimostrami|demonstrate)\b/i;

  function detectIntentDirective(userText) {
    if (typeof userText !== 'string') {
      return null;
    }
    const text = userText.trim();
    if (text.length < 4) {
      return null;
    }
    if (
      /do not generate an image/i.test(text) ||
      /<!--\s*gemini-ui\s*-->/i.test(text) ||
      text.includes('```')
    ) {
      return null;
    }

    const lower = text.toLowerCase();

    // A Jupyter notebook was uploaded the normal way (not via the Notebook chip, whose text
    // already carries "Do NOT generate an image" and is skipped above). Plain "notebook"
    // alone is not enough: on Gemini Notebooks pages it means the notebook of sources.
    if (
      /\b(ipynb|jupyter|colab)\b/i.test(lower) ||
      (/\bnotebook\b/i.test(lower) && /\b(python|pandas|dataframe|data analysis|analisi dati|celle|cells|plot|matplotlib)\b/i.test(lower))
    ) {
      return 'Do NOT generate an image. This is a data-analysis notebook: start with a `flow` code block of the pipeline, explain each plot and key output table in plain language (use a compact `table` or `chart` JSON block when it helps), and flag questionable steps.';
    }

    // Leave quiz requests untouched so Gemini uses its built-in interactive Quiz UI.
    if (/\b(quiz|verifica|testami|domande a risposta|exam|test me|question me|esercitami|esercitazione|mettimi alla prova)\b/i.test(lower)) {
      return null;
    }

    if (/\b(flashcard|flashcards|flash card|flash cards|ripassa|ripasso|memorizza|memorizzare|study cards?|schede di studio)\b/i.test(lower)) {
      return 'Do NOT generate an image. Output a `flashcards` JSON array: [{"front":"...","back":"...","tag":"..."}].';
    }
    if (/\b(mappa mentale|mind map|mindmap|mind-map|concept map|mappa concettuale)\b/i.test(lower)) {
      return 'Do NOT generate an image. Output a `markmap` code block with a hierarchical Markdown list.';
    }
    if (/\b(connection|connections|connected|link|links|colleg\w*|relazion\w*|er diagram|erd|foreign key|chiave esterna|pk|fk|schema|struttura|entity|entit\w*|table structure|struttura tabelle|data model|modello dati)\b/i.test(lower)) {
      return 'Do NOT generate an image. Output a compact `schema` JSON block showing all files/tables and their PK/FK connections: {"title":"...","focus":"...","tables":[{"id":"...","name":"...","tag":"REQ|OPT","fields":[{"name":"...","key":"PK|FK"}]}],"links":[{"from":"table.field","to":"table.field","label":"..."}]}.';
    }
    // Schedules and plans, including common misspellings ("ghant", "gant chart").
    if (GANTT_RE.test(lower)) {
      return 'Do NOT generate an image. Output a `mermaid` code block with a `gantt` chart (dateFormat YYYY-MM-DD, one section per phase, tasks with start date and duration or end date, milestones marked) inline in this chat (NOT in Canvas), then summarize the key dates and dependencies.';
    }

    if (PLOT_RE.test(lower)) {
      return 'Do NOT generate an image. Output a compact `plot` JSON block inline: {"title":"...","functions":[{"expr":"sin(a*x)*exp(-b*x)","label":"f(x)"}],"params":[{"name":"a","min":0.5,"max":5,"value":2}],"xRange":[-6,6],"derivative":true} (or {"title":"Bode Plot","bode":{"zeros":[],"poles":[-1,-10],"gain":10}} for Bode magnitude/phase).';
    }
    if (TRACE_RE.test(lower)) {
      return 'Do NOT generate an image. Output a compact `trace` JSON block inline: {"title":"...","complexity":"O(n log n) time · O(1) space","code":["line 0","line 1"],"steps":[{"line":0,"array":[3,1,2],"pointers":{"i":0},"vars":{"x":3},"note":"..."}]}.';
    }
    if (RECIPE_RE.test(lower)) {
      return 'Do NOT open Canvas. Output a compact `recipe` JSON block inline (you may also generate 1 photo of the dish alongside it): {"title":"...","servings":4,"prepTime":"10 min","cookTime":"15 min","difficulty":"Medium","ingredients":[{"name":"...","amount":200,"unit":"g"}],"steps":[{"text":"...","timerSec":480}],"tips":["..."]}.';
    }
    if (TRAVEL_RE.test(lower)) {
      return 'Do NOT open Canvas. Output a compact `travel` JSON block inline (you may also generate 1 photo of the destination alongside it): {"title":"...","destination":"...","duration":"5 days","budget":"...","days":[{"day":1,"title":"...","items":[{"time":"09:00","title":"...","type":"transport|stay|food|sight|activity","location":"...","cost":"...","note":"..."}]}],"checklist":["..."]}.';
    }
    // "scheme/diagram of how X works" (English and Italian variants not covered above).
    if (DIAGRAM_RE.test(lower)) {
      if (DATA_CONTEXT_RE.test(lower)) {
        return 'Do NOT generate an image. Output a compact `schema` JSON block showing all files/tables and their PK/FK connections: {"title":"...","focus":"...","tables":[{"id":"...","name":"...","tag":"REQ|OPT","fields":[{"name":"...","key":"PK|FK"}]}],"links":[{"from":"table.field","to":"table.field","label":"..."}]}, then a `mermaid` flowchart (flowchart LR) of how the parts work together, both inline in this chat (NOT in Canvas or a separate document), then explain both briefly.';
      }
      return 'Do NOT generate an image. Output a `mermaid` flowchart (flowchart TD or LR, short node labels, subgraphs for the main stages) showing how it works, inline in this chat (NOT in Canvas or a separate document), then explain each step briefly.';
    }
    if (CHART_RE.test(lower)) {
      return 'Do NOT generate an image. Output a compact `chart` JSON block inline: {"type":"pie|bar|line|area","title":"...","labels":[...],"datasets":[{"label":"...","data":[...]}]}.';
    }
    if (TABLE_RE.test(lower)) {
      return 'Do NOT generate an image. Output a compact `table` JSON block: {"title":"...","columns":[...],"rows":[[...]]}.';
    }
    if (METRICS_RE.test(lower)) {
      return 'Do NOT generate an image. Output a compact `metrics` JSON block: {"kpis":[{"label":"...","value":"...","sub":"..."}],"bars":[{"label":"...","value":0.95,"max":1}]}.';
    }
    if (FLOW_RE.test(lower)) {
      return 'Do NOT generate an image. Output a compact `flow` JSON block inline: {"title":"...","steps":["...","..."]} — use nested {"loop":"...","items":["..."]} for repeated steps.';
    }
    if (
      EXPLAIN_RE.test(lower) ||
      VISUAL_RE.test(lower) ||
      HOW_WORKS_RE.test(lower)
    ) {
      return 'Do NOT generate an image. Structure the explanation in sections and combine compact specialized blocks inline in this chat (NOT in Canvas): use `metrics`, `chart`, `table`, `flow`, or `mermaid` for KPIs/charts/diagrams, and use an `html` code block starting with <!-- gemini-ui --> (dark #0d0d12 background, #16161f cards, interactive Canvas/SVG visual or slider simulator, no alert/localStorage) for custom interactive controls.';
    }

    return null;
  }

  function resolveAutoPromptDirective(userText, settings) {
    const cfg = settings || DEFAULT_SETTINGS;
    if (!cfg.autoUiPrompt || typeof userText !== 'string') {
      return null;
    }
    const trimmed = userText.trim();
    if (
      trimmed.length < 15 ||
      trimmed.split(/\s+/).length < 3 ||
      /@inline-ui\b/i.test(trimmed) ||
      /\b(quiz|verifica|testami|domande a risposta|exam|test me|question me|esercitami|esercitazione|mettimi alla prova)\b/i.test(trimmed) ||
      /do not generate an image/i.test(trimmed) ||
      /<!--\s*gemini-ui\s*-->/i.test(trimmed) ||
      trimmed.includes('```')
    ) {
      return null;
    }
    if (RECIPE_RE.test(trimmed) || TRAVEL_RE.test(trimmed)) {
      return SKILL_MENTION_WITH_PHOTO;
    }
    return SKILL_MENTION;
  }

  return {
    CHANNEL,
    MESSAGE_TYPES,
    SUPPORTED_FORMATS,
    CHART_TYPES,
    GRAPH_LAYOUTS,
    MIN_HEIGHT,
    MAX_HEIGHT,
    DEFAULT_SETTINGS,
    SKILL_MENTION,
    SKILL_MENTION_WITH_PHOTO,
    SAVED_INFO_PROMPT,
    isAllowedHostOrigin,
    clampHeight,
    createMessage,
    validateMessage,
    classifyCodeBlock,
    parseFlashcards,
    parseChartSpec,
    parseGraphSpec,
    parseTableSpec,
    parseFlowSpec,
    parseMetricsSpec,
    parseQuizSpec,
    parseSchemaSpec,
    parsePlotSpec,
    parseTraceSpec,
    parseTravelSpec,
    parseRecipeSpec,
    looksLikeStreamingInteractiveBlock,
    detectIntentDirective,
    resolveAutoPromptDirective
  };
});
