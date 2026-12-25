(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }
  const { BASE_DARK_CSS } = T;

  // Round axis values (1, 2, 2.5 or 5 times a power of ten) inside a range, already printed.
  function niceTicks(min, max, count) {
    var rough = (max - min) / count, power = Math.pow(10, Math.floor(Math.log10(rough)));
    var step = [1, 2, 2.5, 5, 10].map(function (m) { return m * power; }).find(function (s) { return s >= rough * 0.75; }) || rough;
    var digits = Math.max(0, Math.min(6, -Math.floor(Math.log10(step)) + (/^25/.test(String(step).replace(/[^1-9]/g, '')) ? 1 : 0)));
    var out = [];
    for (var i = Math.ceil(min / step - 1e-9); i * step <= max + step * 1e-9; i += 1) {
      out.push({ value: i * step, text: (i * step || 0).toFixed(digits) });
    }
    return out;
  }

  // Turns "-x^2 + 2sin(x)" into a function of {x, …}, without eval. `names` are the letters it may use.
  // It throws when it can't read something: a curve that is drawn is the one that was written.
  // Embedded in the widget as source.
  function compileExpr(src, names) {
    var FUNCS = {
      sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan,
      sec: function (v) { return 1 / Math.cos(v); }, csc: function (v) { return 1 / Math.sin(v); }, cot: function (v) { return 1 / Math.tan(v); },
      sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
      exp: Math.exp, log: Math.log, ln: Math.log, log10: Math.log10, log2: Math.log2,
      sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign, sgn: Math.sign,
      min: Math.min, max: Math.max, pow: Math.pow, atan2: Math.atan2
    };
    var CONSTS = { pi: Math.PI, e: Math.E };
    var UP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
    var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
    var text = String(src || '').replace(/\*\*/g, '^').replace(/[−–]/g, '-').replace(/[·×⋅]/g, '*').replace(/÷/g, '/').replace(/π/g, ' pi ').replace(/√\s*(?=\()/g, 'sqrt').replace(/\bMath\./g, '')
      .replace(/⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, function (m) { return '^(' + m.replace('⁻', '-').replace(/[⁰-⁹¹²³]/g, function (c) { return UP.indexOf(c); }) + ')'; })
      .replace(/^\s*(?:y|[a-zA-Z]\s*\(\s*x\s*\))\s*=(?!=)/, '');
    var tokens = text.match(/(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[a-zA-Z_]\w*|[^\s]/g) || [];
    var pos = 0;
    var bars = 0;
    function next(v) {
      if (tokens[pos] !== v) return false;
      pos += 1;
      return true;
    }
    function need(v) {
      if (!next(v)) throw new Error(tokens[pos] === undefined ? '"' + v + '" is missing at the end' : 'unexpected "' + tokens[pos] + '"');
    }
    function sum() {
      var left = product();
      for (;;) {
        if (next('+')) left = join(left, product(), function (a, b) { return a + b; });
        else if (next('-')) left = join(left, product(), function (a, b) { return a - b; });
        else return left;
      }
    }
    function join(a, b, op) { return function (env) { return op(a(env), b(env)); }; }
    function product() {
      var left = signed();
      for (;;) {
        var t = tokens[pos];
        if (next('*')) left = join(left, signed(), function (a, b) { return a * b; });
        else if (next('/')) left = join(left, signed(), function (a, b) { return a / b; });
        // 2x, 2(x + 1), x sin(x), 2|x|
        else if (t !== undefined && (/^[a-zA-Z_(\d.]/.test(t) || (t === '|' && !bars))) left = join(left, power(), function (a, b) { return a * b; });
        else return left;
      }
    }
    // The minus of -x^2 comes after the power, as on paper.
    function signed() {
      if (next('-')) {
        var v = signed();
        return function (env) { return -v(env); };
      }
      return next('+') ? signed() : power();
    }
    function power() {
      var base = atom();
      return next('^') ? join(base, signed(), Math.pow) : base;
    }
    function atom() {
      var t = tokens[pos];
      if (t === undefined) throw new Error('it ends too early');
      pos += 1;
      if (/^[\d.]/.test(t) && t !== '.') {
        var n = parseFloat(t);
        return function () { return n; };
      }
      var inner;
      if (t === '(') {
        var around = bars;
        bars = 0;
        inner = sum();
        need(')');
        bars = around;
        return inner;
      }
      if (t === '|') {
        bars += 1;
        inner = sum();
        need('|');
        bars -= 1;
        return function (env) { return Math.abs(inner(env)); };
      }
      if (!/^[a-zA-Z_]/.test(t)) throw new Error('unexpected "' + t + '"');
      if (names.indexOf(t) !== -1) return function (env) { return env[t]; };
      var key = t.toLowerCase();
      if (has(FUNCS, key)) {
        // sin^2(x) is sin(x)^2.
        var by = next('^') ? atom() : null;
        need('(');
        var before = bars;
        bars = 0;
        var args = [sum()];
        while (next(',')) args.push(sum());
        need(')');
        bars = before;
        return function (env) {
          var v = FUNCS[key].apply(null, args.map(function (g) { return g(env); }));
          return by ? Math.pow(v, by(env)) : v;
        };
      }
      if (has(CONSTS, key)) return function () { return CONSTS[key]; };
      throw new Error('unknown name "' + t + '"');
    }
    var out = sum();
    if (pos < tokens.length) throw new Error('unexpected "' + tokens[pos] + '"');
    return out;
  }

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
    background: #1b1c1d; border: 1px solid #37393b; border-radius: 12px;
    padding: 16px; max-width: 100%; overflow: hidden;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.38);
  }
  .pl-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 12px; flex-wrap: wrap; }
  .pl-title { font-size: 16px; font-weight: 600; color: #e3e3e3; margin: 0; overflow-wrap: anywhere; }
  .pl-sub { font-size: 12px; color: #9aa0a6; margin: 3px 0 0; overflow-wrap: anywhere; }
  .pl-controls { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .pl-btn {
    background: #282a2c; color: #c4c7c5; border: 1px solid #37393b;
    border-radius: 8px; padding: 4px 9px; font-size: 12px; font-weight: 500; cursor: pointer;
  }
  .pl-btn:hover { background: #37393b; border-color: #4f46e5; }
  .pl-btn.active { background: rgba(139, 92, 246, 0.24); border-color: #8b5cf6; color: #ede9fe; }
  .pl-params {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 10px; margin-bottom: 12px; padding: 10px 12px;
    background: #1b1c1d; border: 1px solid #37393b; border-radius: 12px;
  }
  .pl-param { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: #c4c7c5; }
  .pl-param-row { display: flex; justify-content: space-between; font-family: ui-monospace, monospace; }
  .pl-param input[type="range"] { width: 100%; accent-color: #8b5cf6; cursor: pointer; }
  .pl-canvas-wrap { position: relative; width: 100%; height: 320px; background: #131314; border: 1px solid #37393b; border-radius: 12px; overflow: hidden; }
  .pl-canvas-wrap.bode { height: 360px; }
  canvas { width: 100%; height: 100%; display: block; cursor: crosshair; }
  .pl-readout {
    display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;
    margin-top: 10px; font-size: 12px; color: #9aa0a6; font-family: ui-monospace, monospace;
  }
  .pl-legend { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }
  .pl-leg-item { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: #e3e3e3; }
  .pl-note { margin: 8px 0 0; font-size: 12px; color: #fbbf24; overflow-wrap: anywhere; }
  .pl-leg-item, #pl-coords { overflow-wrap: anywhere; min-width: 0; }
  .pl-param-row span { min-width: 0; overflow-wrap: anywhere; }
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
    <p class="pl-note" id="pl-note" hidden></p>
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

      ${compileExpr.toString()}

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

      var names = ['x'].concat(Object.keys(paramValues));
      var wrong = [];
      var compiled = (spec.functions || []).map(function (f, i) {
        try {
          return { label: f.label || f.expr, color: f.color || PALETTE[i % PALETTE.length], fn: compileExpr(f.expr, names) };
        } catch (err) {
          wrong.push('"' + f.expr + '": ' + err.message);
          return null;
        }
      }).filter(Boolean);
      // Nothing to draw is an error; one bad function among good ones is a line under them.
      if (wrong.length && !compiled.length) throw new Error('Cannot read the function. ' + wrong.join('; '));
      if (wrong.length) {
        var noteEl = document.getElementById('pl-note');
        noteEl.textContent = 'Not drawn: ' + wrong.join('; ');
        noteEl.hidden = false;
      }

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
        ctx.clearRect(0, 0, w, h);

        if (spec.mode === 'bode') {
          drawBode(ctx, w, h);
        } else {
          drawFn(ctx, w, h);
        }
      }

      ${niceTicks.toString()}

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
          // The derivative counts too, unless it is so steep that it would flatten the function.
          if (showDeriv) {
            var dMin = Infinity, dMax = -Infinity, step = (xMax - xMin) / samples;
            allSeries.forEach(function (s) {
              for (var k = 1; k < s.pts.length; k += 1) {
                if (s.pts[k].y === null || s.pts[k - 1].y === null) continue;
                var slope = (s.pts[k].y - s.pts[k - 1].y) / step;
                dMin = Math.min(dMin, slope);
                dMax = Math.max(dMax, slope);
              }
            });
            if (Math.max(yMax, dMax) - Math.min(yMin, dMin) <= span * 4) {
              yMin = Math.min(yMin, dMin);
              yMax = Math.max(yMax, dMax);
              span = yMax - yMin;
            }
          }
          yMin -= span * 0.12;
          yMax += span * 0.12;
        }

        function toPx(x) { return padL + ((x - xMin) / (xMax - xMin)) * pw; }
        function toPy(y) { return padT + ph - ((y - yMin) / (yMax - yMin)) * ph; }

        // Grid & Axes
        ctx.strokeStyle = '#282a2c';
        ctx.lineWidth = 1;
        ctx.font = '12px ui-monospace, monospace';
        ctx.fillStyle = '#9aa0a6';
        niceTicks(yMin, yMax, 5).forEach(function (t) {
          var gy = toPy(t.value);
          ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(w - padR, gy); ctx.stroke();
          ctx.textAlign = 'right';
          ctx.fillText(t.text, padL - 8, gy + 4);
        });
        niceTicks(xMin, xMax, 5).forEach(function (t) {
          var px = toPx(t.value);
          ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, h - padB); ctx.stroke();
          ctx.textAlign = 'center';
          ctx.fillText(t.text, px, h - 8);
        });
        ctx.textAlign = 'left';
        if (yMin <= 0 && yMax >= 0) {
          ctx.strokeStyle = '#4a4d50';
          ctx.beginPath(); ctx.moveTo(padL, toPy(0)); ctx.lineTo(w - padR, toPy(0)); ctx.stroke();
        }
        if (xMin <= 0 && xMax >= 0) {
          ctx.strokeStyle = '#4a4d50';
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

        // Plot functions and optional derivatives, never over the axis labels
        ctx.save();
        ctx.beginPath(); ctx.rect(padL, padT, pw, ph); ctx.clip();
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
        ctx.restore();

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

        ctx.strokeStyle = '#282a2c';
        ctx.lineWidth = 1;
        ctx.font = '12px ui-monospace, monospace';
        ctx.fillStyle = '#9aa0a6';
        for (var d = Math.ceil(logMin); d <= Math.floor(logMax); d += 1) {
          var gx = toPx(d);
          ctx.beginPath(); ctx.moveTo(gx, padT); ctx.lineTo(gx, phTop + ph); ctx.stroke();
          ctx.fillText('1e' + d, gx - 10, h - 6);
        }
        // Magnitude 0 dB line
        if (dbMin <= 0 && dbMax >= 0) {
          ctx.strokeStyle = '#4a4d50';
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

  T.niceTicks = niceTicks;
  T.compileExpr = compileExpr;
  T.buildPlotHtml = buildPlotHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
