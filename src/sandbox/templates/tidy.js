// Tidies the labels of SVG drawings that Gemini writes by hand in html widgets: text that covers
// other text, straddles the edge of a shape or is cut off by the frame is moved to a free place
// nearby. Shapes are never moved: they are the drawing. giu.scene places its own labels.
(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }

  // Where each text should go. Everything is in the drawing's units, with centres:
  // texts [{x, y, w, h, dx, dy}] (dx, dy: how it is moved now), boxes and points of lines as
  // obstacles, view [x, y, w, h]. Returns [{dx, dy}] in the same order.
  function labelMoves(texts, boxes, points, view) {
    const area = view[2] * view[3];
    // Backgrounds hold everything: they are not in the way.
    const solid = boxes.filter(function (b) { return b.w * b.h < area * 0.5; });
    const cover = function (a, b, gap) {
      const ox = (a.w + b.w) / 2 + gap - Math.abs(a.x - b.x);
      const oy = (a.h + b.h) / 2 + gap - Math.abs(a.y - b.y);
      return ox > 0 && oy > 0 ? Math.min(ox, a.w) * Math.min(oy, a.h) : 0;
    };
    const within = function (t, b) {
      return Math.abs(t.x - b.x) <= (b.w - t.w) / 2 + 1.5 && Math.abs(t.y - b.y) <= (b.h - t.h) / 2 + 1.5;
    };
    const centred = function (t, b) { return Math.abs(t.x - b.x) <= b.w / 2 && Math.abs(t.y - b.y) <= b.h / 2; };
    const placed = [];
    const out = [];
    // A box belongs to the text nearest its middle; other texts in it are only passing through.
    const homesOf = texts.map(function (t) {
      return solid.filter(function (b) {
        const far = function (o) { return Math.abs(o.x - b.x) / b.w + Math.abs(o.y - b.y) / b.h; };
        return centred(t, b) && texts.every(function (o) { return o === t || !centred(o, b) || far(t) <= far(o); });
      });
    });
    const order = texts.map(function (_, i) { return i; })
      .sort(function (a, b) { return (homesOf[b].length ? 1 : 0) - (homesOf[a].length ? 1 : 0) || a - b; });
    order.forEach(function (i, n) {
      const t = texts[i];
      const homes = homesOf[i];
      // Texts not placed yet count where they stand, but a label in its own box doesn't make way
      // for one that can go elsewhere.
      const others = placed.concat(order.slice(n + 1)
        .filter(function (k) { return !homes.length || homesOf[k].length; })
        .map(function (k) { return texts[k]; }));
      const cost = function (dx, dy) {
        const at = { x: t.x + dx, y: t.y + dy, w: t.w, h: t.h };
        let sum = 0;
        others.forEach(function (o) { sum += cover(at, o, 0) * 2; });
        const inside = solid.filter(function (b) { return within(at, b); });
        solid.forEach(function (b) {
          if (homes.indexOf(b) !== -1) {
            // Its own box: a label wider than the box can't be helped.
            if (!centred(at, b)) sum += t.w * t.h;
            else if (!within(at, b) && b.w >= t.w && b.h >= t.h) sum += t.w * t.h * 0.3;
          } else if (inside.indexOf(b) !== -1) {
            sum += t.w * t.h; // somebody else's label by the look of it
          } else {
            sum += cover(at, b, 0);
          }
        });
        if (!inside.length) {
          points.forEach(function (p) { sum += cover(at, { x: p.x, y: p.y, w: 2, h: 2 }, 0) * 2; });
        }
        const out = Math.max(0, view[0] - (at.x - t.w / 2)) + Math.max(0, at.x + t.w / 2 - view[0] - view[2]) +
          Math.max(0, view[1] - (at.y - t.h / 2)) + Math.max(0, at.y + t.h / 2 - view[1] - view[3]);
        return sum + out * t.h * 2;
      };
      const limit = t.w * t.h * 0.06;
      let best = { dx: t.dx || 0, dy: t.dy || 0 };
      let least = cost(best.dx, best.dy);
      // Back to where the author put it as soon as that is free; else stay rather than hop.
      const home = cost(0, 0);
      if (home <= limit) {
        best = { dx: 0, dy: 0 };
      } else if (least > limit) {
        for (let r = t.h * 0.4; r <= t.h * 4; r += t.h * 0.4) {
          for (let k = 0; k < 16; k += 1) {
            const a = (k * Math.PI) / 8;
            // Labels move up and down more willingly than away sideways.
            const dx = Math.cos(a) * r * 1.4;
            const dy = Math.sin(a) * r;
            const c = cost(dx, dy) + r * 0.4;
            if (c < least - 1) {
              least = c;
              best = { dx: dx, dy: dy };
            }
          }
          if (least <= t.w * t.h * 0.01 + r * 0.4) break;
        }
      }
      placed.push({ x: t.x + best.dx, y: t.y + best.dy, w: t.w, h: t.h });
      out[i] = best;
    });
    return out;
  }

  // Names each text of a drawing by its words (numbers change all the time), so that its place is
  // found again when a page redraws everything on every frame.
  function labelKeys(contents) {
    const seen = {};
    return contents.map(function (text) {
      const words = String(text).replace(/[-−+]?\d[\d.,]*/g, '#').replace(/\s+/g, ' ').trim();
      seen[words] = (seen[words] || 0) + 1;
      return words + '/' + seen[words];
    });
  }

  function moveLabel(el, move) {
    el.giuMove = move;
    el.style.translate = move.dx || move.dy ? move.dx.toFixed(1) + 'px ' + move.dy.toFixed(1) + 'px' : '';
  }

  // Gives redrawn texts the places found before, in the same frame: nothing flickers.
  function restoreLabels(svg, places) {
    const texts = Array.prototype.slice.call(svg.querySelectorAll('text'));
    labelKeys(texts.map(function (el) { return el.textContent; })).forEach(function (key, i) {
      if (places[key] && !texts[i].giuMove) moveLabel(texts[i], places[key]);
    });
  }

  // Reads one SVG and moves its labels. Runs in the widget.
  function tidySvg(svg, places) {
    const view = svg.viewBox && svg.viewBox.baseVal;
    const base = svg.getScreenCTM && svg.getScreenCTM();
    if (!view || !view.width || !base || !base.a || !svg.getClientRects().length) return;
    const k = base.a;
    const shown = function (el) {
      const s = window.getComputedStyle(el);
      return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0.05;
    };
    const rect = function (el) {
      const r = el.getBoundingClientRect();
      return { x: (r.left + r.width / 2 - base.e) / k, y: (r.top + r.height / 2 - base.f) / k, w: r.width / k, h: r.height / k };
    };
    const texts = Array.prototype.filter.call(svg.querySelectorAll('text'), function (el) {
      const m = el.getScreenCTM();
      // Turned or scaled text was placed with care.
      return m && Math.abs(m.b) < 0.01 && Math.abs(m.a / k - 1) < 0.01 && el.textContent.trim() && shown(el);
    });
    if (!texts.length || texts.length > 80) return;
    const boxes = [];
    const points = [];
    Array.prototype.slice.call(svg.querySelectorAll('rect, circle, ellipse, polygon, line, polyline, path'), 0, 250).forEach(function (el) {
      if (el.closest('defs, marker, clipPath, mask, pattern') || !shown(el)) return;
      const style = window.getComputedStyle(el);
      const solid = /^(rect|circle|ellipse|polygon)$/.test(el.tagName) || (el.tagName === 'path' && style.fill !== 'none');
      if (solid) {
        const b = rect(el);
        if (b.w > 3 && b.h > 3) boxes.push(b);
        return;
      }
      if (style.stroke === 'none' || !el.getTotalLength) return;
      const m = el.getScreenCTM();
      const length = el.getTotalLength();
      if (!m || !length) return;
      const n = Math.min(60, Math.ceil(length / 8));
      for (let i = 0; i <= n; i += 1) {
        const p = el.getPointAtLength((length * i) / n).matrixTransform(m);
        points.push({ x: (p.x - base.e) / k, y: (p.y - base.f) / k });
      }
    });
    const items = texts.map(function (el) {
      const old = el.giuMove || { dx: 0, dy: 0 };
      const r = rect(el);
      // The box of a text is taller than its letters.
      return { x: r.x - old.dx, y: r.y - old.dy, w: r.w, h: r.h * 0.8, dx: old.dx, dy: old.dy };
    });
    const frame = [view.x + 2, view.y + 2, view.width - 4, view.height - 4];
    labelMoves(items, boxes, points, frame).forEach(function (move, i) {
      const el = texts[i];
      const old = el.giuMove || { dx: 0, dy: 0 };
      if (Math.abs(move.dx - old.dx) + Math.abs(move.dy - old.dy) < 0.5) return;
      moveLabel(el, move);
    });
    labelKeys(texts.map(function (el) { return el.textContent; })).forEach(function (key, i) {
      places[key] = texts[i].giuMove || { dx: 0, dy: 0 };
    });
  }

  const TIDY_JS = `<script>
    (function () {
      ${labelMoves.toString()}
      ${labelKeys.toString()}
      ${moveLabel.toString()}
      ${restoreLabels.toString()}
      ${tidySvg.toString()}
      var places = {}; // by drawing (its order in the page), then by label
      function each(work) {
        Array.prototype.forEach.call(document.querySelectorAll('svg'), function (svg, i) {
          if (svg.closest('.giu-scene, .katex')) return;
          places[i] = places[i] || {};
          try { work(svg, places[i]); } catch (_) { /* the drawing stays as it was */ }
        });
      }
      function start() {
        var timer = null;
        var watcher = new MutationObserver(function () {
          each(restoreLabels);
          later();
        });
        function later() {
          if (timer) return;
          // Not on every frame of an animation.
          timer = setTimeout(function () {
            timer = null;
            each(tidySvg);
            watcher.takeRecords(); // our own changes
          }, 250);
        }
        watcher.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['x', 'y', 'cx', 'cy', 'r', 'd', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'points', 'transform', 'viewBox'] });
        window.addEventListener('resize', later);
        later();
      }
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
      else start();
    })();
  </script>`;

  // `insert` puts a snippet in a full document's head (runtimeShim.insertIntoFullDocument).
  function addTidy(code, insert) {
    const text = String(code || '');
    if (!/<svg\b|createElementNS/i.test(text)) return text;
    return /<!doctype\s+html|<html[\s>]/i.test(text) ? insert(text, TIDY_JS) : TIDY_JS + '\n' + text;
  }

  Object.assign(T, { labelMoves, labelKeys, addTidy });
})(typeof globalThis !== 'undefined' ? globalThis : this);
