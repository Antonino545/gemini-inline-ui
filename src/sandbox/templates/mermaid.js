(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS } = T;

  // Mermaid "base" theme driven by our palette (light mode is derived by theme.js, which
  // remaps these hex values). The base theme computes every other shade from these, which
  // looks far cleaner than Mermaid's built-in "dark" theme with a few overrides.
  const THEME_VARIABLES = {
    darkMode: true,
    background: '#1b1c1d',
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontSize: '14px',
    primaryColor: '#282a2c',
    primaryTextColor: '#e3e3e3',
    primaryBorderColor: '#4a4d50',
    secondaryColor: '#16232f',
    secondaryTextColor: '#e3e3e3',
    secondaryBorderColor: '#38bdf8',
    tertiaryColor: '#1b1c1d',
    tertiaryTextColor: '#e3e3e3',
    tertiaryBorderColor: '#4a4d50',
    lineColor: '#9aa0a6',
    textColor: '#e3e3e3',
    mainBkg: '#282a2c',
    nodeBorder: '#4a4d50',
    nodeTextColor: '#e3e3e3',
    clusterBkg: '#1b1c1d',
    clusterBorder: '#4a4d50',
    titleColor: '#e3e3e3',
    edgeLabelBackground: '#1b1c1d',
    noteBkgColor: '#37393b',
    noteTextColor: '#e3e3e3',
    noteBorderColor: '#4a4d50',
    actorBkg: '#282a2c',
    actorBorder: '#4a4d50',
    actorTextColor: '#e3e3e3',
    signalColor: '#9aa0a6',
    signalTextColor: '#e3e3e3',
    // Gantt: the base theme falls back to white bands and light grey grid lines.
    sectionBkgColor: '#282a2c',
    sectionBkgColor2: '#16232f',
    altSectionBkgColor: '#1b1c1d',
    gridColor: '#37393b',
    excludeBkgColor: '#1b1c1d',
    taskBkgColor: '#3b2f63',
    taskBorderColor: '#8b5cf6',
    taskTextColor: '#e3e3e3',
    taskTextLightColor: '#e3e3e3',
    taskTextDarkColor: '#e3e3e3',
    taskTextOutsideColor: '#e3e3e3',
    taskTextClickableColor: '#c4b5fd',
    activeTaskBkgColor: '#1f3350',
    activeTaskBorderColor: '#38bdf8',
    doneTaskBkgColor: '#37393b',
    doneTaskBorderColor: '#4a4d50',
    critBkgColor: '#5c2430',
    critBorderColor: '#f87171',
    todayLineColor: '#f87171'
  };

  // Gantt options, drawn at the widget's width so its text isn't scaled down. Wide widgets get
  // a column for the section names; narrow ones (a normal Gemini chat) give that space to the
  // timeline and list the sections in a legend. Embedded in the widget as source.
  // `zoom` is the text size chosen with the - and + buttons: it changes text, bars and rows, and
  // the plan keeps filling the width. `fitHeight` (the Fit button in fullscreen) is the height
  // the drawing must have: rows, and text if needed, adapt to it.
  function ganttLayout(code, boxWidth, boxHeight, zoom, fitHeight) {
    const rows = String(code || '').split('\n').filter(function (line) {
      return /:/.test(line) && !/^\s*(?:%%|title\b|dateFormat\b|axisFormat\b|tickInterval\b|excludes\b|includes\b|todayMarker\b|section\b|acc\w+|click\b)/i.test(line);
    }).length;
    // Fullscreen: the whole plan fits when it can, with rows spread over the height (about 250px
    // go to the title, dates and buttons).
    const roomy = boxWidth >= 1000;
    // 86px of a drawing are not rows: dates and the Today label.
    const fitRow = fitHeight ? Math.max(14, Math.min(90, Math.floor((fitHeight - 86) / Math.max(1, rows)))) : 0;
    // Fitted text is as large as its row allows.
    const size = fitRow ? Math.max(9, Math.min(16, Math.round(fitRow * 0.6))) / 13 : zoom || 1;
    const least = Math.round((roomy ? 28 : 38) * size);
    const row = fitRow ? fitRow : roomy ? Math.max(least, Math.min(56, Math.floor((boxHeight - 250) / Math.max(1, rows)) || 0)) : least;
    const bar = Math.min(Math.round(28 * size), row - (fitRow && row < 24 ? 3 : 6));
    const font = Math.round(13 * size);
    const names = String(code || '').match(/^[ \t]*section[ \t]+.+$/gm) || [];
    const longest = names.reduce(function (max, line) {
      return Math.max(max, line.replace(/^[ \t]*section[ \t]+/, '').trim().length);
    }, 0);
    const column = longest > 0 && boxWidth >= 700;
    return {
      useMaxWidth: false,
      useWidth: Math.max(480, Math.round(boxWidth) - 32),
      leftPadding: column ? Math.min(280, Math.round(longest * font * 0.555) + 38) : 20,
      rightPadding: 24,
      topPadding: 56, // Mermaid always draws the dates 50px from the bottom
      topAxis: roomy, // the bottom dates may be below the fold
      barHeight: bar,
      barGap: row - bar,
      fontSize: font,
      textScale: size,
      sectionFontSize: font
    };
  }

  // Mermaid ends a task's name at its first colon, so "Maths: exercises :2026-12-02, 10d" fails
  // with "Invalid date". Colons that belong to a name become a lookalike (U+2236), which
  // showColons turns back for display.
  function fixGanttColons(code) {
    const TAG = /^(?:done|active|crit|milestone|vert)$/i;
    const ID = /^[A-Za-z_][\w-]*$/;
    const REF = /^(?:after|until)\s+[\w-]+(?:\s+[\w-]+)*$/i;
    const LENGTH = /^\d+(?:\.\d+)?(?:ms|[smhdwMy])$/;
    const DATE = /^\d[\d/.:T -]*$|^\d{1,2} [A-Za-z]{3,9} \d{4}$/;
    const isTime = function (part) { return REF.test(part) || LENGTH.test(part) || DATE.test(part); };
    const isData = function (text) {
      const parts = text.split(',').map(function (x) { return x.trim(); });
      return isTime(parts[parts.length - 1]) &&
        parts.every(function (x) { return TAG.test(x) || ID.test(x) || isTime(x); });
    };
    const swap = function (text) { return text.replace(/:/g, '∶'); };
    let inGantt = false;
    return String(code || '').split('\n').map(function (line) {
      if (/^\s*gantt\b/.test(line)) { inGantt = true; return line; }
      if (!inGantt || /^\s*(?:%%|title\b|dateFormat\b|axisFormat\b|tickInterval\b|excludes\b|includes\b|todayMarker\b|weekday\b|weekend\b|acc\w+|click\b)/.test(line)) return line;
      if (/^\s*section\b/.test(line)) return swap(line);
      for (let at = line.indexOf(':'); at !== -1; at = line.indexOf(':', at + 1)) {
        if (isData(line.slice(at + 1))) return swap(line.slice(0, at)) + line.slice(at);
      }
      return line;
    }).join('\n');
  }

  // "A[Call f(x)]" doesn't parse: Mermaid wants quotes around a label with brackets in it. Tried only
  // when the diagram as written fails.
  function quoteLabels(code) {
    if (!/^\s*(?:%%[^\n]*\n\s*)*(?:flowchart|graph)\b/.test(String(code || ''))) return String(code || '');
    const quote = function (s) { return '"' + s.trim().replace(/"/g, '#quot;') + '"'; };
    return String(code).split('\n').map(function (line) {
      if (/^\s*(?:%%|subgraph\b|end\b|style\b|classDef\b|class\b|click\b|linkStyle\b|direction\b)/.test(line)) return line;
      return line
        // The label ends at the bracket before an arrow, a separator or the end of the line. Not the
        // brackets of other shapes: [(database)], [[box]], [/slanted/], {{hexagon}}.
        .replace(/([\w-]+)\[(?!["([/\\])([^\n]*?)\](?=\s*(?:$|;|&|:::|--|==|-\.|<|~~~))/g, function (m, id, s) { return /[(){}[\]"<>|]/.test(s) ? id + '[' + quote(s) + ']' : m; })
        .replace(/([\w-]+)\{(?!["{])([^\n]*?)\}(?=\s*(?:$|;|&|:::|--|==|-\.|<|~~~))/g, function (m, id, s) { return /[()[\]"<>|]/.test(s) ? id + '{' + quote(s) + '}' : m; })
        .replace(/\|(?!")([^|\n]*)\|/g, function (m, s) { return /[(){}[\]"]/.test(s) ? '|' + quote(s) + '|' : m; });
    }).join('\n');
  }

  // Whether a gantt has at least one task: a line with a name and its data.
  function ganttHasTasks(code) {
    return String(code || '').split('\n').some(function (l) {
      return /\S\s*:\s*\S/.test(l) && !/^\s*(?:%%|title\b|dateFormat\b|axisFormat\b|tickInterval\b|excludes\b|includes\b|todayMarker\b|section\b|acc\w+|click\b)/.test(l);
    });
  }

  // Puts each task's data in the order Mermaid needs (tags, id, start, end): it crashes on
  // ":Maths, crit, milestone, 2027-01-15, 0d" because the tags aren't first. An id used as a
  // label on many tasks is returned in `groups` (one entry per task, in order) and dropped,
  // unless another task refers to it with after/until.
  function fixGanttData(code) {
    const TAG = /^(?:done|active|crit|milestone|vert)$/i;
    const ID = /^[A-Za-z_][\w-]*$/;
    const REF = /^(?:after|until)\s/i;
    const SETTING = /^\s*(?:%%|title\b|dateFormat\b|axisFormat\b|tickInterval\b|excludes\b|includes\b|todayMarker\b|weekday\b|weekend\b|section\b|acc\w+|click\b|gantt\b)/;
    const text = String(code || '');
    const groups = [];
    if (!/^\s*gantt\b/m.test(text)) return { code: text, groups: groups };
    const referred = {};
    (text.match(/\b(?:after|until)\s+[\w-]+(?:[ ,]+[\w-]+)*/gi) || []).forEach(function (m) {
      m.split(/[\s,]+/).slice(1).forEach(function (id) { referred[id] = true; });
    });
    const used = {};
    let inGantt = false;
    const out = text.split('\n').map(function (line) {
      if (/^\s*gantt\b/.test(line)) { inGantt = true; return line; }
      const at = line.indexOf(':');
      if (!inGantt || at === -1 || SETTING.test(line)) return line;
      const tags = [];
      const ids = [];
      const times = [];
      line.slice(at + 1).split(',').map(function (x) { return x.trim(); }).forEach(function (part) {
        if (!part) return;
        if (TAG.test(part)) tags.push(part.toLowerCase());
        // "after a, b" is one reference to two tasks.
        else if (ID.test(part) && times.length && REF.test(times[times.length - 1]) && referred[part]) times[times.length - 1] += ' ' + part;
        else if (ID.test(part)) ids.push(part);
        else times.push(part);
      });
      groups.push(ids[0] || '');
      if (!times.length) return line; // no date at all: reported, not guessed
      // Start, end and a length: the end is enough.
      const kept = times.length > 2 ? times.slice(0, 2) : times;
      const id = ids.find(function (x) { return referred[x] && !used[x]; });
      if (id) used[id] = true;
      return line.slice(0, at + 1) + tags.concat(id ? [id] : [], kept).join(', ');
    }).join('\n');
    return { code: out, groups: groups };
  }

  function showColons(text) {
    return String(text || '').replace(/∶/g, ':');
  }

  // A clearer message for a date Mermaid can't read: where it is and what a right one looks like.
  function ganttDateError(message, code) {
    const m = /invalid date:?\s*(.*)/i.exec(String(message || ''));
    if (!m && /Cannot read propert/i.test(String(message || ''))) {
      // Mermaid fails like this on a task without dates.
      const line = String(code || '').split('\n').find(function (l) {
        return /:/.test(l) && !/\d/.test(l.slice(l.lastIndexOf(':'))) && !/\b(?:after|until)\s/.test(l) &&
          !/^\s*(?:%%|title\b|dateFormat\b|axisFormat\b|tickInterval\b|excludes\b|includes\b|todayMarker\b|section\b|acc\w+|click\b)/.test(l);
      });
      return line ? 'This task has no date: "' + line.trim() + '". A task looks like: Task name :2026-12-02, 10d' : null;
    }
    if (!m) return null;
    const bad = showColons(m[1]).trim();
    const lines = String(code || '').split('\n');
    const format = (/^\s*dateFormat\s+(.+?)\s*$/m.exec(String(code || '')) || [])[1] || 'YYYY-MM-DD';
    const index = bad ? lines.findIndex(function (l) { return l.indexOf(bad) !== -1 && !/^\s*(?:title|dateFormat)\b/.test(l); }) : -1;
    const example = format === 'YYYY-MM-DD' ? '2026-12-02' : format;
    return 'Can\'t read the date "' + bad + '"' + (index === -1 ? '' : ' in "' + lines[index].trim() + '"') +
      '. This plan uses ' + format + ', so a task looks like: Task name :' + example + ', 10d';
  }

  // Where a label that doesn't fit its bar goes, and the room it has there: the right if it
  // fits, else the left without running over the section names, else the roomier side.
  function ganttLabelSide(bar, textWidth, totalWidth, leftPadding) {
    const right = totalWidth - (bar.x + bar.width) - 8;
    const left = bar.x - leftPadding - 8;
    const side = textWidth <= right ? 'right' : textWidth <= left || left > right ? 'left' : 'right';
    return { side: side, room: side === 'right' ? right : left };
  }

  // Calendar days from a to b (b later = positive), whatever the time of day or clock change.
  function ganttDays(a, b) {
    const day = function (d) { return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
    return Math.round((day(b) - day(a)) / 86400000);
  }

  // What the hover box says about one task. Mermaid's end is exclusive: a task ending at
  // midnight was last active the day before.
  function ganttInfo(task, now, locale) {
    const plural = function (n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); };
    const start = task.startTime;
    const end = task.endTime;
    const hours = (end - start) / 3600000;
    const atMidnight = !(end.getHours() || end.getMinutes());
    const last = atMidnight && end > start ? new Date(end.getTime() - 1) : end;
    const date = function (d) { return d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' }); };
    const time = function (d) { return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }); };
    const until = ganttDays(now, start);
    const left = ganttDays(now, last);

    if (task.milestone) {
      return {
        when: date(start),
        status: until === 0 ? 'Today' : until > 0 ? 'In ' + plural(until, 'day') : plural(-until, 'day') + ' ago'
      };
    }
    const timed = hours < 24 && !(atMidnight && !(start.getHours() || start.getMinutes()));
    const days = ganttDays(start, last) + 1 - (task.off || 0); // days off inside it don't count
    const when = timed
      ? date(start) + ', ' + time(start) + ' – ' + time(end)
      : (days > 1 ? date(start) + ' – ' + date(last) : date(start)) + ' · ' + plural(days, 'day');
    let status;
    if (task.done) status = 'Done';
    else if (now >= end) status = left === 0 ? 'Ended today' : 'Ended ' + plural(-left, 'day') + ' ago';
    else if (now < start) status = until === 0 ? 'Starts today' : 'Starts in ' + plural(until, 'day');
    else status = left === 0 ? 'Last day' : plural(left, 'day') + ' left';
    return { when: when, status: status };
  }

  // The next milestones, or the end of the plan when it has none.
  function ganttCountdowns(tasks, now) {
    const word = function (n) { return n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days'; };
    const milestones = tasks
      .filter(function (t) { return t.milestone && !t.done && ganttDays(now, t.startTime) >= 0; })
      .sort(function (a, b) { return a.startTime - b.startTime; })
      .slice(0, 8)
      .map(function (t) { return { label: t.task, text: word(ganttDays(now, t.startTime)), section: t.section, crit: Boolean(t.crit), task: t.task, group: t.group }; });
    if (milestones.length || tasks.some(function (t) { return t.milestone; })) return milestones;
    const end = new Date(Math.max.apply(null, tasks.map(function (t) { return t.endTime.getTime(); })) - 1);
    const left = ganttDays(now, end);
    return tasks.length && left >= 0 ? [{ label: 'Plan ends', text: word(left), section: '', crit: false, task: '' }] : [];
  }

  // Fill and line colour per section. Runs inside the widget.
  function ganttColours() {
    return [
      ['#3b2f63', '#8b5cf6'], ['#15394a', '#22d3ee'], ['#143d30', '#34d399'],
      ['#4a3812', '#fbbf24'], ['#4d2140', '#f472b6'], ['#1f3350', '#3b82f6']
    ];
  }

  // Colours chosen by the author in a comment, which Mermaid ignores:
  //   %% colors: Maths=blue, Physics=green, Rest=gray, Lab=#ff8800
  // Each key is text found in a task or section name.
  function ganttColourRules(code) {
    const NAMED = {
      purple: ['#3b2f63', '#8b5cf6'], cyan: ['#15394a', '#22d3ee'], green: ['#143d30', '#34d399'],
      yellow: ['#4a3812', '#fbbf24'], pink: ['#4d2140', '#f472b6'], blue: ['#1f3350', '#3b82f6'],
      red: ['#4a1f28', '#f87171'], orange: ['#4a2a14', '#fb923c'], teal: ['#123f3d', '#2dd4bf'],
      gray: ['#37393b', '#9aa0a6']
    };
    const ALIAS = { violet: 'purple', amber: 'yellow', grey: 'gray' };
    const rules = [];
    (String(code || '').match(/^[ \t]*%%[ \t]*colou?rs?[ \t]*:.*$/gim) || []).forEach(function (line) {
      line.slice(line.indexOf(':') + 1).split(',').forEach(function (pair) {
        const at = pair.lastIndexOf('=');
        if (at === -1) return;
        const key = pair.slice(0, at).trim().replace(/^["']|["']$/g, '');
        const value = pair.slice(at + 1).trim().toLowerCase();
        const named = NAMED[ALIAS[value] || value];
        const hex = /^#[0-9a-f]{6}$/.test(value) ? [value, value] : null;
        const parts = hex ? [1, 3, 5].map(function (i) { return parseInt(value.slice(i, i + 2), 16); }) : [];
        // Any colourless hex is gray, which means rest.
        const grayHex = hex && Math.max.apply(null, parts) - Math.min.apply(null, parts) < 36;
        if (key && key.length <= 60 && rules.length < 20 && (named || hex)) {
          rules.push({ key: key, name: named ? ALIAS[value] || value : grayHex ? 'gray' : value, colour: named || (grayHex ? NAMED.gray : hex), tint: !named && !grayHex });
        }
      });
    });
    return rules;
  }

  // Does a key name something in this text? Whole words, spaces and case ignored: "SmartGrids"
  // is in "Smart Grids oral", but "OP" is not in "optional". Keys of 4+ letters may be the start
  // of a word ("Math" in "Maths").
  function ganttKeyIn(text, key) {
    return ganttKeyAt(text, key) !== -1;
  }

  // Which word of the text the key starts at, or -1.
  function ganttKeyAt(text, key) {
    const split = function (x) {
      return String(x || '').toLowerCase().normalize('NFKC').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    };
    const words = split(text);
    const wanted = split(key).join('');
    if (!wanted) return -1;
    return words.findIndex(function (_, start) {
      let joined = '';
      for (let i = start; i < words.length && joined.length < wanted.length; i += 1) joined += words[i];
      return joined === wanted || (wanted.length >= 4 && joined.indexOf(wanted) === 0);
    });
  }

  // The key written as the task's id wins, then its name, then its section. When a name holds
  // several keys the first word decides: "Exercises on theory" is about exercises.
  function ganttRuleFor(rules, task) {
    const earliest = function (text) {
      let best = null;
      let bestAt = -1;
      rules.forEach(function (r) {
        const at = ganttKeyAt(text, r.key);
        if (at !== -1 && (!best || at < bestAt)) {
          best = r;
          bestAt = at;
        }
      });
      return best;
    };
    const same = function (key) { return task.group && key.toLowerCase() === task.group.toLowerCase(); };
    return rules.find(function (r) { return same(r.key); }) ||
      earliest(task.task) || earliest(task.section);
  }

  // What to study in a task, written by the author in comments:
  //   %% topics: Maths theory = Limits; Derivatives; Integrals
  // Returns the topics of a task by its name (case, spaces and punctuation ignored).
  function ganttTopics(code) {
    const plain = function (x) { return String(x || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ''); };
    const topics = Object.create(null);
    (String(code || '').match(/^[ \t]*%%[ \t]*topics?[ \t]*:.*$/gim) || []).forEach(function (line) {
      const text = line.slice(line.indexOf(':') + 1);
      const at = text.indexOf('=');
      const name = at === -1 ? '' : plain(text.slice(0, at));
      if (!name) return;
      const list = text.slice(at + 1).split(';').map(function (x) { return x.trim(); }).filter(Boolean);
      topics[name] = (topics[name] || []).concat(list).slice(0, 20);
    });
    return function (name) { return topics[plain(name)] || []; };
  }

  // Adds section colours, the Today label, the countdown and the hover box to a drawn gantt.
  // Runs inside the widget: uses only its arguments, the functions above and document.
  function decorateGantt(svg, tasks, viewport, chips, head, showLegend, rules) {
    const now = new Date();
    const colours = ganttColours();
    const sections = [];
    tasks.forEach(function (t) { if (sections.indexOf(t.section) === -1) sections.push(t.section); });
    const colourOf = function (task) {
      const rule = ganttRuleFor(rules, task);
      return rule ? rule.colour : colours[Math.max(0, sections.indexOf(task.section)) % colours.length];
    };
    const byId = function (id) { return svg.querySelector('#' + CSS.escape(svg.id + '-' + id)); };

    // The title and, without a column for them, the section names are HTML so they can wrap.
    const title = svg.querySelector('.titleText');
    head.textContent = '';
    if (title && title.textContent) {
      const el = document.createElement('div');
      el.className = 'gantt-title';
      el.textContent = title.textContent;
      head.appendChild(el);
      title.style.display = 'none';
    }
    if (showLegend || rules.length) {
      const legend = document.createElement('div');
      legend.className = 'gantt-legend';
      const used = rules.filter(function (r) { return tasks.some(function (t) { return ganttRuleFor(rules, t) === r; }); });
      (used.length ? used.map(function (r) { return r.key; }) : sections.filter(Boolean)).forEach(function (name, i) {
        const item = document.createElement('span');
        item.className = 'gantt-legend-item';
        const dot = document.createElement('i');
        dot.style.background = used.length ? used[i].colour[1] : colourOf({ task: '', section: name })[1];
        item.appendChild(dot);
        item.appendChild(document.createTextNode(name));
        legend.appendChild(item);
      });
      head.appendChild(legend);
      if (showLegend) Array.prototype.forEach.call(svg.querySelectorAll('text.sectionTitle'), function (t) { t.style.display = 'none'; });
    }

    // Dates that would overlap the one before are left out.
    const edge = svg.getBoundingClientRect().right;
    const axes = svg.querySelectorAll('.grid');
    const offsetOf = function (axis) { return axis.transform.baseVal.length ? axis.transform.baseVal.getItem(0).matrix.f : 0; };
    Array.prototype.forEach.call(axes, function (axis, i) {
      const onTop = axes.length === 2 && offsetOf(axis) < offsetOf(axes[1 - i]);
      let lastRight = -Infinity;
      Array.prototype.forEach.call(axis.querySelectorAll('.tick text'), function (t) {
        if (onTop) t.style.transform = 'translateY(-10px)'; // off the first bar
        let r = t.getBoundingClientRect();
        if (r.right > edge) { // the last date would be cut off
          t.style.textAnchor = 'end';
          r = t.getBoundingClientRect();
        }
        if (r.left < lastRight + 8) t.style.display = 'none';
        else lastRight = r.right;
      });
    });

    let box = viewport.querySelector('.gantt-tip');
    if (!box) {
      box = document.createElement('div');
      box.className = 'gantt-tip';
      viewport.appendChild(box);
    }
    box.style.display = 'none';
    function line(className, text) {
      const el = document.createElement('div');
      el.className = className;
      el.textContent = text;
      box.appendChild(el);
    }
    function showTip(task, event) {
      const info = ganttInfo(task, new Date());
      box.textContent = '';
      line('gantt-tip-name', task.task);
      if (task.section && rules.length) line('', task.section);
      line('', info.when);
      line('gantt-tip-status', info.status);
      box.style.borderColor = colourOf(task)[1];
      box.style.display = 'block';
      const area = viewport.getBoundingClientRect();
      const x = event.clientX - area.left + 14;
      const y = event.clientY - area.top + 14;
      box.style.left = Math.max(4, Math.min(x, area.width - box.offsetWidth - 4)) + 'px';
      box.style.top = Math.max(4, y + box.offsetHeight > area.height ? y - box.offsetHeight - 24 : y) + 'px';
    }
    function hideTip() { box.style.display = 'none'; }

    tasks.forEach(function (task) {
      const rect = byId(task.id);
      if (!rect) return;
      const c = colourOf(task);
      const rule = ganttRuleFor(rules, task);
      // Critical (unless a colour was chosen) and done keep their own look; active is marked by a thicker line.
      if (!task.done && (!task.crit || rule)) {
        rect.style.fill = c[0];
        if (rule && rule.tint) rect.style.fillOpacity = 0.3;
        if (!task.crit) rect.style.stroke = c[1]; // critical keeps its red outline
      }
      if (task.active) rect.style.strokeWidth = '3.5px';
      [rect, byId(task.id + '-text')].forEach(function (el) {
        if (!el) return;
        el.style.pointerEvents = 'auto';
        el.addEventListener('pointermove', function (e) { if (!e.buttons || e.pointerType === 'touch') showTip(task, e); });
        el.addEventListener('pointerdown', function (e) { if (e.pointerType === 'touch') showTip(task, e); else hideTip(); });
        el.addEventListener('pointerleave', hideTip);
      });
    });

    const today = svg.querySelector('.today line, line.today');
    const x = today ? Number(today.getAttribute('x1')) : NaN;
    const width = svg.viewBox.baseVal.width;
    if (x > 0 && x < width) {
      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.textContent = 'Today';
      label.setAttribute('x', Math.min(width - 18, Math.max(18, x)));
      label.setAttribute('y', Number(today.getAttribute('y2')) + 13);
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('class', 'gantt-today');
      svg.appendChild(label);
    }

    chips.textContent = '';
    const countdowns = ganttCountdowns(tasks, now);
    const folded = countdowns.length > 4 ? countdowns.length - 3 : 0;
    countdowns.forEach(function (c, i) {
      const chip = document.createElement('span');
      chip.className = 'gantt-chip';
      chip.style.borderLeftColor = c.crit && !ganttRuleFor(rules, c) ? '#f87171' : colourOf(c)[1];
      chip.appendChild(document.createTextNode(c.label + ' '));
      const when = document.createElement('b');
      when.textContent = c.text;
      chip.appendChild(when);
      if (folded && i >= 3) chip.style.display = 'none';
      chips.appendChild(chip);
    });
    if (folded) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'gantt-more';
      more.textContent = '+ ' + folded + ' more';
      more.addEventListener('click', function () {
        Array.prototype.forEach.call(chips.children, function (c) { c.style.display = ''; });
        more.style.display = 'none';
      });
      chips.appendChild(more);
    }
    chips.style.display = chips.children.length ? 'flex' : 'none';
  }

  function buildMermaidHtml(mermaidCode) {
    const serializedCode = JSON.stringify(String(mermaidCode || '')).replace(/</g, '\\u003c');
    const serializedTheme = JSON.stringify(THEME_VARIABLES).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 12px; }
  .mermaid-bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; gap: 8px; flex-wrap: wrap; }
  .mermaid-btns { display: flex; gap: 6px; flex-wrap: wrap; }
  .mermaid-btns button {
    background: #282a2c; color: #e3e3e3; border: 1px solid #37393b;
    border-radius: 8px; padding: 5px 10px; font-size: 12px; cursor: pointer; font-family: inherit;
  }
  .mermaid-btns button:hover { background: #37393b; }
  .mermaid-btns button.active { border-color: #8b5cf6; background: #251e3e; }
  #viewport {
    width: 100%; height: 320px; overflow: hidden; position: relative;
    background: #1b1c1d; border: 1px solid #37393b; border-radius: 12px; cursor: grab;
    transition: height 150ms ease;
  }
  #viewport:active { cursor: grabbing; }
  #stage { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
  #stage svg { display: block; max-width: none !important; }
  /* Mermaid draws gantt grid lines in the text colour, ignoring gridColor. */
  #stage .grid .tick line { stroke: #37393b; }
  #stage .gantt-today { fill: #f87171; font-size: 12px; font-weight: 600; }
  #stage .grid .tick text { font-size: calc(12px * var(--gantt-text, 1)); }
  .gantt-title { color: #e3e3e3; font-size: 16px; font-weight: 600; margin-bottom: 6px; overflow-wrap: anywhere; }
  .gantt-legend { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-bottom: 8px; font-size: 12px; color: #c4c7c5; }
  .gantt-legend-item { display: inline-flex; align-items: center; gap: 6px; }
  .gantt-legend-item i { width: 10px; height: 10px; border-radius: 3px; }
  .gantt-chips { display: none; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
  .gantt-chip { background: #1b1c1d; color: #c4c7c5; border-left: 3px solid #8b5cf6; border-radius: 8px; padding: 4px 10px; font-size: 12px; }
  .gantt-more { background: #282a2c; color: #c4c7c5; border: 1px solid #37393b; border-radius: 8px; padding: 4px 10px; font: inherit; font-size: 12px; cursor: pointer; }
  .gantt-chip b { color: #e3e3e3; }
  .gantt-tip {
    position: absolute; display: none; z-index: 2; pointer-events: none; max-width: 260px;
    background: #282a2c; color: #c4c7c5; border: 1px solid #8b5cf6; border-radius: 8px; padding: 8px 10px; font-size: 12px;
  }
  ${T.PLAN_CSS}
  .gantt-tip-name { color: #e3e3e3; font-weight: 600; }
  .gantt-tip-status { color: #e3e3e3; margin-top: 2px; }
</style>
<script src="https://cdn.jsdelivr.net/npm/mermaid@11.17.2/dist/mermaid.min.js" integrity="sha384-EOXBFmc3gx5mb+vn0vPvvGqACToJD24hhacX5Yx+8NUUQrHIle/Qi5Bg9o3zKwW2" crossorigin="anonymous"></script>
  ${T.WHEEL_ZOOM_JS}
</head>
<body data-giu-fit>
  <div class="mermaid-bar">
    <div class="mermaid-btns">
      <button id="zoom-out-btn" title="Zoom out">&minus;</button>
      <button id="zoom-in-btn" title="Zoom in">+</button>
      <button id="fit-btn">Fit</button>
      <button id="sketch-btn" title="Hand-drawn style">Sketch</button>
    </div>
  </div>
  <div id="gantt-head"></div>
  <div class="gantt-chips" id="gantt-chips"></div>
  <div class="plan-tabs" id="plan-tabs"></div>
  <div class="plan-view" id="plan-view"></div>
  <div id="viewport" title="Drag to pan. Double-click to fit."><div id="stage"></div></div>
  <script>
    (async function () {
      if (!window.mermaid) {
        throw new Error('Failed to load Mermaid v11 from CDN');
      }
      var code = ${serializedCode};
      var themeVariables = ${serializedTheme};
      ${ganttLayout.toString()}
      ${ganttLabelSide.toString()}
      ${fixGanttColons.toString()}
      ${fixGanttData.toString()}
      ${showColons.toString()}
      ${ganttDateError.toString()}
      ${ganttHasTasks.toString()}
      ${quoteLabels.toString()}
      ${ganttDays.toString()}
      ${ganttInfo.toString()}
      ${ganttCountdowns.toString()}
      ${ganttColours.toString()}
      ${ganttColourRules.toString()}
      ${ganttKeyIn.toString()}
      ${ganttKeyAt.toString()}
      ${ganttTopics.toString()}
      ${ganttRuleFor.toString()}
      ${decorateGantt.toString()}
      ${T.planSource()}

      // A label without room on either side is shortened; the hover box has the full name.
      function shortenText(text, room) {
        var full = text.textContent;
        var holder = text.firstElementChild || text; // section names sit in a tspan
        for (var n = full.length - 1; n > 3 && text.getBBox().width > room; n -= 1) {
          holder.textContent = full.slice(0, n).trim() + '\u2026';
        }
      }
      function placeGanttLabels(svg, totalWidth, leftPadding) {
        if (leftPadding > 20) {
          Array.prototype.forEach.call(svg.querySelectorAll('text.sectionTitle'), function (t) { if (t.children.length < 2) shortenText(t, leftPadding - 26); });
        }
        Array.prototype.forEach.call(svg.querySelectorAll('.taskTextOutsideLeft, .taskTextOutsideRight'), function (text) {
          var rect = svg.querySelector('#' + CSS.escape(text.id.replace(/-text$/, '')));
          if (!rect) return;
          var bar = { x: Number(rect.getAttribute('x')), width: Number(rect.getAttribute('width')) };
          var place = ganttLabelSide(bar, text.getBBox().width, totalWidth, leftPadding);
          text.setAttribute('x', place.side === 'right' ? bar.x + bar.width + 5 : bar.x - 5);
          text.style.textAnchor = place.side === 'right' ? 'start' : 'end';
          shortenText(text, place.room);
        });
      }
      var viewport = document.getElementById('viewport');
      var stage = document.getElementById('stage');
      var sketchBtn = document.getElementById('sketch-btn');
      var sketch = false;
      var renderCount = 0;
      var svgW = 0, svgH = 0;
      var scale = 1, panX = 0, panY = 0;
      var isGantt = /^\\s*gantt\\b/m.test(code);
      var renderedWidth = 0, rerenderTimer = null;
      var textSize = 1; // plans only: - and + change it
      // Fit in a frame of fixed size (fullscreen) shows everything at once.
      var fitAll = false;
      function inFixedFrame() {
        // In the chat the frame is as tall as its content.
        return viewport.clientWidth >= 1000 || Math.abs(window.innerHeight - document.body.offsetHeight) > 12;
      }
      function screenHeight() {
        var top = viewport.getBoundingClientRect().top + window.scrollY;
        return Math.max(MIN_H, Math.floor(window.innerHeight - top - 16));
      }
      function fitScreen() {
        fitAll = inFixedFrame();
        if (!fitAll && textSize !== 1) { setTextSize(1); return; }
        textSize = 1;
        if (fitAll && isGantt) {
          clearTimeout(rerenderTimer);
          rerenderTimer = setTimeout(function () { render(); }, 60);
        } else {
          fit(fitAll);
        }
      }
      function setTextSize(next) {
        fitAll = false;
        textSize = Math.round(Math.min(1.8, Math.max(0.7, next)) * 100) / 100;
        clearTimeout(rerenderTimer);
        rerenderTimer = setTimeout(function () { render(); }, 60);
      }
      var fixed = isGantt ? fixGanttData(fixGanttColons(code)) : { code: code, groups: [] };
      var source = fixed.code;
      if (isGantt && !ganttHasTasks(code)) throw new Error('This plan has no tasks. A task looks like: Task name :2026-12-02, 10d');
      // Plans that name their subjects also get a row per subject and a week agenda (plan.js).
      var plan = null;
      var planView = document.getElementById('plan-view');
      var planTabs = document.getElementById('plan-tabs');
      function setupPlan(tasks, excludes) {
        if (plan) {
          drawPlanChips(document.getElementById('gantt-chips'), plan.model, plan);
          return;
        }
        var model = planModel(tasks, ganttColourRules(code), ganttRuleFor);
        if (!model) return;
        var saved = window.giuState && window.giuState.initial;
        plan = { model: model, tab: 'subjects', width: 0, done: Object.assign({}, saved && saved.planDone), excludes: excludes, week: null, row: null, parts: planPartNames(code), open: {} };
        var hasParts = planOpenFirst(plan);
        [['subjects', 'Subjects'], ['week', 'Week'], ['detail', 'Detail']].forEach(function (t) {
          var b = document.createElement('button');
          b.type = 'button';
          b.textContent = t[1];
          b.dataset.tab = t[0];
          b.addEventListener('click', function () { plan.row = null; showPlanTab(t[0]); });
          planTabs.appendChild(b);
        });
        planTabs.style.display = 'flex';
        drawPlanChips(document.getElementById('gantt-chips'), model, plan);
        showPlanTab(planIsFine(model) && !hasParts ? 'week' : 'subjects');
      }
      function savePlan() {
        if (window.giuState) window.giuState.save(Object.assign({}, window.giuState.initial, { planDone: plan.done }));
      }
      function openPlanRow(row) {
        plan.row = row;
        showPlanTab('subjects');
      }
      function showPlanTab(tab) {
        var detail = tab === 'detail';
        var wasHidden = plan.tab !== 'detail';
        plan.tab = tab;
        Array.prototype.forEach.call(planTabs.children, function (b) { b.classList.toggle('active', b.dataset.tab === tab); });
        viewport.style.display = detail ? '' : 'none';
        planView.style.display = detail ? 'none' : 'block';
        document.querySelector('.mermaid-bar').style.display = detail ? '' : 'none';
        // The rows are already labelled with their colour.
        var legend = document.querySelector('.gantt-legend');
        if (legend) legend.style.display = detail ? '' : 'none';
        if (detail) {
          if (wasHidden) render();
          return;
        }
        plan.width = planView.clientWidth;
        if (tab === 'week') {
          drawPlanWeek(planView, plan.model, plan, savePlan);
        } else if (plan.row) {
          var titleEl = document.querySelector('.gantt-title');
          drawPlanRow(planView, plan.row, plan, savePlan, openPlanRow, titleEl ? titleEl.textContent : '');
        } else {
          drawPlanSubjects(planView, plan.model, plan, openPlanRow);
        }
      }
      var boxTarget = 0; // the box height we asked for; it animates towards it
      var GANTT_TOP = 26;
      var PAD = 16, MIN_H = 160, MAX_H = 560;

      // Mermaid measures text and edge lengths while laying out. With no layout (background
      // tab, or the widget collapsed / showing its code, which hides this frame) every size
      // is 0 and it throws "Could not find a suitable point for the given distance". So wait
      // until the diagram area really has a size before every render.
      function hasLayout() {
        return !document.hidden && viewport.getBoundingClientRect().width > 0;
      }
      function waitForLayout() {
        if (hasLayout()) return Promise.resolve();
        return new Promise(function (resolve) {
          var ro = null;
          function check() {
            if (!hasLayout()) return;
            document.removeEventListener('visibilitychange', check);
            if (ro) ro.disconnect();
            resolve();
          }
          document.addEventListener('visibilitychange', check);
          if (typeof ResizeObserver !== 'undefined') {
            ro = new ResizeObserver(check);
            ro.observe(viewport);
          }
        });
      }
      var LAYOUT_ERROR_RE = /suitable point for the given distance/i;

      async function render() {
        await waitForLayout();
        try {
          await renderNow();
        } catch (err) {
          // The frame can be hidden between the check and Mermaid's measuring: retry once
          // it has a size again instead of reporting an error for a valid diagram.
          var dateError = isGantt ? ganttDateError(err && err.message, code) : null;
          if (dateError) throw new Error(dateError);
          if (!LAYOUT_ERROR_RE.test(String(err && err.message))) {
            var quoted = isGantt ? source : quoteLabels(source);
            if (quoted === source) throw err;
            var written = source;
            source = quoted;
            try {
              await renderNow();
              return;
            } catch (_) {
              source = written;
              throw err; // the message about what Gemini wrote
            }
          }
          await new Promise(function (resolve) { setTimeout(resolve, 50); });
          await waitForLayout();
          await renderNow();
        }
      }

      async function renderNow() {
        var layout = ganttLayout(code, viewport.clientWidth, window.innerHeight, textSize, fitAll ? screenHeight() - PAD * 2 : 0);
        stage.style.setProperty('--gantt-text', layout.textScale);
        window.mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          suppressErrorRendering: true, // no drawing of a bomb: the error shows the code
          theme: 'base',
          look: sketch ? 'handDrawn' : 'classic',
          themeVariables: themeVariables,
          flowchart: { curve: 'basis', padding: 14, nodeSpacing: 44, rankSpacing: 52, htmlLabels: true, useMaxWidth: false, wrappingWidth: 260 },
          sequence: { useMaxWidth: false },
          class: { useMaxWidth: false },
          state: { useMaxWidth: false },
          er: { useMaxWidth: false },
          gantt: layout
        });
        renderedWidth = viewport.clientWidth;
        renderCount += 1;
        var out;
        try {
          out = await window.mermaid.render('mermaid-svg-' + renderCount, source);
        } catch (err) {
          // The library comes from another origin than this page, and the browser never reports such a
          // script's failed promises: without an error of our own the box would stay empty.
          throw new Error(String((err && err.message) || err));
        }
        // A gantt is laid out from its text's width: its formulas become characters, not shifted spans.
          if (isGantt) stage.setAttribute('data-giu-plain', '');
          stage.innerHTML = out.svg;
        var svg = stage.querySelector('svg');
        var box = svg.viewBox && svg.viewBox.baseVal && svg.viewBox.baseVal.width ? svg.viewBox.baseVal : svg.getBBox();
        svgW = Math.ceil(box.width);
        svgH = Math.ceil(box.height);
        if (isGantt) {
          Array.prototype.forEach.call(svg.querySelectorAll('text, tspan'), function (el) {
            if (!el.children.length && /\\u2236/.test(el.textContent)) el.textContent = showColons(el.textContent);
          });
          placeGanttLabels(svg, svgW, layout.leftPadding);
          // The first and the last date stay whole.
          var frame = svg.getBoundingClientRect();
          var scale = frame.width ? svgW / frame.width : 1;
          Array.prototype.forEach.call(svg.querySelectorAll('.grid .tick text'), function (t) {
            var r = t.getBoundingClientRect();
            var by = Math.max(0, frame.left - r.left) - Math.max(0, r.right - frame.right);
            if (by) t.setAttribute('x', Number(t.getAttribute('x') || 0) + by * scale);
          });
          // The title is drawn above the diagram, so its empty space goes.
          svgH -= GANTT_TOP;
          svg.setAttribute('height', svgH);
          svg.setAttribute('viewBox', [box.x, box.y + GANTT_TOP, svgW, svgH].join(' '));
          try {
            var diagram = await window.mermaid.mermaidAPI.getDiagramFromText(source);
            var excludes = diagram.db.getExcludes ? diagram.db.getExcludes() : [];
            var topicsOf = ganttTopics(code);
            var tasks = diagram.db.getTasks().map(function (t, i) {
              // Mermaid moves the end past days off that follow; it draws up to renderEndTime.
              var task = Object.assign({}, t, {
                task: showColons(t.task), section: showColons(t.section), group: fixed.groups[i] || '',
                endTime: t.renderEndTime || t.endTime, topics: topicsOf(showColons(t.task)), off: 0
              });
              if (!task.milestone) {
                for (var d = planDay(task.startTime); d <= planLast(task); d = planDay(d, 1)) if (planExcluded(d, excludes)) task.off += 1;
              }
              return task;
            });
            decorateGantt(svg, tasks, viewport, document.getElementById('gantt-chips'),
              document.getElementById('gantt-head'), layout.leftPadding <= 20, ganttColourRules(code));
            setupPlan(tasks, excludes);
          } catch (_) {
            // Only extras: the plain diagram stays.
          }
        }
        // Labels are laid out by now: scripts only make them a little narrower.
        if (!isGantt) {
          // Narrower text stays in the middle of the place Mermaid measured for it.
          Array.prototype.forEach.call(svg.querySelectorAll('foreignObject'), function (box) {
            if (box.firstElementChild && box.querySelector('sub, sup')) {
              box.firstElementChild.style.display = 'block';
              box.firstElementChild.style.width = '100%';
            }
          });
        }
        svg.setAttribute('width', svgW);
        svg.setAttribute('height', svgH);
        fit(true);
      }

      function applyTransform() {
        stage.style.transform = 'translate(' + panX + 'px,' + panY + 'px) scale(' + scale + ')';
      }

      // Scale the diagram to the widget width (never above 100%), size the box to the
      // result so small diagrams don't float in empty space, and center it.
      function fit(resizeBox) {
        if (!svgW || !svgH) return;
        var boxW = viewport.clientWidth;
        scale = Math.min(fitAll && !isGantt ? 2.5 : 1, (boxW - PAD * 2) / svgW);
        // A plan stays readable: in a small widget, drag to see the rest (Fit shows it all).
        var readable = isGantt && resizeBox && !fitAll && scale < 0.85;
        if (readable) scale = 0.85;
        // Use the target height, not clientHeight: the box animates its height, and
        // reading it mid-transition would center against the old size.
        var boxH = boxTarget || viewport.clientHeight;
        if (resizeBox) {
          boxH = fitAll ? screenHeight() : Math.max(MIN_H, Math.min(isGantt ? 1400 : MAX_H, Math.round(svgH * scale + PAD * 2)));
          boxTarget = boxH;
          viewport.style.height = boxH + 'px';
        }
        scale = Math.min(scale, (boxH - PAD * 2) / svgH);
        panX = readable ? PAD : Math.round((boxW - svgW * scale) / 2);
        panY = Math.round((boxH - svgH * scale) / 2);
        applyTransform();
      }

      function zoomAt(factor, cx, cy) {
        var next = Math.min(4, Math.max(0.2, scale * factor));
        panX = cx - (cx - panX) * (next / scale);
        panY = cy - (cy - panY) * (next / scale);
        scale = next;
        applyTransform();
      }

      // Plain scroll keeps scrolling the page; Ctrl/Cmd + wheel or a pinch zooms.
      viewport.addEventListener('wheel', function (e) {
        if (!window.giuIsZoomWheel(e)) {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) window.giuShowZoomHint();
          return;
        }
        e.preventDefault();
        var r = viewport.getBoundingClientRect();
        zoomAt(window.giuWheelZoomFactor(e), e.clientX - r.left, e.clientY - r.top);
      }, { passive: false });

      var dragging = false, startX = 0, startY = 0;
      viewport.addEventListener('mousedown', function (e) {
        dragging = true;
        startX = e.clientX - panX;
        startY = e.clientY - panY;
      });
      window.addEventListener('mousemove', function (e) {
        if (!dragging) return;
        panX = e.clientX - startX;
        panY = e.clientY - startY;
        applyTransform();
      });
      window.addEventListener('mouseup', function () { dragging = false; });
      viewport.addEventListener('dblclick', fitScreen);
      window.addEventListener('resize', function () {
        if (plan && plan.tab !== 'detail') {
          clearTimeout(rerenderTimer);
          rerenderTimer = setTimeout(function () { if (Math.abs(planView.clientWidth - plan.width) > 8) showPlanTab(plan.tab); }, 120);
          return;
        }
        fit(true);
        // A gantt is laid out for its width, so draw it again when that really changes.
        if (!isGantt || (Math.abs(viewport.clientWidth - renderedWidth) < 40 && !fitAll)) return;
        clearTimeout(rerenderTimer);
        rerenderTimer = setTimeout(function () { render(); }, 200);
      });

      if (isGantt) {
        document.getElementById('zoom-in-btn').title = 'Larger text';
        document.getElementById('zoom-out-btn').title = 'Smaller text';
      }
      document.getElementById('zoom-in-btn').addEventListener('click', function () {
        if (isGantt) { setTextSize(textSize * 1.15); return; }
        zoomAt(1.2, viewport.clientWidth / 2, viewport.clientHeight / 2);
      });
      document.getElementById('zoom-out-btn').addEventListener('click', function () {
        if (isGantt) { setTextSize(textSize / 1.15); return; }
        zoomAt(1 / 1.2, viewport.clientWidth / 2, viewport.clientHeight / 2);
      });
      document.getElementById('fit-btn').addEventListener('click', fitScreen);
      sketchBtn.addEventListener('click', async function () {
        sketch = !sketch;
        sketchBtn.classList.toggle('active', sketch);
        await render();
      });

      await render();
    })();
  </script>
</body>
</html>`;
  }

  T.fixGanttColons = fixGanttColons;
  T.fixGanttData = fixGanttData;
  T.ganttHasTasks = ganttHasTasks;
  T.quoteLabels = quoteLabels;
  T.ganttKeyIn = ganttKeyIn;
  T.ganttDateError = ganttDateError;
  T.ganttLayout = ganttLayout;
  T.ganttLabelSide = ganttLabelSide;
  T.ganttInfo = ganttInfo;
  T.ganttCountdowns = ganttCountdowns;
  T.ganttColours = ganttColours;
  T.ganttColourRules = ganttColourRules;
  T.ganttRuleFor = ganttRuleFor;
  T.ganttTopics = ganttTopics;
  T.buildMermaidHtml = buildMermaidHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
