(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.GeminiInlineUIProtocol = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CHANNEL = 'GEMINI_INLINE_UI_V1';

  const MESSAGE_TYPES = Object.freeze({
    BRIDGE_READY: 'BRIDGE_READY',
    RENDER_PAYLOAD: 'RENDER_PAYLOAD',
    RESIZE: 'RESIZE',
    RENDER_OK: 'RENDER_OK',
    RENDER_ERROR: 'RENDER_ERROR',
    RELOAD: 'RELOAD'
  });

  const SUPPORTED_FORMATS = Object.freeze([
    'html',
    'svg',
    'mermaid',
    'markmap',
    'flashcards',
    'chart',
    'graph',
    'table',
    'flow',
    'metrics',
    'quiz'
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
    theme: 'dark'
  });

  const SAVED_INFO_PROMPT =
    'NEVER generate images for charts, diagrams, or visual explanations. Always output compact code blocks inline inside each section (never all at the top): `flow` ({"title","steps":["...",{"loop":"...","items":["..."]}]}), `metrics` ({"kpis":[{"label","value","sub"}],"bars":[{"label","value","max","color"}]}), `chart` ({"type":"pie|bar|line|area","title","labels":[],"datasets":[{"label","data":[]}]}), `table` ({"title","columns":[],"rows":[[]]}), `quiz` ([{"q","options":[],"answer":0,"explanation"}]), `markmap`, `flashcards` ([{front,back,tag}]), or `html` starting with <!-- gemini-ui --> (dark #0d0d12).';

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

    if (lang === 'code' || lang === 'json' || lang === 'markdown' || lang === 'md' || lang === '' || lang === 'text' || lang === 'plaintext') {
      const trimmed = code.trim();
      if (/<!--\s*gemini-ui\s*-->/i.test(first5Lines) || /<!doctype\s+html/i.test(first5Lines)) {
        return {
          format: 'html',
          mode: cfg.autoRender ? 'auto-render' : 'manual-button'
        };
      }
      if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        try {
          const obj = JSON.parse(trimmed);
          if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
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
        } catch (_) {}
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
        } catch (_) {}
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
      parsed = JSON.parse(codeText);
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
      parsed = JSON.parse(codeText);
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
      parsed = JSON.parse(codeText);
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

    let parsed;
    try {
      parsed = JSON.parse(codeText);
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
      parsed = JSON.parse(codeText);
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
      } else if (s && typeof s === 'object' && Array.isArray(s.items) && s.items.length > 0) {
        steps.push({
          kind: 'loop',
          loop: typeof s.loop === 'string' && s.loop.trim() ? s.loop.trim() : 'Loop',
          items: s.items.map((it) => String(it).trim()).filter(Boolean)
        });
      } else if (s && typeof s === 'object' && typeof s.title === 'string' && s.title.trim()) {
        steps.push({
          kind: 'step',
          title: s.title.trim(),
          desc: typeof s.desc === 'string' ? s.desc.trim() : ''
        });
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
      parsed = JSON.parse(codeText);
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
            max: typeof b.max === 'number' && b.max > 0 ? b.max : 1,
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

  function parseQuizSpec(codeText) {
    if (typeof codeText !== 'string' || codeText.trim().length === 0) {
      return { ok: false, error: 'Quiz payload is empty' };
    }

    let parsed;
    try {
      parsed = JSON.parse(codeText);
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
      const explicitType = typeof item.type === 'string' ? item.type.trim().toLowerCase() : '';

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
        if (typeof item.answer !== 'boolean') {
          return { ok: false, error: `True/False question at index ${i} must have boolean "answer"` };
        }
        questions.push({
          kind: 'truefalse',
          q: qText,
          options: ['True', 'False'],
          answer: item.answer ? 0 : 1,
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
        const ans = item.answer !== undefined ? String(item.answer).trim() : '';
        if (!ans) {
          return { ok: false, error: `Short-answer question at index ${i} is missing "answer"` };
        }
        const accept = Array.isArray(item.accept) ? item.accept.map((a) => String(a).trim()) : [];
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
        if (!Array.isArray(item.options) || item.options.length < 2 || typeof item.answer !== 'number') {
          return { ok: false, error: `MCQ question at index ${i} needs "options" and numeric "answer"` };
        }
        questions.push({
          kind: 'mcq',
          q: qText,
          options: item.options.map(String),
          answer: item.answer,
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

    if (/\b(quiz|verifica|testami|domande|exam|questions)\b/i.test(lower)) {
      return 'Do NOT generate an image. Output an interactive `quiz` JSON block: [{"type":"mcq|truefalse|multi|short","q":"...","options":[...],"answer":0,"explanation":"..."}].';
    }
    if (/\b(flashcard|flashcards|flash card|ripassa|memorizza)\b/i.test(lower)) {
      return 'Do NOT generate an image. Output a `flashcards` JSON array: [{"front":"...","back":"...","tag":"..."}].';
    }
    if (/\b(mappa mentale|mind map|mindmap)\b/i.test(lower)) {
      return 'Do NOT generate an image. Output a `markmap` code block with a hierarchical Markdown list.';
    }
    if (/\b(grafico|grafici|chart|andamento|torta|pie|plot|curva|bode)\b/i.test(lower)) {
      return 'Do NOT generate an image. Output a compact `chart` JSON block inline: {"type":"pie|bar|line|area","title":"...","labels":[...],"datasets":[{"label":"...","data":[...]}]}.';
    }
    if (/\b(tabella|confronta|confronto|differenze|compare|table|vs)\b/i.test(lower)) {
      return 'Do NOT generate an image. Output a compact `table` JSON block: {"title":"...","columns":[...],"rows":[[...]]}.';
    }
    if (/\b(kpi|metriche|metrics|punteggi|score)\b/i.test(lower)) {
      return 'Do NOT generate an image. Output a compact `metrics` JSON block: {"kpis":[{"label":"...","value":"...","sub":"..."}],"bars":[{"label":"...","value":0.95,"max":1}]}.';
    }
    if (/\b(spiega|spiegami|come funziona|passo passo|flusso|processo|ciclo|explain|how does|pipeline|teorema|theorem)\b/i.test(lower)) {
      return 'Do NOT generate an image. Structure the explanation in sections and include a single self-contained `html` code block starting with <!-- gemini-ui --> (dark #0d0d12 background, #16161f cards, interactive Canvas/SVG visual or slider simulator, no alert/localStorage) inline in the visual section.';
    }

    return null;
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
    detectIntentDirective
  };
});
