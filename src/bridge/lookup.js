// The only place where widgets reach the network: photos (Wikipedia, Wikimedia Commons), map tiles
// (OpenFreeMap, drawn by basemap.js), video titles (YouTube) and routes on foot or by car (OSRM). Widgets send a kind and a checked query
// (protocol.validLookup), never an address, by themselves with the `autoImages` setting or else after a click.
(function (root) {
  'use strict';

  const THUMB = 640;
  const MAX_BYTES = 2.5 * 1024 * 1024;

  const words = (s) =>
    String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);

  // A photo of the wrong place is worse than none: the names must agree.
  function matches(title, query) {
    const a = words(String(title).replace(/\([^)]*\)/g, ''));
    const b = words(query);
    if (!a.length || !b.length) return false;
    return a.every((w) => b.includes(w)) || b.every((w) => a.includes(w));
  }

  function create(fetchFn, language) {
    async function json(url) {
      const res = await fetchFn(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }

    // As a data: URL, so the widget needs no network and the picture is in its PNG export.
    async function image(url) {
      const res = await fetchFn(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!res.ok) return null;
      const type = String(res.headers.get('content-type') || '').split(';')[0];
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (!/^image\/(?:png|jpeg|webp|gif)$/.test(type) || bytes.length > MAX_BYTES) return null;
      let text = '';
      for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return `data:${type};base64,${btoa(text)}`;
    }

    const api = (host, params) => `https://${host}/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', ...params })}`;
    const found = (data) => ((data && data.query && data.query.pages) || []).slice().sort((a, b) => a.index - b.index);

    async function wikipedia(lang, query) {
      const pages = found(await json(api(`${lang}.wikipedia.org`, {
        generator: 'search', gsrsearch: query, gsrlimit: '5', prop: 'pageimages|info', inprop: 'url', piprop: 'thumbnail', pithumbsize: String(THUMB)
      })));
      const page = pages.find((p) => p.thumbnail && p.thumbnail.source && matches(p.title, query));
      return page ? { src: page.thumbnail.source, title: page.title, page: page.fullurl, source: 'Wikipedia' } : null;
    }

    async function commons(query) {
      const pages = found(await json(api('commons.wikimedia.org', {
        generator: 'search', gsrsearch: `filetype:bitmap ${query}`, gsrnamespace: '6', gsrlimit: '8', prop: 'imageinfo', iiprop: 'url|mime', iiurlwidth: String(THUMB)
      })));
      const page = pages.find((p) => {
        const name = String(p.title).replace(/^File:/, '').replace(/\.\w+$/, '');
        return p.imageinfo && p.imageinfo[0] && p.imageinfo[0].thumburl && words(query).every((w) => words(name).includes(w));
      });
      if (!page) return null;
      const info = page.imageinfo[0];
      return { src: info.thumburl, title: page.title.replace(/^File:/, ''), page: info.descriptionurl, source: 'Wikimedia Commons' };
    }

    async function photo(query) {
      const langs = [...new Set([String(language || 'en').slice(0, 2).toLowerCase(), 'en'])].filter((l) => /^[a-z]{2}$/.test(l));
      const tries = langs.map((l) => () => wikipedia(l, query)).concat(() => commons(query));
      for (const attempt of tries) {
        const hit = await attempt().catch(() => null);
        if (hit && /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(hit.src)) {
          const url = await image(hit.src).catch(() => null);
          if (url) return { url, title: hit.title, page: hit.page, source: hit.source };
        }
      }
      return null;
    }

    const basemap = root.GeminiInlineBasemap && root.document && root.GeminiInlineBasemap.create({
      language,
      getJson: json,
      getBytes: async (url) => {
        const res = await fetchFn(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return new Uint8Array(await res.arrayBuffer());
      },
      newCanvas: (w, h) => Object.assign(root.document.createElement('canvas'), { width: w, height: h })
    });
    async function tile(query) {
      return basemap ? { url: await basemap(query) } : null;
    }

    async function route({ points, walk }) {
      const path = points.map((p) => `${p[1].toFixed(5)},${p[0].toFixed(5)}`).join(';');
      const server = walk ? 'https://routing.openstreetmap.de/routed-foot' : 'https://router.project-osrm.org';
      const data = await json(`${server}/route/v1/driving/${path}?overview=simplified&geometries=geojson`);
      const best = data && data.routes && data.routes[0];
      if (!best || !best.geometry || !Array.isArray(best.geometry.coordinates)) return null;
      return { line: best.geometry.coordinates.slice(0, 5000).map((c) => [c[1], c[0]]), km: best.distance / 1000, minutes: best.duration / 60 };
    }

    // Only a video YouTube knows: Gemini often invents addresses.
    async function video(id) {
      const info = await json(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`);
      const url = await image(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`);
      return url && info.title ? { url, title: String(info.title).slice(0, 200), author: String(info.author_name || '').slice(0, 100) } : null;
    }

    const KINDS = { photo, tile, route, video };
    const cache = new Map();
    function find(kind, query) {
      const key = `${kind}:${JSON.stringify(query)}`;
      if (!cache.has(key)) {
        // A failure is not remembered: the next try may work.
        cache.set(key, KINDS[kind](query).catch(() => {
          cache.delete(key);
          return null;
        }));
        if (cache.size > 300) cache.delete(cache.keys().next().value);
      }
      return cache.get(key);
    }

    return { find };
  }

  root.GeminiInlineLookup = typeof root.document !== 'undefined' && typeof root.fetch === 'function'
    ? create(root.fetch.bind(root), root.navigator && root.navigator.language)
    : null;
  if (typeof module !== 'undefined' && module.exports) module.exports = { create, matches };
})(typeof globalThis !== 'undefined' ? globalThis : this);
