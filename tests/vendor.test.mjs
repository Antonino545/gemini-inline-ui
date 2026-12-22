import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { LIBS, findLib, localize, localUrl } = require('../src/sandbox/vendor.js');
const BASE = 'chrome-extension://abc/src/vendor/';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url));

test('every library the templates load is bundled, and is the pinned file', () => {
  const dir = 'src/sandbox/templates/';
  const files = readdirSync(new URL(`../${dir}`, import.meta.url)).map((f) => dir + f).concat('src/sandbox/runtime-shim.js');
  const seen = new Set();
  for (const file of files) {
    const text = read(file).toString('utf8');
    for (const [, url, rest] of text.matchAll(/(https:\/\/cdn\.jsdelivr\.net\/npm\/[^\s"'`]+\.(?:js|css))(?=([\s\S]{0,160}))/g)) {
      const lib = LIBS.find((l) => l.url === url);
      assert.ok(lib, `${file} loads ${url}, which src/sandbox/vendor.js does not list`);
      seen.add(url);
      if (lib.file.endsWith('.css')) continue; // its fonts are inlined, so the bytes differ
      const hash = `sha384-${createHash('sha384').update(read(`src/vendor/${lib.file}`)).digest('base64')}`;
      assert.ok(rest.includes(hash), `src/vendor/${lib.file} is not the file ${file} pins: run npm run vendor`);
    }
  }
  assert.equal(seen.size, LIBS.length, 'vendor.js lists a library nothing uses');
});

test('the bundled KaTeX stylesheet needs no other file', () => {
  const css = read('src/vendor/katex.min.css').toString('utf8');
  const urls = [...css.matchAll(/url\(([^)]{0,30})/g)].map((m) => m[1]);
  assert.ok(urls.length >= 20);
  assert.ok(urls.every((u) => u.startsWith('data:font/woff2;base64,')));
});

test('localize points library tags at the bundled copies', () => {
  const html = '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" integrity="sha384-x+/=" crossorigin="anonymous" />' +
    '<script src="https://cdn.jsdelivr.net/npm/d3@7.9.2/dist/d3.min.js" integrity="sha384-x" crossorigin="anonymous"></script>';
  assert.equal(localize(html, BASE), `<link rel="stylesheet" href="${BASE}katex.min.css" /><script src="${BASE}d3.min.js"></script>`);
});

test('pages Gemini wrote use the bundled copy of the same major version only', () => {
  const file = (url) => (findLib(url) || {}).file;
  assert.equal(file('https://cdn.jsdelivr.net/npm/chart.js'), 'chart.umd.min.js');
  assert.equal(file('https://cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js'), 'chart.umd.min.js');
  assert.equal(file('https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js'), 'chart.umd.min.js');
  assert.equal(file('https://unpkg.com/d3@7'), 'd3.min.js');
  for (const other of [
    'https://cdn.jsdelivr.net/npm/chart.js@3.9.1/dist/chart.min.js',
    'https://cdn.jsdelivr.net/npm/chart.js@40',
    'https://cdn.jsdelivr.net/npm/d3@5',
    'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs',
    'https://cdn.tailwindcss.com',
    'https://evil.example/npm/d3@7'
  ]) {
    assert.equal(findLib(other), null, other);
    assert.equal(localUrl(other, BASE), other);
  }
  const tailwind = '<script src="https://cdn.tailwindcss.com"></script>';
  assert.equal(localize(tailwind, BASE), tailwind);
});

test('the strict policy allows the bundled files, and no address from inside an SVG', () => {
  require('../src/sandbox/runtime-shim.js');
  const { applyStrictPolicy, getShimScript } = globalThis.GeminiInlineRuntimeShim;
  const out = applyStrictPolicy(`<html><head><script src="${BASE}d3.min.js"></script></head><body><script data-giu-untrusted src="https://cdn.jsdelivr.net/npm/evil@1/x.js"></script></body></html>`, 'N', BASE);
  const policy = out.match(/content="([^"]+)"/)[1];
  assert.ok(policy.includes(`script-src 'nonce-N' ${BASE}html-to-image.js ${BASE}d3.min.js;`), policy);
  assert.ok(!policy.includes('evil'));
  const shim = getShimScript('w', null, BASE);
  assert.ok(shim.includes(`s.src = "${BASE}html-to-image.js"`));
  assert.ok(!shim.includes('integrity'));
});
