(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS } = T;

  function buildPlotHtml(spec) {
    const serialized = JSON.stringify(spec).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  ${BASE_DARK_CSS}
  body { padding: 14px; }
  .pl-card {
    background: #161622; border: 1px solid #2b2638; border-radius: 14px;
    padding: 16px; max-width: 100%; overflow: hidden;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.38);
  }
  .pl-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 12px; flex-wrap: wrap; }
  .pl-title { font-size: 15px; font-weight: 600; color: #f4f4f8; margin: 0; overflow-wrap: anywhere; }
  .pl-sub { font-size: 12px; color: #8b8ca3; margin: 3px 0 0; overflow-wrap: anywhere; }
  .pl-controls { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .pl-btn {
    background: #1e1e2e; color: #d4d4e8; border: 1px solid #302c44;
    border-radius: 7px; padding: 4px 9px; font-size: 11px; font-weight: 500; cursor: pointer;
  }
  .pl-btn:hover { background: #29293e; border-color: #4f46e5; }
  .pl-btn.active { background: rgba(139, 92, 246, 0.24); border-color: #8b5cf6; color: #ede9fe; }
  .pl-params {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 10px; margin-bottom: 12px; padding: 10px 12px;
    background: #12121c; border: 1px solid #262338; border-radius: 10px;
  }
  .pl-param { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: #d4d4e8; }
  .pl-param-row { display: flex; justify-content: space-between; font-family: ui-monospace, monospace; }
  .pl-param input[type="range"] { width: 100%; accent-color: #8b5cf6; cursor: pointer; }
  .pl-canvas-wrap { position: relative; width: 100%; height: 320px; background: #0f0f17; border: 1px solid #262338; border-radius: 10px; overflow: hidden; }
  .pl-canvas-wrap.bode { height: 360px; }
  canvas { width: 100%; height: 100%; display: block; cursor: crosshair; }
  .pl-readout {
    display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;
    margin-top: 10px; font-size: 12px; color: #a1a1b5; font-family: ui-monospace, monospace;
  }
  .pl-legend { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }
  .pl-leg-item { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: #e2e2ee; }
  .pl-swatch { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
</style>
</head>
<body>
  <div class="pl-card" data-giu-export-target="1">
    <div class="pl-head">
      <div>
        <h2 class="pl-title" id="pl-title"></h2>
        <p class="pl-sub" id="pl-sub"></p>
      </div>
      <div class="pl-controls" id="pl-controls"></div>
    </div>
    <div class="pl-params" id="pl-params" style="display:none;"></div>
    <div class="pl-canvas-wrap" id="pl-wrap">
      <canvas id="oi-chart"></canvas>
    </div>
    <div class="pl-readout">
      <div class="pl-legend" id="pl-legend"></div>
      <div id="pl-coords">Hover to inspect</div>
    </div>
  </div>
  <script>
    (function () {
      var spec = ${serialized};
      var PALETTE = ['#8b5cf6', '#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#60a5fa'];
      var titleEl = document.getElementById('pl-title');
      var subEl = document.getElementById('pl-sub');
      var controlsEl = document.getElementById('pl-controls');
      var paramsEl = document.getElementById('pl-params');
      var wrapEl = document.getElementById('pl-wrap');
      var legendEl = document.getElementById('pl-legend');
      var coordsEl = document.getElementById('pl-coords');
      var canvas = document.getElementById('oi-chart');

      titleEl.textContent = spec.title || (spec.mode === 'bode' ? 'Bode Plot' : 'Function Plot');
      if (spec.subtitle) { subEl.textContent = spec.subtitle; } else { subEl.style.display = 'none'; }

      // CSP-safe recursive-descent math expression evaluator (no eval / new Function).
      var FUNCS = {
        sin: Math.sin, cos: Math.cos, tan: Math.tan,
        asin: Math.asin, acos: Math.acos, atan: Math.atan,
        sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
        exp: Math.exp, log: Math.log, ln: Math.log, log10: Math.log10,
        sqrt: Math.sqrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil
      };
      var CONSTS = { pi: Math.PI, e: Math.E };

      function compileExpr(src) {
        var tokens = [];
        var i = 0;
        var s = String(src || '').replace(/\\*\\*/g, '^');
        while (i < s.length) {
          var ch = s[i];
          if (/\\s/.test(ch)) { i += 1; continue; }
          if (/[0-9.]/.test(ch)) {
            var numStr = '';
            while (i < s.length && /[0-9.eE]/.test(s[i])) {
              if ((s[i] === 'e' || s[i] === 'E') && (s[i + 1] === '+' || s[i + 1] === '-')) {
                numStr += s[i] + s[i + 1]; i += 2; continue;
              }
              numStr += s[i]; i += 1;
            }
            tokens.push({ t: 'num', v: parseFloat(numStr) });
            continue;
          }
          if (/[a-zA-Z_]/.test(ch)) {
            var id = '';
            while (i < s.length && /[a-zA-Z0-9_]/.test(s[i])) { id += s[i]; i += 1; }
            tokens.push({ t: 'id', v: id });
            continue;
          }
          if ('+-*/^(),'.indexOf(ch) !== -1) {
            tokens.push({ t: 'op', v: ch });
            i += 1;
            continue;
          }
          i += 1;
        }

        return function evalWith(env) {
          var pos = 0;
          function peek() { return tokens[pos]; }
          function consume() { return tokens[pos++]; }

          function parseAdd() {
            var left = parseMul();
            while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
              var op = consume().v;
              var right = parseMul();
              left = op === '+' ? left + right : left - right;
            }
            return left;
          }
          function parseMul() {
            var left = parsePow();
            while (peek() && (
              (peek().t === 'op' && (peek().v === '*' || peek().v === '/')) ||
              (peek().t === 'id' || (peek().t === 'op' && peek().v === '('))
            )) {
              if (peek().t === 'op' && (peek().v === '*' || peek().v === '/')) {
                var op = consume().v;
                var right = parsePow();
                left = op === '*' ? left * right : left / right;
              } else {
                left = left * parsePow();
              }
            }
            return left;
          }
          function parsePow() {
            var base = parseUnary();
            if (peek() && peek().t === 'op' && peek().v === '^') {
              consume();
              return Math.pow(base, parsePow());
            }
            return base;
          }
          function parseUnary() {
            if (peek() && peek().t === 'op' && (peek().v === '-' || peek().v === '+')) {
              var op = consume().v;
              return op === '-' ? -parseUnary() : parseUnary();
            }
            return parsePrimary();
          }
          function parsePrimary() {
            var tok = peek();
            if (!tok) return NaN;
            if (tok.t === 'num') { consume(); return tok.v; }
            if (tok.t === 'op' && tok.v === '(') {
              consume();
              var val = parseAdd();
              if (peek() && peek().t === 'op' && peek().v === ')') consume();
              return val;
            }
            if (tok.t === 'id') {
              consume();
              var name = tok.v;
              if (peek() && peek().t === 'op' && peek().v === '(') {
                consume();
                var arg = parseAdd();
                if (peek() && peek().t === 'op' && peek().v === ')') consume();
                var fn = FUNCS[name.toLowerCase()];
                return fn ? fn(arg) : NaN;
              }
              if (Object.prototype.hasOwnProperty.call(env, name)) return env[name];
              if (Object.prototype.hasOwnProperty.call(CONSTS, name.toLowerCase())) return CONSTS[name.toLowerCase()];
              return NaN;
            }
            return NaN;
          }
          return parseAdd();
        };
      }

      var showDeriv = Boolean(spec.derivative);
      var showIntegral = Boolean(spec.integral);
      var paramValues = {};
      if (Array.isArray(spec.params)) {
        spec.params.forEach(function (p) { paramValues[p.name] = p.value; });
      }

      if (spec.mode === 'fn') {
        var derivBtn = document.createElement('button');
        derivBtn.type = 'button';
        derivBtn.className = 'pl-btn' + (showDeriv ? ' active' : '');
        derivBtn.textContent = "f'(x)";
        derivBtn.addEventListener('click', function () {
          showDeriv = !showDeriv;
          derivBtn.classList.toggle('active', showDeriv);
          draw();
        });
        controlsEl.appendChild(derivBtn);

        if (spec.integral) {
          var intBtn = document.createElement('button');
          intBtn.type = 'button';
          intBtn.className = 'pl-btn' + (showIntegral ? ' active' : '');
          intBtn.textContent = '∫ Area';
          intBtn.addEventListener('click', function () {
            showIntegral = !showIntegral;
            intBtn.classList.toggle('active', showIntegral);
            draw();
          });
          controlsEl.appendChild(intBtn);
        }

        if (Array.isArray(spec.params) && spec.params.length > 0) {
          paramsEl.style.display = 'grid';
          spec.params.forEach(function (p) {
            var box = document.createElement('div');
            box.className = 'pl-param';
            var row = document.createElement('div');
            row.className = 'pl-param-row';
            var lbl = document.createElement('span');
            lbl.textContent = p.label || p.name;
            var valEl = document.createElement('span');
            valEl.textContent = String(p.value);
            row.appendChild(lbl);
            row.appendChild(valEl);
            var slider = document.createElement('input');
            slider.type = 'range';
            slider.min = String(p.min);
            slider.max = String(p.max);
            slider.step = String(p.step);
            slider.value = String(p.value);
            slider.addEventListener('input', function () {
              paramValues[p.name] = parseFloat(slider.value);
              valEl.textContent = slider.value;
              draw();
            });
            box.appendChild(row);
            box.appendChild(slider);
            paramsEl.appendChild(box);
          });
        }
      } else {
        wrapEl.classList.add('bode');
      }

      var compiled = (spec.functions || []).map(function (f, i) {
        return {
          label: f.label || f.expr,
          color: f.color || PALETTE[i % PALETTE.length],
          fn: compileExpr(f.expr)
        };
      });

      // Evaluate H(j*w) = gain * prod(j*w - z_k) / prod(j*w - p_k) or num(jw)/den(jw)
      function evalBode(w) {
        var b = spec.bode;
        var re = b.gain || 1;
        var im = 0;
        function cMul(ar, ai, br, bi) { return [ar * br - ai * bi, ar * bi + ai * br]; }
        function cDiv(ar, ai, br, bi) {
          var d = br * br + bi * bi;
          if (d === 0) return [NaN, NaN];
          return [(ar * br + ai * bi) / d, (ai * br - ar * bi) / d];
        }
        if (b.num && b.num.length && b.den && b.den.length) {
          function evalPoly(coeffs) {
            var pr = 0, pi = 0, n = coeffs.length;
            for (var k = 0; k < n; k += 1) {
              var deg = n - 1 - k;
              var mag = Math.pow(w, deg) * coeffs[k];
              var mod = deg % 4;
              if (mod === 0) pr += mag;
              else if (mod === 1) pi += mag;
              else if (mod === 2) pr -= mag;
              else pi -= mag;
            }
            return [pr, pi];
          }
          var nr = evalPoly(b.num);
          var dr = evalPoly(b.den);
          var res = cDiv(nr[0], nr[1], dr[0], dr[1]);
          re = res[0]; im = res[1];
        } else {
          (b.zeros || []).forEach(function (z) {
            var r = cMul(re, im, -z, w);
            re = r[0]; im = r[1];
          });
          (b.poles || []).forEach(function (p) {
            var r = cDiv(re, im, -p, w);
            re = r[0]; im = r[1];
          });
        }
        var mag = Math.sqrt(re * re + im * im);
        var db = mag > 0 ? 20 * Math.log10(mag) : -120;
        var phase = Math.atan2(im, re) * (180 / Math.PI);
        return { db: db, phase: phase };
      }

      var hoverX = null;

      function draw() {
        var dpr = window.devicePixelRatio || 1;
        var rect = wrapEl.getBoundingClientRect();
        var w = Math.max(300, Math.floor(rect.width));
        var h = Math.max(240, Math.floor(rect.height));
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        var ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#0f0f17';
        ctx.fillRect(0, 0, w, h);

        if (spec.mode === 'bode') {
          drawBode(ctx, w, h);
        } else {
          drawFn(ctx, w, h);
        }
      }

      function drawFn(ctx, w, h) {
        var padL = 48, padR = 16, padT = 16, padB = 28;
        var pw = w - padL - padR;
        var ph = h - padT - padB;
        var xMin = spec.xRange[0], xMax = spec.xRange[1];
        var samples = 260;

        var allSeries = compiled.map(function (c) {
          var pts = [];
          for (var i = 0; i <= samples; i += 1) {
            var x = xMin + (i / samples) * (xMax - xMin);
            var env = Object.assign({}, paramValues, { x: x });
            var y = c.fn(env);
            pts.push({ x: x, y: Number.isFinite(y) ? y : null });
          }
          return { label: c.label, color: c.color, pts: pts, fn: c.fn };
        });

        var yMin = Infinity, yMax = -Infinity;
        if (spec.yRange) {
          yMin = spec.yRange[0]; yMax = spec.yRange[1];
        } else {
          allSeries.forEach(function (s) {
            s.pts.forEach(function (p) {
              if (p.y !== null && Math.abs(p.y) < 1e4) {
                if (p.y < yMin) yMin = p.y;
                if (p.y > yMax) yMax = p.y;
              }
            });
          });
          if (!Number.isFinite(yMin) || yMin === yMax) { yMin = -5; yMax = 5; }
          var span = yMax - yMin;
          yMin -= span * 0.12;
          yMax += span * 0.12;
        }

        function toPx(x) { return padL + ((x - xMin) / (xMax - xMin)) * pw; }
        function toPy(y) { return padT + ph - ((y - yMin) / (yMax - yMin)) * ph; }

        // Grid & Axes
        ctx.strokeStyle = '#1e2030';
        ctx.lineWidth = 1;
        ctx.font = '11px ui-monospace, monospace';
        ctx.fillStyle = '#8b8ca3';
        for (var gi = 0; gi <= 4; gi += 1) {
          var gy = padT + (gi / 4) * ph;
          var yVal = yMax - (gi / 4) * (yMax - yMin);
          ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(w - padR, gy); ctx.stroke();
          ctx.fillText(yVal.toFixed(1), 6, gy + 4);
        }
        for (var gx = 0; gx <= 4; gx += 1) {
          var px = padL + (gx / 4) * pw;
          var xVal = xMin + (gx / 4) * (xMax - xMin);
          ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, h - padB); ctx.stroke();
          ctx.fillText(xVal.toFixed(1), px - 12, h - 8);
        }
        if (yMin <= 0 && yMax >= 0) {
          ctx.strokeStyle = '#3b3e54';
          ctx.beginPath(); ctx.moveTo(padL, toPy(0)); ctx.lineTo(w - padR, toPy(0)); ctx.stroke();
        }
        if (xMin <= 0 && xMax >= 0) {
          ctx.strokeStyle = '#3b3e54';
          ctx.beginPath(); ctx.moveTo(toPx(0), padT); ctx.lineTo(toPx(0), h - padB); ctx.stroke();
        }

        // Integral shaded area on first function
        var areaText = '';
        if (showIntegral && spec.integral && allSeries[0]) {
          var a = Math.max(xMin, spec.integral[0]);
          var b = Math.min(xMax, spec.integral[1]);
          if (a < b) {
            var nInt = 80;
            var dx = (b - a) / nInt;
            var sum = 0;
            var fn0 = allSeries[0].fn;
            var y0Px = toPy(Math.max(yMin, Math.min(yMax, 0)));
            ctx.fillStyle = 'rgba(139, 92, 246, 0.22)';
            ctx.beginPath();
            ctx.moveTo(toPx(a), y0Px);
            for (var k = 0; k <= nInt; k += 1) {
              var xi = a + k * dx;
              var yi = fn0(Object.assign({}, paramValues, { x: xi }));
              if (Number.isFinite(yi)) {
                var weight = (k === 0 || k === nInt) ? 1 : (k % 2 === 1 ? 4 : 2);
                sum += weight * yi;
                ctx.lineTo(toPx(xi), Math.max(padT, Math.min(padT + ph, toPy(yi))));
              }
            }
            ctx.lineTo(toPx(b), y0Px);
            ctx.closePath();
            ctx.fill();
            var integralVal = (dx / 3) * sum;
            areaText = '  ∫[' + a + ',' + b + '] = ' + integralVal.toFixed(3);
          }
        }

        // Plot functions and optional derivatives
        allSeries.forEach(function (s) {
          ctx.strokeStyle = s.color;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          var pen = false;
          s.pts.forEach(function (p) {
            if (p.y === null || p.y < yMin - 50 || p.y > yMax + 50) { pen = false; return; }
            var cx = toPx(p.x), cy = toPy(p.y);
            if (!pen) { ctx.moveTo(cx, cy); pen = true; } else { ctx.lineTo(cx, cy); }
          });
          ctx.stroke();

          if (showDeriv) {
            ctx.save();
            ctx.setLineDash([5, 4]);
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            var dPen = false;
            var eps = (xMax - xMin) / 500;
            s.pts.forEach(function (p) {
              var yp = s.fn(Object.assign({}, paramValues, { x: p.x + eps }));
              var ym = s.fn(Object.assign({}, paramValues, { x: p.x - eps }));
              var dy = (yp - ym) / (2 * eps);
              if (!Number.isFinite(dy) || dy < yMin - 50 || dy > yMax + 50) { dPen = false; return; }
              var cx = toPx(p.x), cy = toPy(dy);
              if (!dPen) { ctx.moveTo(cx, cy); dPen = true; } else { ctx.lineTo(cx, cy); }
            });
            ctx.stroke();
            ctx.restore();
          }
        });

        // Legend
        legendEl.textContent = '';
        allSeries.forEach(function (s) {
          var item = document.createElement('span');
          item.className = 'pl-leg-item';
          var sw = document.createElement('span');
          sw.className = 'pl-swatch';
          sw.style.background = s.color;
          item.appendChild(sw);
          item.appendChild(document.createTextNode(s.label));
          legendEl.appendChild(item);
        });
        if (showDeriv) {
          var dItem = document.createElement('span');
          dItem.className = 'pl-leg-item';
          var dSw = document.createElement('span');
          dSw.className = 'pl-swatch';
          dSw.style.background = '#fbbf24';
          dItem.appendChild(dSw);
          dItem.appendChild(document.createTextNode("f'(x)"));
          legendEl.appendChild(dItem);
        }

        // Crosshair
        if (hoverX !== null && hoverX >= padL && hoverX <= w - padR) {
          var hx = xMin + ((hoverX - padL) / pw) * (xMax - xMin);
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(hoverX, padT); ctx.lineTo(hoverX, padT + ph); ctx.stroke();
          var vals = allSeries.map(function (s) {
            var hy = s.fn(Object.assign({}, paramValues, { x: hx }));
            return Number.isFinite(hy) ? (s.label + '=' + hy.toFixed(2)) : '';
          }).filter(Boolean);
          coordsEl.textContent = 'x=' + hx.toFixed(2) + '  ' + vals.join('  ') + areaText;
        } else {
          coordsEl.textContent = areaText ? areaText.trim() : 'Hover to inspect';
        }
      }

      function drawBode(ctx, w, h) {
        var padL = 52, padR = 16, padT = 16, padB = 26, gap = 20;
        var pw = w - padL - padR;
        var ph = (h - padT - padB - gap) / 2;
        var wMin = spec.bode.wRange[0], wMax = spec.bode.wRange[1];
        var logMin = Math.log10(wMin), logMax = Math.log10(wMax);
        var samples = 240;
        var pts = [];
        var dbMin = Infinity, dbMax = -Infinity;
        for (var i = 0; i <= samples; i += 1) {
          var lw = logMin + (i / samples) * (logMax - logMin);
          var omega = Math.pow(10, lw);
          var res = evalBode(omega);
          pts.push({ lw: lw, w: omega, db: res.db, phase: res.phase });
          if (Number.isFinite(res.db)) {
            if (res.db < dbMin) dbMin = res.db;
            if (res.db > dbMax) dbMax = res.db;
          }
        }
        if (!Number.isFinite(dbMin)) { dbMin = -60; dbMax = 20; }
        dbMin = Math.floor(dbMin / 20) * 20;
        dbMax = Math.ceil(dbMax / 20) * 20;
        if (dbMin === dbMax) { dbMin -= 20; dbMax += 20; }

        function toPx(lw) { return padL + ((lw - logMin) / (logMax - logMin)) * pw; }
        function toMagY(db) { return padT + ph - ((db - dbMin) / (dbMax - dbMin)) * ph; }
        var phTop = padT + ph + gap;
        function toPhY(deg) { return phTop + ph - ((deg - (-180)) / 360) * ph; }

        ctx.strokeStyle = '#1e2030';
        ctx.lineWidth = 1;
        ctx.font = '10.5px ui-monospace, monospace';
        ctx.fillStyle = '#8b8ca3';
        for (var d = Math.ceil(logMin); d <= Math.floor(logMax); d += 1) {
          var gx = toPx(d);
          ctx.beginPath(); ctx.moveTo(gx, padT); ctx.lineTo(gx, phTop + ph); ctx.stroke();
          ctx.fillText('1e' + d, gx - 10, h - 6);
        }
        // Magnitude 0 dB line
        if (dbMin <= 0 && dbMax >= 0) {
          ctx.strokeStyle = '#3b3e54';
          ctx.beginPath(); ctx.moveTo(padL, toMagY(0)); ctx.lineTo(w - padR, toMagY(0)); ctx.stroke();
        }
        ctx.fillText(dbMax + ' dB', 4, padT + 10);
        ctx.fillText(dbMin + ' dB', 4, padT + ph);
        ctx.fillText('+180°', 4, phTop + 10);
        ctx.fillText('-180°', 4, phTop + ph);

        // Magnitude curve
        ctx.strokeStyle = '#8b5cf6';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        pts.forEach(function (p, idx) {
          var cx = toPx(p.lw), cy = toMagY(p.db);
          if (idx === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
        });
        ctx.stroke();

        // Phase curve
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        pts.forEach(function (p, idx) {
          var cx = toPx(p.lw), cy = toPhY(p.phase);
          if (idx === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
        });
        ctx.stroke();

        legendEl.textContent = '';
        [['Magnitude (dB)', '#8b5cf6'], ['Phase (deg)', '#22d3ee']].forEach(function (pair) {
          var item = document.createElement('span');
          item.className = 'pl-leg-item';
          var sw = document.createElement('span');
          sw.className = 'pl-swatch';
          sw.style.background = pair[1];
          item.appendChild(sw);
          item.appendChild(document.createTextNode(pair[0]));
          legendEl.appendChild(item);
        });

        if (hoverX !== null && hoverX >= padL && hoverX <= w - padR) {
          var hLw = logMin + ((hoverX - padL) / pw) * (logMax - logMin);
          var hw = Math.pow(10, hLw);
          var hRes = evalBode(hw);
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(hoverX, padT); ctx.lineTo(hoverX, phTop + ph); ctx.stroke();
          coordsEl.textContent = 'ω=' + hw.toFixed(2) + ' rad/s  |H|=' + hRes.db.toFixed(1) + ' dB  ∠=' + hRes.phase.toFixed(1) + '°';
        } else {
          coordsEl.textContent = 'Hover to inspect ω';
        }
      }

      canvas.addEventListener('mousemove', function (e) {
        var r = canvas.getBoundingClientRect();
        hoverX = e.clientX - r.left;
        draw();
      });
      canvas.addEventListener('mouseleave', function () {
        hoverX = null;
        draw();
      });
      window.addEventListener('resize', draw);
      draw();
    })();
  </script>
</body>
</html>`;
  }

  T.buildPlotHtml = buildPlotHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
