// Tolerant reading of the JSON that LLMs write, plus key aliases per widget format.
//
// Gemini regularly produces "almost JSON" (trailing commas, smart quotes, comments,
// single quotes, unquoted keys, Python literals, a stray ```json fence) and uses its own
// key names (question/choices/correctAnswer, term/definition, series, headers, from/to...).
// parseLooseJson() repairs the syntax; normalizeSpec() maps the keys onto the canonical
// shapes the parsers in protocol.js validate. Both are pure and unit-tested.
(function (root) {
  'use strict';

  // ---------- syntax repair ----------

  function stripWrapping(text) {
    let t = String(text || '').trim();
    const fence = t.match(/^```[\w-]*[ \t]*\r?\n([\s\S]*?)\r?\n?```\s*$/);
    if (fence) t = fence[1].trim();
    // A lone language word on the first line ("json", "quiz") before the payload.
    const lang = t.match(/^([A-Za-z][\w-]{0,15})[ \t]*\r?\n\s*([[{])/);
    if (lang) t = t.slice(t.indexOf(lang[2], lang[1].length));
    return t;
  }

  // Walks the text once, outside of strings: drops comments, converts single-quoted
  // strings and smart quotes to JSON strings, quotes bare keys, maps Python literals,
  // and removes trailing commas.
  function repair(text) {
    const s = text.replace(/[“”„″]/g, '"').replace(/[‘’′]/g, "'");
    let out = '';
    let i = 0;
    const n = s.length;
    while (i < n) {
      const c = s[i];
      if (c === '"' || c === "'") {
        // Copy a string, re-emitting it with double quotes.
        const quote = c;
        let j = i + 1;
        let body = '';
        while (j < n && s[j] !== quote) {
          if (s[j] === '\\' && j + 1 < n) {
            body += s[j] === '\\' && s[j + 1] === "'" ? "'" : s[j] + s[j + 1];
            j += 2;
            continue;
          }
          if (s[j] === '"' && quote === "'") body += '\\"';
          else if (s[j] === '\n') body += '\\n';
          else body += s[j];
          j += 1;
        }
        // "Tip (" + "{tip}%)": Gemini adds strings as in JavaScript.
        if (/"\s*\+\s*$/.test(out)) out = `${out.replace(/"\s*\+\s*$/, '')}${body}"`;
        else out += `"${body}"`;
        i = j + 1;
        continue;
      }
      if (c === '/' && s[i + 1] === '/') {
        while (i < n && s[i] !== '\n') i += 1;
        continue;
      }
      if (c === '/' && s[i + 1] === '*') {
        const end = s.indexOf('*/', i + 2);
        i = end === -1 ? n : end + 2;
        continue;
      }
      if (c === '#' && /(^|\n)\s*$/.test(out)) {
        while (i < n && s[i] !== '\n') i += 1;
        continue;
      }
      if (c === ',') {
        let j = i + 1;
        while (j < n && /\s/.test(s[j])) j += 1;
        if (s[j] === '}' || s[j] === ']') {
          i += 1; // trailing comma
          continue;
        }
      }
      if (/[A-Za-z_$]/.test(c)) {
        let j = i;
        while (j < n && /[\w$-]/.test(s[j])) j += 1;
        const word = s.slice(i, j);
        let k = j;
        while (k < n && /[ \t]/.test(s[k])) k += 1;
        if (s[k] === ':' && /[{,]\s*$/.test(out)) {
          out += `"${word}"`; // bare key
        } else if (word === 'True') out += 'true';
        else if (word === 'False') out += 'false';
        else if (word === 'None' || word === 'undefined') out += 'null';
        else out += word;
        i = j;
        continue;
      }
      out += c;
      i += 1;
    }
    return out;
  }

  // What may follow the quote that really closes a string: a bracket that ends the payload or is
  // followed by more of it, a comma before another key or value, a "+" that adds strings, a comment.
  const AFTER_STRING_RE = /\s*(?:$|[\]}][\s\]}]*(?:,|\n|$)|,\s*(?:$|["'{[\]}]|-?\d|(?:true|false|null|True|False|None)\b|[\w$-]+\s*:|\/[/*])|\+\s*["']|\/[/*])/y;
  const AFTER_KEY_RE = /\s*:/y;

  // "text":"check that "Connected" appears": quotes Gemini left bare inside a string.
  function escapeInnerQuotes(text) {
    const s = text.replace(/[“”„″]/g, '"');
    const follows = (re, at) => {
      re.lastIndex = at;
      return re.test(s);
    };
    let out = '';
    let i = 0;
    while (i < s.length) {
      if (s[i] !== '"') {
        out += s[i];
        i += 1;
        continue;
      }
      const maybeKey = /[{,]\s*$/.test(out.slice(-200));
      out += '"';
      i += 1;
      while (i < s.length) {
        if (s[i] === '\\') {
          out += s.slice(i, i + 2);
          i += 2;
          continue;
        }
        if (s[i] === '"') {
          if (follows(AFTER_STRING_RE, i + 1) || (maybeKey && follows(AFTER_KEY_RE, i + 1))) break;
          out += '\\';
        }
        out += s[i];
        i += 1;
      }
      if (i < s.length) out += '"';
      i += 1;
    }
    return out;
  }

  // The outermost {...} or [...] when the JSON is surrounded by prose.
  function extractJsonSpan(text) {
    const start = text.search(/[[{]/);
    if (start === -1) return null;
    const open = text[start];
    const close = open === '{' ? '}' : ']';
    const end = text.lastIndexOf(close);
    return end > start ? text.slice(start, end + 1) : null;
  }

  // Gemini loses count of its brackets in deep lists: adds the ones it forgot, at the end or
  // before a bracket that closes something further out, and drops the ones too many.
  function closeBrackets(text) {
    const start = text.search(/[[{]/);
    if (start === -1) return null;
    const open = [];
    let out = '';
    for (let i = start; i < text.length; i += 1) {
      const c = text[i];
      if (c === '"') {
        let j = i + 1;
        while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
        if (j >= text.length) return null;
        out += text.slice(i, j + 1);
        i = j;
        continue;
      }
      if (c === '{' || c === '[') open.push(c === '{' ? '}' : ']');
      else if (c === '}' || c === ']') {
        const at = open.lastIndexOf(c);
        // One too many: nothing to close, or it would end the whole block with more to come.
        if (at === -1 || (at === 0 && /[^\s\]}]/.test(text.slice(i + 1)))) continue;
        out += open.splice(at + 1).reverse().join('');
        open.pop();
        out += c;
        if (!open.length) return out;
        continue;
      }
      out += c;
    }
    return out.replace(/,\s*$/, '') + open.reverse().join('');
  }

  // `whole`: refuses a payload whose brackets don't match, because more of it may still arrive.
  function parseLooseJson(text, whole) {
    const raw = String(text || '');
    try {
      return JSON.parse(raw);
    } catch (firstError) {
      const candidates = [];
      const unwrapped = stripWrapping(raw);
      candidates.push(unwrapped, repair(unwrapped));
      const span = extractJsonSpan(unwrapped);
      if (span) candidates.push(span, repair(span));
      const closed = whole ? null : closeBrackets(repair(unwrapped));
      if (closed) candidates.push(closed);
      // Last, because it guesses which quotes are text.
      const requoted = repair(escapeInnerQuotes(span || unwrapped));
      candidates.push(requoted);
      const reclosed = whole ? null : closeBrackets(requoted);
      if (reclosed) candidates.push(reclosed);
      for (let i = 0; i < candidates.length; i += 1) {
        try {
          return JSON.parse(candidates[i]);
        } catch (_) {
          // try the next candidate
        }
      }
      throw firstError;
    }
  }

  function isWholeJson(text) {
    try {
      parseLooseJson(text, true);
      return true;
    } catch (_) {
      return false;
    }
  }

  // ---------- key aliases ----------

  function pick(obj, keys) {
    if (!obj || typeof obj !== 'object') return undefined;
    for (let i = 0; i < keys.length; i += 1) {
      if (obj[keys[i]] !== undefined && obj[keys[i]] !== null) return obj[keys[i]];
    }
    // Case-insensitive fallback ("Question", "Options").
    const lower = Object.keys(obj).reduce((m, k) => ((m[k.toLowerCase()] = obj[k]), m), {});
    for (let i = 0; i < keys.length; i += 1) {
      const v = lower[keys[i].toLowerCase()];
      if (v !== undefined && v !== null) return v;
    }
    return undefined;
  }

  // {"quiz": [...]}, {"data": {...}}: unwrap a single container key.
  function unwrap(value, keys) {
    let v = value;
    for (let depth = 0; depth < 2 && v && typeof v === 'object' && !Array.isArray(v); depth += 1) {
      const inner = pick(v, keys);
      if (inner === undefined) break;
      v = inner;
    }
    return v;
  }

  function toNumber(v) {
    if (typeof v === 'number') return v;
    if (typeof v === 'string') {
      const n = Number(v.replace(/[%,$€£\s]/g, ''));
      return Number.isFinite(n) ? n : v;
    }
    return v;
  }

  function asText(v) {
    if (v === undefined || v === null) return undefined;
    if (typeof v === 'object') return pick(v, ['text', 'label', 'title', 'name', 'value']);
    return String(v);
  }

  // What a value looks like as text, whatever Gemini put there: never "null" or "[object Object]".
  function plainText(v) {
    if (v === undefined || v === null) return '';
    if (typeof v !== 'object') return String(v);
    if (Array.isArray(v)) return v.map(plainText).filter(Boolean).join(', ');
    const own = asText(v);
    if (own !== undefined) return plainText(own);
    return Object.keys(v).length ? JSON.stringify(v) : '';
  }

  const QUIZ_ITEM_KEYS = {
    q: ['q', 'question', 'prompt', 'text', 'stem', 'title'],
    options: ['options', 'choices', 'alternatives', 'answerOptions', 'answer_options'],
    answer: ['answer', 'correct', 'correctAnswer', 'correct_answer', 'correctIndex', 'correct_index', 'answerIndex', 'answer_index', 'correctOption', 'correct_option', 'solution', 'key'],
    answers: ['answers', 'correctAnswers', 'correct_answers', 'correctIndices', 'correct_indices'],
    explanation: ['explanation', 'rationale', 'reason', 'feedback', 'why', 'explain'],
    hint: ['hint', 'tip'],
    type: ['type', 'kind', 'questionType', 'question_type'],
    accept: ['accept', 'acceptable', 'acceptedAnswers', 'accepted_answers', 'alternatives_accepted']
  };

  function normalizeQuizItem(item) {
    if (!item || typeof item !== 'object') return item;
    const out = {};
    Object.keys(QUIZ_ITEM_KEYS).forEach((k) => {
      const v = pick(item, QUIZ_ITEM_KEYS[k]);
      if (v !== undefined) out[k] = v;
    });
    // Options given as objects ({text, correct}) carry the answer themselves.
    if (Array.isArray(out.options) && out.options.some((o) => !o || typeof o === 'object')) {
      const correct = [];
      out.options = out.options.map((o, i) => {
        if (o && (o.correct === true || o.isCorrect === true || o.is_correct === true)) correct.push(i);
        return plainText(o) || '–';
      });
      if (out.answer === undefined && correct.length === 1) out.answer = correct[0];
      if (out.answers === undefined && correct.length > 1) out.answers = correct;
    }
    // "answers" listing the choices (strings) rather than correct indices.
    if (!out.options && Array.isArray(out.answers) && out.answers.every((a) => typeof a === 'string') && out.answer !== undefined) {
      out.options = out.answers;
      delete out.answers;
    }
    // A list of correct indices written as "answer"/"correct".
    if (Array.isArray(out.answer) && out.answer.length > 1 && out.answer.every((a) => typeof a === 'number') && Array.isArray(out.options)) {
      out.answers = out.answer;
      delete out.answer;
    }
    // Letter answers: "B", "b)", "(C)".
    if (typeof out.answer === 'string' && Array.isArray(out.options)) {
      const letter = out.answer.trim().match(/^\(?([A-Ha-h])[).:]?$/);
      const exact = out.options.findIndex((o) => String(o).trim().toLowerCase() === out.answer.trim().toLowerCase());
      if (exact === -1 && letter) {
        const idx = letter[1].toUpperCase().charCodeAt(0) - 65;
        if (idx < out.options.length) out.answer = idx;
      }
    }
    if (typeof out.answer === 'string' && /^\d+$/.test(out.answer.trim()) && Array.isArray(out.options) && out.type !== 'short') {
      out.answer = Number(out.answer.trim());
    }
    return out;
  }

  function normalizeQuiz(value) {
    const v = unwrap(value, ['quiz', 'data', 'result']);
    const list = Array.isArray(v) ? v : pick(v, ['questions', 'items', 'quiz', 'data']);
    if (!Array.isArray(list)) return v;
    const questions = list.map(normalizeQuizItem);
    if (Array.isArray(v)) return questions;
    return Object.assign({}, v, { questions });
  }

  function normalizeFlashcards(value) {
    let v = unwrap(value, ['flashcards', 'deck', 'data']);
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const list = pick(v, ['cards', 'flashcards', 'items', 'deck', 'data']);
      if (Array.isArray(list)) v = list;
      else if (Object.values(v).every((x) => typeof x === 'string')) {
        v = Object.keys(v).map((k) => ({ front: k, back: v[k] })); // {term: definition}
      }
    }
    if (!Array.isArray(v)) return v;
    const cards = v.map((c) => {
      if (Array.isArray(c) && c.length >= 2) return { front: String(c[0]), back: String(c[1]) };
      if (!c || typeof c !== 'object') return c;
      return {
        front: asText(pick(c, ['front', 'q', 'question', 'term', 'prompt', 'word', 'concept', 'title'])),
        back: asText(pick(c, ['back', 'a', 'answer', 'definition', 'meaning', 'explanation', 'description'])),
        tag: asText(pick(c, ['tag', 'category', 'topic', 'group']))
      };
    });
    const said = (c, k) => c && typeof c === 'object' && typeof c[k] === 'string' && c[k].trim() !== '';
    if (!cards.some((c) => said(c, 'front') && said(c, 'back'))) return cards;
    // One card with nothing on it doesn't take the others away; one with a side missing says so.
    return cards.filter((c) => said(c, 'front') || said(c, 'back')).map((c) => ({
      front: said(c, 'front') ? c.front : '(question missing)',
      back: said(c, 'back') ? c.back : '(answer missing)',
      tag: c.tag
    }));
  }

  const CHART_TYPE_ALIASES = { column: 'bar', columns: 'bar', horizontalbar: 'bar', 'horizontal-bar': 'bar', bars: 'bar', histogram: 'bar', spline: 'line', lines: 'line', 'area-line': 'area', donut: 'doughnut', ring: 'doughnut', 'pie-chart': 'pie', spider: 'radar', polar: 'radar', point: 'scatter', points: 'scatter' };

  function normalizeChart(value) {
    const v = unwrap(value, ['chart', 'data_chart']);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
    const out = Object.assign({}, v);
    const type = pick(v, ['type', 'chartType', 'chart_type', 'kind']);
    if (typeof type === 'string') {
      const t = type.trim().toLowerCase();
      out.type = CHART_TYPE_ALIASES[t] || t;
    }
    let labels = pick(v, ['labels', 'categories', 'xLabels', 'x_labels', 'x', 'keys']);
    let datasets = pick(v, ['datasets', 'series', 'dataSets']);
    const flat = pick(v, ['data', 'values', 'y']);
    if (!Array.isArray(datasets) && Array.isArray(flat)) {
      if (flat.length && flat.every((p) => p && typeof p === 'object' && !Array.isArray(p))) {
        if (flat.some((p) => Array.isArray(pick(p, ['data', 'values'])))) {
          datasets = flat; // "data" is really a list of series
        } else {
          // [{label, value}] points
          labels = flat.map((p) => asText(pick(p, ['label', 'name', 'x', 'category', 'key'])));
          datasets = [{ label: out.title || 'Value', data: flat.map((p) => pick(p, ['value', 'y', 'count', 'amount', 'v'])) }];
        }
      } else {
        datasets = [{ label: out.title || 'Value', data: flat }];
      }
    }
    if (!Array.isArray(datasets) && v && typeof flat === 'object' && flat && !Array.isArray(flat)) {
      // {"A": 10, "B": 20}
      labels = Object.keys(flat);
      datasets = [{ label: out.title || 'Value', data: Object.values(flat) }];
    }
    if (Array.isArray(datasets)) {
      out.datasets = datasets.map((ds, i) => {
        if (Array.isArray(ds)) return { label: `Series ${i + 1}`, data: ds.map(toNumber) };
        if (!ds || typeof ds !== 'object') return ds;
        const data = pick(ds, ['data', 'values', 'y', 'points']);
        return {
          label: asText(pick(ds, ['label', 'name', 'title', 'series'])),
          data: Array.isArray(data) ? data.map((d) => (d && typeof d === 'object' && !Array.isArray(d) ? d : toNumber(d))) : data,
          color: pick(ds, ['color', 'colour', 'backgroundColor', 'borderColor'])
        };
      });
    }
    if (Array.isArray(labels)) out.labels = labels.map(plainText);
    // Chart.js leaves out the values past the last label.
    const longest = Array.isArray(out.datasets) ? Math.max(0, ...out.datasets.map((d) => (d && Array.isArray(d.data) && d.data.every((x) => !x || typeof x !== 'object') ? d.data.length : 0))) : 0;
    if (Array.isArray(out.labels) && out.type !== 'scatter') while (out.labels.length < longest) out.labels.push(`#${out.labels.length + 1}`);
    return out;
  }

  function normalizeTable(value) {
    const v = unwrap(value, ['table', 'data_table']);
    let rows = Array.isArray(v) ? v : pick(v, ['rows', 'data', 'body', 'values', 'records', 'items']);
    let columns = v && !Array.isArray(v) ? pick(v, ['columns', 'headers', 'header', 'cols', 'fields', 'head']) : undefined;
    if (!Array.isArray(rows)) return v;
    const isRecord = (r) => Boolean(r) && typeof r === 'object' && !Array.isArray(r);
    rows = rows.filter((r) => r !== null && r !== undefined);
    // {key, label} columns: the rows use the key.
    const keys = Array.isArray(columns) ? columns.map((c) => (isRecord(c) ? [c.key, c.id, c.field, c.accessor, c.name, c.label, c.title, c.header].filter((k) => typeof k === 'string' && k) : [plainText(c)])) : [];
    if (Array.isArray(columns)) columns = columns.map((c) => (isRecord(c) ? plainText(pick(c, ['label', 'title', 'name', 'key', 'header'])) : plainText(c)));
    if (rows.some(isRecord)) {
      if (!keys.length) {
        // Columns from the keys of every row: the first may lack some.
        rows.filter(isRecord).forEach((r) => Object.keys(r).forEach((k) => { if (!keys.some((x) => x[0] === k)) keys.push([k]); }));
        columns = keys.map((k) => k[0]);
      }
      rows = rows.map((r) => (isRecord(r) ? keys.map((k) => pick(r, k)) : r));
    } else if (!Array.isArray(columns) && rows.length > 1 && Array.isArray(rows[0])) {
      columns = rows[0].map(plainText); // first row is the header
      rows = rows.slice(1);
    }
    rows = rows.map((r) => (Array.isArray(r) ? r : [r]).map(plainText));
    // A row longer than the header keeps its last cells.
    if (Array.isArray(columns) && columns.length) while (columns.length < Math.max(0, ...rows.map((r) => r.length))) columns.push('');
    return Object.assign({}, Array.isArray(v) ? {} : v, { columns, rows });
  }

  // The points of a loop inside a loop, as one list.
  function flatPoints(list) {
    return list.reduce((out, x) => {
      const inner = x && typeof x === 'object' ? pick(x, ['items', 'sub', 'substeps', 'sub_steps', 'children', 'steps']) : null;
      const own = x && typeof x === 'object' ? asText(x) || asText(pick(x, ['loop', 'repeat'])) : asText(x);
      return out.concat(own || [], Array.isArray(inner) ? flatPoints(inner) : []);
    }, []);
  }

  function normalizeFlowItem(it) {
    if (!it || typeof it !== 'object') return asText(it);
    const text = asText(it) || asText(pick(it, ['loop', 'repeat', 'desc', 'description'])) || '';
    const img = pick(it, ['image', 'img', 'photo', 'thumbnail', 'url']);
    // A bold label and sub-points, as read from Gemini's own lists.
    const lead = typeof it.lead === 'string' && it.lead.trim() ? it.lead.trim() : '';
    const points = pick(it, ['sub', 'items', 'substeps', 'sub_steps', 'children', 'steps']);
    const sub = Array.isArray(points) ? flatPoints(points) : [];
    if ((typeof img === 'string' && img.trim()) || lead || sub.length) {
      const out = { text };
      if (typeof img === 'string' && img.trim()) out.image = img.trim();
      const caption = pick(it, ['caption', 'imageCaption', 'alt']);
      if (out.image && typeof caption === 'string' && caption.trim()) {
        out.caption = caption.trim();
      }
      if (lead) out.lead = lead;
      if (sub.length) out.sub = sub;
      return out;
    }
    return text;
  }

  function normalizeFlowStep(s) {
    // "1. Agency Export: compiles timetables…" -> { title: 'Agency Export', desc: 'compiles…' }
    if (typeof s === 'string') return stepFrom(s) || s;
    if (!s || typeof s !== 'object') return s;
    const items = pick(s, ['items', 'substeps', 'sub_steps', 'children']);
    const loop = pick(s, ['loop', 'repeat', 'repeated', 'iterate']);
    const img = pick(s, ['image', 'img', 'photo', 'thumbnail']);
    const caption = pick(s, ['caption', 'imageCaption', 'alt']);
    if (Array.isArray(items) && (loop !== undefined || !pick(s, ['title', 'label', 'name', 'step', 'text']))) {
      const out = { loop: asText(loop) || asText(pick(s, ['title', 'label', 'name'])) || 'Loop', items: items.map(normalizeFlowItem) };
      if (typeof img === 'string' && img.trim()) out.image = img.trim();
      if (typeof caption === 'string' && caption.trim()) out.caption = caption.trim();
      return out;
    }
    const out = {
      title: asText(pick(s, ['title', 'label', 'name', 'step', 'text', 'action'])),
      desc: asText(pick(s, ['desc', 'description', 'detail', 'details', 'note']))
    };
    if (typeof img === 'string' && img.trim()) {
      out.image = img.trim();
    }
    if (typeof caption === 'string' && caption.trim()) {
      out.caption = caption.trim();
    }
    if (Array.isArray(items) && items.length > 0) {
      out.items = items.map(normalizeFlowItem);
    }
    return out;
  }

  function normalizeFlow(value) {
    const v = unwrap(value, ['flow', 'pipeline_spec']);
    const steps = Array.isArray(v) ? v : pick(v, ['steps', 'stages', 'items', 'pipeline', 'phases', 'nodes']);
    if (!Array.isArray(steps)) return v;
    const base = Array.isArray(v) ? {} : v;
    // An empty step says nothing: it doesn't take the others away.
    const said = steps.map(normalizeFlowStep).map((s) => (s && typeof s === 'object' && !s.title && s.desc && !s.items ? Object.assign({}, s, { title: s.desc, desc: '' }) : s))
      .filter((s) => (typeof s === 'string' ? s.trim() : s && typeof s === 'object' && (s.title || s.image || (s.items && s.items.length))));
    const extra = { steps: said };
    if (!Array.isArray(v)) {
      const img = pick(v, ['image', 'img', 'photo', 'banner']);
      if (typeof img === 'string' && img.trim()) {
        extra.image = img.trim();
      }
    }
    return Object.assign({}, base, extra);
  }

  function normalizeMetrics(value) {
    const v = unwrap(value, ['metrics_spec', 'dashboard']);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
    const out = Object.assign({}, v);
    const kpis = pick(v, ['kpis', 'kpi', 'stats', 'cards', 'metrics', 'numbers']);
    const bars = pick(v, ['bars', 'bar', 'progress', 'scores', 'progressBars', 'progress_bars']);
    if (Array.isArray(kpis)) {
      out.kpis = kpis.map((k) => (k && typeof k === 'object' ? {
        label: asText(pick(k, ['label', 'name', 'title', 'metric'])),
        value: plainText(pick(k, ['value', 'val', 'number', 'amount', 'score'])) || '–',
        sub: [pick(k, ['delta', 'change']), pick(k, ['sub', 'subtitle', 'note', 'description'])].map(asText).filter(Boolean).join(' · '),
        unit: asText(pick(k, ['unit', 'units', 'suffix'])),
        color: pick(k, ['color', 'colour'])
      } : k));
    }
    if (Array.isArray(bars)) {
      out.bars = bars.map((b) => (b && typeof b === 'object' ? {
        label: asText(pick(b, ['label', 'name', 'title', 'metric'])),
        value: toNumber(pick(b, ['value', 'val', 'score', 'percent', 'percentage', 'amount'])),
        max: toNumber(pick(b, ['max', 'total', 'outOf', 'out_of', 'target'])),
        unit: pick(b, ['unit', 'units', 'suffix']),
        color: pick(b, ['color', 'colour'])
      } : b));
      // A bar can only show a number: a value in words is a figure of its own.
      const words = out.bars.filter((b) => b && b.label !== undefined && b.value !== undefined && typeof b.value !== 'number');
      if (words.length) {
        out.bars = out.bars.filter((b) => !words.includes(b));
        out.kpis = (Array.isArray(out.kpis) ? out.kpis : []).concat(words.map((b) => ({ label: b.label, value: plainText(b.value) || '–', sub: '', color: b.color })));
      }
    }
    return out;
  }

  function normalizeGraph(value) {
    const v = unwrap(value, ['graph', 'network']);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
    const out = Object.assign({}, v);
    const nodes = pick(v, ['nodes', 'vertices', 'entities']);
    const edges = pick(v, ['edges', 'links', 'connections', 'relations', 'relationships']);
    if (Array.isArray(nodes)) {
      out.nodes = nodes.map((nd) => {
        if (typeof nd === 'string' || typeof nd === 'number') return { id: String(nd), label: String(nd) };
        if (!nd || typeof nd !== 'object') return nd;
        const id = pick(nd, ['id', 'key', 'name', 'label']);
        return Object.assign({}, nd, { id, label: asText(pick(nd, ['label', 'name', 'title'])) || (id !== undefined ? String(id) : undefined), info: asText(pick(nd, ['info', 'description', 'desc', 'details'])) });
      });
    }
    if (Array.isArray(edges)) {
      out.edges = edges.map((e) => {
        if (Array.isArray(e) && e.length >= 2) return { source: e[0], target: e[1], label: e[2] };
        if (!e || typeof e !== 'object') return e;
        return { source: pick(e, ['source', 'from', 'src', 'start']), target: pick(e, ['target', 'to', 'dst', 'end']), label: asText(pick(e, ['label', 'relation', 'type', 'name'])) };
      });
    }
    return out;
  }

  function normalizeTravelItem(it) {
    if (typeof it === 'string') return { title: it.trim() };
    if (!it || typeof it !== 'object') return it;
    return {
      time: asText(pick(it, ['time', 'ora', 'orario', 'when', 'hour'])),
      title: asText(pick(it, ['title', 'name', 'activity', 'place', 'stop', 'text', 'titolo', 'attivita'])),
      type: asText(pick(it, ['type', 'category', 'kind', 'categoria', 'tipo'])),
      location: asText(pick(it, ['location', 'place', 'area', 'neighborhood', 'luogo', 'zona', 'address'])),
      cost: asText(pick(it, ['cost', 'price', 'budget', 'costo', 'prezzo'])),
      note: asText(pick(it, ['note', 'notes', 'desc', 'description', 'tip', 'details', 'consiglio'])),
      image: pick(it, ['image', 'imageUrl', 'immagine']),
      photo: asText(pick(it, ['photo', 'photoQuery', 'foto'])),
      lat: pick(it, ['lat', 'latitude', 'latitudine']) ?? pick(pick(it, ['coordinates', 'coords', 'position']), ['lat', 'latitude']),
      lng: pick(it, ['lng', 'lon', 'long', 'longitude', 'longitudine']) ?? pick(pick(it, ['coordinates', 'coords', 'position']), ['lng', 'lon', 'longitude'])
    };
  }

  function normalizeTravel(value) {
    const v = unwrap(value, ['travel', 'itinerary', 'trip', 'viaggio']);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
    const rawDays = pick(v, ['days', 'itinerary', 'giorni', 'schedule', 'plan']);
    const days = Array.isArray(rawDays)
      ? rawDays.map((d, idx) => {
          if (!d || typeof d !== 'object') return d;
          const items = pick(d, ['items', 'activities', 'stops', 'events', 'places', 'plan', 'tappe', 'attivita']);
          return {
            day: typeof d.day === 'number' ? d.day : typeof d.giorno === 'number' ? d.giorno : idx + 1,
            title: asText(pick(d, ['title', 'label', 'name', 'summary', 'theme', 'tema', 'titolo'])),
            date: asText(pick(d, ['date', 'data'])),
            items: Array.isArray(items) ? items.map(normalizeTravelItem) : []
          };
        })
      : rawDays;
    const rawCheck = pick(v, ['checklist', 'packing', 'packingList', 'bagaglio', 'todo']);
    return Object.assign({}, v, {
      title: asText(pick(v, ['title', 'name', 'titolo'])),
      destination: asText(pick(v, ['destination', 'destinazione', 'place', 'city', 'country', 'luogo'])),
      duration: asText(pick(v, ['duration', 'durata', 'length'])),
      budget: asText(pick(v, ['budget', 'cost', 'estimatedCost', 'costo'])),
      travelers: asText(pick(v, ['travelers', 'people', 'guests', 'viaggiatori'])),
      days,
      checklist: Array.isArray(rawCheck) ? rawCheck.map((c) => asText(c)).filter(Boolean) : []
    });
  }

  function normalizeRecipe(value) {
    const v = unwrap(value, ['recipe', 'ricetta', 'dish']);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
    const rawIng = pick(v, ['ingredients', 'ingredienti']);
    const rawSteps = pick(v, ['steps', 'instructions', 'directions', 'procedimento', 'preparazione', 'passaggi']);
    const rawTips = pick(v, ['tips', 'notes', 'consigli', 'note']);
    return Object.assign({}, v, {
      title: asText(pick(v, ['title', 'name', 'dish', 'titolo'])),
      subtitle: asText(pick(v, ['subtitle', 'description', 'desc', 'sottotitolo'])),
      servings: pick(v, ['servings', 'porzioni', 'yield', 'persone']),
      prepTime: asText(pick(v, ['prepTime', 'prep_time', 'prep', 'preparazioneTempo'])),
      cookTime: asText(pick(v, ['cookTime', 'cook_time', 'cook', 'cottura'])),
      totalTime: asText(pick(v, ['totalTime', 'total_time', 'time', 'tempo'])),
      difficulty: asText(pick(v, ['difficulty', 'difficolta', 'level'])),
      ingredients: Array.isArray(rawIng)
        ? rawIng.map((ing) => {
            if (typeof ing === 'string') return ing.trim();
            if (!ing || typeof ing !== 'object') return ing;
            return {
              name: asText(pick(ing, ['name', 'item', 'ingredient', 'nome', 'ingrediente'])),
              amount: pick(ing, ['amount', 'qty', 'quantity', 'quantita']),
              unit: asText(pick(ing, ['unit', 'unita', 'measure'])),
              note: asText(pick(ing, ['note', 'notes', 'prep', 'nota']))
            };
          })
        : rawIng,
      steps: Array.isArray(rawSteps)
        ? rawSteps.map((s) => {
            if (typeof s === 'string') return s.trim();
            if (!s || typeof s !== 'object') return s;
            const mins = pick(s, ['minutes', 'min', 'minuti']);
            const rawTimer = pick(s, ['timerSec', 'timer_sec', 'timer', 'seconds', 'durationSec']);
            const timerSec = typeof rawTimer === 'number'
              ? rawTimer
              : typeof mins === 'number'
                ? Math.round(mins * 60)
                : undefined;
            return {
              title: asText(pick(s, ['title', 'heading', 'phase', 'titolo'])),
              text: asText(pick(s, ['text', 'instruction', 'desc', 'description', 'step', 'action', 'descrizione'])),
              timerSec,
              note: asText(pick(s, ['note', 'tip', 'nota']))
            };
          })
        : rawSteps,
      tips: Array.isArray(rawTips) ? rawTips.map((t) => asText(t)).filter(Boolean) : []
    });
  }

  const UI_LIST_KEYS = ['ui', 'components', 'layout', 'view', 'body', 'children', 'items', 'content', 'root'];

  function normalizeUi(value) {
    if (Array.isArray(value)) return { ui: value };
    if (!value || typeof value !== 'object') return value;
    // {"widget": {...}}, or one component without the outer object.
    const v = value.ui || value.state ? value : unwrap(value, ['widget', 'app', 'data']);
    if (Array.isArray(v)) return { ui: v };
    if (!v || typeof v !== 'object') return v;
    const list = v.type && !v.ui ? v : pick(v, UI_LIST_KEYS);
    return {
      title: v.type && !v.ui ? undefined : asText(pick(v, ['title', 'name', 'titolo'])),
      subtitle: v.type && !v.ui ? undefined : asText(pick(v, ['subtitle', 'description', 'sottotitolo'])),
      state: pick(v, ['state', 'variables', 'vars', 'data']),
      computed: pick(v, ['computed', 'let', 'derived', 'formulas']),
      ui: Array.isArray(list) ? list : list ? [list] : list
    };
  }

  const NORMALIZERS = {
    ui: normalizeUi,
    quiz: normalizeQuiz,
    flashcards: normalizeFlashcards,
    chart: normalizeChart,
    table: normalizeTable,
    flow: normalizeFlow,
    metrics: normalizeMetrics,
    graph: normalizeGraph,
    travel: normalizeTravel,
    recipe: normalizeRecipe
  };

  function normalizeSpec(format, value) {
    const fn = NORMALIZERS[format];
    return fn ? fn(value) : value;
  }

  // Which compact format an untyped JSON value most likely is (for "Code snippet" blocks).
  function guessJsonFormat(value) {
    const v = value;
    if (Array.isArray(v)) {
      const first = v[0];
      if (!first || typeof first !== 'object') return null;
      if (pick(first, QUIZ_ITEM_KEYS.q) !== undefined && (pick(first, QUIZ_ITEM_KEYS.options) !== undefined || pick(first, QUIZ_ITEM_KEYS.answer) !== undefined || pick(first, QUIZ_ITEM_KEYS.answers) !== undefined)) return 'quiz';
      if (pick(first, ['front', 'term', 'question', 'q', 'word']) !== undefined && pick(first, ['back', 'definition', 'answer', 'a', 'meaning']) !== undefined) return 'flashcards';
      return null;
    }
    if (!v || typeof v !== 'object') return null;
    if (v.ui && typeof v.ui === 'object') return 'ui';
    const inner = unwrap(v, ['quiz', 'flashcards', 'deck', 'chart', 'table', 'flow', 'graph', 'network', 'travel', 'itinerary', 'trip', 'recipe', 'ricetta', 'data']);
    if (inner !== v) return guessJsonFormat(inner) || (pick(v, ['quiz']) ? 'quiz' : pick(v, ['flashcards', 'deck']) ? 'flashcards' : pick(v, ['chart']) ? 'chart' : pick(v, ['table']) ? 'table' : pick(v, ['flow']) ? 'flow' : pick(v, ['graph', 'network']) ? 'graph' : pick(v, ['travel', 'itinerary', 'trip']) ? 'travel' : pick(v, ['recipe', 'ricetta']) ? 'recipe' : null);
    if (Array.isArray(v.functions) || (v.bode && typeof v.bode === 'object')) return 'plot';
    if (Array.isArray(v.steps) && v.steps.length > 0 && v.steps[0] && typeof v.steps[0] === 'object' && ('array' in v.steps[0] || 'vars' in v.steps[0] || 'stack' in v.steps[0] || 'queue' in v.steps[0] || 'pointers' in v.steps[0] || 'line' in v.steps[0])) return 'trace';
    if (Array.isArray(pick(v, ['ingredients', 'ingredienti'])) && Array.isArray(pick(v, ['steps', 'instructions', 'directions', 'procedimento', 'preparazione']))) return 'recipe';
    if (Array.isArray(pick(v, ['days', 'giorni'])) || (pick(v, ['destination', 'destinazione']) && Array.isArray(pick(v, ['itinerary', 'schedule', 'plan'])))) return 'travel';
    if (Array.isArray(pick(v, ['steps', 'stages', 'phases', 'pipeline']))) return 'flow';
    if (Array.isArray(pick(v, ['kpis', 'kpi', 'stats'])) || Array.isArray(pick(v, ['bars', 'progress', 'progressBars']))) return 'metrics';
    if (Array.isArray(pick(v, ['datasets', 'series']))) return 'chart';
    if (Array.isArray(pick(v, ['columns', 'headers', 'header'])) && Array.isArray(pick(v, ['rows', 'data', 'body']))) return 'table';
    if (Array.isArray(pick(v, ['nodes', 'vertices'])) && (pick(v, ['nodes', 'vertices']) || []).length) return 'graph';
    if (Array.isArray(pick(v, ['questions']))) return 'quiz';
    if (Array.isArray(pick(v, ['cards', 'flashcards']))) return 'flashcards';
    const type = pick(v, ['type', 'chartType', 'chart_type']);
    if (typeof type === 'string' && Array.isArray(pick(v, ['data', 'values', 'labels']))) return 'chart';
    return null;
  }

  // ---------- plain-text formats Gemini falls back to ----------

  const ARROW_RE = /\s*(?:->|=>|→|⟶|➜|➔|⇒|↓)\s*/;
  const CODE_LIKE_RE = /[;{}]\s*$|^\s*(?:def|function|class|import|from|return|const|let|var|public|private|#include)\b/m;

  function stepFrom(raw) {
    let t = raw.replace(/^\s*(?:[-*•]|\d+[.)]|(?:step|passo|fase)\s*\d+\s*[:.)—–-]?)\s*/i, '').trim();
    if (!t) return null;
    // "clean (dropped nulls; fixed types)" -> title + description
    const paren = t.match(/^(.*?)\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*$/);
    let desc = '';
    if (paren && paren[1]) {
      t = paren[1].trim();
      desc = paren[2].trim();
    } else {
      const colon = t.match(/^([^:]{2,40}):\s+(.+)$/) || t.match(/^(.{2,40}?)\s+[—–]\s+(.+)$/);
      if (colon) {
        t = colon[1].trim();
        desc = colon[2].trim();
      }
    }
    t = t.charAt(0).toUpperCase() + t.slice(1);
    return desc ? { title: t, desc } : t;
  }

  // "load -> clean -> model" (one line) or one step per line joined by leading arrows.
  // Returns { title, steps } or null when the text doesn't look like a pipeline.
  function parseTextFlow(text) {
    const t = stripWrapping(text);
    if (!t || CODE_LIKE_RE.test(t)) return null;
    const arrows = t.match(new RegExp(ARROW_RE.source, 'g')) || [];
    if (arrows.length < 2) return null;
    const parts = t.split(new RegExp(ARROW_RE.source)).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (parts.length < 3 || parts.some((p) => p.length > 240)) return null;
    const steps = parts.map(stepFrom).filter(Boolean);
    return steps.length >= 3 ? { title: '', steps } : null;
  }

  const Q_RE = /^\s*(?:\*\*)?(?:Q(?:uestion)?\s*\d+|Domanda\s*\d+|\d+)\s*[.):]\s*(?:\*\*)?\s*(.+)$/i;
  const OPT_RE = /^\s*(?:[-*]\s*)?\(?([A-Ha-h])[).:]\s+(.+)$/;
  const ANS_RE = /^\s*(?:\*\*)?(?:Answer|Correct(?:\s+answer)?|Risposta(?:\s+corretta)?|Soluzione|Solution)\s*(?:\*\*)?\s*[:\-–]\s*(?:\*\*)?\s*(.+?)\s*(?:\*\*)?$/i;
  const EXPL_RE = /^\s*(?:\*\*)?(?:Explanation|Why|Reason|Because|Spiegazione|Motivo)\s*(?:\*\*)?\s*[:\-–]\s*(.+)$/i;

  // "Q1: ...  A) ...  B) ...  Answer: A  Explanation: ..." -> quiz items (or null).
  function parseTextQuiz(text) {
    const lines = stripWrapping(text).split(/\r?\n/);
    const items = [];
    let cur = null;
    let lastField = null;
    lines.forEach((line) => {
      let m;
      if ((m = line.match(Q_RE)) && !(cur && !cur.answerSeen && OPT_RE.test(line))) {
        cur = { q: m[1].trim(), options: [], answer: undefined, explanation: '', answerSeen: false };
        items.push(cur);
        lastField = 'q';
      } else if (!cur) {
        // text before the first question
      } else if ((m = line.match(ANS_RE))) {
        cur.answer = m[1].trim();
        cur.answerSeen = true;
        lastField = 'answer';
      } else if ((m = line.match(EXPL_RE))) {
        cur.explanation = m[1].trim();
        lastField = 'explanation';
      } else if (!cur.answerSeen && (m = line.match(OPT_RE))) {
        cur.options.push(m[2].trim());
        lastField = 'option';
      } else if (line.trim() && lastField === 'q' && !cur.options.length) {
        cur.q += ` ${line.trim()}`;
      } else if (line.trim() && (lastField === 'explanation' || lastField === 'answer')) {
        cur.explanation = `${cur.explanation} ${line.trim()}`.trim();
        lastField = 'explanation';
      }
    });
    const quiz = items
      .filter((it) => it.answer !== undefined)
      .map((it) => {
        const ans = it.answer;
        const tf = /^(true|false|vero|falso)\b/i.test(ans) && (!it.options.length || it.options.every((o) => /^(true|false|vero|falso)$/i.test(o)));
        if (tf) return { type: 'truefalse', q: it.q, answer: /^(true|vero)/i.test(ans), explanation: it.explanation };
        if (it.options.length >= 2) {
          // "A", "A)", "(A)", "A) full option text", or the option text itself
          const letter = ans.match(/^\(?([A-Ha-h])\)?(?:[).:\s]|$)/);
          const answer = letter ? letter[1].toUpperCase() : ans;
          return { type: 'mcq', q: it.q, options: it.options, answer, explanation: it.explanation };
        }
        return { type: 'short', q: it.q, answer: ans, explanation: it.explanation };
      });
    return quiz.length ? quiz : null;
  }

  // ---------- Mermaid charts ----------
  // Gemini sometimes draws numeric data as Mermaid `xychart-beta` or `pie` instead of a
  // `chart` block. These are converted to the chart spec so they get the chart widget.

  const MERMAID_CHART_RE = /^(?:```[\w-]*\s*\n)?\s*(?:%%[^\n]*\n\s*)*(?:xychart(?:-beta)?|pie)(?=[\s]|$)/i;

  function isMermaidChart(text) {
    return MERMAID_CHART_RE.test(String(text || '').trim());
  }

  function unquote(s) {
    const t = String(s || '').trim();
    return /^"[\s\S]*"$/.test(t) || /^'[\s\S]*'$/.test(t) ? t.slice(1, -1).trim() : t;
  }

  // "a, "b, c", d" -> ['a', 'b, c', 'd'] (commas inside quotes are kept).
  function splitMermaidList(inner) {
    const out = [];
    let cur = '';
    let quote = '';
    for (let i = 0; i < inner.length; i += 1) {
      const ch = inner[i];
      if (quote) {
        if (ch === quote) quote = '';
        else cur += ch;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ',') {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim() || out.length) out.push(cur.trim());
    return out;
  }

  function mermaidNumber(s) {
    const n = Number(String(s).replace(/[_\s]/g, ''));
    return Number.isFinite(n) ? n : null;
  }

  // Returns a chart spec ({type, title, labels, datasets}) or null.
  function parseMermaidChart(text) {
    if (!isMermaidChart(text)) return null;
    const lines = String(text)
      .trim()
      .replace(/^```[\w-]*\s*\n/, '')
      .replace(/\n?```\s*$/, '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('%%'));
    const head = lines.shift() || '';
    let title = '';
    let m;

    if (/^pie\b/i.test(head)) {
      if ((m = head.match(/\btitle\s+(.+)$/i))) title = unquote(m[1]);
      const labels = [];
      const data = [];
      lines.forEach((line) => {
        if ((m = line.match(/^title\s+(.+)$/i))) {
          title = unquote(m[1]);
        } else if ((m = line.match(/^("[^"]*"|'[^']*'|[^:]+?)\s*:\s*(-?[\d.,_]+)\s*$/))) {
          const value = mermaidNumber(m[2].replace(/,/g, ''));
          if (value !== null) {
            labels.push(unquote(m[1]));
            data.push(value);
          }
        }
      });
      if (data.length === 0) return null;
      return { type: 'pie', title, labels, datasets: [{ label: title || 'Value', data }] };
    }

    let labels = [];
    let yLabel = '';
    const series = [];
    lines.forEach((line) => {
      if ((m = line.match(/^title\s+(.+)$/i))) {
        title = unquote(m[1]);
      } else if ((m = line.match(/^x-axis\s*(?:("[^"]*"|'[^']*'|[^[\s]+)\s*)?\[(.*)\]\s*$/i))) {
        labels = splitMermaidList(m[2]).map(unquote);
      } else if ((m = line.match(/^y-axis\b(.*)$/i))) {
        // y-axis "Label" 0 --> 100: keep the label, drop the range.
        yLabel = unquote(m[1].replace(/-?[\d.]+\s*-->\s*-?[\d.]+\s*$/, ''));
      } else if ((m = line.match(/^(bar|line)\s*(?:("[^"]*"|'[^']*')\s*)?\[(.*)\]\s*$/i))) {
        const data = splitMermaidList(m[3]).map(mermaidNumber);
        if (data.length > 0) series.push({ kind: m[1].toLowerCase(), name: m[2] ? unquote(m[2]) : '', data });
      }
    });
    if (series.length === 0) return null;
    const longest = Math.max(...series.map((s) => s.data.length));
    if (labels.length === 0) labels = Array.from({ length: longest }, (_, i) => String(i + 1));
    const datasets = series.map((s, i) => ({
      label: s.name || (series.length === 1 && yLabel ? yLabel : `Series ${i + 1}`),
      data: s.data
    }));
    return {
      type: series.every((s) => s.kind === 'line') ? 'line' : 'bar',
      title,
      subtitle: series.length > 1 && yLabel ? yLabel : '',
      labels,
      datasets
    };
  }

  const api = { plainText, parseLooseJson, isWholeJson, normalizeSpec, guessJsonFormat, parseTextFlow, parseTextQuiz, isMermaidChart, parseMermaidChart };
  root.GeminiInlineLenient = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
