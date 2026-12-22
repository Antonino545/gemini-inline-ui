/* global ganttDays, ganttInfo */
// Study-plan views for a Mermaid gantt whose author gave colours by subject (see
// ganttColourRules in mermaid.js): one row per subject, and a week agenda with checkboxes.
// Everything in FUNCTIONS runs inside the mermaid widget, embedded as source: those functions
// may use only their arguments, each other, document, window and ganttDays / ganttInfo.
(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }

  const PLAN_CSS = `
  .plan-tabs { display: none; gap: 6px; margin-bottom: 10px; flex-wrap: wrap; }
  .plan-tabs button, .plan-nav button {
    background: #1a1a28; color: #d4d4e8; border: 1px solid #2f2f45; border-radius: 7px;
    padding: 5px 12px; font: inherit; font-size: 12px; cursor: pointer;
  }
  .plan-tabs button.active { background: #251e3e; border-color: #8b5cf6; color: #ede9fe; }
  .plan-view { position: relative; display: none; background: #11111a; border: 1px solid #26263a; border-radius: 10px; padding: 12px; }
  .plan-axis { position: relative; height: 22px; font-size: 12px; color: #9ca3af; }
  .plan-axis span { position: absolute; transform: translateX(-50%); white-space: nowrap; }
  .plan-body { position: relative; }
  .plan-layer { position: absolute; top: 0; bottom: 0; right: 0; pointer-events: none; overflow: hidden; }
  .plan-band { position: absolute; top: 0; bottom: 0; background: rgba(156, 163, 175, 0.13); border-radius: 4px; }
  .plan-grid { position: absolute; top: 0; bottom: 0; width: 1px; background: #1b1b29; }
  .plan-rest { position: relative; height: 20px; font-size: 11px; color: #9ca3af; }
  .plan-rest span { position: absolute; top: 2px; padding: 0 5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: center; }
  .plan-track { position: absolute; height: 2px; opacity: 0.35; border-radius: 2px; }
  .plan-left { font-size: 12px; color: #9ca3af; align-self: center; }
  .plan-today { position: absolute; top: 0; bottom: 0; width: 2px; background: #f87171; }
  .plan-row { position: relative; display: flex; border-top: 1px solid #26263a; }
  .plan-row.stacked { display: block; }
  .plan-name { flex: none; padding: 3px 10px 3px 0; font-size: 13px; color: #f4f4f8; display: flex; align-items: center; gap: 8px; min-width: 0; }
  .plan-row.stacked .plan-name { padding: 6px 0 0; }
  .plan-name i { flex: none; width: 10px; height: 10px; border-radius: 3px; }
  .plan-name span { overflow-wrap: anywhere; }
  .plan-name em { font-style: normal; font-size: 11px; color: #9ca3af; }
  .plan-lanes { position: relative; flex: 1; min-width: 0; }
  .plan-bar {
    position: absolute; border: 2px solid; border-radius: 5px; color: #ececf1; font-size: 12px; padding: 0 6px;
    overflow: hidden; display: flex; align-items: center; cursor: default;
  }
  .plan-bar span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .plan-bar.done { opacity: 0.55; }
  .plan-mark { position: absolute; display: flex; align-items: center; gap: 8px; white-space: nowrap; font-size: 12px; color: #f4f4f8; cursor: default; }
  .plan-mark span { background: #11111a; padding: 0 4px; margin-left: -4px; border-radius: 4px; }
  .plan-mark i { flex: none; width: 13px; height: 13px; border: 2px solid; border-radius: 3px; transform: rotate(45deg); }
  .plan-tip {
    position: absolute; display: none; z-index: 3; pointer-events: none; max-width: 260px;
    background: #1b1b29; color: #d4d4e8; border: 1px solid #8b5cf6; border-radius: 8px; padding: 8px 10px; font-size: 12px;
  }
  .plan-tip b { color: #f4f4f8; display: block; }
  .plan-nav { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
  .plan-nav strong { font-size: 14px; color: #f4f4f8; min-width: 130px; text-align: center; }
  .plan-nav button:disabled { opacity: 0.4; cursor: default; }
  .plan-wmeta { margin-left: auto; display: flex; align-items: center; gap: 8px; font-size: 12px; color: #9ca3af; }
  .plan-wprog { width: 64px; height: 6px; background: #26263a; border-radius: 99px; overflow: hidden; }
  .plan-wprog i { display: block; height: 100%; background: #8b5cf6; border-radius: 99px; transition: width 0.15s; }
  .plan-week-stack { display: flex; flex-direction: column; gap: 14px; }
  .plan-week-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
  .plan-week-head strong { font-size: 13px; color: #f4f4f8; }
  .plan-week { display: grid; gap: 8px; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
  .plan-week.wide { grid-template-columns: repeat(7, minmax(0, 1fr)); }
  .plan-week:not(.wide) .plan-day:last-child { grid-column: 1 / -1; min-height: 0; }
  .plan-day {
    display: flex; flex-direction: column; gap: 6px; padding: 8px;
    background: #161622; border: 1px solid #26263a; border-radius: 8px; min-height: 104px;
  }
  .plan-day.today { border-color: #8b5cf6; background: rgba(139, 92, 246, 0.1); }
  .plan-day.muted { background: #11111a; opacity: 0.65; }
  .plan-day-head { display: flex; align-items: baseline; justify-content: space-between; gap: 4px; padding-bottom: 4px; border-bottom: 1px solid #26263a; }
  .plan-date { font-size: 12px; color: #d4d4e8; font-weight: 600; }
  .plan-date em { font-style: normal; font-weight: 400; color: #9ca3af; margin-left: 4px; }
  .plan-day.today .plan-date, .plan-day.today .plan-date em { color: #c4b5fd; }
  .plan-badge { font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 99px; background: #251e3e; color: #c4b5fd; }
  .plan-badge.off { background: #1b1b29; color: #8b8ca3; font-weight: 600; }
  .plan-items { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .plan-item {
    display: flex; align-items: flex-start; gap: 7px; background: #11111a; border: 1px solid #26263a;
    border-left: 3px solid; border-radius: 6px; padding: 6px 7px; font-size: 12px; color: #ececf1;
    overflow-wrap: anywhere; cursor: pointer;
  }
  .plan-item input { flex: none; margin: 2px 0 0; accent-color: #8b5cf6; }
  .plan-item-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .plan-tag { font-size: 10px; font-weight: 700; letter-spacing: 0.02em; }
  .plan-item.checked { opacity: 0.65; }
  .plan-item.checked .plan-task { text-decoration: line-through; color: #8b8ca3; }
  .plan-item small { font-size: 11px; color: #9ca3af; }
  .plan-item.exam { font-weight: 700; cursor: default; }
  .plan-item ul { margin: 3px 0 0; padding-left: 14px; color: #d4d4e8; font-size: 11.5px; }
  button.plan-name { background: none; border: 0; font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
  button.plan-name:hover span { text-decoration: underline; }
  button.plan-name b { margin-left: auto; color: #9ca3af; font-weight: 400; }
  .plan-row.stacked button.plan-name { width: 100%; }
  .plan-caret { flex: none; width: 24px; align-self: center; background: none; border: 0; color: #c4b5fd; font: inherit; font-size: 20px; line-height: 1; padding: 2px 0; cursor: pointer; text-align: left; }
  .plan-caret.none { visibility: hidden; }
  .plan-side { flex: none; display: flex; align-items: center; min-width: 0; }
  .plan-row.stacked .plan-caret { position: relative; z-index: 1; background: #11111a; width: 22px; margin-right: 2px; } /* over the Today line */
  .plan-row.part { border-top-color: #1b1b29; background: rgba(139, 92, 246, 0.04); }
  .plan-row.part .plan-side > span { padding: 3px 8px 3px 32px; font-size: 12px; color: #d4d4e8; align-self: center; overflow-wrap: anywhere; }
  .plan-row.part.stacked .plan-side > span { padding: 4px 0 0 24px; }
  .plan-head { display: flex; align-items: center; gap: 8px; margin: 14px 0 8px; font-size: 13px; color: #f4f4f8; }
  .plan-head em { font-style: normal; font-size: 12px; color: #9ca3af; }
  .plan-head button { margin-left: auto; background: none; border: 0; color: #c4b5fd; font: inherit; font-size: 12px; cursor: pointer; padding: 4px; }
  .plan-expand { display: block; margin: 0 0 8px auto; background: none; border: 0; color: #c4b5fd; font: inherit; font-size: 12px; cursor: pointer; }
  .plan-bar, .plan-mark { cursor: pointer; }
  .plan-cards { display: grid; gap: 8px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); }
  .plan-card { background: #161622; border: 1px solid #26263a; border-left: 3px solid; border-radius: 8px; padding: 9px 11px; font-size: 13px; color: #ececf1; }
  .plan-card label { display: flex; align-items: flex-start; gap: 8px; cursor: pointer; overflow-wrap: anywhere; }
  .plan-card label.checked { color: #8b8ca3; text-decoration: line-through; }
  .plan-card input { flex: none; margin: 3px 0 0; accent-color: #8b5cf6; }
  .plan-card small { display: block; color: #9ca3af; font-size: 11.5px; margin: 3px 0 0 21px; }
  .plan-card .plan-topics { margin: 8px 0 0 21px; display: flex; flex-direction: column; gap: 5px; font-size: 12.5px; }
  .plan-ask { margin-left: auto; }
  .plan-free { margin: auto 0; text-align: center; font-size: 12px; color: #8b8ca3; padding: 8px 2px; }`;

  function planDay(date, plus) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + (plus || 0));
  }

  // Last calendar day of a task (Mermaid's end is exclusive).
  function planLast(task) {
    return planDay(task.endTime > task.startTime ? new Date(task.endTime.getTime() - 1) : task.startTime);
  }

  // Same colour = same subject; gray = rest. Null when the plan doesn't name two subjects.
  function planModel(tasks, rules, ruleFor) {
    const rows = [];
    const rest = [];
    const other = [];
    tasks.forEach(function (task, index) {
      const rule = ruleFor(rules, task);
      const item = { task: task, index: index, key: rule ? rule.key : '' };
      if (!rule) {
        other.push(item);
      } else if (rule.name === 'gray') {
        rest.push(item);
      } else {
        let row = rows.find(function (r) { return r.id === rule.name; });
        if (!row) {
          const first = rules.find(function (r) { return r.name === rule.name; });
          row = { id: rule.name, name: first.key, colour: rule.colour, tint: rule.tint, items: [] };
          rows.push(row);
        }
        row.items.push(item);
      }
    });
    // A plan detailed with topics may be about one subject.
    const detailed = tasks.some(function (t) { return t.topics && t.topics.length; });
    if (rows.length < (detailed ? 1 : 2)) return null;
    const deadline = function (row) {
      const marks = row.items.filter(function (x) { return x.task.milestone; });
      return Math.min.apply(null, (marks.length ? marks : row.items).map(function (x) { return x.task.endTime.getTime(); }));
    };
    rows.forEach(function (row) { row.name = planTitle(row); });
    rows.sort(function (a, b) { return deadline(a) - deadline(b); });
    if (other.length) rows.push({ id: '', name: 'Other', colour: ['#262338', '#8b8ca3'], tint: false, items: other });
    const start = planDay(new Date(Math.min.apply(null, tasks.map(function (t) { return t.startTime.getTime(); }))));
    const end = planDay(new Date(Math.max.apply(null, tasks.map(function (t) { return planLast(t).getTime(); }))), 1);
    return { rows: rows, rest: rest, start: start, end: end };
  }

  // Days taken out with Mermaid's `excludes` (weekday names, "weekends" or ISO dates).
  function planExcluded(date, excludes) {
    const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const pad = function (n) { return (n < 10 ? '0' : '') + n; };
    const iso = date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
    const day = date.getDay();
    return (excludes || []).some(function (x) {
      const e = String(x).toLowerCase();
      return e === names[day] || e === iso || (e === 'weekends' && (day === 0 || day === 6));
    });
  }

  // The subject is the row, so it needn't be repeated in front of each task.
  function planShort(item) {
    const name = item.task.task;
    // Compared without spaces: "SmartGrids" is the start of "Smart Grids notes".
    const plain = function (x) { return String(x || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); };
    const key = plain(item.key);
    if (!key) return name;
    let cut = 0;
    while (cut < name.length && plain(name.slice(0, cut)) !== key) cut += 1;
    if (plain(name.slice(0, cut)) !== key || /[\p{L}\p{N}]/u.test(name.charAt(cut))) return name;
    const rest = name.slice(cut).replace(/^[\s:\u2013-]+/, '');
    return rest || name;
  }

  // "SmartGrids" reads better as the plan itself writes it: "Smart Grids".
  function planTitle(row) {
    const plain = function (x) { return String(x || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); };
    const key = plain(row.name);
    for (let n = 0; n < row.items.length; n += 1) {
      const words = row.items[n].task.task.split(/\s+/);
      for (let i = 0; i < words.length; i += 1) {
        for (let k = i + 1; k <= words.length; k += 1) {
          const text = words.slice(i, k).join(' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
          if (plain(text) === key) return text;
        }
      }
    }
    return row.name;
  }

  // Overlapping tasks of one row go on separate lanes; an exam takes the first lane where no
  // task runs on its day.
  function planLanes(items) {
    const free = [];
    const bars = [];
    items
      .filter(function (item) { return !item.task.milestone; })
      .sort(function (a, b) { return a.task.startTime - b.task.startTime; })
      .forEach(function (item) {
        const from = item.task.startTime.getTime();
        const to = Math.max(item.task.endTime.getTime(), from + 86400000);
        let lane = free.findIndex(function (until) { return until <= from; });
        if (lane === -1) lane = free.length;
        free[lane] = to;
        bars.push({ item: item, lane: lane, from: from, to: to });
      });
    const marks = items
      .filter(function (item) { return item.task.milestone; })
      .map(function (item) {
        const at = item.task.startTime.getTime();
        let lane = 0;
        while (bars.some(function (b) { return b.lane === lane && b.from <= at && b.to > at; })) lane += 1;
        return { item: item, lane: lane, from: at, to: at };
      });
    return bars.concat(marks);
  }

  // Rest periods that touch, or have only days off between them, become one.
  function planRest(rest, excludes) {
    const out = [];
    rest
      .map(function (r) { return { from: planDay(r.task.startTime), to: planDay(planLast(r.task), 1), names: [r.task.task] }; })
      .sort(function (a, b) { return a.from - b.from; })
      .forEach(function (r) {
        const last = out[out.length - 1];
        let gap = last ? last.to : null;
        while (gap && gap < r.from && planExcluded(gap, excludes)) gap = planDay(gap, 1);
        if (last && gap >= r.from) {
          if (r.to > last.to) last.to = r.to;
          last.names = last.names.concat(r.names);
        } else {
          out.push(r);
        }
      });
    return out;
  }

  // Days of a subject still to study, from today: each day counts once, days off don't.
  function planStudyLeft(row, now, excludes) {
    const days = {};
    const today = planDay(now);
    row.items.forEach(function (item) {
      if (item.task.milestone || item.task.done) return;
      const last = planLast(item.task);
      for (let d = planDay(item.task.startTime); d <= last; d = planDay(d, 1)) {
        if (d >= today && !planExcluded(d, excludes)) days[d.getTime()] = true;
      }
    });
    return Object.keys(days).length;
  }

  // Axis dates at least 62px apart; weekly steps fall on Mondays, longer ones on the 1st.
  function planTicks(start, end, width) {
    const days = Math.max(1, ganttDays(start, end));
    const step = [1, 2, 7, 14].find(function (s) { return (width * s) / days >= 62; });
    const ticks = [];
    if (step) {
      let at = step >= 7 ? planDay(start, (8 - start.getDay()) % 7) : start;
      while (at < end) {
        ticks.push(at);
        at = planDay(at, step);
      }
    } else {
      const every = Math.max(1, Math.ceil(62 / ((width * 30) / days)));
      for (let at = new Date(start.getFullYear(), start.getMonth() + 1, 1); at < end; at = new Date(at.getFullYear(), at.getMonth() + every, 1)) {
        ticks.push(at);
      }
    }
    return ticks;
  }

  // What each of the seven days from `monday` holds.
  function planWeek(model, monday, excludes) {
    const days = [];
    for (let i = 0; i < 7; i += 1) {
      const date = planDay(monday, i);
      const on = function (item) { return date >= planDay(item.task.startTime) && date <= planLast(item.task); };
      const off = planExcluded(date, excludes);
      const items = [];
      model.rows.forEach(function (row) {
        row.items.forEach(function (item) {
          if (on(item) && (item.task.milestone || !off)) {
            // `day` is the calendar day (the key of its checkbox); `study` counts working days.
            const day = ganttDays(item.task.startTime, date) + 1;
            const days = ganttDays(item.task.startTime, planLast(item.task)) + 1;
            const working = function (n) {
              let count = 0;
              for (let d = 0; d < n; d += 1) if (!planExcluded(planDay(item.task.startTime, d), excludes)) count += 1;
              return count;
            };
            items.push({ item: item, row: row, day: day, study: working(day), studyDays: working(days) });
          }
        });
      });
      items.sort(function (a, b) { return (b.item.task.milestone ? 1 : 0) - (a.item.task.milestone ? 1 : 0); });
      days.push({ date: date, off: off, rest: model.rest.filter(on).map(function (r) { return r.task.task; }), items: items });
    }
    return days;
  }

  // A plan made of one- or two-day tasks: its bars are too small to read, the week isn't.
  function planIsFine(model) {
    const days = [];
    model.rows.forEach(function (row) {
      row.items.forEach(function (item) {
        if (!item.task.milestone) days.push(ganttDays(item.task.startTime, planLast(item.task)) + 1);
      });
    });
    days.sort(function (a, b) { return a - b; });
    return days.length >= 4 && days[Math.floor(days.length / 2)] <= 2;
  }

  // The topics of a task shared out over its study days (day counts from 1).
  function planTopics(topics, day, days) {
    const n = (topics || []).length;
    if (!n) return [];
    const from = Math.floor(((day - 1) * n) / days);
    return topics.slice(from, Math.max(from + 1, Math.floor((day * n) / days)));
  }

  // The day numbers (1 = first calendar day) on which a task is studied.
  function planTaskDays(item, excludes) {
    const out = [];
    const days = ganttDays(item.task.startTime, planLast(item.task)) + 1;
    for (let d = 1; d <= days; d += 1) if (!planExcluded(planDay(item.task.startTime, d - 1), excludes)) out.push(d);
    return out;
  }

  // Parts chosen by the author: %% parts: OP = Theory; Applications; Exam
  function planPartNames(code) {
    const out = [];
    (String(code || '').match(/^[ \t]*%%[ \t]*parts?[ \t]*:.*$/gim) || []).forEach(function (line) {
      const text = line.slice(line.indexOf(':') + 1);
      const at = text.indexOf('=');
      if (at === -1) return;
      const names = text.slice(at + 1).split(';').map(function (x) { return x.trim().slice(0, 40); }).filter(Boolean).slice(0, 8);
      if (names.length) out.push({ key: text.slice(0, at).trim(), names: names });
    });
    return out;
  }

  // Usual parts of a subject, in the order they are studied. A test is a date, not work.
  function planKinds() {
    return [
      { id: 'theory', re: /\b(?:theory|teoria)\b/ },
      { id: 'study', re: /\b(?:study|studio|basics?|basi|notes|appunti)\b/ },
      { id: 'apps', re: /\b(?:apps?|applications?|applicazion[ei]|applied)\b/ },
      { id: 'exercises', re: /\b(?:exercises?|problems?|esercizi(?:o)?|problemi|practice)\b/ },
      { id: 'lab', re: /\b(?:labs?|laboratori(?:o)?)\b/ },
      { id: 'review', re: /\b(?:(?:targeted |final )?review|revision|ripasso|summary|riassunt[oi])\b/ },
      { id: 'mock', re: /\b(?:past exams?|past papers?|mock(?: exams?)?|simulations?|simulazion[ei]|temi(?: d.?esame| esame)?)\b/ },
      { id: 'project', re: /\b(?:projects?|progett[oi]|presentations?|presentazion[ei])\b/ },
      { id: 'oral', re: /\b(?:orals?|oral[ei]|rehearsal)\b/ },
      { id: 'exam', re: /\b(?:exams?|tests?|esam[ei]|prova|written|scritto)\b/ }
    ];
  }

  // "Theory - Simplex" is the theory part; what follows the dash is the detail.
  function planSplit(item) {
    const text = planShort(item);
    const m = /^(.+?)\s+[-\u2013\u2014]\s+(.+)$|^([^:]+):\s+(.+)$/.exec(text);
    return m ? { head: m[1] || m[3], detail: m[2] || m[4] } : { head: text, detail: '' };
  }

  // The parts a task belongs to: one, or more when joined ("Theory & App").
  function planPartsOf(item, names) {
    const head = planSplit(item).head;
    const lower = head.toLowerCase();
    const found = [];
    (names || []).forEach(function (name) {
      const at = lower.indexOf(name.toLowerCase());
      const before = at > 0 ? lower.charAt(at - 1) : '';
      const after = at === -1 ? '' : lower.charAt(at + name.length);
      if (at !== -1 && !/[\p{L}\p{N}]/u.test(before + after)) found.push({ id: name, text: name, at: at, to: at + name.length });
    });
    planKinds().forEach(function (kind) {
      const m = kind.re.exec(lower);
      if (!m) return;
      // A kind the author named is that part: "App" goes to "Applications".
      const named = (names || []).find(function (name) { return kind.re.test(name.toLowerCase()); });
      if (found.some(function (f) { return f.at <= m.index && f.to >= m.index + m[0].length; })) return;
      found.push({ id: named || kind.id, text: named || head.slice(m.index, m.index + m[0].length), at: m.index, to: m.index + m[0].length });
    });
    found.sort(function (a, b) { return a.at - b.at || b.to - a.to; });
    if (!found.length) {
      if (!item.task.milestone) return [];
      const exam = (names || []).find(function (name) { return /\b(?:exam|esame|test)/i.test(name); });
      return [{ id: exam || 'exam', text: exam || 'Exam' }];
    }
    // A date is its last word: "Project oral" is an oral.
    if (item.task.milestone) return [found[found.length - 1]];
    const out = [found[0]];
    for (let i = 1; i < found.length; i += 1) {
      if (!/^\s*(?:&|\+|,|\/|and|e|y|et|und)\s*$/.test(lower.slice(out[out.length - 1].to, found[i].at))) break;
      out.push(found[i]);
    }
    return out;
  }

  // A subject split in parts, in study order, or null when there is nothing to split.
  function planParts(row, partNames) {
    if (!row.id) return null;
    const own = (partNames || []).filter(function (p) {
      const plain = function (x) { return x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); };
      return plain(p.key) === plain(row.name) || row.items.some(function (x) { return plain(p.key) === plain(x.key); });
    });
    const names = own.reduce(function (all, p) { return all.concat(p.names); }, []);
    const order = names.concat(planKinds().map(function (k) { return k.id; }));
    const parts = [];
    const rest = [];
    row.items.forEach(function (item) {
      const of = planPartsOf(item, names);
      if (!of.length) rest.push(item);
      of.forEach(function (p) {
        let part = parts.find(function (x) { return x.id === p.id; });
        if (!part) {
          part = { id: p.id, name: p.text.charAt(0).toUpperCase() + p.text.slice(1), items: [], row: row };
          parts.push(part);
        }
        if (part.items.indexOf(item) === -1) part.items.push(item);
      });
    });
    // Two exams are dates of one part, not a subject in parts.
    if (parts.length + (rest.length ? 1 : 0) < 2 || row.items.length < 3) return null;
    parts.sort(function (a, b) { return order.indexOf(a.id) - order.indexOf(b.id); });
    if (rest.length) {
      const exam = parts.findIndex(function (p) { return p.items.every(function (x) { return x.task.milestone; }); });
      parts.splice(exam === -1 ? parts.length : exam, 0, { id: '', name: 'Other', items: rest, row: row });
    }
    return parts;
  }

  // The subject with the most parts starts open. Returns whether there is one.
  function planOpenFirst(state) {
    const count = function (row) { return (planParts(row, state.parts) || []).length; };
    const first = state.model.rows.slice().sort(function (a, b) { return count(b) - count(a); })[0];
    if (!first || count(first) < 3) return false;
    state.open[first.id] = true;
    return true;
  }

  // "OP · Theory": the subject and the part of it that a task is about.
  function planTag(row, item, partNames) {
    const of = (planParts(row, partNames) || []).filter(function (p) { return p.id && p.items.indexOf(item) !== -1; });
    return [row.name].concat(of.length ? [of.map(function (p) { return p.name; }).join(' + ')] : []).join(' \u00b7 ');
  }

  function planMonday(date) {
    return planDay(date, -((date.getDay() + 6) % 7));
  }

  // Study days of a row and how many are ticked. Keys are "<task>.<day>".
  function planProgress(row, done, excludes) {
    let total = 0;
    let ticked = 0;
    row.items.forEach(function (item) {
      if (item.task.milestone) return;
      const days = ganttDays(item.task.startTime, planLast(item.task)) + 1;
      for (let d = 1; d <= days; d += 1) {
        if (planExcluded(planDay(item.task.startTime, d - 1), excludes)) continue;
        total += 1;
        if (item.task.done || done[item.index + '.' + d]) ticked += 1;
      }
    });
    return { total: total, ticked: ticked };
  }

  // Above the tabs: how many study days each subject has left, and which weekdays are free.
  function drawPlanChips(chips, model, state) {
    chips.textContent = '';
    const add = function (className, text) {
      const el = document.createElement('span');
      el.className = className;
      el.textContent = text;
      chips.appendChild(el);
      return el;
    };
    add('plan-left', 'Study days left');
    model.rows.forEach(function (row) {
      if (!row.id || row.items.every(function (x) { return x.task.milestone; })) return;
      const chip = add('gantt-chip', row.name + ' ');
      chip.style.borderLeftColor = row.colour[1];
      const n = document.createElement('b');
      n.textContent = String(planStudyLeft(row, new Date(), state.excludes));
      chip.appendChild(n);
    });
    const sunday = new Date(2026, 10, 1);
    const off = [];
    for (let d = 1; d <= 7; d += 1) {
      const name = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][d % 7];
      const isOff = (state.excludes || []).some(function (e) {
        return String(e).toLowerCase() === name || (String(e).toLowerCase() === 'weekends' && (d === 6 || d === 7));
      });
      if (isOff) off.push(planDay(sunday, d).toLocaleDateString(undefined, { weekday: 'long' }));
    }
    if (off.length) add('plan-left', 'Off: ' + off.join(', '));
    chips.style.display = 'flex';
  }

  function drawPlanSubjects(view, model, state, onOpen) {
    view.textContent = '';
    const inner = view.clientWidth - 24;
    const stacked = inner < 620;
    const nameWidth = stacked ? 0 : 170;
    const width = Math.max(120, inner - nameWidth);
    // Room on the right for the date of an exam on the last day.
    const planDays = Math.max(1, ganttDays(model.start, model.end));
    const drawEnd = planDay(model.end, Math.ceil((planDays * 62) / Math.max(60, width - 62)));
    const span = drawEnd - model.start;
    const pct = function (date) { return ((date - model.start) / span) * 100; };
    const px = function (date) { return (pct(date) / 100) * width; };
    const short = function (d) { return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };
    const make = function (tag, className, parent, text) {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (text !== undefined) el.textContent = text;
      if (parent) parent.appendChild(el);
      return el;
    };
    const textWidth = function (text) { return text.length * 6.7; };
    // One entry per drawn row: a subject, or an open subject (summary only) and its parts.
    const rows = [];
    let splittable = 0;
    model.rows.forEach(function (row) {
      const parts = planParts(row, state.parts);
      const opened = Boolean(parts && state.open[row.id]);
      if (parts) splittable += 1;
      rows.push({ row: row, items: opened ? [] : row.items, parts: parts, opened: opened });
      if (opened) parts.forEach(function (p) { rows.push({ row: row, items: p.items, part: p }); });
    });
    const laid = rows.map(function (entry) { return planLanes(entry.items); });
    const lanesOf = function (lanes) { return Math.max.apply(null, [1].concat(lanes.map(function (l) { return l.lane + 1; }))); };
    const redraw = function () { drawPlanSubjects(view, model, state, onOpen); };
    if (splittable) {
      const all = model.rows.filter(function (row) { return planParts(row, state.parts); });
      const closed = all.some(function (row) { return !state.open[row.id]; });
      const expand = make('button', 'plan-expand', view, closed ? 'Show all parts' : 'Hide parts');
      expand.type = 'button';
      expand.addEventListener('click', function () {
        all.forEach(function (row) { state.open[row.id] = closed; });
        redraw();
      });
    }
    const laneCount = laid.reduce(function (n, lanes) { return n + lanesOf(lanes); }, 0);
    // Fullscreen: rows spread over the height.
    // With many rows they get lower, so that the plan stays on one screen when it can.
    const gap = rows.length > 8 ? 4 : 14;
    const laneH = inner >= 960 ? Math.max(22, Math.min(58, Math.floor((window.innerHeight - 280 - rows.length * (gap + 1)) / laneCount) || 0)) : 30;
    const barH = Math.min(34, laneH - 4);

    const axis = make('div', 'plan-axis', view);
    axis.style.marginLeft = nameWidth + 'px';
    const body = make('div', 'plan-body', view);
    const layer = make('div', 'plan-layer', body);
    layer.style.left = nameWidth + 'px';
    const tip = make('div', 'plan-tip', view);
    const showTip = function (lines, colour, e) {
      tip.textContent = '';
      lines.forEach(function (text, i) { make(i ? 'div' : 'b', '', tip, text); });
      tip.style.borderColor = colour;
      tip.style.display = 'block';
      const area = view.getBoundingClientRect();
      const x = e.clientX - area.left + 14;
      const y = e.clientY - area.top + 14;
      tip.style.left = Math.max(4, Math.min(x, area.width - tip.offsetWidth - 4)) + 'px';
      tip.style.top = Math.max(4, y + tip.offsetHeight > area.height ? y - tip.offsetHeight - 24 : y) + 'px';
    };
    const hover = function (el, lines, colour) {
      el.addEventListener('pointermove', function (e) { showTip(lines(), colour, e); });
      el.addEventListener('pointerdown', function (e) { showTip(lines(), colour, e); });
      el.addEventListener('pointerleave', function () { tip.style.display = 'none'; });
    };

    planTicks(model.start, drawEnd, width).forEach(function (date) {
      make('div', 'plan-grid', layer).style.left = pct(date) + '%';
      if (px(date) > 18 && px(date) < width - 22) make('span', '', axis, short(date)).style.left = pct(date) + '%';
    });
    const rest = planRest(model.rest, state.excludes);
    if (rest.length) {
      const strip = make('div', 'plan-rest', body);
      strip.style.marginLeft = nameWidth + 'px';
      rest.forEach(function (r) {
        const size = px(r.to) - px(r.from);
        const band = make('div', 'plan-band', layer);
        band.style.left = pct(r.from) + '%';
        band.style.width = pct(r.to) - pct(r.from) + '%';
        const label = make('span', '', strip, size > 44 ? (textWidth('Rest') + 10 < size && r.names.length === 1 && textWidth(r.names[0]) + 10 <= size ? r.names[0] : 'Rest') : '');
        label.style.left = pct(r.from) + '%';
        label.style.width = Math.max(8, size) + 'px';
        label.style.height = '16px';
        hover(label, function () { return r.names.concat(short(r.from) + ' – ' + short(planDay(r.to, -1))); }, '#9ca3af');
      });
    }
    const now = new Date();
    if (now >= model.start && now < model.end) make('div', 'plan-today', layer).style.left = pct(now) + '%';

    const drawName = function (entry, side, open) {
      const row = entry.row;
      const caret = make('button', 'plan-caret' + (entry.parts ? '' : ' none'), side, entry.opened ? '\u25be' : '\u25b8');
      caret.type = 'button';
      caret.disabled = !entry.parts;
      caret.title = entry.opened ? 'Hide parts' : 'Show parts';
      caret.setAttribute('aria-expanded', String(Boolean(entry.opened)));
      caret.addEventListener('click', function () {
        state.open[row.id] = !state.open[row.id];
        redraw();
      });
      const name = make('button', 'plan-name', side);
      name.type = 'button';
      name.title = 'Open ' + row.name;
      name.style.flex = '1';
      name.addEventListener('click', open);
      make('i', '', name).style.background = row.colour[1];
      const label = make('span', '', name, row.name);
      const p = planProgress(row, state.done, state.excludes);
      if (p.ticked) make('em', '', label, ' ' + Math.round((p.ticked / p.total) * 100) + '%');
      make('b', '', name, '\u203a');
    };

    rows.forEach(function (entry, r) {
      const row = entry.row;
      const line = make('div', 'plan-row' + (stacked ? ' stacked' : '') + (entry.part ? ' part' : ''), body);
      const side = make('div', 'plan-side', line);
      if (!stacked) side.style.width = nameWidth + 'px';
      const open = function () { onOpen(row); };
      if (entry.part) {
        const label = make('span', '', side, entry.part.name);
        const p = planProgress(entry.part, state.done, state.excludes);
        if (p.ticked) label.textContent += ' ' + Math.round((p.ticked / p.total) * 100) + '%';
      } else {
        drawName(entry, side, open);
      }
      const lanes = make('div', 'plan-lanes', line);
      lanes.style.height = entry.opened ? Math.min(30, laneH + gap) + 'px' : lanesOf(laid[r]) * laneH + gap + 'px';
      const middle = function (lane) { return gap / 2 + lane * laneH + laneH / 2; };

      // One thin line from the first study day to the last exam ties the row together.
      const spans = entry.opened ? planLanes(row.items) : laid[r];
      const from = Math.min.apply(null, spans.map(function (l) { return l.from; }));
      const to = Math.max.apply(null, spans.map(function (l) { return Math.max(l.to, l.item.task.milestone ? l.from + 43200000 : 0); }));
      const track = make('div', 'plan-track', lanes);
      track.style.left = pct(from) + '%';
      track.style.width = pct(new Date(to)) - pct(from) + '%';
      track.style.top = entry.opened ? '13px' : middle(0) - 1 + 'px';
      if (entry.opened) track.style.height = '4px';
      track.style.background = row.colour[1];

      laid[r].forEach(function (l) {
        const task = l.item.task;
        let el;
        if (task.milestone) {
          // Centred on its day; only the number when something follows too closely.
          const x = px(new Date(planDay(task.startTime).getTime() + 43200000));
          const next = Math.min.apply(null, laid[r].filter(function (o) { return o.lane === l.lane && o.from > l.from; }).map(function (o) { return px(new Date(o.from)); }).concat(width + 60));
          el = make('div', 'plan-mark', lanes);
          el.style.left = x - 7 + 'px';
          el.style.top = middle(l.lane) - 11 + 'px';
          el.style.height = '22px';
          const mark = make('i', '', el);
          mark.style.background = row.colour[1];
          mark.style.borderColor = '#f4f4f8';
          const room = next - x - 24;
          const date = short(task.startTime);
          if (room > textWidth(date)) make('span', '', el, date);
          else if (room > 14) make('span', '', el, String(task.startTime.getDate()));
        } else {
          const end = new Date(Math.min(model.end, task.endTime));
          const size = px(end) - px(task.startTime);
          el = make('div', 'plan-bar' + (task.done ? ' done' : ''), lanes);
          el.style.top = middle(l.lane) - barH / 2 + 'px';
          el.style.height = barH + 'px';
          el.style.left = pct(task.startTime) + '%';
          el.style.width = 'max(8px, ' + (pct(end) - pct(task.startTime)) + '%)';
          el.style.background = '#11111a';
          const fill = row.tint ? row.colour[0] + '4d' : row.colour[0];
          el.style.backgroundImage = 'linear-gradient(' + fill + ', ' + fill + ')';
          el.style.borderColor = row.colour[1];
          // A cut-off word says less than none: the hover box has the name.
          const text = (entry.part && planSplit(l.item).detail) || planShort(l.item);
          if (textWidth(text) * 0.6 + 16 <= size) make('span', '', el, text);
          else el.style.padding = '0';
        }
        const about = ganttInfo(task, new Date());
        el.setAttribute('role', 'img');
        el.setAttribute('aria-label', [task.task, about.when, about.status].filter(Boolean).join(', '));
        el.addEventListener('click', open);
        hover(el, function () {
          const info = ganttInfo(task, new Date());
          return [task.task, info.when, info.status];
        }, row.colour[1]);
      });
    });
  }

  function drawPlanWeek(view, model, state, onChange) {
    view.textContent = '';
    const make = function (tag, className, parent, text) {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (text !== undefined) el.textContent = text;
      if (parent) parent.appendChild(el);
      return el;
    };
    const today = planDay(new Date());
    const first = planMonday(model.start);
    const lastWeek = planMonday(planDay(model.end, -1));
    if (!state.week) state.week = planMonday(today);
    if (state.week < first) state.week = first;
    if (state.week > lastWeek) state.week = lastWeek;
    const week = state.week;
    const short = function (d) { return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };

    const wide = view.clientWidth >= 780;
    const weeks = [week];
    if (wide && planDay(week, 7) <= lastWeek) weeks.push(planDay(week, 7));
    const step = wide ? 14 : 7;

    const nav = make('div', 'plan-nav', view);
    const go = function (label, date, title, disabled) {
      const b = make('button', '', nav, label);
      b.type = 'button';
      b.title = title;
      b.disabled = disabled;
      b.addEventListener('click', function () {
        state.week = date;
        drawPlanWeek(view, model, state, onChange);
      });
      return b;
    };
    go('‹', new Date(Math.max(first.getTime(), planDay(week, -step).getTime())), 'Previous', week <= first);
    make('strong', '', nav, short(weeks[0]) + ' – ' + short(planDay(weeks[weeks.length - 1], 6)));
    go('›', planDay(week, step), 'Next', planDay(weeks[weeks.length - 1], 7) > lastWeek);
    const thisMonday = planMonday(today);
    const showsToday = weeks.some(function (w) { return w.getTime() === thisMonday.getTime(); });
    if (!showsToday) go('This week', thisMonday, 'Go to this week', false);

    const stack = make('div', 'plan-week-stack', view);
    weeks.forEach(function (w) {
      const days = planWeek(model, w, state.excludes);
      const wrap = make('div', '', stack);
      const metaHost = weeks.length > 1 ? make('div', 'plan-week-head', wrap) : nav;
      if (weeks.length > 1) make('strong', '', metaHost, short(w) + ' – ' + short(planDay(w, 6)));

      const meta = make('div', 'plan-wmeta', metaHost);
      const metaText = make('span', '', meta);
      const barWrap = make('div', 'plan-wprog', meta);
      const barFill = make('i', '', barWrap);
      const examBadge = make('span', 'plan-badge', meta);
      const updateMeta = function () {
        let total = 0;
        let ticked = 0;
        let exams = 0;
        days.forEach(function (d) {
          d.items.forEach(function (x) {
            if (x.item.task.milestone) {
              exams += 1;
            } else {
              total += 1;
              if (x.item.task.done || state.done[x.item.index + '.' + x.day]) ticked += 1;
            }
          });
        });
        metaText.textContent = total ? ticked + '/' + total + ' done' : '';
        barWrap.style.display = total ? 'block' : 'none';
        barFill.style.width = total ? Math.round((ticked / total) * 100) + '%' : '0%';
        examBadge.style.display = exams ? 'inline-block' : 'none';
        examBadge.textContent = exams ? '◆ ' + exams + (exams === 1 ? ' milestone' : ' milestones') : '';
      };
      updateMeta();

      const grid = make('div', 'plan-week' + (wide ? ' wide' : ''), wrap);
      days.forEach(function (day) {
        const isToday = day.date.getTime() === today.getTime();
        const outOfPlan = day.date < model.start || day.date >= model.end;
        const isMuted = !isToday && !day.items.length && (day.off || outOfPlan || day.rest.length > 0);
        const card = make('div', 'plan-day' + (isToday ? ' today' : '') + (isMuted ? ' muted' : ''), grid);
        const head = make('div', 'plan-day-head', card);
        const dateEl = make('div', 'plan-date', head, day.date.toLocaleDateString(undefined, { weekday: 'short' }));
        make('em', '', dateEl, short(day.date));
        if (isToday) make('span', 'plan-badge', head, 'Today');
        else if (day.off) make('span', 'plan-badge off', head, 'Off');

        const items = make('div', 'plan-items', card);
        day.items.forEach(function (x) {
          const task = x.item.task;
          const el = make(task.milestone ? 'div' : 'label', 'plan-item' + (task.milestone ? ' exam' : ''), items);
          el.style.borderLeftColor = x.row.colour[1];
          const fill = x.row.tint ? x.row.colour[0] + (task.milestone ? '44' : '24') : x.row.colour[0];
          el.style.backgroundImage = 'linear-gradient(' + fill + ', ' + fill + ')';
          if (task.milestone) {
            make('span', '', el, '◆');
            const body = make('div', 'plan-item-body', el);
            if (x.row.id) make('span', 'plan-tag', body, planTag(x.row, x.item, state.parts)).style.color = x.row.colour[1];
            make('span', 'plan-task', body, planSplit(x.item).detail || planShort(x.item));
            return;
          }
          const key = x.item.index + '.' + x.day;
          const box = make('input', '', el);
          box.type = 'checkbox';
          // Tagged done by the author: already ticked, for good.
          box.checked = Boolean(task.done || state.done[key]);
          box.disabled = Boolean(task.done);
          el.classList.toggle('checked', box.checked);
          box.addEventListener('change', function () {
            if (box.checked) state.done[key] = 1;
            else delete state.done[key];
            el.classList.toggle('checked', box.checked);
            updateMeta();
            onChange();
          });
          const body = make('div', 'plan-item-body', el);
          if (x.row.id) make('span', 'plan-tag', body, planTag(x.row, x.item, state.parts)).style.color = x.row.colour[1];
          make('span', 'plan-task', body, planSplit(x.item).detail || planShort(x.item));
          const topics = planTopics(task.topics, x.study, x.studyDays);
          if (topics.length) {
            const list = make('ul', '', body);
            topics.forEach(function (t) { make('li', '', list, t); });
          }
          if (x.studyDays > 1) make('small', '', body, 'Day ' + x.study + ' of ' + x.studyDays);
        });
        day.rest.forEach(function (name) { make('div', 'plan-free', items, '☾ ' + name); });
        if (!items.children.length) {
          make('div', 'plan-free', items, day.off ? 'Day off' : outOfPlan ? 'Outside plan' : 'Free');
        }
      });
    });
  }

  // One subject: every task in date order with its topics, all tickable.
  function drawPlanRow(view, row, state, onChange, onOpen, title) {
    view.textContent = '';
    const make = function (tag, className, parent, text) {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (text !== undefined) el.textContent = text;
      if (parent) parent.appendChild(el);
      return el;
    };
    const nav = make('div', 'plan-nav', view);
    const back = make('button', '', nav, '\u2039 All');
    back.type = 'button';
    back.addEventListener('click', function () { onOpen(null); });
    make('strong', '', nav, row.name).style.color = row.colour[1];
    const counts = [];
    const askOnClick = function (button, topic) {
      button.title = 'Writes a request in the message box; you send it';
      button.addEventListener('click', function () {
        window.giuAsk(topic, title);
        button.disabled = true;
        button.textContent = 'Check the message box';
      });
    };
    const meta = make('span', 'plan-left', nav);
    const update = function () {
      const p = planProgress(row, state.done, state.excludes);
      meta.textContent = p.total ? p.ticked + '/' + p.total + ' days done' : '';
      counts.forEach(function (write) { write(); });
    };
    update();
    if (window.giuAsk && row.id) {
      const ask = make('button', 'plan-ask', nav, 'Go deeper \u2192');
      ask.type = 'button';
      askOnClick(ask, row.name);
    }
    const tick = function (parent, text, on, change) {
      const label = make('label', on ? 'checked' : '', parent);
      const box = make('input', '', label);
      box.type = 'checkbox';
      box.checked = on;
      make('span', '', label, text);
      box.addEventListener('change', function () {
        label.className = box.checked ? 'checked' : '';
        change(box.checked);
        update();
        onChange();
      });
      return box;
    };
    const set = function (key, on) {
      if (on) state.done[key] = 1;
      else delete state.done[key];
    };
    const drawCard = function (item, cards, part) {
      const text = (part && planSplit(item).detail) || planShort(item);
      const card = make('div', 'plan-card', cards);
      card.style.borderLeftColor = row.colour[1];
      const days = planTaskDays(item, state.excludes);
      if (item.task.milestone) {
        make('strong', '', card, '\u25c6 ' + text);
      } else {
        const ticked = days.filter(function (d) { return item.task.done || state.done[item.index + '.' + d]; }).length;
        const box = tick(card, text, days.length > 0 && ticked === days.length, function (on) {
          days.forEach(function (d) { set(item.index + '.' + d, on); });
        });
        box.disabled = Boolean(item.task.done);
        box.indeterminate = ticked > 0 && ticked < days.length;
      }
      const info = ganttInfo(item.task, new Date());
      make('small', '', card, info.when + ' \u00b7 ' + info.status);
      if (item.task.topics && item.task.topics.length) {
        const list = make('div', 'plan-topics', card);
        item.task.topics.forEach(function (text, i) {
          const key = 't' + item.index + '.' + i;
          tick(list, text, Boolean(state.done[key]), function (on) { set(key, on); });
        });
      }
    };
    const shown = [];
    const parts = planParts(row, state.parts);
    (parts || [{ items: row.items }]).forEach(function (part) {
      // A task of two parts is listed in the first.
      const items = part.items.filter(function (x) { return shown.indexOf(x) === -1; });
      const p = planProgress(part, state.done, state.excludes);
      if (parts) {
        const head = make('div', 'plan-head', view);
        make('strong', '', head, part.name);
        const count = make('em', '', head);
        const write = function () {
          const now = planProgress(part, state.done, state.excludes);
          count.textContent = now.total ? now.ticked + '/' + now.total + ' days' : '';
        };
        counts.push(write);
        write();
        if (window.giuAsk && part.id && p.total) {
          const deeper = make('button', '', head, 'Go deeper \u2192');
          deeper.type = 'button';
          askOnClick(deeper, row.name + ' \u2013 ' + part.name);
        }
      }
      const cards = make('div', 'plan-cards', view);
      items.sort(function (a, b) { return a.task.startTime - b.task.startTime; }).forEach(function (item) {
        shown.push(item);
        drawCard(item, cards, parts ? part : null);
      });
      if (!items.length) make('div', 'plan-left', cards, 'Studied together with another part above.');
    });
  }

  const FUNCTIONS = [
    planDay, planLast, planTitle, planModel, planExcluded, planShort, planLanes, planRest, planStudyLeft,
    planTicks, planWeek, planMonday, planProgress,
    planIsFine, planTopics, planTaskDays, planPartNames, planKinds, planSplit, planPartsOf, planParts, planOpenFirst, planTag, drawPlanChips, drawPlanSubjects, drawPlanWeek, drawPlanRow
  ];

  T.PLAN_CSS = PLAN_CSS;
  T.planSource = function () {
    return FUNCTIONS.map(function (f) { return f.toString(); }).join('\n');
  };
  Object.assign(T, { planModel, planExcluded, planShort, planLanes, planRest, planStudyLeft, planWeek, planProgress, planIsFine, planTopics, planPartNames, planParts, planSplit });
  T.planTicks = planTicks;
})(typeof globalThis !== 'undefined' ? globalThis : this);
