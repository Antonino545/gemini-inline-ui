// Downloads the pinned libraries listed in src/sandbox/vendor.js into src/vendor/.
// Run it after changing a version there and in the templates: `npm run vendor`.
// Every script and stylesheet is checked against the integrity hash the templates carry.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(rootDir, 'src', 'vendor');
const { LIBS } = createRequire(import.meta.url)('../src/sandbox/vendor.js');

async function download(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(45000) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

// The hash next to a URL in our own source, so a changed file on the CDN is refused.
function expectedHash(url) {
  const dir = join(rootDir, 'src', 'sandbox', 'templates');
  const sources = readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8'));
  sources.push(readFileSync(join(rootDir, 'src', 'sandbox', 'runtime-shim.js'), 'utf8'));
  for (const text of sources) {
    const at = text.indexOf(url);
    const hash = at === -1 ? null : text.slice(at, at + url.length + 200).match(/sha384-[A-Za-z0-9+/=]+/);
    if (hash) return hash[0];
  }
  throw new Error(`No integrity hash found for ${url}`);
}

// The widget frame has a null origin and could not fetch font files, so they go inside the CSS.
async function inlineFonts(css, cssUrl) {
  const names = [...new Set([...css.matchAll(/url\((fonts\/[^)]+\.woff2)\)/g)].map((m) => m[1]))];
  const fonts = new Map(await Promise.all(names.map(async (name) => {
    const data = await download(new URL(name, cssUrl).href);
    return [name, `data:font/woff2;base64,${data.toString('base64')}`];
  })));
  return css
    .replace(/,url\(fonts\/[^)]+\.(?:woff|ttf)\) format\("[^"]+"\)/g, '')
    .replace(/url\((fonts\/[^)]+\.woff2)\)/g, (m, name) => `url(${fonts.get(name)})`);
}

mkdirSync(outDir, { recursive: true });
await Promise.all(LIBS.map(async (lib) => {
  const data = await download(lib.url);
  const hash = `sha384-${createHash('sha384').update(data).digest('base64')}`;
  if (hash !== expectedHash(lib.url)) throw new Error(`${lib.url}: hash ${hash} does not match the templates`);
  const isCss = lib.file.endsWith('.css');
  const out = isCss ? await inlineFonts(data.toString('utf8'), lib.url) : data;
  writeFileSync(join(outDir, lib.file), out);
  console.log(`${lib.file}  ${Math.round(out.length / 1024)} KB`);
}));
