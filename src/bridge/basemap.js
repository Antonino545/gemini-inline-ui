// Draws map tiles from OpenFreeMap's vector data (OpenStreetMap, no key needed), in our colours.
// `decode` reads a Mapbox Vector Tile; `create` returns a painter of 256px tiles, as PNG data URLs.
(function (root) {
  'use strict';

  const DARK = {
    land: '#1c1d1f', green: '#1f2b22', water: '#1d3540', building: '#28292b', street: '#36393e', road: '#4b5058', path: '#303338',
    rail: '#3d4046', border: '#5f6368', label: '#c4c7c5', minor: '#8d939a', halo: '#1c1d1f'
  };
  const LIGHT = {
    land: '#f4f2f0', green: '#cfeac6', water: '#a9d9ea', building: '#e5e1dc', street: '#ffffff', road: '#fbdf9d', path: '#e2ddd6',
    rail: '#cfcbc6', border: '#9aa0a6', label: '#3c4043', minor: '#5f6368', halo: '#ffffff'
  };
  const MAX_DATA_ZOOM = 14;
  const BLOCK = 512; // four tiles are drawn together, so that labels are cut less often
  const SHARP = 2;

  // ---------- Mapbox Vector Tile (protobuf) ----------

  function decode(bytes, wanted) {
    let at = 0;
    const text = new TextDecoder();
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    function varint() {
      let value = 0;
      let scale = 1;
      for (let i = 0; i < 10; i += 1) {
        if (at >= bytes.length) throw new Error('Tile cut short');
        const b = bytes[at++];
        value += (b & 127) * scale;
        if (b < 128) return value;
        scale *= 128;
      }
      throw new Error('Bad number in tile');
    }
    // Calls read(field, end) for each field; whatever it doesn't read is skipped.
    function fields(end, read) {
      while (at < end) {
        const key = varint();
        const type = key & 7;
        let next;
        if (type === 0) {
          const start = at;
          varint();
          next = at;
          at = start;
        } else if (type === 2) {
          const size = varint();
          next = at + size;
        } else if (type === 5) next = at + 4;
        else if (type === 1) next = at + 8;
        else throw new Error('Bad field in tile');
        if (next > end) throw new Error('Tile cut short');
        read(Math.floor(key / 8), next);
        at = next;
      }
    }
    const string = (end) => text.decode(bytes.subarray(at, end));
    const packed = (end) => {
      const out = [];
      while (at < end) out.push(varint());
      return out;
    };
    const signed = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);

    function shape(codes) {
      const lines = [];
      let line = null;
      let x = 0;
      let y = 0;
      let i = 0;
      while (i < codes.length) {
        const command = codes[i] & 7;
        let count = codes[i] >>> 3;
        i += 1;
        if (command === 7) {
          if (line) line.push(line[0]);
          continue;
        }
        for (; count > 0 && i + 1 < codes.length; count -= 1) {
          x += signed(codes[i]);
          y += signed(codes[i + 1]);
          i += 2;
          if (command === 1 || !line) {
            line = [];
            lines.push(line);
          }
          line.push([x, y]);
        }
      }
      return lines;
    }

    const layers = {};
    fields(bytes.length, (field, end) => {
      if (field !== 3) return;
      const layer = { name: '', extent: 4096, keys: [], values: [], raw: [] };
      fields(end, (f, stop) => {
        if (f === 1) layer.name = string(stop);
        else if (f === 5) layer.extent = varint();
        else if (f === 3) layer.keys.push(string(stop));
        else if (f === 4) {
          let value = null;
          fields(stop, (kind, last) => {
            if (kind === 1) value = string(last);
            else if (kind === 2) value = view.getFloat32(at, true);
            else if (kind === 3) value = view.getFloat64(at, true);
            else if (kind === 7) value = varint() === 1;
            else value = kind === 6 ? signed(varint()) : varint();
          });
          layer.values.push(value);
        } else if (f === 2) layer.raw.push([at, stop]);
      });
      if (wanted && !wanted.includes(layer.name)) return;
      layers[layer.name] = {
        extent: layer.extent,
        features: layer.raw.map(([start, stop]) => {
          const out = { type: 0, props: {}, lines: [] };
          at = start;
          fields(stop, (f, last) => {
            if (f === 3) out.type = varint();
            else if (f === 4) out.lines = shape(packed(last));
            else if (f === 2) {
              const tags = packed(last);
              for (let i = 0; i + 1 < tags.length; i += 2) out.props[layer.keys[tags[i]]] = layer.values[tags[i + 1]];
            }
          });
          return out;
        })
      };
    });
    return layers;
  }

  // The data tile that holds a block, and where the block lies in it (in parts of its side).
  function blockSource(z, x, y) {
    const zoom = Math.max(0, z - 1);
    const block = z ? [x >> 1, y >> 1] : [0, 0];
    const data = Math.min(MAX_DATA_ZOOM, zoom);
    const parts = 2 ** (zoom - data);
    return {
      z: data, x: Math.floor(block[0] / parts), y: Math.floor(block[1] / parts), parts,
      left: block[0] % parts, top: block[1] % parts, block
    };
  }

  // ---------- drawing ----------

  const WANTED = ['landcover', 'landuse', 'park', 'water', 'waterway', 'building', 'transportation', 'transportation_name', 'boundary', 'place'];
  const MAIN = ['motorway', 'trunk', 'primary'];

  function paint(ctx, layers, from, zoom, dark, language) {
    const c = dark ? DARK : LIGHT;
    const each = (name, fn) => {
      const layer = layers[name];
      if (!layer) return;
      const k = (BLOCK * from.parts) / layer.extent;
      const place = (p) => [p[0] * k - from.left * BLOCK, p[1] * k - from.top * BLOCK];
      layer.features.forEach((f) => fn(f, place));
    };
    const trace = (f, place) => {
      ctx.beginPath();
      f.lines.forEach((line) => line.forEach((p, i) => {
        const at = place(p);
        if (i) ctx.lineTo(at[0], at[1]);
        else ctx.moveTo(at[0], at[1]);
      }));
    };
    const fill = (name, color, when) => each(name, (f, place) => {
      if (f.type !== 3 || (when && !when(f.props))) return;
      trace(f, place);
      ctx.fillStyle = color;
      ctx.fill('evenodd');
    });
    const stroke = (name, color, width, when, dash) => each(name, (f, place) => {
      if (f.type !== 2 || (when && !when(f.props))) return;
      trace(f, place);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash || []);
      ctx.stroke();
    });

    ctx.fillStyle = c.land;
    ctx.fillRect(0, 0, BLOCK, BLOCK);
    ctx.lineCap = ctx.lineJoin = 'round';
    fill('landcover', c.green, (p) => p.class === 'wood' || p.class === 'grass');
    fill('park', c.green);
    fill('landuse', c.green, (p) => p.class === 'cemetery' || p.class === 'pitch');
    fill('water', c.water);
    stroke('waterway', c.water, zoom > 12 ? 2 : 1);
    if (zoom >= 15) fill('building', c.building);
    // Wider as you zoom in.
    const wide = (small) => Math.max(0.6, small * 2 ** ((zoom - 14) * 0.6));
    stroke('transportation', c.path, wide(1), (p) => p.class === 'path' || p.class === 'track', zoom > 15 ? [4, 4] : null);
    stroke('transportation', c.rail, 1.2, (p) => p.class === 'rail' || p.class === 'transit');
    stroke('transportation', c.street, wide(2.2), (p) => ['minor', 'service', 'secondary', 'tertiary', 'pedestrian'].includes(p.class));
    stroke('transportation', c.road, wide(3.6), (p) => MAIN.includes(p.class));
    stroke('boundary', c.border, 1, (p) => p.admin_level <= 4 && !p.maritime, [5, 4]);

    // Labels, the most important first; one that would cover another is left out.
    const taken = [];
    const name = (p) => p[`name:${language}`] || p['name:latin'] || p.name_en || p.name;
    const write = (label, x, y, size, color, angle, bold) => {
      ctx.font = `${bold ? 600 : 400} ${size}px system-ui, sans-serif`;
      const w = ctx.measureText(label).width;
      const bw = Math.abs(Math.cos(angle)) * w + Math.abs(Math.sin(angle)) * size;
      const bh = Math.abs(Math.sin(angle)) * w + Math.abs(Math.cos(angle)) * size;
      if (bw + 8 > BLOCK || bh + 8 > BLOCK) return;
      // Whole inside its block: the next one may not know this label.
      if (!angle) {
        x = Math.max(bw / 2 + 3, Math.min(BLOCK - bw / 2 - 3, x));
        y = Math.max(bh / 2 + 3, Math.min(BLOCK - bh / 2 - 3, y));
      } else if (x < bw / 2 || y < bh / 2 || x > BLOCK - bw / 2 || y > BLOCK - bh / 2) return;
      const box = [x - bw / 2 - 5, y - bh / 2 - 4, x + bw / 2 + 5, y + bh / 2 + 4];
      if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) return;
      taken.push(box);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.setLineDash([]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = c.halo;
      ctx.strokeText(label, 0, 0);
      ctx.fillStyle = color;
      ctx.fillText(label, 0, 0);
      ctx.restore();
    };
    const inside = (p) => p[0] >= 0 && p[1] >= 0 && p[0] < BLOCK && p[1] < BLOCK;
    const SIZE = { country: 15, state: 12, city: 15, town: 13, village: 12, suburb: 12, quarter: 11, neighbourhood: 11 };
    const from0 = { country: 0, state: 5, city: 4, town: 8, village: 11, suburb: 12, quarter: 13, neighbourhood: 14 };
    const places = [];
    each('place', (f, place) => {
      const kind = f.props.class;
      if (!SIZE[kind] || zoom < from0[kind] || (kind === 'country' && zoom > 7) || (kind === 'city' && zoom > 14)) return;
      const p = f.lines[0] && place(f.lines[0][0]);
      if (p && inside(p) && name(f.props)) places.push({ p, kind, label: String(name(f.props)), rank: Object.keys(SIZE).indexOf(kind) * 100 + (f.props.rank || 50) });
    });
    places.sort((a, b) => a.rank - b.rank).forEach((x) => write(x.label, x.p[0], x.p[1], SIZE[x.kind], x.rank < 400 ? c.label : c.minor, 0, x.rank < 400));
    if (zoom >= 14) {
      each('transportation_name', (f, place) => {
        const label = name(f.props);
        if (!label || f.type !== 2) return;
        let best = null;
        f.lines.forEach((line) => {
          for (let i = 1; i < line.length; i += 1) {
            const a = place(line[i - 1]);
            const b = place(line[i]);
            const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (!best || long > best.long) best = { long, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, angle: Math.atan((b[1] - a[1]) / (b[0] - a[0] || 1e-6)) };
          }
        });
        if (best && best.long > String(label).length * 5) write(String(label), best.x, best.y, 11, c.minor, best.angle || 1e-6, false);
      });
    }
  }

  // getJson(url) and getBytes(url) fetch; newCanvas(w, h) makes a canvas.
  function create({ getJson, getBytes, newCanvas, language }) {
    let source = null;
    const data = new Map();
    const blocks = new Map();
    const lang = String(language || 'en').slice(0, 2).toLowerCase();
    // Remembers a promise, forgets failures and, past `max`, the oldest.
    const once = (map, key, max, make) => {
      if (!map.has(key)) {
        const p = make();
        map.set(key, p);
        p.catch(() => map.delete(key));
        if (map.size > max) map.delete(map.keys().next().value);
      }
      return map.get(key);
    };
    async function address() {
      if (!source) {
        source = getJson('https://tiles.openfreemap.org/planet').then((info) => {
          const url = info && info.tiles && info.tiles[0];
          if (!/^https:\/\/tiles\.openfreemap\.org\//.test(url)) throw new Error('No tiles');
          return url;
        });
        source.catch(() => { source = null; });
      }
      return source;
    }

    return async function tile({ z, x, y, dark }) {
      const from = blockSource(z, x, y);
      const block = await once(blocks, [z, from.block, Boolean(dark)].join(), 24, async () => {
        const layers = await once(data, [from.z, from.x, from.y].join(), 24, async () => {
          const url = (await address()).replace('{z}', from.z).replace('{x}', from.x).replace('{y}', from.y);
          return decode(await getBytes(url), WANTED);
        });
        const canvas = newCanvas(BLOCK * SHARP, BLOCK * SHARP);
        const ctx = canvas.getContext('2d');
        ctx.scale(SHARP, SHARP);
        paint(ctx, layers, from, z, Boolean(dark), lang);
        return canvas;
      });
      const side = z ? BLOCK / 2 : BLOCK;
      const out = newCanvas(256 * SHARP, 256 * SHARP);
      out.getContext('2d').drawImage(block, (z ? x % 2 : 0) * side * SHARP, (z ? y % 2 : 0) * side * SHARP, side * SHARP, side * SHARP, 0, 0, 256 * SHARP, 256 * SHARP);
      return out.toDataURL('image/png');
    };
  }

  const api = { decode, blockSource, create };
  root.GeminiInlineBasemap = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
