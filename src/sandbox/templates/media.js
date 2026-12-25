// Maps and photos, for `ui` and `travel` widgets. Nothing is loaded until the user presses a load
// button (once per widget; the choice is saved with its progress). The network is reached only
// through window.giuLookup, answered by src/bridge/lookup.js. Without it (a downloaded page) or
// before the click, a map still shows its places and their order.
(function (root) {
  'use strict';

  const T = root.GeminiInlineTemplates;
  if (!T) {
    return;
  }

  // Web Mercator, in pixels of a world 256 * 2^zoom wide.
  function mapProject(lat, lng, zoom) {
    const size = 256 * Math.pow(2, zoom);
    const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
    return [((lng + 180) / 360) * size, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size];
  }

  // The closest zoom that shows every point: { zoom, x, y } with the centre in world pixels.
  function mapFit(points, width, height) {
    const pad = 44;
    for (let zoom = points.length > 1 ? 16 : 14; zoom >= 0; zoom -= 1) {
      const at = points.map(function (p) { return mapProject(p.lat, p.lng, zoom); });
      const xs = at.map(function (p) { return p[0]; });
      const ys = at.map(function (p) { return p[1]; });
      const x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      if (!zoom || (x1 - x0 <= width - 2 * pad && y1 - y0 <= height - 2 * pad)) return { zoom: zoom, x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    }
    return { zoom: 0, x: 128, y: 128 };
  }

  const MEDIA_CSS = `
  .giu-map { position: relative; overflow: hidden; border: 1px solid #37393b; border-radius: 12px; background: #1b1c1d; touch-action: pan-y; cursor: grab; user-select: none; }
  .giu-map.moving { cursor: grabbing; }
  .giu-map-tiles, .giu-map-lines, .giu-map-pins { position: absolute; inset: 0; }
  .giu-map-tiles img { position: absolute; width: 256px; height: 256px; max-width: none; pointer-events: none; }
  .giu-map-lines { pointer-events: none; width: 100%; height: 100%; }
  .giu-map-pin { position: absolute; width: 24px; height: 24px; margin: -12px 0 0 -12px; padding: 0; border-radius: 50%; border: 2px solid #ffffff; background: #8b5cf6; color: #ffffff; font: inherit; font-size: 12px; font-weight: 700; line-height: 1; cursor: pointer; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5); }
  .giu-map-pin.on { transform: scale(1.25); z-index: 2; }
  .giu-map-buttons { position: absolute; top: 8px; right: 8px; display: flex; gap: 6px; z-index: 3; }
  .giu-map-buttons button, .giu-photo-load { background: #282a2c; color: #e3e3e3; border: 1px solid #4a4d50; border-radius: 8px; min-width: 30px; height: 30px; padding: 0 9px; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
  .giu-map-buttons button:hover, .giu-photo-load:hover { border-color: #8b5cf6; }
  .giu-map-info { position: absolute; left: 8px; bottom: 26px; max-width: calc(100% - 16px); background: #1b1c1d; border: 1px solid #4a4d50; border-radius: 8px; padding: 7px 10px; font-size: 13px; color: #e3e3e3; z-index: 3; cursor: default; }
  .giu-map-info small { display: block; font-size: 12px; color: #9aa0a6; }
  .giu-map-credit { position: absolute; right: 0; bottom: 0; background: #1b1c1d; color: #9aa0a6; font-size: 12px; line-height: 1.3; padding: 1px 6px; border-radius: 8px 0 0 0; z-index: 2; }
  .giu-map-credit a, .giu-photo-credit a { color: inherit; }
  .giu-map-filter { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
  .giu-map-filter button { display: inline-flex; align-items: center; gap: 6px; background: #282a2c; color: #c4c7c5; border: 1px solid #37393b; border-radius: 999px; padding: 3px 10px; font: inherit; font-size: 12px; cursor: pointer; }
  .giu-map-filter button[aria-pressed="false"] { opacity: 0.5; text-decoration: line-through; }
  .giu-map-filter i { width: 8px; height: 8px; border-radius: 50%; }
  .giu-map-note { font-size: 12px; color: #9aa0a6; margin-top: 4px; }
  .giu-map-photos { display: flex; gap: 10px; overflow-x: auto; margin-top: 10px; }
  .giu-map-photos:empty { display: none; }
  .giu-map-photo { flex: 0 0 180px; min-width: 0; }
  .giu-map-photo button { background: none; border: 0; padding: 4px 0; color: #e3e3e3; font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
  .giu-map-photo button:hover { text-decoration: underline; }
  .giu-photo { margin: 0; }
  .giu-photo-frame { position: relative; container-type: inline-size; display: flex; flex-direction: column; gap: 8px; align-items: center; justify-content: center; width: 100%; box-sizing: border-box; aspect-ratio: 16 / 9; border-radius: 12px; background: #282a2c; overflow: hidden; color: #9aa0a6; font-size: 13px; text-align: center; }
  .giu-photo-frame > span { padding: 0 12px; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
  .giu-photo-frame > svg { width: 22px; height: 22px; opacity: 0.7; }
  .giu-photo-frame:has(> button) > svg { display: none; }
  .giu-photo-frame.ask, .giu-mosaic.ask { cursor: pointer; }
  .giu-photo-frame img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
  .giu-photo-load { min-height: 32px; border-radius: 999px; padding: 0 12px; background: #1b1c1d; white-space: nowrap; }
  /* A thumbnail has its name beside it. */
  @container (max-width: 170px) {
    .giu-photo-frame > span.name { display: none; }
    .giu-photo-load { padding: 0 8px; font-size: 12px; }
  }
  .giu-mosaic { position: relative; display: grid; gap: 2px; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); grid-auto-rows: minmax(0, 1fr); aspect-ratio: 2 / 1; border-radius: 12px; overflow: hidden; }
  .giu-mosaic > div { position: relative; min-width: 0; min-height: 0; background: #282a2c; overflow: hidden; }
  .giu-mosaic > div > span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; position: absolute; left: 12px; right: 12px; bottom: 10px; font-size: 13px; line-height: 1.3; color: #9aa0a6; overflow-wrap: anywhere; }
  .giu-mosaic img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
  .giu-mosaic .giu-photo-load { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); }
  .giu-mosaic.n1, .giu-mosaic.n2 { aspect-ratio: 5 / 2; }
  .giu-mosaic.n1 { grid-template-columns: minmax(0, 1fr); }
  .giu-mosaic.n2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .giu-mosaic.n3 > :first-child, .giu-mosaic.n5 > :first-child { grid-row: span 2; }
  .giu-mosaic.n4 { grid-template-columns: repeat(2, minmax(0, 1fr)); aspect-ratio: 3 / 2; }
  .giu-mosaic.n5 { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr); }
  .giu-mosaic.many { grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-rows: auto; aspect-ratio: auto; }
  .giu-mosaic.many > div { aspect-ratio: 4 / 3; }
  .giu-mosaic.many.wide2 > :first-child { grid-column: span 2; aspect-ratio: auto; }
  .giu-mosaic.many.wide3 > :first-child { grid-column: span 3; aspect-ratio: 5 / 2; }
  @media (max-width: 460px) {
    .giu-mosaic { aspect-ratio: 3 / 2; }
    .giu-mosaic.n1, .giu-mosaic.n2 { aspect-ratio: 16 / 9; }
    .giu-mosaic.n5 { grid-template-columns: repeat(2, minmax(0, 1fr)); aspect-ratio: 1; }
    .giu-mosaic.n5 > :first-child { grid-row: auto; grid-column: span 2; }
    .giu-mosaic.many { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .giu-mosaic.many:is(.wide1, .wide2, .wide3) > :first-child { grid-column: auto; aspect-ratio: 4 / 3; }
    .giu-mosaic.many.odd > :first-child { grid-column: span 2; aspect-ratio: 16 / 9; }
    .giu-mosaic > div > span { left: 10px; right: 10px; bottom: 8px; font-size: 12px; }
  }
  .giu-photo-credit { font-size: 12px; color: #9aa0a6; margin-top: 6px; overflow-wrap: anywhere; }
  .giu-photo-credit a { text-decoration: none; }
  .giu-photo-credit a:hover { text-decoration: underline; }`;

  // Runs inside the widget: embedded as source, so it uses only its arguments and globals.
  // `allowed` is the saved choice; onAllow stores a new one.
  function giuMedia(window, document, project, fit, allowed, onAllow) {
    const COLORS = ['#8b5cf6', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#ef4444', '#64748b'];
    const NS = 'http://www.w3.org/2000/svg';
    const online = typeof window.giuLookup === 'function';
    let on = Boolean(allowed) && online;
    const waiting = [];

    function el(tag, className, text) {
      const e = document.createElement(tag);
      if (className) e.className = className;
      if (text !== undefined) e.textContent = text;
      return e;
    }
    function button(label, title, onClick) {
      const b = el('button', '', label);
      b.type = 'button';
      if (title) {
        b.title = title;
        b.setAttribute('aria-label', title);
      }
      b.addEventListener('click', onClick);
      return b;
    }
    function link(text, href) {
      const a = el('a', '', text);
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      return a;
    }
    function whenAllowed(fn) {
      if (on) fn();
      else waiting.push(fn);
    }
    function allow() {
      if (on || !online) return;
      on = true;
      if (onAllow) onAllow();
      waiting.splice(0).forEach(function (fn) { fn(); });
    }

    // Each photo is asked for once, also when the widget is drawn again.
    const found = new Map();
    function findPhoto(query) {
      if (!found.has(query)) {
        found.set(query, window.giuLookup('photo', query).then(function (got) {
          if (got && String(got.url).indexOf('data:image/') === 0) return got;
          found.delete(query);
          return null;
        }, function () {
          found.delete(query);
          return null;
        }));
      }
      return found.get(query);
    }
    // One click loads every photo, so only the first empty frame in view shows the button; the
    // others can be clicked too.
    let shownLoad = null;
    function offerLoad(frame, holder) {
      frame.classList.add('ask');
      const click = function () { allow(); };
      frame.addEventListener('click', click);
      let load = null;
      if (!shownLoad || !shownLoad.isConnected || !shownLoad.offsetParent) {
        load = shownLoad = button('Load photos', 'Load photos and maps from Wikipedia and OpenStreetMap', allow);
        load.className = 'giu-photo-load';
        holder.appendChild(load);
      }
      whenAllowed(function () {
        frame.classList.remove('ask');
        frame.removeEventListener('click', click);
        if (load && load.parentNode) load.parentNode.removeChild(load);
      });
    }
    function creditLink(got) {
      const title = String(got.title || '').replace(/\.(?:jpe?g|png|webp|gif|tiff?)$/i, '');
      return /^https:\/\/[a-z.]+\.(?:wikipedia|wikimedia)\.org\//.test(String(got.page)) ? link(title, got.page) : document.createTextNode(title);
    }

    // A real photo found by name: {query, alt, ratio}.
    function photo(box, spec) {
      const query = String(spec.query || '').trim().slice(0, 120);
      const key = JSON.stringify([query, spec.alt, spec.ratio]);
      if (box.giuPhoto === key) return;
      box.giuPhoto = key;
      box.textContent = '';
      const fig = el('figure', 'giu-photo');
      const frame = el('div', 'giu-photo-frame');
      if (/^\d+(?:\.\d+)?\s*(?:[/:]\s*\d+(?:\.\d+)?)?$/.test(String(spec.ratio || ''))) frame.style.aspectRatio = String(spec.ratio).replace(':', '/');
      fig.appendChild(frame);
      box.appendChild(fig);
      const name = spec.alt || query;
      const glyph = document.createElementNS(NS, 'svg');
      const outline = document.createElementNS(NS, 'path');
      const set = { d: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 17l5-5 4 4 3-3 6 5M15.5 8.5h.01', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
      Object.keys(set).forEach(function (k) { outline.setAttribute(k, set[k]); });
      glyph.setAttribute('viewBox', '0 0 24 24');
      glyph.setAttribute('aria-hidden', 'true');
      glyph.appendChild(outline);
      frame.appendChild(glyph);
      frame.appendChild(el('span', 'name', name));
      if (!query || !online) return;
      if (!on) offerLoad(frame, frame);
      whenAllowed(function () {
        if (box.giuPhoto !== key) return;
        const wait = el('span', '', 'Loading…');
        frame.appendChild(wait);
        findPhoto(query).then(function (got) {
          if (box.giuPhoto !== key) return;
          if (!got) {
            wait.textContent = 'No photo found';
            return;
          }
          frame.textContent = '';
          const img = el('img');
          img.alt = name;
          img.src = got.url;
          frame.appendChild(img);
          const credit = el('figcaption', 'giu-photo-credit');
          credit.appendChild(creditLink(got));
          if (got.source) credit.appendChild(document.createTextNode(' · ' + got.source));
          fig.appendChild(credit);
        });
      });
    }

    // Up to nine photos in one frame: {photos: [{query, alt, url}]}. One that isn't found gives its
    // place to the others.
    function mosaic(box, spec) {
      const photos = (Array.isArray(spec.photos) ? spec.photos : []).slice(0, 9);
      const key = JSON.stringify(photos);
      if (box.giuPhoto === key) return;
      box.giuPhoto = key;
      box.textContent = '';
      if (!photos.length) return;
      const frame = el('div');
      box.appendChild(frame);
      let tiles = photos.map(function (p) {
        const tile = el('div');
        tile.appendChild(el('span', '', p.alt || p.query));
        frame.appendChild(tile);
        return tile;
      });
      const arrange = function () {
        const n = tiles.length;
        // In rows of three the first photo takes the places that would stay empty.
        frame.className = 'giu-mosaic ' + (n < 6 ? 'n' + n : 'many wide' + (1 + (3 - n % 3) % 3) + (n % 2 ? ' odd' : ''));
      };
      const fill = function (tile, p, url) {
        const img = el('img');
        img.alt = p.alt || p.query;
        img.title = img.alt;
        img.src = url;
        tile.textContent = '';
        tile.appendChild(img);
      };
      arrange();
      photos.forEach(function (p, i) { if (p.url) fill(tiles[i], p, p.url); });
      if (!online || photos.every(function (p) { return p.url; })) return;
      // In the first photo, where it covers no edge.
      if (!on) offerLoad(frame, tiles[photos.findIndex(function (p) { return !p.url; })]);
      whenAllowed(function () {
        if (box.giuPhoto !== key) return;
        Promise.all(photos.map(function (p, i) {
          if (p.url) return { own: true };
          return findPhoto(String(p.query).trim().slice(0, 120)).then(function (got) {
            if (got && box.giuPhoto === key) fill(tiles[i], p, got.url);
            return got;
          });
        })).then(function (all) {
          if (box.giuPhoto !== key) return;
          // With no photo at all the names stay.
          if (all.some(Boolean)) {
            tiles = tiles.filter(function (tile, i) {
              if (!all[i]) frame.removeChild(tile);
              return all[i];
            });
            arrange();
          } else {
            box.appendChild(el('div', 'giu-photo-credit', 'No photos found'));
          }
          const credit = el('div', 'giu-photo-credit');
          const sources = [];
          all.forEach(function (got) {
            if (!got || got.own) return;
            if (credit.firstChild) credit.appendChild(document.createTextNode(', '));
            credit.appendChild(creditLink(got));
            if (got.source && sources.indexOf(got.source) === -1) sources.push(got.source);
          });
          if (!credit.firstChild) return;
          if (sources.length) credit.appendChild(document.createTextNode(' · ' + sources.join(', ')));
          box.appendChild(credit);
        });
      });
    }

    // The map adds the numbers: "2. Belém" as the second place is just "Belém".
    function numbered(label, n) {
      const m = /^(\d+)[.)]\s+(\S.*)$/.exec(label);
      return m && Number(m[1]) === n ? m[2] : label;
    }

    // {markers: [{lat, lng, label, note, category, color, photo}], route, height}
    function map(box, spec) {
      const given = Array.isArray(spec.markers) ? spec.markers : [];
      const places = given.filter(function (m) {
        // Number([]) and Number(true) would be places too.
        const said = function (v) { return typeof v === 'number' || (typeof v === 'string' && v.trim() !== ''); };
        return m && said(m.lat) && said(m.lng) && Math.abs(Number(m.lat)) <= 85 && Math.abs(Number(m.lng)) <= 180;
      }).slice(0, 100).map(function (m, i) {
        return { lat: Number(m.lat), lng: Number(m.lng), label: numbered(String(m.label || m.title || m.name || 'Place ' + (i + 1)), i + 1), note: m.note ? String(m.note) : '', category: m.category && typeof m.category !== 'object' ? String(m.category) : '', color: m.color, photo: m.photo ? String(m.photo) : '', n: i + 1 };
      });
      const key = JSON.stringify([places, spec.route, spec.height]);
      if (box.giuMap && box.giuMap.key === key) return;
      if (box.giuMap && box.giuMap.stop) box.giuMap.stop();
      const self = (box.giuMap = { key: key });
      box.textContent = '';
      if (!places.length) {
        box.appendChild(el('div', 'giu-map-note', 'No places to show.'));
        return;
      }

      const height = Math.max(180, Math.min(600, Number(spec.height) || 300));
      const kinds = places.map(function (p) { return p.category; }).filter(function (c, i, all) { return c && all.indexOf(c) === i; });
      // A number on yellow or green is black: white would not be read.
      const darkOn = function (c) {
        const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
        return Boolean(m) && 0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16) > 125;
      };
      const colorOf = function (p) { return p.color || COLORS[Math.max(0, kinds.indexOf(p.category)) % COLORS.length]; };
      const hidden = {};
      const shown = function () { return places.filter(function (p) { return !hidden[p.category]; }); };

      if (kinds.length > 1) {
        const bar = el('div', 'giu-map-filter');
        kinds.forEach(function (kind, i) {
          const b = button('', '', function () {
            hidden[kind] = !hidden[kind];
            b.setAttribute('aria-pressed', String(!hidden[kind]));
            loadRoute();
            draw();
          });
          b.setAttribute('aria-pressed', 'true');
          const dot = el('i');
          dot.style.background = COLORS[i % COLORS.length];
          b.appendChild(dot);
          b.appendChild(el('span', '', kind));
          bar.appendChild(b);
        });
        box.appendChild(bar);
      }

      const frame = el('div', 'giu-map');
      frame.style.height = height + 'px';
      const tiles = el('div', 'giu-map-tiles');
      const lines = document.createElementNS(NS, 'svg');
      lines.setAttribute('class', 'giu-map-lines');
      const pins = el('div', 'giu-map-pins');
      const buttons = el('div', 'giu-map-buttons');
      const info = el('div', 'giu-map-info');
      info.style.display = 'none';
      [tiles, lines, pins, buttons, info].forEach(function (x) { frame.appendChild(x); });
      box.appendChild(frame);
      const note = el('div', 'giu-map-note');
      box.appendChild(note);
      // Real photos of the places, in a row under the map, once loading is allowed.
      const withPhoto = places.filter(function (p) { return p.photo; });
      if (withPhoto.length && online) {
        const strip = el('div', 'giu-map-photos');
        box.appendChild(strip);
        whenAllowed(function () {
          if (!strip.isConnected || strip.firstChild) return;
          withPhoto.forEach(function (p) {
            const card = el('div', 'giu-map-photo');
            const holder = el('div');
            card.appendChild(holder);
            card.appendChild(button(p.n + '. ' + p.label, 'Show ' + p.label + ' on the map', function () { picked = p; draw(); }));
            strip.appendChild(card);
            photo(holder, { query: p.photo, alt: p.label });
          });
        });
      }

      let view = null;
      let width = 0;
      let line = null; // streets, once loaded
      let picked = null;
      const images = new Map();
      const dark = (function () {
        const m = /(\d+)\D+(\d+)\D+(\d+)/.exec(window.getComputedStyle(document.body).backgroundColor || '');
        return !m || Number(m[1]) + Number(m[2]) + Number(m[3]) < 380;
      })();

      const pixel = function (lat, lng) {
        const p = project(lat, lng, view.zoom);
        return [p[0] - view.x + width / 2, p[1] - view.y + height / 2];
      };

      function drawTiles() {
        if (!on) return;
        const count = Math.pow(2, view.zoom);
        const wanted = {};
        const left = view.x - width / 2;
        const top = view.y - height / 2;
        for (let tx = Math.floor(left / 256); tx * 256 < left + width; tx += 1) {
          for (let ty = Math.max(0, Math.floor(top / 256)); ty < count && ty * 256 < top + height; ty += 1) {
            const id = view.zoom + '/' + tx + '/' + ty;
            wanted[id] = true;
            let img = images.get(id);
            if (!img) {
              img = el('img');
              img.alt = '';
              img.style.visibility = 'hidden';
              images.set(id, img);
              const target = img;
              window.giuLookup('tile', { z: view.zoom, x: ((tx % count) + count) % count, y: ty, dark: dark }).then(function (got) {
                if (!got || String(got.url).indexOf('data:image/') !== 0) return;
                target.src = got.url;
                target.style.visibility = '';
              });
            }
            img.style.left = Math.round(tx * 256 - left) + 'px';
            img.style.top = Math.round(ty * 256 - top) + 'px';
            if (!img.parentNode) tiles.appendChild(img);
          }
        }
        images.forEach(function (img, id) {
          if (wanted[id]) return;
          if (img.parentNode) tiles.removeChild(img);
          if (images.size > 150) images.delete(id);
        });
      }

      function draw() {
        if (!view || !width) return;
        drawTiles();
        lines.textContent = '';
        const list = shown();
        if (spec.route && list.length > 1) {
          const path = document.createElementNS(NS, 'polyline');
          path.setAttribute('points', (line || list.map(function (p) { return [p.lat, p.lng]; })).map(function (p) { return pixel(p[0], p[1]).map(Math.round).join(','); }).join(' '));
          path.setAttribute('fill', 'none');
          path.setAttribute('stroke', '#8b5cf6');
          path.setAttribute('stroke-width', '4');
          path.setAttribute('stroke-linejoin', 'round');
          path.setAttribute('stroke-opacity', '0.85');
          if (!line) path.setAttribute('stroke-dasharray', '7 6');
          lines.appendChild(path);
        }
        pins.textContent = '';
        list.forEach(function (p) {
          const at = pixel(p.lat, p.lng);
          const pin = button(String(p.n), p.label, function () {
            picked = picked === p ? null : p;
            draw();
          });
          pin.className = 'giu-map-pin' + (picked === p ? ' on' : '');
          pin.style.left = at[0] + 'px';
          pin.style.top = at[1] + 'px';
          pin.style.background = colorOf(p);
          pin.style.color = darkOn(colorOf(p)) ? 'black' : 'white';
          pins.appendChild(pin);
        });
        info.style.display = picked && !hidden[picked.category] ? '' : 'none';
        info.textContent = '';
        if (picked) {
          info.appendChild(el('strong', '', picked.n + '. ' + picked.label));
          if (picked.note) info.appendChild(el('small', '', picked.note));
        }
      }

      // Stops close to each other are walked, unless the widget says otherwise.
      function onFoot(list) {
        return list.every(function (p, i) {
          if (!i) return true;
          const a = list[i - 1];
          const k = Math.PI / 180;
          return Math.hypot((p.lat - a.lat) * k, (p.lng - a.lng) * k * Math.cos(p.lat * k)) * 6371 < 2.5;
        });
      }

      let asked = 0;
      function loadRoute() {
        line = null;
        asked += 1;
        const mine = asked;
        const list = shown();
        note.textContent = '';
        if (!spec.route || list.length < 2) return;
        note.textContent = 'Dashed: straight lines between places, not a route.';
        if (!on || list.length > 25) return;
        const walk = spec.route === 'walk' || (spec.route !== 'drive' && onFoot(list));
        window.giuLookup('route', { points: list.map(function (p) { return [p.lat, p.lng]; }), walk: walk }).then(function (got) {
          if (mine !== asked || !got || !Array.isArray(got.line) || got.line.length < 2) return;
          line = got.line;
          note.textContent = (walk ? 'On foot: ' : 'By car: ') + (Math.round(got.km * 10) / 10).toLocaleString() + ' km, about ' + Math.max(1, Math.round(got.minutes)) + ' min (OSRM).';
          draw();
        });
      }

      function zoomBy(by, x, y) {
        const next = Math.max(1, Math.min(18, view.zoom + by));
        const k = Math.pow(2, next - view.zoom);
        // The point under the pointer stays where it is.
        const dx = x === undefined ? 0 : x - width / 2;
        const dy = y === undefined ? 0 : y - height / 2;
        view = { zoom: next, x: (view.x + dx) * k - dx, y: (view.y + dy) * k - dy };
        draw();
      }

      if (!on && online) {
        const load = button('Load map', 'Load the map from OpenStreetMap, and photos from Wikipedia', allow);
        buttons.appendChild(load);
        whenAllowed(function () { if (load.parentNode) buttons.removeChild(load); });
      }
      buttons.appendChild(button('−', 'Zoom out', function () { zoomBy(-1); }));
      buttons.appendChild(button('+', 'Zoom in', function () { zoomBy(1); }));
      buttons.appendChild(button('⤢', 'Show all places', function () {
        view = fit(shown().length ? shown() : places, width, height);
        draw();
      }));

      let drag = null;
      frame.addEventListener('pointerdown', function (e) {
        if (e.button || (e.target.closest && e.target.closest('button, a, .giu-map-info'))) return;
        drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
        frame.setPointerCapture(e.pointerId);
        frame.classList.add('moving');
      });
      frame.addEventListener('pointermove', function (e) {
        if (!drag) return;
        view = { zoom: view.zoom, x: drag.vx - (e.clientX - drag.x), y: drag.vy - (e.clientY - drag.y) };
        draw();
      });
      ['pointerup', 'pointercancel'].forEach(function (type) {
        frame.addEventListener(type, function () {
          drag = null;
          frame.classList.remove('moving');
        });
      });
      // As in every widget: a plain wheel scrolls the chat, Ctrl/⌘ + wheel zooms.
      let turned = 0;
      frame.addEventListener('wheel', function (e) {
        if (!e.ctrlKey && !e.metaKey) {
          if (window.giuShowZoomHint) window.giuShowZoomHint();
          return;
        }
        e.preventDefault();
        turned += e.deltaY;
        if (Math.abs(turned) < 40) return;
        const r = frame.getBoundingClientRect();
        zoomBy(turned > 0 ? -1 : 1, e.clientX - r.left, e.clientY - r.top);
        turned = 0;
      }, { passive: false });

      function resize() {
        const w = frame.clientWidth;
        if (!w || w === width) return;
        width = w;
        view = fit(places, width, height);
        draw();
      }
      if (window.ResizeObserver) {
        const seen = new window.ResizeObserver(resize);
        seen.observe(frame);
        self.stop = function () { seen.disconnect(); };
      }
      resize();
      loadRoute();
      whenAllowed(function () {
        if (box.giuMap !== self) return;
        if (!frame.querySelector('.giu-map-credit')) {
          const credit = el('div', 'giu-map-credit');
          [['OpenFreeMap', 'https://openfreemap.org'], ['© OpenMapTiles', 'https://www.openmaptiles.org'], ['© OpenStreetMap', 'https://www.openstreetmap.org/copyright']].forEach(function (c) {
            credit.appendChild(link(c[0], c[1]));
            credit.appendChild(document.createTextNode(' '));
          });
          frame.appendChild(credit);
        }
        if (!line) loadRoute();
        draw();
      });
    }

    return { map: map, photo: photo, mosaic: mosaic, whenAllowed: whenAllowed, allow: allow, allowed: function () { return on; }, online: online };
  }

  // `window.giuStartMedia(allowed, onAllow)` returns { map, photo, mosaic }.
  const MEDIA_JS = `${T.WHEEL_ZOOM_JS}
  <script>
    window.giuStartMedia = function (allowed, onAllow) {
      return (${giuMedia.toString()})(window, document, ${mapProject.toString()}, (function () {
        ${mapProject.toString()}
        return ${mapFit.toString()};
      })(), allowed || document.documentElement.classList.contains('giu-auto-images'), onAllow);
    };
  </script>`;

  Object.assign(T, { MEDIA_CSS, MEDIA_JS, mapProject, mapFit });
})(typeof globalThis !== 'undefined' ? globalThis : this);
