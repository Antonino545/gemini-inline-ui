// Runs inside a widget's own frame and reports what looks broken, as [{ kind, detail }].
// It is sent there as source (see driver.mjs), so it may only use its arguments and the page.
export function auditWidget(theme) {
  const issues = [];
  const add = (kind, detail) => { if (issues.filter((x) => x.kind === kind).length < 4) issues.push({ kind, detail: String(detail).replace(/\s+/g, ' ').slice(0, 220) }); };
  const W = window.innerWidth;
  const name = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.getAttribute('class') ? '.' + el.getAttribute('class').trim().split(/\s+/).join('.') : '');

  // ---------- visible text ----------
  const shown = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
      // Text for screen readers only.
      if (cs.position === 'absolute' && (cs.clip !== 'auto' || cs.clipPath !== 'none') && e.getBoundingClientRect().width < 3) return false;
      if (e.tagName === 'DETAILS' && !e.open && !(el.closest('summary') && e.contains(el.closest('summary')))) return false;
    }
    return true;
  };
  const texts = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode() && texts.length < 4000) {
    const node = walker.currentNode;
    const el = node.parentElement;
    if (!node.nodeValue.trim() || !el || /^(SCRIPT|STYLE|NOSCRIPT|TITLE|DESC|OPTION|TEXTAREA|TEMPLATE)$/i.test(el.tagName)) continue;
    if (el.closest('.katex-mathml, .giu-sr, defs') || !shown(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
    if (rects.length) texts.push({ el, text: node.nodeValue.trim(), rects });
  }

  const whole = texts.map((t) => t.text).join(' ');
  // Text the spec itself asked for is allowed: cases that test it pass `allow`.
  for (const t of texts) {
    const bad = /\bundefined\b|\bNaN\b|\[object \w+\]|(?:^|[\s(])-?Infinity\b/.exec(t.text);
    if (bad) add('leak', bad[0] + ' in "' + t.text.slice(0, 80) + '" (' + name(t.el) + ')');
    if (/^null$/.test(t.text)) add('leak', 'null (' + name(t.el) + ')');
    if (/could not be (?:drawn|shown)/.test(t.text)) add('part-failed', t.text);
  }
  const drawn = [...document.querySelectorAll('canvas, svg, img, iframe, input, select, textarea')].some((e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4; });
  if (!whole.trim() && !drawn) add('blank', 'nothing to see');

  // ---------- layout ----------
  const doc = document.documentElement;
  if (doc.scrollWidth > W + 1) {
    const worst = [...document.body.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > W + 1).sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right).pop();
    add('page-overflow', doc.scrollWidth + ' in ' + W + (worst ? ' from ' + name(worst) : ''));
  }
  const scrolls = (cs, axis) => /auto|scroll/.test(cs['overflow' + axis]);
  // What an ancestor cuts off, and what leaves the frame with no way to reach it.
  for (const t of texts) {
    const right = Math.max(...t.rects.map((r) => r.right));
    const left = Math.min(...t.rects.map((r) => r.left));
    const bottom = Math.max(...t.rects.map((r) => r.bottom));
    const top = Math.min(...t.rects.map((r) => r.top));
    let reach = false;
    for (let e = t.el; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (e instanceof SVGElement && e.tagName !== 'svg') continue;
      const b = e.getBoundingClientRect();
      if (scrolls(cs, 'X')) { reach = true; break; }
      if (/^\d+$/.test(cs.webkitLineClamp)) { reach = true; break; } // cut on purpose, with an ellipsis
      if (cs.overflowX !== 'visible' && cs.textOverflow !== 'ellipsis' && (right > b.right + 3 || left < b.left - 3)) { add('clipped', '"' + t.text.slice(0, 50) + '" by ' + Math.round(Math.max(right - b.right, b.left - left)) + 'px in ' + name(e)); reach = true; break; }
      if (cs.overflowX !== 'visible' && cs.textOverflow === 'ellipsis') { reach = true; break; }
      if (scrolls(cs, 'Y')) break;
      if (cs.overflowY !== 'visible' && !/^\d+$/.test(cs.webkitLineClamp) && (bottom > b.bottom + 4 || top < b.top - 4)) { add('clipped-y', '"' + t.text.slice(0, 50) + '" by ' + Math.round(Math.max(bottom - b.bottom, b.top - top)) + 'px in ' + name(e)); break; }
    }
    if (!reach && (right > W + 2 || left < -2)) add('outside', '"' + t.text.slice(0, 50) + '" ' + Math.round(left) + '…' + Math.round(right) + ' in ' + W + ' (' + name(t.el) + ')');
  }
  // Text on top of other text.
  // Only what is on screen: a part that scrolls is cut by its container.
  const visible = (el, r) => {
    let box = { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      if (getComputedStyle(e).overflowX === 'visible' || (e instanceof SVGElement && e.tagName !== 'svg')) continue;
      const b = e.getBoundingClientRect();
      box = { left: Math.max(box.left, b.left), right: Math.min(box.right, b.right), top: Math.max(box.top, b.top), bottom: Math.min(box.bottom, b.bottom) };
    }
    return Object.assign(box, { width: box.right - box.left, height: box.bottom - box.top });
  };
  const boxes = texts.slice(0, 700).flatMap((t) => t.rects.slice(0, 6).map((r) => ({ t, r: visible(t.el, r) }))).filter((x) => x.r.width > 1 && x.r.height > 1);
  // The back of a card that turns lies over its front.
  const turned = (el) => { for (let e = el; e; e = e.parentElement) if (getComputedStyle(e).backfaceVisibility === 'hidden') return true; return false; };
  const floats = (el) => { for (let e = el; e; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position) || /tooltip|toast|pop-panel|hint/.test(e.getAttribute('class') || '')) return true; return false; };
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i];
      const b = boxes[j];
      if (a.t === b.t || a.t.el.contains(b.t.el) || b.t.el.contains(a.t.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w < 3 || h < 4 || w * h < 0.3 * Math.min(a.r.width * a.r.height, b.r.width * b.r.height)) continue;
      if (a.t.el.closest('.katex') || b.t.el.closest('.katex') || floats(a.t.el) || floats(b.t.el) || turned(a.t.el) || turned(b.t.el)) continue;
      add('overlap', '"' + a.t.text.slice(0, 40) + '" and "' + b.t.text.slice(0, 40) + '" (' + name(a.t.el) + ')');
    }
  }
  // A control nobody can read or press.
  for (const e of document.querySelectorAll('button, a[href], input, select, textarea, [role="button"]')) {
    if (!shown(e)) continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const label = e.getAttribute('aria-label') || e.title || e.textContent.trim() || (e.labels && [...e.labels].map((l) => l.textContent.trim()).join(' ')) || e.placeholder || '';
    if (!label && e.getAttribute('aria-hidden') !== 'true') add('unnamed-control', name(e));
    if (r.right > W + 2 && ![...function* () { for (let p = e.parentElement; p; p = p.parentElement) yield p; }()].some((p) => /auto|scroll|hidden/.test(getComputedStyle(p).overflowX))) add('outside', 'control ' + name(e) + ' to ' + Math.round(r.right));
  }

  // ---------- colours ----------
  const rgb = (s) => { const m = /rgba?\(([\d.]+),? ([\d.]+),? ([\d.]+)(?:[,/ ]+([\d.]+))?\)/.exec(s); return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])] : null; };
  const over = (a, b) => [0, 1, 2].map((k) => a[k] * a[3] + b[k] * (1 - a[3])).concat(1);
  const light = (c) => { const f = c.slice(0, 3).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const page = theme === 'light' ? [255, 255, 255, 1] : [19, 19, 20, 1];
  for (const t of texts.slice(0, 500)) {
    if (t.el instanceof SVGElement) continue;
    const layers = [];
    let known = true;
    let faded = false;
    for (let e = t.el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (Number(cs.opacity) < 1) faded = true;
      if (cs.backgroundImage !== 'none') { known = false; break; }
      const c = rgb(cs.backgroundColor);
      if (c && c[3] > 0) { layers.push(c); if (c[3] === 1) break; }
    }
    const ink = rgb(getComputedStyle(t.el).color);
    if (!known || !ink || faded || t.el.closest('[disabled], [aria-disabled="true"], .ch-piece')) continue;
    const back = layers.reduceRight((b, c) => over(c, b), page);
    const [x, y] = [light(over(ink, back)), light(back)].sort((p, q) => q - p);
    const ratio = (x + 0.05) / (y + 0.05);
    if (ratio < 3) add('contrast', ratio.toFixed(1) + ' for "' + t.text.slice(0, 40) + '" (' + name(t.el) + ')');
  }

  const ids = [...document.querySelectorAll('[id]')].filter((e) => !(e instanceof SVGElement)).map((e) => e.id);
  const twice = ids.filter((x, i) => ids.indexOf(x) !== i);
  if (twice.length) add('duplicate-id', [...new Set(twice)].slice(0, 5).join(', '));
  const cut = Math.max(doc.scrollHeight, document.body.scrollHeight) - window.innerHeight;
  if (cut > 4 && getComputedStyle(doc).overflowY === 'hidden') add('cut-bottom', cut + 'px can’t be reached');
  return { issues, text: whole.slice(0, 3000), width: W, height: window.innerHeight, needs: Math.max(doc.scrollHeight, document.body.scrollHeight) };
}
