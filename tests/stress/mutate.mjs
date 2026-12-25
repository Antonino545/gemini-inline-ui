// Damages the samples the way an LLM does: one key at a time is left out, emptied, or gets a value
// of another type. A widget may refuse with a clear error, but never crash or show "undefined".
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../test-payloads.js');

const DAMAGE = {
  missing: undefined, null: null, empty: '', number: 12345.678, text: 'some text', yes: true, list: [], object: {}, nested: [[null, { a: [] }]], negative: -1
};

export function mutations() {
  const out = [];
  const seen = new Set();
  globalThis.GEMINI_TEST_PAYLOADS.forEach((p) => {
    let spec;
    try { spec = JSON.parse(p.code); } catch { return; }
    const walk = (node, path) => {
      if (!node || typeof node !== 'object') return;
      Object.keys(node).forEach((k) => {
        // Items of a list are alike: two are enough.
        if (Array.isArray(node) && Number(k) > 1) return;
        const at = path.concat(k);
        // The same key in the same kind of place, only once for each format.
        const shape = `${p.lang}:${node.type || ''}:${at.map((x) => (/^\d+$/.test(x) ? '#' : x)).slice(-3).join('.')}`;
        if (!seen.has(shape)) {
          seen.add(shape);
          Object.keys(DAMAGE).forEach((name) => {
            const copy = JSON.parse(JSON.stringify(spec));
            const parent = at.slice(0, -1).reduce((o, x) => o[x], copy);
            if (DAMAGE[name] === undefined) { if (Array.isArray(parent)) parent.splice(Number(k), 1); else delete parent[k]; } else parent[k] = DAMAGE[name];
            out.push({ id: `mutate/${p.name.split('.')[0]} ${p.lang} ${at.join('.')} ${name}`, group: 'mutate', lang: p.lang, code: JSON.stringify(copy), expect: 'handled', allow: ['unnamed-control'] });
          });
        }
        walk(node[k], at);
      });
    };
    walk(spec, []);
  });
  return out;
}
