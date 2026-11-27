// Packs the extension (manifest + src/) into dist/gemini-inline-ui-<version>.zip for the Chrome Web Store.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(readFileSync(join(rootDir, 'manifest.json'), 'utf8'));
const out = join(rootDir, 'dist', `gemini-inline-ui-${version}.zip`);

mkdirSync(dirname(out), { recursive: true });
rmSync(out, { force: true });
execFileSync('zip', ['-r', '-q', '-X', out, 'manifest.json', 'src', '-x', '*.DS_Store'], { cwd: rootDir, stdio: 'inherit' });
console.log(`Wrote ${out}`);
