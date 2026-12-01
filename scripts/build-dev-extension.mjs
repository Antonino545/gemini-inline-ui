// Builds the developer-only capture extension into dist/dev-extension (load it unpacked).
// It is separate from the product: scripts/zip.mjs never packs dev-extension/.
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(rootDir, 'dist', 'dev-extension');
const LIB = [
  'src/shared/lenient-json.js',
  'src/shared/protocol.js',
  'src/content/selectors.js',
  'src/content/detector.js'
];

function git(...args) {
  try {
    return execFileSync('git', args, { cwd: rootDir, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(join(outDir, 'lib'), { recursive: true });
cpSync(join(rootDir, 'dev-extension'), outDir, { recursive: true });
LIB.forEach((f) => copyFileSync(join(rootDir, f), join(outDir, 'lib', basename(f))));
copyFileSync(join(rootDir, 'tests/live/prompts.json'), join(outDir, 'prompts.json'));

const { version } = JSON.parse(readFileSync(join(rootDir, 'manifest.json'), 'utf8'));
const dirty = git('status', '--porcelain', '--', 'src') ? '-dirty' : '';
const commit = `${git('rev-parse', '--short', 'HEAD') || 'unknown'}${dirty}`;
writeFileSync(join(outDir, 'build.json'), `${JSON.stringify({ version, commit })}\n`);
console.log(`Wrote ${outDir}`);
