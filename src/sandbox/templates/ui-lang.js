// The small expression language of `ui` widgets: "{sum(people, p => p.paid) / 2}" in a text,
// "people = append(people, {name: name})" in a button. It looks like JavaScript because that is what
// Gemini writes, but it is our own interpreter: no eval, no page globals, no prototypes, no loops,
// and a limit on the work done per render.
(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }

  // Embedded in the widget as source, so it uses only its own names and standard globals.
  function giuUiLang() {
    const MAX_STEPS = 200000;
    const MAX_LIST = 2000;
    const MAX_TEXT = 20000;
    const has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
    const unsafe = function (k) { return k === '__proto__' || k === 'prototype' || k === 'constructor'; };

    // ---------- reading ----------

    const OPS = ['...', '===', '!==', '**', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '+=', '-=', '*=', '/=', '++', '--'];
    const WORDS = { and: '&&', or: '||', not: '!' };

    function tokenize(src) {
      const out = [];
      let i = 0;
      let line = false; // a new line before this token: it may start a new statement
      const push = function (t, v) {
        out.push({ t: t, v: v, nl: line });
        line = false;
      };
      while (i < src.length) {
        const c = src[i];
        if (/\s/.test(c)) {
          if (c === '\n') line = true;
          i += 1;
          continue;
        }
        const num = /^(?:\d[\d_]*(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?/i.exec(src.slice(i, i + 40));
        if (num) {
          push('num', Number(num[0].replace(/_/g, '')));
          i += num[0].length;
          continue;
        }
        if (c === '"' || c === "'" || c === '`') {
          let j = i + 1;
          let text = '';
          const parts = [];
          while (j < src.length && src[j] !== c) {
            if (src[j] === '\\') {
              const e = src[j + 1];
              text += e === 'n' ? '\n' : e === 't' ? '\t' : e;
              j += 2;
            } else if (c === '`' && src[j] === '$' && src[j + 1] === '{') {
              const end = closing(src, j + 1);
              if (end === -1) throw new Error('Unclosed ${');
              parts.push(text, src.slice(j + 2, end));
              text = '';
              j = end + 1;
            } else {
              text += src[j];
              j += 1;
            }
          }
          if (j >= src.length) throw new Error('Unclosed text');
          if (parts.length) push('tpl', parts.concat(text));
          else push('str', text);
          i = j + 1;
          continue;
        }
        const word = /^[$@]?[\p{L}_][\p{L}\p{N}_]*/u.exec(src.slice(i, i + 80));
        if (word) {
          const name = word[0].replace(/^[$@]/, '');
          if (has(WORDS, name)) push('op', WORDS[name]);
          else push('id', name);
          i += word[0].length;
          continue;
        }
        const op = OPS.find(function (o) { return src.startsWith(o, i) && !(o === '?.' && /\d/.test(src[i + 2] || '')); });
        if (op) {
          push('op', op);
          i += op.length;
          continue;
        }
        if ('+-*/%()[]{}<>=!?:,.;^'.indexOf(c) === -1) throw new Error('Unexpected "' + c + '"');
        push('op', c === '^' ? '**' : c);
        i += 1;
      }
      out.push({ t: 'end', nl: true });
      return out;
    }

    // The } that closes the { at `at`, skipping texts and inner braces; -1 when there is none.
    function closing(src, at) {
      let depth = 0;
      let quote = '';
      for (let i = at; i < src.length; i += 1) {
        const c = src[i];
        if (quote) {
          if (c === '\\') i += 1;
          else if (c === quote) quote = '';
        } else if (c === '"' || c === "'" || c === '`') quote = c;
        else if (c === '{') depth += 1;
        else if (c === '}') {
          depth -= 1;
          if (!depth) return i;
        }
      }
      return -1;
    }

    const BINARY = { '??': 1, '||': 2, '&&': 3, '==': 4, '!=': 4, '===': 4, '!==': 4, '<': 5, '>': 5, '<=': 5, '>=': 5, '+': 6, '-': 6, '*': 7, '/': 7, '%': 7, '**': 9 };

    function parser(src) {
      const tokens = tokenize(src);
      let at = 0;
      let depth = 0;
      const peek = function (v) { return tokens[at].t === 'op' && tokens[at].v === v; };
      const take = function (v) {
        if (!peek(v)) return false;
        at += 1;
        return true;
      };
      const need = function (v) { if (!take(v)) throw new Error('Expected "' + v + '"'); };

      // x => ..., (a, b) => ...
      function lambda() {
        const start = at;
        const names = [];
        if (tokens[at].t === 'id') {
          names.push(tokens[at].v);
          at += 1;
        } else if (take('(')) {
          while (tokens[at].t === 'id') {
            names.push(tokens[at].v);
            at += 1;
            if (!take(',')) break;
          }
          if (!take(')')) {
            at = start;
            return null;
          }
        }
        if (!take('=>')) {
          at = start;
          return null;
        }
        return { t: 'fn', names: names, body: expression() };
      }

      function expression() {
        depth += 1;
        if (depth > 60) throw new Error('Too many nested parts');
        const node = lambda() || assignment();
        depth -= 1;
        return node;
      }

      function assignment() {
        const left = choice();
        const op = ['=', '+=', '-=', '*=', '/='].find(peek);
        if (op) {
          if (left.t !== 'id' && left.t !== 'get') throw new Error('Cannot assign to this');
          at += 1;
          const right = expression();
          return { t: 'set', to: left, v: op === '=' ? right : { t: 'bin', op: op[0], a: left, b: right } };
        }
        if ((peek('++') || peek('--')) && (left.t === 'id' || left.t === 'get')) {
          const by = tokens[at].v[0];
          at += 1;
          return { t: 'set', to: left, v: { t: 'bin', op: by, a: left, b: { t: 'val', v: 1 } } };
        }
        return left;
      }

      function choice() {
        const test = binary(1);
        if (!take('?')) return test;
        const yes = expression();
        need(':');
        return { t: 'if', test: test, yes: yes, no: expression() };
      }

      function binary(level) {
        let left = unary();
        for (;;) {
          const op = tokens[at].t === 'op' && has(BINARY, tokens[at].v) ? tokens[at].v : null;
          if (!op || BINARY[op] < level) return left;
          at += 1;
          left = { t: 'bin', op: op, a: left, b: binary(op === '**' ? 9 : BINARY[op] + 1) };
        }
      }

      function unary() {
        if (take('!')) return { t: 'not', v: unary() };
        // -2 ** 2 is -4, as on paper.
        if (take('-')) return { t: 'neg', v: binary(9) };
        if (take('+')) return unary();
        return suffix(primary());
      }

      function args() {
        const list = [];
        while (!peek(')')) {
          list.push(expression());
          if (!take(',')) break;
        }
        need(')');
        return list;
      }

      function suffix(start) {
        let node = start;
        for (;;) {
          if (take('.') || take('?.')) {
            if (take('[')) {
              node = { t: 'get', o: node, k: expression() };
              need(']');
              continue;
            }
            if (tokens[at].t !== 'id') throw new Error('Expected a name after "."');
            const name = tokens[at].v;
            at += 1;
            // Math.round(x) and x.toFixed(2) are calls of our own functions.
            if (take('(')) {
              const rest = args();
              const space = node.t === 'id' && /^(?:Math|Number|Object|Array|String|JSON|Date)$/.test(node.v);
              node = { t: 'call', name: name, args: space ? rest : [node].concat(rest) };
            } else {
              node = { t: 'get', o: node, k: { t: 'val', v: name } };
            }
          } else if (peek('[') && !tokens[at].nl) {
            at += 1;
            node = { t: 'get', o: node, k: expression() };
            need(']');
          } else if (peek('(') && node.t === 'id') {
            at += 1;
            node = { t: 'call', name: node.v, args: args() };
          } else {
            return node;
          }
        }
      }

      function primary() {
        const tok = tokens[at];
        at += 1;
        if (tok.t === 'num' || tok.t === 'str') return { t: 'val', v: tok.v };
        if (tok.t === 'tpl') return { t: 'tpl', parts: tok.v.map(function (p, i) { return i % 2 ? parse(p) : { t: 'val', v: p }; }) };
        if (tok.t === 'id') {
          if (tok.v === 'true' || tok.v === 'false') return { t: 'val', v: tok.v === 'true' };
          if (tok.v === 'null' || tok.v === 'undefined') return { t: 'val', v: null };
          return { t: 'id', v: tok.v };
        }
        if (tok.v === '(') {
          const inner = expression();
          need(')');
          return inner;
        }
        if (tok.v === '[') {
          const items = [];
          while (!peek(']')) {
            items.push(take('...') ? { t: 'all', v: expression() } : expression());
            if (!take(',')) break;
          }
          need(']');
          return { t: 'list', items: items };
        }
        if (tok.v === '{') {
          const items = [];
          while (!peek('}')) {
            if (take('...')) {
              items.push({ t: 'all', v: expression() });
            } else {
              const key = tokens[at];
              at += 1;
              if (key.t !== 'id' && key.t !== 'str' && key.t !== 'num') throw new Error('Expected a key');
              items.push({ k: String(key.v), v: take(':') ? expression() : { t: 'id', v: String(key.v) } });
            }
            if (!take(',')) break;
          }
          need('}');
          return { t: 'map', items: items };
        }
        throw new Error('Unexpected ' + (tok.t === 'end' ? 'end' : '"' + tok.v + '"'));
      }

      return {
        one: function () {
          const node = expression();
          if (tokens[at].t !== 'end') throw new Error('Unexpected "' + tokens[at].v + '"');
          return node;
        },
        many: function () {
          const list = [];
          while (tokens[at].t !== 'end') {
            if (take(';')) continue;
            if (list.length && !tokens[at].nl && !(tokens[at - 1].t === 'op' && tokens[at - 1].v === ';')) throw new Error('Expected ";"');
            list.push(expression());
          }
          return list;
        }
      };
    }

    const cache = new Map();
    function remember(key, make) {
      if (!cache.has(key)) {
        let made;
        try {
          made = { ok: true, v: make() };
        } catch (err) {
          made = { ok: false, error: err.message };
        }
        cache.set(key, made);
      }
      const got = cache.get(key);
      if (!got.ok) throw new Error(got.error);
      return got.v;
    }
    function parse(src) { return remember('1' + src, function () { return parser(String(src)).one(); }); }
    function parseActions(src) { return remember('*' + src, function () { return parser(String(src)).many(); }); }

    // "Total: {total} €" -> pieces of text and expressions. Formulas ($\frac{1}{2}$) keep their
    // braces, and braces that hold no expression stay text.
    const MATH = /\$\$[\s\S]+?\$\$|\$(?!\{)[^$\n]*[\\^_][^$\n]*\$(?!\{)/g;
    function pieces(text) {
      return remember('t' + text, function () {
        const out = [];
        const plain = function (s) {
          let from = 0;
          for (let i = s.indexOf('{'); i !== -1; i = s.indexOf('{', i)) {
            const end = closing(s, i);
            let node = null;
            if (end !== -1) {
              try { node = parse(s.slice(i + 1, end)); } catch (_) { /* text */ }
            }
            if (!node) {
              i += 1;
              continue;
            }
            if (i > from) out.push(s.slice(from, i));
            // x_{ij}, e^{-kt}: a script, unless it reads a name the widget has (see resolve).
            out.push(/[_^]/.test(s[i - 1] || '') ? { t: 'script', node: node, raw: s.slice(i, end + 1) } : node);
            from = i = end + 1;
          }
          if (from < s.length) out.push(s.slice(from));
        };
        let last = 0;
        text.replace(MATH, function (m, at) {
          plain(text.slice(last, at));
          out.push(m);
          last = at + m.length;
          return m;
        });
        plain(text.slice(last));
        return out;
      });
    }

    // ---------- values ----------

    const isNum = function (v) { return typeof v === 'number' && Number.isFinite(v); };
    function num(v) {
      if (typeof v === 'number') return v;
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (v === null || v === undefined || v === '') return 0;
      if (typeof v === 'string') return Number(v.trim().replace(/^(-?\d+),(\d+)$/, '$1.$2').replace(/[€$£%\s]/g, ''));
      return NaN;
    }
    const arr = function (v) { return Array.isArray(v) ? v : v === null || v === undefined ? [] : v && typeof v === 'object' ? Object.keys(v).map(function (k) { return v[k]; }) : [v]; };
    const same = function (a, b) {
      if (a === b) return true;
      if (a && b && typeof a === 'object' && typeof b === 'object') return JSON.stringify(a) === JSON.stringify(b);
      if ((a === null || a === undefined) && (b === null || b === undefined)) return true;
      if (typeof a !== typeof b && isNum(num(a)) && isNum(num(b)) && a !== '' && b !== '' && a !== null && b !== null && a !== undefined && b !== undefined) return num(a) === num(b);
      return false;
    };
    // A copy, so two items of a list are never the same object by accident.
    const copy = function (v) {
      if (typeof v === 'function' || v === undefined) return null;
      return v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v;
    };

    function get(o, k) {
      if (o === null || o === undefined) return null;
      if (typeof o === 'string' || Array.isArray(o)) {
        if (k === 'length') return o.length;
        const n = Number(k);
        if (Number.isInteger(n) && k !== '') return n < 0 ? get(o, o.length + n) : n < o.length ? o[n] : null;
        // people.paid is the list of what each one paid.
        return Array.isArray(o) && !unsafe(k) ? o.map(function (x) { return get(x, k); }) : null;
      }
      if (typeof o !== 'object' || unsafe(String(k)) || !has(o, k)) return null;
      return o[k];
    }

    // What a value looks like inside a text. Years stay 2026; long numbers get separators.
    function show(v) {
      if (v === null || v === undefined || typeof v === 'function') return '';
      if (typeof v === 'number') {
        if (!Number.isFinite(v)) return '–';
        return v.toLocaleString(undefined, { maximumFractionDigits: 2, useGrouping: Math.abs(v) >= 10000 });
      }
      if (typeof v === 'boolean') return v ? '✓' : '–';
      if (Array.isArray(v)) return v.map(show).join(', ');
      if (typeof v === 'object') return show(v.label !== undefined ? v.label : v.name !== undefined ? v.name : v.title !== undefined ? v.title : v.value);
      return String(v);
    }

    const DAY = 86400000;
    function date(v) {
      if (isNum(v)) return new Date(v);
      const m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?/.exec(String(v || ''));
      return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3] || 1))) : new Date(NaN);
    }
    const iso = function (d) { return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10); };

    // [size in the base unit, kind]
    const UNITS = {
      mm: [0.001, 'l'], cm: [0.01, 'l'], m: [1, 'l'], km: [1000, 'l'], in: [0.0254, 'l'], ft: [0.3048, 'l'], yd: [0.9144, 'l'], mi: [1609.344, 'l'],
      mg: [0.000001, 'w'], g: [0.001, 'w'], kg: [1, 'w'], t: [1000, 'w'], oz: [0.028349523125, 'w'], lb: [0.45359237, 'w'],
      ml: [0.001, 'v'], cl: [0.01, 'v'], dl: [0.1, 'v'], l: [1, 'v'], tsp: [0.00492892159375, 'v'], tbsp: [0.01478676478125, 'v'], cup: [0.2365882365, 'v'], pt: [0.473176473, 'v'], gal: [3.785411784, 'v'],
      s: [1, 't'], min: [60, 't'], h: [3600, 't'], day: [86400, 't'], week: [604800, 't'],
      'm/s': [1, 's'], 'km/h': [1 / 3.6, 's'], mph: [0.44704, 's'], kn: [0.514444, 's'],
      b: [1, 'd'], kb: [1e3, 'd'], mb: [1e6, 'd'], gb: [1e9, 'd'], tb: [1e12, 'd'],
      m2: [1, 'a'], km2: [1e6, 'a'], ha: [1e4, 'a'], ft2: [0.09290304, 'a'], acre: [4046.8564224, 'a'],
      j: [1, 'e'], kj: [1000, 'e'], cal: [4.184, 'e'], kcal: [4184, 'e'], wh: [3600, 'e'], kwh: [3.6e6, 'e']
    };

    function rgb(c) {
      const m = /^#([0-9a-f]{6})$/i.exec(String(c || '').replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3'));
      return m ? [0, 2, 4].map(function (i) { return parseInt(m[1].slice(i, i + 2), 16); }) : null;
    }

    // ---------- functions ----------

    // Names are matched without case; `call(fn, item, index)` runs a lambda or reads a field name.
    function library(env) {
      const call = function (by, x, i) {
        if (typeof by === 'function') return by(x, i);
        return by === undefined || by === null ? x : get(x, by);
      };
      const values = function (list, by) { return arr(list).map(function (x, i) { return num(call(by, x, i)); }).filter(isNum); };
      const sum = function (list, by) { return values(list, by).reduce(function (a, b) { return a + b; }, 0); };
      const round = function (x, digits) {
        const f = Math.pow(10, Math.max(0, Math.min(10, num(digits))));
        return Math.round((num(x) + Number.EPSILON * Math.sign(num(x))) * f) / f;
      };
      const random = function () { return env.random(); };
      const compare = function (a, b) {
        if (isNum(a) && isNum(b)) return a - b;
        return String(a === null ? '' : a).localeCompare(String(b === null ? '' : b), undefined, { numeric: true });
      };
      const sorted = function (list, by, order) {
        const down = order === 'desc' || order === true || order === -1;
        // sort(list, (a, b) => a.x - b.x) works too.
        if (typeof by === 'function' && by.arity === 2) return arr(list).slice().sort(function (a, b) { return num(by(a, b)); });
        if ((by === 'desc' || by === 'asc') && order === undefined) return sorted(list, null, by);
        return arr(list).map(function (x, i) { return [call(by, x, i), x]; })
          .sort(function (a, b) { return down ? compare(b[0], a[0]) : compare(a[0], b[0]); })
          .map(function (p) { return p[1]; });
      };
      const extreme = function (pick) {
        return function (list, by) {
          const all = Array.isArray(list) ? values(list, by) : values(Array.prototype.slice.call(arguments));
          return all.length ? pick.apply(null, all) : null;
        };
      };
      const average = function (list, by) {
        const all = values(list, by);
        return all.length ? sum(all) / all.length : null;
      };
      const median = function (list, by) {
        const all = values(list, by).sort(function (a, b) { return a - b; });
        const mid = all.length >> 1;
        return !all.length ? null : all.length % 2 ? all[mid] : (all[mid - 1] + all[mid]) / 2;
      };
      const groups = function (list, by) {
        const order = [];
        const found = new Map();
        arr(list).forEach(function (x, i) {
          const key = call(by, x, i);
          if (!found.has(key)) {
            const g = { key: key, label: show(key), items: [], count: 0 };
            found.set(key, g);
            order.push(g);
          }
          found.get(key).items.push(x);
          found.get(key).count += 1;
        });
        return order;
      };
      const format = function (x, how, digits) {
        const n = num(x);
        if (!isNum(n)) return '–';
        if (isNum(how)) return n.toLocaleString(undefined, { minimumFractionDigits: Math.min(10, Math.max(0, how)), maximumFractionDigits: Math.min(10, Math.max(0, how)) });
        const unit = String(how || '');
        const code = { '€': 'EUR', $: 'USD', '£': 'GBP', '¥': 'JPY' }[unit] || (/^[A-Z]{3}$/.test(unit) ? unit : '');
        const d = digits === undefined ? (code && code !== 'JPY' && !Number.isInteger(n) ? 2 : code ? 0 : undefined) : Math.min(10, Math.max(0, num(digits)));
        const opts = d === undefined ? { maximumFractionDigits: 2 } : { minimumFractionDigits: d, maximumFractionDigits: d };
        if (code) return n.toLocaleString(undefined, Object.assign({ style: 'currency', currency: code }, opts));
        return n.toLocaleString(undefined, opts) + (unit ? (unit === '%' ? '' : ' ') + unit : '');
      };
      const addMonths = function (v, n) {
        const d = date(v);
        if (Number.isNaN(d.getTime())) return null;
        const day = d.getUTCDate();
        d.setUTCDate(1);
        d.setUTCMonth(d.getUTCMonth() + num(n));
        // 31 January + 1 month is the last day of February.
        d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
        return iso(d);
      };
      const math1 = function (fn) { return function (x) { return fn(num(x)); }; };

      const F = {
        // numbers
        round: function (x, digits) { return round(x, digits === undefined ? 0 : digits); },
        floor: math1(Math.floor), ceil: math1(Math.ceil), trunc: math1(Math.trunc), abs: math1(Math.abs), sign: math1(Math.sign),
        sqrt: math1(Math.sqrt), exp: math1(Math.exp), log: math1(Math.log), ln: math1(Math.log), log2: math1(Math.log2), log10: math1(Math.log10),
        sin: math1(Math.sin), cos: math1(Math.cos), tan: math1(Math.tan), asin: math1(Math.asin), acos: math1(Math.acos), atan: math1(Math.atan),
        atan2: function (y, x) { return Math.atan2(num(y), num(x)); },
        hypot: function (a, b) { return Math.hypot(num(a), num(b)); },
        pi: function () { return Math.PI; },
        pow: function (a, b) { return Math.pow(num(a), num(b)); },
        mod: function (a, b) { return ((num(a) % num(b)) + num(b)) % num(b); },
        clamp: function (x, a, b) { return Math.min(num(b), Math.max(num(a), num(x))); },
        percent: function (part, whole) { return num(whole) ? (num(part) / num(whole)) * 100 : 0; },
        change: function (from, to) { return num(from) ? ((num(to) - num(from)) / Math.abs(num(from))) * 100 : null; },
        between: function (x, a, b) { return num(x) >= num(a) && num(x) <= num(b); },
        bucket: function (x, size) { return Math.floor(num(x) / (num(size) || 1)) * (num(size) || 1); },
        number: function (x) { return num(x); },
        random: function (a, b) {
          if (Array.isArray(a)) return a.length ? a[Math.floor(random() * a.length)] : null;
          if (a === undefined) return random();
          const lo = b === undefined ? 0 : num(a);
          const hi = b === undefined ? num(a) : num(b);
          return Math.floor(random() * (hi - lo + 1)) + lo;
        },
        // Parts of an amount that add up to the cent.
        allocate: function (total, weights, digits) {
          const list = Array.isArray(weights) ? weights.map(num) : Array(Math.max(1, Math.min(MAX_LIST, Math.round(num(weights))))).fill(1);
          const f = Math.pow(10, digits === undefined ? 2 : num(digits));
          const all = list.reduce(function (a, b) { return a + b; }, 0) || 1;
          const cents = Math.round(num(total) * f);
          const exact = list.map(function (w) { return (cents * w) / all; });
          const out = exact.map(Math.floor);
          let left = cents - out.reduce(function (a, b) { return a + b; }, 0);
          exact.map(function (x, i) { return [x - out[i], i]; }).sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; })
            .forEach(function (p) { if (left > 0) { out[p[1]] += 1; left -= 1; } });
          return out.map(function (c) { return c / f; });
        },
        // Monthly payment: payment(200000, 3.5, 300) = 3.5% a year for 300 months.
        payment: function (amount, yearly, months) {
          const r = num(yearly) / 1200;
          const n = num(months);
          if (n <= 0) return null;
          return r ? (num(amount) * r) / (1 - Math.pow(1 + r, -n)) : num(amount) / n;
        },
        convert: function (x, from, to) {
          const norm = function (u) { return String(u || '').toLowerCase().replace('²', '2').replace(/^°/, ''); };
          const a = norm(from);
          const b = norm(to);
          if (/^[cfk]$/.test(a) && /^[cfk]$/.test(b)) {
            const c = a === 'f' ? ((num(x) - 32) * 5) / 9 : a === 'k' ? num(x) - 273.15 : num(x);
            return b === 'f' ? (c * 9) / 5 + 32 : b === 'k' ? c + 273.15 : c;
          }
          if (!has(UNITS, a) || !has(UNITS, b) || UNITS[a][1] !== UNITS[b][1]) return null;
          return (num(x) * UNITS[a][0]) / UNITS[b][0];
        },

        // lists
        count: function (list, by) { return typeof list === 'string' ? list.length : typeof by === 'function' ? arr(list).filter(function (x, i) { return by(x, i); }).length : arr(list).length; },
        sum: function (list, by) { return Array.isArray(list) || typeof by === 'function' ? sum(list, by) : sum(Array.prototype.slice.call(arguments)); },
        average: average, avg: average, mean: average, median: median,
        min: extreme(Math.min), max: extreme(Math.max),
        stats: function (list, by) {
          const all = values(list, by);
          const mean = average(all);
          return {
            count: all.length, sum: sum(all), mean: mean, median: median(all),
            min: all.length ? Math.min.apply(null, all) : null, max: all.length ? Math.max.apply(null, all) : null,
            sd: all.length > 1 ? Math.sqrt(all.reduce(function (a, x) { return a + (x - mean) * (x - mean); }, 0) / (all.length - 1)) : 0
          };
        },
        map: function (list, by) { return arr(list).map(function (x, i) { return call(by, x, i); }); },
        filter: function (list, by, value) {
          return arr(list).filter(function (x, i) { return value !== undefined ? same(call(by, x, i), value) : call(by, x, i); });
        },
        find: function (list, by, value) {
          const at = arr(list).findIndex(function (x, i) { return value !== undefined ? same(call(by, x, i), value) : call(by, x, i); });
          return at === -1 ? null : arr(list)[at];
        },
        findindex: function (list, by) { return arr(list).findIndex(function (x, i) { return typeof by === 'function' ? by(x, i) : same(x, by); }); },
        indexof: function (list, x) { return typeof list === 'string' ? list.indexOf(String(x)) : arr(list).findIndex(function (y) { return same(x, y); }); },
        some: function (list, by) { return arr(list).some(function (x, i) { return Boolean(call(by, x, i)); }); },
        every: function (list, by) { return arr(list).every(function (x, i) { return Boolean(call(by, x, i)); }); },
        reduce: function (list, by, start) { return typeof by === 'function' ? arr(list).reduce(function (a, x) { return by(a, x); }, start === undefined ? 0 : start) : null; },
        includes: function (list, x) { return typeof list === 'string' ? list.toLowerCase().indexOf(String(x).toLowerCase()) !== -1 : arr(list).some(function (y) { return same(x, y); }); },
        first: function (list, n) { return n === undefined ? get(arr(list), 0) : arr(list).slice(0, num(n)); },
        last: function (list, n) { return n === undefined ? get(arr(list), -1) : arr(list).slice(-num(n)); },
        slice: function (list, a, b) { return (typeof list === 'string' ? list : arr(list)).slice(num(a), b === undefined ? undefined : num(b)); },
        append: function (list) { return arr(list).concat(Array.prototype.slice.call(arguments, 1)).slice(0, MAX_LIST); },
        concat: function () { return Array.prototype.concat.apply([], arguments).slice(0, MAX_LIST); },
        remove: function (list, x) { return arr(list).filter(function (y, i) { return typeof x === 'function' ? !x(y, i) : !same(x, y); }); },
        removeat: function (list, at) { return arr(list).filter(function (_, i) { return i !== num(at); }); },
        // update(list, which, change): which is an index or a test, change a function or new fields.
        update: function (list, which, change) {
          return arr(list).map(function (x, i) {
            if (!(typeof which === 'function' ? which(x, i) : isNum(which) ? i === which : same(x, which))) return x;
            if (typeof change === 'function') return change(x, i);
            return x && typeof x === 'object' && change && typeof change === 'object' ? Object.assign({}, x, change) : change;
          });
        },
        toggle: function (list, x) {
          if (!Array.isArray(list)) return !list;
          return F.includes(list, x) ? F.remove(list, x) : F.append(list, x);
        },
        move: function (list, from, to) {
          const out = arr(list).slice();
          const a = num(from);
          if (a < 0 || a >= out.length) return out;
          out.splice(Math.max(0, Math.min(out.length - 1, num(to))), 0, out.splice(a, 1)[0]);
          return out;
        },
        sort: sorted,
        reverse: function (list) { return arr(list).slice().reverse(); },
        unique: function (list, by) { return groups(list, by).map(function (g) { return g.items[0]; }); },
        flat: function (list) { return Array.prototype.concat.apply([], arr(list)); },
        // range(5) = 0..4, range(1, 5) = 1..4
        range: function (a, b, step) {
          const lo = b === undefined ? 0 : num(a);
          const hi = b === undefined ? num(a) : num(b);
          const by = num(step) || (hi < lo ? -1 : 1);
          const n = Math.max(0, Math.min(MAX_LIST, Math.ceil((hi - lo) / by)));
          const out = [];
          for (let i = 0; i < n; i += 1) out.push(lo + i * by);
          return out;
        },
        chunk: function (list, n) {
          const size = Math.max(1, Math.round(num(n)) || 1);
          const out = [];
          for (let i = 0; i < arr(list).length; i += size) out.push(arr(list).slice(i, i + size));
          return out;
        },
        shuffle: function (list) {
          const out = arr(list).slice();
          for (let i = out.length - 1; i > 0; i -= 1) {
            const j = Math.floor(random() * (i + 1));
            const x = out[i];
            out[i] = out[j];
            out[j] = x;
          }
          return out;
        },
        keys: function (o) { return o && typeof o === 'object' ? Object.keys(o) : []; },
        values: function (o) { return arr(o); },
        zip: function (a, b) { return arr(a).map(function (x, i) { return [x, get(arr(b), i)]; }); },

        // data
        groupby: groups,
        top: function (list, n, by) { return sorted(list, by, 'desc').slice(0, num(n) || 5); },
        cumulative: function (list, by) {
          let total = 0;
          return arr(list).map(function (x, i) { total += num(call(by, x, i)) || 0; return total; });
        },
        movingavg: function (list, n, by) {
          const all = arr(list).map(function (x, i) { return num(call(by, x, i)); });
          const size = Math.max(1, Math.round(num(n)) || 1);
          return all.map(function (_, i) { return i + 1 < size ? null : sum(all.slice(i + 1 - size, i + 1)) / size; });
        },
        histogram: function (list, bins, by) {
          const all = values(list, by);
          if (!all.length) return [];
          const n = Math.max(1, Math.min(60, Math.round(num(bins)) || 10));
          const lo = Math.min.apply(null, all);
          const size = (Math.max.apply(null, all) - lo) / n || 1;
          const out = F.range(n).map(function (i) { return { label: show(round(lo + i * size, 2)) + '–' + show(round(lo + (i + 1) * size, 2)), from: lo + i * size, to: lo + (i + 1) * size, count: 0 }; });
          all.forEach(function (x) { out[Math.min(n - 1, Math.floor((x - lo) / size))].count += 1; });
          return out;
        },
        // {columns, rows} for a table: one row per `row`, one column per `column`, sums of `value`.
        pivot: function (list, row, column, value) {
          const cols = groups(list, column);
          return {
            columns: [''].concat(cols.map(function (c) { return c.label; })),
            rows: groups(list, row).map(function (r) {
              return [r.label].concat(cols.map(function (c) {
                const cell = r.items.filter(function (x, i) { return same(call(column, x, i), c.key); });
                return value === undefined ? cell.length : sum(cell, value);
              }));
            })
          };
        },

        // text
        format: format,
        tofixed: function (x, digits) { return format(x, num(digits)); },
        tolocalestring: function (x) { return format(x); },
        tostring: function (x) { return show(x); },
        text: function (x) { return show(x); },
        join: function (list, sep) { return arr(list).map(show).join(sep === undefined ? ', ' : String(sep).slice(0, 40)).slice(0, MAX_TEXT); },
        split: function (s, sep) { return String(s === null ? '' : s).split(sep === undefined ? ',' : String(sep)).slice(0, MAX_LIST).map(function (x) { return x.trim(); }); },
        replace: function (s, a, b) { return String(s === null ? '' : s).split(String(a)).join(String(b).slice(0, 200)).slice(0, MAX_TEXT); },
        trim: function (s) { return String(s === null || s === undefined ? '' : s).trim(); },
        upper: function (s) { return String(s === null ? '' : s).toUpperCase(); },
        lower: function (s) { return String(s === null ? '' : s).toLowerCase(); },
        pad: function (x, n) { return String(x).padStart(Math.min(200, num(n) || 2), '0'); },
        capitalize: function (s) { const t = String(s === null ? '' : s); return t.charAt(0).toUpperCase() + t.slice(1); },
        startswith: function (s, x) { return String(s).startsWith(String(x)); },
        endswith: function (s, x) { return String(s).endsWith(String(x)); },
        padstart: function (s, n, x) { return String(s).padStart(Math.min(200, num(n)), x === undefined ? ' ' : String(x)); },
        // plural(3, "item", "items") = "3 items"
        plural: function (n, one, many) { return show(num(n)) + ' ' + (num(n) === 1 ? one : many === undefined ? one + 's' : many); },
        duration: function (minutes) {
          const m = Math.round(num(minutes));
          const h = Math.floor(m / 60);
          return (h ? h + ' h' : '') + (h && m % 60 ? ' ' : '') + (m % 60 || !h ? (m % 60) + ' min' : '');
        },
        'default': function (x, other) { return x === null || x === undefined || x === '' || (typeof x === 'number' && Number.isNaN(x)) ? other : x; },
        'if': function (test, yes, no) { return test ? yes : no; },
        // settle(people, p => p.paid - share): who pays whom, [{from, to, amount}]. Positive = is owed money.
        settle: function (list, by) {
          const all = arr(list).map(function (x, i) { return { name: x && typeof x === 'object' ? show(x.name === undefined ? x.label : x.name) : show(x), left: Math.round(num(call(by, x, i)) * 100) }; })
            .filter(function (p) { return isNum(p.left); });
          const pay = all.filter(function (p) { return p.left < 0; }).sort(function (a, b) { return a.left - b.left; });
          const get = all.filter(function (p) { return p.left > 0; }).sort(function (a, b) { return b.left - a.left; });
          const out = [];
          for (let i = 0, k = 0; i < pay.length && k < get.length;) {
            const cents = Math.min(-pay[i].left, get[k].left);
            // One cent is only rounding.
            if (cents > 1) out.push({ from: pay[i].name, to: get[k].name, amount: cents / 100 });
            pay[i].left += cents;
            get[k].left -= cents;
            if (!pay[i].left) i += 1;
            if (!get[k].left) k += 1;
          }
          return out;
        },
        lerp: function (a, b, t) { return num(a) + (num(b) - num(a)) * num(t); },
        mixcolor: function (a, b, t) {
          const x = rgb(a);
          const y = rgb(b);
          if (!x || !y) return a;
          const k = Math.max(0, Math.min(1, num(t)));
          return '#' + x.map(function (v, i) { return Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0'); }).join('');
        },

        // dates, as YYYY-MM-DD
        today: function () {
          const d = new Date();
          return iso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
        },
        formatdate: function (v, style) {
          const d = date(v);
          if (Number.isNaN(d.getTime())) return '';
          const opts = {
            weekday: { weekday: 'long' }, month: { month: 'long', year: 'numeric' }, year: { year: 'numeric' },
            long: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, short: { day: 'numeric', month: 'short' }
          }[style] || { day: 'numeric', month: 'short', year: 'numeric' };
          return d.toLocaleDateString(undefined, Object.assign({ timeZone: 'UTC' }, opts));
        },
        now: function () { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); },
        adddays: function (v, n) { return iso(new Date(date(v).getTime() + num(n) * DAY)); },
        addmonths: addMonths,
        daysbetween: function (a, b) { return Math.round((date(b) - date(a)) / DAY); },
        monthsbetween: function (a, b) {
          const x = date(a);
          const y = date(b);
          return (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + y.getUTCMonth() - x.getUTCMonth() - (y.getUTCDate() < x.getUTCDate() ? 1 : 0);
        },
        startof: function (v, unit) {
          const d = date(v);
          if (Number.isNaN(d.getTime())) return null;
          if (unit === 'week') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
          else d.setUTCDate(1);
          if (unit === 'year') d.setUTCMonth(0);
          return iso(d);
        }
      };
      Object.assign(F, {
        touppercase: F.upper, tolowercase: F.lower, size: F.count, length: F.count, add: F.append, push: F.append, pluck: F.map, any: F.some, all: F.every,
        contains: F.includes, coalesce: F['default'], currency: function (x, code) { return format(x, code || 'EUR'); }, without: F.remove,
        prepend: function (list, x) { return [x].concat(arr(list)).slice(0, MAX_LIST); },
        take: function (list, n) { return arr(list).slice(0, Math.max(0, num(n))); },
        // pick(item, "name", "price") keeps only those fields.
        pick: function (o) {
          const out = {};
          Array.prototype.slice.call(arguments, 1).reduce(function (a, b) { return a.concat(b); }, []).forEach(function (k) { if (o && !unsafe(String(k)) && has(o, k)) out[k] = o[k]; });
          return out;
        }
      });
      return F;
    }

    // ---------- running ----------

    // state: the widget's data. computed: { name: expression }, recalculated on every render.
    // effects: { ask, copy, open, reset, ... } for actions only.
    function create(state, computed, effects) {
      const env = {
        state: state, computed: computed || {}, done: new Map(), busy: new Set(), steps: 0, acting: false, seed: 1,
        // Drawing must give the same result every time; only actions are really random.
        random: function () {
          if (env.acting) return Math.random();
          env.seed = (env.seed * 16807) % 2147483647;
          return env.seed / 2147483647;
        }
      };
      const F = library(env);
      const wrong = new Map(); // unknown names and functions met while drawing

      function begin() {
        env.done.clear();
        env.busy.clear();
        env.steps = 0;
        env.seed = 20011;
        wrong.clear();
      }

      function find(scope, name) {
        for (let s = scope; s; s = s.up) if (has(s.vars, name)) return s;
        return null;
      }

      function read(name, scope) {
        const local = find(scope, name);
        if (local) return local.vars[name];
        if (has(env.computed, name)) {
          if (env.done.has(name)) return env.done.get(name);
          if (env.busy.has(name)) return null; // defined by itself
          env.busy.add(name);
          let v;
          try { v = resolve(env.computed[name], null, true); } catch (_) { v = null; }
          env.busy.delete(name);
          env.done.set(name, v);
          return v;
        }
        if (has(env.state, name)) return env.state[name];
        if (name === 'PI') return Math.PI;
        if (!env.acting && !has(F, name.toLowerCase())) wrong.set(name, { name: name });
        return null;
      }

      function knows(name, scope) {
        return Boolean(find(scope, name)) || has(env.computed, name) || has(env.state, name);
      }

      function write(to, value, scope) {
        const v = copy(value);
        if (to.t === 'id') {
          const local = find(scope, to.v);
          if (local) {
            // The loop's own item: change it in its list.
            const ref = local.refs && local.refs[to.v];
            if (ref) ref.list[ref.at] = v;
            local.vars[to.v] = v;
          } else if (!has(env.computed, to.v) && !unsafe(to.v)) {
            env.state[to.v] = v;
          }
        } else {
          const o = ev(to.o, scope);
          const k = ev(to.k, scope);
          if (Array.isArray(o)) {
            if (Number.isInteger(num(k)) && num(k) >= 0 && num(k) <= o.length && o.length < MAX_LIST) o[num(k)] = v;
          } else if (o && typeof o === 'object' && !unsafe(String(k))) {
            o[k] = v;
          }
        }
        env.done.clear();
        return v;
      }

      function ev(n, scope) {
        env.steps += 1;
        if (env.steps > MAX_STEPS) throw new Error('Too much work in one expression');
        switch (n.t) {
          case 'val': return n.v;
          case 'id': return read(n.v, scope);
          case 'get': return get(ev(n.o, scope), ev(n.k, scope));
          case 'not': return !truth(ev(n.v, scope));
          case 'neg': return -num(ev(n.v, scope));
          case 'if': return truth(ev(n.test, scope)) ? ev(n.yes, scope) : ev(n.no, scope);
          case 'tpl': return n.parts.map(function (p) { return show(ev(p, scope)); }).join('').slice(0, MAX_TEXT);
          case 'list': {
            const out = [];
            n.items.forEach(function (x) {
              if (x.t === 'all') Array.prototype.push.apply(out, arr(ev(x.v, scope)));
              else out.push(ev(x, scope));
            });
            return out;
          }
          case 'map': {
            const out = {};
            n.items.forEach(function (x) {
              if (x.t === 'all') Object.assign(out, ev(x.v, scope));
              else if (!unsafe(x.k)) out[x.k] = ev(x.v, scope);
            });
            return out;
          }
          case 'fn': {
            const fn = function () {
              const vars = {};
              for (let i = 0; i < n.names.length; i += 1) vars[n.names[i]] = arguments[i] === undefined ? null : arguments[i];
              return ev(n.body, { vars: vars, up: scope });
            };
            fn.arity = n.names.length;
            return fn;
          }
          case 'set': return env.acting ? write(n.to, ev(n.v, scope), scope) : null;
          case 'call': return invoke(n, scope);
          default: return binary(n, scope);
        }
      }

      const truth = function (v) { return Array.isArray(v) ? v.length > 0 : Boolean(v); };

      function binary(n, scope) {
        const a = ev(n.a, scope);
        if (n.op === '&&') return truth(a) ? ev(n.b, scope) : a;
        if (n.op === '||') return truth(a) ? a : ev(n.b, scope);
        if (n.op === '??') return a === null || a === undefined ? ev(n.b, scope) : a;
        const b = ev(n.b, scope);
        switch (n.op) {
          case '==': case '===': return same(a, b);
          case '!=': case '!==': return !same(a, b);
          case '+':
            if (Array.isArray(a) && Array.isArray(b)) return a.concat(b).slice(0, MAX_LIST);
            return typeof a === 'string' || typeof b === 'string' ? (show(a) + show(b)).slice(0, MAX_TEXT) : num(a) + num(b);
          case '-': return num(a) - num(b);
          case '*': return num(a) * num(b);
          case '/': return num(b) === 0 ? null : num(a) / num(b);
          case '%': return num(b) === 0 ? null : num(a) % num(b);
          case '**': return Math.pow(num(a), num(b));
          default: {
            const text = typeof a === 'string' && typeof b === 'string' && !(isNum(num(a)) && isNum(num(b)));
            const x = text ? a : num(a);
            const y = text ? b : num(b);
            return n.op === '<' ? x < y : n.op === '>' ? x > y : n.op === '<=' ? x <= y : x >= y;
          }
        }
      }

      function invoke(n, scope) {
        const key = n.name.toLowerCase();
        const known = has(F, key);
        if (!known) {
          if (!effects || !has(effects, key)) wrong.set(key + '(', { fn: n.name });
          else if (env.acting) return effects[key].apply(null, n.args.map(function (a) { return key === 'reset' && a.t === 'id' ? a.v : ev(a, scope); }));
          return null;
        }
        const args = n.args.map(function (a) { return ev(a, scope); });
        // people.push(x) in an action changes the list, as in JavaScript.
        if (env.acting && key === 'push' && n.args[0] && (n.args[0].t === 'id' || n.args[0].t === 'get')) return write(n.args[0], F.append.apply(null, args), scope);
        const out = F[key].apply(null, args);
        return out === undefined || (typeof out === 'number' && Number.isNaN(out)) ? null : out;
      }

      // A string with {…} becomes its value; lists and objects are resolved inside. `bare` reads a
      // string without braces as an expression too.
      function resolve(value, scope, bare, depth) {
        if (typeof value === 'string') {
          const parts = pieces(value).map(function (p) { return p.t !== 'script' ? p : reads(p.node, scope) ? p.node : p.raw; });
          if (bare && !parts.some(function (p) { return typeof p !== 'string'; })) {
            try { return ev(parse(value), scope); } catch (_) { return value; }
          }
          if (parts.length === 1 && typeof parts[0] !== 'string') return safe(parts[0], scope);
          return parts.map(function (p) { return typeof p === 'string' ? p : show(safe(p, scope)); }).join('');
        }
        if (value && typeof value === 'object') {
          if ((depth || 0) > 8) return null;
          if (Array.isArray(value)) return value.map(function (v) { return resolve(v, scope, false, (depth || 0) + 1); });
          const out = {};
          Object.keys(value).forEach(function (k) { if (!unsafe(k)) out[k] = resolve(value[k], scope, false, (depth || 0) + 1); });
          return out;
        }
        return value;
      }
      function reads(node, scope) {
        if (!node || typeof node !== 'object') return false;
        return (node.t === 'id' && knows(node.v, scope)) || Object.keys(node).some(function (k) { return reads(node[k], scope); });
      }
      function safe(node, scope) {
        try { return ev(node, scope); } catch (_) { return null; }
      }

      // Runs what a button does: text, or a list of texts.
      function act(code, scope) {
        env.acting = true;
        env.steps = 0;
        env.done.clear();
        try {
          (Array.isArray(code) ? code : [code]).forEach(function (c) {
            parseActions(String(c || '').replace(/^\s*\{([\s\S]*)\}\s*$/, '$1')).forEach(function (n) { ev(n, scope); });
          });
        } finally {
          env.acting = false;
        }
      }
      function assign(path, value, scope) {
        env.acting = true;
        env.steps = 0;
        try { write(parse(String(path).replace(/^\s*\{([\s\S]*)\}\s*$/, '$1')), value, scope); } finally { env.acting = false; }
      }

      return { begin: begin, resolve: resolve, act: act, assign: assign, knows: knows, truth: truth, functions: Object.keys(F),
        add: function (more) { Object.assign(F, more); }, problems: function () { return Array.from(wrong.values()).filter(function (p) { return /^\w+$/.test(p.name || p.fn); }); } };
    }

    // ---------- which old node each new one continues ----------

    // For each node of `after`, the index in `before` of the one it takes the place of, or -1. A
    // component is the one of the same `key` (its place in the spec), so one that appears or goes away
    // leaves the others alone. A `group` (questions in one panel) is the one it shares a question with:
    // `held(node)` says which question the user is in. The rest go in order. Indexes only grow, so
    // nothing in the page ever moves: moving an input or a frame would lose its focus or its content.
    function match(before, after, alike, held) {
      const keyed = new Map();
      const groups = new Map();
      before.forEach(function (o, i) {
        if (o.key !== undefined) keyed.set(o.key, i);
        if (o.group) (o.kids || []).forEach(function (k) { if (k.key !== undefined) groups.set(k.key, i); });
      });
      const holds = function (v, key) { return (v.kids || []).some(function (k) { return k.key === key; }); };
      const taken = new Set();
      const out = after.map(function (v) {
        let i;
        if (v.key !== undefined) i = keyed.get(v.key);
        else if (v.group) {
          const k = (v.kids || []).find(function (x) { return groups.has(x.key); });
          i = k && groups.get(k.key);
          if (i !== undefined && held) {
            const mine = held(before[i]);
            if (mine !== undefined && !holds(v, mine) && after.some(function (x) { return x.group && holds(x, mine); })) i = undefined;
          }
        }
        if (i === undefined || taken.has(i) || !alike(before[i], v)) return -1;
        taken.add(i);
        return i;
      });
      let last = -1;
      out.forEach(function (i, k) {
        if (i === -1) return;
        if (i < last) out[k] = -1;
        else last = i;
      });
      let next = before.length;
      const until = out.slice();
      for (let k = after.length - 1; k >= 0; k -= 1) {
        until[k] = next;
        if (out[k] !== -1) next = out[k];
      }
      last = -1;
      after.forEach(function (v, k) {
        if (out[k] === -1 && v.key === undefined && !v.group) {
          for (let i = last + 1; i < until[k]; i += 1) {
            if (before[i].key === undefined && !before[i].group && alike(before[i], v)) {
              out[k] = i;
              break;
            }
          }
        }
        if (out[k] !== -1) last = out[k];
      });
      return out;
    }

    // The width a flow needs to stand side by side without squeezing its blocks: whole words, and texts
    // of about four lines. Each block is { title, value, text, rich }; `labels` are those of the arrows.
    // Rounded up to one of the steps the stylesheet has; 0 when no place is wide enough.
    function sideWidth(blocks, labels) {
      const longest = function (s) { return String(s || '').split(/\s+/).reduce(function (m, w) { return Math.max(m, w.length); }, 0); };
      const block = blocks.reduce(function (m, b) {
        const text = String(b.text || '').length * 6.6;
        return Math.max(m, 26 + Math.max(longest(b.title) * 8.2, longest(b.value) * 12, longest(b.text) * 7, Math.min(text / 4 * 1.15, 200), b.rich ? 110 : 18));
      }, 0);
      const arrows = labels.reduce(function (sum, s) {
        return sum + 16 + Math.max(16, longest(s) * 6.6, Math.min(String(s || '').length * 6.6, 96));
      }, 0);
      const need = Math.max(200, Math.ceil((block * blocks.length + arrows) / 50) * 50);
      return need > 1400 ? 0 : need;
    }

    // The sign a text is, when it is nothing else: "-" -> "−", "vs" and names -> ''.
    function operator(text) {
      const s = String(text === null || text === undefined ? '' : text).trim();
      const usual = { '-': '−', '–': '−', '*': '×', '/': '÷', '->': '→', '-->': '→', '<-': '←', '<->': '↔', '=>': '⇒', '<=': '≤', '>=': '≥', '!=': '≠', '==': '=' }[s];
      return usual || (/^[+−×·÷=≠≈≡≤≥<>±∪∩∧∨⊕⊗∘←→↔↑↓⇐⇒⇔⟵⟶⟷]$/.test(s) ? s : '');
    }

    return { create: create, parse: parse, parseActions: parseActions, show: show, num: num, match: match, sideWidth: sideWidth, operator: operator };
  }

  T.giuUiLang = giuUiLang;
})(typeof globalThis !== 'undefined' ? globalThis : this);
