// npm run replay [folder] [output folder]: replays the captures saved by the dev extension.
// Writes dist/replay/report.md and dist/replay/data.json (shown by tests/replay.html).
// Exit code: 0 all fine, 1 failures or unreadable files, 2 nothing to replay.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine, renderMarkdown, replayReport, validateReport } from './replay-core.mjs';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const folder = resolve(process.argv[2] || join(homedir(), 'Downloads', 'giu-tests'));
const files = existsSync(folder) ? readdirSync(folder).filter((f) => f.endsWith('.json')).sort() : [];
if (!files.length) {
  console.error(`No captures in ${folder}`);
  process.exit(2);
}

const pack = JSON.parse(readFileSync(join(rootDir, 'tests/live/prompts.json'), 'utf8'));
const engine = loadEngine();
const results = [];
const skipped = [];
for (const file of files) {
  let report;
  try {
    report = JSON.parse(readFileSync(join(folder, file), 'utf8'));
  } catch (err) {
    skipped.push({ file, reason: `not valid JSON (${err.message})` });
    continue;
  }
  const problem = validateReport(report);
  if (problem) {
    skipped.push({ file, reason: problem });
    continue;
  }
  results.push({ file, ...replayReport(report, pack.find((p) => p.id === report.id), engine) });
}

const outDir = process.argv[3] ? resolve(process.argv[3]) : join(rootDir, 'dist', 'replay');
mkdirSync(outDir, { recursive: true });
const md = renderMarkdown(results, skipped);
writeFileSync(join(outDir, 'report.md'), md);
writeFileSync(join(outDir, 'data.json'), JSON.stringify(results, null, 2));
console.log(md);
console.log(`Wrote ${outDir}`);
process.exitCode = skipped.length || results.some((r) => r.failed) ? 1 : 0;
