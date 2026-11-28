// Packs the extension (manifest + src/) into dist/gemini-inline-ui-<version>.zip
// and the Gemini Skill (gemini-skill/SKILL.md) into dist/gemini-inline-ui-skill.zip.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(readFileSync(join(rootDir, 'manifest.json'), 'utf8'));
const distDir = join(rootDir, 'dist');
const extOut = join(distDir, `gemini-inline-ui-${version}.zip`);
const skillOut = join(distDir, 'gemini-inline-ui-skill.zip');

mkdirSync(distDir, { recursive: true });
rmSync(extOut, { force: true });
rmSync(skillOut, { force: true });

execFileSync('zip', ['-r', '-q', '-X', extOut, 'manifest.json', 'src', '-x', '*.DS_Store'], { cwd: rootDir, stdio: 'inherit' });
execFileSync('zip', ['-j', '-q', '-X', skillOut, 'gemini-skill/SKILL.md'], { cwd: rootDir, stdio: 'inherit' });
console.log(`Wrote ${extOut}`);
console.log(`Wrote ${skillOut}`);
